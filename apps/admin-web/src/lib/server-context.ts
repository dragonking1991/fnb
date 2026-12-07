import 'server-only';
import type { AppConfig, Locale } from '@fnb/contracts';
import {
  LOCALE_COOKIE,
  THEME_COOKIE,
  buildMessages,
  createTranslator,
  parseTheme,
  resolveLocale,
  type Messages,
  type ThemePreference,
  type Translate,
} from '@fnb/web-kit';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { ApiProblem, apiFetch } from './api';

export const getPreferences = cache(
  async (): Promise<{ locale: Locale; theme: ThemePreference }> => {
    const store = await cookies();
    return {
      locale: resolveLocale(store.get(LOCALE_COOKIE)?.value),
      theme: parseTheme(store.get(THEME_COOKIE)?.value),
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
    const config = withTenantTexts ? await getAppConfig() : null;
    const overrides = config?.textOverrides[locale] ?? {};
    const messages = buildMessages(locale, overrides, config?.tenant.industryKey ?? 'fnb');
    return { locale, messages, t: createTranslator(messages) };
  },
);
