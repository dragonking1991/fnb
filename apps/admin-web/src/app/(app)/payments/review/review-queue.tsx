'use client';

import {
  PAYMENT_REVIEW_DISMISS_REASONS,
  PAYMENT_REVIEW_LIMITS,
  type PaymentReviewCandidateView,
  type PaymentReviewDismissReason,
  type PaymentReviewItemView,
} from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  ArchiveX,
  ArrowRightLeft,
  CircleAlert,
  CircleCheck,
  Inbox,
  Landmark,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import {
  dismissTransferAction,
  matchTransferAction,
  reviewCandidatesAction,
} from '@/app/actions/payments';
import { Dialog, DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import type { ActionFailure } from '@/lib/action-result';

type OpenDialog =
  | { readonly kind: 'match'; readonly item: PaymentReviewItemView; readonly key: string }
  | { readonly kind: 'dismiss'; readonly item: PaymentReviewItemView; readonly key: string }
  | null;

const KNOWN_REASONS = new Set([
  'amount_mismatch',
  'no_code',
  'intent_not_found',
  'intent_not_pending',
  'intent_expired',
  'order_not_payable',
  'order_changed',
  'account_mismatch',
]);
const isDismissReason = (value: string): value is PaymentReviewDismissReason =>
  PAYMENT_REVIEW_DISMISS_REASONS.some((reason) => reason === value);
const newKey = () => crypto.randomUUID();

export function ReviewQueue({ items }: { items: readonly PaymentReviewItemView[] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [candidates, setCandidates] = useState<PaymentReviewCandidateView[] | null>(null);
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState<PaymentReviewDismissReason>('not_a_sale');
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<ActionFailure | null>(null);
  const [busy, startTransition] = useTransition();
  const [refreshing, startRefresh] = useTransition();

  const money = (amount: number) => formatVnd(locale, amount);
  const time = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const tableOf = (c: PaymentReviewCandidateView) => c.tableName ?? t('paymentReview.noTable');

  const close = () => {
    if (busy) return;
    setDialog(null);
    setFailure(null);
  };

  const book = (
    item: PaymentReviewItemView,
    candidate: PaymentReviewCandidateView,
    key: string,
  ) => {
    setFailure(null);
    setNotice(null);
    startTransition(async () => {
      const result = await matchTransferAction(
        item.id,
        { branchId: candidate.branchId, orderId: candidate.orderId },
        key,
      );
      if (!result.ok) {
        setFailure(result);
        return;
      }
      const values = { amount: money(item.amountVnd), table: tableOf(candidate) };
      setNotice(
        result.data.orderStatus === 'paid'
          ? t('paymentReview.bookedPaid', values)
          : t('paymentReview.booked', values),
      );
      setDialog(null);
      router.refresh();
    });
  };

  const openMatch = (item: PaymentReviewItemView) => {
    setFailure(null);
    setCandidates(null);
    setSelected('');
    setDialog({ kind: 'match', item, key: newKey() });
    startTransition(async () => {
      const result = await reviewCandidatesAction(item.id);
      if (!result.ok) {
        setFailure(result);
        setCandidates([]);
        return;
      }
      setCandidates(result.data);
      setSelected(result.data[0]?.orderId ?? '');
    });
  };

  const submitMatch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dialog?.kind !== 'match') return;
    const candidate = candidates?.find((c) => c.orderId === selected);
    if (candidate) book(dialog.item, candidate, dialog.key);
  };

  const submitDismiss = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (dialog?.kind !== 'dismiss') return;
    const { item, key } = dialog;
    setFailure(null);
    setNotice(null);
    startTransition(async () => {
      const trimmed = note.trim();
      const result = await dismissTransferAction(
        item.id,
        { reason, ...(trimmed ? { note: trimmed } : {}) },
        key,
      );
      if (!result.ok) {
        setFailure(result);
        return;
      }
      setNotice(t('paymentReview.dismissed'));
      setDialog(null);
      router.refresh();
    });
  };

  return (
    <>
      <PageHeader
        title={t('paymentReview.title')}
        description={t('paymentReview.description')}
        icon={<Inbox className="size-6" aria-hidden="true" />}
        actions={
          <Button
            variant="secondary"
            busy={refreshing}
            onClick={() => startRefresh(() => router.refresh())}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('paymentReview.refresh')}
          </Button>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}
      {failure && !dialog ? (
        <div className="mb-4">
          <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice>
        </div>
      ) : null}

      {items.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map((item) => {
            const suggestion = item.suggestion;
            return (
              <li key={item.id}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-2xl font-bold tabular-nums">{money(item.amountVnd)}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
                        <span>{t('paymentReview.received', { time: time(item.receivedAt) })}</span>
                        <span className="inline-flex items-center gap-1">
                          <Landmark className="size-3.5" aria-hidden="true" />
                          {t('paymentReview.account', { tail: item.accountTail })}
                        </span>
                      </p>
                    </div>
                    <Badge
                      tone={item.reason === 'account_mismatch' ? 'danger' : 'warning'}
                      icon={<CircleAlert className="size-3" aria-hidden="true" />}
                    >
                      {t(
                        `paymentReview.reason.${KNOWN_REASONS.has(item.reason) ? item.reason : 'unknown'}`,
                      )}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
                      {t('paymentReview.content')}
                    </p>
                    <p className="mt-1 rounded-md bg-surface-muted px-3 py-2 font-mono text-sm break-words">
                      {item.content || t('paymentReview.noContent')}
                    </p>
                  </div>
                  {suggestion ? (
                    <div className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary-soft/40 px-3 py-2 text-sm">
                      <Sparkles
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div>
                        <p>
                          {t('paymentReview.suggestion', {
                            table: tableOf(suggestion),
                            branch: suggestion.branchName,
                            balance: money(suggestion.balanceVnd),
                          })}
                        </p>
                        {suggestion.exact ? (
                          <p className="mt-0.5 font-medium text-on-primary-soft">
                            {t('paymentReview.suggestionExact')}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    {suggestion && item.reason !== 'account_mismatch' ? (
                      <Button busy={busy} onClick={() => book(item, suggestion, newKey())}>
                        <CircleCheck className="size-4" aria-hidden="true" />
                        {t('paymentReview.bookSuggested')}
                      </Button>
                    ) : null}
                    <Button
                      variant={suggestion ? 'secondary' : 'primary'}
                      busy={busy}
                      onClick={() => openMatch(item)}
                    >
                      <ArrowRightLeft className="size-4" aria-hidden="true" />
                      {t('paymentReview.book')}
                    </Button>
                    <Button
                      variant="danger-ghost"
                      busy={busy}
                      onClick={() => {
                        setFailure(null);
                        setReason('not_a_sale');
                        setNote('');
                        setDialog({ kind: 'dismiss', item, key: newKey() });
                      }}
                    >
                      <ArchiveX className="size-4" aria-hidden="true" />
                      {t('paymentReview.dismiss')}
                    </Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card className="py-12 text-center">
          <CircleCheck className="mx-auto size-8 text-success" aria-hidden="true" />
          <p className="mt-3 font-medium">{t('paymentReview.empty')}</p>
        </Card>
      )}

      <Dialog
        open={dialog?.kind === 'match'}
        onClose={close}
        title={t('paymentReview.match.title')}
        description={
          dialog?.kind === 'match'
            ? t('paymentReview.match.description', { amount: money(dialog.item.amountVnd) })
            : undefined
        }
        icon={<ArrowRightLeft className="size-5" aria-hidden="true" />}
        size="lg"
      >
        <form onSubmit={submitMatch}>
          <DialogBody>
            {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
            {dialog?.kind === 'match' && dialog.item.reason === 'account_mismatch' ? (
              <Notice tone="danger">{t('paymentReview.match.accountWarning')}</Notice>
            ) : null}
            {candidates === null ? (
              <p className="py-6 text-center text-sm text-fg-muted">
                {t('paymentReview.match.loading')}
              </p>
            ) : candidates.length === 0 ? (
              <p className="py-6 text-center text-sm text-fg-muted">
                {t('paymentReview.match.none')}
              </p>
            ) : (
              <fieldset className="grid max-h-96 gap-2 overflow-y-auto">
                <legend className="sr-only">{t('paymentReview.match.title')}</legend>
                {candidates.map((c) => (
                  <label
                    key={c.orderId}
                    className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 rounded-md border border-line px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
                  >
                    <input
                      type="radio"
                      name="candidate"
                      value={c.orderId}
                      checked={selected === c.orderId}
                      onChange={() => setSelected(c.orderId)}
                      className="row-span-2 size-4 accent-primary"
                    />
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {tableOf(c)} · {c.branchName}
                      {c.exact ? (
                        <Badge tone="success">{t('paymentReview.match.exact')}</Badge>
                      ) : null}
                    </span>
                    <span className="text-sm text-fg-muted">
                      {t('paymentReview.match.remaining', {
                        balance: money(c.balanceVnd),
                        total: money(c.totalVnd),
                      })}{' '}
                      · {t('paymentReview.match.opened', { time: time(c.openedAt) })}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" busy={busy} disabled={!selected}>
              <CircleCheck className="size-4" aria-hidden="true" />
              {t('paymentReview.match.submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog
        open={dialog?.kind === 'dismiss'}
        onClose={close}
        title={t('paymentReview.dismissDialog.title')}
        description={t('paymentReview.dismissDialog.description')}
        icon={<ArchiveX className="size-5" aria-hidden="true" />}
        tone="danger"
      >
        <form onSubmit={submitDismiss}>
          <DialogBody>
            {failure ? <Notice tone="danger">{t(`errors.${failure.code}`)}</Notice> : null}
            <Field label={t('paymentReview.dismissDialog.reason')} htmlFor="dismiss-reason">
              <Select
                id="dismiss-reason"
                value={reason}
                onChange={(event) => {
                  if (isDismissReason(event.target.value)) setReason(event.target.value);
                }}
                data-autofocus
              >
                {PAYMENT_REVIEW_DISMISS_REASONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`paymentReview.dismissDialog.reasons.${value}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('paymentReview.dismissDialog.note')} htmlFor="dismiss-note">
              <Input
                id="dismiss-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={PAYMENT_REVIEW_LIMITS.noteMax}
              />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={close}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" variant="danger" busy={busy}>
              <ArchiveX className="size-4" aria-hidden="true" />
              {t('paymentReview.dismissDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </>
  );
}
