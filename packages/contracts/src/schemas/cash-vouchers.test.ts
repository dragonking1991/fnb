import { expect, it } from 'vitest';
import { cashVoucherDecisionSchema, cashVoucherRequestSchema } from './cash-vouchers.js';

it('only accepts positive integer cash movements and keeps approval server-controlled', () => {
  const body = {
    shiftId: '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b',
    kind: 'out',
    amountVnd: 20000,
    reason: 'Buy supplies',
  };
  expect(cashVoucherRequestSchema.safeParse(body).success).toBe(true);
  for (const amountVnd of [0, -1, 0.5, 1_000_000_001]) {
    expect(cashVoucherRequestSchema.safeParse({ ...body, amountVnd }).success).toBe(false);
  }
  expect(cashVoucherRequestSchema.safeParse({ ...body, status: 'approved' }).success).toBe(false);
  expect(cashVoucherRequestSchema.safeParse({ ...body, kind: 'handover' }).success).toBe(false);
  expect(cashVoucherDecisionSchema.safeParse({ status: 'pending' }).success).toBe(false);
});
