'use server';

import {
  areaRequestSchema,
  createBranchRequestSchema,
  createTablesRequestSchema,
  reorderFloorRequestSchema,
  rotateQrRequestSchema,
  updateBranchRequestSchema,
  updateTableRequestSchema,
  uuidSchema,
  type BranchAdminView,
  type FloorView,
  type RotateQrResult,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import type { ApiRequest } from '@fnb/web-kit/server';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

/*
 * Thin relays: input is checked here for early, friendly errors, and checked
 * again — together with every permission and scope rule — by the API.
 */

export async function createBranchAction(input: unknown): Promise<ActionResult> {
  const body = createBranchRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch<BranchAdminView>('/v1/settings/branches', { method: 'POST', body: body.data });
    // Branch pickers on every page come from the app configuration.
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function updateBranchAction(branchId: string, input: unknown): Promise<ActionResult> {
  const id = uuidSchema.safeParse(branchId);
  const body = updateBranchRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    await apiFetch<BranchAdminView>(`/v1/settings/branches/${id.data}`, {
      method: 'PATCH',
      body: body.data,
    });
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

/** Every floor change answers with the whole floor plan, so the screen updates at once. */
async function changeFloor(
  branchId: string,
  path: string,
  request: Pick<ApiRequest, 'method' | 'body'>,
): Promise<ActionResult<FloorView>> {
  const id = uuidSchema.safeParse(branchId);
  if (!id.success) return invalid();
  try {
    const data = await apiFetch<FloorView>(`/v1/branches/${id.data}/${path}`, request);
    revalidatePath('/tables');
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function createAreaAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<FloorView>> {
  const body = areaRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeFloor(branchId, 'areas', { method: 'POST', body: body.data });
}

export async function renameAreaAction(
  branchId: string,
  areaId: string,
  input: unknown,
): Promise<ActionResult<FloorView>> {
  const area = uuidSchema.safeParse(areaId);
  const body = areaRequestSchema.safeParse(input);
  if (!area.success) return invalid();
  if (!body.success) return invalid(body.error);
  return changeFloor(branchId, `areas/${area.data}`, { method: 'PATCH', body: body.data });
}

export async function deleteAreaAction(
  branchId: string,
  areaId: string,
): Promise<ActionResult<FloorView>> {
  const area = uuidSchema.safeParse(areaId);
  if (!area.success) return invalid();
  return changeFloor(branchId, `areas/${area.data}`, { method: 'DELETE' });
}

export async function createTablesAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<FloorView>> {
  const body = createTablesRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeFloor(branchId, 'tables', { method: 'POST', body: body.data });
}

export async function updateTableAction(
  branchId: string,
  tableId: string,
  input: unknown,
): Promise<ActionResult<FloorView>> {
  const table = uuidSchema.safeParse(tableId);
  const body = updateTableRequestSchema.safeParse(input);
  if (!table.success) return invalid();
  if (!body.success) return invalid(body.error);
  return changeFloor(branchId, `tables/${table.data}`, { method: 'PATCH', body: body.data });
}

export async function reorderFloorAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<FloorView>> {
  const body = reorderFloorRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeFloor(branchId, 'floor/order', { method: 'PUT', body: body.data });
}

export async function rotateQrAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<RotateQrResult>> {
  const id = uuidSchema.safeParse(branchId);
  const body = rotateQrRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<RotateQrResult>(`/v1/branches/${id.data}/qr-codes/rotate`, {
      method: 'POST',
      body: body.data,
    });
    revalidatePath('/tables');
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}
