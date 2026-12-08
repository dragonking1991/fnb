'use server';

import { messageParamsSchema, reminderSettingsSchema, type MessageView } from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function cancelMessageAction(
  branchId: string,
  messageId: string,
): Promise<ActionResult> {
  const params = messageParamsSchema.safeParse({ branchId, messageId });
  if (!params.success) return invalid(params.error);
  try {
    await apiFetch<MessageView>(
      `/v1/branches/${params.data.branchId}/messages/${params.data.messageId}/cancel`,
      { method: 'POST' },
    );
    revalidatePath('/messages');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

/** Timing settings live with the module; the API validates them against the catalog schema. */
export async function saveReminderSettingsAction(input: unknown): Promise<ActionResult> {
  // Every field is required here so a partial form never silently resets a value to its default.
  const settings = reminderSettingsSchema.required().safeParse(input);
  if (!settings.success) return invalid(settings.error);
  try {
    await apiFetch('/v1/settings/modules/reminders', {
      method: 'PATCH',
      body: { settings: settings.data },
    });
    revalidatePath('/messages');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
