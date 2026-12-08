import { GUEST_LIVE_LIMITS } from '@fnb/contracts';
import { describe, expect, it } from 'vitest';
import { addTicket, keepTickets, orderStage, parseTickets } from './orders';

const ticket = (n: number) => `${String(n).padStart(22, 'A')}.${'B'.repeat(22)}`;

describe('order tickets', () => {
  it('parses only well-formed, distinct tickets, at most the limit', () => {
    expect(parseTickets(null)).toEqual([]);
    expect(parseTickets('{')).toEqual([]);
    expect(parseTickets('{"a":1}')).toEqual([]);
    expect(parseTickets(JSON.stringify([ticket(1), 'x', ticket(1), 7, ticket(2)]))).toEqual([
      ticket(1),
      ticket(2),
    ]);
    const many = Array.from({ length: 20 }, (_, i) => ticket(i));
    expect(parseTickets(JSON.stringify(many))).toHaveLength(GUEST_LIVE_LIMITS.ticketsMax);
  });

  it('adds the newest first and forgets the ones the API no longer knows', () => {
    let list = addTicket([ticket(1), ticket(2)], ticket(3));
    expect(list).toEqual([ticket(3), ticket(1), ticket(2)]);
    expect(addTicket(list, ticket(2))).toEqual([ticket(2), ticket(3), ticket(1)]);
    for (let i = 10; i < 30; i += 1) list = addTicket(list, ticket(i));
    expect(list).toHaveLength(GUEST_LIVE_LIMITS.ticketsMax);
    expect(keepTickets([ticket(1), ticket(2)], [{ ticket: ticket(2) }])).toEqual([ticket(2)]);
  });
});

describe('orderStage', () => {
  const items = (...statuses: string[]) =>
    statuses.map((kitchenStatus) => ({ name: 'x', quantity: 1, kitchenStatus })) as never;

  it('follows the order status, then the slowest dish', () => {
    expect(orderStage({ status: 'pending_confirmation', items: items('pending') })).toBe(
      'confirming',
    );
    expect(orderStage({ status: 'open', items: items('pending', 'pending') })).toBe('sent');
    expect(orderStage({ status: 'open', items: items('preparing', 'pending') })).toBe('preparing');
    expect(orderStage({ status: 'open', items: items('ready', 'pending') })).toBe('preparing');
    expect(orderStage({ status: 'open', items: items('ready', 'served', 'voided') })).toBe('ready');
    expect(orderStage({ status: 'open', items: items('served', 'voided') })).toBe('served');
    expect(orderStage({ status: 'open', items: items('voided') })).toBe('cancelled');
    expect(orderStage({ status: 'awaiting_payment', items: items('served') })).toBe(
      'awaitingPayment',
    );
    expect(orderStage({ status: 'paid', items: items('ready') })).toBe('paid');
    expect(orderStage({ status: 'cancelled', items: items('pending') })).toBe('cancelled');
  });
});
