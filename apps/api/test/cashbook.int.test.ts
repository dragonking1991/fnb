import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  CashbookCategoryView,
  CashbookEntryList,
  CashbookEntryView,
  CashbookSummaryView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  api,
  asTenant,
  idempotencyKey,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let shop: Shop;
let owner: ReturnType<typeof api>;
let manager: ReturnType<typeof api>;
let cashier: ReturnType<typeof api>;
let rent: CashbookCategoryView;
let deposit: CashbookCategoryView;
const base = () => `/v1/branches/${shop.branchIds[0]}`;
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  shop = await provisionShop(platform, { modules: [{ key: 'cashbook', enabled: true }] });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  manager = api(app, await tokenFor(app, shop.code, 'manager'));
  cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  rent = (
    await owner.send('POST', '/v1/cashbook/categories', { kind: 'out', name: 'Rent' })
  ).json<CashbookCategoryView>();
  deposit = (
    await owner.send('POST', '/v1/cashbook/categories', { kind: 'in', name: 'Deposit' })
  ).json<CashbookCategoryView>();
});

afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
});

const entry = (overrides: Record<string, unknown> = {}) => ({
  kind: 'out',
  categoryId: rent.id,
  amountVnd: 5_000_000,
  method: 'bank_transfer',
  occurredOn: today(),
  reason: 'Monthly rent',
  ...overrides,
});

it('manages unique categories with versions and keeps the module gated', async () => {
  expect(rent.kind).toBe('out');
  const duplicate = await owner.send('POST', '/v1/cashbook/categories', {
    kind: 'out',
    name: 'rent',
  });
  expect(duplicate.statusCode).toBe(409);
  expect(
    (await cashier.send('POST', '/v1/cashbook/categories', { kind: 'in', name: 'X' })).statusCode,
  ).toBe(403);
  const stale = await owner.send('PATCH', `/v1/cashbook/categories/${rent.id}`, {
    name: 'Rent 2',
    version: 99,
  });
  expect(stale.statusCode).toBe(409);
  const other = await provisionShop(platform);
  const disabled = api(app, await tokenFor(app, other.code, 'owner'));
  expect((await disabled.get('/v1/cashbook/categories')).statusCode).toBe(403);
});

it('records idempotent entries, requires another approver and only lets creators see their own', async () => {
  const key = idempotencyKey();
  const create = () =>
    cashier.send('POST', `${base()}/cashbook/entries`, entry(), { 'idempotency-key': key });
  const first = await create();
  expect(first.statusCode, first.body).toBe(201);
  const created = first.json<CashbookEntryView>();
  expect(created).toMatchObject({ status: 'pending', categoryName: 'Rent', occurredOn: today() });
  expect((await create()).json()).toEqual(created);

  for (const bad of [
    entry({ kind: 'in' }),
    entry({ occurredOn: '2999-01-01' }),
    entry({ categoryId: deposit.id }),
  ]) {
    const res = await cashier.send('POST', `${base()}/cashbook/entries`, bad, {
      'idempotency-key': idempotencyKey(),
    });
    expect(res.statusCode, JSON.stringify(bad)).toBe(422);
  }

  const ownEntry = await manager.send(
    'POST',
    `${base()}/cashbook/entries`,
    entry({ amountVnd: 1 }),
    {
      'idempotency-key': idempotencyKey(),
    },
  );
  const managerEntry = ownEntry.json<CashbookEntryView>();
  const cashierList = (await cashier.get(`${base()}/cashbook/entries`)).json<CashbookEntryList>();
  expect(cashierList.entries.map((e) => e.id)).toEqual([created.id]);

  const self = await manager.send(
    'POST',
    `${base()}/cashbook/entries/${managerEntry.id}/decision`,
    { status: 'approved' },
    { 'idempotency-key': idempotencyKey() },
  );
  expect(self.statusCode).toBe(403);
  expect(
    (
      await cashier.send(
        'POST',
        `${base()}/cashbook/entries/${created.id}/decision`,
        { status: 'approved' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(403);
  const approved = await manager.send(
    'POST',
    `${base()}/cashbook/entries/${created.id}/decision`,
    { status: 'approved' },
    { 'idempotency-key': idempotencyKey() },
  );
  expect(approved.statusCode, approved.body).toBe(200);
  expect(approved.json()).toMatchObject({ status: 'approved', approvedBy: shop.userIds.manager });
  expect(
    (
      await owner.send(
        'POST',
        `${base()}/cashbook/entries/${created.id}/decision`,
        { status: 'rejected' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(409);

  const summary = await owner.get(`${base()}/cashbook/summary?from=${today()}&to=${today()}`);
  expect(summary.statusCode, summary.body).toBe(200);
  const view = summary.json<CashbookSummaryView>();
  expect(view).toMatchObject({ outVnd: 5_000_000, inVnd: 0, pendingCount: 1 });
  expect(view.categories).toEqual([
    { categoryId: rent.id, name: 'Rent', kind: 'out', amountVnd: 5_000_000, count: 1 },
  ]);
  expect(view.netVnd).toBe(
    view.salesVnd + view.shiftVoucherInVnd - view.shiftVoucherOutVnd - 5_000_000,
  );
  expect(
    (await cashier.get(`${base()}/cashbook/summary?from=${today()}&to=${today()}`)).statusCode,
  ).toBe(403);
});

it('keeps decisions final and four-eyes in the database', async () => {
  const pending = (
    await cashier.send('POST', `${base()}/cashbook/entries`, entry({ amountVnd: 7 }), {
      'idempotency-key': idempotencyKey(),
    })
  ).json<CashbookEntryView>();
  await expect(
    asTenant(
      runtime,
      shop.tenantId,
      "UPDATE cashbook_entries SET status = 'approved', approved_by = created_by, approved_at = now() WHERE id = $1",
      [pending.id],
    ),
  ).rejects.toThrow();
  await asTenant(
    runtime,
    shop.tenantId,
    "UPDATE cashbook_entries SET status = 'rejected', approved_by = $2, approved_at = now() WHERE id = $1",
    [pending.id, shop.userIds.owner],
  );
  await expect(
    asTenant(
      runtime,
      shop.tenantId,
      "UPDATE cashbook_entries SET status = 'approved' WHERE id = $1",
      [pending.id],
    ),
  ).rejects.toThrow(/final/);
  await expect(
    asTenant(runtime, shop.tenantId, 'DELETE FROM cashbook_entries WHERE id = $1', [pending.id]),
  ).rejects.toThrow(/permission denied/);
});

it('exports the range as spreadsheet-safe CSV, audited, for viewers who may export', async () => {
  const created = await owner.send(
    'POST',
    `${base()}/cashbook/entries`,
    entry({ kind: 'in', categoryId: deposit.id, amountVnd: 70_000, reason: '=HYPERLINK("x")' }),
    { 'idempotency-key': idempotencyKey() },
  );
  expect(created.statusCode, created.body).toBe(201);
  const url = `${base()}/cashbook/export?from=${today()}&to=${today()}`;
  expect((await cashier.get(url)).statusCode).toBe(403);
  expect((await owner.get(`${base()}/cashbook/export?from=${today()}`)).statusCode).toBe(400);

  const res = await owner.get(url);
  expect(res.statusCode, res.body).toBe(200);
  const lines = res.json<{ csv: string }>().csv.trimEnd().split('\r\n');
  expect(lines[0]).toBe('"date","kind","category","amount_vnd","method","status","reason","id"');
  expect(lines).toContain(
    `"${today()}","in","Deposit","70000","bank_transfer","pending","'=HYPERLINK(""x"")","${created.json<CashbookEntryView>().id}"`,
  );
  const { rows } = await asTenant<{ n: number }>(
    runtime,
    shop.tenantId,
    "SELECT count(*)::int AS n FROM audit_log WHERE action = 'cashbook.exported'",
  );
  expect(rows[0]!.n).toBe(1);
});
