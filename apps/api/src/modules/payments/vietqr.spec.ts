import { describe, expect, it } from 'vitest';
import { buildVietQrPayload, crc16ccitt } from './vietqr.js';

describe('VietQR payload', () => {
  it('uses CRC-16/CCITT-FALSE (reference check value 29B1)', () => {
    expect(crc16ccitt('123456789')).toBe('29B1');
  });

  it('encodes bank, account, exact amount and intent code with a valid CRC', () => {
    const payload = buildVietQrPayload({
      bankBin: '970436',
      accountNumber: '0123456789',
      amountVnd: 58_000,
      purpose: 'FNBBVWK9KCV89',
    });
    expect(payload.startsWith('000201010212')).toBe(true); // dynamic QR
    expect(payload).toContain('0010A000000727');
    expect(payload).toContain('0006970436011001234567890208QRIBFTTA');
    expect(payload).toContain('5303704540558000');
    expect(payload).toContain('0813FNBBVWK9KCV89');
    const body = payload.slice(0, -4);
    expect(body.endsWith('6304')).toBe(true);
    expect(payload.slice(-4)).toBe(crc16ccitt(body));
  });

  it('rejects inputs that could corrupt or smuggle TLV fields', () => {
    const base = {
      bankBin: '970436',
      accountNumber: '0123456789',
      amountVnd: 1,
      purpose: 'FNB0000000000',
    };
    expect(() => buildVietQrPayload({ ...base, purpose: 'FNB 6304ABCD\u0000' })).toThrow();
    expect(() => buildVietQrPayload({ ...base, amountVnd: 0 })).toThrow();
    expect(() => buildVietQrPayload({ ...base, amountVnd: 1.5 })).toThrow();
    expect(() => buildVietQrPayload({ ...base, accountNumber: '01-23' })).toThrow();
    expect(() => buildVietQrPayload({ ...base, bankBin: '97043' })).toThrow();
  });
});
