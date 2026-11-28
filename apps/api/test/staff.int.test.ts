import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { RoleView, RolesOverview, StaffMemberView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  PASSWORD,
  api,
  login,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let shop: Shop;
let roles: Record<string, RoleView>;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform);
  const owner = await tokenFor(app, shop.code, 'owner');
  const res = await api(app, owner).get('/v1/roles');
  roles = Object.fromEntries(res.json<RolesOverview>().roles.map((r) => [r.key, r]));
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

const as = async (username: string) => api(app, await tokenFor(app, shop.code, username));
const newStaff = (username: string, roleKey: string, extra: Record<string, unknown> = {}) => ({
  username,
  displayName: `Staff ${username}`,
  password: PASSWORD,
  roleIds: [roles[roleKey]!.id],
  allBranches: false,
  branchIds: [shop.branchIds[0]],
  ...extra,
});

describe('staff directory', () => {
  it('shows branch managers only their branch staff, and never lets anyone manage themselves', async () => {
    const owner = await (await as('owner')).get('/v1/staff');
    expect(owner.statusCode).toBe(200);
    const all = owner.json<StaffMemberView[]>();
    expect(all.map((s) => s.username).sort()).toEqual(
      ['cashier', 'kitchen', 'manager', 'owner', 'waiter'].sort(),
    );
    expect(all.find((s) => s.username === 'owner')).toMatchObject({
      isSelf: true,
      manageable: false,
    });
    expect(all.find((s) => s.username === 'manager')).toMatchObject({ manageable: true });

    const manager = (await (await as('manager')).get('/v1/staff')).json<StaffMemberView[]>();
    expect(manager.map((s) => s.username)).not.toContain('owner');
    expect(manager.find((s) => s.username === 'cashier')).toMatchObject({ manageable: true });

    expect((await (await as('cashier')).get('/v1/staff')).statusCode).toBe(403);
  });

  it('lets a manager add staff within their own rights and branches only', async () => {
    const manager = await as('manager');
    const created = await manager.send('POST', '/v1/staff', newStaff('waiter2', 'waiter'));
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      username: 'waiter2',
      status: 'active',
      roles: [{ key: 'waiter', isSystem: true }],
      branchIds: [shop.branchIds[0]],
      manageable: true,
    });
    expect((await login(app, shop.code, 'waiter2')).status).toBe(200);

    const duplicate = await manager.send('POST', '/v1/staff', newStaff('WAITER2', 'waiter'));
    expect(duplicate.json()).toMatchObject({ status: 409, code: 'username_taken' });

    const escalate = await manager.send('POST', '/v1/staff', newStaff('boss', 'owner'));
    expect(escalate.json()).toMatchObject({ status: 403, code: 'role_not_assignable' });

    for (const scope of [
      { branchIds: [shop.branchIds[1]] },
      { allBranches: true, branchIds: [] },
    ]) {
      const res = await manager.send('POST', '/v1/staff', newStaff('elsewhere', 'waiter', scope));
      expect(res.json()).toMatchObject({ status: 403, code: 'branch_forbidden' });
    }
  });

  it('asks for the password again before granting sensitive permissions', async () => {
    const manager = await as('manager');
    const body = newStaff('cashier2', 'cashier'); // cash vouchers, e-invoices: sensitive
    const missing = await manager.send('POST', '/v1/staff', body);
    expect(missing.json()).toMatchObject({ status: 403, code: 'reauth_required' });
    const wrong = await manager.send('POST', '/v1/staff', { ...body, currentPassword: 'nope' });
    expect(wrong.json()).toMatchObject({ status: 403, code: 'reauth_required' });

    const ok = await manager.send('POST', '/v1/staff', { ...body, currentPassword: PASSWORD });
    expect(ok.statusCode).toBe(201);
    // Re-authentication unlocks a short window for the same session only.
    const next = await manager.send('POST', '/v1/staff', newStaff('cashier3', 'cashier'));
    expect(next.statusCode).toBe(201);
    const otherSession = await (
      await as('manager')
    ).send('POST', '/v1/staff', newStaff('cashier4', 'cashier'));
    expect(otherSession.json()).toMatchObject({ code: 'reauth_required' });
  });

  it('hides accounts outside the manager’s view and protects stronger ones', async () => {
    const manager = await as('manager');
    const ownerEdit = await manager.send('PATCH', `/v1/staff/${shop.userIds.owner}`, {
      displayName: 'Hacked',
    });
    expect(ownerEdit.statusCode).toBe(404);
    const self = await manager.send('PATCH', `/v1/staff/${shop.userIds.manager}`, {
      displayName: 'Me',
    });
    expect(self.statusCode).toBe(403);
    const reset = await manager.send('POST', `/v1/staff/${shop.userIds.owner}/password`, {
      password: 'taken-over-Passw0rd',
      currentPassword: PASSWORD,
    });
    expect(reset.statusCode).toBe(404);
  });

  it('signs a disabled account out at once and re-enables it with all its rights', async () => {
    const waiter = await tokenFor(app, shop.code, 'waiter');
    expect((await api(app, waiter).get('/v1/auth/me')).statusCode).toBe(200);

    const manager = await as('manager');
    const disabled = await manager.send('PATCH', `/v1/staff/${shop.userIds.waiter}`, {
      status: 'disabled',
    });
    expect(disabled.json()).toMatchObject({ status: 'disabled' });
    expect((await api(app, waiter).get('/v1/auth/me')).statusCode).toBe(401);
    expect((await login(app, shop.code, 'waiter')).status).toBe(401);

    const enabled = await manager.send('PATCH', `/v1/staff/${shop.userIds.waiter}`, {
      status: 'active',
    });
    expect(enabled.json()).toMatchObject({ status: 'active' });
    expect((await login(app, shop.code, 'waiter')).status).toBe(200);
  });

  it('resets a password only after re-authentication and ends the old sessions', async () => {
    const kitchen = await tokenFor(app, shop.code, 'kitchen');
    const manager = await as('manager');
    const url = `/v1/staff/${shop.userIds.kitchen}/password`;
    const body = { password: 'brand-new-Passw0rd' };
    expect((await manager.send('POST', url, body)).json()).toMatchObject({
      code: 'reauth_required',
    });
    const done = await manager.send('POST', url, { ...body, currentPassword: PASSWORD });
    expect(done.statusCode).toBe(204);
    expect((await api(app, kitchen).get('/v1/auth/me')).statusCode).toBe(401);
    expect((await login(app, shop.code, 'kitchen')).status).toBe(401);
    expect((await login(app, shop.code, 'kitchen', 'brand-new-Passw0rd')).status).toBe(200);
  });

  it('applies role and branch changes on the very next request', async () => {
    const cashier = await tokenFor(app, shop.code, 'cashier');
    const before = await api(app, cashier).get('/v1/app-config?surface=pos');
    expect(before.json<{ permissions: string[] }>().permissions).toContain('payment.collect');

    const owner = await as('owner');
    const res = await owner.send('PATCH', `/v1/staff/${shop.userIds.cashier}`, {
      roleIds: [roles.kitchen!.id],
      allBranches: false,
      branchIds: [shop.branchIds[1]],
    });
    expect(res.json()).toMatchObject({
      roles: [{ key: 'kitchen' }],
      branchIds: [shop.branchIds[1]],
    });
    const after = await api(app, cashier).get('/v1/app-config?surface=pos');
    expect(after.json<{ permissions: string[] }>().permissions).not.toContain('payment.collect');
    const oldBranch = await api(app, cashier).get(`/v1/branches/${shop.branchIds[0]}/menu`);
    expect(oldBranch.json()).toMatchObject({ code: 'branch_forbidden' });
    const newBranch = await api(app, cashier).get(`/v1/branches/${shop.branchIds[1]}/menu`);
    expect(newBranch.statusCode).toBe(200);
  });
});

describe('custom roles', () => {
  it('keeps role editing to role managers and system roles read-only', async () => {
    const manager = await as('manager');
    const overview = (await manager.get('/v1/roles')).json<RolesOverview>();
    expect(overview.grantablePermissions).toContain('staff.manage');
    expect(overview.grantablePermissions).not.toContain('settings.manage');
    const list = overview.roles;
    expect(list.slice(0, 5).map((r) => r.key)).toEqual([
      'owner',
      'manager',
      'cashier',
      'waiter',
      'kitchen',
    ]);
    expect(list.find((r) => r.key === 'owner')).toMatchObject({
      assignable: false,
      editable: false,
    });
    expect(list.find((r) => r.key === 'waiter')).toMatchObject({
      assignable: true,
      editable: false,
    });
    expect(
      (await manager.send('POST', '/v1/roles', { name: 'X', permissions: [] })).statusCode,
    ).toBe(403);
    expect((await (await as('waiter')).get('/v1/roles')).statusCode).toBe(403);

    const owner = await as('owner');
    const patch = await owner.send('PATCH', `/v1/roles/${roles.manager!.id}`, { name: 'Boss' });
    expect(patch.json()).toMatchObject({ status: 409, code: 'role_read_only' });
    const del = await app.inject({
      method: 'DELETE',
      url: `/v1/roles/${roles.owner!.id}`,
      headers: { authorization: `Bearer ${await tokenFor(app, shop.code, 'owner')}` },
    });
    expect(del.json()).toMatchObject({ status: 409, code: 'role_read_only' });
  });

  it('creates, edits and deletes a custom role with unique, unambiguous names', async () => {
    const ownerToken = await tokenFor(app, shop.code, 'owner');
    const owner = api(app, ownerToken);
    const created = await owner.send('POST', '/v1/roles', {
      name: 'Pha chế',
      permissions: ['menu.view', 'kitchen.view', 'kitchen.update_status'],
    });
    expect(created.statusCode).toBe(201);
    const role = created.json<RoleView>();
    expect(role).toMatchObject({ isSystem: false, editable: true, memberCount: 0 });
    expect(role.key).toMatch(/^custom_[a-z0-9]{12}$/);

    for (const name of ['PHA CHE', 'Quản lý', 'manager']) {
      const clash = await owner.send('POST', '/v1/roles', { name, permissions: [] });
      expect(clash.json()).toMatchObject({ status: 409, code: 'role_name_taken' });
    }

    const sensitive = await owner.send('PATCH', `/v1/roles/${role.id}`, {
      permissions: [...role.permissions, 'order.void_item'],
    });
    expect(sensitive.json()).toMatchObject({ code: 'reauth_required' });
    const edited = await owner.send('PATCH', `/v1/roles/${role.id}`, {
      name: 'Pha chế ca tối',
      permissions: [...role.permissions, 'order.void_item'],
      currentPassword: PASSWORD,
    });
    expect(edited.json()).toMatchObject({ name: 'Pha chế ca tối' });
    expect(edited.json<RoleView>().permissions).toContain('order.void_item');

    await owner.send('PATCH', `/v1/staff/${shop.userIds.manager}`, {
      roleIds: [roles.manager!.id, role.id],
    });
    const remove = () =>
      app.inject({
        method: 'DELETE',
        url: `/v1/roles/${role.id}`,
        headers: { authorization: `Bearer ${ownerToken}` },
      });
    expect((await remove()).json()).toMatchObject({ status: 409, code: 'role_in_use' });
    await owner.send('PATCH', `/v1/staff/${shop.userIds.manager}`, {
      roleIds: [roles.manager!.id],
    });
    expect((await remove()).statusCode).toBe(204);
  });

  it('never lets a role manager create or edit a role stronger than themselves', async () => {
    const owner = await as('owner');
    // A "staff admin" may manage staff and roles but not shop settings.
    const admin = (
      await owner.send('POST', '/v1/roles', {
        name: 'Staff admin',
        permissions: ['staff.manage', 'role.manage', 'menu.view'],
        currentPassword: PASSWORD,
      })
    ).json<RoleView>();
    const user = await owner.send('POST', '/v1/staff', {
      ...newStaff('staffadmin', 'waiter'),
      roleIds: [admin.id],
      allBranches: true,
      branchIds: [],
    });
    expect(user.statusCode).toBe(201);

    const staffAdmin = await as('staffadmin');
    const grab = await staffAdmin.send('POST', '/v1/roles', {
      name: 'Escalated',
      permissions: ['settings.manage'],
      currentPassword: PASSWORD,
    });
    expect(grab.json()).toMatchObject({ status: 403, code: 'role_not_assignable' });
    // Its own role is within its rights, but adding a permission it lacks is not.
    const widen = await staffAdmin.send('PATCH', `/v1/roles/${admin.id}`, {
      permissions: ['staff.manage', 'role.manage', 'menu.view', 'settings.manage'],
      currentPassword: PASSWORD,
    });
    expect(widen.json()).toMatchObject({ status: 403, code: 'role_not_assignable' });
    const sneaky = await staffAdmin.send('POST', '/v1/staff', {
      ...newStaff('sneaky', 'manager'),
      allBranches: true,
      branchIds: [],
      currentPassword: PASSWORD,
    });
    expect(sneaky.json()).toMatchObject({ status: 403, code: 'role_not_assignable' });
    // Waiters hold order permissions this admin lacks, so they are out of its reach.
    const stronger = await staffAdmin.send('PATCH', `/v1/staff/${shop.userIds.waiter}`, {
      displayName: 'Renamed',
    });
    expect(stronger.json()).toMatchObject({ status: 403, code: 'forbidden' });
  });

  it('always keeps one active owner', async () => {
    const owner = await as('owner');
    const everything = (
      await owner.send('POST', '/v1/roles', {
        name: 'Co-owner',
        permissions: roles.owner!.permissions,
        currentPassword: PASSWORD,
      })
    ).json<RoleView>();
    const deputy = await owner.send('POST', '/v1/staff', {
      ...newStaff('deputy', 'waiter'),
      roleIds: [everything.id],
      allBranches: true,
      branchIds: [],
    });
    expect(deputy.statusCode).toBe(201);

    const res = await (
      await as('deputy')
    ).send('PATCH', `/v1/staff/${shop.userIds.owner}`, {
      status: 'disabled',
      currentPassword: PASSWORD,
    });
    expect(res.json()).toMatchObject({ status: 409, code: 'last_owner' });
    expect((await login(app, shop.code, 'owner')).status).toBe(200);
  });
});

describe('authority boundaries', () => {
  it('never lets a role edit reach holders outside the editor’s branches or rights', async () => {
    const owner = await as('owner');
    const lead = (
      await owner.send('POST', '/v1/roles', {
        name: 'Shift lead',
        permissions: ['menu.view', 'order.view'],
      })
    ).json<RoleView>();
    const admin = (
      await owner.send('POST', '/v1/roles', {
        name: 'Branch admin',
        permissions: ['staff.manage', 'role.manage', 'menu.view', 'order.view', 'table.view'],
        currentPassword: PASSWORD,
      })
    ).json<RoleView>();
    const holder = (
      await owner.send('POST', '/v1/staff', {
        ...newStaff('p1lead', 'waiter'),
        roleIds: [lead.id],
        branchIds: [shop.branchIds[1]],
      })
    ).json<StaffMemberView>();
    await owner.send('POST', '/v1/staff', {
      ...newStaff('b0admin', 'waiter'),
      roleIds: [admin.id],
    });

    const branchAdmin = await as('b0admin');
    const widen = () =>
      branchAdmin.send('PATCH', `/v1/roles/${lead.id}`, {
        permissions: ['menu.view', 'order.view', 'table.view'],
      });
    expect((await widen()).json()).toMatchObject({
      status: 403,
      code: 'role_holders_out_of_reach',
    });
    const seen = (await branchAdmin.get('/v1/roles')).json<RolesOverview>();
    expect(seen.roles.find((r) => r.id === lead.id)).toMatchObject({
      holdersInReach: false,
      editable: false,
    });

    await owner.send('PATCH', `/v1/staff/${holder.id}`, {
      allBranches: false,
      branchIds: [shop.branchIds[0]],
    });
    expect((await widen()).statusCode).toBe(200);
  });

  it('asks for the password again before widening the branches of a sensitive account', async () => {
    const url = `/v1/staff/${shop.userIds.manager}`;
    const everywhere = { allBranches: true, branchIds: [] };
    const owner = await as('owner');
    expect((await owner.send('PATCH', url, everywhere)).json()).toMatchObject({
      code: 'reauth_required',
    });
    const widened = await owner.send('PATCH', url, { ...everywhere, currentPassword: PASSWORD });
    expect(widened.json()).toMatchObject({ allBranches: true });

    // Narrowing takes rights away: no password needed.
    const narrowed = await (
      await as('owner')
    ).send('PATCH', url, {
      allBranches: false,
      branchIds: [shop.branchIds[0]],
    });
    expect(narrowed.json()).toMatchObject({ allBranches: false, branchIds: [shop.branchIds[0]] });
  });
});

describe('own account', () => {
  it('changes the own password after checking the current one and ends the other sessions', async () => {
    const owner = await as('owner');
    expect(
      (await owner.send('POST', '/v1/staff', newStaff('selfservice', 'waiter'))).statusCode,
    ).toBe(201);
    const [here, elsewhere] = [
      await tokenFor(app, shop.code, 'selfservice'),
      await tokenFor(app, shop.code, 'selfservice'),
    ];
    const change = (body: Record<string, string>) =>
      api(app, here).send('POST', '/v1/auth/password', body);

    expect(
      (
        await change({ currentPassword: 'not-my-password', newPassword: 'another-Passw0rd' })
      ).json(),
    ).toMatchObject({ status: 403, code: 'reauth_required' });
    expect((await change({ currentPassword: PASSWORD, newPassword: PASSWORD })).statusCode).toBe(
      400,
    );
    const done = await change({ currentPassword: PASSWORD, newPassword: 'another-Passw0rd' });
    expect(done.statusCode).toBe(204);

    expect((await api(app, here).get('/v1/auth/me')).statusCode).toBe(200);
    expect((await api(app, elsewhere).get('/v1/auth/me')).statusCode).toBe(401);
    expect((await login(app, shop.code, 'selfservice')).status).toBe(401);
    expect((await login(app, shop.code, 'selfservice', 'another-Passw0rd')).status).toBe(200);
  });
});
