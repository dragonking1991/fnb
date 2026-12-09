import { Injectable } from '@nestjs/common';
import {
  TABLE_BILL_LIMITS,
  type MoveTableRequest,
  type OrderStatus,
  type OrderView,
  type RoundsSnapshot,
  type SplitOrderRequest,
  type TableBillView,
  type TableDiscountRequest,
  type TableMovedView,
  type TablePaymentRequest,
  type TablePaymentView,
  type VoidItemRequest,
} from '@fnb/contracts';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';
import { closePaidTable } from '../payments/close-paid-table.js';
import type { Approver } from './approval.service.js';
import { OrdersService } from './orders.service.js';

/** Rounds a cashier can act on; QR rounds wait for confirmation first. */
const PAYABLE: readonly OrderStatus[] = ['open', 'awaiting_payment'];
const UNPAID = ['open', 'awaiting_payment', 'pending_confirmation'] as const;

interface Round {
  readonly id: string;
  readonly status: OrderStatus;
  readonly version: number;
  readonly subtotal_vnd: number;
  readonly discount_vnd: number;
  readonly total_vnd: number;
  readonly paid_vnd: number;
  readonly table_session_id: string | null;
}

export interface Actor {
  readonly tenantId: string;
  readonly branchId: string;
  readonly userId: string;
}

export interface VoidOutcome {
  readonly order: OrderView;
  readonly line: { readonly id: string; readonly name: string; readonly amountVnd: number };
}

export interface DiscountOutcome {
  readonly bill: TableBillView;
  readonly changed: readonly { readonly orderId: string; readonly discountVnd: number }[];
}

export interface SplitOutcome {
  readonly bill: TableBillView;
  readonly newOrderId: string;
  readonly tableId: string;
}

export interface PaymentOutcome {
  readonly payment: TablePaymentView;
  readonly parts: readonly { readonly orderId: string; readonly amountVnd: number }[];
  readonly shiftId: string;
}

const isPayable = (r: { status: OrderStatus }) => PAYABLE.includes(r.status);

/**
 * Picks the snapshot's rounds from the payable ones (oldest first). Any round
 * added, changed or gone since the cashier looked fails the whole request.
 */
function pickRounds(payable: readonly Round[], snapshot: RoundsSnapshot, whole: boolean): Round[] {
  const byId = new Map(payable.map((r) => [r.id, r]));
  for (const s of snapshot) {
    if (byId.get(s.orderId)?.version !== s.version) throw ApiError.conflict('bill_changed');
  }
  if (whole && snapshot.length !== payable.length) throw ApiError.conflict('bill_changed');
  const picked = new Set(snapshot.map((s) => s.orderId));
  return payable.filter((r) => picked.has(r.id));
}

/** Per-round discounts for the whole bill (each capped so the total never drops below what was paid). */
function allocateDiscount(rounds: readonly Round[], kind: 'percent' | 'amount', value: number) {
  let left = value;
  return rounds.map((r) => {
    const cap = r.subtotal_vnd - r.paid_vnd;
    let discount: number;
    if (kind === 'percent') {
      discount = Math.floor((r.subtotal_vnd * value) / 100);
      if (discount > cap) throw ApiError.conflict('discount_too_large');
    } else {
      discount = Math.min(left, cap);
      left -= discount;
    }
    return { round: r, discount };
  });
}

/**
 * Counter operations on a table's bill (all unpaid rounds of one table):
 * approved voids and discounts, moving or merging tables, splitting a round,
 * and taking payment in several tenders. Every request names the rounds and
 * versions it was based on; the database re-checks the money and approvals.
 *
 * Lock order matches the payment paths: rounds, then shift, then tables.
 */
@Injectable()
export class TableOpsService {
  constructor(private readonly orders: OrdersService) {}

  async bill(trx: Tx, branchId: string, tableId: string): Promise<TableBillView> {
    const table = await trx
      .selectFrom('dining_tables')
      .select(['id', 'name', 'status'])
      .where('id', '=', tableId)
      .where('branch_id', '=', branchId)
      .executeTakeFirst();
    if (!table) throw ApiError.notFound();
    const rounds = await trx
      .selectFrom('orders')
      .select('id')
      .where('branch_id', '=', branchId)
      .where('table_id', '=', tableId)
      .where('status', 'in', UNPAID)
      .orderBy('created_at')
      .orderBy('id')
      .limit(TABLE_BILL_LIMITS.roundsMax)
      .execute();
    const orders: OrderView[] = [];
    for (const round of rounds) orders.push(await this.orders.read(trx, round.id));
    const payable = orders.filter(isPayable);
    const sum = (pick: (o: OrderView) => number) => payable.reduce((n, o) => n + pick(o), 0);
    const totalVnd = sum((o) => o.totalVnd);
    const paidVnd = sum((o) => o.paidVnd);
    return {
      table: { id: table.id, name: table.name, status: table.status },
      orders,
      subtotalVnd: sum((o) => o.subtotalVnd),
      discountVnd: sum((o) => o.discountVnd),
      totalVnd,
      paidVnd,
      dueVnd: totalVnd - paidVnd,
    };
  }

  async voidItem(
    trx: Tx,
    actor: Actor,
    orderId: string,
    itemId: string,
    body: VoidItemRequest,
    approver: Approver,
  ): Promise<VoidOutcome> {
    const order = await trx
      .selectFrom('orders')
      .select(['id', 'status', 'version', 'subtotal_vnd', 'discount_vnd', 'paid_vnd', 'table_id'])
      .where('id', '=', orderId)
      .where('branch_id', '=', actor.branchId)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw ApiError.notFound();
    if (!isPayable(order)) throw ApiError.conflict('conflict', 'order_not_open');
    if (order.version !== body.version) throw ApiError.conflict('stale_version');
    const line = await trx
      .selectFrom('order_items')
      .select(['id', 'name_snapshot', 'quantity', 'unit_price_vnd', 'kitchen_status'])
      .where('id', '=', itemId)
      .where('order_id', '=', order.id)
      .executeTakeFirst();
    if (!line) throw ApiError.notFound();
    if (line.kitchen_status === 'voided') throw ApiError.conflict('conflict', 'item_voided');
    const options = await trx
      .selectFrom('order_item_modifiers')
      .select(['price_vnd', 'quantity'])
      .where('order_item_id', '=', line.id)
      .execute();
    const amountVnd =
      line.quantity *
      (line.unit_price_vnd + options.reduce((n, o) => n + o.price_vnd * o.quantity, 0));
    const subtotal = order.subtotal_vnd - amountVnd;
    if (order.discount_vnd > subtotal) throw ApiError.conflict('discount_too_large');
    if (subtotal - order.discount_vnd < order.paid_vnd) throw ApiError.conflict('refund_required');

    await trx
      .updateTable('order_items')
      .set({
        kitchen_status: 'voided',
        voided_at: new Date(),
        voided_by: actor.userId,
        void_reason: body.reason,
        void_approved_by: approver.userId,
      })
      .where('id', '=', line.id)
      .execute();
    if (subtotal === 0 && order.paid_vnd === 0) {
      await trx
        .updateTable('orders')
        .set({ status: 'cancelled', updated_at: new Date() })
        .where('id', '=', order.id)
        .execute();
    }
    const after = await this.orders.read(trx, order.id);
    if (!isPayable(after)) await closePaidTable(trx, order, new Date());
    return { order: after, line: { id: line.id, name: line.name_snapshot, amountVnd } };
  }

  async discount(
    trx: Tx,
    actor: Actor,
    tableId: string,
    body: TableDiscountRequest,
    approver: Approver | null,
  ): Promise<DiscountOutcome> {
    const rounds = pickRounds(
      (await this.lockRounds(trx, actor.branchId, tableId)).filter(isPayable),
      body.rounds,
      true,
    );
    const plan = allocateDiscount(rounds, body.kind, body.value);
    if (body.kind === 'amount' && plan.reduce((n, p) => n + p.discount, 0) !== body.value)
      throw ApiError.conflict('discount_too_large');

    const changed: { orderId: string; discountVnd: number }[] = [];
    let closed = false;
    for (const { round, discount } of plan) {
      if (discount === round.discount_vnd) continue;
      await trx
        .insertInto('order_discounts')
        .values({
          tenant_id: actor.tenantId,
          branch_id: actor.branchId,
          order_id: round.id,
          amount_vnd: discount,
          percent: body.kind === 'percent' ? body.value : null,
          reason: body.reason,
          requested_by: actor.userId,
          approved_by: approver?.userId ?? null,
        })
        .execute();
      // A fully comped round has nothing left to collect and closes as paid.
      const comped = discount > 0 && discount === round.subtotal_vnd && round.paid_vnd === 0;
      const updated = await trx
        .updateTable('orders')
        .set({ discount_vnd: discount, ...(comped ? { status: 'paid' as const } : {}) })
        .where('id', '=', round.id)
        .returning('status')
        .executeTakeFirstOrThrow();
      closed ||= updated.status === 'paid';
      changed.push({ orderId: round.id, discountVnd: discount });
    }
    if (closed) await closePaidTable(trx, { table_id: tableId }, new Date());
    return { bill: await this.bill(trx, actor.branchId, tableId), changed };
  }

  /** `transfer` needs a free table; `merge` joins the bill of a busy one. */
  async move(
    trx: Tx,
    actor: Actor,
    tableId: string,
    body: MoveTableRequest,
    mode: 'transfer' | 'merge',
  ): Promise<TableMovedView> {
    if (body.targetTableId === tableId)
      throw ApiError.validation([{ path: 'targetTableId', message: 'same_table' }]);
    const all = await this.lockRounds(trx, actor.branchId, tableId);
    if (all.some((r) => r.status === 'pending_confirmation'))
      throw ApiError.conflict('qr_round_pending');
    const rounds = pickRounds(all, body.rounds, true);

    const tables = new Map<string, { status: string; is_active: boolean }>();
    for (const id of [tableId, body.targetTableId].sort()) {
      const table = await trx
        .selectFrom('dining_tables')
        .select(['id', 'status', 'is_active'])
        .where('id', '=', id)
        .where('branch_id', '=', actor.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (table) tables.set(id, table);
    }
    const target = tables.get(body.targetTableId);
    if (!tables.has(tableId)) throw ApiError.notFound();
    if (!target?.is_active)
      throw ApiError.validation([{ path: 'targetTableId', message: 'table_not_found' }]);
    const targetRounds = await trx
      .selectFrom('orders')
      .select('status')
      .where('branch_id', '=', actor.branchId)
      .where('table_id', '=', body.targetTableId)
      .where('status', 'in', UNPAID)
      .execute();
    const free = target.status === 'available' && targetRounds.length === 0;
    const busy =
      targetRounds.length > 0 ||
      target.status === 'occupied' ||
      target.status === 'awaiting_payment';
    if (mode === 'transfer' ? !free : !busy) throw ApiError.conflict('table_unavailable');

    const sessionId = await this.orders.openTableSession(
      trx,
      actor.tenantId,
      actor.branchId,
      body.targetTableId,
      actor.userId,
    );
    const orderIds = rounds.map((r) => r.id);
    await trx
      .updateTable('orders')
      .set({ table_id: body.targetTableId, table_session_id: sessionId, updated_at: new Date() })
      .where('id', 'in', orderIds)
      .execute();
    const awaiting =
      target.status === 'awaiting_payment' ||
      [...rounds, ...targetRounds].some((r) => r.status === 'awaiting_payment');
    await trx
      .updateTable('dining_tables')
      .set({ status: awaiting ? 'awaiting_payment' : 'occupied' })
      .where('id', '=', body.targetTableId)
      .execute();
    // The source table is now empty: close its session and free it.
    await closePaidTable(trx, { table_id: tableId }, new Date());
    return { fromTableId: tableId, toTableId: body.targetTableId, orderIds };
  }

  /** Moves whole lines of one round into a new round on the same table (a separate bill). */
  async split(
    trx: Tx,
    actor: Actor,
    orderId: string,
    body: SplitOrderRequest,
  ): Promise<SplitOutcome> {
    const order = await trx
      .selectFrom('orders')
      .select([
        'id',
        'status',
        'version',
        'discount_vnd',
        'paid_vnd',
        'table_id',
        'table_session_id',
      ])
      .where('id', '=', orderId)
      .where('branch_id', '=', actor.branchId)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw ApiError.notFound();
    if (!isPayable(order)) throw ApiError.conflict('conflict', 'order_not_open');
    if (order.version !== body.version) throw ApiError.conflict('stale_version');
    if (!order.table_id)
      throw ApiError.validation([{ path: 'orderId', message: 'table_order_only' }]);
    if (order.paid_vnd > 0 || order.discount_vnd > 0) throw ApiError.conflict('round_locked');
    const lines = await trx
      .selectFrom('order_items')
      .select(['id', 'kitchen_status'])
      .where('order_id', '=', order.id)
      .where('kitchen_status', '<>', 'voided')
      .execute();
    const live = new Set(lines.map((l) => l.id));
    if (!body.itemIds.every((id) => live.has(id)))
      throw ApiError.validation([{ path: 'itemIds', message: 'item_not_found' }]);
    if (body.itemIds.length >= live.size)
      throw ApiError.validation([{ path: 'itemIds', message: 'nothing_left' }]);

    const newOrderId = await this.orders.createEmptyRound(trx, {
      tenantId: actor.tenantId,
      branchId: actor.branchId,
      tableId: order.table_id,
      tableSessionId: order.table_session_id,
      createdBy: actor.userId,
    });
    await trx
      .updateTable('order_items')
      .set({ order_id: newOrderId })
      .where('order_id', '=', order.id)
      .where('id', 'in', body.itemIds)
      .execute();
    return {
      bill: await this.bill(trx, actor.branchId, order.table_id),
      newOrderId,
      tableId: order.table_id,
    };
  }

  /** One tender (cash, card, other) against chosen rounds, oldest first. */
  async pay(
    trx: Tx,
    actor: Actor,
    tableId: string,
    body: TablePaymentRequest,
  ): Promise<PaymentOutcome> {
    const rounds = pickRounds(
      (await this.lockRounds(trx, actor.branchId, tableId)).filter(isPayable),
      body.rounds,
      false,
    );
    const due = rounds.reduce((n, r) => n + r.total_vnd - r.paid_vnd, 0);
    if (body.amountVnd > due) throw ApiError.conflict('amount_exceeds_due');
    if (body.amountVnd === 0 && due > 0)
      throw ApiError.validation([{ path: 'amountVnd', message: 'amount_required' }]);
    // Every tender is counted against the collector's own drawer session.
    const shift = await trx
      .selectFrom('shifts')
      .select('id')
      .where('branch_id', '=', actor.branchId)
      .where('opened_by', '=', actor.userId)
      .where('status', '=', 'open')
      .forUpdate()
      .executeTakeFirst();
    if (!shift) throw ApiError.conflict('shift_required');

    let left = body.amountVnd;
    const parts: { orderId: string; amountVnd: number }[] = [];
    for (const round of rounds) {
      const part = Math.min(left, round.total_vnd - round.paid_vnd);
      if (part <= 0) continue;
      await trx
        .insertInto('payments')
        .values({
          tenant_id: actor.tenantId,
          branch_id: actor.branchId,
          order_id: round.id,
          shift_id: shift.id,
          method: body.method,
          kind: 'payment',
          amount_vnd: part,
          received_by: actor.userId,
          approved_by: null,
          bank_transaction_id: null,
          payment_intent_id: null,
        })
        .execute();
      parts.push({ orderId: round.id, amountVnd: part });
      left -= part;
    }
    // Rounds of free items only have nothing to collect; settling the bill closes them.
    for (const round of rounds) {
      if (round.total_vnd !== 0 || round.paid_vnd !== 0) continue;
      const live = await trx
        .selectFrom('order_items')
        .select('id')
        .where('order_id', '=', round.id)
        .where('kitchen_status', '<>', 'voided')
        .limit(1)
        .executeTakeFirst();
      if (!live) continue;
      await trx.updateTable('orders').set({ status: 'paid' }).where('id', '=', round.id).execute();
      parts.push({ orderId: round.id, amountVnd: 0 });
    }
    await closePaidTable(trx, { table_id: tableId }, new Date());
    const table = await trx
      .selectFrom('dining_tables')
      .select('status')
      .where('id', '=', tableId)
      .executeTakeFirstOrThrow();
    return {
      payment: {
        amountVnd: body.amountVnd,
        changeVnd: body.receivedCashVnd === undefined ? 0 : body.receivedCashVnd - body.amountVnd,
        remainingVnd: due - body.amountVnd,
        tableReleased: table.status === 'available',
      },
      parts,
      shiftId: shift.id,
    };
  }

  /** Ids of the table's whole bill, exactly as on the requester's screen (to print it). */
  async billRounds(
    trx: Tx,
    branchId: string,
    tableId: string,
    snapshot: RoundsSnapshot,
  ): Promise<string[]> {
    const table = await trx
      .selectFrom('dining_tables')
      .select('id')
      .where('id', '=', tableId)
      .where('branch_id', '=', branchId)
      .executeTakeFirst();
    if (!table) throw ApiError.notFound();
    const payable = (await this.lockRounds(trx, branchId, tableId)).filter(isPayable);
    return pickRounds(payable, snapshot, true).map((r) => r.id);
  }

  private lockRounds(trx: Tx, branchId: string, tableId: string): Promise<Round[]> {
    return trx
      .selectFrom('orders')
      .select([
        'id',
        'status',
        'version',
        'subtotal_vnd',
        'discount_vnd',
        'total_vnd',
        'paid_vnd',
        'table_session_id',
      ])
      .where('branch_id', '=', branchId)
      .where('table_id', '=', tableId)
      .where('status', 'in', UNPAID)
      .orderBy('created_at')
      .orderBy('id')
      .forUpdate()
      .execute();
  }
}
