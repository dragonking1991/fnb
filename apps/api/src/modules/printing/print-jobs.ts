import {
  PAYMENT_METHODS,
  PRINT_LIMITS,
  type OrderView,
  type PaymentMethod,
  type PrintDocumentView,
  type PrintJobEvent,
  type PrintJobKind,
  type PrintStation,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting } from '../app-config/module-state.js';
import { limitReached } from '../floor/floor.queries.js';
import type { OrdersService } from '../orders/orders.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';

export interface PrintJobInput {
  readonly tenantId: string;
  readonly branchId: string;
  readonly kind: PrintJobKind;
  readonly orderIds: readonly string[];
  /** Null for jobs nobody asked for in person (guest QR rounds, bank transfers). */
  readonly requestedBy: string | null;
}

/**
 * Files the next copy of a document (same kind, same rounds). Copies of one
 * document are serialised by an advisory lock; the unique index backs it up.
 */
export async function queuePrintJob(
  trx: Tx,
  input: PrintJobInput,
  options: { readonly firstOnly?: boolean } = {},
): Promise<PrintJobEvent | null> {
  const orderIds = [...new Set(input.orderIds.map((id) => id.toLowerCase()))].sort();
  if (orderIds.length === 0) return null;
  const lockKey = `print:${input.tenantId}:${input.kind}:${orderIds.join(',')}`;
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`.execute(trx);
  const { rows } = await sql<{ copy: number | null }>`
    SELECT max(copy)::int AS copy FROM print_jobs
     WHERE kind = ${input.kind} AND order_ids = ${orderIds}::uuid[]`.execute(trx);
  const last = rows[0]?.copy ?? 0;
  if (options.firstOnly && last > 0) return null;
  const copy = last + 1;
  if (copy > PRINT_LIMITS.copiesMax) throw limitReached(PRINT_LIMITS.copiesMax);
  const job = await trx
    .insertInto('print_jobs')
    .values({
      tenant_id: input.tenantId,
      branch_id: input.branchId,
      kind: input.kind,
      order_ids: orderIds,
      copy,
      requested_by: input.requestedBy,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { branchId: input.branchId, jobId: job.id, kind: input.kind, copy };
}

type AutoPrintSetting = 'printKitchenTicketOnSend' | 'printReceiptOnPayment';

/** Files the original print of a document when the printing module and its setting are on. */
export async function queueAutoPrint(
  trx: Tx,
  input: PrintJobInput,
  setting: AutoPrintSetting,
): Promise<PrintJobEvent | null> {
  const tenant = await trx
    .selectFrom('tenants')
    .select('plan')
    .where('id', '=', input.tenantId)
    .executeTakeFirst();
  if (!tenant) return null;
  const modules = await loadModuleState(trx, tenant.plan);
  if (!modules.enabled.has('printing') || !moduleSetting(modules, 'printing', setting, true))
    return null;
  return queuePrintJob(trx, input, { firstOnly: true });
}

/**
 * One receipt per payment that finishes rounds: it covers the rounds of
 * `orderIds` that are now fully paid, with every payment they received.
 */
export async function queueReceipt(
  trx: Tx,
  input: Omit<PrintJobInput, 'kind'>,
): Promise<PrintJobEvent | null> {
  if (input.orderIds.length === 0) return null;
  const paid = await trx
    .selectFrom('orders')
    .select('id')
    .where('id', 'in', input.orderIds)
    .where('branch_id', '=', input.branchId)
    .where('status', '=', 'paid')
    .execute();
  if (paid.length === 0) return null;
  return queueAutoPrint(
    trx,
    { ...input, kind: 'receipt', orderIds: paid.map((o) => o.id) },
    'printReceiptOnPayment',
  );
}

/** Tells the branch's print hubs (after commit) that a job is waiting. */
export function announcePrintJob(
  realtime: RealtimeService,
  tenantId: string,
  job: PrintJobEvent | null | undefined,
): void {
  if (!job) return;
  realtime.emit(rooms.branchPrintHub(tenantId, job.branchId), 'print.job', { ...job });
}

export interface PrintJobRow {
  readonly id: string;
  readonly branch_id: string;
  readonly kind: PrintJobKind;
  readonly order_ids: string[];
  readonly copy: number;
  readonly requested_by: string | null;
  readonly created_at: Date;
}

const sum = (orders: readonly OrderView[], pick: (o: OrderView) => number) =>
  orders.reduce((n, o) => n + pick(o), 0);

/** Everything a hub needs to render the job, read in the claimer's RLS context. */
export async function readPrintDocument(
  trx: Tx,
  orders: OrdersService,
  job: PrintJobRow,
): Promise<PrintDocumentView> {
  const branch = await trx
    .selectFrom('branches as b')
    .innerJoin('tenants as t', 't.id', 'b.tenant_id')
    .select(['t.name as shop_name', 'b.name as branch_name', 'b.address'])
    .where('b.id', '=', job.branch_id)
    .executeTakeFirst();
  if (!branch) throw ApiError.notFound();
  const views: OrderView[] = [];
  for (const id of job.order_ids) views.push(await orders.read(trx, id));
  views.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const tableId = views.find((o) => o.tableId)?.tableId ?? null;
  const table = tableId
    ? await trx
        .selectFrom('dining_tables')
        .select('name')
        .where('id', '=', tableId)
        .executeTakeFirst()
    : undefined;
  const staff = job.requested_by
    ? await trx
        .selectFrom('users')
        .select('display_name')
        .where('id', '=', job.requested_by)
        .executeTakeFirst()
    : undefined;

  const itemIds = views.flatMap((o) => o.items.map((i) => i.id));
  const stationRows =
    itemIds.length === 0
      ? []
      : await trx
          .selectFrom('order_items as oi')
          .leftJoin('products as p', 'p.id', 'oi.product_id')
          .leftJoin('menu_categories as c', 'c.id', 'p.category_id')
          .select(['oi.id', 'c.station'])
          .where('oi.id', 'in', itemIds)
          .execute();
  const stations: Record<string, PrintStation> = {};
  for (const row of stationRows) stations[row.id] = row.station ?? 'kitchen';

  const paymentRows = await trx
    .selectFrom('payments')
    .select(['method', (eb) => eb.fn.sum<string>('amount_vnd').as('amount')])
    .where('order_id', 'in', job.order_ids)
    .groupBy('method')
    .execute();
  const byMethod = new Map(paymentRows.map((r) => [r.method, Number(r.amount)]));
  const payments: { method: PaymentMethod; amountVnd: number }[] = [];
  for (const method of PAYMENT_METHODS) {
    const amountVnd = byMethod.get(method) ?? 0;
    if (amountVnd !== 0) payments.push({ method, amountVnd });
  }

  const totalVnd = sum(views, (o) => o.totalVnd);
  const paidVnd = sum(views, (o) => o.paidVnd);
  return {
    jobId: job.id,
    kind: job.kind,
    copy: job.copy,
    shopName: branch.shop_name,
    branchName: branch.branch_name,
    branchAddress: branch.address,
    tableName: table?.name ?? null,
    staffName: staff?.display_name ?? null,
    createdAt: job.created_at.toISOString(),
    orders: views,
    stations,
    payments,
    subtotalVnd: sum(views, (o) => o.subtotalVnd),
    discountVnd: sum(views, (o) => o.discountVnd),
    totalVnd,
    paidVnd,
    dueVnd: Math.max(0, totalVnd - paidVnd),
  };
}
