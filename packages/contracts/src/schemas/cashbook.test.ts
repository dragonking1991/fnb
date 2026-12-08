import { expect, it } from 'vitest';
import {
  cashbookCategoryUpdateSchema,
  cashbookEntryRequestSchema,
  cashbookSummaryQuerySchema,
} from './cashbook.js';

const entry = {
  kind: 'out',
  categoryId: '6f1c2b1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b',
  amountVnd: 150000,
  method: 'cash',
  occurredOn: '2027-01-15',
  reason: 'Electricity bill',
};

it('accepts positive integer entries and keeps status server-controlled', () => {
  expect(cashbookEntryRequestSchema.safeParse(entry).success).toBe(true);
  for (const amountVnd of [0, -1, 0.5, 1_000_000_001]) {
    expect(cashbookEntryRequestSchema.safeParse({ ...entry, amountVnd }).success).toBe(false);
  }
  expect(cashbookEntryRequestSchema.safeParse({ ...entry, status: 'approved' }).success).toBe(
    false,
  );
  expect(cashbookEntryRequestSchema.safeParse({ ...entry, occurredOn: '15/01/2027' }).success).toBe(
    false,
  );
});

it('requires a change and bounds summary ranges', () => {
  expect(cashbookCategoryUpdateSchema.safeParse({ version: 1 }).success).toBe(false);
  expect(cashbookCategoryUpdateSchema.safeParse({ version: 1, isActive: false }).success).toBe(
    true,
  );
  expect(
    cashbookSummaryQuerySchema.safeParse({ from: '2027-01-02', to: '2027-01-01' }).success,
  ).toBe(false);
  expect(
    cashbookSummaryQuerySchema.safeParse({ from: '2027-01-01', to: '2027-12-31' }).success,
  ).toBe(true);
});
