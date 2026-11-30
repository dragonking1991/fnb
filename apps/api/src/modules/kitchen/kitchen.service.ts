import { Injectable } from '@nestjs/common';
import {
  canMoveKitchenItem,
  type KitchenItemsUpdated,
  type KitchenItemsUpdatedEvent,
  type KitchenTicketEvent,
  type KitchenTicketView,
  type UpdateKitchenItemsRequest,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { KITCHEN_ORDER_STATUSES, readKitchenTickets } from './kitchen.queries.js';

/** Sends a confirmed round to the kitchen screens and the kitchen printer. */
export function announceKitchenTicket(
  realtime: RealtimeService,
  tenantId: string,
  ticket: KitchenTicketEvent,
): void {
  realtime.emit(rooms.branchKitchen(tenantId, ticket.branchId), 'kitchen.ticket', { ...ticket });
  realtime.emit(rooms.branchPrintHub(tenantId, ticket.branchId), 'print.job', {
    jobId: `kitchen:${ticket.orderId}`,
    kind: 'kitchen_ticket',
    orderId: ticket.orderId,
  });
}

const kitchenOrder = new Set<string>(KITCHEN_ORDER_STATUSES);

/**
 * Kitchen display: what to cook and how far each line is. Progress is not
 * audited (dozens of taps per order); the database still refuses moves the
 * kitchen may not make, even on paid orders.
 */
@Injectable()
export class KitchenService {
  constructor(
    private readonly db: Database,
    private readonly realtime: RealtimeService,
  ) {}

  tickets(principal: Principal, branchId: string): Promise<KitchenTicketView[]> {
    return this.db.withTenant(contextOf(principal, branchId), (trx) =>
      readKitchenTickets(trx, branchId),
    );
  }

  async updateItems(
    principal: Principal,
    branchId: string,
    body: UpdateKitchenItemsRequest,
  ): Promise<KitchenItemsUpdated> {
    const moved = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      // Locked in id order so two screens updating overlapping lines cannot deadlock.
      const rows = await trx
        .selectFrom('order_items as i')
        .innerJoin('orders as o', (j) =>
          j.onRef('o.tenant_id', '=', 'i.tenant_id').onRef('o.id', '=', 'i.order_id'),
        )
        .select(['i.id', 'i.order_id', 'i.kitchen_status', 'o.status as order_status'])
        .where('i.branch_id', '=', branchId)
        .where('i.id', 'in', body.itemIds)
        .orderBy('i.id')
        .forUpdate('i')
        .execute();
      if (rows.length !== body.itemIds.length) throw ApiError.notFound();

      const blocked = rows.filter(
        (r) =>
          !kitchenOrder.has(r.order_status) || !canMoveKitchenItem(r.kitchen_status, body.status),
      );
      if (blocked.length > 0) {
        throw new ApiError(409, 'kitchen_move_not_allowed', {
          meta: { itemIds: blocked.map((r) => r.id) },
        });
      }
      // Same status is a no-op: two screens tapping at once must not fail.
      const moving = rows.filter((r) => r.kitchen_status !== body.status);
      if (moving.length > 0) {
        await trx
          .updateTable('order_items')
          .set({ kitchen_status: body.status })
          .where(
            'id',
            'in',
            moving.map((r) => r.id),
          )
          .execute();
      }
      return moving;
    });

    if (moved.length > 0) {
      const event: KitchenItemsUpdatedEvent = {
        branchId,
        orderIds: [...new Set(moved.map((r) => r.order_id))],
        itemIds: moved.map((r) => r.id),
        kitchenStatus: body.status,
      };
      this.realtime.emit(
        [
          rooms.branchKitchen(principal.tenantId, branchId),
          rooms.branchStaff(principal.tenantId, branchId),
        ],
        'kitchen.item_updated',
        { ...event },
      );
    }
    return { itemIds: body.itemIds, kitchenStatus: body.status };
  }
}
