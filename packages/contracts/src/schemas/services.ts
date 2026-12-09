import { z } from 'zod';
import { plainText, uuidSchema, VND_MAX } from './common.js';
export const quoteItemSchema = z.strictObject({
  name: plainText(120),
  quantity: z.int().min(1).max(10000),
  unitPriceVnd: z.int().min(1).max(VND_MAX),
});
export const quoteRequestSchema = z
  .strictObject({
    customerId: uuidSchema,
    title: plainText(120),
    items: z.array(quoteItemSchema).min(1).max(50),
  })
  .refine(
    (v) => v.items.reduce((sum, item) => sum + item.quantity * item.unitPriceVnd, 0) <= VND_MAX,
    'quote_total_too_large',
  );
export const quoteRevisionSchema = quoteRequestSchema.extend({ version: z.int().positive() });
export const quotePublishSchema = z.strictObject({
  version: z.int().positive(),
  validDays: z.int().min(1).max(30),
});
export const quoteParamsSchema = z.strictObject({ branchId: uuidSchema, quoteId: uuidSchema });
export const quoteTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{100,200}$/);
export const quoteAcceptSchema = z.strictObject({
  version: z.int().positive(),
  accepted: z.literal(true),
});
export interface QuoteView {
  readonly id: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly title: string;
  readonly version: number;
  readonly items: readonly z.infer<typeof quoteItemSchema>[];
  readonly totalVnd: number;
  readonly acceptedVersion: number | null;
  readonly expiresAt: string | null;
  readonly offeredVersion: number | null;
}
export type PublicQuoteView = Pick<
  QuoteView,
  'title' | 'version' | 'items' | 'totalVnd' | 'expiresAt'
> & { readonly accepted: boolean };
export const milestoneRequestSchema = z.strictObject({ name: plainText(120), dueOn: z.iso.date() });
export const milestoneDecisionSchema = z.strictObject({ version: z.int().positive() });
export const installmentPlanSchema = z.strictObject({
  installments: z
    .array(
      z.strictObject({
        name: plainText(80),
        amountVnd: z.int().positive().max(VND_MAX),
        dueOn: z.iso.date(),
      }),
    )
    .min(1)
    .max(24),
});
export const installmentReconcileSchema = z.strictObject({
  bankTransactionId: uuidSchema,
  reason: plainText(200, 3),
});
export interface MilestoneView {
  readonly id: string;
  readonly name: string;
  readonly dueOn: string;
  readonly done: boolean;
  readonly version: number;
}
export interface InstallmentView {
  readonly id: string;
  readonly name: string;
  readonly amountVnd: number;
  readonly dueOn: string;
  readonly paidVnd: number;
}
