import { z } from 'zod';
import { plainText, uuidSchema } from './common.js';

export const cashVoucherRequestSchema = z.strictObject({
  shiftId: uuidSchema,
  kind: z.enum(['in', 'out']),
  amountVnd: z.int().min(1).max(1_000_000_000),
  category: plainText(40, 0).default(''),
  reason: plainText(200, 3),
});
export const cashVoucherDecisionSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
});
export const cashVoucherParamsSchema = z.strictObject({
  branchId: uuidSchema,
  voucherId: uuidSchema,
});
export const cashVoucherListQuerySchema = z.strictObject({
  after: uuidSchema.optional(),
});
export interface CashVoucherView extends z.infer<typeof cashVoucherRequestSchema> {
  readonly id: string;
  readonly branchId: string;
  readonly status: 'pending' | 'approved' | 'rejected';
  readonly createdBy: string;
  readonly createdAt: string;
  readonly approvedBy: string | null;
}
export interface CashVoucherList {
  readonly vouchers: readonly CashVoucherView[];
  readonly nextCursor: string | null;
}
