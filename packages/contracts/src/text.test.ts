import { describe, expect, it } from 'vitest';
import { escapeSpreadsheetCell, sanitizePlainText } from './text.js';
import { createOrderRequestSchema } from './schemas/orders.js';

describe('sanitizePlainText', () => {
  it('removes ESC/POS control bytes that could kick the cash drawer', () => {
    expect(sanitizePlainText('Ít đá\x1Bp\x00\x19\xFA')).toBe('Ít đáp\u00FA');
    expect(sanitizePlainText('a\x1D\x56\x00b')).toBe('aVb');
  });

  it('removes bidi overrides and zero-width characters', () => {
    expect(sanitizePlainText('Bàn\u202E 5\u200B')).toBe('Bàn 5');
  });

  it('normalises Vietnamese to NFC and collapses whitespace', () => {
    const decomposed = 'Pho\u031B\u0309  bo\u0300'; // "Phở  bò" in NFD
    expect(sanitizePlainText(decomposed)).toBe('Phở bò');
  });

  it('keeps line breaks only in multiline mode', () => {
    expect(sanitizePlainText('a\r\nb')).toBe('a b');
    expect(sanitizePlainText(' a \r\n\r\n\r\n b ', { multiline: true })).toBe('a\n\nb');
  });
});

describe('escapeSpreadsheetCell', () => {
  it('neutralises formula prefixes only', () => {
    expect(escapeSpreadsheetCell('=HYPERLINK("http://x")')).toBe('\'=HYPERLINK("http://x")');
    expect(escapeSpreadsheetCell('-1+1')).toBe("'-1+1");
    expect(escapeSpreadsheetCell('Cà phê sữa')).toBe('Cà phê sữa');
  });
});

describe('createOrderRequestSchema', () => {
  const productId = '0195f3b4-1c2d-7e3f-8a9b-0c1d2e3f4a5b';

  it('rejects client-supplied prices, tenant or status (mass assignment)', () => {
    for (const extra of [{ unitPriceVnd: 0 }, { tenantId: productId }, { status: 'paid' }]) {
      const result = createOrderRequestSchema.safeParse({
        items: [{ productId, quantity: 1 }],
        ...extra,
      });
      expect(result.success).toBe(false);
    }
    const lineExtra = createOrderRequestSchema.safeParse({
      items: [{ productId, quantity: 1, unitPriceVnd: 0 }],
    });
    expect(lineExtra.success).toBe(false);
  });

  it('bounds quantity and sanitises notes', () => {
    expect(
      createOrderRequestSchema.safeParse({ items: [{ productId, quantity: 0 }] }).success,
    ).toBe(false);
    expect(
      createOrderRequestSchema.safeParse({ items: [{ productId, quantity: -1 }] }).success,
    ).toBe(false);
    const ok = createOrderRequestSchema.parse({
      items: [{ productId, quantity: 2, note: ' ít\x1B đường ' }],
    });
    expect(ok.items[0]?.note).toBe('ít đường');
  });
});
