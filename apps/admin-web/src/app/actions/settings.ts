'use server';

import {
  QUICK_NOTE_LIMITS,
  moduleKeySchema,
  updateModuleRequestSchema,
  updateTextsRequestSchema,
  type ModuleAdminView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';
import { isModuleSwitch } from '@/lib/module-switches';

export type { ActionResult };

async function patchModule(key: string, input: unknown): Promise<ActionResult> {
  const moduleKey = moduleKeySchema.safeParse(key);
  const body = updateModuleRequestSchema.safeParse(input);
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

export async function toggleModuleAction(key: string, enabled: boolean): Promise<ActionResult> {
  return patchModule(key, { enabled });
}

/** One on/off option; the API merges it into the stored settings and validates the result. */
export async function setModuleOptionAction(
  key: string,
  option: string,
  value: boolean,
): Promise<ActionResult> {
  const moduleKey = moduleKeySchema.safeParse(key);
  if (!moduleKey.success || typeof value !== 'boolean' || !isModuleSwitch(moduleKey.data, option)) {
    return { ok: false, code: 'validation_failed' };
  }
  return patchModule(moduleKey.data, { settings: { [option]: value } });
}

/** The orders module's quick note chips; the API sanitizes and checks them. */
export async function setQuickNotesAction(notes: unknown): Promise<ActionResult> {
  const valid =
    Array.isArray(notes) &&
    notes.length <= QUICK_NOTE_LIMITS.countMax &&
    notes.every((n) => typeof n === 'string' && n.length <= QUICK_NOTE_LIMITS.lengthMax * 4);
  if (!valid) return { ok: false, code: 'validation_failed' };
  return patchModule('orders', { settings: { quickNotes: notes } });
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
