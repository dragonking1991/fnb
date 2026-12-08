import { CalendarX2, CirclePause, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { I18nProvider } from '@/components/i18n-provider';
import { PreferenceBar } from '@/components/preference-bar';
import { StateScreen } from '@/components/ui';
import { getPreferences, guestI18n, loadBooking } from '@/lib/guest';
import { BookingApp } from './booking-app';

interface Props {
  readonly params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const [result, { locale }] = await Promise.all([loadBooking(token), getPreferences()]);
  const { t } = guestI18n(locale, result.kind === 'ok' ? result.booking.textOverrides[locale] : {});
  return {
    title:
      result.kind === 'ok'
        ? `${t('booking.title')} · ${result.booking.shopName}`
        : t('booking.title'),
  };
}

/** Public booking page of one branch; the token in the URL is the branch's booking capability. */
export default async function BookingPage({ params }: Props) {
  const { token } = await params;
  const [result, { locale, theme }] = await Promise.all([loadBooking(token), getPreferences()]);

  if (result.kind !== 'ok') {
    const { t } = guestI18n(locale);
    const icon =
      result.kind === 'rate_limited' ? (
        <Clock aria-hidden className="size-8" />
      ) : result.kind === 'unavailable' ? (
        <CirclePause aria-hidden className="size-8" />
      ) : (
        <CalendarX2 aria-hidden className="size-8" />
      );
    return (
      <StateScreen
        icon={icon}
        title={
          result.kind === 'rate_limited'
            ? t('booking.title')
            : t(`booking.${result.kind === 'unavailable' ? 'unavailable' : 'invalidLink'}.title`)
        }
        description={
          result.kind === 'rate_limited'
            ? t('booking.busy')
            : t(
                `booking.${result.kind === 'unavailable' ? 'unavailable' : 'invalidLink'}.description`,
              )
        }
        footer={<PreferenceBar theme={theme} />}
      />
    );
  }

  const { textOverrides, ...booking } = result.booking;
  const { messages } = guestI18n(locale, textOverrides[locale]);
  return (
    <I18nProvider locale={locale} messages={messages}>
      <BookingApp token={token} booking={booking} theme={theme} />
    </I18nProvider>
  );
}
