import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import {
  branchParamsSchema,
  createOrderRequestSchema,
  idempotencyKeySchema,
  type CreateOrderRequest,
  type OrderView,
} from '@fnb/contracts';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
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

    const { order, replay } = await this.db.withTenant(
      contextOf(principal, params.branchId),
      async (trx) => {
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
        return { order: created, replay: false };
      },
    );

    if (!replay) {
      this.realtime.emit(rooms.branchStaff(principal.tenantId, params.branchId), 'order.created', {
        orderId: order.id,
        code: order.code,
        tableId: order.tableId,
      });
      this.realtime.emit(
        rooms.branchKitchen(principal.tenantId, params.branchId),
        'kitchen.ticket',
        {
          orderId: order.id,
          code: order.code,
          items: order.items.map((i) => ({
            id: i.id,
            name: i.name,
            quantity: i.quantity,
            note: i.note,
          })),
        },
      );
      this.realtime.emit(rooms.branchPrintHub(principal.tenantId, params.branchId), 'print.job', {
        jobId: `kitchen:${order.id}`,
        kind: 'kitchen_ticket',
        orderId: order.id,
      });
    }
    return order;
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
