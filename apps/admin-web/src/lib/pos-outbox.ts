/**
 * Web POS offline outbox: writes that are safe to replay are kept in the
 * browser and sent in order once the server is reachable again. Each entry
 * carries the Idempotency-Key it was created with, so a resend after a lost
 * response can never create a second order, shift or voucher.
 *
 * What is NOT queued (needs the network at the moment of the action):
 * payments of any kind, voids and discounts (an approver's password must never
 * be stored in the browser), table transfer/merge/split.
 *
 * Pure logic only (no React, no DOM types beyond `Storage`) so it runs under `node --test`.
 */

export const OUTBOX_KINDS = [
  'order.create',
  'kitchen.update',
  'shift.open',
  'shift.close',
  'voucher.create',
] as const;
export type OutboxKind = (typeof OUTBOX_KINDS)[number];

export interface OutboxEntry {
  /** Also the Idempotency-Key sent to the API (UUID). */
  readonly key: string;
  readonly kind: OutboxKind;
  readonly branchId: string;
  readonly payload: unknown;
  /** Short text shown in the queue ("T3 · 4 items"). */
  readonly label: string;
  /** ISO 8601. */
  readonly createdAt: string;
  readonly attempts: number;
  readonly state: 'pending' | 'failed';
  /** Error code of a definitive refusal (state `failed`). */
  readonly error?: string;
}

/** What one send attempt returned. `offline` = the server could not be reached. */
export type SendOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string }
  | { readonly offline: true };

/**
 * Codes that mean "try again later", not "the server said no": the API or the
 * network is down, the same key is still being processed, or the session needs
 * a new sign-in (the entry waits for it).
 */
export const RETRYABLE_CODES: ReadonlySet<string> = new Set([
  'internal_error',
  'rate_limited',
  'idempotency_conflict',
  'unauthenticated',
  'token_expired',
  'realtime_unavailable',
]);

/** At most this many entries are kept; a full queue refuses new offline writes. */
export const OUTBOX_LIMIT = 200;

export type Verdict = 'done' | 'retry' | 'failed';

export function classify(outcome: SendOutcome): Verdict {
  if ('offline' in outcome) return 'retry';
  if (outcome.ok) return 'done';
  return RETRYABLE_CODES.has(outcome.code) ? 'retry' : 'failed';
}

export interface DrainResult {
  /** The queue after this pass (failed entries stay until discarded). */
  readonly entries: readonly OutboxEntry[];
  readonly sent: readonly OutboxEntry[];
  readonly failed: readonly OutboxEntry[];
  /** Stopped early because the server could not be reached or asked to wait. */
  readonly blocked: boolean;
}

/**
 * Sends pending entries oldest first and stops at the first one that has to
 * wait, so later writes never overtake earlier ones (an order before its
 * kitchen update, a shift opening before its voucher). Failed entries are
 * skipped: the server refused them and resending would only fail again.
 */
export async function drain(
  entries: readonly OutboxEntry[],
  send: (entry: OutboxEntry) => Promise<SendOutcome>,
): Promise<DrainResult> {
  const remaining: OutboxEntry[] = [];
  const sent: OutboxEntry[] = [];
  const failed: OutboxEntry[] = [];
  let blocked = false;
  for (const entry of entries) {
    if (blocked || entry.state === 'failed') {
      remaining.push(entry);
      continue;
    }
    let outcome: SendOutcome;
    try {
      outcome = await send(entry);
    } catch {
      outcome = { offline: true };
    }
    const verdict = classify(outcome);
    if (verdict === 'done') {
      sent.push(entry);
    } else if (verdict === 'retry') {
      blocked = true;
      remaining.push({ ...entry, attempts: entry.attempts + 1 });
    } else {
      const code = 'code' in outcome ? outcome.code : 'internal_error';
      const refused: OutboxEntry = {
        ...entry,
        attempts: entry.attempts + 1,
        state: 'failed',
        error: code,
      };
      failed.push(refused);
      remaining.push(refused);
    }
  }
  return { entries: remaining, sent, failed, blocked };
}

/** Keeps only well-formed entries (storage can be edited or come from an older version). */
export function parseEntries(raw: string | null): OutboxEntry[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((value: unknown): value is OutboxEntry => {
      if (typeof value !== 'object' || value === null) return false;
      const item = value as Record<string, unknown>;
      return (
        typeof item.key === 'string' &&
        typeof item.branchId === 'string' &&
        typeof item.label === 'string' &&
        typeof item.createdAt === 'string' &&
        Number.isSafeInteger(item.attempts) &&
        (item.state === 'pending' || item.state === 'failed') &&
        typeof item.kind === 'string' &&
        (OUTBOX_KINDS as readonly string[]).includes(item.kind)
      );
    });
  } catch {
    return [];
  }
}

const PREFIX = 'fnb.pos.v1';

/** Per user: a colleague signing in on the same browser never replays someone else's writes. */
export const outboxStorageKey = (userId: string) => `${PREFIX}.outbox.${userId}`;
export const cacheStorageKey = (userId: string, branchId: string, name: string) =>
  `${PREFIX}.cache.${userId}.${branchId}.${name}`;

export function readOutbox(storage: Storage, userId: string): OutboxEntry[] {
  return parseEntries(storage.getItem(outboxStorageKey(userId)));
}

export function writeOutbox(storage: Storage, userId: string, entries: readonly OutboxEntry[]) {
  if (entries.length === 0) storage.removeItem(outboxStorageKey(userId));
  else storage.setItem(outboxStorageKey(userId), JSON.stringify(entries));
}

/** Last good copy of a read (menu, tables, bill, kitchen tickets) for offline display. */
export interface Cached<T> {
  /** ISO 8601. */
  readonly savedAt: string;
  readonly data: T;
}

export function readCache<T>(storage: Storage, key: string): Cached<T> | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Cached<T>>;
    return typeof value.savedAt === 'string' && value.data !== undefined
      ? { savedAt: value.savedAt, data: value.data }
      : null;
  } catch {
    return null;
  }
}

export function writeCache<T>(storage: Storage, key: string, data: T, now = new Date()) {
  try {
    storage.setItem(key, JSON.stringify({ savedAt: now.toISOString(), data }));
  } catch {
    // Quota full: the cache is a convenience, the live data still shows.
  }
}

/** Sign-out: drops cached reads of every user; unsent outbox entries stay with their owner. */
export function clearCaches(storage: Storage) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(`${PREFIX}.cache.`)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}
