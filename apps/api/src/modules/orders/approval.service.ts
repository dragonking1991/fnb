import { Injectable } from '@nestjs/common';
import { effectivePermissions, type Approval, type PermissionKey } from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { LoginLockout } from '../auth/lockout.service.js';
import { PasswordService } from '../auth/password.service.js';

export interface Approver {
  readonly userId: string;
  readonly displayName: string;
}

/**
 * "Manager override" on a shared counter device: a colleague types their own
 * sign-in to approve a void or discount. Attempts share the approver's login
 * lockout (no guessing oracle), failures are audited, and the approver must
 * hold the permission for this branch and be someone other than the person
 * asking — the database re-checks that last rule.
 */
@Injectable()
export class ApprovalService {
  constructor(
    private readonly db: Database,
    private readonly passwords: PasswordService,
    private readonly lockout: LoginLockout,
    private readonly audit: AuditService,
  ) {}

  async verify(
    principal: Principal,
    branchId: string,
    approval: Approval,
    permission: PermissionKey,
    meta: ClientMeta,
  ): Promise<Approver> {
    const retryAfter = await this.lockout.reserveAttempt(principal.tenantCode, approval.username);
    if (retryAfter > 0) throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });

    const found = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const user = await trx
        .selectFrom('users')
        .select(['id', 'display_name', 'password_hash', 'status', 'all_branches'])
        .where('username', '=', approval.username)
        .executeTakeFirst();
      const ok = await this.passwords.verify(
        user?.status === 'active' ? user.password_hash : null,
        approval.password,
      );
      if (!user || !ok) {
        await this.audit.record(trx, principal.tenantId, {
          action: 'auth.approval_failed',
          actorType: 'user',
          actorId: principal.userId,
          branchId,
          entityType: 'user',
          ...(user ? { entityId: user.id } : {}),
          data: { permission },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return null;
      }
      const grants = await trx
        .selectFrom('user_roles as ur')
        .innerJoin('role_permissions as rp', (j) =>
          j.onRef('rp.tenant_id', '=', 'ur.tenant_id').onRef('rp.role_id', '=', 'ur.role_id'),
        )
        .select('rp.permission')
        .where('ur.user_id', '=', user.id)
        .execute();
      const branch = user.all_branches
        ? true
        : (await trx
            .selectFrom('user_branches')
            .select('branch_id')
            .where('user_id', '=', user.id)
            .where('branch_id', '=', branchId)
            .executeTakeFirst()) !== undefined;
      const permitted = effectivePermissions(
        grants.map((g) => g.permission),
        principal.enabledModules,
      ).has(permission);
      return { userId: user.id, displayName: user.display_name, allowed: branch && permitted };
    });

    if (!found) throw ApiError.forbidden('approval_invalid');
    await this.lockout.reset(principal.tenantCode, approval.username);
    if (found.userId === principal.userId) throw ApiError.forbidden('approval_self');
    if (!found.allowed) throw ApiError.forbidden('approval_not_allowed');
    return { userId: found.userId, displayName: found.displayName };
  }
}
