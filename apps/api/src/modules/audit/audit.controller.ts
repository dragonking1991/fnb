import { Controller, Get, Query } from '@nestjs/common';
import {
  AUDIT_PAGE_SIZE,
  auditQuerySchema,
  type AuditEntryView,
  type AuditPageView,
  type AuditQuery,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { canAccessBranch, contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';

/**
 * Read-only view of the append-only audit log. Staff limited to some branches
 * see only those branches' entries; store-wide entries (roles, settings,
 * logins) stay with people who look after every branch.
 */
@Controller('v1/audit')
export class AuditController {
  constructor(private readonly db: Database) {}

  @Get()
  @RequirePermissions('audit.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query({ schema: auditQuerySchema }) query: AuditQuery,
  ): Promise<AuditPageView> {
    if (query.branchId && !canAccessBranch(principal, query.branchId)) throw ApiError.forbidden();
    return this.db.withTenant(contextOf(principal), async (trx) => {
      let q = trx
        .selectFrom('audit_log as a')
        .leftJoin('users as u', (join) =>
          join.onRef('u.tenant_id', '=', 'a.tenant_id').onRef('u.id', '=', 'a.actor_id'),
        )
        .leftJoin('branches as b', (join) =>
          join.onRef('b.tenant_id', '=', 'a.tenant_id').onRef('b.id', '=', 'a.branch_id'),
        )
        .select([
          'a.id',
          'a.created_at',
          'a.action',
          'a.actor_type',
          'a.actor_id',
          'u.display_name as actor_name',
          'a.branch_id',
          'b.name as branch_name',
          'a.entity_type',
          'a.entity_id',
          'a.data',
          sql<string | null>`host(a.ip)`.as('ip'),
        ]);
      if (query.branchId) q = q.where('a.branch_id', '=', query.branchId);
      else if (principal.branchScope !== '*') {
        if (principal.branchIds.length === 0) return { entries: [], nextBefore: null };
        q = q.where('a.branch_id', 'in', principal.branchIds);
      }
      if (query.domain) q = q.where('a.action', 'like', `${query.domain}.%`);
      if (query.actorId) q = q.where('a.actor_id', '=', query.actorId);
      if (query.before) {
        q = q.where(
          sql<boolean>`(a.created_at, a.id) < (SELECT c.created_at, c.id FROM audit_log c WHERE c.id = ${query.before}::uuid)`,
        );
      }
      const rows = await q
        .orderBy('a.created_at', 'desc')
        .orderBy('a.id', 'desc')
        .limit(AUDIT_PAGE_SIZE + 1)
        .execute();
      const page = rows.slice(0, AUDIT_PAGE_SIZE);
      return {
        entries: page.map((r): AuditEntryView => ({
          id: r.id,
          createdAt: r.created_at.toISOString(),
          action: r.action,
          actorType: r.actor_type,
          actorId: r.actor_id,
          actorName: r.actor_type === 'user' ? (r.actor_name ?? null) : null,
          branchId: r.branch_id,
          branchName: r.branch_name ?? null,
          entityType: r.entity_type,
          entityId: r.entity_id,
          data: r.data,
          ip: r.ip,
        })),
        nextBefore: rows.length > AUDIT_PAGE_SIZE ? (page.at(-1)?.id ?? null) : null,
      };
    });
  }
}
