import { FileX } from 'lucide-react';
import { quoteTokenSchema, type PublicQuoteView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { ApiProblem, publicApi } from '@/lib/api';
import { getPreferences } from '@/lib/guest';
import { PreferenceBar } from '@/components/preference-bar';
import { StateScreen } from '@/components/ui';
import { QuoteApp } from './quote-app';
import { buildMessages, pickMessages, createTranslator } from '@fnb/web-kit';
import { I18nProvider } from '@/components/i18n-provider';
export const metadata: Metadata = {
  title: 'Quote · FnB',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { locale, theme } = await getPreferences();
  const messages = pickMessages(buildMessages(locale), ['quote.', 'common.']);
  const t = createTranslator(messages);
  let quote: PublicQuoteView | null = null;
  let unavailable = false;
  if (quoteTokenSchema.safeParse(token).success) {
    try {
      quote = await publicApi<PublicQuoteView>(`/v1/public/quotes/${token}`);
    } catch (error) {
      if (!(error instanceof ApiProblem && error.status === 404)) unavailable = true;
    }
  }
  if (!quote)
    return (
      <StateScreen
        icon={<FileX className="size-8" />}
        title={t('quote.unavailable')}
        description={t(unavailable ? 'quote.busy' : 'quote.invalid')}
        footer={<PreferenceBar theme={theme} />}
      />
    );
  return (
    <I18nProvider locale={locale} messages={messages}>
      <div className="mx-auto flex max-w-2xl justify-end px-5 pt-4">
        <PreferenceBar theme={theme} />
      </div>
      <QuoteApp token={token} quote={quote} locale={locale} />
    </I18nProvider>
  );
}
