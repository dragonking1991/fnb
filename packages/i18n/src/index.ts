import {
  GUEST_TEXT_PREFIXES,
  LOCALES,
  getIndustry,
  sanitizePlainText,
  type IndustryKey,
  type Locale,
} from '@fnb/contracts';
import enAdmin from './locales/en/admin.json' with { type: 'json' };
import enCommon from './locales/en/common.json' with { type: 'json' };
import enGuest from './locales/en/guest.json' with { type: 'json' };
import enPos from './locales/en/pos.json' with { type: 'json' };
import viAdmin from './locales/vi/admin.json' with { type: 'json' };
import viCommon from './locales/vi/common.json' with { type: 'json' };
import viGuest from './locales/vi/guest.json' with { type: 'json' };
import viPos from './locales/vi/pos.json' with { type: 'json' };

export type MessageTree = { readonly [key: string]: string | MessageTree };

function mergeNamespaces(...files: MessageTree[]): MessageTree {
  const out: Record<string, string | MessageTree> = {};
  for (const file of files) {
    for (const [ns, value] of Object.entries(file)) {
      if (Object.hasOwn(out, ns)) throw new Error(`Duplicate i18n namespace: ${ns}`);
      out[ns] = value;
    }
  }
  return out;
}

/** Bundled default messages. Vietnamese is the source of truth. */
export const MESSAGES: Readonly<Record<Locale, MessageTree>> = {
  vi: mergeNamespaces(viCommon, viAdmin, viPos, viGuest),
  en: mergeNamespaces(enCommon, enAdmin, enPos, enGuest),
};

export function flattenMessages(tree: MessageTree, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') flat.set(path, value);
    else for (const [k, v] of flattenMessages(value, path)) flat.set(k, v);
  }
  return flat;
}

export const FLAT_MESSAGES: Readonly<Record<Locale, ReadonlyMap<string, string>>> = {
  vi: flattenMessages(MESSAGES.vi),
  en: flattenMessages(MESSAGES.en),
};

export const MESSAGE_KEYS: ReadonlySet<string> = new Set(FLAT_MESSAGES.vi.keys());

/**
 * Texts tenants may NOT override: sign-in, error and payment wording are
 * classic phishing targets ("transfer to account …"), and the VietQR, review
 * payout-account and MoMo screens guard where the money goes (H2).
 */
export const LOCKED_KEY_PREFIXES = [
  'auth.',
  'errors.',
  'payments.',
  'vietqr.',
  'paymentReview.',
  'payoutAccounts.',
  'momo.',
  'momoSettings.',
] as const;

export function isLockedKey(key: string): boolean {
  return LOCKED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

/** Sorted, de-duplicated `{name}` placeholders of a message. */
export function placeholdersOf(message: string): string[] {
  return [...new Set([...message.matchAll(PLACEHOLDER)].map((m) => m[1] ?? ''))].sort();
}

/** Simple `{name}` interpolation for non-React consumers (print, email). */
export function formatMessage(
  template: string,
  params: Record<string, string | number> = {},
): string {
  return template.replace(PLACEHOLDER, (whole, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : whole,
  );
}

export const MAX_OVERRIDE_LENGTH = 200;

/** Keys rendered on the public QR pages, i.e. shown to customers. */
export function isGuestFacingKey(key: string): boolean {
  return GUEST_TEXT_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/**
 * Account/phone-number-like digit runs (6+ digits, optionally separated by
 * spaces, dots or dashes) and payment wording, matched on lower-cased text
 * without Vietnamese diacritics. Guest-facing texts may not contain them:
 * whoever can edit texts must not be able to show customers "transfer to
 * account …" (payout accounts are owner-only). Shared with Dart via codegen.
 */
export const PAYMENT_DETAILS_PATTERN =
  '\\d(?:[\\s.\\-]?\\d){5,}|\\b(?:stk|so tk|tai khoan|chuyen khoan|ngan hang|bank(?:ing)?|account|transfer|iban|swift|momo|zalo ?pay|vnpay|viettel ?(?:pay|money)|shopee ?pay)\\b';
const PAYMENT_DETAILS = new RegExp(PAYMENT_DETAILS_PATTERN);

/** Lower case without diacritics ("Chuyển Khoản" → "chuyen khoan"). */
export function foldForMatching(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export function containsPaymentDetails(value: string): boolean {
  return PAYMENT_DETAILS.test(foldForMatching(value));
}

export type OverrideValidation =
  | { ok: true; value: string }
  | {
      ok: false;
      code: 'text_key_unknown' | 'text_key_locked' | 'text_invalid' | 'text_payment_details';
      reason: string;
    };

/**
 * Tenant text overrides are plain text: same placeholders as the default,
 * no markup, no stray ICU braces, sanitised, length-capped.
 */
export function validateOverride(locale: Locale, key: string, raw: string): OverrideValidation {
  const base = FLAT_MESSAGES[locale].get(key);
  if (base === undefined) return { ok: false, code: 'text_key_unknown', reason: 'unknown key' };
  if (isLockedKey(key)) return { ok: false, code: 'text_key_locked', reason: 'locked key' };
  const value = sanitizePlainText(raw);
  const invalid = (reason: string): OverrideValidation => ({
    ok: false,
    code: 'text_invalid',
    reason,
  });
  if (value.length === 0 || value.length > MAX_OVERRIDE_LENGTH) return invalid('length');
  if (/[<>]/.test(value)) return invalid('markup');
  if (/[{}]/.test(value.replace(PLACEHOLDER, ''))) return invalid('braces');
  const expected = placeholdersOf(base);
  const actual = placeholdersOf(value);
  if (expected.length !== actual.length || expected.some((p, i) => p !== actual[i])) {
    return invalid('placeholders');
  }
  if (isGuestFacingKey(key) && containsPaymentDetails(value)) {
    return { ok: false, code: 'text_payment_details', reason: 'payment details on a guest page' };
  }
  return { ok: true, value };
}

/**
 * Default messages with tenant overrides applied. Every override is
 * re-validated and only existing string leaves are replaced, so stored data
 * can never inject new keys (e.g. `__proto__`) or markup.
 */
export function messagesWithOverrides(
  locale: Locale,
  overrides: Readonly<Record<string, string>>,
): MessageTree {
  // Message trees are plain JSON, so a JSON round-trip is a safe deep clone.
  const tree = JSON.parse(JSON.stringify(MESSAGES[locale])) as Record<string, unknown>;
  for (const [key, raw] of Object.entries(overrides)) {
    const check = validateOverride(locale, key, raw);
    if (!check.ok) continue;
    const parts = key.split('.');
    let node: Record<string, unknown> = tree;
    for (const part of parts.slice(0, -1)) {
      const next = Object.hasOwn(node, part) ? node[part] : undefined;
      if (typeof next !== 'object' || next === null) break;
      node = next as Record<string, unknown>;
    }
    const leaf = parts.at(-1);
    if (leaf && Object.hasOwn(node, leaf) && typeof node[leaf] === 'string')
      node[leaf] = check.value;
  }
  return tree as MessageTree;
}

/** Base messages → industry terminology → account overrides. */
export function messagesWithIndustry(
  locale: Locale,
  industryKey: IndustryKey,
  overrides: Readonly<Record<string, string>> = {},
): MessageTree {
  return messagesWithOverrides(locale, {
    ...getIndustry(industryKey).terminology[locale],
    ...overrides,
  });
}

export function isSupportedLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}
