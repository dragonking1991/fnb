import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  branchParamsSchema,
  closeShiftRequestSchema,
  collectCashRequestSchema,
  idempotencyKeySchema,
  openShiftRequestSchema,
  shiftListQuerySchema,
  type CashPaymentView,
  type ShiftListQuery,
  type ShiftSummaryView,
  type ShiftView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';
import { announcePrintJob, queueReceipt } from '../printing/print-jobs.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { closePaidTable } from '../payments/close-paid-table.js';

const shiftParams = z.strictObject({ branchId: z.uuid(), shiftId: z.uuid() });
const cashParams = z.strictObject({ branchId: z.uuid(), orderId: z.uuid() });

async function readShift(trx: Tx, id: string): Promise<ShiftView> {
  const row = await trx
    .selectFrom('shifts')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  return {
    id: row.id,
    branchId: row.branch_id,
    status: row.status,
    openedBy: row.opened_by,
    openedAt: row.opened_at.toISOString(),
    openingCashVnd: row.opening_cash_vnd,
    closedAt: row.closed_at?.toISOString() ?? null,
    countedCashVnd: row.counted_cash_vnd,
    expectedCashVnd: row.status === 'closed' ? row.expected_cash_vnd : null,
  };
}

function keyOf(value: string | undefined): string {
  const key = idempotencyKeySchema.safeParse(value);
  if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return key.data;
}

@Controller('v1/branches/:branchId/shifts')
export class ShiftsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  /** Every shift of the branch opened in the range, newest first (managers). */
  @Get()
  @RequirePermissions('shift.view_all')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: shiftListQuerySchema }) query: ShiftListQuery,
  ): Promise<ShiftSummaryView[]> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const { rows } = await sql<
        Omit<ShiftSummaryView, 'openedAt' | 'closedAt'> & { openedAt: Date; closedAt: Date | null }
      >`
        SELECT s.id, s.status, opener.display_name AS "openedByName", s.opened_at AS "openedAt",
               s.opening_cash_vnd AS "openingCashVnd", closer.display_name AS "closedByName",
               s.closed_at AS "closedAt", s.counted_cash_vnd AS "countedCashVnd",
               CASE WHEN s.status = 'closed' THEN s.expected_cash_vnd END AS "expectedCashVnd",
               CASE WHEN s.status = 'closed' THEN s.counted_cash_vnd - s.expected_cash_vnd END
                 AS "differenceVnd",
               COALESCE((SELECT sum(p.amount_vnd) FROM payments p
                  WHERE p.tenant_id = s.tenant_id AND p.shift_id = s.id), 0)::bigint
                 AS "paymentsVnd"
        FROM shifts s
        JOIN branches b ON b.tenant_id = s.tenant_id AND b.id = s.branch_id
        JOIN users opener ON opener.tenant_id = s.tenant_id AND opener.id = s.opened_by
        LEFT JOIN users closer ON closer.tenant_id = s.tenant_id AND closer.id = s.closed_by
        WHERE s.branch_id = ${params.branchId}::uuid
          AND s.opened_at >= (${query.from}::date::timestamp AT TIME ZONE b.timezone)
          AND s.opened_at < ((${query.to}::date + 1)::timestamp AT TIME ZONE b.timezone)
        ORDER BY s.opened_at DESC, s.id DESC
        LIMIT 500
      `.execute(trx);
      return rows.map((row) => ({
        ...row,
        openedAt: row.openedAt.toISOString(),
        closedAt: row.closedAt?.toISOString() ?? null,
      }));
    });
  }

  @Get('current')
  @RequirePermissions('shift.open')
  current(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<ShiftView | null> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const row = await trx
        .selectFrom('shifts')
        .select('id')
        .where('branch_id', '=', params.branchId)
        .where('opened_by', '=', principal.userId)
        .where('status', '=', 'open')
        .executeTakeFirst();
      return row ? readShift(trx, row.id) : null;
    });
  }

  @Post()
  @RequirePermissions('shift.open')
  open(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: openShiftRequestSchema }) body: z.infer<typeof openShiftRequestSchema>,
    @Client() meta: ClientMeta,
  ): Promise<ShiftView> {
    const requestKey = keyOf(key);
    const scope = `shift.open:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<ShiftView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const row = await trx
        .insertInto('shifts')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          opened_by: principal.userId,
          opening_cash_vnd: body.openingCashVnd,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const shift = await readShift(trx, row.id);
      await storeIdempotentResponse(trx, scope, requestKey, shift);
      await this.audit.record(trx, principal.tenantId, {
        action: 'shift.opened',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'shift',
        entityId: row.id,
        data: { openingCashVnd: body.openingCashVnd },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return shift;
    });
  }

  @Post(':shiftId/close')
  @HttpCode(200)
  @RequirePermissions('shift.close')
  close(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: shiftParams }) params: z.infer<typeof shiftParams>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: closeShiftRequestSchema }) body: z.infer<typeof closeShiftRequestSchema>,
    @Client() meta: ClientMeta,
  ): Promise<ShiftView> {
    const requestKey = keyOf(key);
    const scope = `shift.close:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<ShiftView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const shift = await trx
        .selectFrom('shifts')
        .select(['id', 'status', 'opened_by'])
        .where('id', '=', params.shiftId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!shift) throw ApiError.notFound();
      if (shift.opened_by !== principal.userId) throw ApiError.forbidden();
      if (shift.status !== 'open') throw ApiError.conflict();
      const pending = await trx
        .selectFrom('cash_vouchers')
        .select('id')
        .where('shift_id', '=', shift.id)
        .where('status', '=', 'pending')
        .executeTakeFirst();
      if (pending) throw ApiError.conflict('conflict', 'shift_pending_vouchers');
      await trx
        .updateTable('shifts')
        .set({
          status: 'closed',
          closed_by: principal.userId,
          closed_at: new Date(),
          counted_cash_vnd: body.countedCashVnd,
        })
        .where('id', '=', shift.id)
        .execute();
      const result = await readShift(trx, shift.id);
      await storeIdempotentResponse(trx, scope, requestKey, result);
      await this.audit.record(trx, principal.tenantId, {
        action: 'shift.closed',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'shift',
        entityId: shift.id,
        data: { countedCashVnd: result.countedCashVnd, expectedCashVnd: result.expectedCashVnd },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return result;
    });
  }
}

@Controller('v1/branches/:branchId/orders/:orderId/cash-payment')
export class CashPaymentsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post()
  @HttpCode(200)
  @RequirePermissions('payment.collect', 'shift.open')
  async collect(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: cashParams }) params: z.infer<typeof cashParams>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: collectCashRequestSchema }) body: z.infer<typeof collectCashRequestSchema>,
    @Client() meta: ClientMeta,
  ): Promise<CashPaymentView> {
    const requestKey = keyOf(key);
    const scope = `cash.collect:${principal.userId}`;
    const result = await this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<CashPaymentView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return { payment: claim.response, replay: true };
      const order = await trx
        .selectFrom('orders')
        .select(['id', 'status', 'version', 'total_vnd', 'paid_vnd', 'table_id'])
        .where('id', '=', params.orderId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw ApiError.notFound();
      if (!['open', 'awaiting_payment'].includes(order.status) || order.version !== body.version)
        throw ApiError.conflict();
      const amount = order.total_vnd - order.paid_vnd;
      if (amount <= 0 || body.receivedCashVnd < amount)
        throw ApiError.validation([{ path: 'receivedCashVnd', message: 'insufficient_cash' }]);
      const shift = await trx
        .selectFrom('shifts')
        .select(['id', 'opened_by', 'status'])
        .where('id', '=', body.shiftId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!shift || shift.opened_by !== principal.userId) throw ApiError.forbidden();
      if (shift.status !== 'open') throw ApiError.conflict();
      await trx
        .insertInto('payments')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          order_id: order.id,
          shift_id: shift.id,
          method: 'cash',
          kind: 'payment',
          amount_vnd: amount,
          received_by: principal.userId,
          approved_by: null,
          bank_transaction_id: null,
          payment_intent_id: null,
        })
        .execute();
      await closePaidTable(trx, order, new Date());
      const print = await queueReceipt(trx, {
        tenantId: principal.tenantId,
        branchId: params.branchId,
        orderIds: [order.id],
        requestedBy: principal.userId,
      });
      const payment = {
        orderId: order.id,
        amountVnd: amount,
        changeVnd: body.receivedCashVnd - amount,
      };
      await storeIdempotentResponse(trx, scope, requestKey, payment);
      await this.audit.record(trx, principal.tenantId, {
        action: 'payment.cash_collected',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'order',
        entityId: order.id,
        data: { amountVnd: amount, shiftId: shift.id },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return { payment, replay: false, print };
    });
    if (!result.replay) {
      this.realtime.emit(
        rooms.branchStaff(principal.tenantId, params.branchId),
        'payment.succeeded',
        {
          branchId: params.branchId,
          orderId: params.orderId,
          amountVnd: result.payment.amountVnd,
          method: 'cash',
        },
      );
      if ('print' in result) announcePrintJob(this.realtime, principal.tenantId, result.print);
    }
    return result.payment;
  }
}
