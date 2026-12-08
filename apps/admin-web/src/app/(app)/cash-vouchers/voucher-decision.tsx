'use client';

import { Check, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { decideCashVoucherAction } from '@/app/actions/cash-vouchers';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui';

export function VoucherDecision({ branchId, voucherId }: { branchId: string; voucherId: string }) {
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
      const result = await decideCashVoucherAction(
        branchId,
        voucherId,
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
  if (saved) return <p role="status">{t(`cashVouchers.${pending?.status}`)}</p>;
  return (
    <div className="mt-3 space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {pending ? (
        <>
          <p>
            {t('cashVouchers.confirm')} <strong>{t(`cashVouchers.${pending.status}`)}</strong>
          </p>
          <Button busy={busy} onClick={submit}>
            <Check className="size-4" />
            {t(error ? 'common.actions.retry' : 'common.actions.confirm')}
          </Button>
          {!error ? (
            <Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>
              {t('common.actions.cancel')}
            </Button>
          ) : null}
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setPending({ status: 'approved', key: crypto.randomUUID() })}>
            <Check className="size-4" />
            {t('cashVouchers.approve')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPending({ status: 'rejected', key: crypto.randomUUID() })}
          >
            <X className="size-4" />
            {t('cashVouchers.reject')}
          </Button>
        </div>
      )}
    </div>
  );
}
