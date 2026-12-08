import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  branchParamsSchema,
  cashVoucherDecisionSchema,
  cashVoucherListQuerySchema,
  cashVoucherParamsSchema,
  cashVoucherRequestSchema,
  idempotencyKeySchema,
  type CashVoucherList,
  type CashVoucherView,
} from '@fnb/contracts';
import type { Selectable } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireAnyPermission, RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { CashVouchersTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

function view(row: Selectable<CashVouchersTable>): CashVoucherView {
  if (row.kind === 'handover' || row.status === 'confirmed') throw new Error('Unsupported voucher');
  return {
    id: row.id,
    branchId: row.branch_id,
    shiftId: row.shift_id,
    kind: row.kind,
    amountVnd: row.amount_vnd,
    category: row.category ?? '',
    reason: row.reason,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    approvedBy: row.approved_by,
  };
}
function keyOf(value: string | undefined) {
  const parsed = idempotencyKeySchema.safeParse(value);
  if (!parsed.success)
    throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return parsed.data;
}
async function lockShift(trx: Tx, branchId: string, shiftId: string) {
  const shift = await trx
    .selectFrom('shifts')
    .select(['id', 'status', 'opened_by'])
    .where('id', '=', shiftId)
    .where('branch_id', '=', branchId)
    .forUpdate()
    .executeTakeFirst();
  if (!shift) throw ApiError.notFound();
  if (shift.status !== 'open') throw ApiError.conflict('conflict', 'shift_closed');
  return shift;
}

@Controller('v1/branches/:branchId/cash-vouchers')
export class CashVouchersController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequireAnyPermission('cash_voucher.create', 'cash_voucher.approve')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: cashVoucherListQuerySchema })
    query: z.infer<typeof cashVoucherListQuerySchema>,
  ): Promise<CashVoucherList> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = trx
        .selectFrom('cash_vouchers')
        .selectAll()
        .where('branch_id', '=', params.branchId)
        .where('kind', 'in', ['in', 'out'])
        .orderBy('id')
        .limit(51);
      if (!principal.permissions.has('cash_voucher.approve'))
        select = select.where('created_by', '=', principal.userId);
      if (query.after) select = select.where('id', '>', query.after);
      const rows = await select.execute();
      return {
        vouchers: rows.slice(0, 50).map(view),
        nextCursor: rows.length > 50 ? rows[49]!.id : null,
      };
    });
  }

  @Post()
  @RequirePermissions('cash_voucher.create')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: cashVoucherRequestSchema }) body: z.infer<typeof cashVoucherRequestSchema>,
  ): Promise<CashVoucherView> {
    const requestKey = keyOf(key);
    const scope = `voucher.create:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<CashVoucherView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const shift = await lockShift(trx, params.branchId, body.shiftId);
      if (shift.opened_by !== principal.userId) throw ApiError.forbidden();
      const row = await trx
        .insertInto('cash_vouchers')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          shift_id: shift.id,
          kind: body.kind,
          amount_vnd: body.amountVnd,
          category: body.category || null,
          reason: body.reason,
          status: 'pending',
          created_by: principal.userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      const result = view(row);
      await storeIdempotentResponse(trx, scope, requestKey, result);
      await this.audit.record(trx, principal.tenantId, {
        action: 'cash_voucher.created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'cash_voucher',
        entityId: row.id,
        data: { kind: body.kind, amountVnd: body.amountVnd, shiftId: shift.id },
      });
      return result;
    });
  }

  @Post(':voucherId/decision')
  @HttpCode(200)
  @RequirePermissions('cash_voucher.approve')
  decide(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: cashVoucherParamsSchema }) params: z.infer<typeof cashVoucherParamsSchema>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: cashVoucherDecisionSchema }) body: z.infer<typeof cashVoucherDecisionSchema>,
  ): Promise<CashVoucherView> {
    const requestKey = keyOf(key);
    const scope = `voucher.decide:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<CashVoucherView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const found = await trx
        .selectFrom('cash_vouchers')
        .selectAll()
        .where('id', '=', params.voucherId)
        .where('branch_id', '=', params.branchId)
        .executeTakeFirst();
      if (!found || found.kind === 'handover') throw ApiError.notFound();
      await lockShift(trx, params.branchId, found.shift_id);
      const row = await trx
        .selectFrom('cash_vouchers')
        .selectAll()
        .where('id', '=', found.id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      if (row.created_by === principal.userId) throw ApiError.forbidden('approval_self');
      if (row.status !== 'pending') throw ApiError.conflict();
      const saved = await trx
        .updateTable('cash_vouchers')
        .set({
          status: body.status,
          approved_by: principal.userId,
          approved_at: new Date(),
        })
        .where('id', '=', row.id)
        .returningAll()
        .executeTakeFirstOrThrow();
      const result = view(saved);
      await storeIdempotentResponse(trx, scope, requestKey, result);
      await this.audit.record(trx, principal.tenantId, {
        action: `cash_voucher.${body.status}`,
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'cash_voucher',
        entityId: row.id,
        data: { amountVnd: row.amount_vnd, kind: row.kind, createdBy: row.created_by },
      });
      return result;
    });
  }
}
