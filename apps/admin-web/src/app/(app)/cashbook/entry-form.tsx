'use client';

import type { CashbookCategoryView, CashbookKind } from '@fnb/contracts';
import { CASHBOOK_METHODS } from '@fnb/contracts';
import { Send } from 'lucide-react';
import { useState, useTransition } from 'react';
import { createCashbookEntryAction } from '@/app/actions/cashbook';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input, Select, cx } from '@/components/ui';

export function EntryForm({
  branchId,
  categories,
  today,
}: {
  branchId: string;
  categories: readonly CashbookCategoryView[];
  today: string;
}) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [kind, setKind] = useState<CashbookKind>('out');
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  // One key per draft: a retry after a lost response replays instead of duplicating.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const options = categories.filter((c) => c.kind === kind && c.isActive);

  const submit = (form: HTMLFormElement) => {
    const data = new FormData(form);
    setMessage(null);
    startTransition(async () => {
      const result = await createCashbookEntryAction(
        branchId,
        {
          kind,
          categoryId: data.get('categoryId'),
          amountVnd: Number(data.get('amountVnd')),
          method: data.get('method'),
          occurredOn: data.get('occurredOn'),
          reason: data.get('reason'),
        },
        key,
      );
      if (result.ok) {
        form.reset();
        setKey(crypto.randomUUID());
        setMessage({ tone: 'success', text: t('cashbook.saved') });
        return;
      }
      const reason = 'reason' in result ? result.reason : undefined;
      setMessage({
        tone: 'danger',
        text: reason
          ? t(`cashbook.errors.${reason}`)
          : result.code === 'internal_error'
            ? t('cashbook.unknown')
            : t(`errors.${result.code}`),
      });
    });
  };

  return (
    <form
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit(event.currentTarget);
      }}
    >
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="mb-1.5 text-sm font-medium">{t('cashbook.kind')}</legend>
        <div className="inline-flex rounded-md border border-line-strong/40 p-1">
          {(['out', 'in'] as const).map((value) => (
            <label
              key={value}
              className={cx(
                'inline-flex min-h-9 cursor-pointer items-center rounded px-4 text-sm',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40',
                kind === value ? 'bg-primary text-on-primary' : 'text-fg',
              )}
            >
              <input
                type="radio"
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => {
                  setKind(value);
                  setKey(crypto.randomUUID());
                  setMessage(null);
                }}
                className="sr-only"
              />
              {t(`cashbook.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t('cashbook.category')} htmlFor="cashbook-category">
        <Select id="cashbook-category" key={kind} name="categoryId" required defaultValue="">
          <option value="" disabled>
            {t('cashbook.chooseCategory')}
          </option>
          {options.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('cashbook.amount')} htmlFor="cashbook-amount">
        <Input
          id="cashbook-amount"
          name="amountVnd"
          type="number"
          inputMode="numeric"
          min={1}
          max={1_000_000_000}
          step={1}
          required
        />
      </Field>
      <Field label={t('cashbook.method')} htmlFor="cashbook-method">
        <Select id="cashbook-method" name="method" defaultValue="cash">
          {CASHBOOK_METHODS.map((method) => (
            <option key={method} value={method}>
              {t(`cashbook.methods.${method}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('cashbook.occurredOn')} htmlFor="cashbook-date">
        <Input
          id="cashbook-date"
          name="occurredOn"
          type="date"
          max={today}
          defaultValue={today}
          required
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t('cashbook.reason')} htmlFor="cashbook-reason">
          <Input id="cashbook-reason" name="reason" minLength={3} maxLength={200} required />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <Button type="submit" busy={busy}>
          <Send className="size-4" aria-hidden="true" />
          {t('cashbook.submit')}
        </Button>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
    </form>
  );
}
