import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  LOCALES,
  PERMISSIONS,
  SYSTEM_ROLE_KEYS,
  type CreateRoleRequest,
  type PermissionKey,
  type RoleView,
  type RolesOverview,
  type UpdateRoleRequest,
} from '@fnb/contracts';
import { FLAT_MESSAGES, foldForMatching } from '@fnb/i18n';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { NEEDS_STEP_UP, StepUpService } from '../auth/step-up.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { canChangeRoleHolders, holdsAll, type StaffActor } from './staff-policy.js';
import {
  actorOf,
  compareRoles,
  loadRoles,
  loadStaff,
  lockStaff,
  type RoleRecord,
  type StaffRecord,
} from './staff.queries.js';

const KEY_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const isSensitive = (p: PermissionKey) => PERMISSIONS[p].sensitive;
const nameKey = (name: string) => foldForMatching(name).replace(/\s+/g, ' ').trim();

/** Built-in role labels in every language, so a custom role cannot pose as one. */
const SYSTEM_ROLE_LABELS = new Set(
  LOCALES.flatMap((locale) =>
    SYSTEM_ROLE_KEYS.flatMap((key) => {
      const label = FLAT_MESSAGES[locale].get(`roles.${key}`);
      return label ? [nameKey(label)] : [];
    }),
  ),
);

function randomRoleKey(): string {
  let suffix = '';
  for (let i = 0; i < 12; i += 1) suffix += KEY_ALPHABET[randomInt(KEY_ALPHABET.length)];
  return `custom_${suffix}`;
}

/**
 * Custom roles. System roles are platform-managed templates (read-only here
 * and in the database, migration 0006); tenants duplicate them to customise.
 * Nobody can create, edit or delete a role holding permissions they lack.
 */
@Injectable()
export class RolesService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly stepUp: StepUpService,
    private readonly realtime: RealtimeService,
  ) {}

  list(principal: Principal): Promise<RolesOverview> {
    return this.db.withTenant(contextOf(principal), async (trx) => ({
      roles: await this.views(trx, principal),
      grantablePermissions: [...principal.grantedPermissions].sort(),
    }));
  }

  async create(
    principal: Principal,
    input: CreateRoleRequest,
    meta: ClientMeta,
  ): Promise<RoleView> {
    const actor = actorOf(principal);
    const permissions = [...new Set(input.permissions)].sort();
    const roleId = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(contextOf(principal), async (trx) => {
        await lockStaff(trx);
        if (!holdsAll(actor, permissions)) throw ApiError.forbidden('role_not_assignable');
        assertNameFree(await loadRoles(trx), input.name);
        if (!steppedUp && permissions.some(isSensitive)) return NEEDS_STEP_UP;

        const key = randomRoleKey();
        const role = await trx
          .insertInto('roles')
          .values({ tenant_id: principal.tenantId, key, name: input.name, is_system: false })
          .returning('id')
          .executeTakeFirstOrThrow();
        await insertPermissions(trx, principal.tenantId, role.id, permissions);
        await this.audit.record(trx, principal.tenantId, {
          action: 'role.created',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'role',
          entityId: role.id,
          data: { key, name: input.name, permissions },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return role.id;
      }),
    );
    return this.view(principal, roleId);
  }

  async update(
    principal: Principal,
    roleId: string,
    input: UpdateRoleRequest,
    meta: ClientMeta,
  ): Promise<RoleView> {
    const actor = actorOf(principal);
    const members = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(contextOf(principal), async (trx) => {
        await lockStaff(trx);
        const roles = await loadRoles(trx);
        const role = editableRole(roles, roleId, actor);
        const next = input.permissions ? [...new Set(input.permissions)].sort() : role.permissions;
        if (!holdsAll(actor, next)) throw ApiError.forbidden('role_not_assignable');
        const name = input.name ?? role.name;
        if (nameKey(name) !== nameKey(role.name)) assertNameFree(roles, name);

        const added = next.filter((p) => !role.permissions.includes(p));
        const removed = role.permissions.filter((p) => !next.includes(p));
        if (
          (added.length > 0 || removed.length > 0) &&
          !canChangeRoleHolders(actor, holdersOf(await loadStaff(trx, roles), roleId))
        )
          throw ApiError.forbidden('role_holders_out_of_reach');
        if (!steppedUp && added.some(isSensitive)) return NEEDS_STEP_UP;
        if (name === role.name && added.length === 0 && removed.length === 0) return [];

        if (name !== role.name)
          await trx.updateTable('roles').set({ name }).where('id', '=', roleId).execute();
        if (removed.length > 0)
          await trx
            .deleteFrom('role_permissions')
            .where('role_id', '=', roleId)
            .where('permission', 'in', removed)
            .execute();
        await insertPermissions(trx, principal.tenantId, roleId, added);
        await this.audit.record(trx, principal.tenantId, {
          action: 'role.updated',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'role',
          entityId: roleId,
          data: {
            key: role.key,
            ...(name === role.name ? {} : { name: { from: role.name, to: name } }),
            added,
            removed,
          },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        if (added.length === 0 && removed.length === 0) return [];
        const rows = await trx
          .selectFrom('user_roles')
          .select('user_id')
          .where('role_id', '=', roleId)
          .execute();
        return rows.map((r) => r.user_id);
      }),
    );
    // Members' permissions changed: their apps reload navigation and rooms.
    this.realtime.refreshUsers(principal.tenantId, members);
    return this.view(principal, roleId);
  }

  async remove(principal: Principal, roleId: string, meta: ClientMeta): Promise<void> {
    const actor = actorOf(principal);
    await this.db.withTenant(contextOf(principal), async (trx) => {
      await lockStaff(trx);
      const role = editableRole(await loadRoles(trx), roleId, actor);
      const assigned = await trx
        .selectFrom('user_roles')
        .select('user_id')
        .where('role_id', '=', roleId)
        .limit(1)
        .executeTakeFirst();
      if (assigned) throw ApiError.conflict('role_in_use');
      await trx.deleteFrom('roles').where('id', '=', roleId).execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'role.deleted',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'role',
        entityId: roleId,
        data: { key: role.key, name: role.name, permissions: role.permissions },
        ip: meta.ip,
        requestId: meta.requestId,
      });
    });
  }

  private async view(principal: Principal, roleId: string): Promise<RoleView> {
    const views = await this.db.withTenant(contextOf(principal), (trx) =>
      this.views(trx, principal),
    );
    const view = views.find((r) => r.id === roleId);
    if (!view) throw ApiError.notFound();
    return view;
  }

  private async views(trx: Tx, principal: Principal): Promise<RoleView[]> {
    const actor = actorOf(principal);
    const roleMap = await loadRoles(trx);
    const staff = await loadStaff(trx, roleMap);
    const canManageRoles = principal.permissions.has('role.manage');
    return [...roleMap.values()].sort(compareRoles).map((role) => {
      const holders = holdersOf(staff, role.id);
      const withinOwnRights = holdsAll(actor, role.permissions);
      const holdersInReach = canChangeRoleHolders(actor, holders);
      return {
        id: role.id,
        key: role.key,
        name: role.name,
        isSystem: role.isSystem,
        permissions: role.permissions,
        memberCount: holders.length,
        assignable: withinOwnRights,
        holdersInReach,
        editable: !role.isSystem && canManageRoles && withinOwnRights && holdersInReach,
      };
    });
  }
}

function holdersOf(staff: readonly StaffRecord[], roleId: string): StaffRecord[] {
  return staff.filter((s) => s.roles.some((r) => r.id === roleId));
}

/** A custom role the actor may change: system roles are read-only, stronger roles off-limits. */
function editableRole(
  roles: ReadonlyMap<string, RoleRecord>,
  roleId: string,
  actor: StaffActor,
): RoleRecord {
  const role = roles.get(roleId);
  if (!role) throw ApiError.notFound();
  if (role.isSystem) throw ApiError.conflict('role_read_only');
  if (!holdsAll(actor, role.permissions)) throw ApiError.forbidden('role_not_assignable');
  return role;
}

function assertNameFree(roles: ReadonlyMap<string, RoleRecord>, name: string): void {
  const wanted = nameKey(name);
  const taken =
    SYSTEM_ROLE_LABELS.has(wanted) || [...roles.values()].some((r) => nameKey(r.name) === wanted);
  if (taken) throw ApiError.conflict('role_name_taken');
}

async function insertPermissions(
  trx: Tx,
  tenantId: string,
  roleId: string,
  permissions: readonly PermissionKey[],
): Promise<void> {
  if (permissions.length === 0) return;
  await trx
    .insertInto('role_permissions')
    .values(permissions.map((permission) => ({ tenant_id: tenantId, role_id: roleId, permission })))
    .execute();
}
