import { Injectable } from '@nestjs/common';
import type { OrderStatus, OrderView } from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';

export interface NewOrderLine {
  readonly productId: string;
  readonly quantity: number;
  readonly note?: string | undefined;
}

export interface CreateOrderInput {
  readonly tenantId: string;
  readonly branchId: string;
  readonly source: 'pos' | 'waiter' | 'qr';
  readonly status: Extract<OrderStatus, 'open' | 'pending_confirmation'>;
  readonly tableId?: string | undefined;
  readonly tableSessionId?: string | null;
  readonly createdBy: string | null;
  readonly lines: readonly NewOrderLine[];
}

/** Order creation shared by staff and QR flows. Prices come from the catalog only. */
@Injectable()
export class OrdersService {
  async create(trx: Tx, input: CreateOrderInput): Promise<OrderView> {
    const productIds = [...new Set(input.lines.map((l) => l.productId))];
    const products = await trx
      .selectFrom('products')
      .select(['id', 'name', 'price_vnd'])
      .where('id', 'in', productIds)
      .where('is_active', '=', true)
      .where('is_available', '=', true)
      .execute();
    const byId = new Map(products.map((p) => [p.id, p]));
    const missing = productIds.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      throw ApiError.validation(
        missing.map((id) => ({ path: 'items', message: `product_unavailable:${id}` })),
      );
    }

    let tableSessionId = input.tableSessionId ?? null;
    if (input.tableId && tableSessionId === null && input.createdBy) {
      tableSessionId = await this.openTableSession(
        trx,
        input.tenantId,
        input.branchId,
        input.tableId,
        input.createdBy,
      );
    }

    const code = await this.nextOrderCode(trx, input.tenantId, input.branchId);
    const order = await trx
      .insertInto('orders')
      .values({
        tenant_id: input.tenantId,
        branch_id: input.branchId,
        code,
        source: input.source,
        status: input.status,
        table_id: input.tableId ?? null,
        table_session_id: tableSessionId,
        created_by: input.createdBy,
        updated_at: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('order_items')
      .values(
        input.lines.map((line) => {
          const product = byId.get(line.productId)!;
          return {
            tenant_id: input.tenantId,
            branch_id: input.branchId,
            order_id: order.id,
            product_id: product.id,
            name_snapshot: product.name,
            unit_price_vnd: product.price_vnd,
            quantity: line.quantity,
            note: line.note ? line.note : null,
            created_by: input.createdBy,
          };
        }),
      )
      .execute();

    return this.read(trx, order.id);
  }

  async read(trx: Tx, orderId: string): Promise<OrderView> {
    const order = await trx
      .selectFrom('orders')
      .select([
        'id',
        'code',
        'status',
        'table_id',
        'subtotal_vnd',
        'discount_vnd',
        'total_vnd',
        'version',
      ])
      .where('id', '=', orderId)
      .executeTakeFirst();
    if (!order) throw ApiError.notFound();
    const items = await trx
      .selectFrom('order_items')
      .select([
        'id',
        'product_id',
        'name_snapshot',
        'unit_price_vnd',
        'quantity',
        'note',
        'kitchen_status',
      ])
      .where('order_id', '=', orderId)
      .orderBy('created_at')
      .orderBy('id')
      .execute();
    return {
      id: order.id,
      code: order.code,
      status: order.status,
      tableId: order.table_id,
      subtotalVnd: order.subtotal_vnd,
      discountVnd: order.discount_vnd,
      totalVnd: order.total_vnd,
      version: order.version,
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        name: i.name_snapshot,
        unitPriceVnd: i.unit_price_vnd,
        quantity: i.quantity,
        note: i.note,
        kitchenStatus: i.kitchen_status,
      })),
    };
  }

  private async openTableSession(
    trx: Tx,
    tenantId: string,
    branchId: string,
    tableId: string,
    userId: string,
  ): Promise<string> {
    const table = await trx
      .selectFrom('dining_tables')
      .select('id')
      .where('id', '=', tableId)
      .where('branch_id', '=', branchId)
      .where('is_active', '=', true)
      .forUpdate()
      .executeTakeFirst();
    if (!table) throw ApiError.validation([{ path: 'tableId', message: 'table_not_found' }]);
    const open = await trx
      .selectFrom('table_sessions')
      .select('id')
      .where('table_id', '=', tableId)
      .where('status', '=', 'open')
      .executeTakeFirst();
    if (open) return open.id;
    const session = await trx
      .insertInto('table_sessions')
      .values({ tenant_id: tenantId, branch_id: branchId, table_id: tableId, opened_by: userId })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .updateTable('dining_tables')
      .set({ status: 'occupied' })
      .where('id', '=', tableId)
      .execute();
    return session.id;
  }

  /** Daily per-branch sequence in the branch's time zone: YYMMDD-0001. */
  private async nextOrderCode(trx: Tx, tenantId: string, branchId: string): Promise<string> {
    const { rows } = await sql<{ day: string; value: number }>`
      INSERT INTO order_counters AS c (tenant_id, branch_id, day, last_value)
      SELECT ${tenantId}::uuid, ${branchId}::uuid, (now() AT TIME ZONE b.timezone)::date, 1
        FROM branches b WHERE b.id = ${branchId}::uuid
      ON CONFLICT (tenant_id, branch_id, day) DO UPDATE SET last_value = c.last_value + 1
      RETURNING to_char(c.day, 'YYMMDD') AS day, c.last_value AS value`.execute(trx);
    const row = rows[0];
    if (!row) throw ApiError.notFound();
    return `${row.day}-${String(row.value).padStart(4, '0')}`;
  }
}
