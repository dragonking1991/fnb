'use client';

import type { ReminderSettings } from '@fnb/contracts';
import { Save } from 'lucide-react';
import { useState, useTransition } from 'react';
import { saveReminderSettingsAction } from '@/app/actions/messaging';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';

export function ReminderSettingsForm({ initial }: { initial: ReminderSettings }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = (form: FormData) => {
    const num = (name: string) => Number(form.get(name));
    setStatus(null);
    startTransition(async () => {
      const result = await saveReminderSettingsAction({
        leadMinutes: Math.round(num('leadHours') * 60),
        quietStartHour: num('quietStartHour'),
        quietEndHour: num('quietEndHour'),
        hourlyLimit: num('hourlyLimit'),
      });
      setStatus(
        result.ok
          ? { ok: true, text: t('messages.settings.saved') }
          : { ok: false, text: t(`errors.${result.code}`) },
      );
    });
  };
  return (
    <form action={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('messages.settings.leadHours')} htmlFor="reminder-lead">
          <Input
            id="reminder-lead"
            name="leadHours"
            type="number"
            min={1}
            max={168}
            step={1}
            required
            defaultValue={Math.round(initial.leadMinutes / 60)}
          />
        </Field>
        <Field label={t('messages.settings.quietStart')} htmlFor="reminder-quiet-start">
          <Input
            id="reminder-quiet-start"
            name="quietStartHour"
            type="number"
            min={0}
            max={23}
            required
            defaultValue={initial.quietStartHour}
          />
        </Field>
        <Field label={t('messages.settings.quietEnd')} htmlFor="reminder-quiet-end">
          <Input
            id="reminder-quiet-end"
            name="quietEndHour"
            type="number"
            min={0}
            max={23}
            required
            defaultValue={initial.quietEndHour}
          />
        </Field>
        <Field label={t('messages.settings.hourlyLimit')} htmlFor="reminder-limit">
          <Input
            id="reminder-limit"
            name="hourlyLimit"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={initial.hourlyLimit}
          />
        </Field>
      </div>
      <p className="text-xs text-fg-muted">{t('messages.settings.noQuiet')}</p>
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
        {t('messages.settings.save')}
      </Button>
    </form>
  );
}
