import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import {
  idempotencyKeySchema,
  branchParamsSchema,
  resolveTableQrRequestSchema,
  moveTableRequestSchema,
  orderItemParamsSchema,
  splitOrderRequestSchema,
  tableDiscountRequestSchema,
  tableParamsSchema,
  tablePaymentRequestSchema,
  voidItemRequestSchema,
  type KitchenItemsUpdatedEvent,
  type MoveTableRequest,
  type OrderView,
  type PrintJobEvent,
  type SplitOrderRequest,
  type TableBillView,
  type TableDiscountRequest,
  type TableMovedView,
  type TablePaymentRequest,
  type TablePaymentView,
  type VoidItemRequest,
  type TableQrView,
} from '@fnb/contracts';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { sha256 } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { announcePrintJob, queueReceipt } from '../printing/print-jobs.js';
import { RealtimeService, rooms, type RealtimeEvent } from '../realtime/realtime.service.js';
import { ApprovalService } from './approval.service.js';
import { claimIdempotencyKey, requestHash, storeIdempotentResponse } from './idempotency.js';
import { TableOpsService, type Actor } from './table-ops.service.js';

const splitParamsSchema = z.strictObject({ branchId: z.uuid(), orderId: z.uuid() });

type TableParams = z.infer<typeof tableParamsSchema>;

interface Emission {
  readonly kitchen?: boolean;
  readonly event: RealtimeEvent;
  readonly payload: Record<string, unknown>;
}

interface Outcome<T> {
  readonly result: T;
  readonly audit: {
    readonly action: string;
    readonly entityType: string;
    readonly entityId: string;
    readonly data: Record<string, unknown>;
  };
  readonly emit: readonly Emission[];
  /** Sent to the branch's print hubs after commit. */
  readonly print?: PrintJobEvent | null;
}

function keyOf(value: string | undefined): string {
  const key = idempotencyKeySchema.safeParse(value);
  if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return key.data;
}

function orderUpdated(branchId: string, order: Pick<OrderView, 'id' | 'tableId' | 'status'>) {
  return {
    event: 'order.updated',
    payload: { branchId, orderId: order.id, tableId: order.tableId, status: order.status },
  } as const;
}

function kitchenChanged(event: KitchenItemsUpdatedEvent): Emission {
  return { kitchen: true, event: 'kitchen.item_updated', payload: { ...event } };
}

/** Table bill: void and discount (with approval), transfer, merge, split and counter payments. */
@Controller('v1/branches/:branchId')
export class TableOpsController {
  constructor(
    private readonly db: Database,
    private readonly ops: TableOpsService,
    private readonly approvals: ApprovalService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post('tables/resolve-qr')
  @HttpCode(200)
  @RequireModule('qr_ordering')
  @RequirePermissions('table.view')
  resolveQr(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Body({ schema: resolveTableQrRequestSchema })
    body: z.infer<typeof resolveTableQrRequestSchema>,
  ): Promise<TableQrView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const table = await trx
        .selectFrom('dining_tables as t')
        .innerJoin('branches as b', 'b.id', 't.branch_id')
        .select([
          't.id as tableId',
          't.name as tableName',
          'b.id as branchId',
          'b.name as branchName',
        ])
        .where('t.branch_id', '=', params.branchId)
        .where('t.is_active', '=', true)
        .where('b.is_active', '=', true)
        .where('t.qr_token_hash', '=', sha256(body.token))
        .executeTakeFirst();
      if (!table) throw new ApiError(404, 'not_found');
      return table;
    });
  }

  @Get('tables/:tableId/bill')
  @RequirePermissions('order.view')
  bill(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
  ): Promise<TableBillView> {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      this.ops.bill(trx, params.branchId, params.tableId),
    );
  }

  @Post('orders/:orderId/items/:itemId/void')
  @HttpCode(200)
  @RequirePermissions('order.update')
  async voidItem(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: orderItemParamsSchema }) params: z.infer<typeof orderItemParamsSchema>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: voidItemRequestSchema }) body: VoidItemRequest,
    @Client() meta: ClientMeta,
  ): Promise<OrderView> {
    const requestKey = keyOf(key);
    const approver = await this.approvals.verify(
      principal,
      params.branchId,
      body.approval,
      'order.void_item',
      meta,
    );
    // The password never reaches the idempotency hash or the audit log.
    const { approval: _approval, ...safe } = body;
    return this.run(
      principal,
      params.branchId,
      meta,
      'orders.void',
      requestKey,
      { params, safe },
      async (trx, actor) => {
        const { order, line } = await this.ops.voidItem(
          trx,
          actor,
          params.orderId,
          params.itemId,
          body,
          approver,
        );
        return {
          result: order,
          audit: {
            action: 'order.item_voided',
            entityType: 'order',
            entityId: order.id,
            data: {
              itemId: line.id,
              name: line.name,
              amountVnd: line.amountVnd,
              reason: body.reason,
              approvedBy: approver.userId,
            },
          },
          emit: [
            orderUpdated(params.branchId, order),
            kitchenChanged({
              branchId: params.branchId,
              orderIds: [order.id],
              itemIds: [line.id],
              kitchenStatus: 'voided',
            }),
          ],
        };
      },
    );
  }

  @Post('tables/:tableId/discount')
  @HttpCode(200)
  @RequirePermissions('order.update')
  async discount(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: tableDiscountRequestSchema }) body: TableDiscountRequest,
    @Client() meta: ClientMeta,
  ): Promise<TableBillView> {
    const requestKey = keyOf(key);
    const approver =
      body.value > 0 && body.approval
        ? await this.approvals.verify(
            principal,
            params.branchId,
            body.approval,
            'order.discount',
            meta,
          )
        : null;
    const { approval: _approval, ...safe } = body;
    return this.run(
      principal,
      params.branchId,
      meta,
      'tables.discount',
      requestKey,
      { params, safe },
      async (trx, actor) => {
        const { bill, changed } = await this.ops.discount(
          trx,
          actor,
          params.tableId,
          body,
          approver,
        );
        return {
          result: bill,
          audit: {
            action: 'order.discounted',
            entityType: 'table',
            entityId: params.tableId,
            data: {
              kind: body.kind,
              value: body.value,
              reason: body.reason,
              approvedBy: approver?.userId ?? null,
              rounds: changed,
            },
          },
          emit: bill.orders
            .filter((o) => changed.some((c) => c.orderId === o.id))
            .map((o) => orderUpdated(params.branchId, o)),
        };
      },
    );
  }

  @Post('tables/:tableId/transfer')
  @HttpCode(200)
  @RequirePermissions('table.transfer')
  transfer(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: moveTableRequestSchema }) body: MoveTableRequest,
    @Client() meta: ClientMeta,
  ): Promise<TableMovedView> {
    return this.move(principal, params, keyOf(key), body, meta, 'transfer');
  }

  @Post('tables/:tableId/merge')
  @HttpCode(200)
  @RequirePermissions('table.transfer', 'order.split_merge')
  merge(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: moveTableRequestSchema }) body: MoveTableRequest,
    @Client() meta: ClientMeta,
  ): Promise<TableMovedView> {
    return this.move(principal, params, keyOf(key), body, meta, 'merge');
  }

  @Post('orders/:orderId/split')
  @HttpCode(200)
  @RequirePermissions('order.split_merge')
  split(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: splitParamsSchema }) params: z.infer<typeof splitParamsSchema>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: splitOrderRequestSchema }) body: SplitOrderRequest,
    @Client() meta: ClientMeta,
  ): Promise<TableBillView> {
    return this.run(
      principal,
      params.branchId,
      meta,
      'orders.split',
      keyOf(key),
      { params, body },
      async (trx, actor) => {
        const { bill, newOrderId, tableId } = await this.ops.split(
          trx,
          actor,
          params.orderId,
          body,
        );
        return {
          result: bill,
          audit: {
            action: 'order.split',
            entityType: 'order',
            entityId: params.orderId,
            data: { newOrderId, tableId, itemIds: body.itemIds },
          },
          emit: [
            ...bill.orders
              .filter((o) => o.id === params.orderId || o.id === newOrderId)
              .map((o) => orderUpdated(params.branchId, o)),
            kitchenChanged({
              branchId: params.branchId,
              orderIds: [params.orderId, newOrderId],
              itemIds: body.itemIds,
            }),
          ],
        };
      },
    );
  }

  @Post('tables/:tableId/payments')
  @HttpCode(200)
  @RequirePermissions('payment.collect', 'shift.open')
  pay(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: tablePaymentRequestSchema }) body: TablePaymentRequest,
    @Client() meta: ClientMeta,
  ): Promise<TablePaymentView> {
    return this.run(
      principal,
      params.branchId,
      meta,
      'tables.pay',
      keyOf(key),
      { params, body },
      async (trx, actor) => {
        const { payment, parts, shiftId } = await this.ops.pay(trx, actor, params.tableId, body);
        const print = await queueReceipt(trx, {
          tenantId: actor.tenantId,
          branchId: params.branchId,
          orderIds: parts.map((p) => p.orderId),
          requestedBy: actor.userId,
        });
        return {
          print,
          result: payment,
          audit: {
            action: 'payment.collected',
            entityType: 'table',
            entityId: params.tableId,
            data: { method: body.method, amountVnd: body.amountVnd, shiftId, rounds: parts },
          },
          emit: parts.map((p) => ({
            event: 'payment.succeeded',
            payload: {
              branchId: params.branchId,
              orderId: p.orderId,
              amountVnd: p.amountVnd,
              method: body.method,
            },
          })),
        };
      },
    );
  }

  private move(
    principal: Principal,
    params: TableParams,
    requestKey: string,
    body: MoveTableRequest,
    meta: ClientMeta,
    mode: 'transfer' | 'merge',
  ): Promise<TableMovedView> {
    return this.run(
      principal,
      params.branchId,
      meta,
      `tables.${mode}`,
      requestKey,
      { params, body },
      async (trx, actor) => {
        const moved = await this.ops.move(trx, actor, params.tableId, body, mode);
        return {
          result: moved,
          audit: {
            action: mode === 'transfer' ? 'table.transferred' : 'table.merged',
            entityType: 'table',
            entityId: params.tableId,
            data: { ...moved },
          },
          emit: [
            ...moved.orderIds.map((orderId) => ({
              event: 'order.updated' as const,
              payload: { branchId: params.branchId, orderId, tableId: moved.toTableId },
            })),
            kitchenChanged({ branchId: params.branchId, orderIds: moved.orderIds, itemIds: [] }),
          ],
        };
      },
    );
  }

  /** Idempotent, audited write; realtime events go out only for the first (non-replayed) call. */
  private async run<T>(
    principal: Principal,
    branchId: string,
    meta: ClientMeta,
    action: string,
    requestKey: string,
    hashed: unknown,
    work: (trx: Tx, actor: Actor) => Promise<Outcome<T>>,
  ): Promise<T> {
    const scope = `${action}:${principal.userId}`;
    const actor: Actor = { tenantId: principal.tenantId, branchId, userId: principal.userId };
    const outcome = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const claim = await claimIdempotencyKey<T>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash(hashed),
      );
      if (claim.replay) return { result: claim.response, emit: [] as readonly Emission[] };
      const done = await work(trx, actor);
      await storeIdempotentResponse(trx, scope, requestKey, done.result);
      await this.audit.record(trx, principal.tenantId, {
        ...done.audit,
        actorType: 'user',
        actorId: principal.userId,
        branchId,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return done;
    });
    for (const { kitchen, event, payload } of outcome.emit) {
      const staff = rooms.branchStaff(principal.tenantId, branchId);
      this.realtime.emit(
        kitchen ? [rooms.branchKitchen(principal.tenantId, branchId), staff] : staff,
        event,
        payload,
      );
    }
    if ('print' in outcome) announcePrintJob(this.realtime, principal.tenantId, outcome.print);
    return outcome.result;
  }
}
