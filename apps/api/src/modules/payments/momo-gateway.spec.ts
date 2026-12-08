import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  MomoGateway,
  MomoUnavailableError,
  momoSign,
  verdictOf,
  verifyMomoIpn,
  type MomoCredentials,
  type MomoIpn,
} from './momo-gateway.js';

const creds: MomoCredentials = {
  environment: 'sandbox',
  partnerCode: 'MOMOTEST',
  accessKey: 'F8BBA842ECF85',
  secretKey: 'K951B6PE1waDMi640xX08PD3vg6EkVlz',
};

function signedIpn(over: Partial<MomoIpn> = {}): MomoIpn {
  const ipn = {
    partnerCode: creds.partnerCode,
    orderId: 'FNBM0123456789ABCDEF',
    requestId: 'req-1',
    amount: 90_000,
    orderInfo: 'FnB A1',
    orderType: 'momo_wallet',
    transId: 4_088_878_653,
    resultCode: 0,
    message: 'Thành công.',
    payType: 'qr',
    responseTime: 1_721_720_663_942,
    extraData: '',
    signature: '',
    ...over,
  };
  const raw =
    `accessKey=${creds.accessKey}&amount=${ipn.amount}&extraData=${ipn.extraData}` +
    `&message=${ipn.message}&orderId=${ipn.orderId}&orderInfo=${ipn.orderInfo}` +
    `&orderType=${ipn.orderType}&partnerCode=${ipn.partnerCode}&payType=${ipn.payType}` +
    `&requestId=${ipn.requestId}&responseTime=${ipn.responseTime}&resultCode=${ipn.resultCode}` +
    `&transId=${ipn.transId}`;
  return { ...ipn, signature: createHmac('sha256', creds.secretKey).update(raw).digest('hex') };
}

describe('MoMo signatures', () => {
  it('signs k=v pairs joined by & with HMAC-SHA256', () => {
    expect(
      momoSign(
        [
          ['a', 1],
          ['b', 'x'],
        ],
        'k',
      ),
    ).toBe(createHmac('sha256', 'k').update('a=1&b=x').digest('hex'));
  });

  it('accepts a genuine IPN and rejects any tampered field or wrong key', () => {
    const ipn = signedIpn();
    expect(verifyMomoIpn(ipn, creds.accessKey, creds.secretKey)).toBe(true);
    expect(verifyMomoIpn({ ...ipn, amount: 9_000 }, creds.accessKey, creds.secretKey)).toBe(false);
    expect(verifyMomoIpn({ ...ipn, resultCode: 1006 }, creds.accessKey, creds.secretKey)).toBe(
      false,
    );
    expect(verifyMomoIpn(ipn, creds.accessKey, 'another-secret-key-123')).toBe(false);
  });

  it('maps result codes to verdicts', () => {
    expect(verdictOf(0)).toBe('succeeded');
    expect(verdictOf(1000)).toBe('pending');
    expect(verdictOf(9000)).toBe('pending');
    expect(verdictOf(1006)).toBe('failed');
  });
});

describe('MomoGateway', () => {
  const request = {
    orderId: 'FNBM0123456789ABCDEF',
    requestId: 'req-1',
    amountVnd: 90_000,
    orderInfo: 'FnB A1',
    ipnUrl: 'https://api.fnb.test/v1/webhooks/momo/x',
    redirectUrl: 'https://fnb.test/',
    expireMinutes: 10,
    lang: 'vi' as const,
  };
  const reply = (body: unknown) =>
    vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body)));

  it('sends a signed captureWallet request to the environment host', async () => {
    const fetchImpl = reply({
      partnerCode: creds.partnerCode,
      orderId: request.orderId,
      amount: request.amountVnd,
      resultCode: 0,
      payUrl: 'https://test-payment.momo.vn/pay/x',
      qrCodeUrl: '00020101021226110007vn.momo38',
    });
    const result = await new MomoGateway(fetchImpl).create(creds, request);
    expect(result.qrCodeUrl).toBe('00020101021226110007vn.momo38');
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://test-payment.momo.vn/v2/gateway/api/create');
    expect(init?.redirect).toBe('error');
    const sent = JSON.parse(init?.body as string) as Record<string, string | number>;
    const raw =
      `accessKey=${creds.accessKey}&amount=90000&extraData=&ipnUrl=${request.ipnUrl}` +
      `&orderId=${request.orderId}&orderInfo=${request.orderInfo}&partnerCode=${creds.partnerCode}` +
      `&redirectUrl=${request.redirectUrl}&requestId=req-1&requestType=captureWallet`;
    expect(sent.signature).toBe(createHmac('sha256', creds.secretKey).update(raw).digest('hex'));
    expect(sent).not.toHaveProperty('accessKey');
    expect(JSON.stringify(sent)).not.toContain(creds.secretKey);
  });

  it('refuses a response for another order or amount, a bad payment link, or a network error', async () => {
    const base = {
      partnerCode: creds.partnerCode,
      orderId: request.orderId,
      amount: request.amountVnd,
      resultCode: 0,
    };
    for (const body of [
      { ...base, orderId: 'FNBMOTHER' },
      { ...base, amount: 1_000 },
      { ...base, payUrl: 'http://evil.test/pay' },
    ]) {
      await expect(new MomoGateway(reply(body)).create(creds, request)).rejects.toBeInstanceOf(
        MomoUnavailableError,
      );
    }
    const down = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));
    await expect(new MomoGateway(down).create(creds, request)).rejects.toBeInstanceOf(
      MomoUnavailableError,
    );
  });
});
