import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { extractIntentCode, parseCassoV2, parseSepay, parseVietnamTime } from './providers.js';
import { verifyCassoV2, verifySepayApiKey, verifySepayHmac } from './webhook-auth.js';

const SECRET = 'test-secret-123';
const NOW = 1_795_750_000;

function sepayHeaders(body: Buffer, ts: number, secret = SECRET) {
  const sig = createHmac('sha256', secret).update(`${ts}.`).update(body).digest('hex');
  return { 'x-sepay-signature': `sha256=${sig}`, 'x-sepay-timestamp': String(ts) };
}

describe('SePay HMAC-SHA256', () => {
  const body = Buffer.from('{"id":1,"transferAmount":58000}');

  it('accepts a valid signature over the raw body', () => {
    expect(verifySepayHmac(body, sepayHeaders(body, NOW), SECRET, NOW, 300)).toEqual({ ok: true });
  });

  it('rejects wrong secret, tampered body, stale timestamp and missing headers', () => {
    expect(verifySepayHmac(body, sepayHeaders(body, NOW, 'other'), SECRET, NOW, 300)).toMatchObject(
      { reason: 'bad_signature' },
    );
    const tampered = Buffer.from('{"id":1,"transferAmount":58001}');
    expect(verifySepayHmac(tampered, sepayHeaders(body, NOW), SECRET, NOW, 300)).toMatchObject({
      reason: 'bad_signature',
    });
    expect(verifySepayHmac(body, sepayHeaders(body, NOW - 301), SECRET, NOW, 300)).toMatchObject({
      reason: 'stale_timestamp',
    });
    expect(verifySepayHmac(body, {}, SECRET, NOW, 300)).toMatchObject({
      reason: 'missing_signature',
    });
    expect(
      verifySepayHmac(
        body,
        { 'x-sepay-signature': 'md5=1', 'x-sepay-timestamp': 'x' },
        SECRET,
        NOW,
        300,
      ),
    ).toMatchObject({
      reason: 'malformed_signature',
    });
  });
});

describe('SePay API key', () => {
  it('requires the exact "Apikey <key>" header', () => {
    expect(verifySepayApiKey({ authorization: `Apikey ${SECRET}` }, SECRET)).toEqual({ ok: true });
    expect(verifySepayApiKey({ authorization: 'Apikey nope' }, SECRET)).toMatchObject({
      reason: 'bad_signature',
    });
    expect(verifySepayApiKey({ authorization: `Bearer ${SECRET}` }, SECRET)).toMatchObject({
      reason: 'malformed_signature',
    });
  });
});

describe('Casso Webhook V2', () => {
  // Official reference vector: github.com/CassoHQ/casso-webhook-v2-verify-signature (python.py).
  const key = 'mgExMrjj4i7a1p8Cs6LmFbpCd8lbw4sSX4LZXPag7TKazeIogtR90tvWYTkwQbvs';
  const t = 1_727_948_258_788;
  const body = {
    error: 0,
    data: {
      id: 0,
      reference: 'MA_GIAO_DICH_THU_NGHIEM',
      description: 'giao dich thu nghiem',
      amount: 599000,
      runningBalance: 25000000,
      transactionDateTime: '2024-10-03 15:06:37',
      accountNumber: '88888888',
      bankName: 'VPBank',
      bankAbbreviation: 'VPB',
      virtualAccountNumber: '',
      virtualAccountName: '',
      counterAccountName: 'NGUYEN VAN A',
      counterAccountNumber: '8888888888',
      counterAccountBankId: '970415',
      counterAccountBankName: 'VietinBank',
    },
  };
  const header = {
    'x-casso-signature':
      't=1727948258788,v1=ed0a4bd2e826d5cb69988cdb141e6c1a080e21f3b57eb72cd78192220042b9e7dde0868fc667faea8e224900fa7904e7c88dfa098032fb2d6b6996856e8b7ff3',
  };

  it('verifies the official reference signature (keys sorted recursively)', () => {
    expect(verifyCassoV2(body, header, key, t, 60_000)).toEqual({ ok: true });
  });

  it('rejects modified amounts, foreign keys and stale timestamps', () => {
    const modified = { ...body, data: { ...body.data, amount: 1 } };
    expect(verifyCassoV2(modified, header, key, t, 60_000)).toMatchObject({
      reason: 'bad_signature',
    });
    expect(verifyCassoV2(body, header, 'another-key', t, 60_000)).toMatchObject({
      reason: 'bad_signature',
    });
    expect(verifyCassoV2(body, header, key, t + 120_000, 60_000)).toMatchObject({
      reason: 'stale_timestamp',
    });
  });

  it('normalises the payload, mapping negative amounts to outgoing transfers', () => {
    expect(parseCassoV2(body)).toMatchObject({
      ok: true,
      transactions: [
        {
          provider: 'casso',
          providerTxnId: '0',
          direction: 'in',
          amountVnd: 599000,
          accountNumber: '88888888',
        },
      ],
    });
    const out = parseCassoV2({ ...body, data: { ...body.data, amount: -5000 } });
    expect(out).toMatchObject({ transactions: [{ direction: 'out', amountVnd: 5000 }] });
    expect(parseCassoV2({ error: 1, data: body.data })).toMatchObject({ ok: false });
  });
});

describe('payload parsing', () => {
  it('parses the documented SePay body', () => {
    const result = parseSepay({
      id: 92704,
      gateway: 'Vietcombank',
      transactionDate: '2024-07-02 11:08:33',
      accountNumber: '1017588888',
      subAccount: '',
      code: 'SEVN63DC8E5C',
      content: 'SEVN63DC8E5C chuyen tien',
      transferType: 'in',
      description: 'NGUYEN VAN A chuyen tien',
      transferAmount: 5000000,
      accumulated: 105000000,
      referenceCode: 'FT24012345678',
    });
    expect(result).toMatchObject({
      ok: true,
      transactions: [
        {
          providerTxnId: '92704',
          amountVnd: 5_000_000,
          direction: 'in',
          occurredAt: '2024-07-02T04:08:33.000Z',
        },
      ],
    });
    expect(parseSepay({ id: 'x' })).toMatchObject({ ok: false });
  });

  it('extracts intent codes despite bank formatting', () => {
    expect(extractIntentCode('Thanh toan fnb-bvwk 9kcv89 cam on')).toBe('FNBBVWK9KCV89');
    expect(extractIntentCode('FNBBVWK9KCV8')).toBeNull();
    expect(extractIntentCode('no code here')).toBeNull();
  });

  it('reads bank times as Vietnam local time', () => {
    expect(parseVietnamTime('2026-11-27 07:00:00')).toBe('2026-11-27T00:00:00.000Z');
    expect(parseVietnamTime('27/11/2026')).toBeNull();
  });
});
