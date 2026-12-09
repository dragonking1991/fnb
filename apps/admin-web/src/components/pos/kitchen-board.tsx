'use client';

import {
  KITCHEN_TRANSITIONS,
  type KitchenSettableStatus,
  type KitchenStatus,
  type KitchenTicketView,
} from '@fnb/contracts';
import {
  ChefHat,
  CircleCheck,
  Clock3,
  Flame,
  HandPlatter,
  Printer,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { kitchenTicketsAction, kitchenUpdateAction } from '@/app/actions/pos';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Card, cx, type Tone } from '@/components/ui';
import { cacheStorageKey, classify, readCache, writeCache } from '@/lib/pos-outbox';
import { KitchenSlip, usePrintSlip } from './print-slip';
import { Flash, useFlash, usePolling } from './pos-shared';
import { SyncStatus } from './sync-status';
import { attempt, usePosSync } from './use-pos-sync';

const POLL_MS = 5_000;

const LOOK: Record<KitchenStatus, { tone: Tone; icon: ReactNode }> = {
  pending: { tone: 'warning', icon: <Clock3 className="size-3" aria-hidden="true" /> },
  preparing: { tone: 'info', icon: <Flame className="size-3" aria-hidden="true" /> },
  ready: { tone: 'success', icon: <CircleCheck className="size-3" aria-hidden="true" /> },
  served: { tone: 'neutral', icon: <HandPlatter className="size-3" aria-hidden="true" /> },
  voided: { tone: 'neutral', icon: <HandPlatter className="size-3" aria-hidden="true" /> },
};

const NEXT: Partial<Record<KitchenStatus, { to: KitchenSettableStatus; label: string }>> = {
  pending: { to: 'preparing', label: 'kitchen.start' },
  preparing: { to: 'ready', label: 'kitchen.markReady' },
  ready: { to: 'served', label: 'kitchen.markServed' },
};

export function KitchenBoard({
  branchId,
  userId,
  staffName,
  canUpdate,
}: {
  branchId: string;
  userId: string;
  staffName: string;
  canUpdate: boolean;
}) {
  const { t, locale } = useI18n();
  const cacheKey = cacheStorageKey(userId, branchId, 'kitchen');
  const [tickets, setTickets] = useState<readonly KitchenTicketView[] | null>(null);
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { message, flash } = useFlash();
  const { slip, print } = usePrintSlip();
  const sync = usePosSync(userId);
  const { report, entries, enqueue } = sync;

  const load = useCallback(async () => {
    const { outcome, result } = await attempt(() => kitchenTicketsAction(branchId));
    report(outcome);
    setNow(Date.now());
    if (result?.ok) {
      setTickets(result.data);
      setStaleAt(null);
      writeCache(localStorage, cacheKey, result.data);
      return;
    }
    const cached = readCache<KitchenTicketView[]>(localStorage, cacheKey);
    setTickets((current) => current ?? cached?.data ?? null);
    setStaleAt(cached?.savedAt ?? new Date().toISOString());
  }, [branchId, cacheKey, report]);

  usePolling(
    useCallback(() => void load(), [load]),
    POLL_MS,
    { trigger: sync.syncedAt },
  );

  /** Statuses queued on this device and not yet confirmed by the server. */
  const local = useMemo(() => {
    const map = new Map<string, KitchenSettableStatus>();
    for (const entry of entries) {
      if (entry.kind !== 'kitchen.update' || entry.branchId !== branchId) continue;
      const p = entry.payload as { itemIds: string[]; status: KitchenSettableStatus };
      for (const id of p.itemIds) map.set(id, p.status);
    }
    return map;
  }, [branchId, entries]);

  const statusOf = (id: string, server: KitchenStatus): KitchenStatus => local.get(id) ?? server;

  const move = async (itemIds: string[], status: KitchenSettableStatus, label: string) => {
    if (itemIds.length === 0) return;
    const payload = { itemIds, status };
    setTickets(
      (current) =>
        current?.map((ticket) => ({
          ...ticket,
          items: ticket.items.map((i) =>
            itemIds.includes(i.id) ? { ...i, kitchenStatus: status } : i,
          ),
        })) ?? null,
    );
    const { outcome, result } = await attempt(() => kitchenUpdateAction(branchId, payload));
    report(outcome);
    const verdict = classify(outcome);
    if (verdict === 'retry') {
      if (!enqueue('kitchen.update', branchId, payload, label))
        flash('danger', t('webPos.queueFull'));
      else flash('info', t('webPos.queued'));
      return;
    }
    if (verdict === 'failed')
      flash('danger', t(result && !result.ok ? `errors.${result.code}` : 'kitchen.updateFailed'));
    void load();
  };

  const age = (iso: string) => {
    const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
    return minutes < 1 ? t('kitchen.justNow') : t('kitchen.ticketAge', { minutes });
  };
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  const open = (tickets ?? [])
    .map((ticket) => ({
      ...ticket,
      items: ticket.items.filter((i) => {
        const s = statusOf(i.id, i.kitchenStatus);
        return s !== 'served' && s !== 'voided';
      }),
    }))
    .filter((ticket) => ticket.items.length > 0);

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

      {tickets === null ? (
        <p className="text-sm text-fg-muted">{t('common.states.loading')}</p>
      ) : open.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-10 text-center text-fg-muted">
          <ChefHat className="size-8" aria-hidden="true" />
          <p>{t('kitchen.empty')}</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {open.map((ticket) => {
            const place = ticket.tableName ?? t('kitchen.takeaway', { code: ticket.code });
            const notReady = ticket.items.filter((i) => {
              const s = statusOf(i.id, i.kitchenStatus);
              return s === 'pending' || s === 'preparing';
            });
            return (
              <Card key={ticket.orderId} className="flex flex-col">
                <header className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                  <div>
                    <h2 className="text-lg font-bold">{place}</h2>
                    <p className="text-xs text-fg-muted">
                      {ticket.code} · {age(ticket.createdAt)}
                      {ticket.source === 'qr' ? ` · ${t('kitchen.fromGuest')}` : ''}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    className="min-h-9 px-2"
                    aria-label={t('webPos.printKitchen')}
                    onClick={() =>
                      print(
                        <KitchenSlip
                          place={place}
                          code={ticket.code}
                          staff={staffName}
                          lines={ticket.items.map((i) => ({
                            name: i.name,
                            quantity: i.quantity,
                            note: i.note,
                            options: i.options.map((o) => o.name),
                          }))}
                        />,
                      )
                    }
                  >
                    <Printer className="size-4" aria-hidden="true" />
                  </Button>
                </header>
                <ul className="flex-1 divide-y divide-line">
                  {ticket.items.map((item) => {
                    const status = statusOf(item.id, item.kitchenStatus);
                    const next = NEXT[status];
                    const queued = local.has(item.id);
                    return (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold">
                            {item.quantity} × {item.name}
                          </p>
                          {item.options.length ? (
                            <p className="text-sm text-fg-muted">
                              {item.options.map((o) => o.name).join(', ')}
                            </p>
                          ) : null}
                          {item.note ? (
                            <p className="text-sm font-medium text-warning">{item.note}</p>
                          ) : null}
                          <div className="mt-1 flex items-center gap-2">
                            <Badge tone={LOOK[status].tone} icon={LOOK[status].icon}>
                              {t(`kitchen.status.${status}`)}
                            </Badge>
                            {queued ? (
                              <span className="text-xs text-fg-muted">
                                {t('webPos.sync.pending', { count: 1 })}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {canUpdate && next && KITCHEN_TRANSITIONS[status].includes(next.to) ? (
                          <Button
                            variant={next.to === 'ready' ? 'primary' : 'secondary'}
                            className={cx('shrink-0')}
                            onClick={() => void move([item.id], next.to, `${place} · ${item.name}`)}
                          >
                            {t(next.label)}
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {canUpdate && notReady.length > 1 ? (
                  <footer className="border-t border-line p-3">
                    <Button
                      className="w-full"
                      onClick={() =>
                        void move(
                          notReady.map((i) => i.id),
                          'ready',
                          `${place} · ${t('kitchen.allReady')}`,
                        )
                      }
                    >
                      <CircleCheck className="size-4" aria-hidden="true" />
                      {t('kitchen.allReady')}
                    </Button>
                  </footer>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
      {slip}
    </div>
  );
}
