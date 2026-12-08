import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { CashVoucherView, ShiftView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { api, idempotencyKey, pool, provisionShop, startApp, tokenFor } from './helpers.js';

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

it('keeps cash blind, blocks closing pending vouchers, books only approved amounts once', async () => {
  const shop = await provisionShop(platform);
  const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  const owner = api(app, await tokenFor(app, shop.code, 'owner'));
  const base = `/v1/branches/${shop.branchIds[0]}`;
  const shift = (
    await cashier.send(
      'POST',
      `${base}/shifts`,
      { openingCashVnd: 100000 },
      { 'idempotency-key': idempotencyKey() },
    )
  ).json<ShiftView>();
  const body = { shiftId: shift.id, kind: 'out', amountVnd: 20000, reason: 'Buy supplies' };
  const key = idempotencyKey();
  const create = () =>
    cashier.send('POST', `${base}/cash-vouchers`, body, { 'idempotency-key': key });
  const created = await create();
  expect(created.statusCode, created.body).toBe(201);
  const voucher = created.json<CashVoucherView>();
  expect((await create()).json()).toEqual(voucher);
  const close = () =>
    cashier.send(
      'POST',
      `${base}/shifts/${shift.id}/close`,
      { countedCashVnd: 80000 },
      { 'idempotency-key': idempotencyKey() },
    );
  expect((await close()).statusCode).toBe(409);
  const decisionKey = idempotencyKey();
  const approve = () =>
    owner.send(
      'POST',
      `${base}/cash-vouchers/${voucher.id}/decision`,
      { status: 'approved' },
      { 'idempotency-key': decisionKey },
    );
  expect((await approve()).statusCode).toBe(200);
  expect((await approve()).json()).toMatchObject({
    status: 'approved',
    approvedBy: shop.userIds.owner,
  });
  expect(
    (
      await owner.send(
        'POST',
        `${base}/cash-vouchers/${voucher.id}/decision`,
        { status: 'rejected' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(409);
  const current = (await cashier.get(`${base}/shifts/current`)).json<ShiftView>();
  expect(current.expectedCashVnd).toBeNull();
  const closed = await close();
  expect(closed.statusCode, closed.body).toBe(200);
  expect(closed.json<ShiftView>().expectedCashVnd).toBe(80000);
  expect(
    (
      await cashier.send('POST', `${base}/cash-vouchers`, body, {
        'idempotency-key': idempotencyKey(),
      })
    ).statusCode,
  ).toBe(409);
});

it('enforces another approver, permissions, branch, tenant, module and strict input', async () => {
  const shop = await provisionShop(platform);
  const other = await provisionShop(platform);
  const owner = api(app, await tokenFor(app, shop.code, 'owner'));
  const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  const waiter = api(app, await tokenFor(app, shop.code, 'waiter'));
  const stranger = api(app, await tokenFor(app, other.code, 'owner'));
  const manager = api(app, await tokenFor(app, shop.code, 'manager'));
  const base = `/v1/branches/${shop.branchIds[0]}`;
  expect((await stranger.get(`${base}/dashboard`)).statusCode).toBe(403);
  expect((await manager.get(`/v1/branches/${shop.branchIds[1]}/dashboard`)).statusCode).toBe(403);
  expect(
    (await owner.send('PATCH', '/v1/settings/modules/reports', { enabled: false })).statusCode,
  ).toBe(200);
  const overview = await owner.get(`${base}/dashboard`);
  expect(overview.statusCode, overview.body).toBe(200);
  expect(overview.json()).toMatchObject({ netReceiptsVnd: 0, paidOrders: 0, openTables: 0 });
  const shift = (
    await owner.send(
      'POST',
      `${base}/shifts`,
      { openingCashVnd: 0 },
      { 'idempotency-key': idempotencyKey() },
    )
  ).json<ShiftView>();
  const body = { shiftId: shift.id, kind: 'in', amountVnd: 1000, reason: 'Extra cash' };
  const voucher = (
    await owner.send('POST', `${base}/cash-vouchers`, body, { 'idempotency-key': idempotencyKey() })
  ).json<CashVoucherView>();
  const path = `${base}/cash-vouchers/${voucher.id}/decision`;
  expect(
    (
      await owner.send(
        'POST',
        path,
        { status: 'approved' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await cashier.send(
        'POST',
        path,
        { status: 'approved' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(403);
  expect(
    (
      await cashier.send('POST', `${base}/cash-vouchers`, body, {
        'idempotency-key': idempotencyKey(),
      })
    ).statusCode,
  ).toBe(403);
  expect((await waiter.get(`${base}/cash-vouchers`)).statusCode).toBe(403);
  expect((await cashier.get(`/v1/branches/${shop.branchIds[1]}/cash-vouchers`)).statusCode).toBe(
    403,
  );
  expect((await stranger.get(`${base}/cash-vouchers`)).statusCode).toBe(403);
  expect(
    (
      await owner.send(
        'POST',
        `${base}/cash-vouchers`,
        { ...body, status: 'approved' },
        { 'idempotency-key': idempotencyKey() },
      )
    ).statusCode,
  ).toBe(400);
  expect(
    (await owner.send('PATCH', '/v1/settings/modules/shifts', { enabled: false })).statusCode,
  ).toBe(200);
  expect((await owner.get(`${base}/cash-vouchers`)).statusCode).toBe(403);
});
