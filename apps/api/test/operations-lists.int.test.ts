import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  OrderListView,
  OrderView,
  PrintActivityView,
  ShiftSummaryView,
  ShiftView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  api,
  idempotencyKey,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
});
afterAll(async () => {
  await app.close();
  await platform.end();
});

const base = (shop: Shop, branch = 0) => `/v1/branches/${shop.branchIds[branch]}`;
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function clients(shop: Shop) {
  const [owner, manager, cashier, kitchen] = await Promise.all(
    ['owner', 'manager', 'cashier', 'kitchen'].map((u) => tokenFor(app, shop.code, u)),
  );
  return {
    owner: api(app, owner),
    manager: api(app, manager),
    cashier: api(app, cashier),
    kitchen: api(app, kitchen),
  };
}

async function placeOrder(client: ReturnType<typeof api>, shop: Shop, table: string) {
  const res = await client.send(
    'POST',
    `${base(shop)}/orders`,
    { tableId: shop.tableIds[table], items: [{ productId: shop.productIds.Latte, quantity: 2 }] },
    { 'idempotency-key': idempotencyKey() },
  );
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

describe('admin operation lists', () => {
  it("lists the branch's orders of the day newest first, filtered and branch-scoped", async () => {
    const shop = await provisionShop(platform);
    const other = await provisionShop(platform);
    const { owner, cashier, kitchen } = await clients(shop);
    const first = await placeOrder(cashier, shop, 'T1');
    const second = await placeOrder(cashier, shop, 'T2');

    const res = await owner.get(`${base(shop)}/orders`);
    expect(res.statusCode, res.body).toBe(200);
    const list = res.json<OrderListView>();
    expect(list.truncated).toBe(false);
    expect(list.orders.map((o) => o.id)).toEqual([second.id, first.id]);
    expect(list.orders[0]).toMatchObject({
      code: second.code,
      source: 'pos',
      status: 'open',
      tableName: 'T2',
      itemCount: 1,
      totalVnd: 90_000,
      paidVnd: 0,
      createdByName: 'Cashier',
    });

    expect((await kitchen.get(`${base(shop)}/orders?status=open`)).statusCode).toBe(200);
    const paid = await owner.get(`${base(shop)}/orders?status=paid`);
    expect(paid.json<OrderListView>().orders).toEqual([]);
    const qr = await owner.get(`${base(shop)}/orders?source=qr`);
    expect(qr.json<OrderListView>().orders).toEqual([]);
    const yesterday = await owner.get(`${base(shop)}/orders?day=${day(-2)}`);
    expect(yesterday.json<OrderListView>().orders).toEqual([]);

    expect((await owner.get(`${base(shop)}/orders?day=yesterday`)).statusCode).toBe(400);
    expect((await owner.get(`${base(shop)}/orders?limit=5`)).statusCode).toBe(400);
    // Cashiers work in the first branch only; other tenants never see the shop.
    expect((await cashier.get(`${base(shop, 1)}/orders`)).statusCode).toBe(403);
    const stranger = api(app, await tokenFor(app, other.code, 'owner'));
    expect([403, 404]).toContain((await stranger.get(`${base(shop)}/orders`)).statusCode);
  });

  it('lists shifts for managers only and reveals the expected cash after the count', async () => {
    const shop = await provisionShop(platform);
    const { manager, cashier } = await clients(shop);
    const opened = await cashier.send(
      'POST',
      `${base(shop)}/shifts`,
      { openingCashVnd: 200_000 },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(opened.statusCode, opened.body).toBe(201);
    const shift = opened.json<ShiftView>();
    const range = `from=${day(-1)}&to=${day(1)}`;

    expect((await cashier.get(`${base(shop)}/shifts?${range}`)).statusCode).toBe(403);
    const open = (await manager.get(`${base(shop)}/shifts?${range}`)).json<ShiftSummaryView[]>();
    expect(open).toEqual([
      expect.objectContaining({
        id: shift.id,
        status: 'open',
        openedByName: 'Cashier',
        openingCashVnd: 200_000,
        expectedCashVnd: null,
        differenceVnd: null,
        paymentsVnd: 0,
      }),
    ]);

    const closed = await cashier.send(
      'POST',
      `${base(shop)}/shifts/${shift.id}/close`,
      { countedCashVnd: 190_000 },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(closed.statusCode, closed.body).toBe(200);
    const after = (await manager.get(`${base(shop)}/shifts?${range}`)).json<ShiftSummaryView[]>();
    expect(after[0]).toMatchObject({
      status: 'closed',
      closedByName: 'Cashier',
      countedCashVnd: 190_000,
      expectedCashVnd: 200_000,
      differenceVnd: -10_000,
    });

    expect(
      (await manager.get(`${base(shop)}/shifts?from=${day(-40)}&to=${day(0)}`)).statusCode,
    ).toBe(400);
    expect((await manager.get(`${base(shop)}/shifts?from=${day(1)}&to=${day(0)}`)).statusCode).toBe(
      400,
    );
  });

  it('shows print activity to printer managers with order codes and hub status', async () => {
    const shop = await provisionShop(platform);
    const { owner, cashier } = await clients(shop);
    const order = await placeOrder(cashier, shop, 'T1');

    expect((await cashier.get(`${base(shop)}/print-jobs`)).statusCode).toBe(403);
    const res = await owner.get(`${base(shop)}/print-jobs`);
    expect(res.statusCode, res.body).toBe(200);
    const activity = res.json<PrintActivityView>();
    expect(activity.hubOnline).toBe(false);
    expect(activity.waiting).toBe(activity.jobs.filter((j) => j.printedAt === null).length);
    expect(activity.jobs).toEqual([
      expect.objectContaining({
        kind: 'kitchen_ticket',
        copy: 1,
        orderCodes: [order.code],
        tableName: 'T1',
        requestedByName: 'Cashier',
        printedAt: null,
        printedDeviceName: null,
      }),
    ]);
  });
});
