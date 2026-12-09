import type { OrderListView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  ArrowRight,
  Hourglass,
  LayoutGrid,
  Printer,
  QrCode,
  ReceiptText,
  Settings2,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BranchFilter } from '@/components/shared-scheduling';
import { Badge, Card, PageHeader, buttonClasses } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'QR ordering' };

const STEPS = ['print', 'scan', 'confirm', 'pay'] as const;

export default async function QrOrderingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (
    !config.permissions.includes('qr_ordering.manage') ||
    !config.nav.some((n) => n.route === '/qr-ordering')
  )
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === params.branch) ?? config.branches[0] ?? null;
  const canSeeOrders = config.permissions.includes('order.view');
  const canManageTables = config.nav.some((n) => n.route === '/tables');
  const data =
    branch && canSeeOrders
      ? await apiFetch<OrderListView>(`/v1/branches/${branch.id}/orders?source=qr`)
      : null;
  const pending = data?.orders.filter((o) => o.status === 'pending_confirmation') ?? [];
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      ...(data ? { timeZone: data.timezone } : {}),
    });

  return (
    <>
      <PageHeader
        title={t('qrOrderingPage.title')}
        description={t('qrOrderingPage.hint')}
        icon={<QrCode className="size-6" aria-hidden="true" />}
      />
      {branch && config.branches.length > 1 ? (
        <BranchFilter branches={config.branches} branchId={branch.id} />
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-base font-semibold">{t('qrOrderingPage.steps.title')}</h2>
          <ol className="space-y-3">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3 text-sm">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-on-primary-soft">
                  {index + 1}
                </span>
                <span className="pt-1">{t(`qrOrderingPage.steps.${step}`)}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <div className="space-y-2">
            {branch && canManageTables ? (
              <>
                <Link
                  href={`/tables/print?branch=${branch.id}`}
                  className={buttonClasses('primary', 'w-full justify-start')}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  <span className="flex-1">{t('qrOrderingPage.printCodes')}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link href="/tables" className={buttonClasses('secondary', 'w-full justify-start')}>
                  <LayoutGrid className="size-4" aria-hidden="true" />
                  <span className="flex-1">{t('qrOrderingPage.manageTables')}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </>
            ) : null}
            {config.permissions.includes('module.configure') ? (
              <Link
                href="/settings/modules#options-qr_ordering"
                className={buttonClasses('secondary', 'w-full justify-start')}
              >
                <Settings2 className="size-4" aria-hidden="true" />
                <span className="flex-1">{t('qrOrderingPage.settings')}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </Card>
      </div>

      {data && branch ? (
        <Card className="mt-5 p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 className="text-base font-semibold">{t('qrOrderingPage.today')}</h2>
            <div className="flex items-center gap-3">
              {pending.length ? (
                <Badge tone="warning" icon={<Hourglass className="size-3" aria-hidden="true" />}>
                  {`${t('qrOrderingPage.pending')}: ${pending.length}`}
                </Badge>
              ) : null}
              <Link
                href={`/orders?branch=${branch.id}&source=qr`}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                <ReceiptText className="size-4" aria-hidden="true" />
                {t('qrOrderingPage.viewOrders')}
              </Link>
            </div>
          </div>
          {pending.length ? (
            <p className="border-b border-line bg-warning-soft/40 px-5 py-2 text-sm">
              {t('qrOrderingPage.pendingHint')}
            </p>
          ) : null}
          {data.orders.length ? (
            <ul className="divide-y divide-line">
              {data.orders.slice(0, 20).map((order) => (
                <li key={order.id} className="flex flex-wrap items-center gap-3 px-5 py-2 text-sm">
                  <Link
                    href={`/orders?branch=${branch.id}&source=qr&order=${order.id}`}
                    className="min-w-24 font-semibold text-primary hover:underline"
                  >
                    {order.code}
                  </Link>
                  <span className="tabular-nums text-fg-muted">{time(order.createdAt)}</span>
                  <span className="flex-1">{order.tableName ?? '—'}</span>
                  <span className="tabular-nums">{formatVnd(locale, order.totalVnd)}</span>
                  <Badge tone={order.status === 'pending_confirmation' ? 'warning' : 'neutral'}>
                    {t(`orders.status.${order.status}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-fg-muted">
              {t('qrOrderingPage.empty')}
            </p>
          )}
        </Card>
      ) : null}
    </>
  );
}
