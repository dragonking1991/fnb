import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  KITCHEN_LIMITS,
  type KitchenTicketView,
  type OrderView,
  type PendingQrOrderView,
  type PublicOrderAccepted,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  api,
  asTenant,
  idempotencyKey,
  inTenant,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let shop: Shop;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform);
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

interface Line {
  readonly productId: string;
  readonly quantity: number;
  readonly note?: string;
}

const sessions = new Map<string, Promise<string>>();
const as = async (s: Shop, username: string) => {
  const key = `${s.code}:${username}`;
  if (!sessions.has(key)) sessions.set(key, tokenFor(app, s.code, username));
  return api(app, await sessions.get(key));
};

const kitchenUrl = (s: Shop, branchIndex = 0) => `/v1/branches/${s.branchIds[branchIndex]}/kitchen`;
const latte = (s: Shop, quantity = 1, note?: string): Line => ({
  productId: s.productIds.Latte!,
  quantity,
  ...(note ? { note } : {}),
});
const espresso = (s: Shop, quantity = 1): Line => ({ productId: s.productIds.Espresso!, quantity });

async function placeOrder(
  s: Shop,
  username: string,
  items: Line[],
  { tableId, branchIndex = 0 }: { tableId?: string | undefined; branchIndex?: number } = {},
): Promise<OrderView> {
  const res = await (
    await as(s, username)
  ).send(
    'POST',
    `/v1/branches/${s.branchIds[branchIndex]}/orders`,
    { ...(tableId ? { tableId } : {}), items },
    { 'idempotency-key': idempotencyKey() },
  );
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

async function guestOrder(s: Shop, table: string, items: Line[]): Promise<PublicOrderAccepted> {
  const res = await app.inject({
    method: 'POST',
    url: `/v1/public/qr/${s.qrTokens[table]}/orders`,
    remoteAddress: randomIp(),
    payload: { clientRequestId: randomUUID(), items },
  });
  expect(res.statusCode, res.body).toBe(202);
  return res.json<PublicOrderAccepted>();
}

async function tickets(s: Shop, username = 'kitchen'): Promise<KitchenTicketView[]> {
  const res = await (await as(s, username)).get(`${kitchenUrl(s)}/tickets`);
  expect(res.statusCode, res.body).toBe(200);
  return res.json<KitchenTicketView[]>();
}

const ticketOf = async (s: Shop, orderId: string) =>
  (await tickets(s)).find((t) => t.orderId === orderId);

const move = async (
  s: Shop,
  itemIds: string[],
  status: string,
  { username = 'kitchen', branchIndex = 0 } = {},
) =>
  (await as(s, username)).send('PATCH', `${kitchenUrl(s, branchIndex)}/items`, { itemIds, status });

const ids = (order: OrderView) => order.items.map((i) => i.id);

describe('kitchen tickets', () => {
  it('lists confirmed rounds oldest first, with the table and the lines left to cook', async () => {
    const dineIn = await placeOrder(shop, 'waiter', [latte(shop, 2, 'ít đá'), espresso(shop)], {
      tableId: shop.tableIds.T1,
    });
    const takeaway = await placeOrder(shop, 'cashier', [espresso(shop, 3)]);

    const listed = (await tickets(shop)).filter((t) =>
      [dineIn.id, takeaway.id].includes(t.orderId),
    );
    expect(listed.map((t) => t.orderId)).toEqual([dineIn.id, takeaway.id]);
    expect(listed[0]).toMatchObject({
      code: dineIn.code,
      tableId: shop.tableIds.T1,
      tableName: 'T1',
      source: 'pos',
      items: [
        { id: dineIn.items[0]!.id, name: 'Latte', quantity: 2, note: 'ít đá' },
        { id: dineIn.items[1]!.id, name: 'Espresso', quantity: 1, note: null },
      ],
    });
    expect(listed[1]).toMatchObject({ tableId: null, tableName: null });
    // Floor staff read the screen too, to see what is ready to serve.
    for (const username of ['waiter', 'cashier']) {
      expect((await tickets(shop, username)).map((t) => t.orderId)).toContain(dineIn.id);
    }

    const [first, second] = ids(dineIn) as [string, string];
    expect((await move(shop, [first], 'ready')).json()).toEqual({
      itemIds: [first],
      kitchenStatus: 'ready',
    });
    expect((await move(shop, [first], 'served')).statusCode).toBe(200);
    expect((await ticketOf(shop, dineIn.id))?.items.map((i) => i.id)).toEqual([second]);
    for (const status of ['preparing', 'ready', 'served']) {
      expect((await move(shop, [second], status)).statusCode).toBe(200);
    }
    expect(await ticketOf(shop, dineIn.id)).toBeUndefined();
  });

  it('leaves rounds older than the ticket window off the screen', async () => {
    const stale = await inTenant(platform, shop.tenantId, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO orders (tenant_id, branch_id, code, source, created_at)
         VALUES ($1, $2, 'STALE-0001', 'pos', now() - make_interval(hours => $3))
         RETURNING id`,
        [shop.tenantId, shop.branchIds[0], KITCHEN_LIMITS.ticketWindowHours + 1],
      );
      const added = await c.query(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
         VALUES ($1, $2, $3, $4, 'Latte', 45000, 1)`,
        [shop.tenantId, shop.branchIds[0], rows[0]!.id, shop.productIds.Latte],
      );
      expect(added.rowCount).toBe(1);
      return rows[0]!.id;
    });
    expect(await ticketOf(shop, stale)).toBeUndefined();
  });

  it('sends auto-confirmed guest rounds straight to the kitchen, others after staff', async () => {
    const s = await provisionShop(platform);
    await placeOrder(s, 'waiter', [latte(s)], { tableId: s.tableIds.T1 });
    const waiting = await guestOrder(s, 'T1', [espresso(s)]);
    expect(waiting.status).toBe('pending_confirmation');
    expect((await tickets(s)).map((t) => t.code)).not.toContain(waiting.orderCode);

    const staff = await as(s, 'waiter');
    const base = `/v1/branches/${s.branchIds[0]}/orders`;
    const list = await staff.get(`${base}/pending-qr`);
    expect(list.statusCode).toBe(200);
    const pending = list.json<PendingQrOrderView[]>().find((o) => o.code === waiting.orderCode)!;
    expect(pending).toMatchObject({ tableName: 'T1', totalVnd: 30_000 });
    expect((await (await as(s, 'kitchen')).get(`${base}/pending-qr`)).statusCode).toBe(403);
    expect((await staff.get(`/v1/branches/${s.branchIds[1]}/orders/pending-qr`)).statusCode).toBe(
      403,
    );
    expect(
      (
        await staff.send(
          'POST',
          `${base}/${pending.id}/confirm`,
          { version: pending.version + 1 },
          { 'idempotency-key': idempotencyKey() },
        )
      ).statusCode,
    ).toBe(409);
    const confirmKey = idempotencyKey();
    const confirm = () =>
      staff.send(
        'POST',
        `${base}/${pending.id}/confirm`,
        { version: pending.version },
        { 'idempotency-key': confirmKey },
      );
    const accepted = await confirm();
    expect(accepted.statusCode, accepted.body).toBe(200);
    expect(accepted.json()).toMatchObject({ id: pending.id, status: 'open', totalVnd: 30_000 });
    expect((await confirm()).json()).toEqual(accepted.json());
    expect((await tickets(s)).find((t) => t.orderId === pending.id)).toMatchObject({
      tableName: 'T1',
      source: 'qr',
      items: [{ name: 'Espresso', quantity: 1 }],
    });
    expect((await staff.get(`${base}/pending-qr`)).json()).toEqual([]);
    expect(
      (
        await staff.send(
          'POST',
          `${base}/${pending.id}/confirm`,
          { version: pending.version },
          { 'idempotency-key': idempotencyKey() },
        )
      ).statusCode,
    ).toBe(409);

    const patched = await (
      await as(s, 'owner')
    ).send('PATCH', '/v1/settings/modules/qr_ordering', { settings: { autoConfirm: true } });
    expect(patched.statusCode, patched.body).toBe(200);
    const confirmed = await guestOrder(s, 'T1', [{ ...espresso(s, 2), note: 'không đường' }]);
    expect(confirmed.status).toBe('open');
    expect((await tickets(s)).find((t) => t.code === confirmed.orderCode)).toMatchObject({
      source: 'qr',
      tableName: 'T1',
      items: [{ name: 'Espresso', quantity: 2, note: 'không đường', kitchenStatus: 'pending' }],
    });
  });
});

describe('kitchen progress', () => {
  it('is for kitchen staff of the branch, on lines of that branch only', async () => {
    const order = await placeOrder(shop, 'waiter', [latte(shop)]);
    const [line] = ids(order) as [string];
    for (const username of ['waiter', 'cashier']) {
      expect((await move(shop, [line], 'preparing', { username })).statusCode).toBe(403);
    }
    expect((await move(shop, [line], 'preparing', { branchIndex: 1 })).json()).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });
    expect(
      (await (await as(shop, 'kitchen')).get(`${kitchenUrl(shop, 1)}/tickets`)).json(),
    ).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });

    // Lines of another branch or shop are not found, and nothing in the batch moves.
    const patio = await placeOrder(shop, 'owner', [latte(shop)], { branchIndex: 1 });
    const other = await provisionShop(platform);
    const foreign = await placeOrder(other, 'owner', [latte(other)]);
    for (const stranger of [patio.items[0]!.id, foreign.items[0]!.id]) {
      expect((await move(shop, [line, stranger], 'preparing')).statusCode).toBe(404);
    }
    expect((await ticketOf(shop, order.id))?.items[0]?.kitchenStatus).toBe('pending');
    expect(
      (await move(shop, [patio.items[0]!.id], 'preparing', { username: 'owner', branchIndex: 1 }))
        .statusCode,
    ).toBe(200);
  });

  it('refuses moves the kitchen may not make and treats repeats as done', async () => {
    const order = await placeOrder(shop, 'cashier', [latte(shop), espresso(shop)]);
    const [first, second] = ids(order) as [string, string];
    expect((await move(shop, [first], 'served')).json()).toMatchObject({
      status: 409,
      code: 'kitchen_move_not_allowed',
      meta: { itemIds: [first] },
    });

    // Two screens tapping the same line at once both succeed.
    const taps = await Promise.all([
      move(shop, [first], 'preparing'),
      move(shop, [first], 'preparing'),
    ]);
    expect(taps.map((r) => r.statusCode)).toEqual([200, 200]);

    // One line that may not move stops the whole batch.
    expect((await move(shop, [first], 'ready')).statusCode).toBe(200);
    expect((await move(shop, [first, second], 'served')).json()).toMatchObject({
      code: 'kitchen_move_not_allowed',
      meta: { itemIds: [second] },
    });
    expect((await ticketOf(shop, order.id))?.items.map((i) => i.kitchenStatus)).toEqual([
      'ready',
      'pending',
    ]);

    // A mis-tap goes one step back; served is final.
    expect((await move(shop, [first], 'preparing')).statusCode).toBe(200);
    expect((await move(shop, [first], 'ready')).statusCode).toBe(200);
    expect((await move(shop, [first], 'served')).statusCode).toBe(200);
    expect((await move(shop, [first], 'served')).statusCode).toBe(200);
    expect((await move(shop, [first], 'ready')).json()).toMatchObject({
      code: 'kitchen_move_not_allowed',
    });
  });

  it('keeps cooking paid rounds, never cancelled or unconfirmed ones', async () => {
    const paid = await placeOrder(shop, 'cashier', [latte(shop)]);
    const payment = await asTenant(
      platform,
      shop.tenantId,
      "INSERT INTO payments (tenant_id, branch_id, order_id, kind, method, amount_vnd) VALUES ($1, $2, $3, 'payment', 'card', $4)",
      [shop.tenantId, shop.branchIds[0], paid.id, paid.totalVnd],
    );
    expect(payment.rowCount).toBe(1);
    expect(await ticketOf(shop, paid.id)).toBeDefined();
    expect((await move(shop, ids(paid), 'preparing')).statusCode).toBe(200);

    const cancelled = await placeOrder(shop, 'cashier', [latte(shop)]);
    const cancel = await asTenant(
      platform,
      shop.tenantId,
      "UPDATE orders SET status = 'cancelled' WHERE id = $1",
      [cancelled.id],
    );
    expect(cancel.rowCount).toBe(1);
    expect(await ticketOf(shop, cancelled.id)).toBeUndefined();
    expect((await move(shop, ids(cancelled), 'preparing')).json()).toMatchObject({
      status: 409,
      code: 'kitchen_move_not_allowed',
      meta: { itemIds: ids(cancelled) },
    });

    await placeOrder(shop, 'waiter', [latte(shop)], { tableId: shop.tableIds.T2 });
    const guest = await guestOrder(shop, 'T2', [espresso(shop)]);
    const { rows } = await asTenant<{ id: string }>(
      platform,
      shop.tenantId,
      'SELECT i.id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.code = $1',
      [guest.orderCode],
    );
    expect((await move(shop, [rows[0]!.id], 'preparing')).json()).toMatchObject({
      code: 'kitchen_move_not_allowed',
    });
  });

  it('switches off with the kitchen module', async () => {
    const s = await provisionShop(platform);
    const off = await (
      await as(s, 'owner')
    ).send('PATCH', '/v1/settings/modules/kitchen', { enabled: false });
    expect(off.statusCode, off.body).toBe(200);
    const order = await placeOrder(s, 'cashier', [latte(s)]);
    const disabled = { status: 403, code: 'module_disabled', meta: { module: 'kitchen' } };
    expect((await (await as(s, 'kitchen')).get(`${kitchenUrl(s)}/tickets`)).json()).toMatchObject(
      disabled,
    );
    expect((await move(s, ids(order), 'preparing')).json()).toMatchObject(disabled);
  });

  it('validates the batch', async () => {
    const id = randomUUID();
    const kitchen = await as(shop, 'kitchen');
    for (const body of [
      { itemIds: [], status: 'ready' },
      { itemIds: [id, id], status: 'ready' },
      {
        itemIds: Array.from({ length: KITCHEN_LIMITS.itemsPerUpdate + 1 }, () => randomUUID()),
        status: 'ready',
      },
      { itemIds: [id], status: 'voided' },
      { itemIds: ['1 OR 1=1'], status: 'ready' },
      { itemIds: [id], status: 'ready', orderId: id },
    ]) {
      const res = await kitchen.send('PATCH', `${kitchenUrl(shop)}/items`, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await move(shop, [id], 'ready')).statusCode).toBe(404);
  });
});
