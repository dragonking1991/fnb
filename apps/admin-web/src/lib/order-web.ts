import 'server-only';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Public origin of the guest order site (`ORDER_WEB_ORIGIN`), printed into
 * table QR codes. Null when it is missing or not a plain http(s) origin —
 * production requires https (loopback aside, for local runs) so printed codes
 * never send guests over plain HTTP.
 */
export function orderWebOrigin(): string | null {
  const production = process.env.NODE_ENV === 'production';
  const raw = process.env.ORDER_WEB_ORIGIN ?? (production ? '' : 'http://localhost:3001');
  try {
    const url = new URL(raw);
    const secure =
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && (!production || LOOPBACK.has(url.hostname)));
    if (!secure || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Order page of a table; the token is the table's capability — never log it. */
export const tableOrderUrl = (origin: string, token: string): string =>
  `${origin}/t/${encodeURIComponent(token)}`;

/** Public booking page of a branch; the token is its capability — never log it. */
export const bookingPageUrl = (origin: string, token: string): string =>
  `${origin}/b/${encodeURIComponent(token)}`;
