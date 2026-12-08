import 'server-only';
import {
  GUEST_TEXT_PREFIXES,
  type Locale,
  type PublicBookingView,
  type PublicMenuView,
  bookingTokenSchema,
  qrTokenSchema,
} from '@fnb/contracts';
import { isSupportedLocale } from '@fnb/i18n';
import {
  LOCALE_COOKIE,
  THEME_COOKIE,
  buildMessages,
  createTranslator,
  negotiateLocale,
  parseTheme,
  pickMessages,
  type Messages,
  type ThemePreference,
  type Translate,
} from '@fnb/web-kit';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { ApiProblem, publicApi } from './api';

/** Saved choice first, then the browser language (guests rarely change it). */
export const getPreferences = cache(
  async (): Promise<{ locale: Locale; theme: ThemePreference }> => {
    const store = await cookies();
    const saved = store.get(LOCALE_COOKIE)?.value;
    const locale =
      saved && isSupportedLocale(saved)
        ? saved
        : negotiateLocale((await headers()).get('accept-language'));
    return { locale, theme: parseTheme(store.get(THEME_COOKIE)?.value) };
  },
);

/** Guest pages only ship the guest (`qr.*`/`booking.*`/`common.*`) messages, with the shop's overrides. */
export function guestI18n(
  locale: Locale,
  overrides: Readonly<Record<string, string>> = {},
): { messages: Messages; t: Translate } {
  const messages = pickMessages(buildMessages(locale, overrides), GUEST_TEXT_PREFIXES);
  return { messages, t: createTranslator(messages) };
}

export type MenuResult =
  | { readonly kind: 'ok'; readonly menu: PublicMenuView }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'rate_limited' };

/** One API call per request even when metadata and the page both need the menu. */
export const loadMenu = cache(async (token: string): Promise<MenuResult> => {
  if (!qrTokenSchema.safeParse(token).success) return { kind: 'not_found' };
  try {
    const menu = await publicApi<PublicMenuView>(`/v1/public/qr/${token}/menu`);
    return { kind: 'ok', menu };
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 404) return { kind: 'not_found' };
    if (err instanceof ApiProblem && err.code === 'module_disabled') return { kind: 'unavailable' };
    if (err instanceof ApiProblem && err.status === 429) return { kind: 'rate_limited' };
    throw err;
  }
});

export type BookingResult =
  | { readonly kind: 'ok'; readonly booking: PublicBookingView }
  | { readonly kind: 'not_found' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'rate_limited' };

export const loadBooking = cache(async (token: string): Promise<BookingResult> => {
  if (!bookingTokenSchema.safeParse(token).success) return { kind: 'not_found' };
  try {
    const booking = await publicApi<PublicBookingView>(`/v1/public/booking/${token}`);
    return { kind: 'ok', booking };
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 404) return { kind: 'not_found' };
    if (err instanceof ApiProblem && err.code === 'module_disabled') return { kind: 'unavailable' };
    if (err instanceof ApiProblem && err.status === 429) return { kind: 'rate_limited' };
    throw err;
  }
});
