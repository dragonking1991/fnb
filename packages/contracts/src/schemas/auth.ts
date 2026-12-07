import { z } from 'zod';
import type { PermissionKey } from '../permissions.js';
import type { Plan } from '../surfaces.js';
import {
  currentPasswordSchema,
  newPasswordSchema,
  tenantCodeSchema,
  usernameSchema,
  uuidSchema,
} from './common.js';

/** Opaque refresh token: `rt1.<tenantId>.<sessionId>.<256-bit secret>`. */
export const REFRESH_TOKEN_PATTERN =
  /^rt1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{43}$/;

const loginCredentialsSchema = z.strictObject({
  tenantCode: tenantCodeSchema,
  username: usernameSchema,
  // Existing passwords are only bounded (hash-DoS); policy applies on change.
  password: z.string().min(1).max(128),
});

export const loginRequestSchema = loginCredentialsSchema.extend({
  deviceId: uuidSchema,
  deviceSecret: z
    .string()
    .min(43)
    .max(43)
    .regex(/^[A-Za-z0-9_-]+$/),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const webLoginRequestSchema = loginCredentialsSchema;
export type WebLoginRequest = z.infer<typeof webLoginRequestSchema>;

/** Self-service change; every other session of the user is signed out. */
export const changePasswordRequestSchema = z
  .strictObject({ currentPassword: currentPasswordSchema, newPassword: newPasswordSchema })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'password_unchanged',
    path: ['newPassword'],
  });
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const refreshRequestSchema = z.strictObject({
  refreshToken: z.string().max(200).regex(REFRESH_TOKEN_PATTERN),
});
export type RefreshRequest = z.infer<typeof refreshRequestSchema>;

export interface AuthTokens {
  readonly tokenType: 'Bearer';
  readonly accessToken: string;
  readonly accessTokenExpiresAt: string;
  readonly refreshToken: string;
  readonly refreshTokenExpiresAt: string;
}

/** `*` = every branch of the tenant (owner); otherwise an explicit list. */
export type BranchScope = '*' | readonly string[];

export interface MeResponse {
  readonly user: { readonly id: string; readonly username: string; readonly displayName: string };
  readonly tenant: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly plan: Plan;
  };
  readonly roles: readonly string[];
  readonly permissions: readonly PermissionKey[];
  readonly branchScope: BranchScope;
}
