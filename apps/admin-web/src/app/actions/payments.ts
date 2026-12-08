'use server';

import {
  createPayoutAccountRequestSchema,
  disableMomoMerchantRequestSchema,
  disablePayoutAccountRequestSchema,
  dismissBankTransactionRequestSchema,
  idempotencyKeySchema,
  matchBankTransactionRequestSchema,
  saveMomoMerchantRequestSchema,
  uuidSchema,
  type MomoMerchantView,
  type PaymentReviewCandidateView,
  type PaymentReviewResolvedView,
  type PayoutAccountView,
} from '@fnb/contracts';
import { revalidatePath } from 'next/cache';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

const REVIEW = '/payments/review';
const ACCOUNTS = '/settings/bank-accounts';
const MOMO = '/settings/momo';

export async function reviewCandidatesAction(
  transferId: string,
): Promise<ActionResult<PaymentReviewCandidateView[]>> {
  const id = uuidSchema.safeParse(transferId);
  if (!id.success) return invalid();
  try {
    const data = await apiFetch<PaymentReviewCandidateView[]>(
      `/v1/payments/review/${id.data}/candidates`,
    );
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

/** `key` is minted once per dialog, so a retried click replays instead of booking twice. */
async function decide(
  transferId: string,
  action: 'match' | 'dismiss',
  body: unknown,
  idempotencyKey: string,
): Promise<ActionResult<PaymentReviewResolvedView>> {
  const id = uuidSchema.safeParse(transferId);
  const key = idempotencyKeySchema.safeParse(idempotencyKey);
  if (!id.success || !key.success) return invalid();
  try {
    const data = await apiFetch<PaymentReviewResolvedView>(
      `/v1/payments/review/${id.data}/${action}`,
      { method: 'POST', body, headers: { 'idempotency-key': key.data } },
    );
    revalidatePath(REVIEW);
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function matchTransferAction(
  transferId: string,
  input: unknown,
  idempotencyKey: string,
): Promise<ActionResult<PaymentReviewResolvedView>> {
  const body = matchBankTransactionRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return decide(transferId, 'match', body.data, idempotencyKey);
}

export async function dismissTransferAction(
  transferId: string,
  input: unknown,
  idempotencyKey: string,
): Promise<ActionResult<PaymentReviewResolvedView>> {
  const body = dismissBankTransactionRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  return decide(transferId, 'dismiss', body.data, idempotencyKey);
}

export async function createPayoutAccountAction(
  input: unknown,
): Promise<ActionResult<PayoutAccountView>> {
  const body = createPayoutAccountRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<PayoutAccountView>('/v1/payout-accounts', {
      method: 'POST',
      body: body.data,
    });
    revalidatePath(ACCOUNTS);
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function disablePayoutAccountAction(
  accountId: string,
  input: unknown,
): Promise<ActionResult<PayoutAccountView>> {
  const id = uuidSchema.safeParse(accountId);
  const body = disablePayoutAccountRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<PayoutAccountView>(`/v1/payout-accounts/${id.data}/disable`, {
      method: 'POST',
      body: body.data,
    });
    revalidatePath(ACCOUNTS);
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function saveMomoMerchantAction(
  input: unknown,
): Promise<ActionResult<MomoMerchantView>> {
  const body = saveMomoMerchantRequestSchema.safeParse(input);
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<MomoMerchantView>('/v1/payments/momo', {
      method: 'POST',
      body: body.data,
    });
    revalidatePath(MOMO);
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}

export async function disableMomoMerchantAction(
  merchantId: string,
  input: unknown,
): Promise<ActionResult<MomoMerchantView>> {
  const id = uuidSchema.safeParse(merchantId);
  const body = disableMomoMerchantRequestSchema.safeParse(input);
  if (!id.success) return invalid();
  if (!body.success) return invalid(body.error);
  try {
    const data = await apiFetch<MomoMerchantView>(`/v1/payments/momo/${id.data}/disable`, {
      method: 'POST',
      body: body.data,
    });
    revalidatePath(MOMO);
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}
