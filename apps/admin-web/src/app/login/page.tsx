import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { I18nProvider } from '@/components/i18n-provider';
import { PreferenceControls } from '@/components/shell/preference-controls';
import { getI18n, getPreferences } from '@/lib/server-context';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Đăng nhập · Sign in' };

export default async function LoginPage() {
  const { theme } = await getPreferences();
  const { locale, messages, t } = await getI18n(false);
  return (
    <I18nProvider locale={locale} messages={messages}>
      <main className="grid min-h-dvh lg:grid-cols-2">
        <section className="hidden flex-col justify-between bg-primary p-12 text-on-primary lg:flex">
          <p className="text-lg font-bold">{t('common.appName')}</p>
          <div className="space-y-4">
            <h1 className="text-4xl leading-tight font-bold">{t('common.tagline')}</h1>
            <p className="flex items-center gap-2 text-sm opacity-90">
              <ShieldCheck className="size-5" aria-hidden="true" />
              {t('modules.page.description')}
            </p>
          </div>
          <p className="text-xs opacity-75">
            © {new Date().getFullYear()} {t('common.appName')}
          </p>
        </section>
        <section className="flex flex-col">
          <div className="flex justify-end p-4">
            <PreferenceControls theme={theme} compact />
          </div>
          <div className="flex flex-1 items-center justify-center px-6 pb-16">
            <div className="w-full max-w-sm space-y-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-fg">{t('auth.login.title')}</h2>
                <p className="text-sm text-fg-muted">{t('auth.login.subtitle')}</p>
              </div>
              <LoginForm />
            </div>
          </div>
        </section>
      </main>
    </I18nProvider>
  );
}
