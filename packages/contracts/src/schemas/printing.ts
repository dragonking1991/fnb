import { z } from 'zod';
import { uuidSchema } from './common.js';
import type { OrderView } from './orders.js';
import type { PaymentMethod } from './payments.js';
import { roundsSnapshotSchema } from './table-bill.js';

/** A round's kitchen/bar ticket, a provisional bill, or the receipt once paid. */
export const PRINT_JOB_KINDS = ['kitchen_ticket', 'bill', 'receipt'] as const;
export type PrintJobKind = (typeof PRINT_JOB_KINDS)[number];

/** Where a category's dishes are made; kitchen tickets are split per station. */
export const PRINT_STATIONS = ['kitchen', 'bar'] as const;
export type PrintStation = (typeof PRINT_STATIONS)[number];

export const PRINT_LIMITS = {
  /** Copies of one document (the original included); reprints are numbered and audited. */
  copiesMax: 20,
  /** A hub that reconnects later than this does not print stale tickets. */
  pendingWindowMinutes: 120,
  pendingMax: 50,
  /** An unconfirmed claim goes back to the queue after this (lost reply, crashed hub). */
  leaseMinutes: 2,
  /** Claims per job, so a hub that cannot confirm does not print it forever. */
  claimsMax: 3,
} as const;

export const printJobParamsSchema = z.strictObject({ branchId: uuidSchema, jobId: uuidSchema });

/** Prints the provisional bill of exactly the rounds (and versions) on screen. */
export const printBillRequestSchema = z.strictObject({ rounds: roundsSnapshotSchema });
export type PrintBillRequest = z.infer<typeof printBillRequestSchema>;

/** A job a print hub has not claimed yet. */
export interface PrintJobRef {
  readonly id: string;
  readonly kind: PrintJobKind;
  /** 1 = original; n > 1 is printed as "REPRINT #(n - 1)". */
  readonly copy: number;
  /** ISO 8601. */
  readonly createdAt: string;
}

export interface PrintRequestedView {
  readonly jobId: string;
  readonly copy: number;
  /** A print hub of the branch is connected right now. */
  readonly hubOnline: boolean;
}

/**
 * What a print hub renders. Only the hub that claims the job first gets it,
 * so a ticket is printed once even with several hubs online.
 */
export interface PrintDocumentView {
  readonly jobId: string;
  readonly kind: PrintJobKind;
  readonly copy: number;
  readonly shopName: string;
  readonly branchName: string;
  readonly branchAddress: string | null;
  readonly tableName: string | null;
  /** Who asked for the print or sent the round; null for automatic prints from the bank. */
  readonly staffName: string | null;
  /** ISO 8601: when the job was created. */
  readonly createdAt: string;
  /** Oldest first; voided lines included (receipts leave them out, tickets strike them). */
  readonly orders: readonly OrderView[];
  /** Station of each line, by item id. */
  readonly stations: Readonly<Record<string, PrintStation>>;
  /** Net amount per method (refunds subtracted), in a fixed method order. */
  readonly payments: readonly { readonly method: PaymentMethod; readonly amountVnd: number }[];
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly paidVnd: number;
  readonly dueVnd: number;
}

/** Realtime `print.job` (print hubs of the branch only). */
export interface PrintJobEvent {
  readonly branchId: string;
  readonly jobId: string;
  readonly kind: PrintJobKind;
  readonly copy: number;
}

export interface PrintJobLogView {
  readonly id: string;
  readonly kind: PrintJobKind;
  readonly copy: number;
  readonly orderCodes: readonly string[];
  readonly tableName: string | null;
  readonly requestedByName: string | null;
  readonly createdAt: string;
  readonly printedAt: string | null;
  readonly printedDeviceName: string | null;
}

export interface PrintActivityView {
  /** A print hub of the branch is connected right now. */
  readonly hubOnline: boolean;
  /** Unclaimed jobs younger than the pending window. */
  readonly waiting: number;
  /** The last 24 hours, newest first (at most 100). */
  readonly jobs: readonly PrintJobLogView[];
}
