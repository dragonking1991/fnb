import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { PublicMenuView, VoiceDraftView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  api,
  asTenant,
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

const MENU = [
  {
    category: 'Bếp',
    products: [
      { name: 'Phở bò', priceVnd: 60_000 },
      { name: 'Phở bò tái', priceVnd: 65_000 },
    ],
  },
  {
    category: 'Nước',
    products: [
      { name: 'Trà đá', priceVnd: 5_000 },
      { name: 'Cà phê sữa đá', priceVnd: 29_000 },
    ],
  },
];

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform, { menu: MENU });
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

const staffDraft = (token: string, branchId: string, payload: unknown) =>
  api(app, token).send('POST', `/v1/branches/${branchId}/voice-drafts`, payload);

const guestDraft = (qrToken: string, payload: unknown, remoteAddress = randomIp()) =>
  app.inject({
    method: 'POST',
    url: `/v1/public/qr/${qrToken}/voice-drafts`,
    payload: payload as object,
    remoteAddress,
  });

const guestMenu = (qrToken: string) =>
  app.inject({ method: 'GET', url: `/v1/public/qr/${qrToken}/menu`, remoteAddress: randomIp() });

async function patchModule(s: Shop, key: string, body: object): Promise<void> {
  const token = await tokenFor(app, s.code, 'owner');
  const res = await api(app, token).send('PATCH', `/v1/settings/modules/${key}`, body);
  expect(res.statusCode, res.body).toBe(200);
}

async function orderCount(s: Shop): Promise<number> {
  const { rows } = await asTenant<{ n: number }>(
    platform,
    s.tenantId,
    'SELECT count(*)::int AS n FROM orders',
  );
  return rows[0]!.n;
}

describe('staff voice drafts', () => {
  it('builds a draft from the real menu and changes nothing', async () => {
    const waiter = await tokenFor(app, shop.code, 'waiter');
    const res = await staffDraft(waiter, shop.branchIds[0]!, {
      transcript: 'hai phở bò tái không hành, một trà đá',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<VoiceDraftView>()).toMatchObject({
      lines: [
        {
          productId: shop.productIds['Phở bò tái'],
          name: 'Phở bò tái',
          quantity: 2,
          note: 'không hành',
          confidence: 'high',
        },
        { productId: shop.productIds['Trà đá'], quantity: 1, note: null },
      ],
      unmatched: [],
      unavailable: [],
      truncated: false,
    });
    expect(await orderCount(shop)).toBe(0);
  });

  it('lists sold-out items apart from the lines', async () => {
    const s = await provisionShop(platform, { menu: MENU });
    const soldOut = await asTenant(
      platform,
      s.tenantId,
      'INSERT INTO branch_products (tenant_id, branch_id, product_id, is_available) VALUES ($1, $2, $3, false)',
      [s.tenantId, s.branchIds[0], s.productIds['Trà đá']],
    );
    expect(soldOut.rowCount).toBe(1);
    const cashier = await tokenFor(app, s.code, 'cashier');
    const res = await staffDraft(cashier, s.branchIds[0]!, { transcript: '1 trà đá, 2 phở bò' });
    expect(res.json<VoiceDraftView>()).toMatchObject({
      lines: [{ productId: s.productIds['Phở bò'], quantity: 2 }],
      unavailable: [{ productId: s.productIds['Trà đá'], name: 'Trà đá' }],
    });
  });

  it('needs order.create, access to the branch and the module', async () => {
    const body = { transcript: 'một trà đá' };
    const kitchen = await tokenFor(app, shop.code, 'kitchen');
    expect((await staffDraft(kitchen, shop.branchIds[0]!, body)).statusCode).toBe(403);

    const waiter = await tokenFor(app, shop.code, 'waiter');
    expect((await staffDraft(waiter, shop.branchIds[1]!, body)).json()).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });
    const other = await provisionShop(platform);
    expect((await staffDraft(waiter, other.branchIds[0]!, body)).statusCode).toBe(403);
    expect(
      (await api(app).send('POST', `/v1/branches/${shop.branchIds[0]}/voice-drafts`, body))
        .statusCode,
    ).toBe(401);

    const s = await provisionShop(platform, { menu: MENU });
    await patchModule(s, 'voice_ordering', { enabled: false });
    const cashier = await tokenFor(app, s.code, 'cashier');
    expect((await staffDraft(cashier, s.branchIds[0]!, body)).json()).toMatchObject({
      status: 403,
      code: 'module_disabled',
      meta: { module: 'voice_ordering' },
    });
  });

  it.each([
    ['empty', { transcript: '' }],
    ['blank after cleaning', { transcript: ' \u0000\u200B\t ' }],
    ['too long', { transcript: 'trà đá '.repeat(80) }],
    ['not text', { transcript: 42 }],
    ['extra fields', { transcript: 'trà đá', branchId: 'x' }],
    ['missing', {}],
  ])('rejects a transcript that is %s', async (_, body) => {
    const waiter = await tokenFor(app, shop.code, 'waiter');
    expect((await staffDraft(waiter, shop.branchIds[0]!, body)).json()).toMatchObject({
      status: 400,
      code: 'validation_failed',
    });
  });

  it('is rate limited per session', async () => {
    const waiter = await tokenFor(app, shop.code, 'waiter');
    const body = { transcript: 'một trà đá' };
    for (let i = 0; i < 30; i++) {
      expect((await staffDraft(waiter, shop.branchIds[0]!, body)).statusCode).toBe(200);
    }
    expect((await staffDraft(waiter, shop.branchIds[0]!, body)).statusCode).toBe(429);
    const cashier = await tokenFor(app, shop.code, 'cashier');
    expect((await staffDraft(cashier, shop.branchIds[0]!, body)).statusCode).toBe(200);
  });
});

describe('guest voice drafts', () => {
  it('drafts within the guest caps, on any table, and changes nothing', async () => {
    const menu = (await guestMenu(shop.qrTokens.T1!)).json<PublicMenuView>();
    expect(menu.voiceOrdering).toBe(true);

    const capped = await guestDraft(shop.qrTokens.T1!, { transcript: '25 trà đá' });
    expect(capped.statusCode).toBe(200);
    expect(capped.json<VoiceDraftView>().lines).toMatchObject([
      { productId: shop.productIds['Trà đá'], quantity: 20, confidence: 'low' },
    ]);

    // qr_ordering.maxItemsPerOrder (20) is below the guest line cap (30).
    const many = await guestDraft(shop.qrTokens.T1!, { transcript: '1 trà đá '.repeat(25) });
    expect(many.json<VoiceDraftView>()).toMatchObject({ truncated: true });
    expect(many.json<VoiceDraftView>().lines).toHaveLength(20);
    expect(await orderCount(shop)).toBe(0);
  });

  it('rejects unknown tokens and invalid input', async () => {
    expect((await guestDraft('A'.repeat(32), { transcript: 'trà đá' })).statusCode).toBe(404);
    expect(
      (await guestDraft(shop.qrTokens.T1!, { transcript: 'trà đá', items: [] })).statusCode,
    ).toBe(400);
    expect((await guestDraft(shop.qrTokens.T1!, { transcript: 'x'.repeat(501) })).statusCode).toBe(
      400,
    );
  });

  it('follows the voice and QR ordering switches', async () => {
    const s = await provisionShop(platform, { menu: MENU });
    const body = { transcript: 'một trà đá' };
    const cashier = await tokenFor(app, s.code, 'cashier');

    await patchModule(s, 'voice_ordering', { settings: { guestVoice: false } });
    expect((await guestMenu(s.qrTokens.T1!)).json<PublicMenuView>().voiceOrdering).toBe(false);
    expect((await guestDraft(s.qrTokens.T1!, body)).json()).toMatchObject({
      status: 403,
      code: 'module_disabled',
      meta: { module: 'voice_ordering' },
    });
    expect((await staffDraft(cashier, s.branchIds[0]!, body)).statusCode).toBe(200);

    await patchModule(s, 'voice_ordering', { settings: { guestVoice: true } });
    expect((await guestDraft(s.qrTokens.T1!, body)).statusCode).toBe(200);

    await patchModule(s, 'voice_ordering', { enabled: false });
    expect((await guestMenu(s.qrTokens.T1!)).json<PublicMenuView>().voiceOrdering).toBe(false);
    expect((await guestDraft(s.qrTokens.T1!, body)).statusCode).toBe(403);

    await patchModule(s, 'voice_ordering', { enabled: true });
    await patchModule(s, 'qr_ordering', { enabled: false });
    expect((await guestDraft(s.qrTokens.T1!, body)).json()).toMatchObject({
      status: 403,
      meta: { module: 'qr_ordering' },
    });
  });

  it('is rate limited per table and client', async () => {
    const guest = randomIp();
    const body = { transcript: 'một trà đá' };
    for (let i = 0; i < 20; i++) {
      expect((await guestDraft(shop.qrTokens.T2!, body, guest)).statusCode).toBe(200);
    }
    expect((await guestDraft(shop.qrTokens.T2!, body, guest)).statusCode).toBe(429);
    expect((await guestDraft(shop.qrTokens.T2!, body, randomIp())).statusCode).toBe(200);
  });
});
