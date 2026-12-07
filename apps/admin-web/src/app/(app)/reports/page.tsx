import { salesReportQuerySchema, type SalesReportView } from '@fnb/contracts';
import { BarChart3, Search } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/dialog';
import { Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { ExportButton } from './export-button';

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.permissions.includes('report.view')) notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );
  const from = typeof params.from === 'string' ? params.from : today;
  const to = typeof params.to === 'string' ? params.to : today;
  const branchId = typeof params.branchId === 'string' ? params.branchId : config.branches[0]?.id;
  const branch = config.branches.find((b) => b.id === branchId);
  const query = salesReportQuerySchema.safeParse({ from, to });
  const data =
    branch && query.success
      ? await apiFetch<SalesReportView>(
          `/v1/branches/${branch.id}/reports/sales?from=${from}&to=${to}`,
        )
      : null;
  const money = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  return (
    <>
      <PageHeader
        title={t('reports.title')}
        description={t('reports.description')}
        icon={<BarChart3 className="size-6" aria-hidden="true" />}
      />
      <Card className="mb-5">
        <form className="flex flex-wrap items-end gap-3">
          <Field label={t('common.labels.branch')} htmlFor="report-branch">
            <Select id="report-branch" name="branchId" defaultValue={branchId}>
              {config.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('reports.from')} htmlFor="report-from">
            <Input id="report-from" name="from" type="date" defaultValue={from} required />
          </Field>
          <Field label={t('reports.to')} htmlFor="report-to">
            <Input id="report-to" name="to" type="date" defaultValue={to} required />
          </Field>
          <Button type="submit">
            <Search className="size-4" aria-hidden="true" />
            {t('reports.apply')}
          </Button>
        </form>
      </Card>
      {!data ? (
        <Notice tone="danger">{t('reports.invalidRange')}</Notice>
      ) : (
        <>
          {config.permissions.includes('report.export') && branch ? (
            <ExportButton branchId={branch.id} from={from} to={to} />
          ) : null}
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">{t('reports.collections')}</h2>
              <p className="mb-3 text-2xl font-bold">
                {money(data.collections.reduce((sum, r) => sum + r.amountVnd, 0))}
              </p>
              {data.collections.length ? (
                <ul className="space-y-2">
                  {data.collections.map((r) => (
                    <li key={`${r.day}:${r.method}`} className="flex justify-between gap-3">
                      <span>
                        {r.day} · {t(`payments.method.${r.method}`)}
                      </span>
                      <span>{money(r.amountVnd)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('common.states.empty')}</p>
              )}
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">{t('reports.topProducts')}</h2>
              {data.topProducts.length ? (
                <ol className="space-y-2">
                  {data.topProducts.map((r) => (
                    <li key={r.name} className="flex justify-between gap-3">
                      <span>{r.name}</span>
                      <span>{r.quantity}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p>{t('common.states.empty')}</p>
              )}
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">{t('reports.shifts')}</h2>
              {data.shifts.length ? (
                <ul className="space-y-2">
                  {data.shifts.map((r) => (
                    <li key={r.shiftId} className="flex flex-wrap justify-between gap-3">
                      <code>{r.shiftId}</code>
                      <span>{money(r.amountVnd)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t('common.states.empty')}</p>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
