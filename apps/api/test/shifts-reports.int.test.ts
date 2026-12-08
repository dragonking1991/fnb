import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { CashPaymentView, OrderView, SalesReportView, ShiftView } from '@fnb/contracts';
import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  api,
  asTenant,
  idempotencyKey,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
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

describe('shifts, cash payments and reports', () => {
  it('releases a table only after its last unpaid round is settled', async () => {
    const shop = await provisionShop(platform);
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
    const base = `/v1/branches/${shop.branchIds[0]}`;
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    expect(
      (
        await owner.send('PATCH', '/v1/settings/modules/qr_ordering', {
          settings: { requireStaffOpenedSession: false },
        })
      ).statusCode,
    ).toBe(200);
    const guest = await app.inject({
      method: 'POST',
      url: `/v1/public/qr/${shop.qrTokens.T1}/orders`,
      remoteAddress: randomIp(),
      payload: {
        clientRequestId: randomUUID(),
        items: [{ productId: shop.productIds.Latte, quantity: 1 }],
      },
    });
    expect(guest.statusCode, guest.body).toBe(202);
    const pending = await asTenant<{
      id: string;
      version: number;
      table_session_id: string | null;
    }>(
      platform,
      shop.tenantId,
      "SELECT id, version, table_session_id FROM orders WHERE table_id = $1 AND source = 'qr'",
      [shop.tableIds.T1],
    );
    expect(pending.rows[0]!.table_session_id).toBeNull();
    const shift = (
      await cashier.send(
        'POST',
        `${base}/shifts`,
        { openingCashVnd: 0 },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<ShiftView>();
    const orders: OrderView[] = [
      (
        await cashier.send(
          'POST',
          `${base}/orders`,
          {
            tableId: shop.tableIds.T1,
            items: [{ productId: shop.productIds.Latte, quantity: 1 }],
          },
          { 'idempotency-key': idempotencyKey() },
        )
      ).json<OrderView>(),
    ];
    const qr = pending.rows[0]!;
    const confirmed = await cashier.send(
      'POST',
      `${base}/orders/${qr.id}/confirm`,
      { version: qr.version },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(confirmed.statusCode, confirmed.body).toBe(200);
    orders.push(confirmed.json<OrderView>());
    for (let i = 0; i < 2; i++) {
      const order = orders[i]!;
      expect(
        (
          await cashier.send(
            'POST',
            `${base}/orders/${order.id}/cash-payment`,
            {
              shiftId: shift.id,
              receivedCashVnd: 45000,
              version: order.version,
            },
            { 'idempotency-key': idempotencyKey() },
          )
        ).statusCode,
      ).toBe(200);
      const table = await asTenant<{ status: string }>(
        platform,
        shop.tenantId,
        'SELECT status FROM dining_tables WHERE id = $1',
        [shop.tableIds.T1],
      );
      expect(table.rows[0]!.status).toBe(i === 0 ? 'occupied' : 'available');
      const sessions = await asTenant<{ status: string }>(
        platform,
        shop.tenantId,
        'SELECT status FROM table_sessions WHERE table_id = $1',
        [shop.tableIds.T1],
      );
      expect(sessions.rows[0]!.status).toBe(i === 0 ? 'open' : 'closed');
    }
  });

  it('counts cash blindly, settles the exact balance once and reports/export receipts safely', async () => {
    const shop = await provisionShop(platform);
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const base = `/v1/branches/${shop.branchIds[0]}`;
    await asTenant(platform, shop.tenantId, 'UPDATE products SET name = $1 WHERE id = $2', [
      '=1+1',
      shop.productIds.Latte,
    ]);
    const opened = await cashier.send(
      'POST',
      `${base}/shifts`,
      { openingCashVnd: 100_000 },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(opened.statusCode, opened.body).toBe(201);
    const shift = opened.json<ShiftView>();
    expect(shift.expectedCashVnd).toBeNull();
    expect((await cashier.get(`${base}/shifts/current`)).json()).toMatchObject({
      id: shift.id,
      expectedCashVnd: null,
    });
    const order = (
      await cashier.send(
        'POST',
        `${base}/orders`,
        {
          items: [{ productId: shop.productIds.Latte, quantity: 2 }],
        },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<OrderView>();
    const key = idempotencyKey();
    const collect = () =>
      cashier.send(
        'POST',
        `${base}/orders/${order.id}/cash-payment`,
        {
          shiftId: shift.id,
          receivedCashVnd: 100_000,
          version: order.version,
        },
        { 'idempotency-key': key },
      );
    const payment = await collect();
    expect(payment.statusCode, payment.body).toBe(200);
    expect(payment.json<CashPaymentView>()).toMatchObject({ amountVnd: 90_000, changeVnd: 10_000 });
    expect((await collect()).json()).toEqual(payment.json());
    expect((await cashier.get(`${base}/orders/${order.id}`)).json()).toMatchObject({
      status: 'paid',
    });
    expect((await cashier.get(`${base}/shifts/current`)).json()).toMatchObject({
      expectedCashVnd: null,
    });
    const snapshot = await owner.get(`${base}/dashboard`);
    expect(snapshot.statusCode, snapshot.body).toBe(200);
    expect(snapshot.json()).toMatchObject({
      timezone: 'Asia/Ho_Chi_Minh',
      netReceiptsVnd: 90000,
      paidOrders: 1,
      openTables: 0,
    });
    expect((await cashier.get(`${base}/dashboard`)).statusCode).toBe(403);
    const closeKey = idempotencyKey();
    const close = () =>
      cashier.send(
        'POST',
        `${base}/shifts/${shift.id}/close`,
        { countedCashVnd: 189_000 },
        { 'idempotency-key': closeKey },
      );
    const closed = await close();
    expect(closed.statusCode, closed.body).toBe(200);
    expect(closed.json()).toMatchObject({
      status: 'closed',
      expectedCashVnd: 190_000,
      countedCashVnd: 189_000,
    });
    expect((await close()).json()).toEqual(closed.json());
    expect((await cashier.get(`${base}/shifts/current`)).json()).toBeNull();

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
      new Date(),
    );
    const query = `from=${today}&to=${today}`;
    const report = await owner.get(`${base}/reports/sales?${query}`);
    expect(report.statusCode, report.body).toBe(200);
    expect(report.json<SalesReportView>()).toMatchObject({
      collections: [{ method: 'cash', amountVnd: 90_000, transactions: 1 }],
      shifts: [{ shiftId: shift.id, amountVnd: 90_000 }],
      topProducts: [{ name: '=1+1', quantity: 2 }],
    });
    expect(
      (await owner.get(`${base}/reports/sales/export?${query}`)).json<{ csv: string }>().csv,
    ).toContain(`"'=1+1"`);
    expect((await cashier.get(`${base}/reports/sales?${query}`)).statusCode).toBe(403);
    expect(
      (await owner.get(`${base}/reports/sales?from=2026-01-01&to=2026-12-31`)).statusCode,
    ).toBe(400);
  });

  it('cannot use another cashier’s drawer or cross branches, and close/payment serialize', async () => {
    const shop = await provisionShop(platform);
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const base = `/v1/branches/${shop.branchIds[0]}`;
    const shift = (
      await cashier.send(
        'POST',
        `${base}/shifts`,
        { openingCashVnd: 0 },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<ShiftView>();
    expect(
      (
        await owner.send(
          'POST',
          `${base}/shifts/${shift.id}/close`,
          { countedCashVnd: 0 },
          { 'idempotency-key': idempotencyKey() },
        )
      ).statusCode,
    ).toBe(403);
    expect((await cashier.get(`/v1/branches/${shop.branchIds[1]}/shifts/current`)).statusCode).toBe(
      403,
    );
    const order = (
      await cashier.send(
        'POST',
        `${base}/orders`,
        { items: [{ productId: shop.productIds.Latte, quantity: 1 }] },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<OrderView>();
    const results = await Promise.all([
      cashier.send(
        'POST',
        `${base}/shifts/${shift.id}/close`,
        { countedCashVnd: 45_000 },
        { 'idempotency-key': idempotencyKey() },
      ),
      cashier.send(
        'POST',
        `${base}/orders/${order.id}/cash-payment`,
        {
          shiftId: shift.id,
          receivedCashVnd: 45_000,
          version: order.version,
        },
        { 'idempotency-key': idempotencyKey() },
      ),
    ]);
    expect(results[0].statusCode, results[0].body).toBe(200);
    expect([200, 409]).toContain(results[1].statusCode);
    expect(results[0].json<ShiftView>().expectedCashVnd).toBe(
      results[1].statusCode === 200 ? 45_000 : 0,
    );
    const lateOrder = (
      await cashier.send(
        'POST',
        `${base}/orders`,
        { items: [{ productId: shop.productIds.Latte, quantity: 1 }] },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<OrderView>();
    expect(
      (
        await cashier.send(
          'POST',
          `${base}/orders/${lateOrder.id}/cash-payment`,
          {
            shiftId: shift.id,
            receivedCashVnd: 45_000,
            version: lateOrder.version,
          },
          { 'idempotency-key': idempotencyKey() },
        )
      ).statusCode,
    ).toBe(409);
  });
});
