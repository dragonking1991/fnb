'use client';

import { CircleAlert } from 'lucide-react';
import { useI18n } from '@/components/i18n-provider';

/** Never renders error details (they could contain server internals). */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="mx-auto mt-16 max-w-md rounded-lg border border-line bg-surface p-6 text-center shadow-sm"
    >
      <CircleAlert className="mx-auto mb-3 size-8 text-danger" aria-hidden="true" />
      <p className="font-semibold text-fg">{t('common.states.error')}</p>
      <p className="mt-2 text-sm text-fg-muted">{t('common.guidance.loadFailure')}</p>
      {error.digest ? (
        <p className="mt-1 font-mono text-xs text-fg-muted">ref: {error.digest}</p>
      ) : null}
      <button
        type="button"
        onClick={reset}
        className="mt-4 min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-on-primary"
      >
        {t('common.guidance.reload')}
      </button>
    </div>
  );
}
