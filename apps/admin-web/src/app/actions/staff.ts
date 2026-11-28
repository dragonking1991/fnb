'use server';

import {
  createRoleRequestSchema,
  createStaffRequestSchema,
  resetStaffPasswordRequestSchema,
  updateRoleRequestSchema,
  updateStaffRequestSchema,
  uuidSchema,
  type RoleView,
  type StaffMemberView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

/*
 * Thin relays: input is checked here for early, friendly errors, and checked
 * again — together with every permission rule — by the API.
 */

export async function createStaffAction(input: unknown): Promise<ActionResult> {
  const body = createStaffRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch<StaffMemberView>('/v1/staff', { method: 'POST', body: body.data });
    revalidatePath('/staff');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function updateStaffAction(userId: string, input: unknown): Promise<ActionResult> {
  const id = uuidSchema.safeParse(userId);
  const body = updateStaffRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch<StaffMemberView>(`/v1/staff/${id.data}`, { method: 'PATCH', body: body.data });
    revalidatePath('/staff');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function resetStaffPasswordAction(
  userId: string,
  input: unknown,
): Promise<ActionResult> {
  const id = uuidSchema.safeParse(userId);
  const body = resetStaffPasswordRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch(`/v1/staff/${id.data}/password`, { method: 'POST', body: body.data });
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function createRoleAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const body = createRoleRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    const role = await apiFetch<RoleView>('/v1/roles', { method: 'POST', body: body.data });
    revalidatePath('/roles');
    revalidatePath('/staff');
    return { ok: true, data: { id: role.id } };
  } catch (err) {
    return failure(err);
  }
}

export async function updateRoleAction(roleId: string, input: unknown): Promise<ActionResult> {
  const id = uuidSchema.safeParse(roleId);
  const body = updateRoleRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch<RoleView>(`/v1/roles/${id.data}`, { method: 'PATCH', body: body.data });
    // Members' permissions changed: navigation of every page may differ.
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function deleteRoleAction(roleId: string): Promise<ActionResult> {
  const id = uuidSchema.safeParse(roleId);
  if (!id.success) return invalid();
  try {
    await apiFetch(`/v1/roles/${id.data}`, { method: 'DELETE' });
    revalidatePath('/roles');
    revalidatePath('/staff');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}
