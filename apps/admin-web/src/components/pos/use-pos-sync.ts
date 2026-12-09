'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ActionResult } from '@/lib/action-result';
import {
  OUTBOX_LIMIT,
  drain,
  outboxStorageKey,
  parseEntries,
  readOutbox,
  writeOutbox,
  type OutboxEntry,
  type OutboxKind,
  type SendOutcome,
} from '@/lib/pos-outbox';
import {
  closeShiftAction,
  createOrderAction,
  createVoucherAction,
  kitchenUpdateAction,
  openShiftAction,
} from '@/app/actions/pos';

const RETRY_MS = 15_000;
const LOCK = 'fnb-pos-outbox';

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

/** Turns a server action call into an outcome; a thrown call means the server was not reached. */
export async function attempt<T>(
  call: () => Promise<ActionResult<T>>,
): Promise<{ outcome: SendOutcome; result?: ActionResult<T> }> {
  try {
    const result = await call();
    return { outcome: result.ok ? { ok: true } : { ok: false, code: result.code }, result };
  } catch {
    return { outcome: { offline: true } };
  }
}

function sendEntry(entry: OutboxEntry): Promise<SendOutcome> {
  const p = entry.payload as Record<string, unknown>;
  const call = (): Promise<ActionResult<unknown>> => {
    switch (entry.kind) {
      case 'order.create':
        return createOrderAction(entry.branchId, entry.key, p);
      case 'kitchen.update':
        return kitchenUpdateAction(entry.branchId, p);
      case 'shift.open':
        return openShiftAction(entry.branchId, entry.key, p);
      case 'shift.close': {
        const { shiftId, ...body } = p;
        return closeShiftAction(entry.branchId, String(shiftId), entry.key, body);
      }
      case 'voucher.create':
        return createVoucherAction(entry.branchId, entry.key, p);
    }
  };
  return attempt(call).then((r) => r.outcome);
}

/** Runs `fn` alone across tabs of this browser when the Web Locks API exists. */
function exclusive(fn: () => Promise<void>): Promise<void> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? locks.request(LOCK, fn) : fn();
}

export interface PosSync {
  readonly online: boolean;
  readonly syncing: boolean;
  /** Time of the last delivery (0 = none yet); screens reload when it changes. */
  readonly syncedAt: number;
  readonly entries: readonly OutboxEntry[];
  /** Queues a write and tries to send it at once; false when the queue is full. */
  readonly enqueue: (
    kind: OutboxKind,
    branchId: string,
    payload: unknown,
    label: string,
    key?: string,
  ) => boolean;
  readonly flush: () => Promise<void>;
  readonly discard: (key: string) => void;
  /** Reports reachability seen by a direct (non-queued) call. */
  readonly report: (outcome: SendOutcome) => void;
}

const OUTBOX_EVENT = 'fnb-pos-outbox';

function subscribeOutbox(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.includes('.outbox.')) callback();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(OUTBOX_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(OUTBOX_EVENT, callback);
  };
}

/** Writes the outbox and tells this tab (other tabs get the storage event). */
function save(userId: string, entries: readonly OutboxEntry[]) {
  writeOutbox(localStorage, userId, entries);
  window.dispatchEvent(new Event(OUTBOX_EVENT));
}

/**
 * Outbox of one signed-in user, shared by every POS tab of this browser.
 * `syncedAt` changes after entries were delivered so screens can reload.
 */
export function usePosSync(userId: string): PosSync {
  const browserOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const raw = useSyncExternalStore(
    subscribeOutbox,
    useCallback(() => {
      try {
        return localStorage.getItem(outboxStorageKey(userId));
      } catch {
        return null;
      }
    }, [userId]),
    () => null,
  );
  const entries = useMemo(() => parseEntries(raw), [raw]);
  const [reachable, setReachable] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState(0);
  const runningRef = useRef(false);

  const flush = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setSyncing(true);
    let delivered = 0;
    try {
      await exclusive(async () => {
        const snapshot = readOutbox(localStorage, userId);
        if (!snapshot.some((e) => e.state === 'pending')) return;
        const result = await drain(snapshot, sendEntry);
        delivered = result.sent.length;
        // Keep what was added or discarded meanwhile (this tab or another).
        const now = readOutbox(localStorage, userId);
        const before = new Set(snapshot.map((e) => e.key));
        const still = new Set(now.map((e) => e.key));
        save(userId, [
          ...result.entries.filter((e) => still.has(e.key)),
          ...now.filter((e) => !before.has(e.key)),
        ]);
        setReachable(!result.blocked || result.sent.length > 0);
      });
    } finally {
      runningRef.current = false;
      setSyncing(false);
      if (delivered > 0) setSyncedAt(Date.now());
    }
  }, [userId]);

  const enqueue = useCallback<PosSync['enqueue']>(
    (kind, branchId, payload, label, key = crypto.randomUUID()) => {
      const current = readOutbox(localStorage, userId);
      if (current.length >= OUTBOX_LIMIT) return false;
      const entry: OutboxEntry = {
        key,
        kind,
        branchId,
        payload,
        label,
        createdAt: new Date().toISOString(),
        attempts: 0,
        state: 'pending',
      };
      save(userId, [...current, entry]);
      void flush();
      return true;
    },
    [flush, userId],
  );

  const discard = useCallback(
    (key: string) =>
      save(
        userId,
        readOutbox(localStorage, userId).filter((e) => e.key !== key),
      ),
    [userId],
  );

  const report = useCallback((outcome: SendOutcome) => {
    setReachable(!('offline' in outcome));
  }, []);

  const hasPending = entries.some((e) => e.state === 'pending');
  useEffect(() => {
    if (!browserOnline || !hasPending) return;
    const first = window.setTimeout(() => void flush(), 0);
    const timer = window.setInterval(() => void flush(), RETRY_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [browserOnline, flush, hasPending]);

  return {
    online: browserOnline && reachable,
    syncing,
    syncedAt,
    entries,
    enqueue,
    flush,
    discard,
    report,
  };
}
