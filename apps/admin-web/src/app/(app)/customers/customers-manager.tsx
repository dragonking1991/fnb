'use client';

import { customerRequestSchema, type CustomerList, type CustomerView } from '@fnb/contracts';
import { Download, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  createCustomerAction,
  exportCustomersAction,
  updateCustomerAction,
} from '@/app/actions/shared-scheduling';
import { Dialog, DialogBody, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { SchedulingError, SchedulingFooter } from '@/components/shared-scheduling';
import { Badge, Button, Card, Field, Input, PageHeader, buttonClasses } from '@/components/ui';
import type { SchedulingFailure } from '@/lib/shared-scheduling';

export function CustomersManager({
  data,
  query,
  canEdit,
  canExport,
}: {
  data: CustomerList;
  query: string;
  canEdit: boolean;
  canExport: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState<CustomerView | 'create' | null>(null);
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  const [exporting, setExporting] = useState(false);
  const reload = () => {
    setOpen(null);
    router.refresh();
  };
  const next = new URLSearchParams({ q: query, after: data.nextCursor ?? '' });
  async function download() {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      const result = await exportCustomersAction();
      if (!result.ok) {
        setError(result);
        return;
      }
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' }),
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'customers.json';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError({ ok: false, code: 'internal_error' });
    } finally {
      setExporting(false);
    }
  }
  return (
    <>
      <PageHeader
        title={t('sharedScheduling.nav.customers')}
        description={t('sharedScheduling.customersHint')}
        icon={<Users className="size-6" />}
        actions={
          <>
            {canExport ? (
              <Button variant="secondary" busy={exporting} onClick={download}>
                <Download className="size-4" />
                {t('sharedScheduling.export')}
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                onClick={() => {
                  setNotice(false);
                  setOpen('create');
                }}
              >
                <Plus className="size-4" />
                {t('sharedScheduling.addCustomer')}
              </Button>
            ) : null}
          </>
        }
      />
      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{t('sharedScheduling.saved')}</Notice>
        </div>
      ) : null}
      <SchedulingError error={error} />
      {!canEdit ? (
        <p className="mb-4 text-sm text-fg-muted">{t('sharedScheduling.readOnly')}</p>
      ) : null}
      <form className="mb-5 flex items-end gap-3">
        <div className="w-full max-w-md">
          <Field htmlFor="customer-search" label={t('sharedScheduling.searchCustomer')}>
            <Input id="customer-search" name="q" defaultValue={query} maxLength={120} />
          </Field>
        </div>
        <Button type="submit" variant="secondary">
          {t('sharedScheduling.search')}
        </Button>
      </form>
      <Card>
        {data.customers.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('sharedScheduling.noCustomers')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.customers.map((customer) => (
              <li
                key={customer.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="min-w-0">
                  <h2 className="font-semibold wrap-break-word">{customer.name}</h2>
                  <p className="text-sm text-fg-muted">{customer.phone}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {customer.tags.map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={customer.messagingConsent ? 'success' : 'neutral'}>
                    {t(
                      customer.messagingConsent
                        ? 'sharedScheduling.consented'
                        : 'sharedScheduling.noConsent',
                    )}
                  </Badge>
                  <Button
                    variant="secondary"
                    onClick={() => setOpen(customer)}
                    aria-label={`${t('sharedScheduling.details')}: ${customer.name}`}
                  >
                    {t('sharedScheduling.details')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            className={buttonClasses('ghost')}
            href={`/customers?${new URLSearchParams({ q: query })}`}
          >
            {t('sharedScheduling.firstPage')}
          </Link>
          {data.nextCursor ? (
            <Link className={buttonClasses('secondary')} href={`/customers?${next}`}>
              {t('sharedScheduling.nextPage')}
            </Link>
          ) : null}
        </div>
      </Card>
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title={t(
          open === 'create' ? 'sharedScheduling.addCustomer' : 'sharedScheduling.customerDetails',
        )}
      >
        {open !== null ? (
          <CustomerForm
            customer={open === 'create' ? null : open}
            canEdit={canEdit}
            onCancel={() => setOpen(null)}
            onReload={reload}
            onDone={() => {
              setNotice(true);
              reload();
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function CustomerForm({
  customer,
  canEdit,
  onCancel,
  onDone,
  onReload,
}: {
  customer: CustomerView | null;
  canEdit: boolean;
  onCancel: () => void;
  onDone: () => void;
  onReload: () => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SchedulingFailure | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canEdit) return;
    const form = new FormData(event.currentTarget);
    const rawTags = form.get('tags');
    const parsed = customerRequestSchema.safeParse({
      name: form.get('name'),
      phone: form.get('phone'),
      notes: form.get('notes'),
      tags: (typeof rawTags === 'string' ? rawTags : '')
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      messagingConsent: form.get('consent') === 'on',
    });
    if (!parsed.success) {
      setError({ ok: false, code: 'validation_failed' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = customer
        ? await updateCustomerAction(customer.id, { ...parsed.data, version: customer.version })
        : await createCustomerAction(parsed.data);
      if (!result.ok) setError(result);
      else onDone();
    } catch {
      setError({ ok: false, code: 'internal_error' });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <SchedulingError error={error} onReload={onReload} />
        <fieldset disabled={busy || !canEdit} className="space-y-4">
          <Field label={t('sharedScheduling.name')} htmlFor="customer-name">
            <Input
              id="customer-name"
              name="name"
              defaultValue={customer?.name}
              required
              maxLength={120}
              data-autofocus
            />
          </Field>
          <Field
            label={t('sharedScheduling.phone')}
            htmlFor="customer-phone"
            hint={t('sharedScheduling.phoneHint')}
          >
            <Input
              id="customer-phone"
              name="phone"
              type="tel"
              defaultValue={customer?.phone}
              required
              maxLength={40}
            />
          </Field>
          <Field
            label={t('sharedScheduling.tags')}
            htmlFor="customer-tags"
            hint={t('sharedScheduling.tagsHint')}
          >
            <Input
              id="customer-tags"
              name="tags"
              defaultValue={customer?.tags.join(', ')}
              maxLength={820}
            />
          </Field>
          <Field label={t('sharedScheduling.notes')} htmlFor="customer-notes">
            <textarea
              className="min-h-28 w-full rounded-md border border-line bg-surface p-3 text-sm"
              id="customer-notes"
              name="notes"
              defaultValue={customer?.notes}
              maxLength={2000}
            />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input
              name="consent"
              type="checkbox"
              className="mt-1 size-4"
              defaultChecked={customer?.messagingConsent ?? false}
            />
            {t('sharedScheduling.consentLabel')}
          </label>
        </fieldset>
        {customer ? (
          <p className="text-xs text-fg-muted">
            {t('sharedScheduling.version', { version: customer.version })} ·{' '}
            {t('sharedScheduling.consentUpdated')}: {customer.consentUpdatedAt}
          </p>
        ) : null}
      </DialogBody>
      <SchedulingFooter busy={busy} onCancel={onCancel} readOnly={!canEdit} />
    </form>
  );
}
