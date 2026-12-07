import { Injectable } from '@nestjs/common';
import { effectivePermissions, isPermissionKey, type PermissionKey } from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import type { Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { loadModuleState } from '../app-config/module-state.js';
import { TokenService, type AccessClaims } from './token.service.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

export function parseBearer(header: string | undefined): string {
  if (!header || header.length > 4096) throw ApiError.unauthenticated();
  const match = BEARER.exec(header);
  if (!match?.[1]) throw ApiError.unauthenticated();
  return match[1];
}

/**
 * Turns a verified access token into a Principal by re-reading the session,
 * user, roles, branches and modules from the database: revocations, role
 * changes and module toggles apply on the very next request.
 */
@Injectable()
export class PrincipalService {
  constructor(
    private readonly db: Database,
    private readonly tokens: TokenService,
  ) {}

  async authenticate(authorization: string | undefined): Promise<Principal> {
    const claims = await this.tokens.verifyAccess(parseBearer(authorization));
    return this.load(claims);
  }

  async authenticateToken(token: string): Promise<Principal> {
    const claims = await this.tokens.verifyAccess(token);
    return this.load(claims);
  }

  private load(claims: AccessClaims): Promise<Principal> {
    return this.db.withTenant(
      { tenantId: claims.tenantId, userId: claims.userId, branches: '*' },
      async (trx) => {
        const row = await trx
          .selectFrom('auth_sessions as s')
          .innerJoin('users as u', (j) =>
            j.onRef('u.tenant_id', '=', 's.tenant_id').onRef('u.id', '=', 's.user_id'),
          )
          .innerJoin('tenants as t', 't.id', 's.tenant_id')
          .leftJoin('devices as d', (j) =>
            j.onRef('d.tenant_id', '=', 's.tenant_id').onRef('d.id', '=', 's.device_id'),
          )
          .select([
            's.device_id',
            's.revoked_at',
            's.expires_at',
            'u.username',
            'u.display_name',
            'u.status as user_status',
            'u.all_branches',
            't.code as tenant_code',
            't.name as tenant_name',
            't.plan',
            't.status as tenant_status',
            't.config_version',
            'd.kind as device_kind',
            'd.branch_id as device_branch_id',
            'd.status as device_status',
          ])
          .where('s.id', '=', claims.sessionId)
          .where('s.user_id', '=', claims.userId)
          .executeTakeFirst();

        if (
          !row ||
          row.revoked_at !== null ||
          row.expires_at.getTime() <= Date.now() ||
          row.user_status !== 'active' ||
          (row.device_id !== null && row.device_status !== 'active')
        ) {
          throw ApiError.unauthenticated('token_revoked');
        }
        if (row.tenant_status !== 'active') throw ApiError.forbidden();

        const grants = await trx
          .selectFrom('user_roles as ur')
          .innerJoin('roles as r', (j) =>
            j.onRef('r.tenant_id', '=', 'ur.tenant_id').onRef('r.id', '=', 'ur.role_id'),
          )
          .leftJoin('role_permissions as rp', (j) =>
            j.onRef('rp.tenant_id', '=', 'r.tenant_id').onRef('rp.role_id', '=', 'r.id'),
          )
          .select(['r.key', 'rp.permission'])
          .where('ur.user_id', '=', claims.userId)
          .execute();

        const branchRows = row.all_branches
          ? await trx.selectFrom('branches').select('id').where('is_active', '=', true).execute()
          : await trx
              .selectFrom('user_branches as ub')
              .innerJoin('branches as b', (j) =>
                j.onRef('b.tenant_id', '=', 'ub.tenant_id').onRef('b.id', '=', 'ub.branch_id'),
              )
              .select('b.id')
              .where('ub.user_id', '=', claims.userId)
              .where('b.is_active', '=', true)
              .execute();

        const modules = await loadModuleState(trx, row.plan);
        const branchIds = branchRows
          .map((b) => b.id)
          .filter((id) => row.device_branch_id === null || id === row.device_branch_id);
        const granted = grants.flatMap((g) =>
          g.permission && isPermissionKey(g.permission) ? [g.permission] : [],
        );
        return {
          tenantId: claims.tenantId,
          tenantCode: row.tenant_code,
          tenantName: row.tenant_name,
          plan: row.plan,
          configVersion: row.config_version,
          userId: claims.userId,
          username: row.username,
          displayName: row.display_name,
          sessionId: claims.sessionId,
          deviceId: row.device_id,
          deviceKind: row.device_kind,
          deviceBranchId: row.device_branch_id,
          roles: [...new Set(grants.map((g) => g.key))],
          permissions: effectivePermissions(granted, modules.enabled),
          grantedPermissions: new Set<PermissionKey>(granted),
          enabledModules: modules.enabled,
          branchScope: row.device_branch_id ? branchIds : row.all_branches ? '*' : branchIds,
          branchIds,
          accessTokenExpiresAt: claims.expiresAt,
        } satisfies Principal;
      },
    );
  }
}
