import {
  cashbookSummaryQuerySchema,
  type PermissionKey,
  type CashbookCategoryList,
  type CashbookEntryList,
  type CashbookSummaryView,
} from '@fnb/contracts';
import { BookOpen, Search } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/dialog';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { ExportButton } from '../reports/export-button';
import { CategoriesManager } from './categories-manager';
import { EntryDecision } from './entry-decision';
import { EntryForm } from './entry-form';

const STATUSES = ['pending', 'approved', 'rejected'] as const;
const text = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');

export default async function CashbookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  const can = (permission: PermissionKey) => config.permissions.includes(permission);
  if (
    !(['cashbook.view', 'cashbook.create', 'cashbook.approve', 'cashbook.manage'] as const).some(
      can,
    )
  )
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );
  const from = text(params.from) || `${today.slice(0, 8)}01`;
  const to = text(params.to) || today;
  const status = STATUSES.find((s) => s === params.status);
  const after = text(params.after);
  const branch =
    config.branches.find((b) => b.id === params.branch) ?? config.branches[0] ?? undefined;
  const range = cashbookSummaryQuerySchema.safeParse({ from, to });

  const listQuery = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(after ? { after } : {}),
  }).toString();
  const [categories, summary, entries] = branch
    ? await Promise.all([
        (['cashbook.view', 'cashbook.create', 'cashbook.manage'] as const).some(can)
          ? apiFetch<CashbookCategoryList>('/v1/cashbook/categories')
          : null,
        can('cashbook.view') && range.success
          ? apiFetch<CashbookSummaryView>(
              `/v1/branches/${branch.id}/cashbook/summary?from=${from}&to=${to}`,
            )
          : null,
        apiFetch<CashbookEntryList>(
          `/v1/branches/${branch.id}/cashbook/entries${listQuery ? `?${listQuery}` : ''}`,
        ),
      ])
    : [null, null, null];

  const money = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  const pageHref = (extra: Record<string, string>) =>
    `/cashbook?${new URLSearchParams({
      ...(branch ? { branch: branch.id } : {}),
      from,
      to,
      ...(status ? { status } : {}),
      ...extra,
    }).toString()}`;
  const activeCategories = categories?.categories.filter((c) => c.isActive) ?? [];

  return (
    <>
      <PageHeader
        title={t('cashbook.title')}
        description={t('cashbook.hint')}
        icon={<BookOpen className="size-6" aria-hidden="true" />}
        actions={
          branch && can('cashbook.view') && can('report.export') && range.success ? (
            <ExportButton branchId={branch.id} from={from} to={to} kind="cashbook" />
          ) : null
        }
      />
      <Card className="mb-5">
        <form className="flex flex-wrap items-end gap-3">
          <Field label={t('common.labels.branch')} htmlFor="cashbook-branch">
            <Select id="cashbook-branch" name="branch" defaultValue={branch?.id}>
              {config.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('cashbook.from')} htmlFor="cashbook-from">
            <Input id="cashbook-from" name="from" type="date" defaultValue={from} required />
          </Field>
          <Field label={t('cashbook.to')} htmlFor="cashbook-to">
            <Input id="cashbook-to" name="to" type="date" defaultValue={to} required />
          </Field>
          <Field label={t('cashbook.statusFilter')} htmlFor="cashbook-status">
            <Select id="cashbook-status" name="status" defaultValue={status ?? ''}>
              <option value="">{t('cashbook.all')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`cashbook.status.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="secondary">
            <Search className="size-4" aria-hidden="true" />
            {t('sharedScheduling.apply')}
          </Button>
        </form>
      </Card>

      {can('cashbook.view') && !range.success ? (
        <div className="mb-5">
          <Notice tone="danger">{t('reports.invalidRange')}</Notice>
        </div>
      ) : null}

      {summary ? (
        <section className="mb-5 space-y-4" aria-labelledby="cashbook-summary">
          <h2 id="cashbook-summary" className="text-lg font-semibold">
            {t('cashbook.summary')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['sales', summary.salesVnd],
                ['otherIn', summary.inVnd + summary.shiftVoucherInVnd],
                ['otherOut', summary.outVnd + summary.shiftVoucherOutVnd],
                ['net', summary.netVnd],
              ] as const
            ).map(([label, value]) => (
              <Card key={label}>
                <p className="text-sm text-fg-muted">{t(`cashbook.${label}`)}</p>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums ${label === 'net' && value < 0 ? 'text-danger' : ''}`}
                >
                  {money(value)}
                </p>
              </Card>
            ))}
          </div>
          <p className="text-xs text-fg-muted">
            {t('cashbook.netHint')}
            {summary.pendingCount
              ? ` · ${t('cashbook.pendingCount', { count: summary.pendingCount })}`
              : ''}
          </p>
          <Card>
            <h3 className="mb-3 font-semibold">{t('cashbook.byCategory')}</h3>
            {summary.categories.length ||
            summary.shiftVoucherInVnd ||
            summary.shiftVoucherOutVnd ? (
              <ul className="divide-y divide-line">
                {summary.categories.map((c) => (
                  <li key={c.categoryId} className="flex items-center gap-3 py-2">
                    <Badge tone={c.kind === 'in' ? 'success' : 'warning'}>
                      {t(`cashbook.${c.kind}`)}
                    </Badge>
                    <span className="grow">
                      {c.name} <span className="text-fg-muted">({c.count})</span>
                    </span>
                    <span className="tabular-nums">{money(c.amountVnd)}</span>
                  </li>
                ))}
                {summary.shiftVoucherInVnd ? (
                  <li className="flex items-center gap-3 py-2">
                    <Badge tone="success">{t('cashbook.in')}</Badge>
                    <span className="grow">{t('cashbook.shiftIn')}</span>
                    <span className="tabular-nums">{money(summary.shiftVoucherInVnd)}</span>
                  </li>
                ) : null}
                {summary.shiftVoucherOutVnd ? (
                  <li className="flex items-center gap-3 py-2">
                    <Badge tone="warning">{t('cashbook.out')}</Badge>
                    <span className="grow">{t('cashbook.shiftOut')}</span>
                    <span className="tabular-nums">{money(summary.shiftVoucherOutVnd)}</span>
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="text-sm text-fg-muted">{t('cashbook.noApproved')}</p>
            )}
          </Card>
        </section>
      ) : null}

      {branch && can('cashbook.create') ? (
        <Card className="mb-5">
          <h2 className="mb-3 text-lg font-semibold">{t('cashbook.newEntry')}</h2>
          {activeCategories.length ? (
            <EntryForm branchId={branch.id} categories={activeCategories} today={today} />
          ) : (
            <p className="text-sm text-fg-muted">{t('cashbook.noCategories')}</p>
          )}
        </Card>
      ) : null}

      <section className="mb-5" aria-labelledby="cashbook-entries">
        <h2 id="cashbook-entries" className="mb-1 text-lg font-semibold">
          {t('cashbook.entries')}
        </h2>
        {!can('cashbook.view') && !can('cashbook.approve') ? (
          <p className="mb-3 text-sm text-fg-muted">{t('cashbook.ownOnly')}</p>
        ) : null}
        {!entries?.entries.length ? (
          <Card>{t('common.states.empty')}</Card>
        ) : (
          <ul className="space-y-3">
            {entries.entries.map((entry) => (
              <li key={entry.id}>
                <Card>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-semibold">
                        <Badge tone={entry.kind === 'in' ? 'success' : 'warning'}>
                          {t(`cashbook.${entry.kind}`)}
                        </Badge>{' '}
                        <span className="tabular-nums">{money(entry.amountVnd)}</span> ·{' '}
                        {entry.categoryName}
                      </p>
                      <p>{entry.reason}</p>
                      <p className="text-sm text-fg-muted">
                        {entry.occurredOn} · {t(`cashbook.methods.${entry.method}`)} ·{' '}
                        {t(`cashbook.status.${entry.status}`)}
                      </p>
                    </div>
                    {entry.status === 'pending' &&
                    can('cashbook.approve') &&
                    entry.createdBy !== config.user.id ? (
                      <EntryDecision branchId={entry.branchId} entryId={entry.id} />
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex gap-2">
          {after ? (
            <Link className="inline-flex min-h-11 items-center px-3" href={pageHref({})}>
              {t('sharedScheduling.firstPage')}
            </Link>
          ) : null}
          {entries?.nextCursor ? (
            <Link
              className="inline-flex min-h-11 items-center px-3"
              href={pageHref({ after: entries.nextCursor })}
            >
              {t('sharedScheduling.nextPage')}
            </Link>
          ) : null}
        </div>
      </section>

      {can('cashbook.manage') && categories ? (
        <Card>
          <h2 className="mb-1 text-lg font-semibold">{t('cashbook.categories')}</h2>
          <p className="mb-4 text-sm text-fg-muted">{t('cashbook.categoriesHint')}</p>
          <CategoriesManager categories={categories.categories} />
        </Card>
      ) : null}
    </>
  );
}
