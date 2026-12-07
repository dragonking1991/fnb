import { z } from 'zod';
import { plainText, uuidSchema } from './common.js';
import type { PaymentProvider } from './payments.js';

export const PAYMENT_REVIEW_LIMITS = {
  /** Unresolved transfers listed at once (oldest first). */
  listMax: 100,
  /** Unpaid rounds offered as a match for one transfer. */
  candidatesMax: 20,
  noteMax: 200,
} as const;

/** Why a reviewer sets an incoming transfer aside instead of booking it. */
export const PAYMENT_REVIEW_DISMISS_REASONS = [
  'not_a_sale',
  'refunded',
  'duplicate',
  'other',
] as const;
export type PaymentReviewDismissReason = (typeof PAYMENT_REVIEW_DISMISS_REASONS)[number];

export const paymentReviewParamsSchema = z.strictObject({ id: uuidSchema });

/**
 * Books a verified incoming transfer that matched no QR automatically onto
 * one unpaid round. The amount is never sent: it is what the bank reported.
 */
export const matchBankTransactionRequestSchema = z.strictObject({
  branchId: uuidSchema,
  orderId: uuidSchema,
});
export type MatchBankTransactionRequest = z.infer<typeof matchBankTransactionRequestSchema>;

export const dismissBankTransactionRequestSchema = z.strictObject({
  reason: z.enum(PAYMENT_REVIEW_DISMISS_REASONS),
  note: plainText(PAYMENT_REVIEW_LIMITS.noteMax).optional(),
});
export type DismissBankTransactionRequest = z.infer<typeof dismissBankTransactionRequestSchema>;

/** An unpaid round a transfer could settle (balance ≥ transfer amount). */
export interface PaymentReviewCandidateView {
  readonly branchId: string;
  readonly branchName: string;
  readonly orderId: string;
  readonly tableName: string | null;
  readonly totalVnd: number;
  readonly balanceVnd: number;
  readonly openedAt: string;
  /** The transfer pays the balance exactly. */
  readonly exact: boolean;
}

/** An incoming bank transfer that needs a person to decide. */
export interface PaymentReviewItemView {
  readonly id: string;
  readonly provider: PaymentProvider;
  readonly amountVnd: number;
  /** Transfer description as typed by the payer (untrusted, plain text). */
  readonly content: string;
  readonly accountTail: string;
  readonly receivedAt: string;
  readonly occurredAt: string | null;
  /** Matching rule that failed (e.g. `amount_mismatch`, `intent_expired`). */
  readonly reason: string;
  /** The round of the QR code the payer most likely scanned, when still unpaid. */
  readonly suggestion: PaymentReviewCandidateView | null;
}

export interface PaymentReviewResolvedView {
  readonly id: string;
  readonly status: 'matched' | 'ignored';
  readonly orderId: string | null;
  /** Order status after booking (`paid` once nothing is left to pay). */
  readonly orderStatus: string | null;
}
