import {
  SYSTEM_ROLE_KEYS,
  isPermissionKey,
  type PermissionKey,
  type RoleSummary,
  type StaffStatus,
} from '@fnb/contracts';
import { sql } from 'kysely';
import type { Principal } from '../../common/security/principal.js';
import type { Tx } from '../../infra/database/database.js';
import type { StaffActor, StaffTarget } from './staff-policy.js';

export interface RoleRecord extends RoleSummary {
  readonly permissions: PermissionKey[];
}

export interface StaffRecord extends StaffTarget {
  readonly username: string;
  readonly displayName: string;
  readonly status: StaffStatus;
  readonly createdAt: Date;
  readonly roles: readonly RoleRecord[];
}

export function actorOf(principal: Principal): StaffActor {
  return {
    userId: principal.userId,
    grantedPermissions: principal.grantedPermissions,
    branchScope: principal.branchScope,
  };
}

/** System roles first (in their canonical order), then custom roles by name. */
export function compareRoles(a: RoleSummary, b: RoleSummary): number {
  const rank = (r: RoleSummary) =>
    r.isSystem ? SYSTEM_ROLE_KEYS.indexOf(r.key as never) : SYSTEM_ROLE_KEYS.length;
  return rank(a) - rank(b) || a.name.localeCompare(b.name, 'vi');
}

export async function loadRoles(trx: Tx): Promise<Map<string, RoleRecord>> {
  const rows = await trx
    .selectFrom('roles as r')
    .leftJoin('role_permissions as rp', (j) =>
      j.onRef('rp.tenant_id', '=', 'r.tenant_id').onRef('rp.role_id', '=', 'r.id'),
    )
    .select(['r.id', 'r.key', 'r.name', 'r.is_system', 'rp.permission'])
    .execute();
  const roles = new Map<string, RoleRecord>();
  for (const row of rows) {
    let role = roles.get(row.id);
    if (!role) {
      role = { id: row.id, key: row.key, name: row.name, isSystem: row.is_system, permissions: [] };
      roles.set(row.id, role);
    }
    // Keys retired from the catalog grant nothing.
    if (row.permission && isPermissionKey(row.permission)) role.permissions.push(row.permission);
  }
  for (const role of roles.values()) role.permissions.sort();
  return roles;
}

/** Every staff account (or one), with roles, effective grants and branches. */
export async function loadStaff(
  trx: Tx,
  roles: ReadonlyMap<string, RoleRecord>,
  userId?: string,
): Promise<StaffRecord[]> {
  let users = trx
    .selectFrom('users')
    .select(['id', 'username', 'display_name', 'status', 'all_branches', 'created_at'])
    .orderBy('display_name')
    .orderBy('username');
  let assignments = trx.selectFrom('user_roles').select(['user_id', 'role_id']);
  let branches = trx.selectFrom('user_branches').select(['user_id', 'branch_id']);
  if (userId !== undefined) {
    users = users.where('id', '=', userId);
    assignments = assignments.where('user_id', '=', userId);
    branches = branches.where('user_id', '=', userId);
  }
  const [userRows, roleRows, branchRows] = [
    await users.execute(),
    await assignments.execute(),
    await branches.execute(),
  ];

  const rolesOf = new Map<string, RoleRecord[]>();
  for (const { user_id, role_id } of roleRows) {
    const role = roles.get(role_id);
    if (role) rolesOf.set(user_id, [...(rolesOf.get(user_id) ?? []), role]);
  }
  const branchesOf = new Map<string, string[]>();
  for (const { user_id, branch_id } of branchRows) {
    branchesOf.set(user_id, [...(branchesOf.get(user_id) ?? []), branch_id]);
  }

  return userRows.map((u) => {
    const userRoles = (rolesOf.get(u.id) ?? []).sort(compareRoles);
    return {
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      status: u.status === 'active' ? 'active' : 'disabled',
      createdAt: u.created_at,
      allBranches: u.all_branches,
      branchIds: u.all_branches ? [] : (branchesOf.get(u.id) ?? []).sort(),
      roles: userRoles,
      grantedPermissions: new Set(userRoles.flatMap((r) => r.permissions)),
    };
  });
}

/** Serialises staff and role changes of one tenant (owner-count invariant, role edits). */
export async function lockStaff(trx: Tx): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('tenant-staff:' || current_setting('app.tenant_id')))`.execute(
    trx,
  );
}

/** Active accounts holding the system owner role. */
export async function countActiveOwners(trx: Tx): Promise<number> {
  const row = await trx
    .selectFrom('users as u')
    .innerJoin('user_roles as ur', (j) =>
      j.onRef('ur.tenant_id', '=', 'u.tenant_id').onRef('ur.user_id', '=', 'u.id'),
    )
    .innerJoin('roles as r', (j) =>
      j.onRef('r.tenant_id', '=', 'ur.tenant_id').onRef('r.id', '=', 'ur.role_id'),
    )
    .select((eb) => eb.fn.count<number>('u.id').distinct().as('owners'))
    .where('u.status', '=', 'active')
    .where('r.is_system', '=', true)
    .where('r.key', '=', 'owner')
    .executeTakeFirstOrThrow();
  return Number(row.owners);
}

export async function revokeSessions(
  trx: Tx,
  userId: string,
  reason: 'admin' | 'password_changed',
): Promise<void> {
  await trx
    .updateTable('auth_sessions')
    .set({ revoked_at: new Date(), revoke_reason: reason })
    .where('user_id', '=', userId)
    .where('revoked_at', 'is', null)
    .execute();
}
