'use client';

import type { ShiftView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { Hourglass, LockKeyhole, LockKeyholeOpen, ReceiptText, Wallet } from 'lucide-react';
import { useState } from 'react';
import { closeShiftAction, createVoucherAction, openShiftAction } from '@/app/actions/pos';
import { Dialog, DialogBody, DialogFooter } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input } from '@/components/ui';
import type { ActionResult } from '@/lib/action-result';
import { newKey, parseVnd, type FlashTone } from './pos-shared';
import { attempt, type PosSync } from './use-pos-sync';

/**
 * Cash drawer shift of the signed-in user. Open, close and vouchers go
 * straight to the server when it answers, otherwise into the outbox with the
 * same Idempotency-Key, so a resend never opens or closes twice.
 */
export function ShiftBar({
  branchId,
  shift,
  canOpen,
  canClose,
  canVoucher,
  sync,
  flash,
  onChanged,
}: {
  branchId: string;
  shift: ShiftView | null;
  canOpen: boolean;
  canClose: boolean;
  canVoucher: boolean;
  sync: PosSync;
  flash: (tone: FlashTone, text: string) => void;
  onChanged: () => void;
}) {
  const { t, locale } = useI18n();
  const vnd = (amount: number) => formatVnd(locale, amount);
  const [dialog, setDialog] = useState<'open' | 'close' | 'voucher' | null>(null);
  const pending = sync.entries.some(
    (e) => e.branchId === branchId && (e.kind === 'shift.open' || e.kind === 'shift.close'),
  );
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  /** Direct call first; queue only when the server could not be reached. */
  const send = async <T,>(
    kind: 'shift.open' | 'shift.close' | 'voucher.create',
    payload: Record<string, unknown>,
    label: string,
    call: (key: string) => Promise<ActionResult<T>>,
  ): Promise<T | 'queued' | null> => {
    const key = newKey();
    const { outcome, result } = await attempt(() => call(key));
    sync.report(outcome);
    if (result?.ok) return (result as { readonly data: T }).data;
    if (!result || 'offline' in outcome) {
      if (!sync.enqueue(kind, branchId, payload, label, key)) {
        flash('danger', t('webPos.queueFull'));
        return null;
      }
      return 'queued';
    }
    flash('danger', t(`errors.${result.code}`));
    return null;
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2">
      <Wallet className="size-5 text-fg-muted" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm">
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <Hourglass className="size-4" aria-hidden="true" />
            {t('webPos.shiftPending')}
          </span>
        ) : shift ? (
          t('webPos.shiftOpenSince', {
            time: time(shift.openedAt),
            amount: vnd(shift.openingCashVnd),
          })
        ) : (
          t('webPos.noShift')
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {!shift && canOpen && !pending ? (
          <Button onClick={() => setDialog('open')}>
            <LockKeyholeOpen className="size-4" aria-hidden="true" />
            {t('shifts.open')}
          </Button>
        ) : null}
        {shift && canVoucher ? (
          <Button variant="secondary" onClick={() => setDialog('voucher')}>
            <ReceiptText className="size-4" aria-hidden="true" />
            {t('webPos.voucher')}
          </Button>
        ) : null}
        {shift && canClose && !pending ? (
          <Button variant="secondary" onClick={() => setDialog('close')}>
            <LockKeyhole className="size-4" aria-hidden="true" />
            {t('shifts.close')}
          </Button>
        ) : null}
      </div>

      {dialog === 'open' ? (
        <AmountDialog
          title={t('shifts.open')}
          label={t('shifts.openingCash')}
          icon={<LockKeyholeOpen className="size-5" />}
          onClose={() => setDialog(null)}
          submit={async (amount) => {
            const payload = { openingCashVnd: amount };
            const result = await send('shift.open', payload, vnd(amount), (key) =>
              openShiftAction(branchId, key, payload),
            );
            if (!result) return;
            setDialog(null);
            flash(
              result === 'queued' ? 'info' : 'success',
              t(result === 'queued' ? 'webPos.shiftPending' : 'shifts.open'),
            );
            onChanged();
          }}
        />
      ) : null}

      {dialog === 'close' && shift ? (
        <AmountDialog
          title={t('shifts.close')}
          label={t('shifts.countedCash')}
          hint={t('shifts.blindCountHint')}
          icon={<LockKeyhole className="size-5" />}
          onClose={() => setDialog(null)}
          submit={async (amount) => {
            const body = { countedCashVnd: amount };
            const result = await send(
              'shift.close',
              { shiftId: shift.id, ...body },
              vnd(amount),
              (key) => closeShiftAction(branchId, shift.id, key, body),
            );
            if (!result) return;
            setDialog(null);
            if (result === 'queued') flash('info', t('webPos.shiftPending'));
            else {
              const diff = (result.countedCashVnd ?? 0) - (result.expectedCashVnd ?? 0);
              flash(
                diff === 0 ? 'success' : 'info',
                t('webPos.shiftClosed', { amount: vnd(diff) }),
              );
            }
            onChanged();
          }}
        />
      ) : null}

      {dialog === 'voucher' && shift ? (
        <VoucherDialog
          onClose={() => setDialog(null)}
          submit={async (kind, amountVnd, category, reason) => {
            const payload = { shiftId: shift.id, kind, amountVnd, category, reason };
            const result = await send(
              'voucher.create',
              payload,
              `${t(kind === 'in' ? 'webPos.voucherIn' : 'webPos.voucherOut')} ${vnd(amountVnd)}`,
              (key) => createVoucherAction(branchId, key, payload),
            );
            if (!result) return;
            setDialog(null);
            flash(
              result === 'queued' ? 'info' : 'success',
              t(result === 'queued' ? 'webPos.queued' : 'webPos.voucherSent'),
            );
          }}
        />
      ) : null}
    </div>
  );
}

function AmountDialog({
  title,
  label,
  hint,
  icon,
  onClose,
  submit,
}: {
  title: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  onClose: () => void;
  submit: (amount: number) => Promise<void>;
}) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = text.trim() !== '' && /\d/.test(text);
  return (
    <Dialog open onClose={onClose} title={title} icon={icon}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit(parseVnd(text));
          setBusy(false);
        }}
      >
        <DialogBody>
          <Field label={label} htmlFor="shift-amount" hint={hint}>
            <Input
              id="shift-amount"
              data-autofocus
              inputMode="numeric"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!ready} busy={busy}>
            {title}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function VoucherDialog({
  onClose,
  submit,
}: {
  onClose: () => void;
  submit: (
    kind: 'in' | 'out',
    amountVnd: number,
    category: string,
    reason: string,
  ) => Promise<void>;
}) {
  const { t } = useI18n();
  const [kind, setKind] = useState<'in' | 'out'>('out');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const value = parseVnd(amount);
  const ready = value > 0 && reason.trim().length >= 3;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('webPos.voucher')}
      icon={<ReceiptText className="size-5" />}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          setBusy(true);
          await submit(kind, value, category.trim(), reason.trim());
          setBusy(false);
        }}
      >
        <DialogBody>
          <div className="flex gap-2" role="radiogroup" aria-label={t('webPos.voucher')}>
            {(['in', 'out'] as const).map((k) => (
              <Button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                variant={kind === k ? 'primary' : 'secondary'}
                onClick={() => setKind(k)}
              >
                {t(k === 'in' ? 'webPos.voucherIn' : 'webPos.voucherOut')}
              </Button>
            ))}
          </div>
          <Field label={t('webPos.voucherAmount')} htmlFor="voucher-amount">
            <Input
              id="voucher-amount"
              data-autofocus
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={t('webPos.voucherCategory')} htmlFor="voucher-category">
            <Input
              id="voucher-category"
              value={category}
              maxLength={40}
              onChange={(e) => setCategory(e.target.value)}
            />
          </Field>
          <Field label={t('webPos.voucherReason')} htmlFor="voucher-reason">
            <Input
              id="voucher-reason"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" disabled={!ready} busy={busy}>
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
