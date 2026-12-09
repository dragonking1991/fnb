import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import {
  idempotencyKeySchema,
  branchParamsSchema,
  treatmentPackageCreateSchema,
  treatmentPackageListQuerySchema,
  treatmentPackageRefundRequestSchema,
  treatmentPackageRefundDecisionSchema,
  treatmentPackageRefundParamsSchema,
  type TreatmentPackageRefundList,
  type TreatmentPackageCreate,
  type TreatmentPackageList,
  type TreatmentPackageView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';

type PackageRow = {
  id: string;
  branch_id: string;
  customer_id: string;
  customer_name: string;
  name: string;
  sessions_total: number;
  sessions_remaining: number;
  price_vnd: number;
  expires_on: string | null;
  created_at: Date;
  created_by: string;
  expired: boolean;
};

function packageView(row: PackageRow): TreatmentPackageView {
  const expiresOn = row.expires_on;
  return {
    id: row.id,
    branchId: row.branch_id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    name: row.name,
    sessions: row.sessions_total,
    sessionsRemaining: row.sessions_remaining,
    priceVnd: row.price_vnd,
    expiresOn,
    purchasedAt: row.created_at.toISOString(),
    status: row.sessions_remaining === 0 ? 'exhausted' : row.expired ? 'expired' : 'active',
  };
}

function samePurchase(row: PackageRow, input: TreatmentPackageCreate): boolean {
  return (
    row.customer_id === input.customerId &&
    row.name === input.name &&
    row.sessions_total === input.sessions &&
    row.price_vnd === input.priceVnd &&
    row.expires_on === input.expiresOn
  );
}

@Controller('v1/branches/:branchId/treatment-packages')
@RequireModule('treatment_packages')
export class TreatmentPackagesController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  @Get('refunds')
  @RequirePermissions('treatment_package.view')
  refunds(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: treatmentPackageListQuerySchema })
    query: z.infer<typeof treatmentPackageListQuerySchema>,
  ): Promise<TreatmentPackageRefundList> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = trx
        .selectFrom('treatment_package_refunds as r')
        .innerJoin('treatment_package_uses as u', (join) =>
          join.onRef('u.tenant_id', '=', 'r.tenant_id').onRef('u.id', '=', 'r.use_id'),
        )
        .innerJoin('treatment_packages as p', (join) =>
          join.onRef('p.tenant_id', '=', 'u.tenant_id').onRef('p.id', '=', 'u.package_id'),
        )
        .innerJoin('customers as c', (join) =>
          join.onRef('c.tenant_id', '=', 'p.tenant_id').onRef('c.id', '=', 'p.customer_id'),
        )
        .select([
          'r.id',
          'u.appointment_id as appointmentId',
          'p.name as packageName',
          'c.name as customerName',
          'r.reason',
          'r.requested_by as requestedBy',
          'r.status',
        ])
        .where('r.branch_id', '=', params.branchId)
        .orderBy('r.id', 'desc')
        .limit(query.limit + 1);
      if (query.after) select = select.where('r.id', '<', query.after);
      if (query.customerId) select = select.where('p.customer_id', '=', query.customerId);
      const rows = await select.execute();
      const page = rows.slice(0, query.limit);
      return { refunds: page, nextCursor: rows.length > query.limit ? page.at(-1)!.id : null };
    });
  }

  @Post('refunds')
  @RequirePermissions('treatment_package.refund_request')
  requestRefund(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: treatmentPackageRefundRequestSchema })
    body: z.infer<typeof treatmentPackageRefundRequestSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const use = await trx
        .selectFrom('treatment_package_uses')
        .select('id')
        .where('branch_id', '=', params.branchId)
        .where('appointment_id', '=', body.appointmentId)
        .executeTakeFirst();
      if (!use) throw ApiError.notFound();
      const inserted = await trx
        .insertInto('treatment_package_refunds')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          use_id: use.id,
          reason: body.reason,
          requested_by: principal.userId,
        })
        .onConflict((conflict) => conflict.columns(['tenant_id', 'use_id']).doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!inserted) throw ApiError.conflict('conflict', 'refund_already_requested');
      await this.audit.record(trx, principal.tenantId, {
        action: 'treatment_package.refund_requested',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'treatment_package_refund',
        entityId: inserted.id,
      });
      return inserted;
    });
  }

  @Post('refunds/:refundId/decision')
  @RequirePermissions('treatment_package.refund_approve')
  decideRefund(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: treatmentPackageRefundParamsSchema })
    params: { branchId: string; refundId: string },
    @Body({ schema: treatmentPackageRefundDecisionSchema })
    body: z.infer<typeof treatmentPackageRefundDecisionSchema>,
  ) {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const refund = await trx
        .selectFrom('treatment_package_refunds')
        .selectAll()
        .where('branch_id', '=', params.branchId)
        .where('id', '=', params.refundId)
        .forUpdate()
        .executeTakeFirst();
      if (!refund) throw ApiError.notFound();
      if (refund.status !== 'pending') throw ApiError.conflict('conflict', 'refund_final');
      if (refund.requested_by === principal.userId) throw ApiError.forbidden();
      await trx
        .updateTable('treatment_package_refunds')
        .set({ status: body.status, decided_by: principal.userId, decided_at: new Date() })
        .where('id', '=', refund.id)
        .where('branch_id', '=', params.branchId)
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'treatment_package.refund_decided',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'treatment_package_refund',
        entityId: refund.id,
        data: { status: body.status },
      });
      return { id: refund.id, status: body.status };
    });
  }

  @Get()
  @RequirePermissions('treatment_package.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: treatmentPackageListQuerySchema })
    query: z.infer<typeof treatmentPackageListQuerySchema>,
  ): Promise<TreatmentPackageList> {
    const branchId = params.branchId;
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      let select = this.selectPackages(trx)
        .where('p.branch_id', '=', branchId)
        .orderBy('p.id', 'desc')
        .limit(query.limit + 1);
      if (query.customerId) select = select.where('p.customer_id', '=', query.customerId);
      if (query.after) select = select.where('p.id', '<', query.after);
      const rows = await select.execute();
      const page = rows.slice(0, query.limit);
      return {
        packages: page.map(packageView),
        nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
      };
    });
  }

  @Post()
  @RequirePermissions('treatment_package.sell')
  async sell(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: treatmentPackageCreateSchema }) body: TreatmentPackageCreate,
    @Headers('idempotency-key') keyHeader: string | undefined,
  ): Promise<TreatmentPackageView> {
    const key = idempotencyKeySchema.safeParse(keyHeader);
    if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
    const branchId = params.branchId;
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const customer = await trx
        .selectFrom('customers')
        .select('id')
        .where('id', '=', body.customerId)
        .executeTakeFirst();
      if (!customer) throw ApiError.notFound();
      const inserted =
        (
          await trx
            .insertInto('treatment_packages')
            .values({
              tenant_id: principal.tenantId,
              branch_id: branchId,
              customer_id: body.customerId,
              name: body.name,
              sessions_total: body.sessions,
              sessions_remaining: body.sessions,
              price_vnd: body.priceVnd,
              expires_on: body.expiresOn,
              idempotency_key: key.data,
              created_by: principal.userId,
            })
            .onConflict((conflict) =>
              conflict.columns(['tenant_id', 'branch_id', 'idempotency_key']).doNothing(),
            )
            .returning('id')
            .execute()
        ).length > 0;
      const row = await this.selectPackages(trx)
        .where('p.branch_id', '=', branchId)
        .where('p.idempotency_key', '=', key.data)
        .executeTakeFirstOrThrow();
      if (!samePurchase(row, body)) throw ApiError.conflict('conflict', 'idempotency_key_reused');
      if (inserted) {
        await this.audit.record(trx, principal.tenantId, {
          action: 'treatment_package.sold',
          actorType: 'user',
          actorId: principal.userId,
          branchId,
          entityType: 'treatment_package',
          entityId: row.id,
          data: { sessions: row.sessions_total, priceVnd: row.price_vnd },
        });
      }
      return packageView(row);
    });
  }

  private selectPackages(trx: Tx) {
    return trx
      .selectFrom('treatment_packages as p')
      .innerJoin('customers as c', (join) =>
        join.onRef('c.tenant_id', '=', 'p.tenant_id').onRef('c.id', '=', 'p.customer_id'),
      )
      .select([
        'p.id',
        'p.branch_id',
        'p.customer_id',
        'c.name as customer_name',
        'p.name',
        'p.sessions_total',
        'p.sessions_remaining',
        'p.price_vnd',
        sql<string | null>`to_char(p.expires_on, 'YYYY-MM-DD')`.as('expires_on'),
        'p.created_at',
        'p.created_by',
      ])
      .select(
        sql<boolean>`coalesce(p.expires_on < (
        SELECT (now() AT TIME ZONE b.timezone)::date FROM branches b
        WHERE b.tenant_id = p.tenant_id AND b.id = p.branch_id
      ), false)`.as('expired'),
      );
  }
}
