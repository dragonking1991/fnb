import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GuestTickets } from './guest-tickets.js';

const key = () => randomBytes(32).toString('base64');

describe('GuestTickets', () => {
  const tickets = new GuestTickets(key());
  const [tenant, table, order] = [randomUUID(), randomUUID(), randomUUID()];
  const ticket = tickets.issue(tenant, table, order);

  it('round-trips the order id for the same shop and table', () => {
    expect(ticket).toMatch(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/);
    expect(tickets.verify(tenant, table, ticket)).toBe(order);
    expect(tickets.issue(tenant, table, order)).toBe(ticket);
  });

  it('rejects tickets of another table, shop or key', () => {
    expect(tickets.verify(tenant, randomUUID(), ticket)).toBeNull();
    expect(tickets.verify(randomUUID(), table, ticket)).toBeNull();
    expect(new GuestTickets(key()).verify(tenant, table, ticket)).toBeNull();
  });

  it('rejects a ticket pointed at another order or malformed', () => {
    const [, tag] = ticket.split('.');
    const other = Buffer.from(randomUUID().replaceAll('-', ''), 'hex').toString('base64url');
    expect(tickets.verify(tenant, table, `${other}.${tag}`)).toBeNull();
    expect(tickets.verify(tenant, table, `${ticket}x`)).toBeNull();
    expect(tickets.verify(tenant, table, ticket.replace('.', ''))).toBeNull();
  });
});
