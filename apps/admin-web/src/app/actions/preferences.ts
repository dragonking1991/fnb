'use server';

import { localeSchema } from '@fnb/contracts';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE, THEME_COOKIE, preferenceCookieOptions } from '@/lib/session';

const THEMES = new Set(['light', 'dark', 'system']);

export async function setThemeAction(theme: string): Promise<void> {
  if (THEMES.has(theme)) (await cookies()).set(THEME_COOKIE, theme, preferenceCookieOptions);
}

export async function setLocaleAction(locale: string): Promise<void> {
  const parsed = localeSchema.safeParse(locale);
  if (parsed.success) (await cookies()).set(LOCALE_COOKIE, parsed.data, preferenceCookieOptions);
}
