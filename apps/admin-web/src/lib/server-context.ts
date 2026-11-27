import 'server-only';
import type { AppConfig, Locale } from '@fnb/contracts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { ApiProblem, apiFetch } from './api';
import {
  buildMessages,
  createTranslator,
  resolveLocale,
  type Messages,
  type Translate,
} from './i18n';
import { LOCALE_COOKIE, THEME_COOKIE } from './session';

export type ThemePreference = 'light' | 'dark' | 'system';

export const getPreferences = cache(
  async (): Promise<{ locale: Locale; theme: ThemePreference }> => {
    const store = await cookies();
    const theme = store.get(THEME_COOKIE)?.value;
    return {
      locale: resolveLocale(store.get(LOCALE_COOKIE)?.value),
      theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    };
  },
);

/** App configuration for the admin surface; unauthenticated users go to /login. */
export const getAppConfig = cache(async (): Promise<AppConfig> => {
  try {
    return await apiFetch<AppConfig>('/v1/app-config?surface=admin');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 401) redirect('/login');
    throw err;
  }
});

export const getI18n = cache(
  async (withTenantTexts = true): Promise<{ locale: Locale; messages: Messages; t: Translate }> => {
    const { locale } = await getPreferences();
    const overrides = withTenantTexts ? ((await getAppConfig()).textOverrides[locale] ?? {}) : {};
    const messages = buildMessages(locale, overrides);
    return { locale, messages, t: createTranslator(messages) };
  },
);
