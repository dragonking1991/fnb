import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  AppointmentView,
  CustomerView,
  ResourceView,
  TreatmentPackageView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { api, asTenant, pool, provisionShop, startApp, tokenFor, type Shop } from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let runtime: pg.Pool;
let shop: Shop;
let owner: ReturnType<typeof api>;
let customer: CustomerView;
const base = () => `/v1/branches/${shop.branchIds[0]}`;
const modules = [
  { key: 'customers' as const, enabled: true },
  { key: 'appointments' as const, enabled: true },
  { key: 'treatment_packages' as const, enabled: true },
];
const purchase = () => ({
  customerId: customer.id,
  name: 'Facial course',
  sessions: 1,
  priceVnd: 2_500_000,
  expiresOn: '2099-06-01',
});

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  runtime = pool(inject('appUrl'));
  shop = await provisionShop(platform, { modules });
  owner = api(app, await tokenFor(app, shop.code, 'owner'));
  customer = (
    await owner.send('POST', '/v1/customers', {
      name: 'Lan',
      phone: '0912345678',
    })
  ).json<CustomerView>();
});
afterAll(async () => {
  await app?.close();
  await platform?.end();
  await runtime?.end();
});

async function sell(overrides = {}) {
  const response = await owner.send(
    'POST',
    `${base()}/treatment-packages`,
    { ...purchase(), ...overrides },
    { 'idempotency-key': randomUUID() },
  );
  expect(response.statusCode, response.body).toBe(201);
  return response.json<TreatmentPackageView>();
}
async function appointment() {
  const resource = (
    await owner.send('POST', `${base()}/resources`, {
      name: randomUUID(),
      kind: 'room',
    })
  ).json<ResourceView>();
  await owner.send('PUT', `${base()}/resources/${resource.id}/availability`, {
    version: resource.version,
    windows: [{ startsAt: '2099-06-01T08:00:00+07:00', endsAt: '2099-06-01T18:00:00+07:00' }],
  });
  const response = await owner.send('POST', `${base()}/appointments`, {
    customerId: customer.id,
    resourceId: resource.id,
    startsAt: '2099-06-01T10:00:00+07:00',
    endsAt: '2099-06-01T11:00:00+07:00',
  });
  expect(response.statusCode, response.body).toBe(201);
  return response.json<AppointmentView>();
}
const checkIn = (visit: AppointmentView, packageId: string) =>
  owner.send('POST', `${base()}/appointments/${visit.id}/status`, {
    version: visit.version,
    status: 'checked_in',
    treatmentPackageId: packageId,
  });

it('replays sales without duplicates or duplicate audit and rejects changed payloads', async () => {
  const key = randomUUID();
  const create = (body = purchase()) =>
    owner.send('POST', `${base()}/treatment-packages`, body, { 'idempotency-key': key });
  const responses = await Promise.all([create(), create()]);
  expect(responses.map((res) => res.statusCode)).toEqual([201, 201]);
  const id = responses[0].json<TreatmentPackageView>().id;
  expect(responses[1].json<TreatmentPackageView>().id).toBe(id);
  expect((await create({ ...purchase(), sessions: 2 })).statusCode).toBe(409);
  const audit = await asTenant(
    platform,
    shop.tenantId,
    'SELECT count(*)::int AS n FROM audit_log WHERE entity_id = $1',
    [id],
  );
  expect(audit.rows[0]!.n).toBe(1);
});

it('consumes the final session only once under concurrent check-ins and rolls back the loser', async () => {
  const pkg = await sell();
  const visits = await Promise.all([appointment(), appointment()]);
  const outcomes = await Promise.all(visits.map((visit) => checkIn(visit, pkg.id)));
  expect(outcomes.map((res) => res.statusCode).sort()).toEqual([201, 409]);
  expect(outcomes.find((res) => res.statusCode === 409)?.json().detail).toBe(
    'treatment_package_unavailable',
  );
  const list = (await owner.get(`${base()}/treatment-packages?customerId=${customer.id}`)).json();
  expect(list.packages.find((row: TreatmentPackageView) => row.id === pkg.id)).toMatchObject({
    sessionsRemaining: 0,
    status: 'exhausted',
  });
  const use = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT count(*)::int AS n FROM treatment_package_uses WHERE package_id = $1',
    [pkg.id],
  );
  expect(use.rows[0]!.n).toBe(1);
  const loser = visits[outcomes.findIndex((res) => res.statusCode === 409)]!;
  const row = await asTenant(
    runtime,
    shop.tenantId,
    'SELECT status, version, treatment_package_id FROM appointments WHERE id = $1',
    [loser.id],
  );
  expect(row.rows[0]).toMatchObject({ status: 'booked', version: 1, treatment_package_id: null });
  await expect(
    asTenant(
      runtime,
      shop.tenantId,
      'UPDATE treatment_packages SET sessions_remaining = 1 WHERE id = $1',
      [pkg.id],
    ),
  ).rejects.toThrow(/session event/);
});

it('rejects wrong-customer, expired and foreign-branch packages and keeps permissions/module gates', async () => {
  const visit = await appointment();
  const otherCustomer = (
    await owner.send('POST', '/v1/customers', {
      name: 'Other',
      phone: '0987654321',
    })
  ).json<CustomerView>();
  const wrong = await sell({ customerId: otherCustomer.id });
  expect((await checkIn(visit, wrong.id)).statusCode).toBe(422);
  const expired = await sell({ expiresOn: '2000-01-01' });
  expect((await checkIn(visit, expired.id)).statusCode).toBe(409);
  const secondBranch = await owner.send(
    'POST',
    `/v1/branches/${shop.branchIds[1]}/treatment-packages`,
    purchase(),
    { 'idempotency-key': randomUUID() },
  );
  expect(secondBranch.statusCode, secondBranch.body).toBe(201);
  expect((await checkIn(visit, secondBranch.json<TreatmentPackageView>().id)).statusCode).toBe(422);
  const otherShop = await provisionShop(platform, { modules });
  const otherOwner = api(app, await tokenFor(app, otherShop.code, 'owner'));
  const foreignCustomer = (
    await otherOwner.send('POST', '/v1/customers', {
      name: 'Foreign',
      phone: '0912345678',
    })
  ).json<CustomerView>();
  const foreignPackage = await otherOwner.send(
    'POST',
    `/v1/branches/${otherShop.branchIds[0]}/treatment-packages`,
    { ...purchase(), customerId: foreignCustomer.id },
    { 'idempotency-key': randomUUID() },
  );
  expect(foreignPackage.statusCode, foreignPackage.body).toBe(201);
  expect((await checkIn(visit, foreignPackage.json<TreatmentPackageView>().id)).statusCode).toBe(
    422,
  );
  const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));
  expect((await cashier.get(`${base()}/treatment-packages`)).statusCode).toBe(403);
  const manager = api(app, await tokenFor(app, shop.code, 'manager'));
  expect(
    (await manager.get(`/v1/branches/${shop.branchIds[1]}/treatment-packages`)).statusCode,
  ).toBe(403);
  const disabledShop = await provisionShop(platform);
  const disabled = api(app, await tokenFor(app, disabledShop.code, 'owner'));
  expect(
    (await disabled.get(`/v1/branches/${disabledShop.branchIds[0]}/treatment-packages`)).statusCode,
  ).toBe(403);
});

it('returns one session only after four-eyes approval and keeps the decision final', async () => {
  const pkg = await sell();
  const visit = await appointment();
  expect((await checkIn(visit, pkg.id)).statusCode).toBe(201);
  const request = await owner.send('POST', `${base()}/treatment-packages/refunds`, {
    appointmentId: visit.id,
    reason: 'Visit cancelled after check-in',
  });
  expect(request.statusCode, request.body).toBe(201);
  const refundId = request.json<{ id: string }>().id;
  const url = `${base()}/treatment-packages/refunds/${refundId}/decision`;
  expect((await owner.send('POST', url, { status: 'approved' })).statusCode).toBe(403);
  await expect(
    asTenant(
      runtime,
      shop.tenantId,
      "UPDATE treatment_package_refunds SET status = 'approved', decided_by = requested_by, decided_at = now() WHERE id = $1",
      [refundId],
    ),
  ).rejects.toThrow();
  const manager = api(app, await tokenFor(app, shop.code, 'manager'));
  const outcomes = await Promise.all([
    manager.send('POST', url, { status: 'approved' }),
    manager.send('POST', url, { status: 'approved' }),
  ]);
  expect(outcomes.map((response) => response.statusCode).sort()).toEqual([201, 409]);
  const list = (await owner.get(`${base()}/treatment-packages`)).json();
  expect(
    list.packages.find((row: TreatmentPackageView) => row.id === pkg.id).sessionsRemaining,
  ).toBe(1);
  expect(
    (
      await owner.send('POST', `${base()}/treatment-packages/refunds`, {
        appointmentId: visit.id,
        reason: 'Another request for the same session',
      })
    ).statusCode,
  ).toBe(409);
  await expect(
    asTenant(runtime, shop.tenantId, 'DELETE FROM treatment_package_uses WHERE package_id = $1', [
      pkg.id,
    ]),
  ).rejects.toThrow(/permission denied/);
  const refunds = (await owner.get(`${base()}/treatment-packages/refunds`)).json();
  expect(refunds.refunds.find((row: { id: string }) => row.id === refundId)).toMatchObject({
    status: 'approved',
    appointmentId: visit.id,
  });
});
