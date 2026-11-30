import { Injectable } from '@nestjs/common';
import {
  FLOOR_LIMITS,
  nameKey,
  type BranchAdminView,
  type BranchesOverview,
  type CreateBranchRequest,
  type UpdateBranchRequest,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { NEEDS_STEP_UP, StepUpService } from '../auth/step-up.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import {
  branchInUse,
  bumpConfigVersion,
  limitReached,
  loadBranches,
  lockBranches,
  rethrowUnique,
  usersCoveringBranch,
} from './floor.queries.js';

/** Branches belong to the whole store: only staff covering every branch change them. */
function requireStoreWide(principal: Principal): void {
  if (principal.branchScope !== '*') throw ApiError.forbidden('branch_forbidden');
}

async function assertNameFree(trx: Tx, name: string, exceptId?: string): Promise<void> {
  const key = nameKey(name);
  const branches = await trx.selectFrom('branches').select(['id', 'name']).execute();
  if (branches.some((b) => b.id !== exceptId && nameKey(b.name) === key))
    throw ApiError.conflict('branch_name_taken');
}

interface BranchChange {
  readonly view: BranchAdminView;
  readonly changed: boolean;
  readonly deactivated: boolean;
  /** Users whose branch list changed (they reconnect into the right rooms). */
  readonly users: readonly string[];
}

/**
 * Store branches. Branches are deactivated, never deleted: orders, shifts and
 * the audit log keep pointing at them. A branch can only be closed while it
 * is idle (no unfinished order, open shift or open table), and the database
 * refuses new activity in an inactive branch (migration 0007).
 */
@Injectable()
export class BranchesService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly stepUp: StepUpService,
    private readonly realtime: RealtimeService,
  ) {}

  overview(principal: Principal): Promise<BranchesOverview> {
    return this.db.withTenant(contextOf(principal), async (trx) => ({
      branches: await loadBranches(trx),
      canManage: principal.branchScope === '*',
    }));
  }

  async create(
    principal: Principal,
    input: CreateBranchRequest,
    meta: ClientMeta,
  ): Promise<BranchAdminView> {
    requireStoreWide(principal);
    const result = await this.db.withTenant(contextOf(principal), async (trx) => {
      await lockBranches(trx);
      const { count } = await trx
        .selectFrom('branches')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .executeTakeFirstOrThrow();
      if (Number(count) >= FLOOR_LIMITS.branchesPerTenant)
        throw limitReached(FLOOR_LIMITS.branchesPerTenant);
      await assertNameFree(trx, input.name);

      const { id } = await trx
        .insertInto('branches')
        .values({
          tenant_id: principal.tenantId,
          name: input.name,
          address: input.address || null,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('branch_name_taken'));
      await bumpConfigVersion(trx, principal.tenantId);
      await this.audit.record(trx, principal.tenantId, {
        action: 'branch.created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: id,
        entityType: 'branch',
        entityId: id,
        data: { name: input.name },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      const [view] = await loadBranches(trx, id);
      return {
        view: view!,
        changed: true,
        deactivated: false,
        users: await usersCoveringBranch(trx, id),
      };
    });
    this.publish(principal, result.view.id, result);
    return result.view;
  }

  async update(
    principal: Principal,
    branchId: string,
    input: UpdateBranchRequest,
    meta: ClientMeta,
  ): Promise<BranchAdminView> {
    requireStoreWide(principal);
    const result = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(
        contextOf(principal),
        async (trx): Promise<BranchChange | typeof NEEDS_STEP_UP> => {
          await lockBranches(trx);
          const before = await trx
            .selectFrom('branches')
            .select(['name', 'address', 'is_active'])
            .where('id', '=', branchId)
            .forUpdate()
            .executeTakeFirst();
          if (!before) throw ApiError.notFound();

          const name = input.name ?? before.name;
          const address = input.address === undefined ? before.address : input.address || null;
          const isActive = input.isActive ?? before.is_active;
          if (name !== before.name) await assertNameFree(trx, name, branchId);

          const deactivated = before.is_active && !isActive;
          if (deactivated) {
            const other = await trx
              .selectFrom('branches')
              .select('id')
              .where('id', '!=', branchId)
              .where('is_active', '=', true)
              .executeTakeFirst();
            if (!other) throw ApiError.conflict('last_branch');
            if (await branchInUse(trx, branchId)) throw ApiError.conflict('branch_busy');
            // Closing a branch cuts its staff off: same bar as other sensitive changes.
            if (!steppedUp) return NEEDS_STEP_UP;
          }

          const changes: Record<string, unknown> = {};
          if (name !== before.name) changes.name = { from: before.name, to: name };
          if (address !== before.address) changes.address = { from: before.address, to: address };
          if (isActive !== before.is_active)
            changes.isActive = { from: before.is_active, to: isActive };
          if (Object.keys(changes).length === 0) {
            const [view] = await loadBranches(trx, branchId);
            return { view: view!, changed: false, deactivated: false, users: [] };
          }

          await trx
            .updateTable('branches')
            .set({ name, address, is_active: isActive })
            .where('id', '=', branchId)
            .execute()
            .catch(rethrowUnique('branch_name_taken'));
          await bumpConfigVersion(trx, principal.tenantId);
          await this.audit.record(trx, principal.tenantId, {
            action: 'branch.updated',
            actorType: 'user',
            actorId: principal.userId,
            branchId,
            entityType: 'branch',
            entityId: branchId,
            data: { name: before.name, changes },
            ip: meta.ip,
            requestId: meta.requestId,
          });
          const [view] = await loadBranches(trx, branchId);
          const reactivated = !before.is_active && isActive;
          return {
            view: view!,
            changed: true,
            deactivated,
            users: reactivated ? await usersCoveringBranch(trx, branchId) : [],
          };
        },
      ),
    );
    this.publish(principal, branchId, result);
    return result.view;
  }

  /** After commit: config reload for every client, room changes for the affected sockets. */
  private publish(principal: Principal, branchId: string, change: BranchChange): void {
    if (!change.changed) return;
    this.realtime.emit(rooms.tenant(principal.tenantId), 'config.changed', { reason: 'branches' });
    if (change.deactivated) this.realtime.closeBranch(principal.tenantId, branchId);
    this.realtime.refreshUsers(principal.tenantId, change.users);
  }
}
