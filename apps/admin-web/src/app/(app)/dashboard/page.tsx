import { getModule } from '@fnb/contracts';
import { formatVnd } from '@fnb/web-kit';
import { ArrowRight, Languages, Puzzle, Receipt, TrendingUp, Users, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SetupChecklist } from '@/components/setup-checklist';
import { Badge, Card, PageHeader } from '@/components/ui';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Dashboard' };

/** Placeholder KPIs, clearly labelled, until the Reports module is implemented. */
const SAMPLE = { revenue: 12_850_000, orders: 214, avgTicket: 60_047, openTables: 7 };

export default async function DashboardPage() {
  const config = await getAppConfig();
  const { locale, t } = await getI18n();
  const canConfigure = config.permissions.includes('module.configure');
  const canCustomize = config.permissions.includes('text.customize');
  const kpis = [
    { label: t('dashboard.kpi.revenue'), value: formatVnd(locale, SAMPLE.revenue), icon: Wallet },
    {
      label: t('dashboard.kpi.orders'),
      value: SAMPLE.orders.toLocaleString(locale),
      icon: Receipt,
    },
    {
      label: t('dashboard.kpi.avgTicket'),
      value: formatVnd(locale, SAMPLE.avgTicket),
      icon: TrendingUp,
    },
    { label: t('dashboard.kpi.openTables'), value: String(SAMPLE.openTables), icon: Users },
  ];

  return (
    <>
      <PageHeader
        title={t('dashboard.greeting', { name: config.user.displayName })}
        description={config.tenant.name}
        icon={<Icon name="layout-dashboard" className="size-6" />}
      />
      <SetupChecklist config={config} />
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-fg-muted">{t('dashboard.today')}</h2>
        <Badge tone="warning">{t('dashboard.sampleData')}</Badge>
      </div>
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
