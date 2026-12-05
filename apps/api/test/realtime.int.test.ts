import type { AddressInfo } from 'node:net';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { OrderView } from '@fnb/contracts';
import type pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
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
let url: string;
let shop: Shop;
const sockets: Socket[] = [];

beforeAll(async () => {
  app = await startApp();
  await app.listen({ host: '127.0.0.1', port: 0 });
  const address = app.getHttpServer().address() as AddressInfo;
  url = `http://127.0.0.1:${address.port}`;
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform);
});

afterEach(() => {
  for (const s of sockets.splice(0)) s.disconnect();
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

function connect(
  auth: Record<string, unknown> | undefined,
  extra: { origin?: string } = {},
): Socket {
  const socket = io(url, {
    path: '/realtime',
    transports: ['websocket'],
    auth,
    reconnection: false,
    ...(extra.origin ? { extraHeaders: { origin: extra.origin } } : {}),
  });
  sockets.push(socket);
  return socket;
}

const outcome = (socket: Socket) =>
  new Promise<string>((resolve) => {
    socket.once('connect', () => resolve('connected'));
    socket.once('connect_error', (err) => resolve(err.message));
  });

const nextEvent = (socket: Socket, event: string, ms = 1_500) =>
  new Promise<unknown>((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

const placeOrder = (token: string, branchIndex: number) =>
  api(app, token).send(
    'POST',
    `/v1/branches/${shop.branchIds[branchIndex]}/orders`,
    { items: [{ productId: shop.productIds.Latte, quantity: 1 }] },
    { 'idempotency-key': idempotencyKey() },
  );

describe('realtime gateway', () => {
  it('rejects handshakes without a valid token or surface', async () => {
    expect(await outcome(connect(undefined))).toBe('unauthorized');
    expect(await outcome(connect({ token: 'x'.repeat(40), surface: 'pos' }))).toBe('unauthorized');
    const token = await tokenFor(app, shop.code, 'cashier');
    expect(await outcome(connect({ token, surface: 'hacker' }))).toBe('unauthorized');
  });

  it('refuses browsers from foreign origins', async () => {
    const token = await tokenFor(app, shop.code, 'cashier');
    expect(
      await outcome(connect({ token, surface: 'pos' }, { origin: 'https://evil.example' })),
    ).not.toBe('connected');
  });

  it('delivers branch events only to staff of that branch', async () => {
    const cashier = connect({ token: await tokenFor(app, shop.code, 'cashier'), surface: 'pos' });
    expect(await outcome(cashier)).toBe('connected');
    const owner = await tokenFor(app, shop.code, 'owner');

    const ownBranch = nextEvent(cashier, 'order.created');
    await placeOrder(owner, 0);
    expect(await ownBranch).toMatchObject({ code: expect.any(String) });

    const otherBranch = nextEvent(cashier, 'order.created', 800);
    await placeOrder(owner, 1);
    expect(await otherBranch).toBeNull();
  });

  it('never relays client-sent events (no forged print jobs or payments)', async () => {
    const [hubToken, attackerToken] = await Promise.all([
      tokenFor(app, shop.code, 'cashier'),
      tokenFor(app, shop.code, 'waiter'),
    ]);
    const hub = connect({ token: hubToken, surface: 'pos' });
    const attacker = connect({ token: attackerToken, surface: 'waiter' });
    expect(await Promise.all([outcome(hub), outcome(attacker)])).toEqual([
      'connected',
      'connected',
    ]);
    const forged = nextEvent(hub, 'print.job', 800);
    attacker.emit('print.job', { kind: 'receipt', orderId: 'x' });
    attacker.emit('join', `t:${shop.tenantId}:b:${shop.branchIds[1]}:staff`);
    expect(await forged).toBeNull();
  });

  it('streams new rounds to the kitchen and print hub, and their progress to all staff', async () => {
    const [kitchenToken, cashierToken, waiterToken] = await Promise.all([
      tokenFor(app, shop.code, 'kitchen'),
      tokenFor(app, shop.code, 'cashier'),
      tokenFor(app, shop.code, 'waiter'),
    ]);
    const kds = connect({ token: kitchenToken, surface: 'kds' });
    const hub = connect({ token: cashierToken, surface: 'pos' });
    const floor = connect({ token: waiterToken, surface: 'waiter' });
    expect(await Promise.all([outcome(kds), outcome(hub), outcome(floor)])).toEqual([
      'connected',
      'connected',
      'connected',
    ]);

    const ticket = nextEvent(kds, 'kitchen.ticket');
    const printJob = nextEvent(hub, 'print.job');
    const notOnTheFloor = nextEvent(floor, 'kitchen.ticket', 800);
    const order = (
      await api(app, waiterToken).send(
        'POST',
        `/v1/branches/${shop.branchIds[0]}/orders`,
        {
          tableId: shop.tableIds.T1,
          items: [{ productId: shop.productIds.Latte, quantity: 2, note: 'ít đá' }],
        },
        { 'idempotency-key': idempotencyKey() },
      )
    ).json<OrderView>();
    const line = order.items[0]!.id;
    expect(await ticket).toMatchObject({
      branchId: shop.branchIds[0],
      orderId: order.id,
      code: order.code,
      tableName: 'T1',
      items: [{ id: line, name: 'Latte', quantity: 2, note: 'ít đá', kitchenStatus: 'pending' }],
    });
    expect(await printJob).toEqual({
      jobId: `kitchen:${order.id}`,
      kind: 'kitchen_ticket',
      orderId: order.id,
    });
    expect(await notOnTheFloor).toBeNull();

    const progress = Promise.all([
      nextEvent(kds, 'kitchen.item_updated'),
      nextEvent(floor, 'kitchen.item_updated'),
    ]);
    const moved = await api(app, kitchenToken).send(
      'PATCH',
      `/v1/branches/${shop.branchIds[0]}/kitchen/items`,
      { itemIds: [line], status: 'ready' },
    );
    expect(moved.statusCode, moved.body).toBe(200);
    const update = {
      branchId: shop.branchIds[0],
      orderIds: [order.id],
      itemIds: [line],
      kitchenStatus: 'ready',
    };
    expect(await progress).toEqual([update, update]);
  });

  it('tells every screen to reload the menu, and branch staff about their sold-out items', async () => {
    const [cashierToken, ownerToken] = await Promise.all([
      tokenFor(app, shop.code, 'cashier'),
      tokenFor(app, shop.code, 'owner'),
    ]);
    const cashier = connect({ token: cashierToken, surface: 'pos' });
    expect(await outcome(cashier)).toBe('connected');
    const owner = api(app, ownerToken);

    const catalog = nextEvent(cashier, 'menu.changed');
    const created = await owner.send('POST', '/v1/menu/categories', { name: 'Tea' });
    expect(created.statusCode, created.body).toBe(201);
    expect(await catalog).toEqual({});

    const setEspresso = (branchIndex: number, available: boolean) =>
      owner.send('PUT', `/v1/branches/${shop.branchIds[branchIndex]}/menu/availability`, {
        items: [{ kind: 'product', id: shop.productIds.Espresso, available }],
      });
    const ownBranch = nextEvent(cashier, 'menu.changed');
    expect((await setEspresso(0, false)).statusCode).toBe(200);
    expect(await ownBranch).toEqual({ branchId: shop.branchIds[0] });

    const otherBranch = nextEvent(cashier, 'menu.changed', 800);
    expect((await setEspresso(1, false)).statusCode).toBe(200);
    expect(await otherBranch).toBeNull();
    await Promise.all([setEspresso(0, true), setEspresso(1, true)]);
  });

  it('disconnects sockets of a session on logout', async () => {
    const token = await tokenFor(app, shop.code, 'manager');
    const socket = connect({ token, surface: 'admin' });
    expect(await outcome(socket)).toBe('connected');
    const disconnected = new Promise<string>((resolve) =>
      socket.once('disconnect', (reason) => resolve(reason)),
    );
    await api(app, token).send('POST', '/v1/auth/logout', {});
    expect(await disconnected).toBe('io server disconnect');
  });
});
