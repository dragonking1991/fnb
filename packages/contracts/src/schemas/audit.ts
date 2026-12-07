import { z } from 'zod';
import { uuidSchema } from './common.js';

/** Entries per audit page; the API also reports where the next page starts. */
export const AUDIT_PAGE_SIZE = 50;

/** Audit action families shown as filters (the part before the first dot). */
export const AUDIT_DOMAINS = [
  'auth',
  'staff',
  'role',
  'device',
  'branch',
  'area',
  'table',
  'menu',
  'order',
  'payment',
  'payout_account',
  'shift',
  'print',
  'report',
  'settings',
] as const;
export type AuditDomain = (typeof AUDIT_DOMAINS)[number];

export const auditQuerySchema = z.strictObject({
  branchId: uuidSchema.optional(),
  domain: z.enum(AUDIT_DOMAINS).optional(),
  actorId: uuidSchema.optional(),
  /** Id of the last entry already shown: the page continues after it. */
  before: uuidSchema.optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

export type AuditActorType = 'user' | 'system' | 'webhook' | 'guest' | 'platform';

export interface AuditEntryView {
  readonly id: string;
  readonly createdAt: string;
  readonly action: string;
  readonly actorType: AuditActorType;
  readonly actorId: string | null;
  /** Display name of a staff actor; null for guests, webhooks and the system. */
  readonly actorName: string | null;
  readonly branchId: string | null;
  readonly branchName: string | null;
  readonly entityType: string | null;
  readonly entityId: string | null;
  /** Small facts recorded with the action (ids, amounts) — never secrets. */
  readonly data: Readonly<Record<string, unknown>>;
  readonly ip: string | null;
}

export interface AuditPageView {
  readonly entries: readonly AuditEntryView[];
  /** Pass as `before` to load older entries; null on the last page. */
  readonly nextBefore: string | null;
}
