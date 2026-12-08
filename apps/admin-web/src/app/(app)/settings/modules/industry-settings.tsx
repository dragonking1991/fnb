'use client';

import {
  industryKeySchema,
  type IndustryChangePreview,
  type IndustrySettingsView,
} from '@fnb/contracts';
import { ArrowRight, Building2, Eye, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { changeIndustryAction, previewIndustryAction } from '@/app/actions/industry';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { useStepUp } from '@/components/step-up';
import { Button, Card, Field, Select } from '@/components/ui';

export function IndustrySettings({ settings }: { settings: IndustrySettingsView }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const stepUp = useStepUp();
  const [selected, setSelected] = useState(settings.industryKey);
  const [preview, setPreview] = useState<IndustryChangePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, startTransition] = useTransition();
  const industry = settings.industries.find((entry) => entry.key === selected);
  const loadPreview = () =>
    startTransition(async () => {
      setError(null);
      setSaved(false);
      const result = await previewIndustryAction({ industryKey: selected });
      if (!result.ok) {
        setError(t(`errors.${result.code}`));
        return;
      }
      setPreview(result.data);
    });
  const save = () => {
    if (!preview?.available) return;
    startTransition(async () => {
      setError(null);
      const result = await stepUp.run((currentPassword) =>
        changeIndustryAction({
          industryKey: preview.industryKey,
          configVersion: preview.configVersion,
          ...(currentPassword ? { currentPassword } : {}),
        }),
      );
      if (!result) return;
      if (!result.ok) {
        setError(t(`errors.${result.code}`));
        return;
      }
      setPreview(null);
      setSaved(true);
      router.refresh();
    });
  };
  return (
    <>
      <Card className="mb-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <Building2 className="size-5 text-primary" aria-hidden="true" />
          {t('industrySettings.title')}
        </h2>
        <p className="my-3 text-sm text-fg-muted">{t('industrySettings.hint')}</p>
        {saved ? <Notice tone="success">{t('industrySettings.saved')}</Notice> : null}
        {error && !preview ? <Notice tone="danger">{error}</Notice> : null}
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field label={t('industrySettings.select')} htmlFor="industry-select">
              <Select
                id="industry-select"
                value={selected}
                disabled={busy}
                onChange={(event) => {
                  const next = industryKeySchema.safeParse(event.target.value);
                  if (next.success) {
                    setSelected(next.data);
                    setError(null);
                    setSaved(false);
                  }
                }}
              >
                {settings.industries.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.name[locale]}
                    {entry.availability === 'planned' ? ` · ${t('industrySettings.planned')}` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button variant="secondary" busy={busy} onClick={loadPreview}>
            <Eye className="size-4" aria-hidden="true" />
            {t('industrySettings.preview')}
          </Button>
        </div>
        {industry ? (
          <p className="mt-3 text-sm text-fg-muted">{industry.description[locale]}</p>
        ) : null}
      </Card>
      <Dialog
        open={preview !== null}
        onClose={() => {
          if (!busy) {
            setPreview(null);
            setError(null);
          }
        }}
        title={t('industrySettings.preview')}
        icon={<Eye className="size-5" />}
      >
        {preview ? (
          <>
            <DialogBody>
              {error ? <Notice tone="danger">{error}</Notice> : null}
              <p className="flex items-center gap-2 text-sm">
                <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
                {t('industrySettings.preserved')}
              </p>
              {!preview.available ? (
                <Notice tone="danger">{t('industrySettings.notAvailable')}</Notice>
              ) : null}
              {(
                [
                  ['industrySettings.enable', preview.modulesToEnable],
                  ['industrySettings.disable', preview.modulesToDisable],
                ] as const
              ).map(([label, modules]) => (
                <section key={label}>
                  <h3 className="font-semibold">{t(label)}</h3>
                  <ul className="mt-2 list-inside list-disc text-sm">
                    {modules.length === 0 ? (
                      <li>{t('industrySettings.none')}</li>
                    ) : (
                      modules.map((key) => <li key={key}>{t(`modules.${key}.name`)}</li>)
                    )}
                  </ul>
                </section>
              ))}
              <section>
                <h3 className="font-semibold">{t('industrySettings.terms')}</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {preview.terminologyChanges.length === 0 ? (
                    <li>{t('industrySettings.none')}</li>
                  ) : (
                    preview.terminologyChanges.map((term) => (
                      <li
                        key={`${term.locale}.${term.key}`}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <span className="text-xs uppercase">{term.locale}</span>
                        {term.from}
                        <ArrowRight className="size-4" aria-hidden="true" />
                        {term.to}
                      </li>
                    ))
                  )}
                </ul>
              </section>
              <p className="text-xs text-fg-muted">{t('industrySettings.staleHint')}</p>
            </DialogBody>
            <DialogFooter>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  setError(null);
                }}
              >
                {t('common.actions.cancel')}
              </Button>
              <Button
                disabled={!preview.available || preview.industryKey === settings.industryKey}
                busy={busy}
                onClick={save}
              >
                <Building2 className="size-4" aria-hidden="true" />
                {t('industrySettings.apply')}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </Dialog>
      {stepUp.dialog}
    </>
  );
}
