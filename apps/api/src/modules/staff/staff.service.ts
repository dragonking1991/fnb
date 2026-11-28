import { Injectable } from '@nestjs/common';
import {
  PERMISSIONS,
  type CreateStaffRequest,
  type PermissionKey,
  type ResetStaffPasswordRequest,
  type StaffMemberView,
  type UpdateStaffRequest,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { LoginLockout } from '../auth/lockout.service.js';
import { PasswordService } from '../auth/password.service.js';
import { NEEDS_STEP_UP, StepUpService } from '../auth/step-up.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import {
  canManageStaff,
  canSeeStaff,
  holdsAll,
  withinBranchScope,
  type StaffActor,
} from './staff-policy.js';
import {
  actorOf,
  countActiveOwners,
  loadRoles,
  loadStaff,
  lockStaff,
  revokeSessions,
  type RoleRecord,
  type StaffRecord,
} from './staff.queries.js';

const isSensitive = (p: PermissionKey) => PERMISSIONS[p].sensitive;
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  const sorted = [...b].sort();
  return a.length === b.length && [...a].sort().every((id, i) => id === sorted[i]);
}
/** Audit-friendly branch scope (bounded: audit records are capped at 16 KB). */
const scopeOf = (all: boolean, ids: readonly string[]) =>
  all ? { all: true } : { all: false, count: ids.length, ids: ids.slice(0, 50) };

function toView(record: StaffRecord, actor: StaffActor): StaffMemberView {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    status: record.status,
    roles: record.roles.map(({ id, key, name, isSystem }) => ({ id, key, name, isSystem })),
    allBranches: record.allBranches,
    branchIds: record.branchIds,
    createdAt: record.createdAt.toISOString(),
    isSelf: record.id === actor.userId,
    manageable: canManageStaff(actor, record),
  };
}

/**
 * Staff accounts. Accounts are disabled, never deleted (orders, shifts and
 * the audit log keep pointing at them). Every change is bounded by the
 * actor's own rights — see staff-policy.ts.
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
    private readonly lockout: LoginLockout,
    private readonly stepUp: StepUpService,
    private readonly realtime: RealtimeService,
  ) {}

  list(principal: Principal): Promise<StaffMemberView[]> {
    const actor = actorOf(principal);
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const staff = await loadStaff(trx, await loadRoles(trx));
      return staff.filter((s) => canSeeStaff(actor, s)).map((s) => toView(s, actor));
    });
  }

  async create(
    principal: Principal,
    input: CreateStaffRequest,
    meta: ClientMeta,
  ): Promise<StaffMemberView> {
    const actor = actorOf(principal);
    let passwordHash: string | undefined;
    return this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(contextOf(principal), async (trx) => {
        await lockStaff(trx);
        const roles = await loadRoles(trx);
        const chosen = pickRoles(roles, input.roleIds, actor);
        const branchIds = await checkBranches(trx, actor, input.allBranches, input.branchIds);
        if (!steppedUp && chosen.some((r) => r.permissions.some(isSensitive))) return NEEDS_STEP_UP;

        passwordHash ??= await this.passwords.hash(input.password);
        const user = await trx
          .insertInto('users')
          .values({
            tenant_id: principal.tenantId,
            username: input.username,
            display_name: input.displayName,
            password_hash: passwordHash,
            all_branches: input.allBranches,
          })
          .returning('id')
          .executeTakeFirstOrThrow()
          .catch((err: unknown) => {
            if ((err as { code?: string }).code === '23505')
              throw ApiError.conflict('username_taken');
            throw err;
          });
        await setRoles(trx, principal, user.id, chosen);
        await setBranches(trx, principal.tenantId, user.id, branchIds);
        await this.audit.record(trx, principal.tenantId, {
          action: 'staff.created',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'user',
          entityId: user.id,
          data: {
            username: input.username,
            roles: chosen.map((r) => r.key),
            branches: scopeOf(input.allBranches, branchIds),
          },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        const [created] = await loadStaff(trx, roles, user.id);
        return toView(created!, actor);
      }),
    );
  }

  async update(
    principal: Principal,
    userId: string,
    input: UpdateStaffRequest,
    meta: ClientMeta,
  ): Promise<StaffMemberView> {
    const actor = actorOf(principal);
    const result = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(contextOf(principal), async (trx) => {
        await lockStaff(trx);
        const roles = await loadRoles(trx);
        const before = await manageableTarget(trx, roles, actor, userId);

        const nextRoles = input.roleIds ? pickRoles(roles, input.roleIds, actor) : before.roles;
        let allBranches = before.allBranches;
        let branchIds = before.branchIds;
        if (input.allBranches !== undefined && input.branchIds !== undefined) {
          branchIds = await checkBranches(trx, actor, input.allBranches, input.branchIds);
          allBranches = input.allBranches;
        }
        const displayName = input.displayName ?? before.displayName;
        const status = input.status ?? before.status;

        // Re-enabling an account hands all of its permissions back, and a wider
        // branch scope extends all of them to new branches: both are grants.
        const reactivated = before.status === 'disabled' && status === 'active';
        const widened =
          (allBranches && !before.allBranches) ||
          (!allBranches &&
            !before.allBranches &&
            branchIds.some((id) => !before.branchIds.includes(id)));
        const gained = nextRoles
          .flatMap((r) => r.permissions)
          .filter((p) => reactivated || widened || !before.grantedPermissions.has(p));
        if (!steppedUp && gained.some(isSensitive)) return NEEDS_STEP_UP;

        const rolesChanged = !sameIds(
          before.roles.map((r) => r.id),
          nextRoles.map((r) => r.id),
        );
        const branchesChanged =
          allBranches !== before.allBranches || !sameIds(before.branchIds, branchIds);
        const changes: Record<string, unknown> = {};
        if (displayName !== before.displayName)
          changes.displayName = { from: before.displayName, to: displayName };
        if (status !== before.status) changes.status = { from: before.status, to: status };
        if (rolesChanged)
          changes.roles = { from: before.roles.map((r) => r.key), to: nextRoles.map((r) => r.key) };
        if (branchesChanged)
          changes.branches = {
            from: scopeOf(before.allBranches, before.branchIds),
            to: scopeOf(allBranches, branchIds),
          };
        if (Object.keys(changes).length === 0)
          return { view: toView(before, actor), disabled: false, accessChanged: false };

        await trx
          .updateTable('users')
          .set({ display_name: displayName, status, all_branches: allBranches })
          .where('id', '=', userId)
          .execute();
        if (rolesChanged) {
          await trx.deleteFrom('user_roles').where('user_id', '=', userId).execute();
          await setRoles(trx, principal, userId, nextRoles);
        }
        if (branchesChanged) {
          await trx.deleteFrom('user_branches').where('user_id', '=', userId).execute();
          await setBranches(trx, principal.tenantId, userId, branchIds);
        }
        const disabled = status === 'disabled' && before.status !== 'disabled';
        if (disabled) await revokeSessions(trx, userId, 'admin');
        if ((rolesChanged || disabled) && (await countActiveOwners(trx)) === 0)
          throw ApiError.conflict('last_owner');

        await this.audit.record(trx, principal.tenantId, {
          action: 'staff.updated',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'user',
          entityId: userId,
          data: { username: before.username, changes },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        const [after] = await loadStaff(trx, roles, userId);
        return {
          view: toView(after!, actor),
          disabled,
          accessChanged: rolesChanged || branchesChanged || reactivated,
        };
      }),
    );
    if (result.disabled) this.realtime.disconnectUser(principal.tenantId, userId);
    else if (result.accessChanged) this.realtime.refreshUsers(principal.tenantId, [userId]);
    return result.view;
  }

  /** Sets a new password chosen by the manager and signs the account out everywhere. */
  async resetPassword(
    principal: Principal,
    userId: string,
    input: ResetStaffPasswordRequest,
    meta: ClientMeta,
  ): Promise<void> {
    const actor = actorOf(principal);
    let passwordHash: string | undefined;
    const username = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(contextOf(principal), async (trx) => {
        await lockStaff(trx);
        const target = await manageableTarget(trx, await loadRoles(trx), actor, userId);
        if (!steppedUp) return NEEDS_STEP_UP;

        passwordHash ??= await this.passwords.hash(input.password);
        await trx
          .updateTable('users')
          .set({ password_hash: passwordHash, password_changed_at: new Date() })
          .where('id', '=', userId)
          .execute();
        await revokeSessions(trx, userId, 'password_changed');
        await this.audit.record(trx, principal.tenantId, {
          action: 'staff.password_reset',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'user',
          entityId: userId,
          data: { username: target.username },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return target.username;
      }),
    );
    // A locked-out colleague can sign in with the new password straight away.
    await this.lockout.reset(principal.tenantCode, username);
    this.realtime.disconnectUser(principal.tenantId, userId);
  }
}

async function setRoles(
  trx: Tx,
  principal: Principal,
  userId: string,
  roles: readonly RoleRecord[],
): Promise<void> {
  await trx
    .insertInto('user_roles')
    .values(
      roles.map((r) => ({
        tenant_id: principal.tenantId,
        user_id: userId,
        role_id: r.id,
        granted_by: principal.userId,
      })),
    )
    .execute();
}

async function setBranches(
  trx: Tx,
  tenantId: string,
  userId: string,
  branchIds: readonly string[],
): Promise<void> {
  if (branchIds.length === 0) return;
  await trx
    .insertInto('user_branches')
    .values(
      branchIds.map((branchId) => ({ tenant_id: tenantId, user_id: userId, branch_id: branchId })),
    )
    .execute();
}

/** Requested roles; each must lie within the actor's own permissions. */
function pickRoles(
  roles: ReadonlyMap<string, RoleRecord>,
  roleIds: readonly string[],
  actor: StaffActor,
): RoleRecord[] {
  const picked: RoleRecord[] = [];
  for (const id of new Set(roleIds)) {
    const role = roles.get(id);
    if (!role) throw ApiError.validation([{ path: 'roleIds', message: 'role_not_found' }]);
    if (!holdsAll(actor, role.permissions)) throw ApiError.forbidden('role_not_assignable');
    picked.push(role);
  }
  return picked;
}

/** Normalised branch list (empty for all branches), within the actor's scope and existing. */
async function checkBranches(
  trx: Tx,
  actor: StaffActor,
  allBranches: boolean,
  requested: readonly string[],
): Promise<string[]> {
  const ids = allBranches ? [] : [...new Set(requested)].sort();
  if (!withinBranchScope(actor, allBranches, ids)) throw ApiError.forbidden('branch_forbidden');
  if (ids.length > 0) {
    const found = await trx.selectFrom('branches').select('id').where('id', 'in', ids).execute();
    if (found.length !== ids.length)
      throw ApiError.validation([{ path: 'branchIds', message: 'branch_not_found' }]);
  }
  return ids;
}

/** 404 for accounts outside the actor's view, 403 for ones they may not manage. */
async function manageableTarget(
  trx: Tx,
  roles: ReadonlyMap<string, RoleRecord>,
  actor: StaffActor,
  userId: string,
): Promise<StaffRecord> {
  const [target] = await loadStaff(trx, roles, userId);
  if (!target || !canSeeStaff(actor, target)) throw ApiError.notFound();
  if (!canManageStaff(actor, target)) throw ApiError.forbidden();
  return target;
}
