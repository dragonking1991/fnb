'use server';

import {
  moduleKeySchema,
  updateModuleRequestSchema,
  updateTextsRequestSchema,
  type ModuleAdminView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export type { ActionResult };

export async function toggleModuleAction(key: string, enabled: boolean): Promise<ActionResult> {
  const moduleKey = moduleKeySchema.safeParse(key);
  const body = updateModuleRequestSchema.safeParse({ enabled });
  if (!moduleKey.success || !body.success) return { ok: false, code: 'validation_failed' };
  try {
    await apiFetch<ModuleAdminView[]>(`/v1/settings/modules/${moduleKey.data}`, {
      method: 'PATCH',
      body: body.data,
    });
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function saveTextsAction(input: unknown): Promise<ActionResult> {
  const body = updateTextsRequestSchema.safeParse(input);
  if (!body.success) return { ok: false, code: 'validation_failed' };
  try {
    await apiFetch('/v1/settings/texts', { method: 'PUT', body: body.data });
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
