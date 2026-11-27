import { QrCode } from 'lucide-react';
import { PreferenceBar } from '@/components/preference-bar';
import { StateScreen } from '@/components/ui';
import { getPreferences, guestI18n } from '@/lib/guest';

/** Unknown, malformed and rotated table links all look the same. */
export default async function NotFound() {
  const { locale, theme } = await getPreferences();
  const { t } = guestI18n(locale);
  return (
    <StateScreen
      icon={<QrCode aria-hidden className="size-8" />}
      title={t('qr.invalidLink.title')}
      description={t('qr.invalidLink.description')}
      footer={<PreferenceBar theme={theme} />}
    />
  );
}
