import { createHmac } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { MomoPaymentView, MomoSettingsView, OrderView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { MOMO_GATEWAY, type MomoGateway } from '../src/modules/payments/momo-gateway.js';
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
let gateway: MomoGateway;
beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  gateway = app.get(MOMO_GATEWAY);
});
afterAll(async () => {
  await app.close();
  await platform.end();
});
afterEach(() => vi.restoreAllMocks());

type Client = ReturnType<typeof api>;
const codeOf = (res: { json: <T>() => T }) => res.json<{ code: string }>().code;
const creds = {
  partnerCode: 'MOMOTEST01',
  accessKey: 'F8BBA842ECF85',
  secretKey: 'K951B6PE1waDMi640xX08PD3vg6EkVlz',
};

let trans = 4_000_000_000;
/** Stubs MoMo's create API: echoes the order back with a QR payload. */
function stubCreate() {
  return vi.spyOn(gateway, 'create').mockImplementation((c, p) =>
    Promise.resolve({
      partnerCode: c.partnerCode,
      orderId: p.orderId,
      amount: p.amountVnd,
      resultCode: 0,
      payUrl: `https://test-payment.momo.vn/pay/${p.orderId}`,
      deeplink: `momo://app?orderId=${p.orderId}`,
      qrCodeUrl: `momo-qr:${p.orderId}`,
    }),
  );
}

async function setup(): Promise<{
  shop: Shop;
  cashier: Client;
  owner: Client;
  merchantId: string;
}> {
  const shop = await provisionShop(platform, {
    modules: [
      { key: 'qr_ordering', enabled: true },
      { key: 'momo', enabled: true },
    ],
  });
  const owner = api(app, await tokenFor(app, shop.code, 'owner'));
  const saved = await owner.send('POST', '/v1/payments/momo', {
    environment: 'sandbox',
    ...creds,
    currentPassword: PASSWORD,
  });
  expect(saved.statusCode, saved.body).toBe(201);
  expect(saved.body).not.toContain(creds.secretKey);
  await new Promise((r) => setTimeout(r, 1_100));
  const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  return { shop, cashier, owner, merchantId: saved.json<{ id: string }>().id };
}

async function order(client: Client, shop: Shop, lattes: number) {
  const res = await client.send(
    'POST',
    `/v1/branches/${shop.branchIds[0]}/orders`,
    { tableId: shop.tableIds.T1, items: [{ productId: shop.productIds.Latte, quantity: lattes }] },
    { 'idempotency-key': idempotencyKey() },
  );
  expect(res.statusCode, res.body).toBe(201);
  return res.json<OrderView>();
}

async function startMomo(client: Client, shop: Shop, orderId: string) {
  const res = await client.send(
    'POST',
    `/v1/branches/${shop.branchIds[0]}/orders/${orderId}/momo-payments`,
    {},
  );
  expect(res.statusCode, res.body).toBe(201);
  return res.json<MomoPaymentView>();
}

async function momoOrderId(shop: Shop, paymentId: string): Promise<string> {
  const rows = (
    await asTenant<{ momo_order_id: string }>(
      platform,
      shop.tenantId,
      'SELECT momo_order_id FROM momo_payments WHERE id = $1',
      [paymentId],
    )
  ).rows;
  return rows[0]!.momo_order_id;
}

function ipnBody(orderId: string, amount: number, over: Record<string, unknown> = {}) {
  const ipn = {
    partnerCode: creds.partnerCode,
    orderId,
    requestId: `req-${orderId}`,
    amount,
    orderInfo: 'FnB',
    orderType: 'momo_wallet',
    transId: (trans += 1),
    resultCode: 0,
    message: 'Successful.',
    payType: 'qr',
    responseTime: Date.now(),
    extraData: '',
    ...over,
  };
  const raw =
    `accessKey=${creds.accessKey}&amount=${ipn.amount}&extraData=${ipn.extraData}` +
    `&message=${ipn.message}&orderId=${ipn.orderId}&orderInfo=${ipn.orderInfo}` +
    `&orderType=${ipn.orderType}&partnerCode=${ipn.partnerCode}&payType=${ipn.payType}` +
    `&requestId=${ipn.requestId}&responseTime=${ipn.responseTime}&resultCode=${ipn.resultCode}` +
    `&transId=${ipn.transId}`;
  return { ...ipn, signature: createHmac('sha256', creds.secretKey).update(raw).digest('hex') };
}

const sendIpn = (merchantId: string, body: unknown) =>
  app.inject({
    method: 'POST',
    url: `/v1/webhooks/momo/${merchantId}`,
    headers: { 'content-type': 'application/json' },
    payload: JSON.stringify(body),
    remoteAddress: randomIp(),
  });

async function orderStatus(shop: Shop, orderId: string) {
  const rows = (
    await asTenant<{ status: string; paid_vnd: number }>(
      platform,
      shop.tenantId,
      'SELECT status, paid_vnd FROM orders WHERE id = $1',
      [orderId],
    )
  ).rows;
  return rows[0]!;
}

describe('MoMo payments', () => {
  it('pays a round from a signed IPN exactly once', async () => {
    const { shop, cashier, merchantId } = await setup();
    const create = stubCreate();
    const round = await order(cashier, shop, 2);
    const payment = await startMomo(cashier, shop, round.id);
    expect(payment).toMatchObject({ status: 'pending', amountVnd: 90_000, sandbox: true });
    expect(payment.qrCode).toMatch(/^momo-qr:FNBM/);
    expect(create.mock.calls[0]![1].ipnUrl).toBe(
      `https://api.fnb.test/v1/webhooks/momo/${merchantId}`,
    );

    // Asking again reuses the same MoMo order instead of creating another one.
    expect((await startMomo(cashier, shop, round.id)).id).toBe(payment.id);
    expect(create).toHaveBeenCalledTimes(1);

    const ref = await momoOrderId(shop, payment.id);
    const forged = { ...ipnBody(ref, 90_000), amount: 1_000 };
    expect((await sendIpn(merchantId, forged)).statusCode).toBe(401);
    expect((await orderStatus(shop, round.id)).status).toBe('awaiting_payment');

    const ipn = ipnBody(ref, 90_000);
    expect((await sendIpn(merchantId, ipn)).statusCode).toBe(204);
    expect((await sendIpn(merchantId, ipn)).statusCode).toBe(204);
    expect(await orderStatus(shop, round.id)).toEqual({ status: 'paid', paid_vnd: 90_000 });
    const payments = (
      await asTenant<{ method: string }>(
        platform,
        shop.tenantId,
        'SELECT method FROM payments WHERE order_id = $1',
        [round.id],
      )
    ).rows;
    expect(payments).toEqual([{ method: 'momo' }]);
  });

  it('parks money that no longer fits the round for review', async () => {
    const { shop, cashier, merchantId } = await setup();
    stubCreate();
    const round = await order(cashier, shop, 1);
    const payment = await startMomo(cashier, shop, round.id);
    const ref = await momoOrderId(shop, payment.id);
    // Signed by MoMo, but for a different amount than we asked for.
    expect((await sendIpn(merchantId, ipnBody(ref, 10_000))).statusCode).toBe(204);
    const rows = (
      await asTenant<{ status: string }>(
        platform,
        shop.tenantId,
        'SELECT status FROM momo_payments WHERE id = $1',
        [payment.id],
      )
    ).rows;
    expect(rows[0]!.status).toBe('needs_review');
    expect((await orderStatus(shop, round.id)).paid_vnd).toBe(0);
  });

  it('settles from a status query when the IPN never arrives', async () => {
    const { shop, cashier } = await setup();
    stubCreate();
    const round = await order(cashier, shop, 1);
    const payment = await startMomo(cashier, shop, round.id);
    const ref = await momoOrderId(shop, payment.id);
    vi.spyOn(gateway, 'query').mockResolvedValue({
      partnerCode: creds.partnerCode,
      orderId: ref,
      amount: 45_000,
      resultCode: 0,
      transId: (trans += 1),
    });
    const res = await cashier.send(
      'POST',
      `/v1/branches/${shop.branchIds[0]}/orders/${round.id}/momo-payments/${payment.id}/check`,
      {},
    );
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<MomoPaymentView>().status).toBe('succeeded');
    expect((await orderStatus(shop, round.id)).status).toBe('paid');
  });

  it('cancels the attempt when MoMo is unreachable', async () => {
    const { shop, cashier } = await setup();
    const { MomoUnavailableError } = await import('../src/modules/payments/momo-gateway.js');
    vi.spyOn(gateway, 'create').mockRejectedValue(new MomoUnavailableError('network'));
    const round = await order(cashier, shop, 1);
    const res = await cashier.send(
      'POST',
      `/v1/branches/${shop.branchIds[0]}/orders/${round.id}/momo-payments`,
      {},
    );
    expect(res.statusCode).toBe(503);
    expect(codeOf(res)).toBe('payment_provider_unavailable');
    const rows = (
      await asTenant<{ status: string }>(
        platform,
        shop.tenantId,
        'SELECT status FROM momo_payments WHERE order_id = $1',
        [round.id],
      )
    ).rows;
    expect(rows).toEqual([{ status: 'cancelled' }]);
  });

  it('keeps credentials owner-only, sealed, and production changes cooling off', async () => {
    const { shop, owner } = await setup();
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    expect((await manager.get('/v1/payments/momo')).statusCode).toBe(403);

    const freshOwner = api(app, await tokenFor(app, shop.code, 'owner'));
    const noPassword = await freshOwner.send('POST', '/v1/payments/momo', {
      environment: 'production',
      ...creds,
    });
    expect(noPassword.statusCode).toBe(403);
    expect(codeOf(noPassword)).toBe('reauth_required');

    const prod = await owner.send('POST', '/v1/payments/momo', {
      environment: 'production',
      ...creds,
      partnerCode: 'MOMOPROD01',
      currentPassword: PASSWORD,
    });
    expect(prod.statusCode, prod.body).toBe(201);
    expect(prod.json<{ state: string }>().state).toBe('cooling_off');
    const again = await owner.send('POST', '/v1/payments/momo', {
      environment: 'sandbox',
      ...creds,
      currentPassword: PASSWORD,
    });
    expect(again.statusCode).toBe(409);
    expect(codeOf(again)).toBe('momo_change_pending');

    const settings = (await owner.get('/v1/payments/momo')).json<MomoSettingsView>();
    expect(settings.serverReady).toBe(true);
    expect(JSON.stringify(settings)).not.toContain(creds.secretKey);
    expect(settings.merchants.map((m) => m.state).sort()).toEqual(['cooling_off', 'live']);

    // The app role cannot read sealed secrets at all.
    const appPool = pool(inject('appUrl'));
    try {
      await expect(
        inTenant(appPool, shop.tenantId, (c) =>
          c.query('SELECT secret_ciphertext FROM momo_merchants'),
        ),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await appPool.end();
    }
  });
});
