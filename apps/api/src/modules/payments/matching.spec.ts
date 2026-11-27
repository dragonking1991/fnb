import { describe, expect, it } from 'vitest';
import { EXPIRY_GRACE_MS, evaluateMatch, type MatchInput } from './matching.js';

const now = new Date('2026-11-27T03:00:00Z');
const base: MatchInput = {
  txn: {
    provider: 'sepay',
    providerTxnId: '1',
    accountNumber: '0123456789',
    direction: 'in',
    amountVnd: 58_000,
    content: 'FNBBVWK9KCV89',
    occurredAt: null,
  },
  endpoint: { bankAccountId: 'acc-1', accountNumber: '0123456789' },
  code: 'FNBBVWK9KCV89',
  intent: {
    status: 'pending',
    amountVnd: 58_000,
    expiresAt: new Date(now.getTime() + 60_000),
    orderVersion: 2,
    bankAccountId: 'acc-1',
  },
  order: { status: 'awaiting_payment', version: 2, totalVnd: 58_000, paidVnd: 0 },
  receivedAt: now,
};

const reason = (patch: Partial<MatchInput>) => {
  const result = evaluateMatch({ ...base, ...patch });
  return result.ok ? 'ok' : result.reason;
};

describe('evaluateMatch', () => {
  it('auto-settles only when every condition holds', () => {
    expect(reason({})).toBe('ok');
  });

  it.each([
    ['outgoing transfer', { txn: { ...base.txn, direction: 'out' as const } }, 'direction_out'],
    ['other receiving account', { txn: { ...base.txn, accountNumber: '999' } }, 'account_mismatch'],
    ['missing code', { code: null }, 'no_code'],
    ['unknown / foreign-tenant code', { intent: null }, 'intent_not_found'],
    [
      'already settled intent',
      { intent: { ...base.intent!, status: 'succeeded' } },
      'intent_not_pending',
    ],
    [
      'intent for another payout account',
      { intent: { ...base.intent!, bankAccountId: 'acc-2' } },
      'account_mismatch',
    ],
    [
      'expired intent (beyond grace)',
      { intent: { ...base.intent!, expiresAt: new Date(now.getTime() - EXPIRY_GRACE_MS - 1) } },
      'intent_expired',
    ],
    ['cancelled order', { order: { ...base.order!, status: 'cancelled' } }, 'order_not_payable'],
    ['bill edited after QR was shown', { order: { ...base.order!, version: 3 } }, 'order_changed'],
    ['underpayment', { txn: { ...base.txn, amountVnd: 1_000 } }, 'amount_mismatch'],
    ['overpayment', { txn: { ...base.txn, amountVnd: 58_001 } }, 'amount_mismatch'],
    [
      'partial cash paid meanwhile',
      { order: { ...base.order!, paidVnd: 10_000 } },
      'order_changed',
    ],
  ])('sends %s to manual review', (_, patch, expected) => {
    expect(reason(patch)).toBe(expected);
  });

  it('tolerates bank latency right after expiry', () => {
    expect(
      reason({ intent: { ...base.intent!, expiresAt: new Date(now.getTime() - 60_000) } }),
    ).toBe('ok');
  });
});
