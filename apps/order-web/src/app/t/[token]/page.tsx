import { CirclePause, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { I18nProvider } from '@/components/i18n-provider';
import { PreferenceBar } from '@/components/preference-bar';
import { StateScreen } from '@/components/ui';
import { getPreferences, guestI18n, loadMenu } from '@/lib/guest';
import { OrderingApp } from './ordering-app';

interface Props {
  readonly params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const [result, { locale }] = await Promise.all([loadMenu(token), getPreferences()]);
  if (result.kind !== 'ok') return { title: guestI18n(locale).t('qr.title') };
  const { t } = guestI18n(locale, result.menu.textOverrides[locale]);
  return {
    title: `${t('qr.table', { table: result.menu.tableName })} · ${result.menu.branchName}`,
  };
}

/** Guest ordering page for one table; the token in the URL is the table's QR capability. */
export default async function TablePage({ params }: Props) {
  const { token } = await params;
  const [result, { locale, theme }] = await Promise.all([loadMenu(token), getPreferences()]);
  if (result.kind === 'not_found') notFound();

  if (result.kind !== 'ok') {
    const { t } = guestI18n(locale);
    const busy = result.kind === 'rate_limited';
    return (
      <StateScreen
        icon={
          busy ? (
            <Clock aria-hidden className="size-8" />
          ) : (
            <CirclePause aria-hidden className="size-8" />
          )
        }
        title={busy ? t('qr.title') : t('qr.unavailable.title')}
        description={busy ? t('qr.busy') : t('qr.unavailable.description')}
        footer={<PreferenceBar theme={theme} />}
      />
    );
  }

  const {
    branchName,
    tableName,
    categories,
    optionGroups,
    textOverrides,
    voiceOrdering,
    menuStamp,
  } = result.menu;
  const { messages } = guestI18n(locale, textOverrides[locale]);
  return (
    <I18nProvider locale={locale} messages={messages}>
      <OrderingApp
        token={token}
        menu={{ branchName, tableName, categories, optionGroups, voiceOrdering, menuStamp }}
        theme={theme}
      />
    </I18nProvider>
  );
}
