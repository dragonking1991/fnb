import { createHmac } from 'node:crypto';
import type { MomoEnvironment } from '@fnb/contracts';
import { z } from 'zod';
import { safeEqual } from '../../common/security/crypto.js';

export const MOMO_HOSTS: Record<MomoEnvironment, string> = {
  sandbox: 'https://test-payment.momo.vn',
  production: 'https://payment.momo.vn',
};

const TIMEOUT_MS = 10_000;

/** MoMo signs `k1=v1&k2=v2…` (keys in its documented order) with HMAC-SHA256, hex. */
export function momoSign(fields: readonly (readonly [string, string | number])[], secret: string) {
  const raw = fields.map(([k, v]) => `${k}=${v}`).join('&');
  return createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
}

export interface MomoCredentials {
  readonly environment: MomoEnvironment;
  readonly partnerCode: string;
  readonly accessKey: string;
  readonly secretKey: string;
}

export interface CreateMomoPayment {
  readonly orderId: string;
  readonly requestId: string;
  readonly amountVnd: number;
  readonly orderInfo: string;
  readonly ipnUrl: string;
  readonly redirectUrl: string;
  readonly expireMinutes: number;
  readonly lang: 'vi' | 'en';
}

const createResponseSchema = z.object({
  partnerCode: z.string(),
  orderId: z.string(),
  amount: z.number().int(),
  resultCode: z.number().int(),
  payUrl: z
    .string()
    .max(1000)
    .regex(/^https:\/\//)
    .nullish(),
  deeplink: z
    .string()
    .max(2000)
    .regex(/^momo:\/\//)
    .nullish(),
  qrCodeUrl: z.string().max(2000).nullish(),
});
export type MomoCreateResult = z.infer<typeof createResponseSchema>;

const queryResponseSchema = z.object({
  partnerCode: z.string(),
  orderId: z.string(),
  amount: z.number().int(),
  resultCode: z.number().int(),
  transId: z.number().int().nullish(),
});
export type MomoQueryResult = z.infer<typeof queryResponseSchema>;

/** IPN body (unknown fields are dropped; every signed field is required). */
export const momoIpnSchema = z.object({
  partnerCode: z.string().max(40),
  orderId: z.string().max(50),
  requestId: z.string().max(50),
  amount: z.number().int(),
  orderInfo: z.string().max(255),
  orderType: z.string().max(40),
  transId: z.number().int(),
  resultCode: z.number().int(),
  message: z.string().max(255),
  payType: z.string().max(40),
  responseTime: z.number().int(),
  extraData: z.string().max(1000),
  signature: z.string().regex(/^[0-9a-f]{64}$/),
});
export type MomoIpn = z.infer<typeof momoIpnSchema>;

/** Verifies an IPN with the merchant's secret (constant-time). */
export function verifyMomoIpn(ipn: MomoIpn, accessKey: string, secretKey: string): boolean {
  const expected = momoSign(
    [
      ['accessKey', accessKey],
      ['amount', ipn.amount],
      ['extraData', ipn.extraData],
      ['message', ipn.message],
      ['orderId', ipn.orderId],
      ['orderInfo', ipn.orderInfo],
      ['orderType', ipn.orderType],
      ['partnerCode', ipn.partnerCode],
      ['payType', ipn.payType],
      ['requestId', ipn.requestId],
      ['responseTime', ipn.responseTime],
      ['resultCode', ipn.resultCode],
      ['transId', ipn.transId],
    ],
    secretKey,
  );
  return safeEqual(expected, ipn.signature);
}

/** Result codes that are not a final verdict yet (initiated, processing, authorised). */
const PENDING_CODES = new Set([1000, 7000, 7002, 9000]);
export type MomoVerdict = 'succeeded' | 'pending' | 'failed';
export const verdictOf = (resultCode: number): MomoVerdict =>
  resultCode === 0 ? 'succeeded' : PENDING_CODES.has(resultCode) ? 'pending' : 'failed';

export class MomoUnavailableError extends Error {}

/** Thin MoMo v2 client; `fetchImpl` is replaceable in tests. */
export class MomoGateway {
  constructor(private readonly fetchImpl: typeof fetch = (...args) => fetch(...args)) {}

  async create(creds: MomoCredentials, p: CreateMomoPayment): Promise<MomoCreateResult> {
    const extraData = '';
    const requestType = 'captureWallet';
    const signature = momoSign(
      [
        ['accessKey', creds.accessKey],
        ['amount', p.amountVnd],
        ['extraData', extraData],
        ['ipnUrl', p.ipnUrl],
        ['orderId', p.orderId],
        ['orderInfo', p.orderInfo],
        ['partnerCode', creds.partnerCode],
        ['redirectUrl', p.redirectUrl],
        ['requestId', p.requestId],
        ['requestType', requestType],
      ],
      creds.secretKey,
    );
    const body = {
      partnerCode: creds.partnerCode,
      requestId: p.requestId,
      amount: p.amountVnd,
      orderId: p.orderId,
      orderInfo: p.orderInfo,
      redirectUrl: p.redirectUrl,
      ipnUrl: p.ipnUrl,
      requestType,
      extraData,
      autoCapture: true,
      orderExpireTime: p.expireMinutes,
      lang: p.lang,
      signature,
    };
    const result = createResponseSchema.safeParse(
      await this.post(creds, '/v2/gateway/api/create', body),
    );
    if (
      !result.success ||
      result.data.partnerCode !== creds.partnerCode ||
      result.data.orderId !== p.orderId ||
      result.data.amount !== p.amountVnd
    ) {
      throw new MomoUnavailableError('unexpected create response');
    }
    return result.data;
  }

  async query(creds: MomoCredentials, orderId: string, requestId: string) {
    const signature = momoSign(
      [
        ['accessKey', creds.accessKey],
        ['orderId', orderId],
        ['partnerCode', creds.partnerCode],
        ['requestId', requestId],
      ],
      creds.secretKey,
    );
    const result = queryResponseSchema.safeParse(
      await this.post(creds, '/v2/gateway/api/query', {
        partnerCode: creds.partnerCode,
        requestId,
        orderId,
        lang: 'vi',
        signature,
      }),
    );
    if (
      !result.success ||
      result.data.partnerCode !== creds.partnerCode ||
      result.data.orderId !== orderId
    ) {
      throw new MomoUnavailableError('unexpected query response');
    }
    return result.data;
  }

  private async post(creds: MomoCredentials, path: string, body: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${MOMO_HOSTS[creds.environment]}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new MomoUnavailableError('network');
    }
    const text = await res.text().catch(() => '');
    if (text.length > 20_000) throw new MomoUnavailableError('response too large');
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new MomoUnavailableError(`status ${res.status}`);
    }
  }
}

export const MOMO_GATEWAY = Symbol('MOMO_GATEWAY');
