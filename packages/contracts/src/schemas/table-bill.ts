import { z } from 'zod';
import {
  currentPasswordSchema,
  plainText,
  usernameSchema,
  uuidSchema,
  vndSchema,
} from './common.js';
import type { OrderView, TableStatus } from './orders.js';

export const TABLE_BILL_LIMITS = {
  /** Unpaid rounds one table may hold in a request snapshot. */
  roundsMax: 50,
  reasonMax: 200,
  /** Lines moved to a new round in one split. */
  splitItemsMax: 50,
  discountPercentMax: 100,
} as const;

export const orderItemParamsSchema = z.strictObject({
  branchId: uuidSchema,
  orderId: uuidSchema,
  itemId: uuidSchema,
});

/**
 * A colleague signs in on the same device to approve a sensitive change
 * (void, discount). The server checks the password with the login lockout,
 * then that the approver holds the permission for the branch and is not the
 * person asking.
 */
export const approvalSchema = z.strictObject({
  username: usernameSchema,
  password: currentPasswordSchema,
});
export type Approval = z.infer<typeof approvalSchema>;

/**
 * The rounds (and their versions) on screen when the cashier acted. Anything
 * added, paid or changed since then is refused with 409 `bill_changed`, so a
 * second device can never be overwritten silently.
 */
export const roundsSnapshotSchema = z
  .array(z.strictObject({ orderId: uuidSchema, version: z.int().min(1) }))
  .min(1)
  .max(TABLE_BILL_LIMITS.roundsMax)
  .refine(
    (rounds) => new Set(rounds.map((r) => r.orderId)).size === rounds.length,
    'duplicate_ids',
  );
export type RoundsSnapshot = z.infer<typeof roundsSnapshotSchema>;

/** Unpaid rounds of one table, oldest first, with the amounts still owed. */
export interface TableBillView {
  readonly table: {
    readonly id: string;
    readonly name: string;
    readonly status: TableStatus;
  };
  readonly orders: readonly OrderView[];
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly paidVnd: number;
  /** `totalVnd - paidVnd`. */
  readonly dueVnd: number;
}

/** Whole line only; the reason is printed on the kitchen screen's history and the audit log. */
export const voidItemRequestSchema = z.strictObject({
  version: z.int().min(1),
  reason: plainText(TABLE_BILL_LIMITS.reasonMax),
  approval: approvalSchema,
});
export type VoidItemRequest = z.infer<typeof voidItemRequestSchema>;

export const DISCOUNT_KINDS = ['percent', 'amount'] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

/**
 * Sets the discount of the whole table bill (0 removes it). A percentage
 * applies to every round; an amount is spread over the rounds, oldest first.
 * Any discount above zero needs an approver.
 */
export const tableDiscountRequestSchema = z
  .strictObject({
    rounds: roundsSnapshotSchema,
    kind: z.enum(DISCOUNT_KINDS),
    value: vndSchema,
    reason: plainText(TABLE_BILL_LIMITS.reasonMax),
    approval: approvalSchema.optional(),
  })
  .refine((d) => d.kind !== 'percent' || d.value <= TABLE_BILL_LIMITS.discountPercentMax, {
    path: ['value'],
    message: 'percent_out_of_range',
  })
  .refine((d) => d.value === 0 || d.approval !== undefined, {
    path: ['approval'],
    message: 'approval_required',
  });
export type TableDiscountRequest = z.infer<typeof tableDiscountRequestSchema>;

/** Moves every unpaid round to a free table (`transfer`) or onto a busy one (`merge`). */
export const moveTableRequestSchema = z.strictObject({
  rounds: roundsSnapshotSchema,
  targetTableId: uuidSchema,
});
export type MoveTableRequest = z.infer<typeof moveTableRequestSchema>;

/** Moves whole lines of one round into a new round on the same table (separate bill). */
export const splitOrderRequestSchema = z.strictObject({
  version: z.int().min(1),
  itemIds: z
    .array(uuidSchema)
    .min(1)
    .max(TABLE_BILL_LIMITS.splitItemsMax)
    .refine((ids) => new Set(ids).size === ids.length, 'duplicate_ids'),
});
export type SplitOrderRequest = z.infer<typeof splitOrderRequestSchema>;

/** Tenders taken at the counter; bank transfers go through VietQR or the review queue. */
export const COUNTER_PAYMENT_METHODS = ['cash', 'card', 'other'] as const;
export type CounterPaymentMethod = (typeof COUNTER_PAYMENT_METHODS)[number];

/**
 * One tender against some or all unpaid rounds of a table (oldest first).
 * Partial amounts are allowed (split tender); cash records the shift drawer.
 */
export const tablePaymentRequestSchema = z
  .strictObject({
    rounds: roundsSnapshotSchema,
    method: z.enum(COUNTER_PAYMENT_METHODS),
    /** 0 only settles a bill of free items (nothing due). */
    amountVnd: vndSchema.min(0),
    /** Cash handed over; the change is computed by the server. */
    receivedCashVnd: vndSchema.optional(),
  })
  .refine((p) => (p.method === 'cash') === (p.receivedCashVnd !== undefined), {
    path: ['receivedCashVnd'],
    message: 'cash_only',
  })
  .refine((p) => p.receivedCashVnd === undefined || p.receivedCashVnd >= p.amountVnd, {
    path: ['receivedCashVnd'],
    message: 'not_enough_cash',
  });
export type TablePaymentRequest = z.infer<typeof tablePaymentRequestSchema>;

export interface TablePaymentView {
  readonly amountVnd: number;
  readonly changeVnd: number;
  /** Still owed on the rounds that were paid against. */
  readonly remainingVnd: number;
  /** Every round is settled and the table is free again. */
  readonly tableReleased: boolean;
}

export interface TableMovedView {
  readonly fromTableId: string;
  readonly toTableId: string;
  readonly orderIds: readonly string[];
}
