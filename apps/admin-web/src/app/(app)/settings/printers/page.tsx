import type { PrintActivityView } from '@fnb/contracts';
import {
  ArrowRight,
  CircleCheck,
  Hourglass,
  Printer,
  Settings2,
  UtensilsCrossed,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/dialog';
import { BranchFilter } from '@/components/shared-scheduling';
import { Badge, Card, PageHeader, buttonClasses } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Printers' };

export default async function PrintersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (
    !config.permissions.includes('printer.manage') ||
    !config.nav.some((n) => n.route === '/settings/printers')
  )
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === params.branch) ?? config.branches[0] ?? null;
  let data: PrintActivityView | null = null;
  let failed = false;
  if (branch) {
    try {
      data = await apiFetch<PrintActivityView>(`/v1/branches/${branch.id}/print-jobs`);
    } catch {
      failed = true;
    }
  }
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  return (
    <>
      <PageHeader
        title={t('printersPage.title')}
        description={t('printersPage.hint')}
        icon={<Printer className="size-6" aria-hidden="true" />}
      />
      {branch && config.branches.length > 1 ? (
        <BranchFilter branches={config.branches} branchId={branch.id} />
      ) : null}
      {failed ? <Notice tone="danger">{t('common.states.error')}</Notice> : null}
      {data ? (
        <>
          <div className="mb-5 grid gap-4 md:grid-cols-3">
            <Card className="md:col-span-2">
              <div className="flex items-start gap-3">
                <span
                  className={
                    data.hubOnline
                      ? 'rounded-lg bg-success-soft p-2 text-on-success-soft'
                      : 'rounded-lg bg-warning-soft p-2 text-on-warning-soft'
                  }
                >
                  {data.hubOnline ? (
                    <Wifi className="size-5" aria-hidden="true" />
                  ) : (
                    <WifiOff className="size-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="font-semibold">
                    {t(data.hubOnline ? 'printersPage.hubOnline' : 'printersPage.hubOffline')}
                  </h2>
                  {!data.hubOnline ? (
                    <p className="mt-1 text-sm text-fg-muted">{t('printersPage.hubOfflineHint')}</p>
                  ) : null}
                  <p className="mt-2">
                    <Badge
                      tone={data.waiting ? 'warning' : 'success'}
                      icon={
                        data.waiting ? (
                          <Hourglass className="size-3" aria-hidden="true" />
                        ) : (
                          <CircleCheck className="size-3" aria-hidden="true" />
                        )
                      }
                    >
                      {data.waiting
                        ? t('printersPage.waiting', { count: data.waiting })
                        : t('printersPage.noneWaiting')}
                    </Badge>
                  </p>
                </div>
              </div>
            </Card>
            <Card>
              <p className="flex items-start gap-2 text-sm text-fg-muted">
                <UtensilsCrossed className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('printersPage.stations')}
              </p>
              <div className="mt-3 space-y-2">
                {config.nav.some((n) => n.route === '/menu') ? (
                  <Link href="/menu" className={buttonClasses('secondary', 'w-full justify-start')}>
                    <UtensilsCrossed className="size-4" aria-hidden="true" />
                    <span className="flex-1">{t('printersPage.openMenu')}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : null}
                {config.permissions.includes('module.configure') ? (
                  <Link
                    href="/settings/modules#options-printing"
                    className={buttonClasses('secondary', 'w-full justify-start')}
                  >
                    <Settings2 className="size-4" aria-hidden="true" />
                    <span className="flex-1">{t('printersPage.settings')}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </Card>
          </div>
          <Card className="p-0">
            {data.jobs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="whitespace-nowrap text-xs uppercase tracking-wide text-fg-muted">
                    <tr>
                      <th className="px-5 py-2 font-medium">{t('printersPage.columns.time')}</th>
                      <th className="px-3 py-2 font-medium">{t('printersPage.columns.kind')}</th>
                      <th className="px-3 py-2 font-medium">{t('printersPage.columns.orders')}</th>
                      <th className="px-3 py-2 font-medium">{t('printersPage.columns.table')}</th>
                      <th className="px-3 py-2 font-medium">{t('printersPage.columns.by')}</th>
                      <th className="px-5 py-2 font-medium">{t('printersPage.columns.printed')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.jobs.map((job) => (
                      <tr key={job.id}>
                        <td className="px-5 py-2 tabular-nums">{time(job.createdAt)}</td>
                        <td className="px-3 py-2">
                          {t(`printing.kind.${job.kind}`)}
                          {job.copy > 1 ? (
                            <span className="ml-2 text-xs text-fg-muted">
                              {t('printersPage.copy', { n: job.copy - 1 })}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">{job.orderCodes.join(', ')}</td>
                        <td className="px-3 py-2">{job.tableName ?? '—'}</td>
                        <td className="px-3 py-2 text-fg-muted">
                          {job.requestedByName ?? t('printersPage.auto')}
                        </td>
                        <td className="px-5 py-2">
                          {job.claimedAt ? (
                            <Badge
                              tone="success"
                              icon={<CircleCheck className="size-3" aria-hidden="true" />}
                            >
                              {t('printersPage.printedOn', {
                                device: job.claimedDeviceName ?? '—',
                                time: time(job.claimedAt),
                              })}
                            </Badge>
                          ) : (
                            <Badge
                              tone="warning"
                              icon={<Hourglass className="size-3" aria-hidden="true" />}
                            >
                              {t('printersPage.notPrinted')}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-fg-muted">
                {t('printersPage.empty')}
              </p>
            )}
          </Card>
        </>
      ) : null}
    </>
  );
}
