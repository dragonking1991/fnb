import {
  KITCHEN_LIMITS,
  type KitchenItemView,
  type KitchenTicketView,
  type OrderStatus,
} from '@fnb/contracts';
import { sql } from 'kysely';
import type { Tx } from '../../infra/database/database.js';
import { groupBy } from '../catalog/catalog.queries.js';

/** Lines the kitchen still has to finish. */
export const OPEN_KITCHEN_STATUSES = ['pending', 'preparing', 'ready'] as const;

/** Orders staff have confirmed and not cancelled; paid orders may still be cooking. */
export const KITCHEN_ORDER_STATUSES = [
  'open',
  'awaiting_payment',
  'paid',
] as const satisfies readonly OrderStatus[];

/**
 * A branch's kitchen tickets: the newest {@link KITCHEN_LIMITS.ticketsMax}
 * orders of the last {@link KITCHEN_LIMITS.ticketWindowHours} hours with
 * unfinished lines, oldest first — or the ticket of one order.
 */
export async function readKitchenTickets(
  trx: Tx,
  branchId: string,
  { orderId }: { orderId?: string } = {},
): Promise<KitchenTicketView[]> {
  let query = trx
    .selectFrom('orders as o')
    .leftJoin('dining_tables as t', (j) =>
      j
        .onRef('t.tenant_id', '=', 'o.tenant_id')
        .onRef('t.branch_id', '=', 'o.branch_id')
        .onRef('t.id', '=', 'o.table_id'),
    )
    .select(['o.id', 'o.code', 'o.table_id', 't.name as table_name', 'o.source', 'o.created_at'])
    .where('o.branch_id', '=', branchId)
    .where('o.status', 'in', KITCHEN_ORDER_STATUSES)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom('order_items as i')
          .select(sql.lit(1).as('one'))
          .whereRef('i.tenant_id', '=', 'o.tenant_id')
          .whereRef('i.order_id', '=', 'o.id')
          .where('i.kitchen_status', 'in', OPEN_KITCHEN_STATUSES),
      ),
    );
  query = orderId
    ? query.where('o.id', '=', orderId)
    : query.where(
        'o.created_at',
        '>',
        sql<Date>`now() - make_interval(hours => ${KITCHEN_LIMITS.ticketWindowHours})`,
      );
  const orders = (
    await query
      .orderBy('o.created_at', 'desc')
      .orderBy('o.id', 'desc')
      .limit(KITCHEN_LIMITS.ticketsMax)
      .execute()
  ).reverse();
  if (orders.length === 0) return [];

  const items = await trx
    .selectFrom('order_items')
    .select(['id', 'order_id', 'name_snapshot', 'quantity', 'note', 'kitchen_status'])
    .where('branch_id', '=', branchId)
    .where(
      'order_id',
      'in',
      orders.map((o) => o.id),
    )
    .where('kitchen_status', 'in', OPEN_KITCHEN_STATUSES)
    .orderBy('created_at')
    .orderBy('id')
    .execute();
  const options = await trx
    .selectFrom('order_item_modifiers as om')
    .innerJoin('order_items as i', (j) =>
      j.onRef('i.tenant_id', '=', 'om.tenant_id').onRef('i.id', '=', 'om.order_item_id'),
    )
    .select(['om.order_item_id', 'om.name_snapshot', 'om.group_name_snapshot'])
    .where('i.branch_id', '=', branchId)
    .where(
      'i.order_id',
      'in',
      orders.map((o) => o.id),
    )
    .where('i.kitchen_status', 'in', OPEN_KITCHEN_STATUSES)
    .orderBy('om.id')
    .execute();
  const optionsByLine = groupBy(options, (o) => o.order_item_id);
  const byOrder = new Map<string, KitchenItemView[]>();
  for (const i of items) {
    const lines = byOrder.get(i.order_id) ?? [];
    lines.push({
      id: i.id,
      name: i.name_snapshot,
      quantity: i.quantity,
      note: i.note,
      kitchenStatus: i.kitchen_status,
      options: (optionsByLine.get(i.id) ?? []).map((o) => ({
        name: o.name_snapshot,
        groupName: o.group_name_snapshot,
      })),
    });
    byOrder.set(i.order_id, lines);
  }
  return orders.map((o) => ({
    orderId: o.id,
    code: o.code,
    tableId: o.table_id,
    tableName: o.table_name,
    source: o.source,
    createdAt: o.created_at.toISOString(),
    items: byOrder.get(o.id) ?? [],
  }));
}
