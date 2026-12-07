import { DEFAULT_LOCALE, GUEST_TEXT_PREFIXES, INDUSTRY_CATALOG, LOCALES } from '@fnb/contracts';
import {
  FLAT_MESSAGES,
  LOCKED_KEY_PREFIXES,
  MAX_OVERRIDE_LENGTH,
  MESSAGE_KEYS,
  PAYMENT_DETAILS_PATTERN,
} from '@fnb/i18n';
import { HEADER, dartString, uniqueIdentifiers } from './dart.ts';

export function generateI18n(): string {
  const keys = [...MESSAGE_KEYS].sort();
  const ids = uniqueIdentifiers(keys);
  const locales = LOCALES.map((locale) => {
    const flat = FLAT_MESSAGES[locale];
    const entries = keys
      .map((k) => `    ${dartString(k)}: ${dartString(flat.get(k) ?? '')},`)
      .join('\n');
    return `  ${dartString(locale)}: {\n${entries}\n  },`;
  }).join('\n');
  const constants = keys
    .map((k) => `  static const String ${ids.get(k)} = ${dartString(k)};`)
    .join('\n');
  const industryTerms = INDUSTRY_CATALOG.map((industry) => {
    const locales = LOCALES.map((locale) => {
      const entries = Object.entries(industry.terminology[locale])
        .map(([key, value]) => `        ${dartString(key)}: ${dartString(value)},`)
        .join('\n');
      return `      ${dartString(locale)}: {\n${entries}\n      },`;
    }).join('\n');
    return `  ${dartString(industry.key)}: {\n${locales}\n  },`;
  }).join('\n');
  return `${HEADER('packages/i18n/src/locales/*/*.json')}
/// Supported locales; Vietnamese is the default and the source of truth.
const List<String> kSupportedLocales = [${LOCALES.map(dartString).join(', ')}];
const String kDefaultLocale = ${dartString(DEFAULT_LOCALE)};

/// Keys tenants may not override (sign-in, errors, payments: anti-phishing).
const List<String> kLockedKeyPrefixes = [${LOCKED_KEY_PREFIXES.map(dartString).join(', ')}];
const int kMaxOverrideLength = ${MAX_OVERRIDE_LENGTH};

/// Keys shown to customers on the QR pages; they may not carry payment details.
const List<String> kGuestTextPrefixes = [${GUEST_TEXT_PREFIXES.map(dartString).join(', ')}];

/// Account/phone numbers and payment wording (matched on folded lower-case text).
const String kPaymentDetailsPattern = ${dartString(PAYMENT_DETAILS_PATTERN)};

/// Default messages: locale → key → text with \`{placeholder}\` variables.
const Map<String, Map<String, String>> kMessages = {
${locales}
};

/// Terminology defaults layered between base messages and account overrides.
const Map<String, Map<String, Map<String, String>>> kIndustryTerms = {
${industryTerms}
};

/// Compile-time constants for every message key (typos fail to compile).
abstract final class T {
${constants}
}
`;
}
