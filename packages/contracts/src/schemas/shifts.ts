import { z } from 'zod';
import { uuidSchema } from './common.js';

const cashAmount = z.int().min(0).max(1_000_000_000);
export const openShiftRequestSchema = z.strictObject({ openingCashVnd: cashAmount });
export const closeShiftRequestSchema = z.strictObject({ countedCashVnd: cashAmount });
export const collectCashRequestSchema = z.strictObject({
  shiftId: uuidSchema,
  receivedCashVnd: cashAmount,
  version: z.int().min(1),
});

export interface ShiftView {
  readonly id: string;
  readonly branchId: string;
  readonly status: 'open' | 'closed';
  readonly openedBy: string;
  readonly openedAt: string;
  readonly openingCashVnd: number;
  readonly closedAt: string | null;
  readonly countedCashVnd: number | null;
  /** Hidden until the counted amount has been committed. */
  readonly expectedCashVnd: number | null;
}

export interface CashPaymentView {
  readonly orderId: string;
  readonly amountVnd: number;
  readonly changeVnd: number;
}

/** Shifts opened between from and to (branch local days, at most 31 days). */
export const shiftListQuerySchema = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine(
    (q) => q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 30 * 86_400_000,
    'range',
  );
export type ShiftListQuery = z.infer<typeof shiftListQuerySchema>;

export interface ShiftSummaryView {
  readonly id: string;
  readonly status: 'open' | 'closed';
  readonly openedByName: string;
  readonly openedAt: string;
  readonly openingCashVnd: number;
  readonly closedByName: string | null;
  readonly closedAt: string | null;
  readonly countedCashVnd: number | null;
  /** Null while the shift is open (blind count). */
  readonly expectedCashVnd: number | null;
  /** counted − expected once closed. */
  readonly differenceVnd: number | null;
  readonly paymentsVnd: number;
}
