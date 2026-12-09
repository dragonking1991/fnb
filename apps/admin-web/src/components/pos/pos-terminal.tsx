'use client';

import type { ShiftView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  Hourglass,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { posSnapshotAction, type PosSnapshot } from '@/app/actions/pos';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Card, cx } from '@/components/ui';
import { cacheStorageKey, readCache, writeCache } from '@/lib/pos-outbox';
import { BillPanel, type BillTarget } from './bill-panel';
import { OrderComposer } from './order-composer';
import { usePrintSlip } from './print-slip';
import { Flash, TableStatusBadge, useFlash, usePolling } from './pos-shared';
import { ShiftBar } from './shift-bar';
import { SyncStatus } from './sync-status';
import { attempt, usePosSync } from './use-pos-sync';

const POLL_MS = 10_000;

type Selection = BillTarget | { readonly kind: 'new' };

export interface PosAbilities {
  readonly order: boolean;
  readonly pay: boolean;
  readonly openShift: boolean;
  readonly closeShift: boolean;
  readonly voucher: boolean;
  readonly vietqr: boolean;
  readonly move: boolean;
  readonly splitMerge: boolean;
  readonly confirmQr: boolean;
}

export function PosTerminal({
  branchId,
  userId,
  staffName,
  initial,
  can,
}: {
  branchId: string;
  userId: string;
  staffName: string;
  initial: PosSnapshot | null;
  can: PosAbilities;
}) {
  const { t, locale } = useI18n();
  const cacheKey = cacheStorageKey(userId, branchId, 'snapshot');
  const [snapshot, setSnapshot] = useState<PosSnapshot | null>(initial);
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [tab, setTab] = useState<'order' | 'bill'>('order');
  const { message, flash } = useFlash();
  const { slip, print } = usePrintSlip();
  const sync = usePosSync(userId);
  const { report } = sync;

  const load = useCallback(async () => {
    const { outcome, result } = await attempt(() => posSnapshotAction(branchId));
    report(outcome);
    if (result?.ok) {
      setSnapshot(result.data);
      setStaleAt(null);
      writeCache(localStorage, cacheKey, result.data);
      return;
    }
    const cached = readCache<PosSnapshot>(localStorage, cacheKey);
    if (cached) {
      setSnapshot((current) => current ?? cached.data);
      setStaleAt(cached.savedAt);
    } else setStaleAt(new Date().toISOString());
  }, [branchId, cacheKey, report]);

  useEffect(() => {
    if (initial) writeCache(localStorage, cacheKey, initial);
  }, [cacheKey, initial]);
  usePolling(
    useCallback(() => void load(), [load]),
    POLL_MS,
    {
      immediate: !initial,
      trigger: sync.syncedAt,
    },
  );

  const queuedTables = useMemo(
    () =>
      new Set(
        sync.entries
          .filter((e) => e.kind === 'order.create' && e.branchId === branchId)
          .map((e) => (e.payload as { tableId?: string }).tableId)
          .filter(Boolean),
      ),
    [branchId, sync.entries],
  );

  // Snapshots cached before QR requests were added have no `pendingQr`.
  const pendingQr = useMemo(
    () => (can.confirmQr ? (snapshot?.pendingQr ?? []) : []),
    [can.confirmQr, snapshot?.pendingQr],
  );
  const qrTables = useMemo(
    () => new Set(pendingQr.map((o) => o.tableId).filter(Boolean)),
    [pendingQr],
  );

  const areas = useMemo(() => {
    const groups = new Map<string, NonNullable<PosSnapshot['tables']>[number][]>();
    for (const table of snapshot?.tables ?? []) {
      const area = table.areaName ?? '';
      groups.set(area, [...(groups.get(area) ?? []), table]);
    }
    return [...groups.entries()];
  }, [snapshot?.tables]);

  if (!snapshot) {
    return (
      <Card className="p-6">
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <WifiOff className="size-4" aria-hidden="true" />
          {t('common.guidance.loadFailure')}
        </p>
        <Button className="mt-3" variant="secondary" onClick={() => void load()}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {t('webPos.refresh')}
        </Button>
      </Card>
    );
  }

  const shift: ShiftView | null = snapshot.shift;
  const place =
    selection?.kind === 'table'
      ? selection.name
      : selection?.kind === 'takeaway'
        ? t('kitchen.takeaway', { code: selection.code })
        : t('webPos.newTakeaway');
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  const pick = (next: Selection, view: 'order' | 'bill' = 'order') => {
    setSelection(next);
    setTab(next.kind === 'takeaway' ? 'bill' : next.kind === 'new' ? 'order' : view);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SyncStatus sync={sync} />
        <Button variant="ghost" onClick={() => void load()}>
          <RefreshCw className="size-4" aria-hidden="true" />
          {t('webPos.refresh')}
        </Button>
      </div>
      {staleAt ? (
        <p className="flex items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-on-warning-soft">
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
          {t('webPos.staleData', { time: time(staleAt) })}
        </p>
      ) : null}
      <Flash message={message} />
      {can.pay || can.openShift || can.voucher ? (
        <ShiftBar
          branchId={branchId}
          shift={shift}
          canOpen={can.openShift}
          canClose={can.closeShift}
          canVoucher={can.voucher}
          sync={sync}
          flash={flash}
          onChanged={() => void load()}
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          {pendingQr.length > 0 ? (
            <Card className="border-warning p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <QrCode className="size-4" aria-hidden="true" />
                {t('nav.qrRequests')}
                <Badge tone="warning">{pendingQr.length}</Badge>
              </h2>
              <p className="mt-1 mb-2 text-xs text-fg-muted">{t('orders.qrRequestsHint')}</p>
              <ul className="space-y-1">
                {pendingQr.map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      data-qr-request
                      disabled={!o.tableId}
                      onClick={() =>
                        o.tableId &&
                        pick(
                          { kind: 'table', tableId: o.tableId, name: o.tableName ?? o.code },
                          'bill',
                        )
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-muted"
                    >
                      <span className="font-medium">
                        {o.tableName ?? '—'} · {o.code}
                      </span>
                      <span className="flex items-center gap-2 text-fg-muted">
                        {time(o.createdAt)}
                        <span className="font-medium text-fg">{formatVnd(locale, o.totalVnd)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {areas.map(([area, tables]) => (
            <Card key={area || '-'} className="p-4">
              <h2 className="mb-3 text-sm font-semibold text-fg-muted">
                {area || t('tables.noArea')}
              </h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
                {tables.map((table) => {
                  const active = selection?.kind === 'table' && selection.tableId === table.id;
                  const queued = queuedTables.has(table.id);
                  const qr = qrTables.has(table.id);
                  return (
                    <button
                      key={table.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        pick(
                          { kind: 'table', tableId: table.id, name: table.name },
                          qr ? 'bill' : 'order',
                        )
                      }
                      className={cx(
                        'flex min-h-20 flex-col items-start justify-between gap-2 rounded-lg border p-3 text-left transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                        active
                          ? 'border-primary bg-primary-soft'
                          : 'border-line bg-surface hover:bg-surface-muted',
                      )}
                    >
                      <span className="flex items-center gap-1 font-semibold">
                        <UtensilsCrossed className="size-4 text-fg-muted" aria-hidden="true" />
                        {table.name}
                      </span>
                      {queued ? (
                        <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
                          <Hourglass className="size-3" aria-hidden="true" />
                          {t('webPos.sync.pending', { count: 1 })}
                        </span>
                      ) : qr ? (
                        <Badge tone="warning" icon={<QrCode className="size-3" />}>
                          {t('webPos.qrNew')}
                        </Badge>
                      ) : (
                        <TableStatusBadge status={table.status} />
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}

          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap text-fg-muted">
                <ShoppingBag className="size-4" aria-hidden="true" />
                {t('webPos.takeawayList')}
              </h2>
              {can.order ? (
                <Button
                  variant="secondary"
                  className="whitespace-nowrap"
                  onClick={() => pick({ kind: 'new' })}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {t('webPos.newTakeaway')}
                </Button>
              ) : null}
            </div>
            {snapshot.takeaway.length === 0 ? (
              <p className="text-sm text-fg-muted">{t('common.states.empty')}</p>
            ) : (
              <ul className="space-y-1">
                {snapshot.takeaway.map((o) => {
                  const active = selection?.kind === 'takeaway' && selection.orderId === o.id;
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => pick({ kind: 'takeaway', orderId: o.id, code: o.code })}
                        className={cx(
                          'flex w-full items-center justify-between rounded-md px-3 py-2 text-sm',
                          active ? 'bg-primary-soft' : 'hover:bg-surface-muted',
                        )}
                      >
                        <span className="font-medium">
                          {t('kitchen.takeaway', { code: o.code })}
                        </span>
                        <span>{formatVnd(locale, o.dueVnd)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="p-4">
          {!selection ? (
            <p className="py-10 text-center text-sm text-fg-muted">{t('webPos.pickTable')}</p>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{place}</h2>
                {selection.kind !== 'new' ? (
                  <div className="flex gap-1 rounded-lg bg-surface-muted p-1" role="tablist">
                    {(['order', 'bill'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        role="tab"
                        aria-selected={tab === k}
                        onClick={() => setTab(k)}
                        className={cx(
                          'rounded-md px-3 py-1.5 text-sm font-medium',
                          tab === k ? 'bg-surface shadow-sm' : 'text-fg-muted hover:text-fg',
                        )}
                      >
                        {t(k === 'order' ? 'webPos.tabOrder' : 'webPos.tabBill')}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {tab === 'order' || selection.kind === 'new' ? (
                can.order ? (
                  <OrderComposer
                    key={selection.kind === 'table' ? selection.tableId : selection.kind}
                    branchId={branchId}
                    menu={snapshot.menu}
                    place={place}
                    tableId={selection.kind === 'table' ? selection.tableId : null}
                    staffName={staffName}
                    sync={sync}
                    print={print}
                    flash={flash}
                    onSent={(order) => {
                      void load();
                      if (selection.kind === 'new') {
                        if (order) pick({ kind: 'takeaway', orderId: order.id, code: order.code });
                        else setSelection(null);
                      } else setTab('bill');
                    }}
                  />
                ) : (
                  <p className="text-sm text-fg-muted">{t('errors.forbidden')}</p>
                )
              ) : (
                <BillPanel
                  key={selection.kind === 'table' ? selection.tableId : selection.orderId}
                  branchId={branchId}
                  target={selection}
                  menu={snapshot.menu}
                  shift={shift}
                  canPay={can.pay}
                  vietqr={can.vietqr}
                  canMove={can.move}
                  canSplitMerge={can.splitMerge}
                  canConfirmQr={can.confirmQr}
                  tables={snapshot.tables}
                  staffName={staffName}
                  sync={sync}
                  print={print}
                  flash={flash}
                  onChanged={() => void load()}
                  onOrderMore={() => setTab('order')}
                  onMoved={(tableId, name) => pick({ kind: 'table', tableId, name }, 'bill')}
                />
              )}
            </>
          )}
        </Card>
      </div>
      {slip}
    </div>
  );
}
