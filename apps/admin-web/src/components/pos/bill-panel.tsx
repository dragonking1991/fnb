'use client';

import type {
  MenuView,
  OrderView,
  PaymentIntentView,
  ShiftView,
  TableBillView,
  TableView,
} from '@fnb/contracts';
import { COUNTER_PAYMENT_METHODS, type CounterPaymentMethod } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  ArrowRightLeft,
  Ban,
  Banknote,
  CircleCheck,
  Hourglass,
  Merge,
  Percent,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Split,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  cashPaymentAction,
  confirmQrAction,
  moveTableAction,
  orderAction,
  paymentIntentAction,
  splitOrderAction,
  tableBillAction,
  tableDiscountAction,
  tablePaymentAction,
  voidItemAction,
} from '@/app/actions/pos';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Field, Input, cx } from '@/components/ui';
import type { ActionResult } from '@/lib/action-result';
import type { QrSvgPath } from '@/lib/qr-svg';
import { BillSlip } from './print-slip';
import { newKey, parseVnd, usePolling, type FlashTone } from './pos-shared';
import { attempt, type PosSync } from './use-pos-sync';

export type BillTarget =
  | { readonly kind: 'table'; readonly tableId: string; readonly name: string }
  | { readonly kind: 'takeaway'; readonly orderId: string; readonly code: string };

interface Bill {
  readonly orders: readonly OrderView[];
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly totalVnd: number;
  readonly paidVnd: number;
  readonly dueVnd: number;
}

const fromTable = (b: TableBillView): Bill => b;
const fromOrder = (o: OrderView): Bill => ({
  orders: o.status === 'paid' || o.status === 'cancelled' ? [] : [o],
  subtotalVnd: o.subtotalVnd,
  discountVnd: o.discountVnd,
  totalVnd: o.totalVnd,
  paidVnd: o.paidVnd,
  dueVnd: Math.max(0, o.totalVnd - o.paidVnd),
});

const POLL_MS = 10_000;
const payable = (o: OrderView) => o.status === 'open' || o.status === 'awaiting_payment';

export function BillPanel({
  branchId,
  target,
  menu,
  shift,
  canPay,
  vietqr,
  canMove,
  canSplitMerge,
  canConfirmQr,
  tables,
  staffName,
  sync,
  print,
  flash,
  onChanged,
  onOrderMore,
  onMoved,
}: {
  branchId: string;
  target: BillTarget;
  menu: MenuView;
  shift: ShiftView | null;
  canPay: boolean;
  vietqr: boolean;
  canMove: boolean;
  canSplitMerge: boolean;
  canConfirmQr: boolean;
  tables: readonly TableView[];
  staffName: string;
  sync: PosSync;
  print: (doc: ReactNode) => void;
  flash: (tone: FlashTone, text: string) => void;
  onChanged: () => void;
  onOrderMore: () => void;
  onMoved: (tableId: string, name: string) => void;
}) {
  const { t, locale } = useI18n();
  const vnd = (amount: number) => formatVnd(locale, amount);
  const place =
    target.kind === 'table' ? target.name : t('kitchen.takeaway', { code: target.code });
  const [bill, setBill] = useState<Bill | null>(null);
  const [stale, setStale] = useState(false);
  const [dialog, setDialog] = useState<
    | { kind: 'void'; order: OrderView; itemId: string; name: string }
    | { kind: 'discount' }
    | { kind: 'pay' }
    | { kind: 'vietqr' }
    | { kind: 'move'; mode: 'transfer' | 'merge' }
    | { kind: 'split'; order: OrderView }
    | null
  >(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    bill: Bill;
    payment: { method: string; amountVnd: number; changeVnd: number };
  } | null>(null);

  const { report } = sync;
  const load = useCallback(async () => {
    const call: () => Promise<ActionResult<Bill>> =
      target.kind === 'table'
        ? () =>
            tableBillAction(branchId, target.tableId).then((r) =>
              r.ok ? { ok: true, data: fromTable(r.data) } : r,
            )
        : () =>
            orderAction(branchId, target.orderId).then((r) =>
              r.ok ? { ok: true, data: fromOrder(r.data) } : r,
            );
    const { outcome, result } = await attempt(call);
    report(outcome);
    if (result?.ok) {
      setBill(result.data);
      setStale(false);
    } else setStale(true);
  }, [branchId, report, target]);

  // Paused while a dialog is open so the figures being confirmed do not move.
  usePolling(
    useCallback(() => void load(), [load]),
    POLL_MS,
    { enabled: dialog === null },
  );

  const productName = (id: string) =>
    menu.categories.flatMap((c) => c.products).find((p) => p.id === id)?.name ?? '…';
  const queued = sync.entries.filter((e) => {
    if (e.kind !== 'order.create' || e.branchId !== branchId || target.kind !== 'table')
      return false;
    return (e.payload as { tableId?: string }).tableId === target.tableId;
  });

  const done = (text: string) => {
    flash('success', text);
    setDialog(null);
    void load();
    onChanged();
  };
  const failed = (code: string) => {
    if (code === 'bill_changed' || code === 'stale_version') {
      flash('danger', t('bill.changed'));
      setDialog(null);
      void load();
      return;
    }
    flash('danger', t(code === 'shift_required' ? 'webPos.noShift' : `errors.${code}`));
  };

  const rounds =
    bill?.orders.filter(payable).map((o) => ({ orderId: o.id, version: o.version })) ?? [];
  const offline = !sync.online;
  const liveItems = (o: OrderView) => o.items.filter((i) => i.kitchenStatus !== 'voided');
  const splittable = (o: OrderView) =>
    canSplitMerge &&
    target.kind === 'table' &&
    payable(o) &&
    o.paidVnd === 0 &&
    o.discountVnd === 0 &&
    liveItems(o).length > 1;

  const confirmQr = async (order: OrderView) => {
    setConfirming(order.id);
    const { outcome, result } = await attempt(() =>
      confirmQrAction(branchId, order.id, newKey(), { version: order.version }),
    );
    sync.report(outcome);
    setConfirming(null);
    if (result?.ok) done(t('webPos.qrConfirmed', { code: order.code }));
    else if (result?.code === 'conflict') {
      flash('danger', t('orders.qrChanged'));
      void load();
    } else failed(result ? result.code : 'internal_error');
  };

  return (
    <div className="space-y-4">
      {stale && bill ? (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <WifiOff className="size-4" aria-hidden="true" />
          {t('common.guidance.loadFailure')}
        </p>
      ) : null}

      {queued.map((entry) => {
        const items = (entry.payload as { items: { productId: string; quantity: number }[] }).items;
        return (
          <section key={entry.key} className="rounded-lg border border-dashed border-warning p-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Hourglass className="size-4" aria-hidden="true" />
              {t('webPos.sync.kind.order_create')} ·{' '}
              {t(entry.state === 'failed' ? 'webPos.sync.failed' : 'webPos.sync.pending', {
                count: 1,
              })}
            </p>
            <ul className="mt-1 text-sm text-fg-muted">
              {items.map((item, index) => (
                <li key={index}>
                  {item.quantity} × {productName(item.productId)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {!bill ? (
        <p className="text-sm text-fg-muted">
          {stale ? t('common.guidance.loadFailure') : t('common.states.loading')}
        </p>
      ) : bill.orders.length === 0 ? (
        <p className="text-sm text-fg-muted">{t('bill.empty')}</p>
      ) : (
        [...bill.orders]
          // Rounds waiting for QR confirmation need action first.
          .sort(
            (a, b) =>
              Number(b.status === 'pending_confirmation') -
              Number(a.status === 'pending_confirmation'),
          )
          .map((order) => (
            <section key={order.id} className="rounded-lg border border-line">
              <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                <h3 className="font-semibold">{t('bill.round', { code: order.code })}</h3>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {splittable(order) ? (
                    <Button
                      data-split
                      variant="ghost"
                      className="min-h-9 px-2"
                      disabled={offline}
                      onClick={() => setDialog({ kind: 'split', order })}
                    >
                      <Split className="size-4" aria-hidden="true" />
                      {t('bill.split.action')}
                    </Button>
                  ) : null}
                  <Badge tone={order.status === 'pending_confirmation' ? 'warning' : 'info'}>
                    {t(`orders.status.${order.status}`)}
                  </Badge>
                </div>
              </header>
              {order.status === 'pending_confirmation' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2">
                  <p className="text-sm text-fg-muted">{t('bill.pendingQr')}</p>
                  {canConfirmQr ? (
                    <Button
                      data-confirm-qr
                      disabled={offline}
                      busy={confirming === order.id}
                      onClick={() => void confirmQr(order)}
                    >
                      <CircleCheck className="size-4" aria-hidden="true" />
                      {t('orders.qrConfirm')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <ul className="divide-y divide-line">
                {order.items.map((item) => {
                  const voided = item.kitchenStatus === 'voided';
                  const unit = item.unitPriceVnd + item.options.reduce((s, o) => s + o.priceVnd, 0);
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className={cx('min-w-0', voided && 'text-fg-muted line-through')}>
                        <p>
                          {item.quantity} × {item.name}
                        </p>
                        {item.options.length ? (
                          <p className="text-xs text-fg-muted">
                            {item.options.map((o) => o.name).join(', ')}
                          </p>
                        ) : null}
                        {item.note ? <p className="text-xs text-fg-muted">{item.note}</p> : null}
                        {voided && item.voidReason ? (
                          <p className="text-xs">{t('bill.voided', { reason: item.voidReason })}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm">{voided ? '—' : vnd(unit * item.quantity)}</span>
                        {!voided && payable(order) ? (
                          <Button
                            variant="danger-ghost"
                            className="min-h-9 px-2"
                            disabled={offline}
                            onClick={() =>
                              setDialog({ kind: 'void', order, itemId: item.id, name: item.name })
                            }
                            aria-label={t('bill.void.title', { name: item.name })}
                          >
                            <Ban className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
      )}

      {bill && bill.orders.length > 0 ? (
        <dl className="space-y-1 rounded-lg bg-surface-muted/50 p-3 text-sm">
          <div className="flex justify-between">
            <dt>{t('orders.subtotal')}</dt>
            <dd>{vnd(bill.subtotalVnd)}</dd>
          </div>
          {bill.discountVnd > 0 ? (
            <div className="flex justify-between">
              <dt>{t('orders.discount')}</dt>
              <dd>-{vnd(bill.discountVnd)}</dd>
            </div>
          ) : null}
          {bill.paidVnd > 0 ? (
            <div className="flex justify-between">
              <dt>{t('bill.paid')}</dt>
              <dd>{vnd(bill.paidVnd)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-bold">
            <dt>{t('bill.due')}</dt>
            <dd>{vnd(bill.dueVnd)}</dd>
          </div>
        </dl>
      ) : null}

      {offline ? (
        <p className="flex items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-on-warning-soft">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          {t('webPos.needsNetwork')}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onOrderMore}>
          <Plus className="size-4" aria-hidden="true" />
          {t('bill.orderMore')}
        </Button>
        <Button variant="secondary" onClick={() => void load()}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {t('webPos.refresh')}
        </Button>
        {bill && bill.orders.length > 0 ? (
          <Button
            variant="secondary"
            onClick={() =>
              print(
                <BillSlip
                  kind="bill"
                  place={place}
                  orders={bill.orders}
                  totals={bill}
                  staff={staffName}
                />,
              )
            }
          >
            <Printer className="size-4" aria-hidden="true" />
            {t('webPos.printBill')}
          </Button>
        ) : null}
        {target.kind === 'table' && bill && rounds.length > 0 ? (
          <Button
            variant="secondary"
            disabled={offline}
            onClick={() => setDialog({ kind: 'discount' })}
          >
            <Percent className="size-4" aria-hidden="true" />
            {t('orders.discount')}
          </Button>
        ) : null}
        {canMove && target.kind === 'table' && rounds.length > 0 ? (
          <Button
            data-move="transfer"
            variant="secondary"
            disabled={offline}
            onClick={() => setDialog({ kind: 'move', mode: 'transfer' })}
          >
            <ArrowRightLeft className="size-4" aria-hidden="true" />
            {t('tables.transfer')}
          </Button>
        ) : null}
        {canMove && canSplitMerge && target.kind === 'table' && rounds.length > 0 ? (
          <Button
            data-move="merge"
            variant="secondary"
            disabled={offline}
            onClick={() => setDialog({ kind: 'move', mode: 'merge' })}
          >
            <Merge className="size-4" aria-hidden="true" />
            {t('tables.merge')}
          </Button>
        ) : null}
        {canPay && vietqr && bill && bill.dueVnd > 0 ? (
          <Button
            variant="secondary"
            disabled={offline}
            onClick={() => setDialog({ kind: 'vietqr' })}
          >
            <QrCode className="size-4" aria-hidden="true" />
            {t('vietqr.action')}
          </Button>
        ) : null}
        {canPay && bill && rounds.length > 0 ? (
          <Button data-pay disabled={offline || !shift} onClick={() => setDialog({ kind: 'pay' })}>
            <Banknote className="size-4" aria-hidden="true" />
            {bill.dueVnd === 0 ? t('bill.pay.freeConfirm') : t('bill.pay.action')}
          </Button>
        ) : null}
      </div>
      {canPay && !shift ? <p className="text-sm text-fg-muted">{t('webPos.noShift')}</p> : null}

      {receipt ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-success p-3">
          <CircleCheck className="size-5 text-success" aria-hidden="true" />
          <span className="text-sm font-medium">
            {t('bill.pay.done', {
              amount: vnd(receipt.payment.amountVnd),
              change: vnd(receipt.payment.changeVnd),
            })}
          </span>
          <Button
            variant="secondary"
            onClick={() =>
              print(
                <BillSlip
                  kind="receipt"
                  place={place}
                  orders={receipt.bill.orders}
                  totals={{ ...receipt.bill, paidVnd: receipt.bill.paidVnd }}
                  payment={receipt.payment}
                  staff={staffName}
                />,
              )
            }
          >
            <Printer className="size-4" aria-hidden="true" />
            {t('webPos.printReceipt')}
          </Button>
        </div>
      ) : null}

      {dialog?.kind === 'void' ? (
        <VoidDialog
          name={dialog.name}
          onClose={() => setDialog(null)}
          submit={async (reason, approval) => {
            const { outcome, result } = await attempt(() =>
              voidItemAction(branchId, dialog.order.id, dialog.itemId, newKey(), {
                version: dialog.order.version,
                reason,
                approval,
              }),
            );
            sync.report(outcome);
            if (result?.ok) done(t('bill.void.done', { name: dialog.name }));
            else failed(result ? result.code : 'internal_error');
          }}
        />
      ) : null}

      {dialog?.kind === 'move' && target.kind === 'table' ? (
        <MoveDialog
          mode={dialog.mode}
          place={place}
          targets={tables.filter(
            (table) =>
              table.id !== target.tableId &&
              (dialog.mode === 'transfer'
                ? table.status === 'available'
                : table.status === 'occupied' || table.status === 'awaiting_payment'),
          )}
          onClose={() => setDialog(null)}
          submit={async (to) => {
            const { outcome, result } = await attempt(() =>
              moveTableAction(branchId, target.tableId, dialog.mode, newKey(), {
                rounds,
                targetTableId: to.id,
              }),
            );
            sync.report(outcome);
            if (result?.ok) {
              flash(
                'success',
                t(dialog.mode === 'transfer' ? 'bill.move.transferred' : 'bill.move.merged', {
                  table: to.name,
                }),
              );
              setDialog(null);
              onChanged();
              onMoved(to.id, to.name);
            } else failed(result ? result.code : 'internal_error');
          }}
        />
      ) : null}

      {dialog?.kind === 'split' ? (
        <SplitDialog
          order={dialog.order}
          items={liveItems(dialog.order)}
          onClose={() => setDialog(null)}
          submit={async (itemIds) => {
            const { outcome, result } = await attempt(() =>
              splitOrderAction(branchId, dialog.order.id, newKey(), {
                version: dialog.order.version,
                itemIds,
              }),
            );
            sync.report(outcome);
            if (result?.ok) done(t('bill.split.done'));
            else failed(result ? result.code : 'internal_error');
          }}
        />
      ) : null}

      {dialog?.kind === 'discount' && target.kind === 'table' ? (
        <DiscountDialog
          onClose={() => setDialog(null)}
          submit={async (kind, value, reason, approval) => {
            const { outcome, result } = await attempt(() =>
              tableDiscountAction(branchId, target.tableId, newKey(), {
                rounds,
                kind,
                value,
                reason,
                ...(value > 0 ? { approval } : {}),
              }),
            );
            sync.report(outcome);
            if (result?.ok) done(t('bill.discount.done'));
            else failed(result ? result.code : 'internal_error');
          }}
        />
      ) : null}

      {dialog?.kind === 'pay' && bill ? (
        <PayDialog
          place={place}
          due={bill.dueVnd}
          cashOnly={target.kind === 'takeaway'}
          onClose={() => setDialog(null)}
          submit={async (method, amountVnd, receivedCashVnd) => {
            const snapshot = bill;
            const key = newKey();
            if (target.kind === 'table') {
              const { outcome, result } = await attempt(() =>
                tablePaymentAction(branchId, target.tableId, key, {
                  rounds,
                  method,
                  amountVnd,
                  ...(method === 'cash' ? { receivedCashVnd } : {}),
                }),
              );
              sync.report(outcome);
              if (!result?.ok) return failed(result ? result.code : 'internal_error');
              setReceipt({
                bill: snapshot,
                payment: {
                  method,
                  amountVnd: result.data.amountVnd,
                  changeVnd: result.data.changeVnd,
                },
              });
              done(
                result.data.tableReleased
                  ? t('bill.pay.released')
                  : t('bill.pay.remaining', { amount: vnd(result.data.remainingVnd) }),
              );
            } else {
              const order = snapshot.orders[0];
              if (!order || !shift) return failed('shift_required');
              const { outcome, result } = await attempt(() =>
                cashPaymentAction(branchId, order.id, key, {
                  shiftId: shift.id,
                  receivedCashVnd,
                  version: order.version,
                }),
              );
              sync.report(outcome);
              if (!result?.ok) return failed(result ? result.code : 'internal_error');
              setReceipt({
                bill: snapshot,
                payment: {
                  method: 'cash',
                  amountVnd: result.data.amountVnd,
                  changeVnd: result.data.changeVnd,
                },
              });
              done(
                t('bill.pay.done', {
                  amount: vnd(result.data.amountVnd),
                  change: vnd(result.data.changeVnd),
                }),
              );
            }
          }}
        />
      ) : null}

      {dialog?.kind === 'vietqr' && bill ? (
        <VietQrDialog
          branchId={branchId}
          place={place}
          orders={bill.orders.filter((o) => payable(o) && o.totalVnd > o.paidVnd)}
          onClose={() => setDialog(null)}
          onPaid={(amount) => done(t('vietqr.paid', { amount: vnd(amount) }))}
        />
      ) : null}
    </div>
  );
}

function ApprovalFields({
  username,
  password,
  setUsername,
  setPassword,
}: {
  username: string;
  password: string;
  setUsername: (v: string) => void;
  setPassword: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-3">
      <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
        <ShieldCheck className="size-4" aria-hidden="true" />
        {t('bill.approval.title')}
      </legend>
      <p className="text-xs text-fg-muted">{t('bill.approval.hint')}</p>
      <Field label={t('bill.approval.username')} htmlFor="approver-username">
        <Input
          id="approver-username"
          value={username}
          autoComplete="off"
          onChange={(e) => setUsername(e.target.value)}
        />
      </Field>
      <Field label={t('bill.approval.password')} htmlFor="approver-password">
        <Input
          id="approver-password"
          type="password"
          value={password}
          autoComplete="new-password"
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
    </fieldset>
  );
}

function VoidDialog({
  name,
  onClose,
  submit,
}: {
  name: string;
  onClose: () => void;
  submit: (reason: string, approval: { username: string; password: string }) => Promise<void>;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = reason.trim().length > 0 && username && password;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('bill.void.title', { name })}
      tone="danger"
      icon={<Ban className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit(reason.trim(), { username: username.trim(), password });
          setBusy(false);
        }}
      >
        <DialogBody>
          <Field label={t('orders.voidReason')} htmlFor="void-reason">
            <Input
              id="void-reason"
              data-autofocus
              value={reason}
              maxLength={200}
              placeholder={t('bill.void.reasonHint')}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <ApprovalFields
            username={username}
            password={password}
            setUsername={setUsername}
            setPassword={setPassword}
          />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={!ready} busy={busy}>
            <Ban className="size-4" aria-hidden="true" />
            {t('orders.voidItem')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function MoveDialog({
  mode,
  place,
  targets,
  onClose,
  submit,
}: {
  mode: 'transfer' | 'merge';
  place: string;
  targets: readonly TableView[];
  onClose: () => void;
  submit: (to: TableView) => Promise<void>;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<TableView | null>(null);
  const [busy, setBusy] = useState(false);
  const Icon = mode === 'transfer' ? ArrowRightLeft : Merge;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t(mode === 'transfer' ? 'bill.move.transferTitle' : 'bill.move.mergeTitle', {
        table: place,
      })}
      icon={<Icon className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!picked) return;
          setBusy(true);
          await submit(picked);
          setBusy(false);
        }}
      >
        <DialogBody>
          {targets.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('bill.move.noTargets')}</p>
          ) : (
            <div
              className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2"
              role="radiogroup"
              aria-label={t(mode === 'transfer' ? 'tables.transfer' : 'tables.merge')}
            >
              {targets.map((table) => (
                <button
                  key={table.id}
                  type="button"
                  role="radio"
                  aria-checked={picked?.id === table.id}
                  data-move-target
                  onClick={() => setPicked(table)}
                  className={cx(
                    'flex min-h-16 flex-col items-start justify-between gap-1 rounded-lg border p-2 text-left',
                    picked?.id === table.id
                      ? 'border-primary bg-primary-soft'
                      : 'border-line bg-surface hover:bg-surface-muted',
                  )}
                >
                  <span className="font-semibold">{table.name}</span>
                  {table.areaName ? (
                    <span className="text-xs text-fg-muted">{table.areaName}</span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!picked} busy={busy}>
            <Icon className="size-4" aria-hidden="true" />
            {picked
              ? `${t(mode === 'transfer' ? 'tables.transfer' : 'tables.merge')} → ${picked.name}`
              : t(mode === 'transfer' ? 'tables.transfer' : 'tables.merge')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function SplitDialog({
  order,
  items,
  onClose,
  submit,
}: {
  order: OrderView;
  items: readonly OrderView['items'][number][];
  onClose: () => void;
  submit: (itemIds: string[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const ready = chosen.size > 0 && chosen.size < items.length;
  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('bill.split.title', { code: order.code })}
      icon={<Split className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit([...chosen]);
          setBusy(false);
        }}
      >
        <DialogBody>
          <p className="text-sm text-fg-muted">{t('bill.split.hint')}</p>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {items.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={chosen.has(item.id)}
                    onChange={() => toggle(item.id)}
                  />
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!ready} busy={busy}>
            <Split className="size-4" aria-hidden="true" />
            {t('bill.split.confirm')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function DiscountDialog({
  onClose,
  submit,
}: {
  onClose: () => void;
  submit: (
    kind: 'percent' | 'amount',
    value: number,
    reason: string,
    approval: { username: string; password: string },
  ) => Promise<void>;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const amount = parseVnd(value);
  const tooHigh = kind === 'percent' && amount > 100;
  const ready = reason.trim().length > 0 && !tooHigh && (amount === 0 || (username && password));
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('bill.discount.title')}
      icon={<Percent className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit(kind, amount, reason.trim(), { username: username.trim(), password });
          setBusy(false);
        }}
      >
        <DialogBody>
          <div className="flex gap-2" role="radiogroup" aria-label={t('bill.discount.title')}>
            {(['percent', 'amount'] as const).map((k) => (
              <Button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                variant={kind === k ? 'primary' : 'secondary'}
                onClick={() => setKind(k)}
              >
                {t(`bill.discount.${k}`)}
              </Button>
            ))}
          </div>
          <Field
            label={t(
              kind === 'percent' ? 'bill.discount.percentLabel' : 'bill.discount.amountLabel',
            )}
            htmlFor="discount-value"
            hint={t('bill.discount.removeHint')}
            error={tooHigh ? t('errors.validation_failed') : undefined}
          >
            <Input
              id="discount-value"
              data-autofocus
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          <Field label={t('bill.discount.reason')} htmlFor="discount-reason">
            <Input
              id="discount-reason"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          {amount > 0 ? (
            <ApprovalFields
              username={username}
              password={password}
              setUsername={setUsername}
              setPassword={setPassword}
            />
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!ready} busy={busy}>
            {t('common.actions.apply')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function PayDialog({
  place,
  due,
  cashOnly,
  onClose,
  submit,
}: {
  place: string;
  due: number;
  cashOnly: boolean;
  onClose: () => void;
  submit: (
    method: CounterPaymentMethod,
    amountVnd: number,
    receivedCashVnd: number,
  ) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const vnd = (amount: number) => formatVnd(locale, amount);
  const free = due === 0;
  const [method, setMethod] = useState<CounterPaymentMethod>('cash');
  const [amountText, setAmountText] = useState(String(due));
  const [receivedText, setReceivedText] = useState(free ? '0' : '');
  const [busy, setBusy] = useState(false);
  const amount = cashOnly ? due : parseVnd(amountText);
  const received = parseVnd(receivedText);
  const tooMuch = amount > due;
  const notEnough = method === 'cash' && received < amount;
  const ready = !tooMuch && !notEnough && (free || amount > 0);
  const quick = [
    ...new Set([
      amount,
      Math.ceil(amount / 50_000) * 50_000,
      Math.ceil(amount / 100_000) * 100_000,
      500_000,
    ]),
  ]
    .filter((v) => v >= amount && v > 0)
    .slice(0, 4);
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('bill.pay.title', { table: place })}
      icon={<Banknote className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit(method, amount, method === 'cash' ? received : 0);
          setBusy(false);
        }}
      >
        <DialogBody>
          {free ? (
            <p className="text-sm">{t('bill.pay.freeHint')}</p>
          ) : (
            <>
              {cashOnly ? (
                <p className="text-sm text-fg-muted">{t('webPos.takeawayPayHint')}</p>
              ) : (
                <div
                  className="flex flex-wrap gap-2"
                  role="radiogroup"
                  aria-label={t('bill.pay.action')}
                >
                  {COUNTER_PAYMENT_METHODS.map((m) => (
                    <Button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={method === m}
                      variant={method === m ? 'primary' : 'secondary'}
                      onClick={() => setMethod(m)}
                    >
                      {t(`bill.pay.method.${m}`)}
                    </Button>
                  ))}
                </div>
              )}
              <Field
                label={t('bill.pay.amount')}
                htmlFor="pay-amount"
                hint={cashOnly ? undefined : t('bill.pay.amountHint')}
                error={tooMuch ? t('bill.pay.tooMuch') : undefined}
              >
                <Input
                  id="pay-amount"
                  inputMode="numeric"
                  value={cashOnly ? String(due) : amountText}
                  readOnly={cashOnly}
                  onChange={(e) => setAmountText(e.target.value)}
                />
              </Field>
              {method === 'cash' ? (
                <>
                  <Field
                    label={t('bill.pay.received')}
                    htmlFor="pay-received"
                    error={receivedText && notEnough ? t('bill.pay.notEnough') : undefined}
                  >
                    <Input
                      id="pay-received"
                      data-autofocus
                      inputMode="numeric"
                      value={receivedText}
                      onChange={(e) => setReceivedText(e.target.value)}
                    />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {quick.map((v) => (
                      <Button
                        key={v}
                        type="button"
                        variant="secondary"
                        data-quick-cash
                        onClick={() => setReceivedText(String(v))}
                      >
                        {vnd(v)}
                      </Button>
                    ))}
                  </div>
                  <p className="text-lg font-bold">
                    {t('bill.pay.change')}: {vnd(Math.max(0, received - amount))}
                  </p>
                </>
              ) : null}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!ready} busy={busy}>
            <Banknote className="size-4" aria-hidden="true" />
            {free ? t('bill.pay.freeConfirm') : t('bill.pay.confirm', { amount: vnd(amount) })}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function VietQrDialog({
  branchId,
  place,
  orders,
  onClose,
  onPaid,
}: {
  branchId: string;
  place: string;
  orders: readonly OrderView[];
  onClose: () => void;
  onPaid: (amount: number) => void;
}) {
  const { t, locale } = useI18n();
  const vnd = (amount: number) => formatVnd(locale, amount);
  const [orderId, setOrderId] = useState<string | null>(orders.length === 1 ? orders[0]!.id : null);
  const [intent, setIntent] = useState<{ intent: PaymentIntentView; qr: QrSvgPath } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const create = useCallback(
    async (id: string) => {
      setError(null);
      setIntent(null);
      const { result } = await attempt(() => paymentIntentAction(branchId, id));
      if (result?.ok) setIntent(result.data);
      else
        setError(
          result
            ? result.code === 'not_found'
              ? 'vietqr.noAccount'
              : `errors.${result.code}`
            : 'vietqr.failed',
        );
    },
    [branchId],
  );

  useEffect(() => {
    if (!orderId) return;
    const timer = window.setTimeout(() => void create(orderId), 0);
    return () => window.clearTimeout(timer);
  }, [create, orderId]);

  const paidRef = useRef(onPaid);
  useEffect(() => {
    paidRef.current = onPaid;
  }, [onPaid]);

  useEffect(() => {
    if (!intent || !orderId) return;
    let settled = false;
    const check = async () => {
      setNow(Date.now());
      const { result } = await attempt(() => orderAction(branchId, orderId));
      if (!settled && result?.ok && result.data.paidVnd >= result.data.totalVnd) {
        settled = true;
        paidRef.current(intent.intent.amountVnd);
      }
    };
    const timer = window.setInterval(() => void check(), 4_000);
    return () => {
      settled = true;
      window.clearInterval(timer);
    };
  }, [branchId, intent, orderId]);

  const expired = intent ? Date.parse(intent.intent.expiresAt) <= now : false;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('vietqr.title', { table: place })}
      icon={<QrCode className="size-5" />}
    >
      <DialogBody>
        {!orderId ? (
          <div className="space-y-2">
            <p className="font-medium">{t('vietqr.pickRound')}</p>
            {orders.map((o) => (
              <Button
                key={o.id}
                variant="secondary"
                className="w-full justify-between"
                onClick={() => setOrderId(o.id)}
              >
                {t('vietqr.roundDue', { code: o.code, amount: vnd(o.totalVnd - o.paidVnd) })}
              </Button>
            ))}
          </div>
        ) : error ? (
          <Notice tone="danger">{t(error)}</Notice>
        ) : !intent ? (
          <p className="text-sm text-fg-muted">{t('common.states.loading')}</p>
        ) : (
          <div className="space-y-3 text-center">
            <p className="text-sm text-fg-muted">{t('vietqr.hint')}</p>
            <svg
              role="img"
              aria-label={t('vietqr.qrLabel', { amount: vnd(intent.intent.amountVnd) })}
              viewBox={`0 0 ${intent.qr.size} ${intent.qr.size}`}
              className={cx('mx-auto size-64 rounded-md bg-white', expired && 'opacity-30')}
              shapeRendering="crispEdges"
            >
              <path d={intent.qr.path} fill="#000" />
            </svg>
            <p className="text-2xl font-bold">{vnd(intent.intent.amountVnd)}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-left text-sm">
              <dt className="text-fg-muted">{t('vietqr.bank')}</dt>
              <dd>{intent.intent.bank.name ?? intent.intent.bank.bin}</dd>
              <dt className="text-fg-muted">{t('vietqr.accountNumber')}</dt>
              <dd>{intent.intent.bank.accountNumber}</dd>
              <dt className="text-fg-muted">{t('vietqr.accountName')}</dt>
              <dd>{intent.intent.bank.accountName}</dd>
              <dt className="text-fg-muted">{t('vietqr.content')}</dt>
              <dd className="font-mono">{intent.intent.code}</dd>
            </dl>
            {expired ? (
              <Notice tone="danger">{t('vietqr.expired')}</Notice>
            ) : (
              <p className="flex items-center justify-center gap-2 text-sm text-fg-muted">
                <Hourglass className="size-4" aria-hidden="true" />
                {t('vietqr.waiting')}
              </p>
            )}
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t('common.actions.close')}
        </Button>
        {orderId && (expired || error) ? (
          <Button onClick={() => void create(orderId)}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('vietqr.renew')}
          </Button>
        ) : null}
      </DialogFooter>
    </Dialog>
  );
}
