'use server';

import {
  moduleKeySchema,
  updateModuleRequestSchema,
  updateTextsRequestSchema,
  type ErrorCode,
  type ModuleAdminView,
  type ModuleKey,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { ApiProblem, apiFetch } from '@/lib/api';

export type ActionResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: ErrorCode;
      readonly modules?: readonly ModuleKey[];
      readonly fields?: readonly { path: string; message: string }[];
    };

function failure(err: unknown): ActionResult {
  if (err instanceof ApiProblem) {
    const modules = err.problem.meta?.modules as ModuleKey[] | undefined;
    return {
      ok: false,
      code: err.code,
      ...(modules ? { modules } : {}),
      ...(err.problem.errors ? { fields: err.problem.errors } : {}),
    };
  }
  return { ok: false, code: 'internal_error' };
}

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
