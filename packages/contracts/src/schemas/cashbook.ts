import { z } from 'zod';
import { plainText, uuidSchema, VND_MAX } from './common.js';

export const CASHBOOK_METHODS = ['cash', 'bank_transfer', 'card', 'momo', 'other'] as const;
export type CashbookMethod = (typeof CASHBOOK_METHODS)[number];
export const cashbookKindSchema = z.enum(['in', 'out']);
export type CashbookKind = z.infer<typeof cashbookKindSchema>;

export const cashbookCategoryRequestSchema = z.strictObject({
  kind: cashbookKindSchema,
  name: plainText(60),
});
export const cashbookCategoryUpdateSchema = z
  .strictObject({
    name: plainText(60).optional(),
    isActive: z.boolean().optional(),
    version: z.int().min(1),
  })
  .refine((v) => v.name !== undefined || v.isActive !== undefined, {
    message: 'nothing_to_update',
  });
export const cashbookCategoryParamsSchema = z.strictObject({ categoryId: uuidSchema });
export interface CashbookCategoryView {
  readonly id: string;
  readonly kind: CashbookKind;
  readonly name: string;
  readonly isActive: boolean;
  readonly version: number;
}
export interface CashbookCategoryList {
  readonly categories: readonly CashbookCategoryView[];
}

export const cashbookEntryRequestSchema = z.strictObject({
  kind: cashbookKindSchema,
  categoryId: uuidSchema,
  amountVnd: z.int().min(1).max(VND_MAX),
  method: z.enum(CASHBOOK_METHODS),
  occurredOn: z.iso.date(),
  reason: plainText(200, 3),
});
export type CashbookEntryRequest = z.infer<typeof cashbookEntryRequestSchema>;
export const cashbookDecisionSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
});
export const cashbookEntryParamsSchema = z.strictObject({
  branchId: uuidSchema,
  entryId: uuidSchema,
});
export const cashbookEntryListQuerySchema = z.strictObject({
  after: uuidSchema.optional(),
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
});
export interface CashbookEntryView extends CashbookEntryRequest {
  readonly id: string;
  readonly branchId: string;
  readonly categoryName: string;
  readonly status: 'pending' | 'approved' | 'rejected';
  readonly createdBy: string;
  readonly createdAt: string;
  readonly approvedBy: string | null;
}
export interface CashbookEntryList {
  readonly entries: readonly CashbookEntryView[];
  readonly nextCursor: string | null;
}

export const cashbookSummaryQuerySchema = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine(
    ({ from, to }) => {
      const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
      return days >= 0 && days <= 366;
    },
    { message: 'range_must_be_1_to_367_days' },
  );
export interface CashbookSummaryView {
  readonly from: string;
  readonly to: string;
  readonly timezone: string;
  /** Approved cashbook entries only. */
  readonly inVnd: number;
  readonly outVnd: number;
  readonly pendingCount: number;
  readonly categories: readonly {
    readonly categoryId: string;
    readonly name: string;
    readonly kind: CashbookKind;
    readonly amountVnd: number;
    readonly count: number;
  }[];
  /** Read-only figures reused from payments and approved shift vouchers. */
  readonly salesVnd: number;
  readonly shiftVoucherInVnd: number;
  readonly shiftVoucherOutVnd: number;
  /** salesVnd + all approved inflows − all approved outflows. */
  readonly netVnd: number;
}
