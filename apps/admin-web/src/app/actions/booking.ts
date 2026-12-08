'use server';

import {
  bookingLinkRotateSchema,
  bookingLinkUpdateSchema,
  branchParamsSchema,
  onlineBookingSettingsSchema,
  type BookingLinkView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

/** Creates the branch link, or replaces it so the old address stops working at once. */
export async function rotateBookingLinkAction(
  branchId: unknown,
  version: unknown,
): Promise<ActionResult> {
  const params = branchParamsSchema.safeParse({ branchId });
  const body = bookingLinkRotateSchema.safeParse({ version });
  if (!params.success || !body.success) return invalid();
  try {
    await apiFetch<BookingLinkView>(`/v1/branches/${params.data.branchId}/booking-link/rotate`, {
      method: 'POST',
      body: body.data,
    });
    revalidatePath('/booking');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function setBookingLinkEnabledAction(
  branchId: unknown,
  enabled: unknown,
  version: unknown,
): Promise<ActionResult> {
  const params = branchParamsSchema.safeParse({ branchId });
  const body = bookingLinkUpdateSchema.safeParse({ enabled, version });
  if (!params.success || !body.success) return invalid();
  try {
    await apiFetch<BookingLinkView>(`/v1/branches/${params.data.branchId}/booking-link`, {
      method: 'PATCH',
      body: body.data,
    });
    revalidatePath('/booking');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

/** Rules live with the module; every field is required so a partial form never resets one. */
export async function saveBookingSettingsAction(input: unknown): Promise<ActionResult> {
  const settings = onlineBookingSettingsSchema.required().safeParse(input);
  if (!settings.success) return invalid(settings.error);
  try {
    await apiFetch('/v1/settings/modules/online_booking', {
      method: 'PATCH',
      body: { settings: settings.data },
    });
    revalidatePath('/booking');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
