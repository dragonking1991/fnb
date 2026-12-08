'use client';

import { Ban } from 'lucide-react';
import { useState, useTransition } from 'react';
import { cancelMessageAction } from '@/app/actions/messaging';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui';

export function CancelMessage({ branchId, messageId }: { branchId: string; messageId: string }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await cancelMessageAction(branchId, messageId);
      if (!result.ok) {
        setError(t(`errors.${result.code}`));
        return;
      }
      setDone(true);
    });
  };
  if (done) return <p role="status">{t('messages.cancelled')}</p>;
  if (!confirming)
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        <Ban className="size-4" aria-hidden="true" />
        {t('messages.cancel')}
      </Button>
    );
  return (
    <div className="space-y-2">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <p className="text-sm">{t('messages.confirmCancel')}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" busy={busy} onClick={submit}>
          <Ban className="size-4" aria-hidden="true" />
          {t(error ? 'common.actions.retry' : 'common.actions.confirm')}
        </Button>
        {!error ? (
          <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>
            {t('common.actions.cancel')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
