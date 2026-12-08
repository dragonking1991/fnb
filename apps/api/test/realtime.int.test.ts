import type { AddressInfo } from 'node:net';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  DeviceEnrollmentCreated,
  DeviceEnrollmentResult,
  OrderView,
  PendingQrOrderView,
  PrintRequestedView,
  TableBillView,
} from '@fnb/contracts';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  api,
  PASSWORD,
  idempotencyKey,
  pool,
  provisionShop,
  randomIp,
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

  it('binds realtime connections to the registered device branch and surface', async () => {
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const created = (
      await owner.send('POST', '/v1/devices/enrollments', {
        branchId: shop.branchIds[0],
        name: 'Counter',
        kind: 'pos',
      })
    ).json<DeviceEnrollmentCreated>();
    const identity = (
      await app.inject({
        method: 'POST',
        url: '/v1/devices/enroll',
        remoteAddress: randomIp(),
        payload: { tenantCode: shop.code, code: created.code },
      })
    ).json<DeviceEnrollmentResult>();
    const login = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: randomIp(),
      payload: {
        tenantCode: shop.code,
        username: 'owner',
        password: PASSWORD,
        deviceId: identity.deviceId,
        deviceSecret: identity.deviceSecret,
      },
    });
    expect(login.statusCode, login.body).toBe(200);
    const token = login.json<{ accessToken: string }>().accessToken;
    expect(await outcome(connect({ token, surface: 'kds' }))).toBe('unauthorized');
    const pos = connect({ token, surface: 'pos' });
    expect(await outcome(pos)).toBe('connected');
    const foreign = nextEvent(pos, 'order.created', 800);
    await placeOrder(await tokenFor(app, shop.code, 'owner'), 1);
    expect(await foreign).toBeNull();
  });

  it('announces confirmed guest rounds once to staff and the kitchen', async () => {
    const s = await provisionShop(platform);
    const staffToken = await tokenFor(app, s.code, 'waiter');
    const staff = api(app, staffToken);
    const base = `/v1/branches/${s.branchIds[0]}/orders`;
    await staff.send(
      'POST',
      base,
      {
        tableId: s.tableIds.T1,
        items: [{ productId: s.productIds.Latte, quantity: 1 }],
      },
      { 'idempotency-key': idempotencyKey() },
    );
    await app.inject({
      method: 'POST',
      url: `/v1/public/qr/${s.qrTokens.T1}/orders`,
      remoteAddress: randomIp(),
      payload: {
        clientRequestId: randomUUID(),
        items: [{ productId: s.productIds.Espresso, quantity: 2 }],
      },
    });
    const pending = (await staff.get(`${base}/pending-qr`)).json<PendingQrOrderView[]>()[0]!;
    const kitchenToken = await tokenFor(app, s.code, 'kitchen');
    const floor = connect({ token: staffToken, surface: 'waiter' });
    const kitchen = connect({ token: kitchenToken, surface: 'kds' });
    expect(await Promise.all([outcome(floor), outcome(kitchen)])).toEqual([
      'connected',
      'connected',
    ]);
    const changed = nextEvent(floor, 'order.updated');
    const ticket = nextEvent(kitchen, 'kitchen.ticket');
    const key = idempotencyKey();
    const confirm = () =>
      staff.send(
        'POST',
        `${base}/${pending.id}/confirm`,
        { version: pending.version },
        { 'idempotency-key': key },
      );
    expect((await confirm()).statusCode).toBe(200);
    expect(await changed).toMatchObject({
      orderId: pending.id,
      status: 'open',
      branchId: s.branchIds[0],
    });
    expect(await ticket).toMatchObject({ orderId: pending.id, source: 'qr' });
    const duplicate = nextEvent(kitchen, 'kitchen.ticket', 800);
    expect((await confirm()).statusCode).toBe(200);
    expect(await duplicate).toBeNull();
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

  it('delivers guest service requests to staff and cools down per table session', async () => {
    const s = await provisionShop(platform);
    const waiterToken = await tokenFor(app, s.code, 'waiter');
    const staff = connect({ token: waiterToken, surface: 'waiter' });
    expect(await outcome(staff)).toBe('connected');
    const request = (table: keyof typeof s.qrTokens, requestType: string) =>
      app.inject({
        method: 'POST',
        url: `/v1/public/qr/${s.qrTokens[table]}/service-requests`,
        payload: { requestType },
        remoteAddress: randomIp(),
      });

    const callNotice = nextEvent(staff, 'qr.service_requested');
    const call = await request('T2', 'call_staff');
    expect(call.statusCode, call.body).toBe(202);
    expect(call.json()).toEqual({ accepted: true });
    expect(await callNotice).toMatchObject({
      branchId: s.branchIds[0],
      tableId: s.tableIds.T2,
      tableName: 'T2',
      requestType: 'call_staff',
    });
    expect((await request('T2', 'call_staff')).statusCode).toBe(429);
    expect((await request('T2', 'request_bill')).statusCode).toBe(409);

    const open = await api(app, waiterToken).send(
      'POST',
      `/v1/branches/${s.branchIds[0]}/orders`,
      {
        tableId: s.tableIds.T1,
        items: [{ productId: s.productIds.Latte, quantity: 1 }],
      },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(open.statusCode, open.body).toBe(201);
    const billNotice = nextEvent(staff, 'qr.service_requested');
    const bill = await request('T1', 'request_bill');
    expect(bill.statusCode, bill.body).toBe(202);
    expect(await billNotice).toMatchObject({
      branchId: s.branchIds[0],
      tableId: s.tableIds.T1,
      tableName: 'T1',
      requestType: 'request_bill',
    });
  });

  it('does not tell a guest staff was notified when no branch device is connected', async () => {
    const s = await provisionShop(platform);
    const response = await app.inject({
      method: 'POST',
      url: `/v1/public/qr/${s.qrTokens.T1}/service-requests`,
      payload: { requestType: 'call_staff' },
      remoteAddress: randomIp(),
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'realtime_unavailable' });
  });

  it('never relays client-sent events (no forged print jobs or payments)', async () => {
    const [hubToken, attackerToken] = await Promise.all([
      tokenFor(app, shop.code, 'cashier'),
      tokenFor(app, shop.code, 'waiter'),
    ]);
    const hub = connect({ token: hubToken, surface: 'pos', printHub: true });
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
    const hub = connect({ token: cashierToken, surface: 'pos', printHub: true });
    const notAHub = connect({ token: cashierToken, surface: 'pos' });
    const floor = connect({ token: waiterToken, surface: 'waiter' });
    expect(
      await Promise.all([outcome(kds), outcome(hub), outcome(notAHub), outcome(floor)]),
    ).toEqual(['connected', 'connected', 'connected', 'connected']);

    const ticket = nextEvent(kds, 'kitchen.ticket');
    const printJob = nextEvent(hub, 'print.job');
    const notPrinted = nextEvent(notAHub, 'print.job', 800);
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
      branchId: shop.branchIds[0],
      jobId: expect.any(String),
      kind: 'kitchen_ticket',
      copy: 1,
    });
    expect(await notPrinted).toBeNull();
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

  it('reports whether a print hub is listening when staff ask for a print', async () => {
    const cashierToken = await tokenFor(app, shop.code, 'cashier');
    const cashier = api(app, cashierToken);
    const branch = `/v1/branches/${shop.branchIds[0]}`;
    const opened = await cashier.send(
      'POST',
      `${branch}/orders`,
      { tableId: shop.tableIds.T2, items: [{ productId: shop.productIds.Espresso, quantity: 1 }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(opened.statusCode, opened.body).toBe(201);
    const bill = await cashier.get(`${branch}/tables/${shop.tableIds.T2}/bill`);
    const rounds = bill
      .json<TableBillView>()
      .orders.filter((o) => o.status === 'open' || o.status === 'awaiting_payment')
      .map((o) => ({ orderId: o.id, version: o.version }));
    const printBill = () =>
      cashier.send(
        'POST',
        `${branch}/tables/${shop.tableIds.T2}/print-bill`,
        { rounds },
        { 'idempotency-key': idempotencyKey() },
      );

    expect((await printBill()).json<PrintRequestedView>().hubOnline).toBe(false);
    const hub = connect({ token: cashierToken, surface: 'pos', printHub: true });
    expect(await outcome(hub)).toBe('connected');
    const job = nextEvent(hub, 'print.job');
    const printed = (await printBill()).json<PrintRequestedView>();
    expect(printed).toMatchObject({ copy: 2, hubOnline: true });
    expect(await job).toEqual({
      branchId: shop.branchIds[0],
      jobId: printed.jobId,
      kind: 'bill',
      copy: 2,
    });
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
