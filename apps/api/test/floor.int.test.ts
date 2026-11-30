import { randomBytes, randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  FLOOR_LIMITS,
  type AppConfig,
  type BranchAdminView,
  type BranchesOverview,
  type FloorView,
  type QrCodeSheet,
  type RoleView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  PASSWORD,
  api,
  asTenant,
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
let shop: Shop;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform);
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

/** A fresh session (fresh step-up state) for `username`. */
const as = async (username: string, s: Shop = shop) => {
  const token = await tokenFor(app, s.code, username);
  return {
    ...api(app, token),
    delete: (url: string) =>
      app.inject({
        method: 'DELETE',
        url,
        headers: { authorization: `Bearer ${token}` },
        remoteAddress: randomIp(),
      }),
  };
};

const main = () => shop.branchIds[0]!;
const second = () => shop.branchIds[1]!;
const at = (branchId: string, path = 'floor') => `/v1/branches/${branchId}/${path}`;
const guestMenu = (token: string) =>
  app.inject({ method: 'GET', url: `/v1/public/qr/${token}/menu`, remoteAddress: randomIp() });
const tableNamed = (floor: FloorView, name: string) => floor.tables.find((t) => t.name === name)!;

/** SQL as the platform role in the shop's tenant context, committed. */
const asPlatform = <R extends pg.QueryResultRow>(text: string, values: unknown[]) =>
  asTenant<R>(platform, shop.tenantId, text, values);

const auditCount = async (action: string, entityId?: string) =>
  (
    await asPlatform<{ n: number }>(
      'SELECT count(*)::int AS n FROM audit_log WHERE action = $1 AND ($2::text IS NULL OR entity_id = $2::text)',
      [action, entityId ?? null],
    )
  ).rows[0]!.n;

describe('branches (store settings)', () => {
  it('are managed by staff holding branch.manage only', async () => {
    const res = await (await as('owner')).get('/v1/settings/branches');
    expect(res.statusCode).toBe(200);
    const overview = res.json<BranchesOverview>();
    expect(overview.canManage).toBe(true);
    expect(overview.branches.map((b) => [b.name, b.isActive, b.tableCount, b.staffCount])).toEqual([
      ['Main', true, 2, 4],
      ['Second', true, 1, 0],
    ]);
    for (const user of ['manager', 'cashier', 'waiter', 'kitchen'])
      expect((await (await as(user)).get('/v1/settings/branches')).statusCode, user).toBe(403);
  });

  it('adds branches with names unique regardless of case, live for every client', async () => {
    const owner = await as('owner');
    const created = await owner.send('POST', '/v1/settings/branches', {
      name: '  River\u0007side ',
      address: '12 Lê Lợi',
    });
    expect(created.statusCode).toBe(201);
    const riverside = created.json<BranchAdminView>();
    expect(riverside).toMatchObject({
      name: 'Riverside',
      address: '12 Lê Lợi',
      isActive: true,
      tableCount: 0,
      staffCount: 0,
    });
    for (const name of ['riverside', 'MAIN'])
      expect(
        (await owner.send('POST', '/v1/settings/branches', { name })).json(),
        name,
      ).toMatchObject({ status: 409, code: 'branch_name_taken' });

    const config = (await owner.get('/v1/app-config?surface=admin')).json<AppConfig>();
    expect(config.branches.map((b) => b.name)).toContain('Riverside');
    // Store-wide staff cover new branches at once; branch staff do not.
    expect((await owner.get(at(riverside.id))).json()).toEqual({
      branchId: riverside.id,
      areas: [],
      tables: [],
    });
    expect((await (await as('manager')).get(at(riverside.id))).json()).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });
    expect(await auditCount('branch.created', riverside.id)).toBe(1);
  });

  it('renames branches and edits addresses; unchanged values write nothing', async () => {
    const owner = await as('owner');
    const patch = (body: unknown, id = second()) =>
      owner.send('PATCH', `/v1/settings/branches/${id}`, body);
    expect((await patch({ name: 'main' })).json()).toMatchObject({
      status: 409,
      code: 'branch_name_taken',
    });
    expect((await patch({ name: 'Second', address: '5 Hai Bà Trưng' })).json()).toMatchObject({
      name: 'Second',
      address: '5 Hai Bà Trưng',
    });
    expect((await patch({ address: '' })).json()).toMatchObject({ address: null });
    expect((await patch({ name: 'Second' })).statusCode).toBe(200);
    expect((await patch({})).statusCode).toBe(400);
    expect((await patch({ name: 'Ghost' }, randomUUID())).statusCode).toBe(404);
    expect(await auditCount('branch.updated', second())).toBe(2);
  });

  it('closes a branch only after re-authentication, then nothing new starts there', async () => {
    const owner = await as('owner');
    const annex = (
      await owner.send('POST', '/v1/settings/branches', { name: 'Annex' })
    ).json<BranchAdminView>();
    await owner.send('POST', at(annex.id, 'tables'), { areaId: null, names: ['A1'], seats: 2 });
    const token = (await owner.get(at(annex.id, 'qr-codes'))).json<QrCodeSheet>().codes[0]!.token;
    expect((await guestMenu(token)).statusCode).toBe(200);

    const close = (extra: Record<string, unknown> = {}) =>
      owner.send('PATCH', `/v1/settings/branches/${annex.id}`, { isActive: false, ...extra });
    expect((await close()).json()).toMatchObject({ status: 403, code: 'reauth_required' });
    expect((await close({ currentPassword: 'wrong-Passw0rd!' })).json()).toMatchObject({
      status: 403,
      code: 'reauth_required',
    });
    expect((await close({ currentPassword: PASSWORD })).json()).toMatchObject({
      isActive: false,
    });

    // Out of everyone's scope and off the guest page, still listed to reopen it.
    expect((await owner.get(at(annex.id))).json()).toMatchObject({ code: 'branch_forbidden' });
    expect((await guestMenu(token)).statusCode).toBe(404);
    const config = (await owner.get('/v1/app-config?surface=admin')).json<AppConfig>();
    expect(config.branches.map((b) => b.id)).not.toContain(annex.id);
    const listed = (await owner.get('/v1/settings/branches')).json<BranchesOverview>();
    expect(listed.branches.at(-1)).toMatchObject({ id: annex.id, isActive: false });
    // Whatever the code path, the database starts nothing there.
    await expect(
      asPlatform(
        'INSERT INTO shifts (tenant_id, branch_id, opened_by, opening_cash_vnd) VALUES ($1, $2, $3, 0)',
        [shop.tenantId, annex.id, shop.userIds.owner],
      ),
    ).rejects.toMatchObject({ code: 'FN409' });

    // Reopening needs no password, and the printed codes work again.
    const reopened = await (
      await as('owner')
    ).send('PATCH', `/v1/settings/branches/${annex.id}`, { isActive: true });
    expect(reopened.json()).toMatchObject({ isActive: true, tableCount: 1 });
    expect((await guestMenu(token)).statusCode).toBe(200);
  });

  it('keeps busy branches and the last open branch open', async () => {
    const owner = await as('owner');
    const order = await owner.send(
      'POST',
      at(second(), 'orders'),
      { tableId: shop.tableIds.P1, items: [{ productId: shop.productIds.Latte, quantity: 1 }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(order.statusCode).toBe(201);
    const busy = await owner.send('PATCH', `/v1/settings/branches/${second()}`, {
      isActive: false,
      currentPassword: PASSWORD,
    });
    expect(busy.json()).toMatchObject({ status: 409, code: 'branch_busy' });

    const solo = await provisionShop(platform, {
      branches: ['Solo'],
      tables: [{ branch: 0, area: 'Hall', names: ['T1'] }],
    });
    const last = await (
      await as('owner', solo)
    ).send('PATCH', `/v1/settings/branches/${solo.branchIds[0]}`, {
      isActive: false,
      currentPassword: PASSWORD,
    });
    expect(last.json()).toMatchObject({ status: 409, code: 'last_branch' });
  });

  it('lets only staff covering every branch change them', async () => {
    const owner = await as('owner');
    const role = (
      await owner.send('POST', '/v1/roles', {
        name: 'Area lead',
        permissions: ['branch.manage'],
        currentPassword: PASSWORD,
      })
    ).json<RoleView>();
    const hired = await owner.send('POST', '/v1/staff', {
      username: 'arealead',
      displayName: 'Area lead',
      password: PASSWORD,
      roleIds: [role.id],
      allBranches: false,
      branchIds: [main()],
      currentPassword: PASSWORD,
    });
    expect(hired.statusCode).toBe(201);

    const lead = await as('arealead');
    const overview = (await lead.get('/v1/settings/branches')).json<BranchesOverview>();
    expect(overview.canManage).toBe(false);
    expect(overview.branches.map((b) => b.id)).toEqual([main()]);
    expect(
      (await lead.send('POST', '/v1/settings/branches', { name: 'Rogue' })).json(),
    ).toMatchObject({ status: 403, code: 'branch_forbidden' });
    expect(
      (await lead.send('PATCH', `/v1/settings/branches/${main()}`, { name: 'Mine' })).json(),
    ).toMatchObject({ status: 403, code: 'branch_forbidden' });
  });
});

describe('floor plan', () => {
  it('is managed by table.manage holders, in their own branches only', async () => {
    const manager = await as('manager');
    const res = await manager.get(at(main()));
    expect(res.statusCode).toBe(200);
    const floor = res.json<FloorView>();
    expect(floor.areas.map((a) => a.name)).toEqual(['Hall']);
    expect(floor.tables.map((t) => [t.name, t.isActive, t.qrPrintable])).toEqual([
      ['T1', true, true],
      ['T2', true, true],
    ]);
    expect((await manager.get(at(second()))).json()).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });
    expect((await manager.get(at('not-a-uuid'))).statusCode).toBe(404);
    for (const user of ['cashier', 'waiter', 'kitchen'])
      expect((await (await as(user)).get(at(main()))).json(), user).toMatchObject({
        status: 403,
        code: 'forbidden',
      });
  });

  it('adds, renames and removes areas with names unique regardless of case', async () => {
    const manager = await as('manager');
    const created = await manager.send('POST', at(main(), 'areas'), { name: 'Terrace' });
    expect(created.statusCode).toBe(201);
    const [hall, terrace] = created.json<FloorView>().areas;
    expect([hall!.name, terrace!.name]).toEqual(['Hall', 'Terrace']);
    expect(
      (await manager.send('POST', at(main(), 'areas'), { name: 'hall' })).json(),
    ).toMatchObject({ status: 409, code: 'area_name_taken' });
    const rename = (name: string) =>
      manager.send('PATCH', at(main(), `areas/${terrace!.id}`), { name });
    expect((await rename('HALL')).json()).toMatchObject({ status: 409, code: 'area_name_taken' });
    expect((await rename('Rooftop')).json<FloorView>().areas.map((a) => a.name)).toEqual([
      'Hall',
      'Rooftop',
    ]);

    const seated = (
      await manager.send('POST', at(main(), 'tables'), {
        areaId: terrace!.id,
        names: ['R1', 'R2'],
        seats: 2,
      })
    ).json<FloorView>();
    const remove = () => manager.delete(at(main(), `areas/${terrace!.id}`));
    expect((await remove()).json()).toMatchObject({
      status: 409,
      code: 'area_not_empty',
      meta: { tables: 2 },
    });
    const r1 = tableNamed(seated, 'R1');
    const r2 = tableNamed(seated, 'R2');
    await manager.send('PATCH', at(main(), `tables/${r1.id}`), { isActive: false });
    await manager.send('PATCH', at(main(), `tables/${r2.id}`), { areaId: hall!.id });
    const removed = await remove();
    expect(removed.statusCode).toBe(200);
    const after = removed.json<FloorView>();
    expect(after.areas.map((a) => a.name)).toEqual(['Hall']);
    // Inactive tables keep their history and only lose the area.
    expect(tableNamed(after, 'R1')).toMatchObject({ areaId: null, isActive: false });
    expect(after.tables.filter((t) => t.areaId === hall!.id).map((t) => t.name)).toEqual([
      'T1',
      'T2',
      'R2',
    ]);

    const patio = (await (await as('owner')).get(at(second()))).json<FloorView>().areas[0]!;
    expect((await manager.delete(at(main(), `areas/${patio.id}`))).statusCode).toBe(404);
  });

  it('creates numbered tables with their own printable codes and rejects clashes', async () => {
    const manager = await as('manager');
    const hall = (await manager.get(at(main()))).json<FloorView>().areas[0]!;
    const add = (body: Record<string, unknown>) =>
      manager.send('POST', at(main(), 'tables'), { areaId: hall.id, seats: 4, ...body });

    const created = await add({ names: ['T3', 'T10', 'T4'] });
    expect(created.statusCode).toBe(201);
    const floor = created.json<FloorView>();
    for (const name of ['T3', 'T4', 'T10'])
      expect(tableNamed(floor, name), name).toMatchObject({
        areaId: hall.id,
        seats: 4,
        isActive: true,
        status: 'available',
        qrPrintable: true,
      });
    const sheet = (await manager.get(at(main(), 'qr-codes'))).json<QrCodeSheet>();
    const tokens = sheet.codes.map((c) => c.token);
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(
      (await guestMenu(sheet.codes.find((c) => c.tableName === 'T10')!.token)).json(),
    ).toMatchObject({ tableName: 'T10' });

    expect((await add({ names: ['t1', 'T99', 'T2'] })).json()).toMatchObject({
      status: 409,
      code: 'table_name_taken',
      meta: { names: ['t1', 'T2'] },
    });
    expect((await add({ names: ['X', 'x'] })).statusCode).toBe(400);
    expect((await add({ names: ['X'], seats: 0 })).statusCode).toBe(400);
    const patio = (await (await as('owner')).get(at(second()))).json<FloorView>().areas[0]!;
    expect((await add({ names: ['X'], areaId: patio.id })).json()).toMatchObject({
      status: 422,
      errors: [{ path: 'areaId', message: 'area_not_found' }],
    });
    expect(await auditCount('table.created')).toBeGreaterThanOrEqual(2);
  });

  it('caps the tables of a branch', async () => {
    const owner = await as('owner');
    const court = (
      await owner.send('POST', '/v1/settings/branches', { name: 'Food court' })
    ).json<BranchAdminView>();
    const names = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => `F${from + i}`);
    const per = FLOOR_LIMITS.tablesPerRequest;
    for (let i = 0; i < FLOOR_LIMITS.tablesPerBranch / per; i++) {
      const res = await owner.send('POST', at(court.id, 'tables'), {
        areaId: null,
        names: names(i * per + 1, per),
        seats: 4,
      });
      expect(res.statusCode).toBe(201);
    }
    const extra = await owner.send('POST', at(court.id, 'tables'), {
      areaId: null,
      names: ['Extra'],
      seats: 4,
    });
    expect(extra.json()).toMatchObject({
      status: 409,
      code: 'limit_reached',
      meta: { limit: FLOOR_LIMITS.tablesPerBranch },
    });
    const tooMany = await owner.send('POST', at(court.id, 'tables'), {
      areaId: null,
      names: names(1000, per + 1),
      seats: 4,
    });
    expect(tooMany.statusCode).toBe(400);
  });

  it('reorders areas and tables of the branch only', async () => {
    const manager = await as('manager');
    const order = (body: unknown) => manager.send('PUT', at(main(), 'floor/order'), body);
    const withGarden = (
      await manager.send('POST', at(main(), 'areas'), { name: 'Garden' })
    ).json<FloorView>();
    const reversed = withGarden.areas.map((a) => a.id).reverse();
    expect((await order({ areaIds: reversed })).json<FloorView>().areas.map((a) => a.id)).toEqual(
      reversed,
    );

    const { T1, T2, P1 } = shop.tableIds;
    const swapped = (await order({ tableIds: [T2, T1] })).json<FloorView>();
    expect(swapped.tables.filter((t) => t.id === T1 || t.id === T2).map((t) => t.name)).toEqual([
      'T2',
      'T1',
    ]);
    expect((await order({ tableIds: [T1, P1] })).json()).toMatchObject({
      status: 422,
      errors: [{ path: 'tableIds', message: 'unknown_id' }],
    });
    expect((await order({ tableIds: [T1, T1] })).statusCode).toBe(400);
    expect((await order({})).statusCode).toBe(400);
  });

  it('keeps tables with seated guests open', async () => {
    const waiter = await as('waiter');
    const order = await waiter.send(
      'POST',
      at(main(), 'orders'),
      { tableId: shop.tableIds.T1, items: [{ productId: shop.productIds.Espresso, quantity: 1 }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(order.statusCode).toBe(201);

    const manager = await as('manager');
    const edit = (body: unknown) =>
      manager.send('PATCH', at(main(), `tables/${shop.tableIds.T1}`), body);
    expect((await edit({ isActive: false })).json()).toMatchObject({
      status: 409,
      code: 'table_busy',
    });
    expect(tableNamed((await edit({ seats: 6 })).json<FloorView>(), 'T1')).toMatchObject({
      seats: 6,
      status: 'occupied',
      isActive: true,
    });
    expect((await edit({ name: 't2' })).json()).toMatchObject({
      status: 409,
      code: 'table_name_taken',
    });
  });
});

describe('table QR codes', () => {
  it('exports the current codes for printing: audited and never cached', async () => {
    const manager = await as('manager');
    const res = await manager.get(at(main(), 'qr-codes'));
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const sheet = res.json<QrCodeSheet>();
    expect(sheet).toMatchObject({ branchId: main(), branchName: 'Main', missing: [] });
    expect(sheet.codes.find((c) => c.tableId === shop.tableIds.T2)).toEqual({
      tableId: shop.tableIds.T2,
      tableName: 'T2',
      areaName: 'Hall',
      token: shop.qrTokens.T2,
    });
    // Inactive tables are not printed.
    expect(sheet.codes.map((c) => c.tableName)).not.toContain('R1');

    const before = await auditCount('table.qr_exported', shop.tableIds.T1);
    const one = await manager.get(at(main(), `qr-codes?tableId=${shop.tableIds.T1}`));
    expect(one.json<QrCodeSheet>().codes.map((c) => c.tableName)).toEqual(['T1']);
    expect(await auditCount('table.qr_exported', shop.tableIds.T1)).toBe(before + 1);
    expect((await manager.get(at(main(), `qr-codes?tableId=${shop.tableIds.P1}`))).statusCode).toBe(
      404,
    );
    expect((await manager.get(at(main(), 'qr-codes?tableId=nope'))).statusCode).toBe(400);
  });

  it('lists codes it cannot show instead of printing a wrong one', async () => {
    await asPlatform('UPDATE dining_tables SET qr_token_ciphertext = $2 WHERE id = $1', [
      shop.tableIds.T2,
      randomBytes(60),
    ]);
    const sheet = (await (await as('manager')).get(at(main(), 'qr-codes'))).json<QrCodeSheet>();
    expect(sheet.missing).toEqual([{ tableId: shop.tableIds.T2, tableName: 'T2' }]);
    expect(sheet.codes.map((c) => c.tableId)).not.toContain(shop.tableIds.T2);
  });

  it('replaces codes after re-authentication; printed ones stop working at once', async () => {
    const manager = await as('manager');
    const rotate = (body: Record<string, unknown>) =>
      manager.send('POST', at(main(), 'qr-codes/rotate'), body);
    const { T2, P1 } = shop.tableIds;
    expect((await rotate({ tableIds: [T2] })).json()).toMatchObject({
      status: 403,
      code: 'reauth_required',
    });
    expect((await rotate({ tableIds: [T2, P1], currentPassword: PASSWORD })).json()).toMatchObject({
      status: 422,
      errors: [{ path: 'tableIds', message: 'unknown_id' }],
    });
    expect((await guestMenu(shop.qrTokens.T2!)).statusCode).toBe(200);

    const rotated = await rotate({ tableIds: [T2], currentPassword: PASSWORD });
    expect(rotated.statusCode).toBe(200);
    expect(rotated.json()).toEqual({ rotated: 1 });
    expect((await guestMenu(shop.qrTokens.T2!)).statusCode).toBe(404);
    const sheet = (await manager.get(at(main(), `qr-codes?tableId=${T2}`))).json<QrCodeSheet>();
    expect(sheet.missing).toEqual([]);
    const fresh = sheet.codes[0]!.token;
    expect(fresh).not.toBe(shop.qrTokens.T2);
    expect((await guestMenu(fresh)).json()).toMatchObject({ tableName: 'T2' });
    expect(await auditCount('table.qr_rotated', T2)).toBe(1);
  });

  it('follows the QR ordering module', async () => {
    const owner = await as('owner');
    const toggle = (enabled: boolean) =>
      owner.send('PATCH', '/v1/settings/modules/qr_ordering', { enabled });
    expect((await toggle(false)).statusCode).toBe(200);
    try {
      const manager = await as('manager');
      expect((await manager.get(at(main(), 'qr-codes'))).json()).toMatchObject({
        status: 403,
        code: 'module_disabled',
      });
      expect(
        (
          await manager.send('POST', at(main(), 'qr-codes/rotate'), {
            tableIds: [shop.tableIds.T1],
          })
        ).json(),
      ).toMatchObject({ code: 'module_disabled' });
      // The floor plan itself belongs to the tables module.
      expect((await manager.get(at(main()))).statusCode).toBe(200);
    } finally {
      await toggle(true);
    }
  });
});
