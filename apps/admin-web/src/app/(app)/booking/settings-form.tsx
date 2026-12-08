'use client';

import type { OnlineBookingSettings } from '@fnb/contracts';
import { Save } from 'lucide-react';
import { useState, useTransition } from 'react';
import { saveBookingSettingsAction } from '@/app/actions/booking';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';

const FIELDS = [
  { name: 'slotMinutes', min: 15, max: 240, step: 5 },
  { name: 'daysAhead', min: 1, max: 90, step: 1 },
  { name: 'minNoticeMinutes', min: 0, max: 10_080, step: 15 },
  { name: 'maxActivePerPhone', min: 1, max: 10, step: 1 },
  { name: 'dailyLimit', min: 1, max: 500, step: 1 },
] as const satisfies readonly {
  name: keyof OnlineBookingSettings;
  min: number;
  max: number;
  step: number;
}[];

export function BookingSettingsForm({ initial }: { initial: OnlineBookingSettings }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = (form: FormData) => {
    setStatus(null);
    const values = Object.fromEntries(FIELDS.map((f) => [f.name, Number(form.get(f.name))]));
    startTransition(async () => {
      const result = await saveBookingSettingsAction(values);
      setStatus(
        result.ok
          ? { ok: true, text: t('bookingLink.settings.saved') }
          : { ok: false, text: t(`errors.${result.code}`) },
      );
    });
  };
  return (
    <form action={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((field) => (
          <Field
            key={field.name}
            label={t(`bookingLink.settings.${field.name}`)}
            htmlFor={`booking-${field.name}`}
          >
            <Input
              id={`booking-${field.name}`}
              name={field.name}
              type="number"
              inputMode="numeric"
              min={field.min}
              max={field.max}
              step={field.step}
              required
              defaultValue={initial[field.name]}
            />
          </Field>
        ))}
      </div>
      {status ? (
        status.ok ? (
          <p role="status" className="text-sm text-success">
            {status.text}
          </p>
        ) : (
          <Notice tone="danger">{status.text}</Notice>
        )
      ) : null}
      <Button type="submit" busy={busy}>
        <Save className="size-4" aria-hidden="true" />
        {t('bookingLink.settings.save')}
      </Button>
    </form>
  );
}
