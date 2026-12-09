'use server';

import {
  treatmentPackageListQuerySchema,
  treatmentPackageCreateSchema,
  treatmentPackageRefundRequestSchema,
  treatmentPackageRefundDecisionSchema,
  uuidSchema,
  type TreatmentPackageList,
  type TreatmentPackageView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';

export async function listCustomerTreatmentPackagesAction(
  branchId: string,
  customerId: string,
): Promise<ActionResult<TreatmentPackageList>> {
  const branch = uuidSchema.safeParse(branchId);
  const customer = uuidSchema.safeParse(customerId);
  if (!branch.success || !customer.success) return invalid();
  try {
    const config = await getAppConfig();
    if (
      !config.permissions.includes('treatment_package.view') ||
      !config.modules.some((module) => module.key === 'treatment_packages')
    )
      return { ok: false, code: 'forbidden' };
    const query = treatmentPackageListQuerySchema.parse({ customerId: customer.data, limit: 50 });
    const params = new URLSearchParams({
      customerId: query.customerId!,
      limit: String(query.limit),
    });
    return {
      ok: true,
      data: await apiFetch<TreatmentPackageList>(
        `/v1/branches/${branch.data}/treatment-packages?${params}`,
      ),
    };
  } catch (error) {
    return failure(error);
  }
}

export async function sellTreatmentPackageAction(
  branchId: string,
  input: unknown,
  key: string,
): Promise<ActionResult<TreatmentPackageView>> {
  const branch = uuidSchema.safeParse(branchId);
  const request = uuidSchema.safeParse(key);
  const body = treatmentPackageCreateSchema.safeParse(input);
  if (!branch.success || !request.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<TreatmentPackageView>(
      `/v1/branches/${branch.data}/treatment-packages`,
      {
        method: 'POST',
        body: body.data,
        headers: { 'idempotency-key': request.data },
      },
    );
    revalidatePath('/treatment-packages');
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}

export async function requestTreatmentRefundAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const branch = uuidSchema.safeParse(branchId);
  const body = treatmentPackageRefundRequestSchema.safeParse(input);
  if (!branch.success || !body.success) return invalid();
  try {
    const data = await apiFetch<{ id: string }>(
      `/v1/branches/${branch.data}/treatment-packages/refunds`,
      {
        method: 'POST',
        body: body.data,
      },
    );
    revalidatePath('/treatment-packages');
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}

export async function decideTreatmentRefundAction(
  branchId: string,
  refundId: string,
  status: unknown,
): Promise<ActionResult<{ id: string }>> {
  const branch = uuidSchema.safeParse(branchId);
  const id = uuidSchema.safeParse(refundId);
  const body = treatmentPackageRefundDecisionSchema.safeParse({ status });
  if (!branch.success || !id.success || !body.success) return invalid();
  try {
    const data = await apiFetch<{ id: string }>(
      `/v1/branches/${branch.data}/treatment-packages/refunds/${id.data}/decision`,
      { method: 'POST', body: body.data },
    );
    revalidatePath('/treatment-packages');
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}
