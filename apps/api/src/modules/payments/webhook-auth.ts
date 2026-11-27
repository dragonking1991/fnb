import { createHmac } from 'node:crypto';
import { safeEqual } from '../../common/security/crypto.js';

export type WebhookAuthScheme = 'sepay_hmac' | 'sepay_apikey' | 'casso_v2';
export type VerifyFailure =
  'missing_signature' | 'malformed_signature' | 'stale_timestamp' | 'bad_signature';
export type VerifyResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: VerifyFailure };

type Headers = Readonly<Record<string, string | string[] | undefined>>;

function header(headers: Headers, name: string): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? undefined : value;
}

const ok: VerifyResult = { ok: true };
const fail = (reason: VerifyFailure): VerifyResult => ({ ok: false, reason });

/**
 * SePay HMAC-SHA256: X-SePay-Signature = "sha256=" + hex(HMAC(secret, `${ts}.${rawBody}`)),
 * X-SePay-Timestamp = unix seconds. Signs the RAW body bytes (never re-serialise).
 */
export function verifySepayHmac(
  rawBody: Buffer,
  headers: Headers,
  secret: string,
  nowSeconds: number,
  toleranceSeconds: number,
): VerifyResult {
  const signature = header(headers, 'x-sepay-signature');
  const timestamp = header(headers, 'x-sepay-timestamp');
  if (!signature || !timestamp) return fail('missing_signature');
  if (!/^\d{1,12}$/.test(timestamp) || !/^sha256=[0-9a-f]{64}$/.test(signature))
    return fail('malformed_signature');
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return fail('stale_timestamp');
  const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex')}`;
  return safeEqual(expected, signature) ? ok : fail('bad_signature');
}

/** SePay API key: `Authorization: Apikey <key>`. */
export function verifySepayApiKey(headers: Headers, secret: string): VerifyResult {
  const authorization = header(headers, 'authorization');
  if (!authorization) return fail('missing_signature');
  if (!authorization.startsWith('Apikey ')) return fail('malformed_signature');
  return safeEqual(authorization, `Apikey ${secret}`) ? ok : fail('bad_signature');
}

export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeysDeep((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

const asciiEscape = (json: string): string =>
  json.replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * Casso Webhook V2: X-Casso-Signature = "t=<ms>,v1=<hex HMAC-SHA512>" over
 * `${t}.${JSON(body with keys sorted recursively)}` (official reference vector
 * in webhook-auth.spec.ts). Both JS- and Python-style JSON escaping accepted.
 */
export function verifyCassoV2(
  body: unknown,
  headers: Headers,
  secret: string,
  nowMs: number,
  toleranceMs: number,
): VerifyResult {
  const signature = header(headers, 'x-casso-signature');
  if (!signature) return fail('missing_signature');
  const match = /^t=(\d{10,16}),v1=([0-9a-f]{128})$/.exec(signature);
  if (!match) return fail('malformed_signature');
  const [, t, v1] = match as unknown as [string, string, string];
  if (Math.abs(nowMs - Number(t)) > toleranceMs) return fail('stale_timestamp');
  const json = JSON.stringify(sortKeysDeep(body));
  const candidates = json === asciiEscape(json) ? [json] : [json, asciiEscape(json)];
  for (const candidate of candidates) {
    const expected = createHmac('sha512', secret).update(`${t}.${candidate}`).digest('hex');
    if (safeEqual(expected, v1)) return ok;
  }
  return fail('bad_signature');
}
