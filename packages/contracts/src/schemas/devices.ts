import { z } from 'zod';
import { plainText, tenantCodeSchema, uuidSchema } from './common.js';

export const deviceKindSchema = z.enum(['pos', 'waiter', 'kds', 'hub', 'owner']);
export type DeviceKind = z.infer<typeof deviceKindSchema>;

export const createDeviceEnrollmentRequestSchema = z.strictObject({
  branchId: uuidSchema,
  name: plainText(60),
  kind: deviceKindSchema,
});
export type CreateDeviceEnrollmentRequest = z.infer<typeof createDeviceEnrollmentRequestSchema>;

export const deviceEnrollmentRequestSchema = z.strictObject({
  tenantCode: tenantCodeSchema,
  code: z.string().regex(/^[0-9]{10}$/),
});
export type DeviceEnrollmentRequest = z.infer<typeof deviceEnrollmentRequestSchema>;

export const deviceIdParamsSchema = z.strictObject({ id: uuidSchema });

export interface DeviceEnrollmentCreated {
  readonly deviceId: string;
  readonly code: string;
  readonly expiresAt: string;
}

export interface DeviceEnrollmentResult {
  readonly deviceId: string;
  readonly deviceSecret: string;
  readonly branchId: string;
  readonly kind: DeviceKind;
}

export interface DeviceView {
  readonly id: string;
  readonly branchId: string;
  readonly branchName: string;
  readonly name: string;
  readonly kind: DeviceKind;
  readonly status: 'pending' | 'active' | 'revoked';
  readonly createdAt: string;
  readonly enrolledAt: string | null;
  readonly revokedAt: string | null;
}
