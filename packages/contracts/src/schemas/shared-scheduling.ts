import { z } from 'zod';
import { hasNoDuplicates, plainText, uuidSchema } from './common.js';

/** Vietnamese national numbers and international E.164 numbers share one stored form. */
export const customerPhoneSchema = z
  .string()
  .max(40)
  .transform((value) => {
    const phone = value.trim().replace(/[ ().-]/g, '');
    if (/^0[0-9]{9}$/.test(phone)) return `+84${phone.slice(1)}`;
    if (/^84[0-9]{9}$/.test(phone)) return `+${phone}`;
    return phone;
  })
  .pipe(z.string().regex(/^\+[1-9][0-9]{7,14}$/, 'invalid_phone'));

export function customerSearchKey(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

export const customerRequestSchema = z.strictObject({
  name: plainText(120),
  phone: customerPhoneSchema,
  tags: z
    .array(plainText(40))
    .max(20)
    .refine((tags) => hasNoDuplicates(tags, customerSearchKey), 'duplicate_tags')
    .default([]),
  notes: plainText(2000, 0).default(''),
  messagingConsent: z.boolean().default(false),
});
export type CustomerRequest = z.infer<typeof customerRequestSchema>;
export interface CustomerView extends CustomerRequest {
  readonly id: string;
  readonly version: number;
  readonly consentUpdatedAt: string;
}
export const customerUpdateSchema = customerRequestSchema.extend({
  version: z.int().positive(),
});
export type CustomerUpdate = z.infer<typeof customerUpdateSchema>;
export const customerListQuerySchema = z.strictObject({
  q: plainText(120, 0).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  after: uuidSchema.optional(),
});
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export interface CustomerList {
  readonly customers: readonly CustomerView[];
  readonly nextCursor: string | null;
}
/** Audited JSON export, limited to 5,000 customers per request. */
export interface CustomerExport {
  readonly customers: readonly CustomerView[];
}
export const customerIdParamsSchema = z.strictObject({ customerId: uuidSchema });
export const resourceParamsSchema = z.strictObject({
  branchId: uuidSchema,
  resourceId: uuidSchema,
});
export const appointmentParamsSchema = z.strictObject({
  branchId: uuidSchema,
  appointmentId: uuidSchema,
});

export const resourceRequestSchema = z.strictObject({
  name: plainText(120),
  kind: z.enum(['person', 'room', 'chair', 'equipment']),
  isActive: z.boolean().default(true),
});
export type ResourceRequest = z.infer<typeof resourceRequestSchema>;
export interface ResourceView extends ResourceRequest {
  readonly id: string;
  readonly branchId: string;
  readonly version: number;
}
export interface ResourceList {
  readonly resources: readonly ResourceView[];
  readonly timezone: string;
}
export const resourceUpdateSchema = resourceRequestSchema.extend({ version: z.int().positive() });
export type ResourceUpdate = z.infer<typeof resourceUpdateSchema>;

const instant = z.iso.datetime({ offset: true });
const timeRange = z
  .strictObject({ startsAt: instant, endsAt: instant })
  .refine(
    (range) =>
      Date.parse(range.endsAt) > Date.parse(range.startsAt) &&
      Date.parse(range.endsAt) - Date.parse(range.startsAt) <= 31 * 86400_000,
    'invalid_time_range',
  );
export const availabilityRequestSchema = z
  .strictObject({
    version: z.int().positive(),
    /** Explicit offset-aware working windows; clients expand recurring local schedules. */
    windows: z.array(timeRange).max(100),
  })
  .refine(({ windows }) => {
    const sorted = [...windows].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return sorted.every(
      (window, i) => i === 0 || Date.parse(window.startsAt) >= Date.parse(sorted[i - 1]!.endsAt),
    );
  }, 'overlapping_windows');
export type AvailabilityRequest = z.infer<typeof availabilityRequestSchema>;
const recurrenceSchema = z
  .strictObject({
    version: z.int().positive().optional(),
    from: z.iso.date(),
    to: z.iso.date(),
    weekdays: z
      .array(z.int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, 'duplicate_weekdays'),
    startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  })
  .refine(
    (value) =>
      value.endTime > value.startTime &&
      Date.parse(value.to) >= Date.parse(value.from) &&
      Date.parse(value.to) - Date.parse(value.from) <= 90 * 86400_000,
    'invalid_recurring_range',
  );
export const recurringAvailabilitySchema = recurrenceSchema.safeExtend({
  version: z.int().positive(),
});
export type RecurringAvailability = z.infer<typeof recurringAvailabilitySchema>;
export const recurringAppointmentsSchema = recurrenceSchema.safeExtend({
  customerId: uuidSchema,
  resourceId: uuidSchema,
});
export type RecurringAppointments = z.infer<typeof recurringAppointmentsSchema>;
export interface ResourceAvailability {
  readonly resource: ResourceView;
  readonly timezone: string;
  readonly windows: readonly { readonly startsAt: string; readonly endsAt: string }[];
}
export const appointmentRequestSchema = z
  .strictObject({
    customerId: uuidSchema,
    resourceId: uuidSchema,
    startsAt: instant,
    endsAt: instant,
  })
  .refine(
    (range) =>
      Date.parse(range.endsAt) > Date.parse(range.startsAt) &&
      Date.parse(range.endsAt) - Date.parse(range.startsAt) <= 24 * 3600_000,
    'invalid_time_range',
  );
export type AppointmentRequest = z.infer<typeof appointmentRequestSchema>;
export const appointmentMoveSchema = appointmentRequestSchema.safeExtend({
  version: z.int().positive(),
});
export type AppointmentMove = z.infer<typeof appointmentMoveSchema>;
export const appointmentStatusSchema = z
  .strictObject({
    version: z.int().positive(),
    status: z.enum(['checked_in', 'completed', 'cancelled', 'no_show']),
    treatmentPackageId: uuidSchema.optional(),
    membershipId: uuidSchema.optional(),
  })
  .refine(
    (value) =>
      (value.treatmentPackageId === undefined && value.membershipId === undefined) ||
      (value.status === 'checked_in' && !(value.treatmentPackageId && value.membershipId)),
    {
      message: 'treatment_package_only_on_checkin',
    },
  );
export type AppointmentStatusRequest = z.infer<typeof appointmentStatusSchema>;
export type AppointmentStatus = 'booked' | AppointmentStatusRequest['status'];
export interface AppointmentView extends AppointmentRequest {
  readonly id: string;
  readonly branchId: string;
  readonly status: AppointmentStatus;
  /** `online` when the customer booked through the public booking page. */
  readonly source: 'staff' | 'online';
  readonly treatmentPackageId: string | null;
  readonly membershipId: string | null;
  readonly version: number;
}
export const appointmentListQuerySchema = z
  .strictObject({
    startsAt: instant,
    endsAt: instant,
    resourceId: uuidSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(100),
    after: uuidSchema.optional(),
  })
  .refine(
    (range) =>
      Date.parse(range.endsAt) > Date.parse(range.startsAt) &&
      Date.parse(range.endsAt) - Date.parse(range.startsAt) <= 31 * 86400_000,
    'invalid_time_range',
  );
export type AppointmentListQuery = z.infer<typeof appointmentListQuerySchema>;
export interface AppointmentList {
  readonly appointments: readonly AppointmentView[];
  readonly timezone: string;
  readonly nextCursor: string | null;
}
