import { z } from 'zod';
import { uuidSchema } from './common.js';

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'other', 'momo'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_PROVIDERS = ['sepay', 'casso'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

/** The amount is never sent by the client: it is the order's unpaid balance. */
export const createPaymentIntentRequestSchema = z.strictObject({
  bankAccountId: uuidSchema.optional(),
});

export interface PaymentIntentView {
  readonly id: string;
  readonly code: string;
  readonly amountVnd: number;
  /** Order version the amount was taken from; a newer version makes the code stale. */
  readonly orderVersion: number;
  readonly expiresAt: string;
  /** EMVCo/NAPAS VietQR payload, rendered as a QR image by the client. */
  readonly qrPayload: string;
  readonly bank: {
    readonly bin: string;
    /** Display name of a common VietQR bank; null for any other BIN. */
    readonly name: string | null;
    readonly accountNumber: string;
    readonly accountName: string;
  };
}

/**
 * Provider-neutral bank transaction extracted from a verified webhook.
 * Only `direction === 'in'` transactions can ever settle a payment intent.
 */
export interface BankTransaction {
  readonly provider: PaymentProvider;
  readonly providerTxnId: string;
  readonly accountNumber: string;
  readonly direction: 'in' | 'out';
  readonly amountVnd: number;
  readonly content: string;
  readonly occurredAt: string | null;
}

/** SePay webhook body (unknown fields are stripped, not trusted). */
export const sepayWebhookSchema = z.object({
  id: z.int().positive(),
  gateway: z.string().max(100),
  transactionDate: z.string().max(40),
  accountNumber: z.string().max(40),
  subAccount: z.string().max(40).nullish(),
  code: z.string().max(100).nullish(),
  content: z.string().max(1000),
  transferType: z.enum(['in', 'out']),
  transferAmount: z.int().nonnegative(),
  accumulated: z.int().nullish(),
  referenceCode: z.string().max(100).nullish(),
  description: z.string().max(2000).nullish(),
});
export type SepayWebhook = z.infer<typeof sepayWebhookSchema>;
