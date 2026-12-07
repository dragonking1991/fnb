'use client';

import {
  VIETQR_BANKS,
  normalizeAccountName,
  type PayoutAccountState,
  type PayoutAccountView,
} from '@fnb/contracts';
import {
  Ban,
  CircleCheck,
  Clock3,
  Hourglass,
  Landmark,
  Plus,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { createPayoutAccountAction, disablePayoutAccountAction } from '@/app/actions/payments';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { useStepUp } from '@/components/step-up';
import { Badge, Button, Card, Field, Input, PageHeader, Select, type Tone } from '@/components/ui';
import type { ActionFailure } from '@/lib/action-result';

const OTHER = 'other';
const STATE_LOOK: Record<PayoutAccountState, { tone: Tone; icon: ReactNode }> = {
  awaiting_device: { tone: 'warning', icon: <Smartphone className="size-3" aria-hidden="true" /> },
  cooling_off: { tone: 'info', icon: <Hourglass className="size-3" aria-hidden="true" /> },
  live: { tone: 'success', icon: <CircleCheck className="size-3" aria-hidden="true" /> },
  expired: { tone: 'neutral', icon: <Clock3 className="size-3" aria-hidden="true" /> },
  disabled: { tone: 'neutral', icon: <Ban className="size-3" aria-hidden="true" /> },
};

export function PayoutAccountsManager({ accounts }: { accounts: readonly PayoutAccountView[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const stepUp = useStepUp();
  const [creating, setCreating] = useState(false);
  const [disabling, setDisabling] = useState<PayoutAccountView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [busy, startTransition] = useTransition();
  const [bank, setBank] = useState<string>(VIETQR_BANKS[0].bin);
  const [otherBin, setOtherBin] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');

  const time = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const who = (name: string | null) => name ?? t('payoutAccounts.someone');
  const liveCount = accounts.filter((a) => a.state === 'live').length;
  const preview = normalizeAccountName(accountName);

  const close = () => {
    if (busy) return;
    setCreating(false);
    setDisabling(null);
    setFailure(null);
  };

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    const bankBin = bank === OTHER ? otherBin.trim() : bank;
    startTransition(async () => {
      const result = await stepUp.run((currentPassword) =>
        createPayoutAccountAction({
          bankBin,
          accountNumber,
          accountName,
          ...(currentPassword ? { currentPassword } : {}),
        }),
      );
      if (!result) return;
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setCreating(false);
      setAccountNumber('');
      setAccountName('');
      setOtherBin('');
      setNotice(t('payoutAccounts.created'));
      router.refresh();
    });
  };

  const disable = () => {
    const account = disabling;
    if (!account) return;
    setFailure(null);
    startTransition(async () => {
      const result = await stepUp.run((currentPassword) =>
        disablePayoutAccountAction(account.id, currentPassword ? { currentPassword } : {}),
      );
      if (!result) return;
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setDisabling(null);
      setNotice(t('payoutAccounts.disabledNotice'));
      router.refresh();
    });
  };

  const steps = [
    { icon: Send, text: t('payoutAccounts.steps.request') },
    { icon: Smartphone, text: t('payoutAccounts.steps.approve') },
    { icon: Hourglass, text: t('payoutAccounts.steps.cooling') },
  ];

  return (
    <>
      <PageHeader
        title={t('payoutAccounts.title')}
        description={t('payoutAccounts.description')}
        icon={<Landmark className="size-6" aria-hidden="true" />}
        actions={
          <Button
            onClick={() => {
              setFailure(null);
              setCreating(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('payoutAccounts.add')}
          </Button>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}

      <Card className="mb-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
          {t('payoutAccounts.steps.title')}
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

      {accounts.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {accounts.map((account) => {
            const look = STATE_LOOK[account.state];
            return (
              <li key={account.id}>
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="rounded-lg bg-primary-soft p-2 text-on-primary-soft">
                        <Landmark className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-semibold">
                          {account.bankName ?? `BIN ${account.bankBin}`}
                        </h2>
                        <p className="font-mono text-sm tracking-wide">{account.accountNumber}</p>
                        <p className="truncate text-sm text-fg-muted">{account.accountName}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={look.tone} icon={look.icon}>
                        {t(`payoutAccounts.state.${account.state}`)}
                      </Badge>
                      {account.inUse ? (
                        <Badge tone="primary">{t('payoutAccounts.inUse')}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-4 space-y-1 text-xs text-fg-muted">
                    <li>
                      {t('payoutAccounts.requested', {
                        name: who(account.createdBy),
                        time: time(account.createdAt),
                      })}
                    </li>
                    {account.state === 'awaiting_device' && account.approveBefore ? (
                      <li className="font-medium text-on-warning-soft">
                        {t('payoutAccounts.approveBefore', { time: time(account.approveBefore) })}
                      </li>
                    ) : null}
                    {account.verifiedAt ? (
                      <li>
                        {t('payoutAccounts.verified', {
                          name: who(account.verifiedBy),
                          device: account.verifiedDevice ?? t('payoutAccounts.someone'),
                          time: time(account.verifiedAt),
                        })}
                      </li>
                    ) : null}
                    {account.activatesAt && account.state !== 'disabled' ? (
                      <li>
                        {t('payoutAccounts.activatesAt', { time: time(account.activatesAt) })}
                      </li>
                    ) : null}
                    {account.disabledAt ? (
                      <li>
                        {t('payoutAccounts.disabledInfo', {
                          name: who(account.disabledBy),
                          time: time(account.disabledAt),
                        })}
                      </li>
                    ) : null}
                  </ul>
                  {account.state !== 'disabled' ? (
                    <Button
                      variant="danger-ghost"
                      className="mt-4 min-h-9 px-2"
                      onClick={() => {
                        setFailure(null);
                        setDisabling(account);
                      }}
                    >
                      <Ban className="size-4" aria-hidden="true" />
                      {account.state === 'awaiting_device' || account.state === 'expired'
                        ? t('payoutAccounts.cancelRequest')
                        : t('payoutAccounts.disable')}
                    </Button>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="py-12 text-center">
          <Landmark className="mx-auto size-8 text-fg-muted" aria-hidden="true" />
          <p className="mt-3 font-medium">{t('payoutAccounts.empty')}</p>
        </Card>
      )}

      <Dialog
        open={creating}
        onClose={close}
        title={t('payoutAccounts.form.title')}
        description={t('payoutAccounts.form.description')}
        icon={<Plus className="size-5" aria-hidden="true" />}
      >
        <form onSubmit={create}>
          <DialogBody>
            {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
            <Field label={t('payoutAccounts.form.bank')} htmlFor="payout-bank">
              <Select
                id="payout-bank"
                value={bank}
                onChange={(event) => setBank(event.target.value)}
                data-autofocus
              >
                {VIETQR_BANKS.map((b) => (
                  <option key={b.bin} value={b.bin}>
                    {b.name}
                  </option>
                ))}
                <option value={OTHER}>{t('payoutAccounts.form.otherBank')}</option>
              </Select>
            </Field>
            {bank === OTHER ? (
              <Field label={t('payoutAccounts.form.bin')} htmlFor="payout-bin">
                <Input
                  id="payout-bin"
                  value={otherBin}
                  onChange={(event) => setOtherBin(event.target.value)}
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                />
              </Field>
            ) : null}
            <Field label={t('payoutAccounts.form.accountNumber')} htmlFor="payout-number">
              <Input
                id="payout-number"
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
                autoComplete="off"
                maxLength={40}
                required
                className="font-mono"
              />
            </Field>
            <Field
              label={t('payoutAccounts.form.accountName')}
              htmlFor="payout-name"
              hint={preview ? t('payoutAccounts.form.preview', { name: preview }) : undefined}
            >
              <Input
                id="payout-name"
                value={accountName}
                onChange={(event) => setAccountName(event.target.value)}
                autoComplete="off"
                maxLength={70}
                required
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" busy={busy}>
              <Send className="size-4" aria-hidden="true" />
              {t('payoutAccounts.form.submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog
        open={disabling !== null}
        onClose={close}
        title={t('payoutAccounts.disableDialog.title', {
          account: disabling
            ? `${disabling.bankName ?? disabling.bankBin} ${disabling.accountNumber}`
            : '',
        })}
        description={t('payoutAccounts.disableDialog.description')}
        icon={<Ban className="size-5" aria-hidden="true" />}
        tone="danger"
      >
        <DialogBody>
          {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
          {disabling?.state === 'live' && liveCount === 1 ? (
            <Notice tone="danger">{t('payoutAccounts.disableDialog.lastLive')}</Notice>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={close}>
            {t('common.actions.cancel')}
          </Button>
          <Button variant="danger" busy={busy} onClick={disable}>
            <Ban className="size-4" aria-hidden="true" />
            {disabling?.state === 'awaiting_device' || disabling?.state === 'expired'
              ? t('payoutAccounts.cancelRequest')
              : t('payoutAccounts.disable')}
          </Button>
        </DialogFooter>
      </Dialog>
      {stepUp.dialog}
    </>
  );
}
