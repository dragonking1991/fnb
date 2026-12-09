import { createHash, randomBytes } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  OrderView,
  ShiftView,
  TableBillView,
  TableMovedView,
  TablePaymentView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  PASSWORD,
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

type Client = ReturnType<typeof api>;

async function staff(shop: Shop) {
  return {
    cashier: api(app, await tokenFor(app, shop.code, 'cashier')),
    manager: api(app, await tokenFor(app, shop.code, 'manager')),
    waiter: api(app, await tokenFor(app, shop.code, 'waiter')),
  };
}

const post = (client: Client, url: string, body: unknown, key = idempotencyKey()) =>
  client.send('POST', url, body, { 'idempotency-key': key });

async function order(
  client: Client,
  shop: Shop,
  table: string,
  items: { product: string; quantity: number }[],
): Promise<OrderView> {
  const res = await post(client, `/v1/branches/${shop.branchIds[0]}/orders`, {
    tableId: shop.tableIds[table],
    items: items.map((i) => ({ productId: shop.productIds[i.product], quantity: i.quantity })),
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

async function bill(client: Client, shop: Shop, table: string): Promise<TableBillView> {
  const res = await client.get(
    `/v1/branches/${shop.branchIds[0]}/tables/${shop.tableIds[table]}/bill`,
  );
  expect(res.statusCode, res.body).toBe(200);
  return res.json<TableBillView>();
}

const snapshot = (b: TableBillView) =>
  b.orders
    .filter((o) => o.status === 'open' || o.status === 'awaiting_payment')
    .map((o) => ({ orderId: o.id, version: o.version }));

const manager = { username: 'manager', password: PASSWORD };

describe('table bill operations', () => {
  it('resolves scanned QR only inside the active tenant and branch without opening or ordering', async () => {
    const shop = await provisionShop(platform);
    const other = await provisionShop(platform);
    const { waiter } = await staff(shop);
    const token = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    await asTenant(
      platform,
      shop.tenantId,
      "UPDATE dining_tables SET qr_token_hash = decode($1, 'hex') WHERE id = $2",
      [hash, shop.tableIds.T1],
    );
    const url = `/v1/branches/${shop.branchIds[0]}/tables/resolve-qr`;
    const found = await waiter.send('POST', url, { token });
    expect(found.statusCode, found.body).toBe(200);
    expect(found.json()).toMatchObject({
      branchId: shop.branchIds[0],
      tableId: shop.tableIds.T1,
      tableName: 'T1',
    });
    expect((await api(app).send('POST', url, { token })).statusCode).toBe(401);
    expect((await waiter.send('POST', url, { token: 'bad' })).statusCode).toBe(400);
    const outsider = api(app, await tokenFor(app, other.code, 'waiter'));
    expect(
      (
        await outsider.send('POST', `/v1/branches/${other.branchIds[0]}/tables/resolve-qr`, {
          token,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await waiter.send('POST', `/v1/branches/${shop.branchIds[1]}/tables/resolve-qr`, { token }))
        .statusCode,
    ).toBe(403);
    const rows = await asTenant<{ count: number }>(
      platform,
      shop.tenantId,
      'SELECT count(*) FROM orders',
    );
    expect(rows.rows[0]?.count).toBe(0);
    await asTenant(
      platform,
      shop.tenantId,
      'UPDATE dining_tables SET is_active = false WHERE id = $1',
      [shop.tableIds.T1],
    );
    expect((await waiter.send('POST', url, { token })).statusCode).toBe(404);
  });

  it('voids a line only with a different colleague who may approve it', async () => {
    const shop = await provisionShop(platform);
    const { cashier } = await staff(shop);
    const round = await order(cashier, shop, 'T1', [
      { product: 'Latte', quantity: 1 },
      { product: 'Espresso', quantity: 2 },
    ]);
    expect(round.totalVnd).toBe(105_000);
    const latte = round.items.find((i) => i.productId === shop.productIds.Latte)!;
    const url = `/v1/branches/${shop.branchIds[0]}/orders/${round.id}/items/${latte.id}/void`;
    const body = (approval: { username: string; password: string }) => ({
      version: round.version,
      reason: 'Guest changed mind',
      approval,
    });

    const self = await post(cashier, url, body({ username: 'cashier', password: PASSWORD }));
    expect(self.json<{ code: string }>().code).toBe('approval_self');
    const waiter = await post(cashier, url, body({ username: 'waiter', password: PASSWORD }));
    expect(waiter.json<{ code: string }>().code).toBe('approval_not_allowed');
    const wrong = await post(cashier, url, body({ username: 'manager', password: 'wrong-pass-1' }));
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json<{ code: string }>().code).toBe('approval_invalid');

    const key = idempotencyKey();
    const voided = await post(cashier, url, body(manager), key);
    expect(voided.statusCode, voided.body).toBe(200);
    const after = voided.json<OrderView>();
    expect(after.totalVnd).toBe(60_000);
    expect(after.items.find((i) => i.id === latte.id)).toMatchObject({
      kitchenStatus: 'voided',
      voidReason: 'Guest changed mind',
    });
    const replay = await post(cashier, url, body(manager), key);
    expect(replay.json<OrderView>()).toEqual(after);
    expect((await post(cashier, url, body(manager))).json<{ code: string }>().code).toBe(
      'stale_version',
    );

    const { rows } = await asTenant<{ void_approved_by: string; voided_by: string }>(
      platform,
      shop.tenantId,
      'SELECT void_approved_by, voided_by FROM order_items WHERE id = $1',
      [latte.id],
    );
    expect(rows[0]).toEqual({
      void_approved_by: shop.userIds.manager,
      voided_by: shop.userIds.cashier,
    });
    const audit = await asTenant<{ action: string; data: Record<string, unknown> }>(
      platform,
      shop.tenantId,
      "SELECT action, data FROM audit_log WHERE action IN ('order.item_voided', 'auth.approval_failed') ORDER BY id",
    );
    expect(audit.rows.map((r) => r.action)).toEqual(['auth.approval_failed', 'order.item_voided']);
    expect(JSON.stringify(audit.rows)).not.toContain(PASSWORD);
  });

  it('changes discounts only through the approved ledger', async () => {
    const shop = await provisionShop(platform);
    const { cashier } = await staff(shop);
    const first = await order(cashier, shop, 'T2', [{ product: 'Latte', quantity: 1 }]);
    await order(cashier, shop, 'T2', [{ product: 'Espresso', quantity: 2 }]);

    await expect(
      inTenant(platform, shop.tenantId, (c) =>
        c.query('UPDATE orders SET discount_vnd = 1000 WHERE id = $1', [first.id]),
      ),
    ).rejects.toThrow(/discount change is not recorded/);

    const url = `/v1/branches/${shop.branchIds[0]}/tables/${shop.tableIds.T2}/discount`;
    const before = await bill(cashier, shop, 'T2');
    expect(before.dueVnd).toBe(105_000);
    const noApproval = await post(cashier, url, {
      rounds: snapshot(before),
      kind: 'percent',
      value: 10,
      reason: 'Regular',
    });
    expect(noApproval.statusCode).toBe(400);

    const tenPercent = await post(cashier, url, {
      rounds: snapshot(before),
      kind: 'percent',
      value: 10,
      reason: 'Regular',
      approval: manager,
    });
    expect(tenPercent.statusCode, tenPercent.body).toBe(200);
    const discounted = tenPercent.json<TableBillView>();
    expect(discounted.orders.map((o) => o.discountVnd)).toEqual([4_500, 6_000]);
    expect(discounted.dueVnd).toBe(94_500);

    const stale = await post(cashier, url, {
      rounds: snapshot(before),
      kind: 'percent',
      value: 0,
      reason: 'Undo',
    });
    expect(stale.json<{ code: string }>().code).toBe('bill_changed');
    const tooMuch = await post(cashier, url, {
      rounds: snapshot(discounted),
      kind: 'amount',
      value: 200_000,
      reason: 'Too much',
      approval: manager,
    });
    expect(tooMuch.json<{ code: string }>().code).toBe('discount_too_large');

    const removed = await post(cashier, url, {
      rounds: snapshot(discounted),
      kind: 'amount',
      value: 0,
      reason: 'Undo',
    });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(removed.json<TableBillView>().dueVnd).toBe(105_000);

    const ledger = await asTenant<{ amount_vnd: string; approved_by: string | null }>(
      platform,
      shop.tenantId,
      'SELECT amount_vnd, approved_by FROM order_discounts ORDER BY created_at, id',
    );
    expect(ledger.rows.map((r) => [Number(r.amount_vnd), r.approved_by])).toEqual([
      [4_500, shop.userIds.manager],
      [6_000, shop.userIds.manager],
      [0, null],
      [0, null],
    ]);

    // A full comp closes the round as paid with nothing to collect.
    const comp = await post(cashier, url, {
      rounds: snapshot(await bill(cashier, shop, 'T2')),
      kind: 'percent',
      value: 100,
      reason: 'Owner guests',
      approval: manager,
    });
    expect(comp.statusCode, comp.body).toBe(200);
    expect(comp.json<TableBillView>()).toMatchObject({ orders: [], dueVnd: 0 });
    const t2 = await asTenant<{ status: string }>(
      platform,
      shop.tenantId,
      'SELECT status FROM dining_tables WHERE id = $1',
      [shop.tableIds.T2],
    );
    expect(t2.rows[0]!.status).toBe('available');
  });

  it('splits, transfers and merges without re-pricing lines', async () => {
    const shop = await provisionShop(platform);
    const { cashier, waiter } = await staff(shop);
    const base = `/v1/branches/${shop.branchIds[0]}`;
    const round = await order(cashier, shop, 'T1', [
      { product: 'Latte', quantity: 1 },
      { product: 'Espresso', quantity: 1 },
    ]);
    await asTenant(platform, shop.tenantId, 'UPDATE products SET price_vnd = 99000 WHERE id = $1', [
      shop.productIds.Latte,
    ]);
    const latte = round.items.find((i) => i.productId === shop.productIds.Latte)!;

    const all = await post(cashier, `${base}/orders/${round.id}/split`, {
      version: round.version,
      itemIds: round.items.map((i) => i.id),
    });
    expect(all.statusCode).toBe(422);
    expect(
      (
        await post(waiter, `${base}/orders/${round.id}/split`, {
          version: round.version,
          itemIds: [latte.id],
        })
      ).statusCode,
    ).toBe(403);
    const split = await post(cashier, `${base}/orders/${round.id}/split`, {
      version: round.version,
      itemIds: [latte.id],
    });
    expect(split.statusCode, split.body).toBe(200);
    const splitBill = split.json<TableBillView>();
    expect(splitBill.orders.map((o) => o.totalVnd)).toEqual([30_000, 45_000]);
    expect(splitBill.orders[1]!.items[0]!.id).toBe(latte.id);

    const transfer = await post(cashier, `${base}/tables/${shop.tableIds.T1}/transfer`, {
      rounds: snapshot(splitBill),
      targetTableId: shop.tableIds.T2,
    });
    expect(transfer.statusCode, transfer.body).toBe(200);
    expect(transfer.json<TableMovedView>().orderIds).toHaveLength(2);
    expect((await bill(cashier, shop, 'T1')).orders).toHaveLength(0);
    const moved = await bill(cashier, shop, 'T2');
    expect(moved.dueVnd).toBe(75_000);
    expect(moved.table.status).toBe('occupied');

    await order(cashier, shop, 'T1', [{ product: 'Espresso', quantity: 1 }]);
    const busy = await post(cashier, `${base}/tables/${shop.tableIds.T1}/transfer`, {
      rounds: snapshot(await bill(cashier, shop, 'T1')),
      targetTableId: shop.tableIds.T2,
    });
    expect(busy.json<{ code: string }>().code).toBe('table_unavailable');
    const merge = await post(cashier, `${base}/tables/${shop.tableIds.T1}/merge`, {
      rounds: snapshot(await bill(cashier, shop, 'T1')),
      targetTableId: shop.tableIds.T2,
    });
    expect(merge.statusCode, merge.body).toBe(200);
    expect((await bill(cashier, shop, 'T2')).dueVnd).toBe(105_000);
    const tables = await asTenant<{ id: string; status: string }>(
      platform,
      shop.tenantId,
      'SELECT id, status FROM dining_tables WHERE id = ANY($1) ORDER BY name',
      [[shop.tableIds.T1, shop.tableIds.T2]],
    );
    expect(tables.rows.map((t) => t.status)).toEqual(['available', 'occupied']);
    const sessions = await asTenant<{ table_id: string }>(
      platform,
      shop.tenantId,
      "SELECT table_id FROM table_sessions WHERE status = 'open'",
    );
    expect(sessions.rows.map((s) => s.table_id)).toEqual([shop.tableIds.T2]);
  });

  it('takes split tenders against the drawer and frees the table when settled', async () => {
    const shop = await provisionShop(platform);
    const { cashier, manager: managerClient } = await staff(shop);
    const base = `/v1/branches/${shop.branchIds[0]}`;
    await order(cashier, shop, 'T1', [{ product: 'Latte', quantity: 1 }]);
    await order(cashier, shop, 'T1', [{ product: 'Espresso', quantity: 2 }]);
    const url = `${base}/tables/${shop.tableIds.T1}/payments`;
    const current = await bill(cashier, shop, 'T1');

    const noShift = await post(managerClient, url, {
      rounds: snapshot(current),
      method: 'card',
      amountVnd: 10_000,
    });
    expect(noShift.json<{ code: string }>().code).toBe('shift_required');
    const shift = (await post(cashier, `${base}/shifts`, { openingCashVnd: 0 })).json<ShiftView>();
    const tooMuch = await post(cashier, url, {
      rounds: snapshot(current),
      method: 'card',
      amountVnd: 105_001,
    });
    expect(tooMuch.json<{ code: string }>().code).toBe('amount_exceeds_due');

    const card = await post(cashier, url, {
      rounds: snapshot(current),
      method: 'card',
      amountVnd: 50_000,
    });
    expect(card.statusCode, card.body).toBe(200);
    expect(card.json<TablePaymentView>()).toEqual({
      amountVnd: 50_000,
      changeVnd: 0,
      remainingVnd: 55_000,
      tableReleased: false,
    });
    const partly = await bill(cashier, shop, 'T1');
    expect(partly.orders.map((o) => o.paidVnd)).toEqual([5_000]);

    const cash = await post(cashier, url, {
      rounds: snapshot(partly),
      method: 'cash',
      amountVnd: 55_000,
      receivedCashVnd: 100_000,
    });
    expect(cash.statusCode, cash.body).toBe(200);
    expect(cash.json<TablePaymentView>()).toEqual({
      amountVnd: 55_000,
      changeVnd: 45_000,
      remainingVnd: 0,
      tableReleased: true,
    });
    const drawer = await asTenant<{ expected: string }>(
      platform,
      shop.tenantId,
      'SELECT app.shift_expected_cash($1) AS expected',
      [shift.id],
    );
    expect(Number(drawer.rows[0]!.expected)).toBe(55_000);
  });

  it('settles a bill of free items with a zero tender and frees the table', async () => {
    const shop = await provisionShop(platform, {
      menu: [
        {
          category: 'Free',
          products: [
            { name: 'Water', priceVnd: 0 },
            { name: 'Latte', priceVnd: 45_000 },
          ],
        },
      ],
    });
    const { cashier } = await staff(shop);
    const base = `/v1/branches/${shop.branchIds[0]}`;
    await post(cashier, `${base}/shifts`, { openingCashVnd: 0 });
    await order(cashier, shop, 'T1', [{ product: 'Water', quantity: 2 }]);
    await order(cashier, shop, 'T2', [{ product: 'Latte', quantity: 1 }]);
    const tender = (table: string, b: TableBillView, amountVnd: number) =>
      post(cashier, `${base}/tables/${shop.tableIds[table]}/payments`, {
        rounds: snapshot(b),
        method: 'cash',
        amountVnd,
        receivedCashVnd: amountVnd,
      });

    const owed = await tender('T2', await bill(cashier, shop, 'T2'), 0);
    expect(owed.statusCode).toBe(422);

    const free = await bill(cashier, shop, 'T1');
    expect(free.dueVnd).toBe(0);
    const settled = await tender('T1', free, 0);
    expect(settled.statusCode, settled.body).toBe(200);
    expect(settled.json<TablePaymentView>()).toEqual({
      amountVnd: 0,
      changeVnd: 0,
      remainingVnd: 0,
      tableReleased: true,
    });
    const after = await bill(cashier, shop, 'T1');
    expect(after.orders.filter((o) => o.status !== 'paid')).toEqual([]);
    const payments = await asTenant<{ n: string }>(
      platform,
      shop.tenantId,
      'SELECT count(*) AS n FROM payments WHERE order_id = $1',
      [free.orders[0]!.id],
    );
    expect(Number(payments.rows[0]!.n)).toBe(0);
  });
});
