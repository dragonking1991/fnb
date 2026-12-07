import { Injectable } from '@nestjs/common';
import {
  checkOptionPicks,
  optionGroupIndex,
  pickedOptions,
  type OrderItemOptionView,
  type OrderStatus,
  type OrderView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';
import { groupBy, readMenu } from '../catalog/catalog.queries.js';

export interface NewOrderLine {
  readonly productId: string;
  readonly quantity: number;
  readonly note?: string | undefined;
  readonly optionIds?: readonly string[] | undefined;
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

/**
 * Order creation shared by staff and QR flows. Lines and options are checked
 * against the branch's menu here (friendly errors); the database then copies
 * names and prices from the catalog and re-checks every rule (migration 0009).
 */
@Injectable()
export class OrdersService {
  async create(trx: Tx, input: CreateOrderInput): Promise<OrderView> {
    const menu = await readMenu(trx, input.branchId, {
      productIds: [...new Set(input.lines.map((l) => l.productId))],
    });
    const products = new Map(menu.categories.flatMap((c) => c.products).map((p) => [p.id, p]));
    const groups = optionGroupIndex(menu);
    const problems: { path: string; message: string }[] = [];
    const unavailable = new Set<string>();
    input.lines.forEach((line, i) => {
      const product = products.get(line.productId);
      if (!product?.available) {
        if (!unavailable.has(line.productId)) {
          unavailable.add(line.productId);
          problems.push({ path: 'items', message: `product_unavailable:${line.productId}` });
        }
        return;
      }
      for (const message of checkOptionPicks(product, groups, line.optionIds ?? [])) {
        problems.push({ path: `items.${i}.optionIds`, message });
      }
    });
    if (problems.length > 0) throw ApiError.validation(problems);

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

    const lines = await trx
      .insertInto('order_items')
      .values(
        input.lines.map((line) => ({
          tenant_id: input.tenantId,
          branch_id: input.branchId,
          order_id: order.id,
          product_id: line.productId,
          quantity: line.quantity,
          note: line.note ? line.note : null,
          created_by: input.createdBy,
        })),
      )
      .returning('id')
      .execute();
    // uuidv7 ids grow within a session, so sorted ids follow the inserted rows.
    const lineIds = lines.map((l) => l.id).sort();
    const options = input.lines.flatMap((line, i) =>
      pickedOptions(products.get(line.productId)!, groups, line.optionIds ?? []).map(
        ({ option }) => ({
          tenant_id: input.tenantId,
          branch_id: input.branchId,
          order_item_id: lineIds[i]!,
          modifier_id: option.id,
        }),
      ),
    );
    if (options.length > 0) await trx.insertInto('order_item_modifiers').values(options).execute();

    return this.read(trx, order.id);
  }

  /** An empty staff round on a table, used to split a bill (lines are moved in, never copied). */
  async createEmptyRound(
    trx: Tx,
    input: {
      readonly tenantId: string;
      readonly branchId: string;
      readonly tableId: string;
      readonly tableSessionId: string | null;
      readonly createdBy: string;
    },
  ): Promise<string> {
    const code = await this.nextOrderCode(trx, input.tenantId, input.branchId);
    const order = await trx
      .insertInto('orders')
      .values({
        tenant_id: input.tenantId,
        branch_id: input.branchId,
        code,
        source: 'pos',
        status: 'open',
        table_id: input.tableId,
        table_session_id: input.tableSessionId,
        created_by: input.createdBy,
        updated_at: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return order.id;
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
        'paid_vnd',
        'version',
        'created_at',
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
        'void_reason',
      ])
      .where('order_id', '=', orderId)
      .orderBy('created_at')
      .orderBy('id')
      .execute();
    const options =
      items.length === 0
        ? []
        : await trx
            .selectFrom('order_item_modifiers')
            .select([
              'order_item_id',
              'modifier_id',
              'name_snapshot',
              'group_name_snapshot',
              'price_vnd',
            ])
            .where(
              'order_item_id',
              'in',
              items.map((i) => i.id),
            )
            .orderBy('id')
            .execute();
    const optionsByLine = groupBy(options, (o) => o.order_item_id);
    return {
      id: order.id,
      code: order.code,
      status: order.status,
      tableId: order.table_id,
      subtotalVnd: order.subtotal_vnd,
      discountVnd: order.discount_vnd,
      totalVnd: order.total_vnd,
      paidVnd: order.paid_vnd,
      version: order.version,
      createdAt: order.created_at.toISOString(),
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        name: i.name_snapshot,
        unitPriceVnd: i.unit_price_vnd,
        quantity: i.quantity,
        note: i.note,
        kitchenStatus: i.kitchen_status,
        voidReason: i.void_reason,
        options: (optionsByLine.get(i.id) ?? []).map((o): OrderItemOptionView => ({
          optionId: o.modifier_id,
          name: o.name_snapshot,
          groupName: o.group_name_snapshot,
          priceVnd: o.price_vnd,
        })),
      })),
    };
  }

  async openTableSession(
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
