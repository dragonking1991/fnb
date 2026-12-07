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
