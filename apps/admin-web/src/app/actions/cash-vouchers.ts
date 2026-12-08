'use server';

import { cashVoucherDecisionSchema, uuidSchema, type CashVoucherView } from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function decideCashVoucherAction(
  branchId: string,
  voucherId: string,
  status: unknown,
  key: string,
): Promise<ActionResult<CashVoucherView>> {
  const branch = uuidSchema.safeParse(branchId);
  const voucher = uuidSchema.safeParse(voucherId);
  const decision = cashVoucherDecisionSchema.safeParse({ status });
  const requestKey = uuidSchema.safeParse(key);
  if (!branch.success || !voucher.success || !decision.success || !requestKey.success)
    return invalid();
  try {
    const data = await apiFetch<CashVoucherView>(
      `/v1/branches/${branch.data}/cash-vouchers/${voucher.data}/decision`,
      { method: 'POST', body: decision.data, headers: { 'idempotency-key': requestKey.data } },
    );
    revalidatePath('/cash-vouchers');
    return { ok: true, data };
  } catch (error) {
    return failure(error);
  }
}
