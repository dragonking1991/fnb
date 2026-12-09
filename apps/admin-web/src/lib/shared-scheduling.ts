import type { ErrorCode } from '@fnb/contracts';

export const SCHEDULING_REASONS = [
  'stale_version',
  'customer_phone_taken',
  'export_limit_exceeded',
  'resource_name_taken',
  'resource_has_appointments',
  'availability_has_appointments',
  'resource_inactive',
  'outside_resource_availability',
  'appointment_overlap',
  'appointment_not_booked',
  'invalid_appointment_transition',
  'appointment_not_started',
  'treatment_package_unavailable',
  'membership_unavailable',
  'ambiguous_or_missing_local_time',
] as const;
export type SchedulingReason = (typeof SCHEDULING_REASONS)[number];
export interface SchedulingFailure {
  readonly ok: false;
  readonly code: ErrorCode;
  readonly reason?: SchedulingReason;
}
export type SchedulingResult<T> = { readonly ok: true; readonly data: T } | SchedulingFailure;

/** Match the BFF's strict relative-path alphabet without changing query values. */
export function schedulingApiQuery(params: URLSearchParams): string {
  return params.toString().replace(/\+/g, '%20').replace(/\./g, '%2E').replace(/\*/g, '%2A');
}

/** Never infer an offset from the browser's timezone. */
export function explicitInstant(value: string): string | null {
  if (!/T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

export function branchTime(instant: string, timezone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(instant));
}

export function appointmentTransitions(status: string): readonly string[] {
  if (status === 'booked') return ['checked_in', 'cancelled', 'no_show'];
  if (status === 'checked_in') return ['completed', 'cancelled'];
  return [];
}
