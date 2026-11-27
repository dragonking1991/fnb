import { QrCode } from 'lucide-react';
import { PreferenceBar } from '@/components/preference-bar';
import { StateScreen } from '@/components/ui';
import { getPreferences, guestI18n } from '@/lib/guest';

/** Opened without a table link: explain how to start. */
export default async function Home() {
  const { locale, theme } = await getPreferences();
  const { t } = guestI18n(locale);
  return (
    <StateScreen
      icon={<QrCode aria-hidden className="size-8" />}
      title={t('qr.landing.title')}
      description={t('qr.landing.description')}
      footer={<PreferenceBar theme={theme} />}
    />
  );
}
