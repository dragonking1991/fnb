import { z } from 'zod';
import type { Locale } from '../surfaces.js';
import { uuidSchema } from './common.js';

export const MESSAGE_TEMPLATES = [
  'appointment_confirmed',
  'appointment_reminder',
  'appointment_cancelled',
] as const;
export type MessageTemplate = (typeof MESSAGE_TEMPLATES)[number];
export const MESSAGE_STATUSES = [
  'queued',
  'sending',
  'sent',
  'failed',
  'cancelled',
  'skipped',
] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/** Settings of the reminders module (stored in tenant_modules.settings). */
export const reminderSettingsSchema = z.strictObject({
  leadMinutes: z.int().min(60).max(10_080).default(1440),
  quietStartHour: z.int().min(0).max(23).default(21),
  quietEndHour: z.int().min(0).max(23).default(8),
  hourlyLimit: z.int().min(1).max(1000).default(60),
});
export type ReminderSettings = z.output<typeof reminderSettingsSchema>;

/**
 * Approved customer-facing wording. Tenants cannot send free text: providers
 * (Zalo ZNS, SMS brandname) require pre-registered templates, and fixed wording
 * keeps the channel from being abused for spam or phishing.
 */
export const MESSAGE_TEMPLATE_TEXT: Record<Locale, Record<MessageTemplate, string>> = {
  vi: {
    appointment_confirmed: '{shop}: Đã xác nhận lịch hẹn của {name} lúc {time} ngày {date}.',
    appointment_reminder: '{shop}: Nhắc {name} có lịch hẹn lúc {time} ngày {date}. Hẹn gặp bạn!',
    appointment_cancelled: '{shop}: Lịch hẹn của {name} lúc {time} ngày {date} đã được huỷ.',
  },
  en: {
    appointment_confirmed: '{shop}: Your appointment, {name}, is confirmed for {time} on {date}.',
    appointment_reminder: '{shop}: Reminder for {name}: appointment at {time} on {date}. See you!',
    appointment_cancelled: '{shop}: The appointment for {name} at {time} on {date} is cancelled.',
  },
};

export interface MessageValues {
  readonly shop: string;
  readonly name: string;
  readonly time: string;
  readonly date: string;
}

/** Fills an approved template; values are clipped so one field cannot crowd out the rest. */
export function renderMessage(
  locale: Locale,
  template: MessageTemplate,
  values: MessageValues,
): string {
  return MESSAGE_TEMPLATE_TEXT[locale][template].replace(
    /\{(shop|name|time|date)\}/g,
    (_, key: keyof MessageValues) => values[key].slice(0, 40),
  );
}

export const messageListQuerySchema = z.strictObject({
  after: uuidSchema.optional(),
  status: z.enum(MESSAGE_STATUSES).optional(),
});
export const messageParamsSchema = z.strictObject({
  branchId: uuidSchema,
  messageId: uuidSchema,
});
export interface MessageView {
  readonly id: string;
  readonly branchId: string;
  readonly template: MessageTemplate;
  readonly status: MessageStatus;
  readonly customerId: string;
  readonly customerName: string;
  /** Last three digits only; staff with customer.view can open the full record. */
  readonly phoneMasked: string;
  readonly appointmentId: string | null;
  readonly sendAfter: string;
  readonly sentAt: string | null;
  readonly attempts: number;
  readonly lastError: string | null;
}
export interface MessageList {
  readonly messages: readonly MessageView[];
  readonly nextCursor: string | null;
}
