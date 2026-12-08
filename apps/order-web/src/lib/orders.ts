import { GUEST_LIVE_LIMITS, guestOrderTicketSchema, type PublicOrderLive } from '@fnb/contracts';

/**
 * Tickets of the orders this browser placed at one table, newest first. Kept
 * in localStorage so a reload (or a closed tab) still shows their progress;
 * the API drops them from its answer once the visit window is over.
 */
export function parseTickets(raw: string | null): readonly string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const valid = value.filter((v) => guestOrderTicketSchema.safeParse(v).success) as string[];
    return [...new Set(valid)].slice(0, GUEST_LIVE_LIMITS.ticketsMax);
  } catch {
    return [];
  }
}

export function addTicket(tickets: readonly string[], ticket: string): readonly string[] {
  return [ticket, ...tickets.filter((t) => t !== ticket)].slice(0, GUEST_LIVE_LIMITS.ticketsMax);
}

/** Keeps only the tickets the API still reports (unknown or expired ones are forgotten). */
export function keepTickets(
  tickets: readonly string[],
  orders: readonly Pick<PublicOrderLive, 'ticket'>[],
): readonly string[] {
  const known = new Set(orders.map((o) => o.ticket));
  return tickets.filter((t) => known.has(t));
}

export const ticketsKey = (token: string) => `fnb.orders:${token}`;

export function readTickets(token: string): readonly string[] {
  try {
    return parseTickets(localStorage.getItem(ticketsKey(token)));
  } catch {
    return [];
  }
}

export function writeTickets(token: string, tickets: readonly string[]): void {
  try {
    if (tickets.length === 0) localStorage.removeItem(ticketsKey(token));
    else localStorage.setItem(ticketsKey(token), JSON.stringify(tickets));
  } catch {
    // Private mode or quota: progress still shows until the page is closed.
  }
}

export type OrderStage =
  | 'confirming'
  | 'sent'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'awaitingPayment'
  | 'paid'
  | 'cancelled';

/** One headline per order; while it is cooking, the furthest-behind dish decides. */
export function orderStage(order: Pick<PublicOrderLive, 'status' | 'items'>): OrderStage {
  switch (order.status) {
    case 'pending_confirmation':
      return 'confirming';
    case 'awaiting_payment':
      return 'awaitingPayment';
    case 'paid':
      return 'paid';
    case 'cancelled':
      return 'cancelled';
    default: {
      const live = order.items.filter((i) => i.kitchenStatus !== 'voided');
      if (live.length === 0) return 'cancelled';
      if (live.every((i) => i.kitchenStatus === 'served')) return 'served';
      if (live.every((i) => i.kitchenStatus === 'served' || i.kitchenStatus === 'ready'))
        return 'ready';
      if (live.some((i) => i.kitchenStatus !== 'pending')) return 'preparing';
      return 'sent';
    }
  }
}

/** Orders whose progress can still change (the page polls faster while any exist). */
export const isActive = (stage: OrderStage) => stage !== 'paid' && stage !== 'cancelled';
