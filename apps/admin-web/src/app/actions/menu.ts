'use server';

import {
  branchPricesRequestSchema,
  createCategoryRequestSchema,
  createOptionGroupRequestSchema,
  createOptionRequestSchema,
  createProductRequestSchema,
  reorderMenuRequestSchema,
  updateAvailabilityRequestSchema,
  updateCategoryRequestSchema,
  updateOptionGroupRequestSchema,
  updateOptionRequestSchema,
  updateProductRequestSchema,
  uuidSchema,
  type MenuAdminView,
  type MenuView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import type { ApiRequest } from '@fnb/web-kit/server';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

/*
 * Thin relays: input is checked here for early, friendly errors, and checked
 * again — together with every permission and scope rule — by the API.
 */

/** Every catalog change answers with the whole menu, so the screen updates at once. */
async function changeMenu(
  path: string,
  request: Pick<ApiRequest, 'method' | 'body'>,
): Promise<ActionResult<MenuAdminView>> {
  try {
    const data = await apiFetch<MenuAdminView>(`/v1/menu/${path}`, request);
    revalidatePath('/menu');
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

const uuid = (value: string): string | null => {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

export async function reorderMenuAction(input: unknown): Promise<ActionResult<MenuAdminView>> {
  const body = reorderMenuRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeMenu('order', { method: 'PUT', body: body.data });
}

export async function createCategoryAction(input: unknown): Promise<ActionResult<MenuAdminView>> {
  const body = createCategoryRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeMenu('categories', { method: 'POST', body: body.data });
}

export async function updateCategoryAction(
  categoryId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(categoryId);
  const body = updateCategoryRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`categories/${id}`, { method: 'PATCH', body: body.data });
}

export async function deleteCategoryAction(
  categoryId: string,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(categoryId);
  if (!id) return invalid();
  return changeMenu(`categories/${id}`, { method: 'DELETE' });
}

export async function createProductAction(input: unknown): Promise<ActionResult<MenuAdminView>> {
  const body = createProductRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeMenu('products', { method: 'POST', body: body.data });
}

export async function updateProductAction(
  productId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(productId);
  const body = updateProductRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`products/${id}`, { method: 'PATCH', body: body.data });
}

export async function setBranchPricesAction(
  productId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(productId);
  const body = branchPricesRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`products/${id}/branch-prices`, { method: 'PUT', body: body.data });
}

export async function createOptionGroupAction(
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const body = createOptionGroupRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return changeMenu('option-groups', { method: 'POST', body: body.data });
}

export async function updateOptionGroupAction(
  groupId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(groupId);
  const body = updateOptionGroupRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`option-groups/${id}`, { method: 'PATCH', body: body.data });
}

export async function createOptionAction(
  groupId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const id = uuid(groupId);
  const body = createOptionRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`option-groups/${id}/options`, { method: 'POST', body: body.data });
}

export async function updateOptionAction(
  groupId: string,
  optionId: string,
  input: unknown,
): Promise<ActionResult<MenuAdminView>> {
  const group = uuid(groupId);
  const option = uuid(optionId);
  const body = updateOptionRequestSchema.safeParse(input);
  if (!group || !option) return invalid();
  if (!body.success) return invalid(body.error);
  return changeMenu(`option-groups/${group}/options/${option}`, {
    method: 'PATCH',
    body: body.data,
  });
}

/** Sold out or back on sale in one branch; answers with that branch's menu. */
export async function updateAvailabilityAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<MenuView>> {
  const id = uuid(branchId);
  const body = updateAvailabilityRequestSchema.safeParse(input);
  if (!id) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<MenuView>(`/v1/branches/${id}/menu/availability`, {
      method: 'PUT',
      body: body.data,
    });
    revalidatePath('/menu');
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}
