'use client';

import { Check, RotateCcw, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import {
  requestTreatmentRefundAction,
  decideTreatmentRefundAction,
} from '@/app/actions/treatment-packages';
import { useI18n } from '@/components/i18n-provider';
import { Notice } from '@/components/dialog';
import { Button, Field, Input } from '@/components/ui';

export function RefundRequestForm({
  branchId,
  appointmentId,
}: {
  branchId: string;
  appointmentId?: string;
}) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        startTransition(async () => {
          const result = await requestTreatmentRefundAction(branchId, {
            appointmentId: data.get('appointmentId'),
            reason: data.get('reason'),
          });
          setMessage(
            result.ok
              ? { tone: 'success', text: t('treatmentPackages.refundSaved') }
              : { tone: 'danger', text: t(`errors.${result.code}`) },
          );
          if (result.ok) form.reset();
        });
      }}
    >
      <Field label={t('treatmentPackages.appointmentId')} htmlFor="refund-appointment">
        <Input
          id="refund-appointment"
          name="appointmentId"
          required
          maxLength={36}
          disabled={busy}
          defaultValue={appointmentId}
        />
      </Field>
      <Field label={t('treatmentPackages.refundReason')} htmlFor="refund-reason">
        <Input
          id="refund-reason"
          name="reason"
          required
          minLength={3}
          maxLength={200}
          disabled={busy}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" busy={busy}>
          <RotateCcw className="size-4" />
          {t('treatmentPackages.requestRefund')}
        </Button>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
    </form>
  );
}

export function RefundDecision({ branchId, refundId }: { branchId: string; refundId: string }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [pending, setPending] = useState<'approved' | 'rejected' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (saved) return <p role="status">{t(`cashbook.status.${pending}`)}</p>;
  return (
    <div className="space-y-2">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {pending ? (
        <p>
          {t('treatmentPackages.refundConfirm')} {t(`cashbook.status.${pending}`)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {pending ? (
          <>
            <Button
              busy={busy}
              onClick={() =>
                startTransition(async () => {
                  const result = await decideTreatmentRefundAction(branchId, refundId, pending);
                  if (result.ok) setSaved(true);
                  else setError(t(`errors.${result.code}`));
                })
              }
            >
              <Check className="size-4" />
              {t('common.actions.confirm')}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>
              {t('common.actions.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={() => setPending('approved')}>
              <Check className="size-4" />
              {t('cashbook.approve')}
            </Button>
            <Button variant="secondary" onClick={() => setPending('rejected')}>
              <X className="size-4" />
              {t('cashbook.reject')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
