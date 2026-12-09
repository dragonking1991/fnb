'use client';

import {
  treatmentPackageCreateSchema,
  type CustomerList,
  type TreatmentPackageCreate,
} from '@fnb/contracts';
import { Search, ShoppingBag } from 'lucide-react';
import { useState, useTransition, type FormEvent } from 'react';
import { findCustomersAction } from '@/app/actions/shared-scheduling';
import { sellTreatmentPackageAction } from '@/app/actions/treatment-packages';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Field, Input, Select } from '@/components/ui';

export function PackageSaleForm({ branchId }: { branchId: string }) {
  const { t } = useI18n();
  const [busy, startTransition] = useTransition();
  const [customers, setCustomers] = useState<CustomerList['customers']>([]);
  const [customerId, setCustomerId] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [draft, setDraft] = useState<{ body: TreatmentPackageCreate; key: string } | null>(null);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('customerSearch');
    try {
      const result = await findCustomersAction({ q: query, limit: 20 });
      if (result.ok) {
        setCustomers(result.data.customers);
        setCustomerId('');
        setMessage(
          result.data.customers.length
            ? null
            : { tone: 'danger', text: t('sharedScheduling.noCustomers') },
        );
      } else setMessage({ tone: 'danger', text: t(`errors.${result.code}`) });
    } catch {
      setMessage({ tone: 'danger', text: t('common.guidance.loadFailure') });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = treatmentPackageCreateSchema.safeParse(
      draft?.body ?? {
        customerId,
        name: data.get('name'),
        sessions: Number(data.get('sessions')),
        priceVnd: Number(data.get('priceVnd')),
        expiresOn: data.get('expiresOn') || null,
      },
    );
    if (!body.success) {
      setMessage({ tone: 'danger', text: t('treatmentPackages.invalid') });
      return;
    }
    const request = draft ?? { body: body.data, key: crypto.randomUUID() };
    setDraft(request);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await sellTreatmentPackageAction(branchId, request.body, request.key);
        setMessage(
          result.ok
            ? { tone: 'success', text: t('treatmentPackages.saved') }
            : {
                tone: 'danger',
                text:
                  result.code === 'internal_error'
                    ? t('treatmentPackages.unknown')
                    : t(`errors.${result.code}`),
              },
        );
        if (result.ok) {
          form.reset();
          setDraft(null);
        } else if (result.code !== 'internal_error' && result.code !== 'rate_limited') {
          setDraft(null);
        }
      } catch {
        setMessage({ tone: 'danger', text: t('treatmentPackages.unknown') });
      }
    });
  }

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={search}>
        <div className="min-w-56 flex-1">
          <Field label={t('treatmentPackages.searchCustomer')} htmlFor="package-customer-search">
            <Input
              id="package-customer-search"
              name="customerSearch"
              maxLength={120}
              required
              disabled={busy || draft !== null}
            />
          </Field>
        </div>
        <Button type="submit" variant="secondary" disabled={busy || draft !== null}>
          <Search className="size-4" aria-hidden="true" />
          {t('sharedScheduling.search')}
        </Button>
      </form>
      {customers.length ? (
        <Field label={t('sharedScheduling.customer')} htmlFor="package-customer">
          <Select
            id="package-customer"
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            required
            disabled={busy || draft !== null}
          >
            <option value="">{t('sharedScheduling.selectCustomer')}</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name} · {customer.phone}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <form onSubmit={submit}>
        <fieldset
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          disabled={busy || draft !== null}
        >
          <Field label={t('treatmentPackages.name')} htmlFor="package-name">
            <Input id="package-name" name="name" maxLength={80} required />
          </Field>
          <Field label={t('treatmentPackages.sessions')} htmlFor="package-sessions">
            <Input
              id="package-sessions"
              name="sessions"
              type="number"
              min={1}
              max={100}
              step={1}
              required
            />
          </Field>
          <Field label={t('treatmentPackages.price')} htmlFor="package-price">
            <Input
              id="package-price"
              name="priceVnd"
              type="number"
              min={1}
              max={1_000_000_000}
              step={1}
              required
            />
          </Field>
          <Field label={t('treatmentPackages.expiresOn')} htmlFor="package-expires">
            <Input id="package-expires" name="expiresOn" type="date" />
          </Field>
          <div className="flex items-end gap-3">
            {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
          </div>
        </fieldset>
        <div className="mt-3">
          <Button type="submit" busy={busy} disabled={!customerId || busy}>
            <ShoppingBag className="size-4" aria-hidden="true" />
            {t(draft ? 'common.actions.retry' : 'treatmentPackages.sell')}
          </Button>
        </div>
      </form>
    </div>
  );
}
