'use client';

import { Check, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { decideCashbookEntryAction } from '@/app/actions/cashbook';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui';

export function EntryDecision({ branchId, entryId }: { branchId: string; entryId: string }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [pending, setPending] = useState<{ status: 'approved' | 'rejected'; key: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const submit = () => {
    if (!pending) return;
    setError(null);
    startTransition(async () => {
      const result = await decideCashbookEntryAction(
        branchId,
        entryId,
        pending.status,
        pending.key,
      );
      if (!result.ok) {
        setError(t(`errors.${result.code}`));
        return;
      }
      setSaved(true);
    });
  };
  if (saved) return <p role="status">{t(`cashbook.status.${pending?.status}`)}</p>;
  if (!pending)
    return (
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setPending({ status: 'approved', key: crypto.randomUUID() })}>
          <Check className="size-4" aria-hidden="true" />
          {t('cashbook.approve')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => setPending({ status: 'rejected', key: crypto.randomUUID() })}
        >
          <X className="size-4" aria-hidden="true" />
          {t('cashbook.reject')}
        </Button>
      </div>
    );
  return (
    <div className="space-y-2">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <p className="text-sm">
        {t('cashbook.confirm')} <strong>{t(`cashbook.status.${pending.status}`)}</strong>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button busy={busy} onClick={submit}>
          <Check className="size-4" aria-hidden="true" />
          {t(error ? 'common.actions.retry' : 'common.actions.confirm')}
        </Button>
        {!error ? (
          <Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>
            {t('common.actions.cancel')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
