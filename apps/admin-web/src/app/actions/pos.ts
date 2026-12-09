'use server';

import {
  closeShiftRequestSchema,
  collectCashRequestSchema,
  createOrderRequestSchema,
  idempotencyKeySchema,
  openShiftRequestSchema,
  cashVoucherRequestSchema,
  confirmQrOrderRequestSchema,
  moveTableRequestSchema,
  splitOrderRequestSchema,
  tableDiscountRequestSchema,
  tablePaymentRequestSchema,
  updateKitchenItemsRequestSchema,
  uuidSchema,
  voidItemRequestSchema,
  type CashPaymentView,
  type CashVoucherView,
  type KitchenItemsUpdated,
  type KitchenTicketView,
  type MenuView,
  type OrderListView,
  type OrderView,
  type PaymentIntentView,
  type PendingQrOrderView,
  type ShiftView,
  type TableBillView,
  type TableMovedView,
  type TablePaymentView,
  type TableView,
} from '@fnb/contracts';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { ApiProblem, apiFetch } from '@/lib/api';
import { qrSvgPath, type QrSvgPath } from '@/lib/qr-svg';

/*
 * Web POS (counter, waiter and kitchen screens in the browser). The API checks
 * every permission, module and branch again; these actions only validate the
 * shape and relay with the session held by this server (the browser never
 * sees a token). Writes take the browser's Idempotency-Key so the offline
 * outbox can resend them safely.
 */

const ids = (...values: unknown[]) => values.every((v) => uuidSchema.safeParse(v).success);
const keyOk = (key: unknown) => idempotencyKeySchema.safeParse(key).success;

async function relay<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() } as ActionResult<T>;
  } catch (error) {
    return failure(error);
  }
}

/** Reads that a disabled module or a missing permission turns into "not offered here". */
async function optional<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof ApiProblem &&
      ['module_disabled', 'plan_upgrade_required', 'forbidden'].includes(error.code)
    )
      return fallback;
    throw error;
  }
}

export interface PosSnapshot {
  readonly tables: readonly TableView[];
  readonly menu: MenuView;
  readonly shift: ShiftView | null;
  /** Unpaid rounds without a table (takeaway), newest first. */
  readonly takeaway: readonly {
    readonly id: string;
    readonly code: string;
    readonly dueVnd: number;
  }[];
  /** Guest QR orders waiting for staff (empty without `qr_ordering.confirm` or the module). */
  readonly pendingQr: readonly PendingQrOrderView[];
}

export async function posSnapshotAction(branchId: string): Promise<ActionResult<PosSnapshot>> {
  if (!ids(branchId)) return invalid();
  const base = `/v1/branches/${branchId}`;
  return relay(async () => {
    const [tables, menu, shift, open, awaiting, pendingQr] = await Promise.all([
      optional(() => apiFetch<TableView[]>(`${base}/tables`), []),
      apiFetch<MenuView>(`${base}/menu`),
      optional(() => apiFetch<ShiftView | null>(`${base}/shifts/current`), null),
      optional(() => apiFetch<OrderListView>(`${base}/orders?status=open`), null),
      optional(() => apiFetch<OrderListView>(`${base}/orders?status=awaiting_payment`), null),
      optional(() => apiFetch<PendingQrOrderView[]>(`${base}/orders/pending-qr`), []),
    ]);
    const takeaway = [...(open?.orders ?? []), ...(awaiting?.orders ?? [])]
      .filter((o) => o.tableName === null && o.totalVnd > o.paidVnd)
      .map((o) => ({ id: o.id, code: o.code, dueVnd: o.totalVnd - o.paidVnd }));
    return { tables, menu, shift: shift ?? null, takeaway, pendingQr };
  });
}

export async function tableBillAction(
  branchId: string,
  tableId: string,
): Promise<ActionResult<TableBillView>> {
  if (!ids(branchId, tableId)) return invalid();
  return relay(() => apiFetch<TableBillView>(`/v1/branches/${branchId}/tables/${tableId}/bill`));
}

export async function orderAction(
  branchId: string,
  orderId: string,
): Promise<ActionResult<OrderView>> {
  if (!ids(branchId, orderId)) return invalid();
  return relay(() => apiFetch<OrderView>(`/v1/branches/${branchId}/orders/${orderId}`));
}

export async function createOrderAction(
  branchId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<OrderView>> {
  const body = createOrderRequestSchema.safeParse(input);
  if (!ids(branchId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<OrderView>(`/v1/branches/${branchId}/orders`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function voidItemAction(
  branchId: string,
  orderId: string,
  itemId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<OrderView>> {
  const body = voidItemRequestSchema.safeParse(input);
  if (!ids(branchId, orderId, itemId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<OrderView>(`/v1/branches/${branchId}/orders/${orderId}/items/${itemId}/void`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function tableDiscountAction(
  branchId: string,
  tableId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<TableBillView>> {
  const body = tableDiscountRequestSchema.safeParse(input);
  if (!ids(branchId, tableId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<TableBillView>(`/v1/branches/${branchId}/tables/${tableId}/discount`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function tablePaymentAction(
  branchId: string,
  tableId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<TablePaymentView>> {
  const body = tablePaymentRequestSchema.safeParse(input);
  if (!ids(branchId, tableId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<TablePaymentView>(`/v1/branches/${branchId}/tables/${tableId}/payments`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

/** Takeaway rounds (no table) are paid in cash against the open shift. */
export async function cashPaymentAction(
  branchId: string,
  orderId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<CashPaymentView>> {
  const body = collectCashRequestSchema.safeParse(input);
  if (!ids(branchId, orderId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<CashPaymentView>(`/v1/branches/${branchId}/orders/${orderId}/cash-payment`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

/** VietQR for one round's exact balance; the QR is drawn here, the browser gets path data. */
export async function paymentIntentAction(
  branchId: string,
  orderId: string,
): Promise<ActionResult<{ intent: PaymentIntentView; qr: QrSvgPath }>> {
  if (!ids(branchId, orderId)) return invalid();
  return relay(async () => {
    const intent = await apiFetch<PaymentIntentView>(
      `/v1/branches/${branchId}/orders/${orderId}/payment-intents`,
      { method: 'POST', body: {} },
    );
    return { intent, qr: qrSvgPath(intent.qrPayload) };
  });
}

export async function kitchenTicketsAction(
  branchId: string,
): Promise<ActionResult<KitchenTicketView[]>> {
  if (!ids(branchId)) return invalid();
  return relay(() => apiFetch<KitchenTicketView[]>(`/v1/branches/${branchId}/kitchen/tickets`));
}

/** Same status twice is a no-op on the server, so a resend is harmless. */
export async function kitchenUpdateAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<KitchenItemsUpdated>> {
  const body = updateKitchenItemsRequestSchema.safeParse(input);
  if (!ids(branchId)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<KitchenItemsUpdated>(`/v1/branches/${branchId}/kitchen/items`, {
      method: 'PATCH',
      body: body.data,
    }),
  );
}

export async function openShiftAction(
  branchId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<ShiftView>> {
  const body = openShiftRequestSchema.safeParse(input);
  if (!ids(branchId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<ShiftView>(`/v1/branches/${branchId}/shifts`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function closeShiftAction(
  branchId: string,
  shiftId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<ShiftView>> {
  const body = closeShiftRequestSchema.safeParse(input);
  if (!ids(branchId, shiftId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<ShiftView>(`/v1/branches/${branchId}/shifts/${shiftId}/close`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function createVoucherAction(
  branchId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<CashVoucherView>> {
  const body = cashVoucherRequestSchema.safeParse(input);
  if (!ids(branchId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<CashVoucherView>(`/v1/branches/${branchId}/cash-vouchers`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function confirmQrAction(
  branchId: string,
  orderId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<OrderView>> {
  const body = confirmQrOrderRequestSchema.safeParse(input);
  if (!ids(branchId, orderId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<OrderView>(`/v1/branches/${branchId}/orders/${orderId}/confirm`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

/** `transfer` needs a free target table; `merge` an occupied one (checked by the API). */
export async function moveTableAction(
  branchId: string,
  tableId: string,
  mode: 'transfer' | 'merge',
  key: string,
  input: unknown,
): Promise<ActionResult<TableMovedView>> {
  const body = moveTableRequestSchema.safeParse(input);
  if (!ids(branchId, tableId) || !keyOk(key) || (mode !== 'transfer' && mode !== 'merge'))
    return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<TableMovedView>(`/v1/branches/${branchId}/tables/${tableId}/${mode}`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}

export async function splitOrderAction(
  branchId: string,
  orderId: string,
  key: string,
  input: unknown,
): Promise<ActionResult<TableBillView>> {
  const body = splitOrderRequestSchema.safeParse(input);
  if (!ids(branchId, orderId) || !keyOk(key)) return invalid();
  if (!body.success) return invalid(body.error);
  return relay(() =>
    apiFetch<TableBillView>(`/v1/branches/${branchId}/orders/${orderId}/split`, {
      method: 'POST',
      body: body.data,
      headers: { 'idempotency-key': key },
    }),
  );
}
