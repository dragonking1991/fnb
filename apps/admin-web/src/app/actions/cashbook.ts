'use server';

import {
  cashbookCategoryRequestSchema,
  cashbookCategoryUpdateSchema,
  cashbookDecisionSchema,
  cashbookEntryRequestSchema,
  cashbookSummaryQuerySchema,
  uuidSchema,
  type CashbookCategoryView,
  type CashbookEntryView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionFailure, type ActionResult } from '@/lib/action-result';
import { apiFetch, ApiProblem } from '@/lib/api';

const REASONS = [
  'cashbook_category_taken',
  'stale_version',
  'occurred_on_out_of_range',
  'cashbook_category_invalid',
] as const;
type CashbookResult<T> = ActionResult<T> | (ActionFailure & { reason?: (typeof REASONS)[number] });

/** Known API reasons (problem detail or field message) become specific UI messages. */
function problem(error: unknown): ActionFailure & { reason?: (typeof REASONS)[number] } {
  const result = failure(error);
  const candidates = [
    error instanceof ApiProblem ? error.problem.detail : undefined,
    ...(result.fields ?? []).map((field) => field.message),
  ];
  const reason = REASONS.find((known) => candidates.includes(known));
  return { ...result, ...(reason ? { reason } : {}) };
}

export async function createCashbookEntryAction(
  branchId: string,
  input: unknown,
  key: string,
): Promise<CashbookResult<CashbookEntryView>> {
  const branch = uuidSchema.safeParse(branchId);
  const body = cashbookEntryRequestSchema.safeParse(input);
  const requestKey = uuidSchema.safeParse(key);
  if (!body.success) return invalid(body.error);
  if (!branch.success || !requestKey.success) return invalid();
  try {
    const data = await apiFetch<CashbookEntryView>(`/v1/branches/${branch.data}/cashbook/entries`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': requestKey.data },
    });
    revalidatePath('/cashbook');
    return { ok: true, data };
  } catch (error) {
    return problem(error);
  }
}

export async function decideCashbookEntryAction(
  branchId: string,
  entryId: string,
  status: unknown,
  key: string,
): Promise<CashbookResult<CashbookEntryView>> {
  const branch = uuidSchema.safeParse(branchId);
  const entry = uuidSchema.safeParse(entryId);
  const decision = cashbookDecisionSchema.safeParse({ status });
  const requestKey = uuidSchema.safeParse(key);
  if (!branch.success || !entry.success || !decision.success || !requestKey.success)
    return invalid();
  try {
    const data = await apiFetch<CashbookEntryView>(
      `/v1/branches/${branch.data}/cashbook/entries/${entry.data}/decision`,
      { method: 'POST', body: decision.data, headers: { 'idempotency-key': requestKey.data } },
    );
    revalidatePath('/cashbook');
    return { ok: true, data };
  } catch (error) {
    return problem(error);
  }
}

export async function createCashbookCategoryAction(
  input: unknown,
): Promise<CashbookResult<CashbookCategoryView>> {
  const body = cashbookCategoryRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<CashbookCategoryView>('/v1/cashbook/categories', {
      method: 'POST',
      body: body.data,
    });
    revalidatePath('/cashbook');
    return { ok: true, data };
  } catch (error) {
    return problem(error);
  }
}

export async function updateCashbookCategoryAction(
  categoryId: string,
  input: unknown,
): Promise<CashbookResult<CashbookCategoryView>> {
  const id = uuidSchema.safeParse(categoryId);
  const body = cashbookCategoryUpdateSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  if (!id.success) return invalid();
  try {
    const data = await apiFetch<CashbookCategoryView>(`/v1/cashbook/categories/${id.data}`, {
      method: 'PATCH',
      body: body.data,
    });
    revalidatePath('/cashbook');
    return { ok: true, data };
  } catch (error) {
    return problem(error);
  }
}

export async function exportCashbookAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<{ csv: string }>> {
  const branch = uuidSchema.safeParse(branchId);
  const query = cashbookSummaryQuerySchema.safeParse(input);
  if (!branch.success || !query.success) return invalid();
  try {
    const data = await apiFetch<{ csv: string }>(
      `/v1/branches/${branch.data}/cashbook/export?from=${query.data.from}&to=${query.data.to}`,
    );
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}
