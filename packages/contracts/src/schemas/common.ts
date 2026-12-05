import { z } from 'zod';
import { LOCALES, PLANS, SURFACES } from '../surfaces.js';
import { sanitizePlainText } from '../text.js';

export const uuidSchema = z.uuid();
export const localeSchema = z.enum(LOCALES);
export const surfaceSchema = z.enum(SURFACES);
export const planSchema = z.enum(PLANS);

/** Store code typed at login (like KiotViet "tên gian hàng"). */
export const tenantCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{2,30}$/, 'invalid_tenant_code');

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,40}$/, 'invalid_username');

/**
 * New passwords: length-based policy (NIST SP 800-63B), no composition
 * rules; upper bound prevents hashing DoS.
 */
export const newPasswordSchema = z.string().min(10).max(128);

/**
 * The signed-in user's own password, re-entered to confirm a sensitive action
 * (granting sensitive permissions, resetting someone's password, changing
 * their own). Staff actions only need it after the API answers
 * `reauth_required`; a success unlocks a short window.
 */
export const currentPasswordSchema = z.string().min(1).max(128);

/** Highest amount a single price may hold. */
export const VND_MAX = 1_000_000_000;

/** Amounts are integer VND (no minor unit) — never floats. */
export const vndSchema = z.int().min(0).max(VND_MAX);

/** Sanitised single-line plain text with a hard length limit. */
export const plainText = (max: number, min = 1) =>
  z
    .string()
    .max(max * 4)
    .transform((s) => sanitizePlainText(s))
    .pipe(z.string().min(min).max(max));

export const paginationQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(200).optional(),
});

export const hasNoDuplicates = (
  values: readonly string[],
  key: (v: string) => string = (v) => v,
): boolean => new Set(values.map(key)).size === values.length;

/** Distinct ids (`min` = 0 allows an empty list, e.g. "no option groups"). */
export const idList = (max: number, min = 1) =>
  z
    .array(uuidSchema)
    .min(min)
    .max(max)
    .refine((ids) => hasNoDuplicates(ids), 'duplicate_ids');
