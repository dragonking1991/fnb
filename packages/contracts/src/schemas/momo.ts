import { z } from 'zod';
import { currentPasswordSchema, uuidSchema } from './common.js';

/**
 * MoMo wallet payments (`momo` module, MoMo Payment Gateway v2, captureWallet).
 * The shop brings its own MoMo Business credentials; money lands in the
 * shop's MoMo merchant wallet, never in ours.
 */
export const MOMO_ENVIRONMENTS = ['sandbox', 'production'] as const;
export type MomoEnvironment = (typeof MOMO_ENVIRONMENTS)[number];

export const MOMO_RULES = {
  /** MoMo captureWallet accepts 1,000 – 50,000,000 VND per transaction. */
  minVnd: 1_000,
  maxVnd: 50_000_000,
  /** New production credentials wait this long before payments use them. */
  coolingOffHours: 24,
} as const;

export const momoPartnerCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{4,40}$/);
const momoKeySchema = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`));

/** Saving credentials always files a new merchant row; old rows stay until disabled. */
export const saveMomoMerchantRequestSchema = z.strictObject({
  environment: z.enum(MOMO_ENVIRONMENTS),
  partnerCode: momoPartnerCodeSchema,
  accessKey: momoKeySchema(8, 64),
  secretKey: momoKeySchema(16, 128),
  currentPassword: currentPasswordSchema.optional(),
});
export type SaveMomoMerchantRequest = z.infer<typeof saveMomoMerchantRequestSchema>;

export const disableMomoMerchantRequestSchema = z.strictObject({
  currentPassword: currentPasswordSchema.optional(),
});
export type DisableMomoMerchantRequest = z.infer<typeof disableMomoMerchantRequestSchema>;

export const momoMerchantParamsSchema = z.strictObject({ id: uuidSchema });

export const MOMO_MERCHANT_STATES = ['cooling_off', 'live', 'disabled'] as const;
export type MomoMerchantState = (typeof MOMO_MERCHANT_STATES)[number];

export interface MomoMerchantView {
  readonly id: string;
  readonly environment: MomoEnvironment;
  readonly partnerCode: string;
  /** Last characters of the secret key, for recognition only. */
  readonly secretHint: string;
  readonly state: MomoMerchantState;
  /** The merchant new MoMo payments are created with. */
  readonly inUse: boolean;
  readonly activatesAt: string;
  readonly createdAt: string;
  readonly createdBy: string | null;
  readonly lastIpnAt: string | null;
}

export interface MomoSettingsView {
  /** False when the server has no public URL for MoMo to call back. */
  readonly serverReady: boolean;
  /** Sandbox credentials are refused on production servers. */
  readonly sandboxAllowed: boolean;
  readonly merchants: readonly MomoMerchantView[];
}

export const MOMO_PAYMENT_STATUSES = [
  'pending',
  'succeeded',
  'failed',
  'cancelled',
  'needs_review',
] as const;
export type MomoPaymentStatus = (typeof MOMO_PAYMENT_STATUSES)[number];

/** A MoMo payment for one round's exact unpaid balance (computed server-side). */
export interface MomoPaymentView {
  readonly id: string;
  readonly status: MomoPaymentStatus;
  readonly amountVnd: number;
  readonly orderVersion: number;
  readonly expiresAt: string;
  /** Payload to render as a QR code; the guest scans it with the MoMo app. */
  readonly qrCode: string | null;
  /** MoMo web checkout page (https). */
  readonly payUrl: string | null;
  /** Opens the MoMo app directly on the same phone (`momo://`). */
  readonly deeplink: string | null;
  readonly sandbox: boolean;
}

export const momoPaymentParamsSchema = z.strictObject({
  branchId: uuidSchema,
  orderId: uuidSchema,
  paymentId: uuidSchema,
});
