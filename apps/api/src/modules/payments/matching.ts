import type { BankTransaction } from '@fnb/contracts';

export type MatchFailure =
  | 'direction_out'
  | 'account_mismatch'
  | 'no_code'
  | 'intent_not_found'
  | 'intent_not_pending'
  | 'intent_expired'
  | 'order_not_payable'
  | 'order_changed'
  | 'amount_mismatch';

export interface MatchInput {
  readonly txn: BankTransaction;
  readonly endpoint: { readonly bankAccountId: string; readonly accountNumber: string };
  readonly code: string | null;
  readonly intent: {
    readonly status: string;
    readonly amountVnd: number;
    readonly expiresAt: Date;
    readonly orderVersion: number;
    readonly bankAccountId: string;
  } | null;
  readonly order: {
    readonly status: string;
    readonly version: number;
    readonly totalVnd: number;
    readonly paidVnd: number;
  } | null;
  readonly receivedAt: Date;
}

/** Transfers may land a little after the QR expired (bank/webhook latency). */
export const EXPIRY_GRACE_MS = 2 * 60_000;

const normaliseAccount = (value: string): string =>
  value.replace(/[^0-9A-Za-z]/g, '').toUpperCase();

/**
 * Decides whether a verified bank transaction may auto-settle a payment
 * intent. Every condition must hold; anything else goes to manual review.
 */
export function evaluateMatch(
  input: MatchInput,
): { ok: true } | { ok: false; reason: MatchFailure } {
  const { txn, endpoint, intent, order } = input;
  if (txn.direction !== 'in') return { ok: false, reason: 'direction_out' };
  if (normaliseAccount(txn.accountNumber) !== normaliseAccount(endpoint.accountNumber)) {
    return { ok: false, reason: 'account_mismatch' };
  }
  if (!input.code) return { ok: false, reason: 'no_code' };
  if (!intent || !order) return { ok: false, reason: 'intent_not_found' };
  if (intent.status !== 'pending') return { ok: false, reason: 'intent_not_pending' };
  if (intent.bankAccountId !== endpoint.bankAccountId)
    return { ok: false, reason: 'account_mismatch' };
  if (input.receivedAt.getTime() > intent.expiresAt.getTime() + EXPIRY_GRACE_MS) {
    return { ok: false, reason: 'intent_expired' };
  }
  if (order.status !== 'open' && order.status !== 'awaiting_payment')
    return { ok: false, reason: 'order_not_payable' };
  if (order.version !== intent.orderVersion) return { ok: false, reason: 'order_changed' };
  if (txn.amountVnd !== intent.amountVnd) return { ok: false, reason: 'amount_mismatch' };
  if (intent.amountVnd !== order.totalVnd - order.paidVnd)
    return { ok: false, reason: 'order_changed' };
  return { ok: true };
}
