'use server';

import {
  changeIndustryRequestSchema,
  previewIndustryRequestSchema,
  type IndustryChangePreview,
  type IndustrySettingsView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function previewIndustryAction(
  input: unknown,
): Promise<ActionResult<IndustryChangePreview>> {
  const parsed = previewIndustryRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    return {
      ok: true,
      data: await apiFetch<IndustryChangePreview>('/v1/settings/industry/preview', {
        method: 'POST',
        body: parsed.data,
      }),
    };
  } catch (error) {
    return failure(error);
  }
}

export async function changeIndustryAction(
  input: unknown,
): Promise<ActionResult<IndustrySettingsView>> {
  const parsed = changeIndustryRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  try {
    const data = await apiFetch<IndustrySettingsView>('/v1/settings/industry', {
      method: 'PUT',
      body: parsed.data,
    });
    revalidatePath('/', 'layout');
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}
