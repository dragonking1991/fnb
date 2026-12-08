import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { guestOrderTicketSchema } from '@fnb/contracts';

const TAG_BYTES = 16;

/**
 * Guest order tickets: `base64url(order id) . base64url(HMAC(shop, table, order))`.
 * Stateless, so an idempotent replay returns the same ticket, and bound to the
 * table: a ticket copied to another table's link (or another shop) is ignored.
 * The key is derived from the secrets key, so rotating that key voids them all.
 */
export class GuestTickets {
  private readonly key: Buffer;

  constructor(secretsKeyBase64: string) {
    this.key = Buffer.from(
      hkdfSync(
        'sha256',
        Buffer.from(secretsKeyBase64, 'base64'),
        Buffer.alloc(0),
        'fnb/guest-order-ticket/v1',
        32,
      ),
    );
  }

  issue(tenantId: string, tableId: string, orderId: string): string {
    const id = Buffer.from(orderId.replaceAll('-', ''), 'hex').toString('base64url');
    return `${id}.${this.tag(tenantId, tableId, orderId).toString('base64url')}`;
  }

  /** The order id, or null for a malformed, forged or foreign ticket. */
  verify(tenantId: string, tableId: string, ticket: string): string | null {
    if (!guestOrderTicketSchema.safeParse(ticket).success) return null;
    const [id, tag] = ticket.split('.') as [string, string];
    const hex = Buffer.from(id, 'base64url').toString('hex');
    if (hex.length !== 32) return null;
    const orderId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    const given = Buffer.from(tag, 'base64url');
    const expected = this.tag(tenantId, tableId, orderId);
    return given.length === expected.length && timingSafeEqual(given, expected) ? orderId : null;
  }

  private tag(tenantId: string, tableId: string, orderId: string): Buffer {
    return createHmac('sha256', this.key)
      .update(`${tenantId}:${tableId}:${orderId}`)
      .digest()
      .subarray(0, TAG_BYTES);
  }
}
