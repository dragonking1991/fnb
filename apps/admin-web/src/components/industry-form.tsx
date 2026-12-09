'use client';

import { Plus, Save, Search, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import type { CustomerList } from '@fnb/contracts';
import { industryAction, type IndustryOperation } from '@/app/actions/industry-packs';
import { findCustomersAction } from '@/app/actions/shared-scheduling';
import { useI18n } from './i18n-provider';
import { Notice } from './dialog';
import { Button, Field, Input, Select } from './ui';

export interface IndustryField {
  readonly name: string;
  readonly label: string;
  readonly type?: 'number' | 'date' | 'time' | 'textarea';
  readonly value?: string | number;
  readonly min?: number;
  readonly max?: number;
  readonly optional?: boolean;
  readonly multiple?: boolean;
  readonly options?: readonly {
    readonly value: string;
    readonly label: string;
    readonly literal?: boolean;
  }[];
}
export function IndustryForm({
  branchId,
  operation,
  fields = [],
  entityId = null,
  subId = null,
  customer = false,
  repeat = [],
  initialRows = 1,
  initialItems,
  button = 'industry.save',
}: {
  branchId: string;
  operation: IndustryOperation;
  fields?: readonly IndustryField[];
  entityId?: string | null;
  subId?: string | null;
  customer?: boolean;
  repeat?: readonly IndustryField[];
  initialRows?: number;
  initialItems?: readonly Readonly<Record<string, string | number>>[];
  button?: string;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, transition] = useTransition();
  const [rows, setRows] = useState(initialItems?.length ?? initialRows);
  const [customers, setCustomers] = useState<CustomerList['customers']>([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: 'danger' | 'success' } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ key: string; form: FormData } | null>(null);
  const input = (field: IndustryField, row?: number) => {
    const id = `${operation}-${entityId ?? 'new'}-${subId ?? ''}-${field.name}-${row ?? ''}`;
    const value =
      row === undefined ? field.value : (initialItems?.[row]?.[field.name] ?? field.value);
    return (
      <Field key={id} label={t(field.label)} htmlFor={id}>
        {field.options ? (
          <Select
            id={id}
            name={field.name}
            multiple={field.multiple}
            size={field.multiple ? 7 : undefined}
            required={!field.optional}
            defaultValue={field.multiple ? [] : value}
          >
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.literal ? option.label : t(option.label)}
              </option>
            ))}
          </Select>
        ) : field.type === 'textarea' ? (
          <textarea
            id={id}
            name={field.name}
            required={!field.optional}
            maxLength={4000}
            rows={4}
            defaultValue={value}
            className="w-full rounded-md border border-line bg-surface p-3 text-fg"
          />
        ) : (
          <Input
            id={id}
            name={field.name}
            type={field.type ?? 'text'}
            required={!field.optional}
            defaultValue={value}
            min={field.min}
            max={field.max}
            maxLength={200}
          />
        )}
      </Field>
    );
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const pending = draft ?? { key: crypto.randomUUID(), form: new FormData(form) };
    setDraft(pending);
    setMessage(null);
    transition(async () => {
      try {
        const result = await industryAction(
          branchId,
          operation,
          entityId,
          subId,
          pending.key,
          pending.form,
        );
        if (result.ok) {
          if (
            operation === 'publish' &&
            typeof result.data === 'object' &&
            result.data !== null &&
            'token' in result.data &&
            typeof result.data.token === 'string'
          )
            setLink(
              `${process.env.NEXT_PUBLIC_ORDER_WEB_URL ?? 'http://localhost:3001'}/q/${result.data.token}`,
            );
          setDraft(null);
          setMessage({ text: t('industry.saved'), tone: 'success' });
          if (['sell', 'quote', 'note', 'recall', 'milestone'].includes(operation)) form.reset();
          router.refresh();
        } else {
          setMessage({
            text:
              result.code === 'internal_error' || result.code === 'rate_limited'
                ? t('industry.uncertain')
                : t(`errors.${result.code}`),
            tone: 'danger',
          });
          if (result.code !== 'internal_error' && result.code !== 'rate_limited') setDraft(null);
        }
      } catch {
        setMessage({ text: t('industry.uncertain'), tone: 'danger' });
      }
    });
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy || draft !== null} className="space-y-3">
        {customer ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input
                aria-label={t('industry.searchCustomer')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  transition(async () => {
                    try {
                      const result = await findCustomersAction({ q: search, limit: 20 });
                      if (result.ok) {
                        setCustomers(result.data.customers);
                        setMessage(
                          result.data.customers.length
                            ? null
                            : { tone: 'danger', text: t('sharedScheduling.noCustomers') },
                        );
                      } else setMessage({ tone: 'danger', text: t(`errors.${result.code}`) });
                    } catch {
                      setMessage({ tone: 'danger', text: t('common.guidance.loadFailure') });
                    }
                  })
                }
              >
                <Search className="size-4" />
                {t('sharedScheduling.search')}
              </Button>
            </div>
            <Field label={t('terms.client')} htmlFor={`${operation}-customer`}>
              <Select id={`${operation}-customer`} name="customerId" required defaultValue="">
                <option value="">{t('sharedScheduling.selectCustomer')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.phone}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">{fields.map((field) => input(field))}</div>
        {Array.from({ length: repeat.length ? rows : 0 }, (_, row) => (
          <div key={row} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-3">
            {repeat.map((field) => input(field, row))}
          </div>
        ))}
        {repeat.length ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={rows >= (operation === 'plan' ? 24 : 50)}
              onClick={() => setRows(rows + 1)}
            >
              <Plus className="size-4" />
              {t('industry.addRow')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={rows <= 1}
              onClick={() => setRows(rows - 1)}
            >
              <Trash2 className="size-4" />
              {t('industry.removeRow')}
            </Button>
          </div>
        ) : null}
      </fieldset>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {link ? (
        <Field label={t('industry.customerLink')} htmlFor="quote-link">
          <Input id="quote-link" readOnly value={link} onFocus={(event) => event.target.select()} />
        </Field>
      ) : null}
      <Button type="submit" disabled={busy} formNoValidate={draft !== null}>
        <Save className="size-4" />
        {t(draft ? 'industry.retry' : button)}
      </Button>
    </form>
  );
}
