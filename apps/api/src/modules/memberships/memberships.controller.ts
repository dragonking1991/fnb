import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { sql } from 'kysely';
import {
  branchParamsSchema,
  idempotencyKeySchema,
  membershipRequestSchema,
  membershipFreezeSchema,
  membershipParamsSchema,
  treatmentPackageListQuerySchema,
  type MembershipRequest,
  type MembershipList,
  type MembershipView,
} from '@fnb/contracts';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { ApiError } from '../../common/http/api-error.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

function selectMemberships(trx: Tx) {
  return trx
    .selectFrom('memberships as m')
    .innerJoin('customers as c', (join) =>
      join.onRef('c.tenant_id', '=', 'm.tenant_id').onRef('c.id', '=', 'm.customer_id'),
    )
    .innerJoin('branches as b', (join) =>
      join.onRef('b.tenant_id', '=', 'm.tenant_id').onRef('b.id', '=', 'm.branch_id'),
    )
    .select([
      'm.id',
      'm.branch_id as branchId',
      'm.customer_id as customerId',
      'c.name as customerName',
      'm.name',
      'm.kind',
      'm.sessions',
      'm.remaining',
      'm.price_vnd as priceVnd',
      'm.version',
      sql<string>`to_char(m.starts_on, 'YYYY-MM-DD')`.as('startsOn'),
      sql<string>`to_char(m.ends_on, 'YYYY-MM-DD')`.as('endsOn'),
      sql<MembershipView['status']>`CASE
        WHEN m.starts_on > (now() AT TIME ZONE b.timezone)::date THEN 'not_started'
        WHEN m.ends_on < (now() AT TIME ZONE b.timezone)::date THEN 'expired'
        WHEN m.remaining = 0 THEN 'exhausted'
        WHEN EXISTS (SELECT 1 FROM membership_freezes f WHERE f.tenant_id = m.tenant_id
          AND f.membership_id = m.id AND (now() AT TIME ZONE b.timezone)::date BETWEEN f.starts_on AND f.ends_on)
          THEN 'frozen' ELSE 'active' END`.as('status'),
    ]);
}

@Controller('v1/branches/:branchId/memberships')
@RequireModule('memberships')
export class MembershipsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}
  @Get()
  @RequirePermissions('membership.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: treatmentPackageListQuerySchema })
    query: z.infer<typeof treatmentPackageListQuerySchema>,
  ): Promise<MembershipList> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = selectMemberships(trx)
        .where('m.branch_id', '=', params.branchId)
        .orderBy('m.id', 'desc')
        .limit(query.limit + 1);
      if (query.customerId) select = select.where('m.customer_id', '=', query.customerId);
      if (query.after) select = select.where('m.id', '<', query.after);
      const rows = await select.execute();
      const memberships = rows.slice(0, query.limit);
      return { memberships, nextCursor: rows.length > query.limit ? memberships.at(-1)!.id : null };
    });
  }
  @Post()
  @RequirePermissions('membership.sell')
  sell(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: membershipRequestSchema }) body: MembershipRequest,
    @Headers('idempotency-key') keyHeader: string | undefined,
  ): Promise<MembershipView> {
    const key = idempotencyKeySchema.safeParse(keyHeader);
    if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const scope = `membership:${params.branchId}:${principal.userId}`;
      const claim = await claimIdempotencyKey<MembershipView>(
        trx,
        principal.tenantId,
        scope,
        key.data,
        requestHash(body),
      );
      if (claim.replay) return claim.response;
      if (
        !(await trx
          .selectFrom('customers')
          .select('id')
          .where('id', '=', body.customerId)
          .executeTakeFirst())
      )
        throw ApiError.notFound();
      const inserted = await trx
        .insertInto('memberships')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          customer_id: body.customerId,
          name: body.name,
          kind: body.kind,
          sessions: body.sessions,
          remaining: body.sessions,
          starts_on: body.startsOn,
          ends_on: body.endsOn,
          price_vnd: body.priceVnd,
          created_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await this.audit.record(trx, principal.tenantId, {
        action: 'membership.sold',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'membership',
        entityId: inserted.id,
      });
      const view = await selectMemberships(trx)
        .where('m.id', '=', inserted.id)
        .executeTakeFirstOrThrow();
      await storeIdempotentResponse(trx, scope, key.data, view);
      return view;
    });
  }
  @Post(':membershipId/freezes')
  @RequirePermissions('membership.freeze')
  freeze(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: membershipParamsSchema }) params: { branchId: string; membershipId: string },
    @Body({ schema: membershipFreezeSchema }) body: z.infer<typeof membershipFreezeSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const membership = await trx
        .selectFrom('memberships')
        .selectAll()
        .where('branch_id', '=', params.branchId)
        .where('id', '=', params.membershipId)
        .forUpdate()
        .executeTakeFirst();
      if (!membership) throw ApiError.notFound();
      if (membership.version !== body.version) throw ApiError.conflict('conflict', 'stale_version');
      const inserted = await trx
        .insertInto('membership_freezes')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          membership_id: membership.id,
          starts_on: body.startsOn,
          ends_on: body.endsOn,
          reason: body.reason,
          created_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await this.audit.record(trx, principal.tenantId, {
        action: 'membership.frozen',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'membership',
        entityId: membership.id,
      });
      return inserted;
    });
  }
}
