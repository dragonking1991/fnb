import type { ReactNode } from 'react';
import { I18nProvider } from '@/components/i18n-provider';
import { Sidebar } from '@/components/shell/sidebar';
import { Topbar } from '@/components/shell/topbar';
import { getAppConfig, getI18n, getPreferences } from '@/lib/server-context';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const config = await getAppConfig();
  const { theme } = await getPreferences();
  const { locale, messages, t } = await getI18n();
  return (
    <I18nProvider locale={locale} messages={messages}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-surface focus:p-2 print:hidden"
      >
        {t('common.a11y.skipToContent')}
      </a>
      <Sidebar
        nav={config.nav}
        tenantName={config.tenant.name}
        pinScope={`${config.tenant.id}.${config.user.id}`}
      />
      <div className="lg:pl-64 print:pl-0">
        <Topbar
          t={t}
          theme={theme}
          displayName={config.user.displayName}
          roles={config.user.roles}
          nav={config.nav}
        />
        <main
          id="main"
          // Focus target of the skip link, and of dialogs whose opener is gone (a deleted row).
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-6 outline-none lg:px-8 lg:py-8 print:max-w-none print:p-0"
        >
          {children}
        </main>
      </div>
    </I18nProvider>
  );
}
