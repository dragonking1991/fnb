'use client';
import { Check, FileText } from 'lucide-react';
import { useState, useTransition } from 'react';
import type { PublicQuoteView, Locale } from '@fnb/contracts';
import { acceptQuote } from './action';
import { useI18n } from '@/components/i18n-provider';
export function QuoteApp({
  token,
  quote,
  locale,
}: {
  token: string;
  quote: PublicQuoteView;
  locale: Locale;
}) {
  const { t } = useI18n();
  const [accepted, setAccepted] = useState(quote.accepted);
  const [busy, transition] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-5">
      <h1 className="flex items-center gap-3 text-2xl font-semibold">
        <FileText aria-hidden />
        {quote.title}
      </h1>
      <p>
        {t('quote.version')} {quote.version}
      </p>
      <ul className="space-y-3">
        {quote.items.map((item, index) => (
          <li key={index} className="rounded-lg border border-line bg-surface p-4">
            <p className="font-semibold">{item.name}</p>
            <p>
              {item.quantity} × {item.unitPriceVnd.toLocaleString(locale)} VND
            </p>
          </li>
        ))}
      </ul>
      <p className="text-xl font-semibold">{quote.totalVnd.toLocaleString(locale)} VND</p>
      <p className="text-sm">
        {t('quote.expires')}:{' '}
        {quote.expiresAt ? new Date(quote.expiresAt).toLocaleString(locale) : '—'}
      </p>
      <p className="text-sm text-fg-muted">{t('quote.hint')}</p>
      {accepted ? (
        <p role="status" className="flex items-center gap-2">
          <Check aria-hidden />
          {t('quote.accepted')}
        </p>
      ) : (
        <div className="space-y-3">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5"
              checked={confirm}
              disabled={busy}
              onChange={(e) => setConfirm(e.target.checked)}
            />
            {t('quote.confirm')}
          </label>
          <button
            disabled={!confirm || busy}
            className="min-h-11 rounded-md bg-primary px-5 text-on-primary disabled:opacity-50"
            onClick={() =>
              transition(async () => {
                setError(null);
                try {
                  const result = await acceptQuote(token, quote.version);
                  if (result.ok) setAccepted(true);
                  else setError(t(result.code === 'invalid' ? 'quote.invalid' : 'quote.uncertain'));
                } catch {
                  setError(t('quote.connection'));
                }
              })
            }
          >
            {t('quote.accept')}
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-danger">
          {error}
        </p>
      ) : null}
    </main>
  );
}
