import { z } from 'zod';
import { plainText, uuidSchema, VND_MAX } from './common.js';

export const treatmentPackageCreateSchema = z.strictObject({
  customerId: uuidSchema,
  name: plainText(80),
  sessions: z.int().min(1).max(100),
  priceVnd: z.int().min(1).max(VND_MAX),
  expiresOn: z.iso.date().nullable(),
});
export type TreatmentPackageCreate = z.infer<typeof treatmentPackageCreateSchema>;

export const treatmentPackageListQuerySchema = z.strictObject({
  customerId: uuidSchema.optional(),
  after: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export interface TreatmentPackageView extends TreatmentPackageCreate {
  readonly id: string;
  readonly branchId: string;
  readonly customerName: string;
  readonly sessionsRemaining: number;
  readonly purchasedAt: string;
  readonly status: 'active' | 'exhausted' | 'expired';
}

export interface TreatmentPackageList {
  readonly packages: readonly TreatmentPackageView[];
  readonly nextCursor: string | null;
}

export const treatmentPackageParamsSchema = z.strictObject({
  branchId: uuidSchema,
  packageId: uuidSchema,
});

export const treatmentPackageRefundRequestSchema = z.strictObject({
  appointmentId: uuidSchema,
  reason: plainText(200, 3),
});
export const treatmentPackageRefundDecisionSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
});
export const treatmentPackageRefundParamsSchema = z.strictObject({
  branchId: uuidSchema,
  refundId: uuidSchema,
});
export interface TreatmentPackageRefundView {
  readonly id: string;
  readonly appointmentId: string;
  readonly packageName: string;
  readonly customerName: string;
  readonly reason: string;
  readonly requestedBy: string;
  readonly status: 'pending' | 'approved' | 'rejected';
}
export interface TreatmentPackageRefundList {
  readonly refunds: readonly TreatmentPackageRefundView[];
  readonly nextCursor: string | null;
}
