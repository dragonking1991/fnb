import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  AppointmentView,
  CustomerView,
  ResourceAvailability,
  ResourceView,
} from '@fnb/contracts';
import type pg from 'pg';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { api, asTenant, pool, provisionShop, startApp, tokenFor, type Shop } from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let shop: Shop;
let other: Shop;
let owner: ReturnType<typeof api>;
let customer: CustomerView;
let foreignCustomer: CustomerView;
let socketUrl: string;
const day = '2027-06-01';
const at = (hour: number) => `${day}T${String(hour).padStart(2, '0')}:00:00+07:00`;
const branch = () => shop.branchIds[0]!;
const base = () => `/v1/branches/${branch()}`;

beforeAll(async () => {
  app = await startApp();
  await app.listen({ host: '127.0.0.1', port: 0 });
  socketUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  const modules = [
    { key: 'customers' as const, enabled: true },
    { key: 'appointments' as const, enabled: true },
  ];
  shop = await provisionShop(platform, { modules });
  other = await provisionShop(platform, { modules });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  const created = await owner.send('POST', '/v1/customers', {
    name: 'Đặng Thị Ánh',
    phone: '0912 345 678',
    tags: ['VIP'],
    notes: 'Private customer note',
  });
  expect(created.statusCode, created.body).toBe(201);
  customer = created.json<CustomerView>();
  const foreign = api(app, await tokenFor(app, other.code, 'owner'));
  foreignCustomer = (
    await foreign.send('POST', '/v1/customers', {
      name: 'Other tenant',
      phone: '0912 345 678',
    })
  ).json<CustomerView>();
});

afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
});

async function resource(name: string = randomUUID(), branchId = branch()) {
  const created = await owner.send('POST', `/v1/branches/${branchId}/resources`, {
    name,
    kind: 'room',
  });
  expect(created.statusCode, created.body).toBe(201);
  const row = created.json<ResourceView>();
  const schedule = await owner.send(
    'PUT',
    `/v1/branches/${branchId}/resources/${row.id}/availability`,
    {
      version: row.version,
      windows: [{ startsAt: at(8), endsAt: at(18) }],
    },
  );
  expect(schedule.statusCode, schedule.body).toBe(200);
  return schedule.json<ResourceAvailability>().resource;
}

function booking(resourceId: string, start = 10, end = 11) {
  return { customerId: customer.id, resourceId, startsAt: at(start), endsAt: at(end) };
}

it('materializes weekly availability and atomically books or rolls back an idempotent series', async () => {
  const created = await resource();
  const path = `${base()}/resources/${created.id}/recurring-availability`;
  const availability = {
    version: created.version,
    from: day,
    to: '2027-06-15',
    weekdays: [2],
    startTime: '08:00',
    endTime: '18:00',
  };
  const scheduled = await owner.send('PUT', path, availability);
  expect(scheduled.statusCode, scheduled.body).toBe(200);
  const latest = scheduled.json<ResourceAvailability>();
  expect(latest.windows.map((window) => window.startsAt)).toEqual([
    '2027-06-01T01:00:00.000Z',
    '2027-06-08T01:00:00.000Z',
    '2027-06-15T01:00:00.000Z',
  ]);
  expect((await owner.send('PUT', path, availability)).statusCode).toBe(409);
  const series = {
    ...availability,
    version: latest.resource.version,
    customerId: customer.id,
    resourceId: created.id,
    startTime: '10:00',
    endTime: '11:00',
  };
  const key = randomUUID();
  const results = await Promise.all(
    [1, 2].map(() =>
      owner.send('POST', `${base()}/appointments/recurring`, series, { 'idempotency-key': key }),
    ),
  );
  expect(results.map((result) => result.statusCode)).toEqual([201, 201]);
  expect(results[0]!.json()).toEqual(results[1]!.json());
  expect(results[0]!.json().appointments).toHaveLength(3);
  const conflict = await owner.send('POST', `${base()}/appointments`, {
    ...booking(created.id, 12, 13),
    startsAt: '2027-06-15T12:00:00+07:00',
    endsAt: '2027-06-15T13:00:00+07:00',
  });
  expect(conflict.statusCode, conflict.body).toBe(201);
  const failed = await owner.send(
    'POST',
    `${base()}/appointments/recurring`,
    { ...series, startTime: '12:00', endTime: '13:00' },
    { 'idempotency-key': randomUUID() },
  );
  expect(failed.statusCode, failed.body).toBe(409);
  const rows = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT count(*)::int AS n FROM appointments WHERE resource_id = $1',
    [created.id],
  );
  expect(rows.rows[0]?.n).toBe(4);
  expect(
    (
      await owner.send('PUT', path, {
        ...availability,
        version: latest.resource.version,
        startTime: '14:00',
      })
    ).statusCode,
  ).toBe(409);
  expect((await owner.get(`${base()}/resources/${created.id}/availability`)).json()).toEqual(
    latest,
  );
});

describe('shared customers', () => {
  it('normalizes and deduplicates phones per tenant, searches without accents and paginates', async () => {
    expect(customer).toMatchObject({ phone: '+84912345678', messagingConsent: false, version: 1 });
    const duplicate = await owner.send('POST', '/v1/customers', {
      name: 'Duplicate',
      phone: '+84 (912) 345-678',
    });
    expect(duplicate.statusCode).toBe(409);
    const found = await owner.get('/v1/customers?q=dang%20thi%20anh');
    expect(found.json().customers.map((row: CustomerView) => row.id)).toEqual([customer.id]);
    expect((await owner.get('/v1/customers?q=%25')).json().customers).toEqual([]);
    await owner.send('POST', '/v1/customers', { name: 'Next', phone: '+84999999999' });
    const first = (await owner.get('/v1/customers?limit=1')).json();
    expect(first.nextCursor).toBeTruthy();
    const next = (await owner.get(`/v1/customers?limit=1&after=${first.nextCursor}`)).json();
    expect(next.customers[0].id).not.toBe(first.customers[0].id);
  });

  it('version-checks updates, records consent changes and never writes notes/phone to audit', async () => {
    const result = await owner.send('PATCH', `/v1/customers/${customer.id}`, {
      ...{
        name: customer.name,
        phone: customer.phone,
        tags: customer.tags,
        notes: customer.notes,
      },
      version: 1,
      messagingConsent: true,
    });
    expect(result.statusCode, result.body).toBe(200);
    customer = result.json<CustomerView>();
    expect(customer).toMatchObject({ version: 2, messagingConsent: true });
    expect(
      (
        await owner.send('PATCH', `/v1/customers/${customer.id}`, {
          name: customer.name,
          phone: customer.phone,
          version: 1,
        })
      ).statusCode,
    ).toBe(409);
    const audit = await asTenant(
      platform,
      shop.tenantId,
      'SELECT data FROM audit_log WHERE entity_id = $1 ORDER BY created_at',
      [customer.id],
    );
    expect(audit.rows).toHaveLength(2);
    expect(JSON.stringify(audit.rows)).not.toContain(customer.notes);
    expect(JSON.stringify(audit.rows)).not.toContain(customer.phone);
  });

  it('hides other tenants and enforces independent view/edit/export permissions', async () => {
    expect((await owner.get(`/v1/customers/${foreignCustomer.id}`)).statusCode).toBe(404);
    const waiter = api(app, await tokenFor(app, shop.code, 'waiter'));
    expect((await waiter.get('/v1/customers')).statusCode).toBe(403);
    await asTenant(
      platform,
      shop.tenantId,
      `
      INSERT INTO role_permissions (tenant_id, role_id, permission)
      SELECT tenant_id, id, 'customer.view' FROM roles WHERE key = 'waiter'`,
    );
    expect((await waiter.get('/v1/customers')).statusCode).toBe(200);
    expect(
      (await waiter.send('POST', '/v1/customers', { name: 'No', phone: '0900000000' })).statusCode,
    ).toBe(403);
    expect((await waiter.get('/v1/customers/export')).statusCode).toBe(403);
    const exported = await owner.get('/v1/customers/export');
    expect(exported.statusCode).toBe(200);
    expect(
      exported.json().customers.some((row: CustomerView) => row.id === foreignCustomer.id),
    ).toBe(false);
    expect(
      (
        await asTenant(
          platform,
          shop.tenantId,
          "SELECT count(*)::int AS n FROM audit_log WHERE action = 'customer.exported'",
        )
      ).rows[0]!.n,
    ).toBe(1);
  });
});

describe('shared resources and appointments', () => {
  it('uses branch timezone, working windows, concurrency exclusion and half-open adjacent slots', async () => {
    const r = await resource();
    const outside = await owner.send('POST', `${base()}/appointments`, booking(r.id, 7, 8));
    expect(outside.statusCode).toBe(409);
    expect(outside.json().detail).toBe('outside_resource_availability');
    const results = await Promise.all([
      owner.send('POST', `${base()}/appointments`, booking(r.id)),
      owner.send('POST', `${base()}/appointments`, booking(r.id)),
    ]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 409]);
    expect(
      (await owner.send('POST', `${base()}/appointments`, booking(r.id, 11, 12))).statusCode,
    ).toBe(201);
    const list = await owner.get(
      `${base()}/appointments?startsAt=${day}T00:00:00Z&endsAt=${day}T23:59:59Z&resourceId=${r.id}&limit=1`,
    );
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json()).toMatchObject({
      timezone: 'Asia/Ho_Chi_Minh',
      appointments: [expect.objectContaining({ resourceId: r.id })],
    });
    expect(list.json().nextCursor).toBeTruthy();
    expect(list.json().appointments[0].startsAt).toMatch(/Z$/);
  });

  it('reschedules atomically, rejects stale writes and protects occupied resource windows', async () => {
    const r = await resource();
    let appointment = (
      await owner.send('POST', `${base()}/appointments`, booking(r.id))
    ).json<AppointmentView>();
    expect(
      (
        await owner.send('PUT', `${base()}/resources/${r.id}/availability`, {
          version: r.version,
          windows: [],
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await owner.send('PATCH', `${base()}/resources/${r.id}`, {
          version: r.version,
          name: r.name,
          kind: r.kind,
          isActive: false,
        })
      ).statusCode,
    ).toBe(409);
    const moved = await owner.send('PATCH', `${base()}/appointments/${appointment.id}`, {
      ...booking(r.id, 12, 13),
      version: appointment.version,
    });
    expect(moved.statusCode, moved.body).toBe(200);
    appointment = moved.json<AppointmentView>();
    expect(appointment).toMatchObject({ version: 2, startsAt: `${day}T05:00:00.000Z` });
    expect(
      (
        await owner.send('PATCH', `${base()}/appointments/${appointment.id}`, {
          ...booking(r.id, 13, 14),
          version: 1,
        })
      ).statusCode,
    ).toBe(409);
    expect((await owner.send('POST', `${base()}/appointments`, booking(r.id))).statusCode).toBe(
      201,
    );
    const overlap = await owner.send('PATCH', `${base()}/appointments/${appointment.id}`, {
      ...booking(r.id),
      version: appointment.version,
    });
    expect(overlap.statusCode).toBe(409);
    const list = (
      await owner.get(
        `${base()}/appointments?startsAt=${day}T00:00:00Z&endsAt=${day}T23:59:59Z&resourceId=${r.id}`,
      )
    ).json();
    expect(
      list.appointments.find((row: AppointmentView) => row.id === appointment.id).startsAt,
    ).toBe(appointment.startsAt);
  });

  it('supports check-in/completion/cancellation with terminal states, releases cancelled slots', async () => {
    const r = await resource();
    let appointment = (
      await owner.send('POST', `${base()}/appointments`, booking(r.id))
    ).json<AppointmentView>();
    const url = `${base()}/appointments/${appointment.id}/status`;
    expect((await owner.send('POST', url, { version: 1, status: 'completed' })).statusCode).toBe(
      409,
    );
    expect((await owner.send('POST', url, { version: 1, status: 'no_show' })).statusCode).toBe(409);
    appointment = (
      await owner.send('POST', url, { version: 1, status: 'checked_in' })
    ).json<AppointmentView>();
    expect(appointment).toMatchObject({ status: 'checked_in', version: 2 });
    appointment = (
      await owner.send('POST', url, { version: 2, status: 'completed' })
    ).json<AppointmentView>();
    expect(appointment.status).toBe('completed');
    expect((await owner.send('POST', url, { version: 3, status: 'cancelled' })).statusCode).toBe(
      409,
    );
    const cancelled = (
      await owner.send('POST', `${base()}/appointments`, booking(r.id, 12, 13))
    ).json<AppointmentView>();
    expect(
      (
        await owner.send('POST', `${base()}/appointments/${cancelled.id}/status`, {
          version: 1,
          status: 'cancelled',
        })
      ).statusCode,
    ).toBe(201);
    expect(
      (await owner.send('POST', `${base()}/appointments`, booking(r.id, 12, 13))).statusCode,
    ).toBe(201);
  });

  it('marks a past booking as no-show, and rejects invalid or stale resource schedule replacements', async () => {
    const r = await resource();
    const url = `${base()}/resources/${r.id}/availability`;
    const past = { startsAt: '2020-01-01T10:00:00Z', endsAt: '2020-01-01T12:00:00Z' };
    expect((await owner.send('PUT', url, { version: 1, windows: [] })).statusCode).toBe(409);
    expect(
      (await owner.send('PUT', url, { version: r.version, windows: [past, past] })).statusCode,
    ).toBe(400);
    expect((await owner.send('PUT', url, { version: r.version, windows: [past] })).statusCode).toBe(
      200,
    );
    const created = await owner.send('POST', `${base()}/appointments`, {
      customerId: customer.id,
      resourceId: r.id,
      startsAt: past.startsAt,
      endsAt: '2020-01-01T11:00:00Z',
    });
    expect(created.statusCode, created.body).toBe(201);
    const marked = await owner.send('POST', `${base()}/appointments/${created.json().id}/status`, {
      version: 1,
      status: 'no_show',
    });
    expect(marked.statusCode, marked.body).toBe(201);
    expect(marked.json()).toMatchObject({ status: 'no_show', version: 2 });
  });

  it('publishes committed appointment identifiers only to authorized tenant/branch sockets', async () => {
    const sockets: Socket[] = [];
    async function connect(s: Shop, username: string, surface: string) {
      const socket = io(socketUrl, {
        path: '/realtime',
        transports: ['websocket'],
        reconnection: false,
        auth: { token: await tokenFor(app, s.code, username), surface },
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      return socket;
    }
    const event = (socket: Socket) =>
      new Promise<unknown>((resolve) => {
        const listener = (payload: unknown) => {
          clearTimeout(timer);
          resolve(payload);
        };
        const timer = setTimeout(() => {
          socket.off('appointment.changed', listener);
          resolve(null);
        }, 500);
        socket.once('appointment.changed', listener);
      });
    try {
      const [ownerSocket, managerSocket, waiterSocket, foreignSocket] = await Promise.all([
        connect(shop, 'owner', 'admin'),
        connect(shop, 'manager', 'pos'),
        connect(shop, 'waiter', 'waiter'),
        connect(other, 'owner', 'admin'),
      ]);
      const r = await resource();
      const events = [ownerSocket, managerSocket, waiterSocket, foreignSocket].map(event);
      const created = await owner.send('POST', `${base()}/appointments`, booking(r.id));
      expect(created.statusCode, created.body).toBe(201);
      const payload = { branchId: branch(), appointmentId: created.json().id, version: 1 };
      expect(await Promise.all(events)).toEqual([payload, payload, null, null]);
      const second = await resource('Socket second branch', shop.branchIds[1]);
      const forbidden = event(managerSocket);
      expect(
        (
          await owner.send(
            'POST',
            `/v1/branches/${shop.branchIds[1]}/appointments`,
            booking(second.id),
          )
        ).statusCode,
      ).toBe(201);
      expect(await forbidden).toBeNull();
      const failed = event(ownerSocket);
      expect((await owner.send('POST', `${base()}/appointments`, booking(r.id))).statusCode).toBe(
        409,
      );
      expect(await failed).toBeNull();
    } finally {
      for (const socket of sockets) socket.disconnect();
    }
  });

  it('rejects cross-tenant clients/resources and cross-branch resources, and branch-scoped staff', async () => {
    const r = await resource();
    const second = await resource('Second branch', shop.branchIds[1]);
    expect(
      (
        await owner.send('POST', `${base()}/appointments`, {
          ...booking(r.id),
          customerId: foreignCustomer.id,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await owner.send('POST', `${base()}/appointments`, booking(second.id))).statusCode,
    ).toBe(404);
    const foreign = api(app, await tokenFor(app, other.code, 'owner'));
    expect((await foreign.get(`${base()}/resources`)).statusCode).toBe(403);
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    expect((await manager.get(`/v1/branches/${shop.branchIds[1]}/resources`)).statusCode).toBe(403);
    const waiter = api(app, await tokenFor(app, shop.code, 'waiter'));
    expect((await waiter.get(`${base()}/resources`)).statusCode).toBe(403);
    expect((await waiter.send('POST', `${base()}/appointments`, booking(r.id))).statusCode).toBe(
      403,
    );
  });

  it('enforces tenant and branch RLS for all four tables as the runtime DB role', async () => {
    const c = await runtime.connect();
    try {
      for (const table of ['customers', 'resources', 'resource_availability', 'appointments']) {
        expect((await c.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
      }
      await c.query('BEGIN');
      await c.query(
        "SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', 'off', true), set_config('app.branch_ids', $2, true)",
        [shop.tenantId, `{${shop.branchIds[1]}}`],
      );
      for (const table of ['resources', 'resource_availability', 'appointments']) {
        expect(
          (
            await c.query(`SELECT count(*)::int AS n FROM ${table} WHERE branch_id = $1`, [
              branch(),
            ])
          ).rows[0].n,
        ).toBe(0);
      }
      expect(
        (
          await c.query('SELECT count(*)::int AS n FROM customers WHERE tenant_id = $1', [
            other.tenantId,
          ])
        ).rows[0].n,
      ).toBe(0);
      await expect(
        c.query(
          `INSERT INTO resources (tenant_id, branch_id, name, kind) VALUES ($1, $2, 'RLS', 'room')`,
          [shop.tenantId, branch()],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });

  it('enforces PostgreSQL tstzrange exclusion and tenant/branch composite foreign keys without the API', async () => {
    const r = await resource();
    const insert = `INSERT INTO appointments
      (tenant_id, branch_id, customer_id, resource_id, starts_at, ends_at, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`;
    const values = [shop.tenantId, branch(), customer.id, r.id, at(10), at(11), shop.userIds.owner];
    await asTenant(runtime, shop.tenantId, insert, values);
    await expect(asTenant(runtime, shop.tenantId, insert, values)).rejects.toMatchObject({
      code: '23P01',
    });
    await expect(
      asTenant(runtime, shop.tenantId, insert, [
        shop.tenantId,
        branch(),
        foreignCustomer.id,
        r.id,
        at(12),
        at(13),
        shop.userIds.owner,
      ]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      asTenant(runtime, shop.tenantId, insert, [
        shop.tenantId,
        shop.branchIds[1],
        customer.id,
        r.id,
        at(12),
        at(13),
        shop.userIds.owner,
      ]),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('fails closed when customers or appointments modules are disabled', async () => {
    const disabled = await provisionShop(platform);
    const client = api(app, await tokenFor(app, disabled.code, 'owner'));
    expect((await client.get('/v1/customers')).statusCode).toBe(403);
    expect(
      (await client.send('POST', '/v1/customers', { name: 'No', phone: '0900000000' })).statusCode,
    ).toBe(403);
    expect((await client.get(`/v1/branches/${disabled.branchIds[0]}/resources`)).statusCode).toBe(
      403,
    );
    expect(
      (
        await client.send(
          'POST',
          `/v1/branches/${disabled.branchIds[0]}/appointments`,
          booking(randomUUID()),
        )
      ).statusCode,
    ).toBe(403);
  });
});
