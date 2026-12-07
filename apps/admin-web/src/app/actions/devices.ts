'use server';

import {
  createDeviceEnrollmentRequestSchema,
  uuidSchema,
  type DeviceEnrollmentCreated,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function createDeviceEnrollmentAction(
  input: unknown,
): Promise<ActionResult<DeviceEnrollmentCreated>> {
  const body = createDeviceEnrollmentRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<DeviceEnrollmentCreated>('/v1/devices/enrollments', {
      method: 'POST',
      body: body.data,
    });
    revalidatePath('/devices');
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function revokeDeviceAction(deviceId: string): Promise<ActionResult> {
  const id = uuidSchema.safeParse(deviceId);
  if (!id.success) return invalid();
  try {
    await apiFetch(`/v1/devices/${id.data}`, { method: 'DELETE' });
    revalidatePath('/devices');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
