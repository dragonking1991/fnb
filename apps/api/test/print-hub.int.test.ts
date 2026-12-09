import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  MenuAdminView,
  OrderView,
  PrintDocumentView,
  PrintJobRef,
  PrintRequestedView,
  TableBillView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  api,
  asTenant,
  idempotencyKey,
  inTenant,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';
import { PrintRetention } from '../src/modules/printing/print-retention.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let tableOwner: pg.Pool;
beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  tableOwner = pool(inject('ownerUrl'), 1);
});
afterAll(async () => {
  await app.close();
  await Promise.all([platform.end(), tableOwner.end()]);
});

type Client = ReturnType<typeof api>;

async function staff(shop: Shop) {
  const [owner, manager, cashier, waiter] = await Promise.all(
    ['owner', 'manager', 'cashier', 'waiter'].map((u) => tokenFor(app, shop.code, u)),
  );
  return {
    owner: api(app, owner),
    manager: api(app, manager),
    cashier: api(app, cashier),
    waiter: api(app, waiter),
  };
}

const post = (client: Client, url: string, body: unknown, key = idempotencyKey()) =>
  client.send('POST', url, body, { 'idempotency-key': key });

const base = (shop: Shop, branch = 0) => `/v1/branches/${shop.branchIds[branch]}`;

async function order(
  client: Client,
  shop: Shop,
  items: { product: string; quantity: number }[],
): Promise<OrderView> {
  const res = await post(client, `${base(shop)}/orders`, {
    tableId: shop.tableIds.T1,
    items: items.map((i) => ({ productId: shop.productIds[i.product], quantity: i.quantity })),
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

async function snapshot(client: Client, shop: Shop) {
  const res = await client.get(`${base(shop)}/tables/${shop.tableIds.T1}/bill`);
  expect(res.statusCode, res.body).toBe(200);
  return res
    .json<TableBillView>()
    .orders.filter((o) => o.status === 'open' || o.status === 'awaiting_payment')
    .map((o) => ({ orderId: o.id, version: o.version }));
}

async function pending(client: Client, shop: Shop): Promise<PrintJobRef[]> {
  const res = await client.get(`${base(shop)}/print-jobs/pending`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json<PrintJobRef[]>();
}

const claim = (client: Client, shop: Shop, jobId: string) =>
  client.send('POST', `${base(shop)}/print-jobs/${jobId}/claim`, {});

async function claimed(client: Client, shop: Shop, jobId: string): Promise<PrintDocumentView> {
  const res = await claim(client, shop, jobId);
  expect(res.statusCode, res.body).toBe(200);
  return res.json<PrintDocumentView>();
}

/** Moves a job back in time; the guard would refuse, so it is off for this one transaction. */
const backdate = (shop: Shop, jobId: string, column: 'claimed_at' | 'created_at', age: string) =>
  inTenant(tableOwner, shop.tenantId, async (c) => {
    await c.query('ALTER TABLE print_jobs DISABLE TRIGGER print_jobs_guard');
    const res = await c.query(
      `UPDATE print_jobs SET ${column} = now() - $2::interval WHERE id = $1`,
      [jobId, age],
    );
    expect(res.rowCount).toBe(1);
    await c.query('ALTER TABLE print_jobs ENABLE TRIGGER print_jobs_guard');
  });

const printed = (client: Client, shop: Shop, jobId: string) =>
  client.send('POST', `${base(shop)}/print-jobs/${jobId}/printed`, {});

describe('print hub', () => {
  it('offers an unconfirmed claim again after its lease, at most three times', async () => {
    const shop = await provisionShop(platform);
    const { manager, cashier, waiter } = await staff(shop);
    await order(waiter, shop, [{ product: 'Latte', quantity: 1 }]);
    const [job] = await pending(cashier, shop);
    await claimed(cashier, shop, job!.id);
    expect(await pending(manager, shop)).toEqual([]);

    await backdate(shop, job!.id, 'claimed_at', '3 minutes');
    expect((await pending(manager, shop)).map((j) => j.id)).toEqual([job!.id]);
    await claimed(manager, shop, job!.id);
    expect((await printed(cashier, shop, job!.id)).statusCode).toBe(409);
    expect((await printed(manager, shop, job!.id)).statusCode).toBe(204);
    expect((await printed(manager, shop, job!.id)).statusCode).toBe(204);
    await backdate(shop, job!.id, 'claimed_at', '3 minutes');
    expect(await pending(cashier, shop)).toEqual([]);
    expect((await claim(cashier, shop, job!.id)).statusCode).toBe(409);

    await order(waiter, shop, [{ product: 'Espresso', quantity: 1 }]);
    const [next] = await pending(cashier, shop);
    for (let i = 0; i < 3; i++) {
      await claimed(cashier, shop, next!.id);
      await backdate(shop, next!.id, 'claimed_at', '3 minutes');
    }
    expect(await pending(cashier, shop)).toEqual([]);
    expect((await claim(cashier, shop, next!.id)).statusCode).toBe(409);
  });

  it('purges jobs older than 90 days and refuses to delete younger ones', async () => {
    const shop = await provisionShop(platform);
    const { cashier, waiter } = await staff(shop);
    await order(waiter, shop, [{ product: 'Latte', quantity: 1 }]);
    await order(waiter, shop, [{ product: 'Espresso', quantity: 1 }]);
    const [old, recent] = await pending(cashier, shop);
    await backdate(shop, old!.id, 'created_at', '91 days');

    const early = asTenant(tableOwner, shop.tenantId, 'DELETE FROM print_jobs WHERE id = $1', [
      recent!.id,
    ]);
    await expect(early).rejects.toThrow('print jobs are kept for 90 days');
    expect(await app.get(PrintRetention).runOnce()).toBeGreaterThanOrEqual(1);
    const { rows } = await asTenant<{ id: string }>(
      tableOwner,
      shop.tenantId,
      'SELECT id FROM print_jobs',
    );
    expect(rows.map((r) => r.id)).toEqual([recent!.id]);
  });

  it('files a kitchen ticket per round that exactly one hub claims, routed by station', async () => {
    const shop = await provisionShop(platform);
    const { owner, manager, cashier, waiter } = await staff(shop);
    const menu = (await owner.get('/v1/menu')).json<MenuAdminView>();
    const coffee = menu.categories.find((c) => c.name === 'Coffee')!;
    expect(coffee.station).toBe('kitchen');
    const moved = await owner.send('PATCH', `/v1/menu/categories/${coffee.id}`, {
      station: 'bar',
    });
    expect(moved.statusCode, moved.body).toBe(200);
    expect(
      (await owner.send('PATCH', `/v1/menu/categories/${coffee.id}`, { station: 'grill' }))
        .statusCode,
    ).toBe(400);

    const round = await order(waiter, shop, [{ product: 'Latte', quantity: 2 }]);
    const jobs = await pending(cashier, shop);
    expect(jobs).toEqual([
      { id: expect.any(String), kind: 'kitchen_ticket', copy: 1, createdAt: expect.any(String) },
    ]);
    const jobId = jobs[0]!.id;

    expect((await waiter.get(`${base(shop)}/print-jobs/pending`)).statusCode).toBe(403);
    expect((await cashier.get(`${base(shop, 1)}/print-jobs/pending`)).statusCode).toBe(403);
    expect((await claim(waiter, shop, jobId)).statusCode).toBe(403);
    expect((await claim(cashier, shop, round.id)).statusCode).toBe(404);

    const race = await Promise.all([claim(cashier, shop, jobId), claim(manager, shop, jobId)]);
    expect(race.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(race.find((r) => r.statusCode === 409)!.json<{ code: string }>().code).toBe(
      'print_job_claimed',
    );
    const doc = race.find((r) => r.statusCode === 200)!.json<PrintDocumentView>();
    expect(doc).toMatchObject({
      jobId,
      kind: 'kitchen_ticket',
      copy: 1,
      shopName: `Shop ${shop.code}`,
      branchName: 'Main',
      tableName: 'T1',
      staffName: 'Waiter',
      orders: [{ id: round.id, code: round.code }],
      stations: { [round.items[0]!.id]: 'bar' },
      payments: [],
      totalVnd: 90_000,
      paidVnd: 0,
      dueVnd: 90_000,
    });
    expect(await pending(cashier, shop)).toEqual([]);
    expect((await claim(cashier, shop, jobId)).statusCode).toBe(409);

    const forced = asTenant(
      tableOwner,
      shop.tenantId,
      'UPDATE print_jobs SET claimed_by = $2 WHERE id = $1',
      [jobId, shop.userIds.owner],
    );
    await expect(forced).rejects.toThrow('print job is already claimed');
  });

  it('reprints numbered, audited copies once per request', async () => {
    const shop = await provisionShop(platform);
    const { cashier, waiter } = await staff(shop);
    await order(waiter, shop, [{ product: 'Espresso', quantity: 1 }]);
    const [original] = await pending(cashier, shop);
    await claimed(cashier, shop, original!.id);

    const url = `${base(shop)}/print-jobs/${original!.id}/reprint`;
    expect((await cashier.send('POST', url, {})).statusCode).toBe(422);
    expect((await post(waiter, url, {})).statusCode).toBe(403);
    const key = idempotencyKey();
    const first = await post(cashier, url, {}, key);
    expect(first.statusCode, first.body).toBe(200);
    const view = first.json<PrintRequestedView>();
    expect(view).toEqual({ jobId: expect.any(String), copy: 2, hubOnline: false });
    expect((await post(cashier, url, {}, key)).json<PrintRequestedView>()).toEqual(view);
    expect((await post(cashier, url, {})).json<PrintRequestedView>().copy).toBe(3);

    const reprint = await claimed(cashier, shop, view.jobId);
    expect(reprint).toMatchObject({ kind: 'kitchen_ticket', copy: 2, staffName: 'Cashier' });
    const audit = await asTenant<{ action: string; entity_id: string; data: object }>(
      platform,
      shop.tenantId,
      "SELECT action, entity_id, data FROM audit_log WHERE action LIKE 'print.%' ORDER BY id",
    );
    expect(audit.rows).toHaveLength(2);
    expect(audit.rows[0]).toMatchObject({
      action: 'print.reprinted',
      entity_id: view.jobId,
      data: { kind: 'kitchen_ticket', copy: 2, from: original!.id },
    });
  });

  it('prints the provisional bill only as shown on screen', async () => {
    const shop = await provisionShop(platform);
    const { cashier, waiter } = await staff(shop);
    const first = await order(waiter, shop, [{ product: 'Latte', quantity: 1 }]);
    const stale = await snapshot(cashier, shop);
    const second = await order(waiter, shop, [{ product: 'Espresso', quantity: 2 }]);
    const url = `${base(shop)}/tables/${shop.tableIds.T1}/print-bill`;

    const changed = await post(cashier, url, { rounds: stale });
    expect(changed.json<{ code: string }>().code).toBe('bill_changed');
    expect((await post(waiter, url, { rounds: stale })).statusCode).toBe(403);
    const rounds = await snapshot(cashier, shop);
    const printed = await post(cashier, url, { rounds });
    expect(printed.statusCode, printed.body).toBe(200);
    expect(printed.json<PrintRequestedView>()).toMatchObject({ copy: 1, hubOnline: false });
    const again = (await post(cashier, url, { rounds })).json<PrintRequestedView>();
    expect(again.copy).toBe(2);

    const doc = await claimed(cashier, shop, again.jobId);
    expect(doc).toMatchObject({ kind: 'bill', copy: 2, tableName: 'T1', staffName: 'Cashier' });
    expect(doc.orders.map((o) => o.id)).toEqual([first.id, second.id]);
    expect(doc).toMatchObject({ totalVnd: 105_000, paidVnd: 0, dueVnd: 105_000 });
    const audit = await asTenant(
      platform,
      shop.tenantId,
      "SELECT 1 FROM audit_log WHERE action = 'print.bill_requested'",
    );
    expect(audit.rowCount).toBe(2);
  });

  it('files a receipt for each payment that settles rounds, with every tender', async () => {
    const shop = await provisionShop(platform);
    const { cashier, waiter } = await staff(shop);
    const latte = await order(waiter, shop, [{ product: 'Latte', quantity: 1 }]);
    const espresso = await order(waiter, shop, [{ product: 'Espresso', quantity: 2 }]);
    expect((await post(cashier, `${base(shop)}/shifts`, { openingCashVnd: 0 })).statusCode).toBe(
      201,
    );
    const pay = async (body: object) => {
      const res = await post(cashier, `${base(shop)}/tables/${shop.tableIds.T1}/payments`, {
        rounds: await snapshot(cashier, shop),
        ...body,
      });
      expect(res.statusCode, res.body).toBe(200);
    };
    await pay({ method: 'card', amountVnd: 50_000 });
    await pay({ method: 'cash', amountVnd: 55_000, receivedCashVnd: 100_000 });

    const receipts = (await pending(cashier, shop)).filter((j) => j.kind === 'receipt');
    expect(receipts).toHaveLength(2);
    const [one, two] = [
      await claimed(cashier, shop, receipts[0]!.id),
      await claimed(cashier, shop, receipts[1]!.id),
    ];
    expect(one.orders.map((o) => o.id)).toEqual([latte.id]);
    expect(one).toMatchObject({
      payments: [{ method: 'card', amountVnd: 45_000 }],
      totalVnd: 45_000,
      dueVnd: 0,
      staffName: 'Cashier',
    });
    expect(two.orders.map((o) => o.id)).toEqual([espresso.id]);
    expect(two).toMatchObject({
      payments: [
        { method: 'cash', amountVnd: 55_000 },
        { method: 'card', amountVnd: 5_000 },
      ],
      totalVnd: 60_000,
      paidVnd: 60_000,
      dueVnd: 0,
    });
  });

  it('files nothing on its own when auto printing or the module is off', async () => {
    const shop = await provisionShop(platform);
    const { owner, cashier, waiter } = await staff(shop);
    const settings = await owner.send('PATCH', '/v1/settings/modules/printing', {
      settings: { printKitchenTicketOnSend: false, printReceiptOnPayment: false },
    });
    expect(settings.statusCode, settings.body).toBe(200);
    await order(waiter, shop, [{ product: 'Latte', quantity: 1 }]);
    expect(await pending(cashier, shop)).toEqual([]);

    const bill = await post(cashier, `${base(shop)}/tables/${shop.tableIds.T1}/print-bill`, {
      rounds: await snapshot(cashier, shop),
    });
    expect(bill.statusCode, bill.body).toBe(200);
    expect(await pending(cashier, shop)).toHaveLength(1);

    const off = await owner.send('PATCH', '/v1/settings/modules/printing', { enabled: false });
    expect(off.statusCode, off.body).toBe(200);
    const blocked = await cashier.get(`${base(shop)}/print-jobs/pending`);
    expect(blocked.json<{ code: string }>().code).toBe('module_disabled');
    await order(waiter, shop, [{ product: 'Espresso', quantity: 1 }]);
    await owner.send('PATCH', '/v1/settings/modules/printing', {
      enabled: true,
      settings: { printKitchenTicketOnSend: true },
    });
    const { rows } = await asTenant<{ n: number }>(
      tableOwner,
      shop.tenantId,
      'SELECT count(*)::int AS n FROM print_jobs',
    );
    expect(rows[0]!.n).toBe(1);
  });
});
