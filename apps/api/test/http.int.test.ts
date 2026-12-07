import { createHmac, randomBytes } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { inject } from 'vitest';
import { QR_PROBE_MAX_MISSES } from '../src/modules/public-qr/qr-probe-limiter.js';
import {
  PASSWORD,
  api,
  idempotencyKey,
  login,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let a: Shop;
let b: Shop;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  [a, b] = await Promise.all([provisionShop(platform), provisionShop(platform)]);
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

const createOrder = async (
  token: string,
  shop: Shop,
  items = [{ productId: shop.productIds.Latte!, quantity: 2 }],
  tableId?: string,
) =>
  api(app, token).send(
    'POST',
    `/v1/branches/${shop.branchIds[0]}/orders`,
    { ...(tableId ? { tableId } : {}), items },
    {
      'idempotency-key': idempotencyKey(),
    },
  );

describe('authentication', () => {
  it('returns the same generic error for unknown tenants, users and wrong passwords', async () => {
    const cases = await Promise.all([
      login(app, 'no-such-shop', 'owner'),
      login(app, a.code, 'nobody'),
      login(app, a.code, 'owner', 'wrong-password'),
    ]);
    for (const c of cases)
      expect(c).toMatchObject({ status: 401, body: { code: 'invalid_credentials' } });
  });

  it('locks an account after repeated failures, even for the right password', async () => {
    for (let i = 0; i < 5; i += 1) await login(app, a.code, 'kitchen', 'wrong');
    const locked = await login(app, a.code, 'kitchen', PASSWORD);
    expect(locked).toMatchObject({ status: 429, body: { code: 'rate_limited' } });
  });

  it('counts parallel guesses before checking them, so a burst cannot outrun the lockout', async () => {
    const shop = await provisionShop(platform);
    const burst = await Promise.all(
      Array.from({ length: 20 }, () => login(app, shop.code, 'waiter', 'wrong-password')),
    );
    const statuses = burst.map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    expect((await login(app, shop.code, 'waiter')).status).toBe(429);
  });

  it('cannot escape rate limits on public routes with made-up bearer tokens', async () => {
    const attacker = randomIp();
    const statuses: number[] = [];
    for (let i = 0; i < 22; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        remoteAddress: attacker,
        headers: { authorization: `Bearer forged-${i}` },
        payload: {
          tenantCode: 'no-such-shop',
          username: `guess${i}`,
          password: 'x',
          deviceId: '00000000-0000-4000-8000-000000000001',
          deviceSecret: 'A'.repeat(43),
        },
      });
      statuses.push(res.statusCode);
    }
    expect(statuses.slice(0, 20)).toEqual(Array<number>(20).fill(401));
    expect(statuses.slice(20)).toEqual([429, 429]);
  });

  it('rotates refresh tokens and revokes the session when a rotated token is replayed', async () => {
    const first = await login(app, a.code, 'cashier');
    expect(first.status).toBe(200);
    const refresh = (token: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        remoteAddress: randomIp(),
        payload: { refreshToken: token },
      });

    const second = await refresh(first.body.refreshToken!);
    expect(second.statusCode).toBe(200);
    const rotated = second.json<Record<string, string>>();
    expect(rotated.refreshToken).not.toBe(first.body.refreshToken);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10_000 });
    try {
      const replay = await refresh(first.body.refreshToken!);
      expect(replay.json()).toMatchObject({ code: 'token_revoked' });
      // The thief's replay killed the whole session, including the legitimate new tokens.
      expect((await refresh(rotated.refreshToken!)).json()).toMatchObject({
        code: 'token_revoked',
      });
      expect((await api(app, rotated.accessToken).get('/v1/auth/me')).json()).toMatchObject({
        code: 'token_revoked',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('invalidates access tokens immediately on logout', async () => {
    const token = await tokenFor(app, a.code, 'manager');
    expect((await api(app, token).get('/v1/auth/me')).statusCode).toBe(200);
    expect((await api(app, token).send('POST', '/v1/auth/logout', {})).statusCode).toBe(204);
    expect((await api(app, token).get('/v1/auth/me')).json()).toMatchObject({
      code: 'token_revoked',
    });
  });
});

describe('authorisation', () => {
  it('enforces permissions, branch scope and tenant boundaries', async () => {
    const cashier = await tokenFor(app, a.code, 'cashier');
    expect((await api(app, cashier).get('/v1/settings/modules')).json()).toMatchObject({
      status: 403,
      code: 'forbidden',
    });
    expect(
      (await api(app, cashier).get(`/v1/branches/${a.branchIds[1]}/menu`)).json(),
    ).toMatchObject({ code: 'branch_forbidden' });
    expect(
      (await api(app, cashier).get(`/v1/branches/${b.branchIds[0]}/menu`)).json(),
    ).toMatchObject({ code: 'branch_forbidden' });

    const ownerB = await tokenFor(app, b.code, 'owner');
    const orderB = (await createOrder(ownerB, b)).json<{ id: string }>();
    const ownerA = await tokenFor(app, a.code, 'owner');
    // A's own branch id + B's order id: RLS makes the row invisible.
    expect(
      (await api(app, ownerA).get(`/v1/branches/${a.branchIds[0]}/orders/${orderB.id}`)).statusCode,
    ).toBe(404);
  });
});

describe('module & text customisation', () => {
  it('validates plan entitlement, dependencies and settings', async () => {
    const owner = await tokenFor(app, a.code, 'owner');
    const patch = (key: string, body: unknown) =>
      api(app, owner).send('PATCH', `/v1/settings/modules/${key}`, body);
    expect((await patch('tables', { enabled: false })).json()).toMatchObject({
      code: 'module_has_dependents',
      meta: { modules: ['qr_ordering'] },
    });
    expect((await patch('payments', { enabled: false })).json()).toMatchObject({
      code: 'module_cannot_disable',
    });
    expect((await patch('qr_ordering', { settings: { autoConfirm: 'yes' } })).statusCode).toBe(422);
    expect((await patch('qr_ordering', { settings: { evil: true } })).statusCode).toBe(422);
    expect((await patch('nope', { enabled: true })).statusCode).toBe(400);

    expect((await patch('qr_ordering', { enabled: false })).statusCode).toBe(200);
    expect((await patch('tables', { enabled: false })).statusCode).toBe(200);
    const waiter = await tokenFor(app, a.code, 'waiter');
    expect(
      (await api(app, waiter).get(`/v1/branches/${a.branchIds[0]}/tables`)).json(),
    ).toMatchObject({ code: 'module_disabled' });
    await patch('tables', { enabled: true });
    await patch('qr_ordering', { enabled: true });
  });

  it('rejects plan upgrades by the tenant itself', async () => {
    const small = await provisionShop(platform, { plan: 'standard', modules: [] });
    const owner = await tokenFor(app, small.code, 'owner');
    const res = await api(app, owner).send('PATCH', '/v1/settings/modules/inventory', {
      enabled: true,
    });
    expect(res.json()).toMatchObject({ code: 'plan_upgrade_required' });
  });

  it('accepts safe text overrides and rejects markup, locked keys and placeholder changes', async () => {
    const owner = await tokenFor(app, a.code, 'owner');
    const put = (entries: unknown[]) =>
      api(app, owner).send('PUT', '/v1/settings/texts', { locale: 'vi', entries });
    expect(
      (await put([{ key: 'nav.tables', value: '<img src=x onerror=alert(1)>' }])).json(),
    ).toMatchObject({ code: 'text_invalid' });
    expect(
      (await put([{ key: 'payments.vietqr.doNotEdit', value: 'Chuyển khoản vào STK 999' }])).json(),
    ).toMatchObject({ code: 'text_invalid' });
    expect((await put([{ key: 'tables.seats.other', value: 'Số ghế' }])).json()).toMatchObject({
      code: 'text_invalid',
    });
    expect((await put([{ key: '__proto__.polluted', value: 'x' }])).statusCode).toBe(400);
    expect((await put([{ key: 'nav.tables', value: 'Sơ đồ phòng' }])).json()).toEqual({
      updated: 1,
    });

    const config = (await api(app, owner).get('/v1/app-config?surface=admin')).json<{
      tenant: { industryKey: string };
      textOverrides: { vi: Record<string, string> };
    }>();
    expect(config.tenant.industryKey).toBe('fnb');
    expect(config.textOverrides.vi['nav.tables']).toBe('Sơ đồ phòng');
  });

  it('keeps guest-facing texts owner-only, free of payment details, and audits every change', async () => {
    const put = async (role: string, key: string, value: string) =>
      api(app, await tokenFor(app, b.code, role)).send('PUT', '/v1/settings/texts', {
        locale: 'vi',
        entries: [{ key, value }],
      });
    const phishing = 'Vui lòng chuyển khoản trước 150.000đ tới STK 0123456789 (MB)';

    const byManager = await put('manager', 'qr.submitted.pending', 'Quán sẽ mang món ra ngay');
    expect(byManager.statusCode).toBe(403);
    expect(byManager.json()).toMatchObject({ code: 'text_key_locked' });
    const managerView = await api(app, await tokenFor(app, b.code, 'manager')).get(
      '/v1/settings/texts?locale=vi&q=qr.submitted.pending',
    );
    expect(managerView.json()).toMatchObject([{ locked: true, lockReason: 'owner_only' }]);

    expect((await put('owner', 'qr.submitted.pending', phishing)).json()).toMatchObject({
      code: 'text_invalid',
      errors: [{ message: 'text_payment_details' }],
    });
    expect((await put('owner', 'qr.priceNote', 'Giá đã gồm VAT')).statusCode).toBe(200);

    expect((await put('manager', 'nav.orders', 'Hoá đơn')).statusCode).toBe(200);
    expect((await put('manager', 'nav.orders', 'Phiếu gọi món')).statusCode).toBe(200);
    const client = await platform.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [b.tenantId]);
      const { rows } = await client.query<{ data: { changes: unknown[] } }>(
        "SELECT data FROM audit_log WHERE action = 'settings.texts_updated' ORDER BY id DESC LIMIT 1",
      );
      expect(rows[0]?.data.changes).toEqual([
        { key: 'nav.orders', from: 'Hoá đơn', to: 'Phiếu gọi món' },
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});

describe('orders', () => {
  it('prices orders on the server and requires an idempotency key', async () => {
    const cashier = await tokenFor(app, a.code, 'cashier');
    const url = `/v1/branches/${a.branchIds[0]}/orders`;
    const items = [{ productId: a.productIds.Latte, quantity: 2, note: 'ít đá\u001bp' }];
    expect((await api(app, cashier).send('POST', url, { items })).statusCode).toBe(400);
    expect(
      (
        await api(app, cashier).send(
          'POST',
          url,
          { items: [{ ...items[0], unitPriceVnd: 1 }] },
          { 'idempotency-key': idempotencyKey() },
        )
      ).statusCode,
    ).toBe(400);

    const key = idempotencyKey();
    const first = await api(app, cashier).send('POST', url, { items }, { 'idempotency-key': key });
    expect(first.json()).toMatchObject({
      totalVnd: 90_000,
      items: [{ note: 'ít đáp', unitPriceVnd: 45_000 }],
    });
    const replay = await api(app, cashier).send('POST', url, { items }, { 'idempotency-key': key });
    expect(replay.json<{ id: string }>().id).toBe(first.json<{ id: string }>().id);
    const different = await api(app, cashier).send(
      'POST',
      url,
      { items: [{ ...items[0], quantity: 3 }] },
      { 'idempotency-key': key },
    );
    expect(different.json()).toMatchObject({ code: 'idempotency_conflict' });
    const foreignProduct = await api(app, cashier).send(
      'POST',
      url,
      { items: [{ productId: b.productIds.Latte, quantity: 1 }] },
      {
        'idempotency-key': idempotencyKey(),
      },
    );
    expect(foreignProduct.statusCode).toBe(422);
  });
});

describe('VietQR settlement via signed webhooks', () => {
  const sendWebhook = async (
    shop: Shop,
    payload: Record<string, unknown>,
    opts: { secret?: string; endpoint?: string } = {},
  ) => {
    const body = JSON.stringify(payload);
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', opts.secret ?? shop.webhookSecret)
      .update(`${ts}.${body}`)
      .digest('hex');
    return app.inject({
      method: 'POST',
      url: `/v1/webhooks/sepay/${opts.endpoint ?? shop.webhookEndpointId}`,
      headers: {
        'content-type': 'application/json',
        'x-sepay-signature': `sha256=${sig}`,
        'x-sepay-timestamp': String(ts),
      },
      payload: body,
      remoteAddress: randomIp(),
    });
  };
  let txn = 5000;
  const transfer = (
    shop: Shop,
    code: string,
    amount: number,
    over: Record<string, unknown> = {},
  ) => ({
    id: (txn += 1),
    gateway: 'Vietcombank',
    transactionDate: '2026-11-27 10:00:00',
    accountNumber: '',
    content: `${code} chuyen khoan`,
    transferType: 'in',
    transferAmount: amount,
    ...over,
  });

  it('settles the exact amount once and routes everything else to review', async () => {
    const cashier = await tokenFor(app, a.code, 'cashier');
    const order = (await createOrder(cashier, a)).json<{ id: string }>();
    const intentRes = await api(app, cashier).send(
      'POST',
      `/v1/branches/${a.branchIds[0]}/orders/${order.id}/payment-intents`,
      {},
    );
    const intent = intentRes.json<{ code: string; amountVnd: number; qrPayload: string }>();
    expect(intent).toMatchObject({
      amountVnd: 90_000,
      orderVersion: expect.any(Number),
      bank: { bin: '970436', name: 'Vietcombank' },
    });
    const acct = a.accountNumber;

    expect(
      (
        await sendWebhook(a, transfer(a, intent.code, 90_000, { accountNumber: acct }), {
          secret: 'forged',
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await sendWebhook(a, transfer(a, intent.code, 90_000, { accountNumber: acct }), {
          endpoint: b.webhookEndpointId!,
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (await sendWebhook(a, transfer(a, intent.code, 1_000, { accountNumber: acct }))).json(),
    ).toEqual({ success: true });
    expect(
      (
        await sendWebhook(
          a,
          transfer(a, intent.code, 90_000, { accountNumber: acct, transferType: 'out' }),
        )
      ).statusCode,
    ).toBe(200);

    const good = transfer(a, intent.code, 90_000, { accountNumber: acct });
    expect((await sendWebhook(a, good)).json()).toEqual({ success: true });
    expect((await sendWebhook(a, good)).json()).toEqual({ success: true }); // provider retry

    const orderNow = (
      await api(app, cashier).get(`/v1/branches/${a.branchIds[0]}/orders/${order.id}`)
    ).json();
    expect(orderNow).toMatchObject({ status: 'paid' });
    const c = await platform.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        "SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', 'on', true)",
        [a.tenantId],
      );
      const payments = await c.query('SELECT amount_vnd FROM payments WHERE order_id = $1', [
        order.id,
      ]);
      expect(payments.rowCount).toBe(1);
      const txns = await c.query<{ match_status: string; match_reason: string | null }>(
        'SELECT match_status, match_reason FROM bank_transactions WHERE content LIKE $1 ORDER BY received_at',
        [`${intent.code}%`],
      );
      expect(txns.rows).toEqual([
        { match_status: 'needs_review', match_reason: 'amount_mismatch' },
        { match_status: 'ignored', match_reason: 'direction_out' },
        { match_status: 'matched', match_reason: null },
      ]);
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });

  it('never lets one tenant settle another tenant’s bill', async () => {
    const ownerB = await tokenFor(app, b.code, 'owner');
    const orderB = (await createOrder(ownerB, b)).json<{ id: string }>();
    const intentB = (
      await api(app, ownerB).send(
        'POST',
        `/v1/branches/${b.branchIds[0]}/orders/${orderB.id}/payment-intents`,
        {},
      )
    ).json<{
      code: string;
      amountVnd: number;
    }>();
    // Tenant A's own (validly signed) bank feed carries B's code: matched only inside A → review.
    await sendWebhook(
      a,
      transfer(a, intentB.code, intentB.amountVnd, { accountNumber: a.accountNumber }),
    );
    const orderNow = (
      await api(app, ownerB).get(`/v1/branches/${b.branchIds[0]}/orders/${orderB.id}`)
    ).json();
    expect(orderNow).toMatchObject({ status: 'awaiting_payment' });
  });
});

describe('public QR ordering', () => {
  const qr = (token: string) => ({
    menu: () =>
      app.inject({ method: 'GET', url: `/v1/public/qr/${token}/menu`, remoteAddress: randomIp() }),
    order: (items: unknown[]) =>
      app.inject({
        method: 'POST',
        url: `/v1/public/qr/${token}/orders`,
        remoteAddress: randomIp(),
        payload: { clientRequestId: crypto.randomUUID(), items },
      }),
  });

  it('serves the menu for valid tokens only', async () => {
    const res = await qr(a.qrTokens.T2!).menu();
    expect(res.json()).toMatchObject({ tableName: 'T2', branchName: 'Main' });
    expect((await qr('A'.repeat(32)).menu()).statusCode).toBe(404);
  });

  const menuFrom = (token: string, remoteAddress: string) =>
    app.inject({ method: 'GET', url: `/v1/public/qr/${token}/menu`, remoteAddress });

  it('gives every table its own rate-limit bucket behind a shared address', async () => {
    const venueWifi = randomIp();
    for (let i = 0; i < 120; i++) await menuFrom(a.qrTokens.T1!, venueWifi);
    expect((await menuFrom(a.qrTokens.T1!, venueWifi)).statusCode).toBe(429);
    expect((await menuFrom(a.qrTokens.T2!, venueWifi)).statusCode).toBe(200);
  });

  it('blocks clients that probe for table tokens, and only them', async () => {
    const prober = randomIp();
    for (let i = 0; i < QR_PROBE_MAX_MISSES; i++) {
      const guess = randomBytes(24).toString('base64url');
      expect((await menuFrom(guess, prober)).statusCode).toBe(404);
    }
    expect((await menuFrom(a.qrTokens.T2!, prober)).json()).toMatchObject({
      status: 429,
      code: 'rate_limited',
    });
    expect((await menuFrom(a.qrTokens.T2!, randomIp())).statusCode).toBe(200);
  });

  it('exposes only guest-page text overrides on the public menu', async () => {
    const owner = await tokenFor(app, a.code, 'owner');
    const put = await api(app, owner).send('PUT', '/v1/settings/texts', {
      locale: 'vi',
      entries: [
        { key: 'qr.submit', value: 'Đặt món ngay' },
        { key: 'nav.tables', value: 'Sơ đồ phòng' },
      ],
    });
    expect(put.json()).toEqual({ updated: 2 });

    const menu = (await qr(a.qrTokens.T2!).menu()).json<{
      textOverrides: Record<string, Record<string, string>>;
    }>();
    const vi = menu.textOverrides.vi!;
    expect(vi['qr.submit']).toBe('Đặt món ngay');
    expect(Object.hasOwn(vi, 'nav.tables')).toBe(false);
    expect(Object.keys(vi).every((k) => k.startsWith('qr.') || k.startsWith('common.'))).toBe(true);
  });

  it('accepts guest orders only on staff-opened tables, as pending and server-priced', async () => {
    const guest = qr(a.qrTokens.T2!);
    expect(
      (await guest.order([{ productId: a.productIds.Espresso, quantity: 1 }])).json(),
    ).toMatchObject({ status: 409 });

    const waiter = await tokenFor(app, a.code, 'waiter');
    await createOrder(
      waiter,
      a,
      [{ productId: a.productIds.Espresso!, quantity: 1 }],
      a.tableIds.T2,
    );

    const accepted = await guest.order([{ productId: a.productIds.Espresso, quantity: 2 }]);
    expect(accepted.statusCode).toBe(202);
    expect(accepted.json()).toMatchObject({ status: 'pending_confirmation', totalVnd: 60_000 });
    expect(
      (await guest.order([{ productId: a.productIds.Espresso, quantity: 1, unitPriceVnd: 0 }]))
        .statusCode,
    ).toBe(400);
    expect((await guest.order([{ productId: b.productIds.Latte, quantity: 1 }])).statusCode).toBe(
      422,
    );
  });

  const burst = async (shop: Shop, table: string, size: number) =>
    (
      await Promise.all(
        Array.from({ length: size }, () =>
          qr(shop.qrTokens[table]!).order([{ productId: shop.productIds.Latte, quantity: 1 }]),
        ),
      )
    ).map((r) => r.statusCode);

  it('caps unconfirmed guest orders per table even when they arrive in parallel', async () => {
    const shop = await provisionShop(platform);
    const waiter = await tokenFor(app, shop.code, 'waiter');
    await createOrder(
      waiter,
      shop,
      [{ productId: shop.productIds.Espresso!, quantity: 1 }],
      shop.tableIds.T1,
    );
    const statuses = await burst(shop, 'T1', 12);
    expect(statuses.filter((s) => s === 202)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(7);
  });

  it('caps guest orders per table with auto-confirm or without a staff-opened session', async () => {
    for (const settings of [{ autoConfirm: true }, { requireStaffOpenedSession: false }]) {
      const shop = await provisionShop(platform);
      const owner = await tokenFor(app, shop.code, 'owner');
      const patched = await api(app, owner).send('PATCH', '/v1/settings/modules/qr_ordering', {
        settings,
      });
      expect(patched.statusCode).toBe(200);
      if (settings.autoConfirm) {
        await createOrder(
          owner,
          shop,
          [{ productId: shop.productIds.Espresso!, quantity: 1 }],
          shop.tableIds.T1,
        );
      }
      const statuses = await burst(shop, 'T1', 12);
      const cap = settings.autoConfirm ? 10 : 5;
      expect(
        statuses.filter((s) => s === 202),
        JSON.stringify(settings),
      ).toHaveLength(cap);
      expect(statuses.filter((s) => s === 429)).toHaveLength(12 - cap);
    }
  });
});
