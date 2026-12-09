import { shiftListQuerySchema, type ShiftSummaryView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { CircleCheck, CircleDot, Clock, EyeOff } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/dialog';
import { BranchFilter } from '@/components/shared-scheduling';
import { Badge, Card, Field, Input, PageHeader } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Shifts' };

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : undefined;

export default async function ShiftsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (
    !config.permissions.includes('shift.view_all') ||
    !config.nav.some((n) => n.route === '/shifts')
  )
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === single(params.branch)) ?? config.branches[0];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );
  const [year, month, day] = today.split('-').map(Number);
  const weekAgo = new Date(Date.UTC(year!, month! - 1, day! - 6)).toISOString().slice(0, 10);
  const from = single(params.from) ?? weekAgo;
  const to = single(params.to) ?? today;
  const query = shiftListQuerySchema.safeParse({ from, to });
  let shifts: ShiftSummaryView[] | null = null;
  if (branch && query.success) {
    shifts = await apiFetch<ShiftSummaryView[]>(
      `/v1/branches/${branch.id}/shifts?from=${query.data.from}&to=${query.data.to}`,
    );
  }
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  const openCount = shifts?.filter((s) => s.status === 'open').length ?? 0;

  return (
    <>
      <PageHeader
        title={t('shiftsPage.title')}
        description={t('shiftsPage.hint')}
        icon={<Clock className="size-6" aria-hidden="true" />}
      />
      {branch ? (
        <BranchFilter branches={config.branches} branchId={branch.id}>
          <Field label={t('shiftsPage.from')} htmlFor="shifts-from">
            <Input id="shifts-from" name="from" type="date" defaultValue={from} required />
          </Field>
          <Field label={t('shiftsPage.to')} htmlFor="shifts-to">
            <Input id="shifts-to" name="to" type="date" defaultValue={to} required />
          </Field>
        </BranchFilter>
      ) : null}
      {!query.success ? <Notice tone="danger">{t('shiftsPage.invalidRange')}</Notice> : null}
      {shifts ? (
        <Card className="p-0">
          {openCount ? (
            <p className="flex items-center gap-2 border-b border-line px-5 py-3 text-sm">
              <CircleDot className="size-4 text-primary" aria-hidden="true" />
              {t('shiftsPage.openNow', { count: openCount })}
            </p>
          ) : null}
          {shifts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <thead className="whitespace-nowrap text-xs uppercase tracking-wide text-fg-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">{t('shiftsPage.columns.opened')}</th>
                    <th className="px-3 py-2 font-medium">{t('shiftsPage.columns.by')}</th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('shiftsPage.columns.opening')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('shiftsPage.columns.receipts')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('shiftsPage.columns.counted')}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {t('shiftsPage.columns.expected')}
                    </th>
                    <th className="px-3 py-2 font-medium">{t('shiftsPage.columns.difference')}</th>
                    <th className="px-5 py-2 font-medium">{t('shiftsPage.columns.closed')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shifts.map((shift) => (
                    <tr key={shift.id}>
                      <td className="px-5 py-2 tabular-nums">{when(shift.openedAt)}</td>
                      <td className="px-3 py-2">{shift.openedByName}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatVnd(locale, shift.openingCashVnd)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatVnd(locale, shift.paymentsVnd)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {shift.countedCashVnd === null
                          ? '—'
                          : formatVnd(locale, shift.countedCashVnd)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {shift.expectedCashVnd === null ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap text-fg-muted">
                            <EyeOff className="size-3.5" aria-hidden="true" />
                            {t('shiftsPage.blind')}
                          </span>
                        ) : (
                          formatVnd(locale, shift.expectedCashVnd)
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {shift.differenceVnd === null ? (
                          <Badge
                            tone="info"
                            icon={<CircleDot className="size-3" aria-hidden="true" />}
                          >
                            {t('shiftsPage.status.open')}
                          </Badge>
                        ) : shift.differenceVnd === 0 ? (
                          <Badge
                            tone="success"
                            icon={<CircleCheck className="size-3" aria-hidden="true" />}
                          >
                            {t('shiftsPage.balanced')}
                          </Badge>
                        ) : (
                          <Badge
                            tone={shift.differenceVnd < 0 ? 'danger' : 'warning'}
                            icon={<CircleDot className="size-3" aria-hidden="true" />}
                          >
                            {t(shift.differenceVnd < 0 ? 'shiftsPage.short' : 'shiftsPage.over', {
                              amount: formatVnd(locale, Math.abs(shift.differenceVnd)),
                            })}
                          </Badge>
                        )}
                      </td>
                      <td className="px-5 py-2 text-fg-muted">
                        {shift.closedAt
                          ? `${when(shift.closedAt)}${shift.closedByName && shift.closedByName !== shift.openedByName ? ` · ${shift.closedByName}` : ''}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-fg-muted">{t('shiftsPage.empty')}</p>
          )}
        </Card>
      ) : null}
    </>
  );
}
