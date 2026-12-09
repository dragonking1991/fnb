import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  branchParamsSchema,
  createOrderRequestSchema,
  confirmQrOrderRequestSchema,
  idempotencyKeySchema,
  ORDER_LIST_LIMIT,
  orderListQuerySchema,
  type CreateOrderRequest,
  type KitchenTicketView,
  type OrderListQuery,
  type OrderListView,
  type OrderSummaryView,
  type OrderView,
  type PendingQrOrderView,
  type PrintJobEvent,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { readKitchenTickets } from '../kitchen/kitchen.queries.js';
import { announceKitchenTicket } from '../kitchen/kitchen.service.js';
import { announcePrintJob, queueAutoPrint } from '../printing/print-jobs.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { claimIdempotencyKey, requestHash, storeIdempotentResponse } from './idempotency.js';
import { OrdersService } from './orders.service.js';

const orderParamsSchema = z.strictObject({ branchId: z.uuid(), orderId: z.uuid() });

@Controller('v1/branches/:branchId/orders')
export class OrdersController {
  constructor(
    private readonly db: Database,
    private readonly orders: OrdersService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post()
  @RequirePermissions('order.create')
  async create(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body({ schema: createOrderRequestSchema }) body: CreateOrderRequest,
    @Client() client: ClientMeta,
  ): Promise<OrderView> {
    const key = idempotencyKeySchema.safeParse(idempotencyKey);
    if (!key.success)
      throw new ApiError(400, 'validation_failed', {
        errors: [{ path: 'Idempotency-Key', message: 'required' }],
      });
    const scope = `orders.create:${principal.userId}`;

    const { order, replay, ticket, print } = await this.db.withTenant(
      contextOf(principal, params.branchId),
      async (
        trx,
      ): Promise<{
        order: OrderView;
        replay: boolean;
        ticket?: KitchenTicketView | undefined;
        print?: PrintJobEvent | null;
      }> => {
        const claim = await claimIdempotencyKey<OrderView>(
          trx,
          principal.tenantId,
          scope,
          key.data,
          requestHash({ params, body }),
        );
        if (claim.replay) return { order: claim.response, replay: true };
        const created = await this.orders.create(trx, {
          tenantId: principal.tenantId,
          branchId: params.branchId,
          source: 'pos',
          status: 'open',
          tableId: body.tableId,
          createdBy: principal.userId,
          lines: body.items,
        });
        await storeIdempotentResponse(trx, scope, key.data, created);
        await this.audit.record(trx, principal.tenantId, {
          action: 'order.created',
          actorType: 'user',
          actorId: principal.userId,
          branchId: params.branchId,
          entityType: 'order',
          entityId: created.id,
          data: { totalVnd: created.totalVnd, items: created.items.length },
          ip: client.ip,
          requestId: client.requestId,
        });
        const [ticket] = await readKitchenTickets(trx, params.branchId, { orderId: created.id });
        const print = ticket
          ? await queueAutoPrint(
              trx,
              {
                tenantId: principal.tenantId,
                branchId: params.branchId,
                kind: 'kitchen_ticket',
                orderIds: [created.id],
                requestedBy: principal.userId,
              },
              'printKitchenTicketOnSend',
            )
          : null;
        return { order: created, replay: false, ticket, print };
      },
    );

    if (!replay) {
      this.realtime.emit(rooms.branchStaff(principal.tenantId, params.branchId), 'order.created', {
        orderId: order.id,
        code: order.code,
        tableId: order.tableId,
      });
      if (ticket) {
        announceKitchenTicket(this.realtime, principal.tenantId, {
          branchId: params.branchId,
          ...ticket,
        });
      }
      announcePrintJob(this.realtime, principal.tenantId, print);
    }
    return order;
  }

  /** The branch's orders of one local day, newest first. */
  @Get()
  @RequirePermissions('order.view')
  list(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: orderListQuerySchema }) query: OrderListQuery,
  ): Promise<OrderListView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const { rows: scope } = await sql<{ day: string; timezone: string }>`
        SELECT to_char(COALESCE(${query.day ?? null}::date, (now() AT TIME ZONE timezone)::date),
                       'YYYY-MM-DD') AS day, timezone
        FROM branches WHERE id = ${params.branchId}::uuid
      `.execute(trx);
      const branch = scope[0];
      if (!branch) throw ApiError.notFound();
      const { rows } = await sql<
        Omit<OrderSummaryView, 'createdAt' | 'closedAt'> & {
          createdAt: Date;
          closedAt: Date | null;
        }
      >`
        SELECT o.id, o.code, o.source, o.status, t.name AS "tableName",
               (SELECT count(*)::int FROM order_items i
                 WHERE i.tenant_id = o.tenant_id AND i.order_id = o.id
                   AND i.kitchen_status <> 'voided') AS "itemCount",
               o.total_vnd AS "totalVnd", o.paid_vnd AS "paidVnd",
               u.display_name AS "createdByName",
               o.created_at AS "createdAt", o.closed_at AS "closedAt"
        FROM orders o
        LEFT JOIN dining_tables t ON t.tenant_id = o.tenant_id AND t.id = o.table_id
        LEFT JOIN users u ON u.tenant_id = o.tenant_id AND u.id = o.created_by
        WHERE o.branch_id = ${params.branchId}::uuid
          AND o.created_at >= (${branch.day}::date::timestamp AT TIME ZONE ${branch.timezone})
          AND o.created_at < ((${branch.day}::date + 1)::timestamp AT TIME ZONE ${branch.timezone})
          AND (${query.status ?? null}::text IS NULL OR o.status::text = ${query.status ?? null})
          AND (${query.source ?? null}::text IS NULL OR o.source = ${query.source ?? null})
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT ${ORDER_LIST_LIMIT + 1}
      `.execute(trx);
      return {
        day: branch.day,
        timezone: branch.timezone,
        truncated: rows.length > ORDER_LIST_LIMIT,
        orders: rows.slice(0, ORDER_LIST_LIMIT).map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          closedAt: row.closedAt?.toISOString() ?? null,
        })),
      };
    });
  }

  @Get('pending-qr')
  @RequirePermissions('qr_ordering.confirm')
  pendingQr(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<PendingQrOrderView[]> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const orders = await trx
        .selectFrom('orders as o')
        .leftJoin('dining_tables as t', (join) =>
          join.onRef('t.tenant_id', '=', 'o.tenant_id').onRef('t.id', '=', 'o.table_id'),
        )
        .select([
          'o.id',
          'o.code',
          'o.table_id',
          't.name as table_name',
          'o.total_vnd',
          'o.version',
          'o.created_at',
        ])
        .where('o.branch_id', '=', params.branchId)
        .where('o.source', '=', 'qr')
        .where('o.status', '=', 'pending_confirmation')
        .orderBy('o.created_at')
        .orderBy('o.id')
        .limit(50)
        .execute();
      return orders.map((order) => ({
        id: order.id,
        code: order.code,
        tableId: order.table_id,
        tableName: order.table_name,
        totalVnd: order.total_vnd,
        version: order.version,
        createdAt: order.created_at.toISOString(),
      }));
    });
  }

  @Post(':orderId/confirm')
  @HttpCode(200)
  @RequirePermissions('qr_ordering.confirm')
  async confirmQr(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: orderParamsSchema }) params: z.infer<typeof orderParamsSchema>,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body({ schema: confirmQrOrderRequestSchema })
    body: z.infer<typeof confirmQrOrderRequestSchema>,
    @Client() client: ClientMeta,
  ): Promise<OrderView> {
    const key = idempotencyKeySchema.safeParse(idempotencyKey);
    if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
    const scope = `orders.confirm:${principal.userId}`;
    const result = await this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<OrderView>(
        trx,
        principal.tenantId,
        scope,
        key.data,
        requestHash({ params, body }),
      );
      if (claim.replay) return { order: claim.response, replay: true };
      const pending = await trx
        .selectFrom('orders')
        .select(['id', 'status', 'source', 'version'])
        .where('id', '=', params.orderId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!pending) throw ApiError.notFound();
      if (pending.version !== body.version)
        throw ApiError.conflict('conflict', 'order_version_changed');
      if (pending.source !== 'qr' || pending.status !== 'pending_confirmation')
        throw ApiError.conflict('conflict', 'order_not_pending');
      await trx
        .updateTable('orders')
        .set({ status: 'open' })
        .where('id', '=', pending.id)
        .execute();
      const order = await this.orders.read(trx, pending.id);
      await storeIdempotentResponse(trx, scope, key.data, order);
      await this.audit.record(trx, principal.tenantId, {
        action: 'order.qr_confirmed',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'order',
        entityId: order.id,
        data: { totalVnd: order.totalVnd },
        ip: client.ip,
        requestId: client.requestId,
      });
      const [ticket] = await readKitchenTickets(trx, params.branchId, { orderId: order.id });
      const print = ticket
        ? await queueAutoPrint(
            trx,
            {
              tenantId: principal.tenantId,
              branchId: params.branchId,
              kind: 'kitchen_ticket',
              orderIds: [order.id],
              requestedBy: principal.userId,
            },
            'printKitchenTicketOnSend',
          )
        : null;
      return { order, replay: false, ticket, print };
    });
    if (!result.replay) {
      this.realtime.emit(rooms.branchStaff(principal.tenantId, params.branchId), 'order.updated', {
        branchId: params.branchId,
        orderId: result.order.id,
        tableId: result.order.tableId,
        status: result.order.status,
      });
      if (result.ticket)
        announceKitchenTicket(this.realtime, principal.tenantId, {
          branchId: params.branchId,
          ...result.ticket,
        });
      if ('print' in result) announcePrintJob(this.realtime, principal.tenantId, result.print);
    }
    return result.order;
  }

  @Get(':orderId')
  @RequirePermissions('order.view')
  get(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: orderParamsSchema }) params: z.infer<typeof orderParamsSchema>,
  ): Promise<OrderView> {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      this.orders.read(trx, params.orderId),
    );
  }
}
