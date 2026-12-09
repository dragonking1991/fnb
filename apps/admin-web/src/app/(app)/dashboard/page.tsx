import { getModule, type DashboardView } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import {
  ArrowRight,
  Clock3,
  Languages,
  Puzzle,
  Receipt,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SetupChecklist } from '@/components/setup-checklist';
import { Notice } from '@/components/dialog';
import { Button, Card, PageHeader, Select } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  const { locale, t } = await getI18n();
  const params = await searchParams;
  const canConfigure = config.permissions.includes('module.configure');
  const canCustomize = config.permissions.includes('text.customize');
  const canView = config.permissions.includes('dashboard.view');
  const requested = typeof params.branchId === 'string' ? params.branchId : undefined;
  const branch = config.branches.find((b) => b.id === requested) ?? config.branches[0];
  let data: DashboardView | null = null;
  let failed = false;
  if (canView && branch) {
    try {
      data = await apiFetch<DashboardView>(`/v1/branches/${branch.id}/dashboard`);
    } catch {
      failed = true;
    }
  }
  const hasTables = config.modules.some((m) => m.key === 'tables');
  const kpis = data
    ? [
        {
          label: t('dashboard.kpi.revenue'),
          value: formatVnd(locale, data.netReceiptsVnd),
          icon: Wallet,
        },
        {
          label: t('dashboard.kpi.orders'),
          value: data.paidOrders.toLocaleString(locale),
          icon: Receipt,
        },
        {
          label: t('dashboard.kpi.avgTicket'),
          value: formatVnd(
            locale,
            data.paidOrders > 0 ? Math.round(data.netReceiptsVnd / data.paidOrders) : 0,
          ),
          icon: TrendingUp,
        },
        ...(hasTables
          ? [
              {
                label: t('dashboard.kpi.openTables'),
                value: data.openTables.toLocaleString(locale),
                icon: Users,
              },
            ]
          : []),
      ]
    : [];

  return (
    <>
      <PageHeader
        title={t('dashboard.greeting', { name: config.user.displayName })}
        description={config.tenant.name}
        icon={<Icon name="layout-dashboard" className="size-6" />}
      />
      <SetupChecklist config={config} />
      {canView && branch ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-fg-muted">{t('dashboard.today')}</h2>
              {data ? (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
                  <Clock3 className="size-3.5" aria-hidden="true" />
                  {t('dashboard.updatedAt', {
                    day: data.day,
                    time: new Date(data.generatedAt).toLocaleTimeString(locale, {
                      timeZone: data.timezone,
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                    timezone: data.timezone,
                  })}
                </p>
              ) : null}
            </div>
            <form className="flex items-center gap-2">
              {config.branches.length > 1 ? (
                <Select
                  name="branchId"
                  defaultValue={branch.id}
                  aria-label={t('common.labels.branch')}
                >
                  {config.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              ) : null}
              <Button type="submit" variant="secondary" className="whitespace-nowrap">
                <RefreshCw className="size-4" aria-hidden="true" />
                {t('dashboard.refresh')}
              </Button>
            </form>
          </div>
          {failed ? (
            <Notice tone="danger">{t('dashboard.loadFailed')}</Notice>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map(({ label, value, icon: IconCmp }) => (
                <Card key={label}>
                  <div className="flex items-start justify-between">
                    <p className="text-sm text-fg-muted">{label}</p>
                    <span className="rounded-md bg-primary-soft p-2 text-on-primary-soft">
                      <IconCmp className="size-5" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-bold tabular-nums text-fg">{value}</p>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-base font-semibold text-fg">{t('dashboard.featuresCard')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {config.modules.map(({ key }) => {
              const m = getModule(key);
              return (
                <li key={key} className="flex items-center gap-3 rounded-md border border-line p-3">
                  <span className="rounded-md bg-surface-muted p-2 text-fg-muted">
                    <Icon name={m.icon} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">{t(m.labelKey)}</p>
                    <p className="truncate text-xs text-fg-muted">{t(m.descriptionKey)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-4 text-base font-semibold text-fg">{t('dashboard.quickActions')}</h2>
          <div className="space-y-2">
            {canConfigure ? (
              <Link
                href="/settings/modules"
                className="flex min-h-12 items-center gap-3 rounded-md border border-line px-3 text-sm font-medium hover:bg-surface-muted"
              >
                <Puzzle className="size-5 text-primary" aria-hidden="true" />
                <span className="flex-1">{t('dashboard.manageFeatures')}</span>
                <ArrowRight className="size-4 text-fg-muted" aria-hidden="true" />
              </Link>
            ) : null}
            {canCustomize ? (
              <Link
                href="/settings/texts"
                className="flex min-h-12 items-center gap-3 rounded-md border border-line px-3 text-sm font-medium hover:bg-surface-muted"
              >
                <Languages className="size-5 text-primary" aria-hidden="true" />
                <span className="flex-1">{t('dashboard.customizeTexts')}</span>
                <ArrowRight className="size-4 text-fg-muted" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </Card>
      </div>
    </>
  );
}
