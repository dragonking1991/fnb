import { z } from 'zod';
import { plainText, uuidSchema, VND_MAX } from './common.js';
export const membershipRequestSchema = z
  .strictObject({
    customerId: uuidSchema,
    name: plainText(80),
    kind: z.enum(['sessions', 'time']),
    sessions: z.int().min(1).max(1000).nullable(),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    priceVnd: z.int().min(1).max(VND_MAX),
  })
  .refine(
    (v) =>
      (v.kind === 'sessions') === (v.sessions !== null) &&
      v.endsOn >= v.startsOn &&
      Date.parse(v.endsOn) - Date.parse(v.startsOn) <= 730 * 86400_000,
    'invalid_membership',
  );
export type MembershipRequest = z.infer<typeof membershipRequestSchema>;
export const membershipFreezeSchema = z
  .strictObject({
    version: z.int().positive(),
    startsOn: z.iso.date(),
    endsOn: z.iso.date(),
    reason: plainText(200, 3),
  })
  .refine(
    (v) =>
      v.endsOn >= v.startsOn && Date.parse(v.endsOn) - Date.parse(v.startsOn) <= 90 * 86400_000,
    'invalid_freeze',
  );
export const membershipParamsSchema = z.strictObject({
  branchId: uuidSchema,
  membershipId: uuidSchema,
});
export interface MembershipView extends MembershipRequest {
  readonly id: string;
  readonly branchId: string;
  readonly customerName: string;
  readonly remaining: number | null;
  readonly version: number;
  readonly status: 'active' | 'frozen' | 'expired' | 'exhausted' | 'not_started';
}
export interface MembershipList {
  readonly memberships: readonly MembershipView[];
  readonly nextCursor: string | null;
}
