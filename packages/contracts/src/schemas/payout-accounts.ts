import { z } from 'zod';
import { sanitizePlainText } from '../text.js';
import { currentPasswordSchema, uuidSchema } from './common.js';

/** Common VietQR (NAPAS 247) member banks; any other 6-digit BIN is accepted too. */
export const VIETQR_BANKS = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970443', name: 'SHB' },
  { bin: '970431', name: 'Eximbank' },
  { bin: '970426', name: 'MSB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970440', name: 'SeABank' },
  { bin: '970449', name: 'LPBank' },
  { bin: '970428', name: 'Nam A Bank' },
  { bin: '970409', name: 'Bac A Bank' },
  { bin: '970425', name: 'ABBANK' },
  { bin: '970412', name: 'PVcomBank' },
  { bin: '970452', name: 'KienlongBank' },
  { bin: '970454', name: 'BVBank' },
] as const;

export function bankNameOf(bin: string): string | null {
  return VIETQR_BANKS.find((bank) => bank.bin === bin)?.name ?? null;
}

/**
 * Bank account holder names are printed in capitals without diacritics
 * ("NGUYỄN VĂN A" → "NGUYEN VAN A"), the form banks and VietQR apps show.
 */
export function normalizeAccountName(value: string): string {
  return sanitizePlainText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const bankBinSchema = z.string().regex(/^[0-9]{6}$/);
export const bankAccountNumberSchema = z
  .string()
  .max(60)
  .transform((value) => value.replace(/[\s.-]/g, ''))
  .pipe(z.string().regex(/^[0-9A-Za-z]{4,30}$/));
export const bankAccountNameSchema = z
  .string()
  .max(280)
  .transform(normalizeAccountName)
  .pipe(z.string().regex(/^[A-Z0-9 ]{2,70}$/));

/**
 * Step 1 of a payout-account change (H2): the owner re-enters their password.
 * The account stays unusable until it is approved on an enrolled device
 * (step 2), and then for a 24-hour cooling-off period.
 */
export const createPayoutAccountRequestSchema = z.strictObject({
  bankBin: bankBinSchema,
  accountNumber: bankAccountNumberSchema,
  accountName: bankAccountNameSchema,
  currentPassword: currentPasswordSchema.optional(),
});
export type CreatePayoutAccountRequest = z.infer<typeof createPayoutAccountRequestSchema>;

/** Step 2, sent from an enrolled POS or owner device: the password is always required. */
export const verifyPayoutAccountRequestSchema = z.strictObject({
  currentPassword: currentPasswordSchema,
});
export type VerifyPayoutAccountRequest = z.infer<typeof verifyPayoutAccountRequestSchema>;

export const disablePayoutAccountRequestSchema = z.strictObject({
  currentPassword: currentPasswordSchema.optional(),
});
export type DisablePayoutAccountRequest = z.infer<typeof disablePayoutAccountRequestSchema>;

export const payoutAccountParamsSchema = z.strictObject({ id: uuidSchema });

/** Hours a request waits for its device approval, and the cooling-off after it. */
export const PAYOUT_ACCOUNT_RULES = { approvalHours: 24, coolingOffHours: 24 } as const;

export const PAYOUT_ACCOUNT_STATES = [
  'awaiting_device',
  'cooling_off',
  'live',
  'expired',
  'disabled',
] as const;
export type PayoutAccountState = (typeof PAYOUT_ACCOUNT_STATES)[number];

export interface PayoutAccountView {
  readonly id: string;
  readonly bankBin: string;
  readonly bankName: string | null;
  readonly accountNumber: string;
  readonly accountName: string;
  readonly state: PayoutAccountState;
  /** The account new VietQR codes are issued for. */
  readonly inUse: boolean;
  readonly createdAt: string;
  readonly createdBy: string | null;
  /** Step 2 must happen before this time. */
  readonly approveBefore: string | null;
  readonly verifiedAt: string | null;
  readonly verifiedBy: string | null;
  readonly verifiedDevice: string | null;
  /** Usable from this time (end of the cooling-off). */
  readonly activatesAt: string | null;
  readonly disabledAt: string | null;
  readonly disabledBy: string | null;
}
