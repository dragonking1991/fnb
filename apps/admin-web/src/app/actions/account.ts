'use server';

import { changePasswordRequestSchema } from '@fnb/contracts';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  const body = changePasswordRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch('/v1/auth/password', { method: 'POST', body: body.data });
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
