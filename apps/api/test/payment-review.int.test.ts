import { createHmac } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  DeviceEnrollmentResult,
  OrderView,
  PaymentReviewCandidateView,
  PaymentReviewItemView,
  PaymentReviewResolvedView,
  PayoutAccountView,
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
  randomIp,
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
const post = (client: Client, url: string, body: unknown, key = idempotencyKey()) =>
  client.send('POST', url, body, { 'idempotency-key': key });
const codeOf = (res: { json: <T>() => T }) => res.json<{ code: string }>().code;

let txn = 70_000;
async function transfer(shop: Shop, content: string, amount: number) {
  const body = JSON.stringify({
    id: (txn += 1),
    gateway: 'Vietcombank',
    transactionDate: '2026-11-27 10:00:00',
    accountNumber: shop.accountNumber,
    content,
    transferType: 'in',
    transferAmount: amount,
  });
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', shop.webhookSecret).update(`${ts}.${body}`).digest('hex');
  const res = await app.inject({
    method: 'POST',
    url: `/v1/webhooks/sepay/${shop.webhookEndpointId}`,
    headers: {
      'content-type': 'application/json',
      'x-sepay-signature': `sha256=${sig}`,
      'x-sepay-timestamp': String(ts),
    },
    payload: body,
    remoteAddress: randomIp(),
  });
  expect(res.statusCode, res.body).toBe(200);
}

async function order(client: Client, shop: Shop, branch: number, table: string, lattes: number) {
  const res = await post(client, `/v1/branches/${shop.branchIds[branch]}/orders`, {
    tableId: shop.tableIds[table],
    items: [{ productId: shop.productIds.Latte, quantity: lattes }],
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

async function intentCode(client: Client, shop: Shop, branch: number, orderId: string) {
  const res = await client.send(
    'POST',
    `/v1/branches/${shop.branchIds[branch]}/orders/${orderId}/payment-intents`,
    {},
  );
  expect(res.statusCode, res.body).toBe(201);
  return res.json<{ code: string }>().code;
}

async function queue(client: Client) {
  const res = await client.get('/v1/payments/review');
  expect(res.statusCode, res.body).toBe(200);
  return res.json<PaymentReviewItemView[]>();
}

describe('payment review queue', () => {
  it('books refused transfers onto unpaid rounds once, or sets them aside', async () => {
    const shop = await provisionShop(platform);
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const round = await order(cashier, shop, 0, 'T1', 2);
    expect(round.totalVnd).toBe(90_000);
    const code = await intentCode(cashier, shop, 0, round.id);

    await transfer(shop, `${code} chuyen khoan`, 40_000);
    await transfer(shop, 'tien cafe ban T1', 60_000);
    await transfer(shop, 'chuyen tiep', 50_000);

    expect((await cashier.get('/v1/payments/review')).statusCode).toBe(403);
    const items = await queue(manager);
    expect(items.map((i) => i.amountVnd)).toEqual([40_000, 60_000, 50_000]);
    const [partial, tooMuch, rest] = items as [
      PaymentReviewItemView,
      PaymentReviewItemView,
      PaymentReviewItemView,
    ];
    expect(partial).toMatchObject({
      reason: 'amount_mismatch',
      accountTail: shop.accountNumber.slice(-4),
      suggestion: { orderId: round.id, tableName: 'T1', balanceVnd: 90_000, exact: false },
    });
    expect(tooMuch.suggestion).toBeNull();

    const base = `/v1/payments/review`;
    const match = { branchId: shop.branchIds[0], orderId: round.id };
    expect((await manager.send('POST', `${base}/${partial.id}/match`, match)).statusCode).toBe(422);
    const key = idempotencyKey();
    const first = await post(manager, `${base}/${partial.id}/match`, match, key);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json<PaymentReviewResolvedView>()).toMatchObject({
      status: 'matched',
      orderId: round.id,
    });
    expect(first.json<PaymentReviewResolvedView>().orderStatus).not.toBe('paid');
    const replay = await post(manager, `${base}/${partial.id}/match`, match, key);
    expect(replay.json()).toEqual(first.json());
    expect(codeOf(await post(manager, `${base}/${partial.id}/match`, match))).toBe(
      'review_settled',
    );

    const candidates = await manager.get(`${base}/${tooMuch.id}/candidates`);
    expect(candidates.json<PaymentReviewCandidateView[]>()).toEqual([]);
    expect(codeOf(await post(manager, `${base}/${tooMuch.id}/match`, match))).toBe(
      'amount_exceeds_due',
    );

    const exact = (await manager.get(`${base}/${rest.id}/candidates`)).json<
      PaymentReviewCandidateView[]
    >();
    expect(exact[0]).toMatchObject({ orderId: round.id, balanceVnd: 50_000, exact: true });
    const paid = await post(manager, `${base}/${rest.id}/match`, match);
    expect(paid.json<PaymentReviewResolvedView>()).toMatchObject({ orderStatus: 'paid' });

    const dismissUrl = `${base}/${tooMuch.id}/dismiss`;
    const dismissed = await post(manager, dismissUrl, { reason: 'not_a_sale', note: 'Top-up' });
    expect(dismissed.json<PaymentReviewResolvedView>()).toMatchObject({ status: 'ignored' });
    expect(codeOf(await post(manager, dismissUrl, { reason: 'other' }))).toBe('review_settled');
    expect(await queue(manager)).toEqual([]);

    const state = await inTenant(platform, shop.tenantId, async (c) => ({
      table: (
        await c.query<{ status: string }>('SELECT status FROM dining_tables WHERE id = $1', [
          shop.tableIds.T1,
        ])
      ).rows[0]!.status,
      payments: (
        await c.query<{ amount_vnd: number; approved_by: string }>(
          'SELECT amount_vnd, approved_by FROM payments WHERE order_id = $1 ORDER BY amount_vnd',
          [round.id],
        )
      ).rows,
      audit: (
        await c.query<{ action: string }>(
          "SELECT action FROM audit_log WHERE action IN ('payment.review_matched', 'payment.review_dismissed') ORDER BY created_at",
        )
      ).rows.map((r) => r.action),
    }));
    expect(state.table).toBe('available');
    expect(state.payments).toEqual([
      { amount_vnd: 40_000, approved_by: shop.userIds.manager },
      { amount_vnd: 50_000, approved_by: shop.userIds.manager },
    ]);
    expect(state.audit).toEqual([
      'payment.review_matched',
      'payment.review_matched',
      'payment.review_dismissed',
    ]);
  });

  it('hides other branches’ coded transfers from branch-limited reviewers', async () => {
    const shop = await provisionShop(platform);
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const patio = await order(owner, shop, 1, 'P1', 1);
    const code = await intentCode(owner, shop, 1, patio.id);
    await transfer(shop, `${code} ck`, 10_000);

    const [item] = await queue(owner);
    expect(item).toMatchObject({ amountVnd: 10_000, suggestion: { orderId: patio.id } });
    expect(await queue(manager)).toEqual([]);
    expect((await manager.get(`/v1/payments/review/${item!.id}/candidates`)).statusCode).toBe(404);
    const steal = await post(manager, `/v1/payments/review/${item!.id}/match`, {
      branchId: shop.branchIds[0],
      orderId: patio.id,
    });
    expect(steal.statusCode).toBe(404);
    const foreign = await post(manager, `/v1/payments/review/${item!.id}/match`, {
      branchId: shop.branchIds[1],
      orderId: patio.id,
    });
    expect(codeOf(foreign)).toBe('branch_forbidden');
  });

  it('keeps the ledger honest in the database', async () => {
    const shop = await provisionShop(platform);
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const round = await order(owner, shop, 0, 'T2', 1);
    await transfer(shop, 'khong ma', 20_000);
    const [item] = await queue(owner);

    const book = (amount: number) =>
      asTenant(
        platform,
        shop.tenantId,
        `INSERT INTO payments (tenant_id, branch_id, order_id, kind, method, amount_vnd, bank_transaction_id, approved_by)
         VALUES ($1, $2, $3, 'payment', 'bank_transfer', $4, $5, $6)`,
        [shop.tenantId, shop.branchIds[0], round.id, amount, item!.id, shop.userIds.owner],
      );
    await expect(book(15_000)).rejects.toThrow();
    const settle = (status: string) =>
      asTenant(
        platform,
        shop.tenantId,
        `UPDATE bank_transactions SET match_status = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`,
        [item!.id, status, shop.userIds.owner],
      );
    await expect(settle('matched')).rejects.toThrow();
    await settle('ignored');
    await expect(settle('needs_review')).rejects.toThrow();
  });
});

describe('payout accounts', () => {
  async function enroll(owner: Client, shop: Shop, kind: 'pos' | 'waiter' | 'owner', name: string) {
    const created = await owner.send('POST', '/v1/devices/enrollments', {
      branchId: shop.branchIds[0],
      name,
      kind,
    });
    expect(created.statusCode, created.body).toBe(201);
    const activated = await app.inject({
      method: 'POST',
      url: '/v1/devices/enroll',
      remoteAddress: randomIp(),
      payload: { tenantCode: shop.code, code: created.json<{ code: string }>().code },
    });
    expect(activated.statusCode, activated.body).toBe(200);
    const device = activated.json<DeviceEnrollmentResult>();
    return async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        remoteAddress: randomIp(),
        payload: {
          tenantCode: shop.code,
          username: 'owner',
          password: PASSWORD,
          deviceId: device.deviceId,
          deviceSecret: device.deviceSecret,
        },
      });
      expect(res.statusCode, res.body).toBe(200);
      return api(app, res.json<{ accessToken: string }>().accessToken);
    };
  }

  it('needs an owner request plus a password on an older enrolled device, then cools off', async () => {
    const shop = await provisionShop(platform);
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const counter = await enroll(owner, shop, 'pos', 'Counter');
    const handheld = await enroll(owner, shop, 'waiter', 'Handheld');

    expect((await manager.get('/v1/payout-accounts')).statusCode).toBe(403);
    const accounts = (await owner.get('/v1/payout-accounts')).json<PayoutAccountView[]>();
    expect(accounts).toMatchObject([
      { accountNumber: shop.accountNumber, state: 'live', inUse: true, bankName: 'Vietcombank' },
    ]);

    const request = {
      bankBin: '970418',
      accountNumber: '1234 5678 90',
      accountName: 'Nguyễn Văn Đức',
    };
    expect(codeOf(await owner.send('POST', '/v1/payout-accounts', request))).toBe(
      'reauth_required',
    );
    const filed = await owner.send('POST', '/v1/payout-accounts', {
      ...request,
      currentPassword: PASSWORD,
    });
    expect(filed.statusCode, filed.body).toBe(201);
    const account = filed.json<PayoutAccountView>();
    expect(account).toMatchObject({
      bankName: 'BIDV',
      accountNumber: '1234567890',
      accountName: 'NGUYEN VAN DUC',
      state: 'awaiting_device',
      inUse: false,
      createdBy: 'Owner',
    });
    expect(codeOf(await owner.send('POST', '/v1/payout-accounts', request))).toBe(
      'payout_account_exists',
    );
    const late = await enroll(owner, shop, 'owner', 'New phone');

    const verify = (client: Client, password = PASSWORD) =>
      client.send('POST', `/v1/payout-accounts/${account.id}/verify`, {
        currentPassword: password,
      });
    expect(codeOf(await verify(owner))).toBe('device_approval_required');
    expect(codeOf(await verify(await handheld()))).toBe('device_approval_required');
    expect(codeOf(await verify(await late()))).toBe('device_approval_required');
    const pos = await counter();
    expect(codeOf(await verify(pos, 'wrong-Passw0rd!'))).toBe('reauth_required');
    const approved = await verify(pos);
    expect(approved.statusCode, approved.body).toBe(200);
    const live = approved.json<PayoutAccountView>();
    expect(live).toMatchObject({
      state: 'cooling_off',
      inUse: false,
      verifiedBy: 'Owner',
      verifiedDevice: 'Counter',
    });
    const coolOff = new Date(live.activatesAt!).getTime() - Date.now();
    expect(coolOff).toBeGreaterThan(23.9 * 3_600_000);
    expect(codeOf(await verify(pos))).toBe('conflict');

    const fromCounter = await pos.send('POST', '/v1/payout-accounts', {
      bankBin: '970415',
      accountNumber: '99887766',
      accountName: 'SHOP',
      currentPassword: PASSWORD,
    });
    expect(fromCounter.statusCode, fromCounter.body).toBe(201);
    const sameDevice = await pos.send(
      'POST',
      `/v1/payout-accounts/${fromCounter.json<PayoutAccountView>().id}/verify`,
      { currentPassword: PASSWORD },
    );
    expect(codeOf(sameDevice)).toBe('device_approval_required');

    const disabled = await owner.send('POST', `/v1/payout-accounts/${live.id}/disable`, {});
    expect(disabled.json<PayoutAccountView>()).toMatchObject({
      state: 'disabled',
      disabledBy: 'Owner',
    });
    const actions = await asTenant<{ action: string }>(
      platform,
      shop.tenantId,
      "SELECT action FROM audit_log WHERE action LIKE 'payout_account.%' ORDER BY created_at",
    );
    expect(actions.rows.map((r) => r.action)).toEqual([
      'payout_account.requested',
      'payout_account.verified',
      'payout_account.requested',
      'payout_account.disabled',
    ]);
  });

  it('expires unapproved requests and refuses shortcuts in the database', async () => {
    const shop = await provisionShop(platform);
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const counter = await enroll(owner, shop, 'pos', 'Counter');
    const request = {
      bankBin: '970436',
      accountNumber: '55554444',
      accountName: 'SHOP',
      currentPassword: PASSWORD,
    };
    const first = (
      await owner.send('POST', '/v1/payout-accounts', request)
    ).json<PayoutAccountView>();

    const activate = () =>
      asTenant(
        platform,
        shop.tenantId,
        "UPDATE bank_accounts SET status = 'active', verified_by = $2, verified_at = now(), activates_at = now() WHERE id = $1",
        [first.id, shop.userIds.owner],
      );
    await expect(activate()).rejects.toThrow();

    await asTenant(
      platform,
      shop.tenantId,
      "UPDATE bank_accounts SET created_at = now() - interval '25 hours' WHERE id = $1",
      [first.id],
    );
    const list = (await owner.get('/v1/payout-accounts')).json<PayoutAccountView[]>();
    expect(list.find((a) => a.id === first.id)?.state).toBe('expired');
    const pos = await counter();
    const expired = await pos.send('POST', `/v1/payout-accounts/${first.id}/verify`, {
      currentPassword: PASSWORD,
    });
    expect(codeOf(expired)).toBe('payout_request_expired');

    const again = await owner.send('POST', '/v1/payout-accounts', request);
    expect(again.statusCode, again.body).toBe(201);
    const after = (await owner.get('/v1/payout-accounts')).json<PayoutAccountView[]>();
    expect(after.find((a) => a.id === first.id)?.state).toBe('disabled');
  });
});
