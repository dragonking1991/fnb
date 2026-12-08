'use client';

import type { PublicOrderLive } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  BellRing,
  CheckCheck,
  ChefHat,
  CircleCheck,
  CircleX,
  Clock,
  ReceiptText,
  Send,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { liveStatusAction } from '@/app/actions';
import { useI18n } from '@/components/i18n-provider';
import { cx } from '@/components/ui';
import {
  addTicket,
  isActive,
  keepTickets,
  orderStage,
  readTickets,
  writeTickets,
  type OrderStage,
} from '@/lib/orders';

/** Polling pace: faster while an order can still change, paused while the page is hidden. */
const ACTIVE_MS = 15_000;
const IDLE_MS = 30_000;
const BUSY_MS = 60_000;

/**
 * Near-live table page without a guest socket: the page asks for the menu
 * stamp (reloading the menu when it changed) and for the orders this browser
 * placed, proven by their tickets. Nothing about other guests or staff leaves
 * the API.
 */
export function useTableLive(token: string, menuStamp: string) {
  const router = useRouter();
  const [orders, setOrders] = useState<readonly PublicOrderLive[]>([]);
  const ticketsRef = useRef<readonly string[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const stampRef = useRef(menuStamp);
  const stoppedRef = useRef(false);
  const pollRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    stampRef.current = menuStamp;
  }, [menuStamp]);

  const schedule = useCallback((ms: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => pollRef.current(), ms);
  }, []);

  const poll = useCallback(async () => {
    if (stoppedRef.current || inFlightRef.current) return;
    if (document.visibilityState !== 'visible') return;
    inFlightRef.current = true;
    try {
      const result = await liveStatusAction(token, ticketsRef.current);
      if (!result.ok) {
        if (result.reason === 'invalid_link' || result.reason === 'unavailable') {
          stoppedRef.current = true;
          router.refresh();
          return;
        }
        schedule(result.reason === 'too_many' ? BUSY_MS : IDLE_MS);
        return;
      }
      const { live } = result;
      const kept = keepTickets(ticketsRef.current, live.orders);
      if (kept.length !== ticketsRef.current.length) {
        ticketsRef.current = kept;
        writeTickets(token, kept);
      }
      setOrders(live.orders);
      if (live.menuStamp !== stampRef.current) {
        stampRef.current = live.menuStamp;
        router.refresh();
      }
      schedule(live.orders.some((o) => isActive(orderStage(o))) ? ACTIVE_MS : IDLE_MS);
    } catch {
      schedule(IDLE_MS);
    } finally {
      inFlightRef.current = false;
    }
  }, [router, schedule, token]);

  useEffect(() => {
    pollRef.current = () => void poll();
  }, [poll]);

  useEffect(() => {
    ticketsRef.current = readTickets(token);
    stoppedRef.current = false;
    // The first status follows the page load: the menu was rendered just now.
    schedule(ticketsRef.current.length > 0 ? 0 : IDLE_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') schedule(0);
      else if (timerRef.current) clearTimeout(timerRef.current);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [schedule, token]);

  /** A new order was accepted: follow it right away. */
  const track = useCallback(
    (ticket: string) => {
      ticketsRef.current = addTicket(ticketsRef.current, ticket);
      writeTickets(token, ticketsRef.current);
      schedule(0);
    },
    [schedule, token],
  );

  return { orders, track };
}

const STAGES: Record<OrderStage, { icon: LucideIcon; tone: string }> = {
  confirming: { icon: Clock, tone: 'bg-warning-soft text-on-warning-soft' },
  sent: { icon: Send, tone: 'bg-info-soft text-on-info-soft' },
  preparing: { icon: ChefHat, tone: 'bg-info-soft text-on-info-soft' },
  ready: { icon: BellRing, tone: 'bg-success-soft text-on-success-soft' },
  served: { icon: CheckCheck, tone: 'bg-success-soft text-on-success-soft' },
  awaitingPayment: { icon: Wallet, tone: 'bg-warning-soft text-on-warning-soft' },
  paid: { icon: CircleCheck, tone: 'bg-surface-muted text-fg-muted' },
  cancelled: { icon: CircleX, tone: 'bg-danger-soft text-on-danger-soft' },
};

/** "Your orders": what this phone ordered at the table and how far along it is. */
export function MyOrders({ orders }: { orders: readonly PublicOrderLive[] }) {
  const { t, locale } = useI18n();
  const [announcement, setAnnouncement] = useState('');
  const seenRef = useRef<Map<string, OrderStage> | null>(null);

  useEffect(() => {
    const next = new Map(orders.map((o) => [o.ticket, orderStage(o)] as const));
    const seen = seenRef.current;
    seenRef.current = next;
    if (!seen) return;
    const changed = orders.find(
      (o) => seen.has(o.ticket) && seen.get(o.ticket) !== next.get(o.ticket),
    );
    if (changed) {
      setAnnouncement(
        t('qr.live.announce', {
          code: changed.orderCode,
          status: t(`qr.live.stage.${next.get(changed.ticket)!}`),
        }),
      );
    }
  }, [orders, t]);

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {orders.length > 0 ? (
        <section aria-labelledby="my-orders" className="pt-3 pb-1">
          <h2
            id="my-orders"
            className="flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-fg-muted uppercase"
          >
            <ReceiptText aria-hidden className="size-3.5" />
            {t('qr.live.title')}
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {orders.map((order) => {
              const stage = orderStage(order);
              const { icon: Icon, tone } = STAGES[stage];
              return (
                <li key={order.ticket}>
                  <details
                    open={isActive(stage)}
                    className="group rounded-xl border border-line bg-surface px-4 shadow-sm"
                  >
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {t('qr.live.order', { code: order.orderCode })}
                        </span>
                        <span className="block text-xs text-fg-muted tabular-nums">
                          {formatVnd(locale, order.totalVnd)}
                        </span>
                      </span>
                      <span
                        className={cx(
                          'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
                          tone,
                        )}
                      >
                        <Icon aria-hidden className="size-3.5" />
                        {t(`qr.live.stage.${stage}`)}
                      </span>
                    </summary>
                    <ul className="divide-y divide-line border-t border-line">
                      {order.items.map((item, index) => (
                        <li
                          key={`${item.name}:${index}`}
                          className={cx(
                            'flex items-center gap-3 py-2 text-sm',
                            item.kitchenStatus === 'voided' && 'text-fg-muted line-through',
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">
                            <span className="tabular-nums">{item.quantity} × </span>
                            {item.name}
                          </span>
                          <span className="shrink-0 text-xs text-fg-muted">
                            {t(`qr.live.item.${item.kitchenStatus}`)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}
