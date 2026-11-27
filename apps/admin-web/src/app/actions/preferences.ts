'use server';

import { localeSchema } from '@fnb/contracts';
import { LOCALE_COOKIE, THEME_COOKIE, THEME_PREFERENCES } from '@fnb/web-kit';
import { preferenceCookieOptions } from '@fnb/web-kit/server';
import { cookies } from 'next/headers';
import { SECURE_COOKIES } from '@/lib/session';

const THEMES = new Set<string>(THEME_PREFERENCES);
const cookieOptions = preferenceCookieOptions(SECURE_COOKIES);

export async function setThemeAction(theme: string): Promise<void> {
  if (THEMES.has(theme)) (await cookies()).set(THEME_COOKIE, theme, cookieOptions);
}

export async function setLocaleAction(locale: string): Promise<void> {
  const parsed = localeSchema.safeParse(locale);
  if (parsed.success) (await cookies()).set(LOCALE_COOKIE, parsed.data, cookieOptions);
}
