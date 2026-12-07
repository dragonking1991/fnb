import { ERROR_CODES, MODULE_CATALOG, PERMISSION_KEYS } from '@fnb/contracts';
import { describe, expect, it } from 'vitest';
import {
  FLAT_MESSAGES,
  MESSAGE_KEYS,
  containsPaymentDetails,
  isGuestFacingKey,
  messagesWithOverrides,
  messagesWithIndustry,
  placeholdersOf,
  validateOverride,
} from './index.js';

describe('message catalogs', () => {
  it('have identical keys and placeholders in every locale', () => {
    const vi = FLAT_MESSAGES.vi;
    const en = FLAT_MESSAGES.en;
    expect([...en.keys()].sort()).toEqual([...vi.keys()].sort());
    for (const [key, viText] of vi) {
      expect(placeholdersOf(en.get(key) ?? ''), key).toEqual(placeholdersOf(viText));
    }
  });

  it('contain only non-empty plain text with well-formed keys', () => {
    for (const flat of Object.values(FLAT_MESSAGES)) {
      for (const [key, text] of flat) {
        expect(key).toMatch(/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+)+$/);
        expect(text.trim().length, key).toBeGreaterThan(0);
        expect(/[<>]/.test(text), key).toBe(false);
        expect(/[{}]/.test(text.replace(/\{[A-Za-z][A-Za-z0-9_]*\}/g, '')), key).toBe(false);
      }
    }
  });

  it('translate every module, navigation entry, permission and error code', () => {
    const required = new Set<string>(ERROR_CODES.map((c) => `errors.${c}`));
    PERMISSION_KEYS.forEach((p) => required.add(`permissions.${p}`));
    for (const m of MODULE_CATALOG) {
      required.add(m.labelKey);
      required.add(m.descriptionKey);
      m.nav.forEach((n) => required.add(n.labelKey));
    }
    for (const key of required) expect(MESSAGE_KEYS.has(key), key).toBe(true);
  });
});

describe('tenant overrides', () => {
  it('accepts plain text that keeps placeholders, after sanitising', () => {
    expect(validateOverride('vi', 'nav.tables', ' Sơ đồ phòng\u202E ')).toEqual({
      ok: true,
      value: 'Sơ đồ phòng',
    });
    expect(validateOverride('en', 'tables.seats.other', '{count} chairs')).toEqual({
      ok: true,
      value: '{count} chairs',
    });
  });

  it('rejects unknown, locked, markup, braces and placeholder changes', () => {
    expect(validateOverride('vi', 'nav.nope', 'x')).toMatchObject({ code: 'text_key_unknown' });
    expect(
      validateOverride('vi', 'payments.vietqr.scanToPay', 'Chuyển vào STK 123 {amount}'),
    ).toMatchObject({
      code: 'text_key_locked',
    });
    expect(validateOverride('vi', 'auth.login.title', 'Đăng nhập')).toMatchObject({
      code: 'text_key_locked',
    });
    expect(validateOverride('en', 'nav.tables', '<img src=x onerror=alert(1)>')).toMatchObject({
      reason: 'markup',
    });
    expect(validateOverride('en', 'nav.tables', 'Rooms {')).toMatchObject({ reason: 'braces' });
    expect(validateOverride('en', 'tables.seats.other', 'Seats')).toMatchObject({
      reason: 'placeholders',
    });
    expect(validateOverride('en', 'nav.tables', 'x'.repeat(201))).toMatchObject({
      reason: 'length',
    });
  });

  it('applies valid overrides only and cannot pollute prototypes', () => {
    const overrides = JSON.parse(
      '{"nav.tables":"Rooms","__proto__":"x","constructor.prototype.polluted":"yes","errors.forbidden":"Pay to account 0001 to continue"}',
    ) as Record<string, string>;
    expect(Object.keys(overrides)).toContain('__proto__');
    const tree = messagesWithOverrides('en', overrides);
    const nav = tree['nav'] as Record<string, string>;
    const errors = tree['errors'] as Record<string, string>;
    expect(nav['tables']).toBe('Rooms');
    expect(errors['forbidden']).toBe(FLAT_MESSAGES.en.get('errors.forbidden'));
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('industry terminology', () => {
  it('layers industry wording before account overrides in both locales', () => {
    const vi = messagesWithIndustry('vi', 'spa', { 'terms.resource': 'Phòng trị liệu' });
    const en = messagesWithIndustry('en', 'clinic');
    expect((vi['terms'] as Record<string, string>)['resource']).toBe('Phòng trị liệu');
    expect((vi['terms'] as Record<string, string>)['client']).toBe('Khách');
    expect((en['terms'] as Record<string, string>)['client']).toBe('Patient');
    expect((en['terms'] as Record<string, string>)['site']).toBe('Clinic');
  });
});

describe('guest-facing texts (anti-phishing)', () => {
  it('reject account/phone numbers and payment wording, with or without diacritics', () => {
    for (const text of [
      'Chuyển khoản trước tới STK 0123456789',
      'Vui long chuyen khoan cho quan',
      'Thanh toán qua MoMo nhé',
      'Gọi 0912 345 678 để đặt món',
      'Số tài khoản: 1903.2468.1357',
      'Pay by bank transfer first',
    ]) {
      expect(validateOverride('vi', 'qr.submitted.pending', text), text).toMatchObject({
        ok: false,
        code: 'text_payment_details',
      });
    }
  });

  it('allow ordinary wording, and leave staff-only texts alone', () => {
    expect(
      validateOverride('vi', 'qr.submitted.pending', 'Quán sẽ mang món ra ngay!'),
    ).toMatchObject({
      ok: true,
    });
    expect(validateOverride('vi', 'nav.tables', 'Phòng 1001-1002 STK')).toMatchObject({ ok: true });
  });

  it('never flag the default messages', () => {
    for (const locale of ['vi', 'en'] as const) {
      for (const [key, value] of FLAT_MESSAGES[locale]) {
        if (isGuestFacingKey(key)) expect(containsPaymentDetails(value), key).toBe(false);
      }
    }
  });
});
