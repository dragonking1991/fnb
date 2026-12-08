'use client';

import type {
  MomoEnvironment,
  MomoMerchantState,
  MomoMerchantView,
  MomoSettingsView,
} from '@fnb/contracts';
import {
  Ban,
  CircleCheck,
  FlaskConical,
  Hourglass,
  KeyRound,
  Plus,
  Save,
  ServerCrash,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { disableMomoMerchantAction, saveMomoMerchantAction } from '@/app/actions/payments';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, Card, Field, Input, PageHeader, Select, type Tone } from '@/components/ui';
import type { ActionFailure } from '@/lib/action-result';

const STATE_LOOK: Record<MomoMerchantState, { tone: Tone; icon: ReactNode }> = {
  cooling_off: { tone: 'info', icon: <Hourglass className="size-3" aria-hidden="true" /> },
  live: { tone: 'success', icon: <CircleCheck className="size-3" aria-hidden="true" /> },
  disabled: { tone: 'neutral', icon: <Ban className="size-3" aria-hidden="true" /> },
};

export function MomoManager({ settings }: { settings: MomoSettingsView }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const stepUp = useStepUp();
  const [creating, setCreating] = useState(false);
  const [disabling, setDisabling] = useState<MomoMerchantView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [busy, startTransition] = useTransition();
  const [environment, setEnvironment] = useState<MomoEnvironment>('production');
  const [partnerCode, setPartnerCode] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [secretKey, setSecretKey] = useState('');

  const { merchants, serverReady, sandboxAllowed } = settings;
  const time = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const hasActive = merchants.some((m) => m.state !== 'disabled');
  const pending = merchants.some((m) => m.state === 'cooling_off');

  const close = () => {
    if (busy) return;
    setCreating(false);
    setDisabling(null);
    setFailure(null);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    const env = sandboxAllowed ? environment : 'production';
    startTransition(async () => {
      const result = await stepUp.run((currentPassword) =>
        saveMomoMerchantAction({
          environment: env,
          partnerCode: partnerCode.trim(),
          accessKey: accessKey.trim(),
          secretKey: secretKey.trim(),
          ...(currentPassword ? { currentPassword } : {}),
        }),
      );
      if (!result) return;
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setCreating(false);
      setPartnerCode('');
      setAccessKey('');
      setSecretKey('');
      setNotice(t(env === 'sandbox' ? 'momoSettings.savedSandbox' : 'momoSettings.saved'));
      router.refresh();
    });
  };

  const disable = () => {
    const merchant = disabling;
    if (!merchant) return;
    setFailure(null);
    startTransition(async () => {
      const result = await stepUp.run((currentPassword) =>
        disableMomoMerchantAction(merchant.id, currentPassword ? { currentPassword } : {}),
      );
      if (!result) return;
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setDisabling(null);
      setNotice(t('momoSettings.disabledNotice'));
      router.refresh();
    });
  };

  const steps = [
    { icon: KeyRound, text: t('momoSettings.steps.portal') },
    { icon: ShieldCheck, text: t('momoSettings.steps.save') },
    { icon: Hourglass, text: t('momoSettings.steps.cooling') },
  ];

  return (
    <>
      <PageHeader
        title={t('momoSettings.title')}
        description={t('momoSettings.description')}
        icon={<Wallet className="size-6" aria-hidden="true" />}
        actions={
          <Button
            disabled={pending}
            onClick={() => {
              setFailure(null);
              setEnvironment(sandboxAllowed && !hasActive ? 'sandbox' : 'production');
              setCreating(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {hasActive ? t('momoSettings.replace') : t('momoSettings.add')}
          </Button>
        }
      />

      {!serverReady ? (
        <div className="mb-4">
          <Notice tone="danger">
            <span className="inline-flex items-start gap-2">
              <ServerCrash className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('momoSettings.serverNotReady')}
            </span>
          </Notice>
        </div>
      ) : null}
      {pending ? (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-primary-soft px-3 py-2 text-sm text-on-primary-soft">
          <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('errors.momo_change_pending')}
        </p>
      ) : null}
      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}

      <Card className="mb-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          {t('momoSettings.steps.title')}
        </h2>
        <ol className="mt-3 grid gap-3 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.text} className="flex items-start gap-3 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft">
                <step.icon className="size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="font-semibold">{index + 1}. </span>
                {step.text}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {merchants.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {merchants.map((merchant) => {
            const look = STATE_LOOK[merchant.state];
            return (
              <li key={merchant.id}>
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="rounded-lg bg-primary-soft p-2 text-on-primary-soft">
                        {merchant.environment === 'sandbox' ? (
                          <FlaskConical className="size-5" aria-hidden="true" />
                        ) : (
                          <Wallet className="size-5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-mono font-semibold">{merchant.partnerCode}</h2>
                        <p className="text-sm text-fg-muted">
                          {t(`momoSettings.env.${merchant.environment}`)}
                        </p>
                        <p className="font-mono text-xs text-fg-muted">
                          {t('momoSettings.secretHint', { hint: merchant.secretHint })}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={look.tone} icon={look.icon}>
                        {t(`momoSettings.state.${merchant.state}`)}
                      </Badge>
                      {merchant.inUse ? (
                        <Badge tone="primary">{t('momoSettings.inUse')}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-4 space-y-1 text-xs text-fg-muted">
                    <li>
                      {t('momoSettings.savedBy', {
                        name: merchant.createdBy ?? t('momoSettings.someone'),
                        time: time(merchant.createdAt),
                      })}
                    </li>
                    {merchant.state !== 'disabled' ? (
                      <li>{t('momoSettings.activatesAt', { time: time(merchant.activatesAt) })}</li>
                    ) : null}
                    <li>
                      {merchant.lastIpnAt
                        ? t('momoSettings.lastIpn', { time: time(merchant.lastIpnAt) })
                        : t('momoSettings.noIpn')}
                    </li>
                  </ul>
                  {merchant.state !== 'disabled' ? (
                    <Button
                      variant="danger-ghost"
                      className="mt-4 min-h-9 px-2"
                      onClick={() => {
                        setFailure(null);
                        setDisabling(merchant);
                      }}
                    >
                      <Ban className="size-4" aria-hidden="true" />
                      {t('momoSettings.disable')}
                    </Button>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="py-12 text-center">
          <Wallet className="mx-auto size-8 text-fg-muted" aria-hidden="true" />
          <p className="mt-3 font-medium">{t('momoSettings.empty')}</p>
        </Card>
      )}

      <Dialog
        open={creating}
        onClose={close}
        title={t('momoSettings.form.title')}
        description={t('momoSettings.form.description')}
        icon={<Wallet className="size-5" aria-hidden="true" />}
      >
        <form onSubmit={save} autoComplete="off">
          <DialogBody>
            {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
            <Field
              label={t('momoSettings.form.environment')}
              htmlFor="momo-env"
              hint={sandboxAllowed ? undefined : t('momoSettings.form.sandboxDisabled')}
            >
              <Select
                id="momo-env"
                value={sandboxAllowed ? environment : 'production'}
                onChange={(event) => setEnvironment(event.target.value as MomoEnvironment)}
                disabled={!sandboxAllowed}
                data-autofocus
              >
                <option value="production">{t('momoSettings.env.production')}</option>
                {sandboxAllowed ? (
                  <option value="sandbox">{t('momoSettings.env.sandbox')}</option>
                ) : null}
              </Select>
            </Field>
            <Field label={t('momoSettings.form.partnerCode')} htmlFor="momo-partner">
              <Input
                id="momo-partner"
                value={partnerCode}
                onChange={(event) => setPartnerCode(event.target.value)}
                pattern="[A-Za-z0-9_]{4,40}"
                maxLength={40}
                spellCheck={false}
                required
                className="font-mono"
              />
            </Field>
            <Field label={t('momoSettings.form.accessKey')} htmlFor="momo-access">
              <Input
                id="momo-access"
                value={accessKey}
                onChange={(event) => setAccessKey(event.target.value)}
                pattern="[A-Za-z0-9_\-]{8,64}"
                maxLength={64}
                spellCheck={false}
                required
                className="font-mono"
              />
            </Field>
            <Field
              label={t('momoSettings.form.secretKey')}
              htmlFor="momo-secret"
              hint={t('momoSettings.form.secretHelp')}
            >
              <Input
                id="momo-secret"
                type="password"
                value={secretKey}
                onChange={(event) => setSecretKey(event.target.value)}
                pattern="[A-Za-z0-9_\-]{16,128}"
                maxLength={128}
                autoComplete="new-password"
                spellCheck={false}
                required
                className="font-mono"
              />
            </Field>
            {(sandboxAllowed ? environment : 'production') === 'production' ? (
              <p className="flex items-start gap-2 rounded-lg bg-primary-soft px-3 py-2 text-sm text-on-primary-soft">
                <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('momoSettings.form.productionNote')}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" busy={busy}>
              <Save className="size-4" aria-hidden="true" />
              {t('momoSettings.form.submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog
        open={disabling !== null}
        onClose={close}
        title={t('momoSettings.disableDialog.title', { code: disabling?.partnerCode ?? '' })}
        description={t('momoSettings.disableDialog.description')}
        icon={<Ban className="size-5" aria-hidden="true" />}
        tone="danger"
      >
        <DialogBody>
          {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="danger" busy={busy} onClick={disable}>
            <Ban className="size-4" aria-hidden="true" />
            {t('momoSettings.disable')}
          </Button>
        </DialogFooter>
      </Dialog>
      {stepUp.dialog}
    </>
  );
}
