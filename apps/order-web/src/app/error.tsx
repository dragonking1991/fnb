'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import { useI18n } from '@/components/i18n-provider';
import { StateScreen, buttonStyles } from '@/components/ui';

/** Never renders error details (they could contain server internals). */
export default function GuestError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();
  return (
    <StateScreen
      icon={<TriangleAlert aria-hidden className="size-8" />}
      title={t('common.states.error')}
      description={t('qr.unavailable.description')}
      action={
        <button type="button" onClick={reset} className={buttonStyles.primary}>
          <RotateCcw aria-hidden className="size-4" />
          {t('common.actions.retry')}
        </button>
      }
    />
  );
}
