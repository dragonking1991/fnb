import { DEFAULT_LOCALE, type Locale } from '@fnb/contracts';
import { FLAT_MESSAGES, formatMessage, isSupportedLocale, validateOverride } from '@fnb/i18n';

export type Messages = Readonly<Record<string, string>>;
export type Translate = (key: string, params?: Record<string, string | number>) => string;

export function resolveLocale(value: string | undefined): Locale {
  return value && isSupportedLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * Default messages + tenant overrides. Overrides are re-validated here as
 * well (defence in depth) and are rendered as plain text by React.
 */
export function buildMessages(
  locale: Locale,
  overrides: Readonly<Record<string, string>> = {},
): Messages {
  const messages: Record<string, string> = Object.fromEntries(FLAT_MESSAGES[locale]);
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

export const formatVnd = (locale: Locale, amount: number) =>
  new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
