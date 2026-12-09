import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { InsightGraphView, InsightNode, ResourceView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { api, asTenant, pool, provisionShop, startApp, tokenFor, type Shop } from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let shop: Shop;
let other: Shop;
let owner: ReturnType<typeof api>;
const modules = [
  { key: 'customers' as const, enabled: true },
  { key: 'appointments' as const, enabled: true },
];
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const graph = async (client: ReturnType<typeof api>) => {
  const response = await client.get('/v1/insights/graph');
  expect(response.statusCode, response.body).toBe(200);
  return response.json<InsightGraphView>();
};
const node = (view: InsightGraphView, id: string) => view.nodes.find((n) => n.id === id);
const value = (n: InsightNode | undefined, key: string) =>
  n?.metrics.find((m) => m.key === key)?.value;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform, { modules });
  other = await provisionShop(platform, { modules });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  const customer = (
    await owner.send('POST', '/v1/customers', { name: 'Graph guest', phone: '0912000111' })
  ).json<{ id: string }>();
  const base = `/v1/branches/${shop.branchIds[0]}`;
  const resource = (
    await owner.send('POST', `${base}/resources`, { name: 'Room A', kind: 'room' })
  ).json<ResourceView>();
  expect(
    (
      await owner.send('PUT', `${base}/resources/${resource.id}/availability`, {
        version: resource.version,
        windows: [{ startsAt: `${day}T00:00:00+07:00`, endsAt: `${day}T23:59:00+07:00` }],
      })
    ).statusCode,
  ).toBe(200);
  const booked = await owner.send(
    'POST',
    `${base}/appointments`,
    {
      customerId: customer.id,
      resourceId: resource.id,
      startsAt: `${day}T01:00:00+07:00`,
      endsAt: `${day}T02:00:00+07:00`,
    },
    { 'idempotency-key': randomUUID() },
  );
  expect(booked.statusCode, booked.body).toBe(201);
});

afterAll(async () => {
  await app?.close();
  await platform?.end();
});

describe('insight graph', () => {
  it('requires the insight permission and authentication', async () => {
    expect((await api(app).get('/v1/insights/graph')).statusCode).toBe(401);
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
    expect((await cashier.get('/v1/insights/graph')).statusCode).toBe(403);
  });

  it('reports live configuration and branch-local metrics of the current tenant only', async () => {
    const view = await graph(owner);
    expect(view.tenant).toMatchObject({ industryKey: 'fnb', plan: 'pro' });
    expect(node(view, 'industry:fnb')?.status).toBe('ok');
    expect(node(view, 'industry:clinic')?.status).toBe('off');
    expect(node(view, 'module:appointments')?.status).toBe('ok');
    expect(node(view, 'module:memberships')?.status).toBe('off');
    expect(node(view, 'module:memberships')?.metrics).toEqual([]);
    expect(value(node(view, `branch:${shop.branchIds[0]}`), 'appointmentsToday')).toBe(1);
    expect(value(node(view, `branch:${shop.branchIds[1]}`), 'appointmentsToday')).toBe(0);
    expect(value(node(view, 'module:appointments'), 'appointmentsToday')).toBe(1);
    expect(value(node(view, 'tenant:self'), 'customers')).toBe(1);
    expect(view.nodes.some((n) => n.kind === 'role')).toBe(true);
    for (const id of other.branchIds) expect(node(view, `branch:${id}`)).toBeUndefined();
    const ids = new Set(view.nodes.map((n) => n.id));
    for (const edge of view.edges) {
      expect(ids.has(edge.source), edge.source).toBe(true);
      expect(ids.has(edge.target), edge.target).toBe(true);
    }
  });

  it('limits a branch manager to their branches and hides metrics they cannot view elsewhere', async () => {
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const view = await graph(manager);
    expect(view.nodes.filter((n) => n.kind === 'branch').map((n) => n.id)).toEqual([
      `branch:${shop.branchIds[0]}`,
    ]);
    expect(view.nodes.some((n) => n.kind === 'role')).toBe(false);
    await asTenant(
      platform,
      shop.tenantId,
      `INSERT INTO role_permissions (tenant_id, role_id, permission)
       SELECT tenant_id, id, 'insight.view' FROM roles WHERE key = 'waiter'`,
    );
    const waiter = await graph(api(app, await tokenFor(app, shop.code, 'waiter')));
    const keys = waiter.nodes.flatMap((n) => n.metrics.map((m) => m.key));
    expect(keys).toContain('openTables');
    for (const hidden of ['receiptsTodayVnd', 'appointmentsToday', 'customers', 'staff'])
      expect(keys).not.toContain(hidden);
  });

  it('flags a module switched on without its dependency', async () => {
    const result = await asTenant(
      platform,
      other.tenantId,
      `INSERT INTO tenant_modules (tenant_id, module_key, enabled) VALUES ($1, 'memberships', true)
       ON CONFLICT (tenant_id, module_key) DO UPDATE SET enabled = true`,
      [other.tenantId],
    );
    expect(result.rowCount).toBe(1);
    await asTenant(
      platform,
      other.tenantId,
      `UPDATE tenant_modules SET enabled = false WHERE module_key = 'appointments'`,
    );
    const view = await graph(api(app, await tokenFor(app, other.code, 'owner')));
    const memberships = node(view, 'module:memberships');
    expect(memberships?.status).toBe('attention');
    expect(memberships?.facts).toContainEqual({ key: 'missingDependency', value: 'true' });
  });
});
