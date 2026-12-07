/**
 * Browser-safe helpers shared by the Next.js apps (admin-web, order-web):
 * translations with tenant overrides, locale negotiation, preferences and
 * speech results. Server-only security helpers live in `@fnb/web-kit/server`.
 */
import { DEFAULT_LOCALE, getIndustry, type IndustryKey, type Locale } from '@fnb/contracts';
import { FLAT_MESSAGES, formatMessage, isSupportedLocale, validateOverride } from '@fnb/i18n';

export { SPEECH_UNSURE_BELOW, readSpeech, type HeardSpeech, type SpeechPhrase } from './speech.js';

export type Messages = Readonly<Record<string, string>>;
export type Translate = (key: string, params?: Readonly<Record<string, string | number>>) => string;
export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_COOKIE = 'fnb_theme';
export const LOCALE_COOKIE = 'fnb_locale';
export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

export function parseTheme(value: string | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function resolveLocale(value: string | undefined): Locale {
  return value && isSupportedLocale(value) ? value : DEFAULT_LOCALE;
}

/** Best supported locale from an Accept-Language header (q-values honoured). */
export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  fallback: Locale = DEFAULT_LOCALE,
): Locale {
  if (!acceptLanguage) return fallback;
  const ranked = acceptLanguage
    .slice(0, 512)
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.split(';').map((s) => s.trim());
      const q = params.find((p) => p.startsWith('q='));
      const quality = q === undefined ? 1 : Number(q.slice(2));
      const language = tag.toLowerCase().split('-')[0] ?? '';
      return { language, quality: Number.isFinite(quality) ? quality : 0, index };
    })
    .filter((entry) => entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);
  for (const { language } of ranked) if (isSupportedLocale(language)) return language;
  return fallback;
}

/**
 * Default messages + tenant overrides. Overrides are re-validated here as well
 * (defence in depth: the API validates on write and on read) and are only
 * ever rendered as plain text.
 */
export function buildMessages(
  locale: Locale,
  overrides: Readonly<Record<string, string>> = {},
  industryKey: IndustryKey = 'fnb',
): Messages {
  const messages: Record<string, string> = Object.fromEntries(FLAT_MESSAGES[locale]);
  Object.assign(messages, getIndustry(industryKey).terminology[locale]);
  for (const [key, value] of Object.entries(overrides)) {
    const check = validateOverride(locale, key, value);
    if (check.ok) messages[key] = check.value;
  }
  return messages;
}

export function createTranslator(messages: Messages): Translate {
  return (key, params) => {
    const template = Object.hasOwn(messages, key) ? messages[key]! : key;
    return params ? formatMessage(template, params) : template;
  };
}

/** Subset of messages for a page, to keep the client payload small. */
export function pickMessages(messages: Messages, prefixes: readonly string[]): Messages {
  return Object.fromEntries(
    Object.entries(messages).filter(([key]) => prefixes.some((prefix) => key.startsWith(prefix))),
  );
}

export function formatVnd(locale: Locale, amount: number): string {
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Message key for a count: catalogs define `<key>.one` and `<key>.other`
 * (identical in Vietnamese, which has no grammatical plural).
 */
export function pluralKey(locale: Locale, key: string, count: number): string {
  return `${key}.${new Intl.PluralRules(locale).select(count) === 'one' ? 'one' : 'other'}`;
}
