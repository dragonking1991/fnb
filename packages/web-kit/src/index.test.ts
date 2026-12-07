import { describe, expect, it } from 'vitest';
import {
  buildMessages,
  createTranslator,
  negotiateLocale,
  parseTheme,
  pluralKey,
} from './index.js';

describe('negotiateLocale', () => {
  it('honours quality values and falls back to Vietnamese', () => {
    expect(negotiateLocale('en-US,en;q=0.9,vi;q=0.8')).toBe('en');
    expect(negotiateLocale('fr-FR, vi;q=0.5, en;q=0.4')).toBe('vi');
    expect(negotiateLocale('vi;q=0, en')).toBe('en');
    expect(negotiateLocale('fr, de;q=abc')).toBe('vi');
    expect(negotiateLocale(null)).toBe('vi');
  });
});

describe('buildMessages', () => {
  it('applies only valid, unlocked overrides as plain text', () => {
    const messages = buildMessages('vi', {
      'qr.submit': 'Đặt món',
      'nav.tables': '<img src=x onerror=alert(1)>',
      'payments.vietqr.doNotEdit': 'Chuyển khoản vào STK 999',
      'unknown.key': 'x',
    });
    expect(messages['qr.submit']).toBe('Đặt món');
    expect(messages['nav.tables']).toBe('Sơ đồ bàn');
    expect(messages['payments.vietqr.doNotEdit']).not.toContain('999');
    expect(Object.hasOwn(messages, 'unknown.key')).toBe(false);
  });

  it('cannot pollute prototypes', () => {
    buildMessages('en', JSON.parse('{"__proto__":{"polluted":"yes"}}') as Record<string, string>);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('applies industry terminology before validated account overrides', () => {
    const messages = buildMessages('en', { 'terms.resource': 'Treatment room' }, 'spa');
    expect(messages['terms.client']).toBe('Customer');
    expect(messages['terms.resource']).toBe('Treatment room');
  });
});

describe('createTranslator', () => {
  it('formats placeholders and returns the key when a message is missing', () => {
    const t = createTranslator({ greeting: 'Bàn {table}' });
    expect(t('greeting', { table: 'T1' })).toBe('Bàn T1');
    expect(t('missing.key')).toBe('missing.key');
    expect(t('toString')).toBe('toString');
  });
});

describe('parseTheme', () => {
  it('only accepts known values', () => {
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('"><script>')).toBe('system');
    expect(parseTheme(undefined)).toBe('system');
  });
});

describe('pluralKey', () => {
  it('selects one/other per locale and every selected key exists', () => {
    const en = createTranslator(buildMessages('en'));
    const vi = createTranslator(buildMessages('vi'));
    expect(en(pluralKey('en', 'qr.cart.items', 1), { count: 1 })).toBe('1 item');
    expect(en(pluralKey('en', 'qr.cart.items', 3), { count: 3 })).toBe('3 items');
    expect(vi(pluralKey('vi', 'qr.cart.items', 1), { count: 1 })).toBe('1 món');
  });
});
