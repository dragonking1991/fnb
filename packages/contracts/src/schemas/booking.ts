import { z } from 'zod';
import type { TextOverrides } from './app-config.js';
import { plainText, uuidSchema } from './common.js';
import { qrTokenSchema } from './orders.js';
import { customerPhoneSchema } from './shared-scheduling.js';

/** Settings of the online_booking module (stored in tenant_modules.settings). */
export const onlineBookingSettingsSchema = z.strictObject({
  slotMinutes: z.int().min(15).max(240).multipleOf(5).default(60),
  daysAhead: z.int().min(1).max(90).default(30),
  minNoticeMinutes: z.int().min(0).max(10_080).default(120),
  /** Upcoming online bookings one phone number may hold at a time. */
  maxActivePerPhone: z.int().min(1).max(10).default(2),
  /** Online bookings a branch accepts per day; a brake on scripted abuse. */
  dailyLimit: z.int().min(1).max(500).default(50),
});
export type OnlineBookingSettings = z.output<typeof onlineBookingSettingsSchema>;

/** Same shape as table QR tokens: 192 random bits, URL-safe. */
export const bookingTokenSchema = qrTokenSchema;

export interface PublicBookingView {
  readonly shopName: string;
  readonly branchName: string;
  readonly timezone: string;
  readonly slotMinutes: number;
  readonly daysAhead: number;
  readonly resources: readonly { readonly id: string; readonly name: string }[];
  readonly textOverrides: TextOverrides;
}

export const publicSlotsQuerySchema = z.strictObject({
  resourceId: uuidSchema,
  date: z.iso.date(),
});
export type PublicSlotsQuery = z.infer<typeof publicSlotsQuerySchema>;

/** Free start times only: the page never learns who booked the other slots. */
export interface PublicSlots {
  readonly date: string;
  readonly slots: readonly string[];
}

export const publicBookingRequestSchema = z.strictObject({
  resourceId: uuidSchema,
  startsAt: z.iso.datetime({ offset: true }),
  name: plainText(120),
  phone: customerPhoneSchema,
  consent: z.boolean(),
});
export type PublicBookingRequest = z.input<typeof publicBookingRequestSchema>;

export interface PublicBookingAccepted {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly resourceName: string;
}

export interface BookingLinkView {
  readonly branchId: string;
  /** Null until a manager creates the link. */
  readonly token: string | null;
  readonly enabled: boolean;
  readonly version: number;
  readonly rotatedAt: string | null;
}

export const bookingLinkUpdateSchema = z.strictObject({
  enabled: z.boolean(),
  version: z.int().min(1),
});
export type BookingLinkUpdate = z.infer<typeof bookingLinkUpdateSchema>;

/** Creates the link, or replaces its token so the old URL stops working at once. */
export const bookingLinkRotateSchema = z.strictObject({
  version: z.int().min(1).nullable(),
});
export type BookingLinkRotate = z.infer<typeof bookingLinkRotateSchema>;
