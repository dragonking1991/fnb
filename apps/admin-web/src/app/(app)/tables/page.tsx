import type { FloorView } from '@fnb/contracts';
import { Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icons';
import { Card, buttonClasses } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { FloorManager } from './floor-manager';

export const metadata: Metadata = { title: 'Tables' };

export default async function TablesPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string | string[] }>;
}) {
  const config = await getAppConfig();
  if (!config.nav.some((n) => n.route === '/tables')) notFound();
  const { branch } = await searchParams;
  // Only branches this user may manage are offered; anything else falls back to the first.
  const current = config.branches.find((b) => b.id === branch) ?? config.branches[0];

  if (!current) {
    const { t } = await getI18n();
    return (
      <Card className="mx-auto mt-10 max-w-xl text-center">
        <span className="mx-auto mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
          <Icon name="layout-grid" className="size-8" />
        </span>
        <h1 className="text-xl font-bold text-fg">{t('floor.noBranch.title')}</h1>
        <p className="mt-1 text-sm text-fg-muted">{t('floor.noBranch.description')}</p>
        {config.nav.some((n) => n.route === '/branches') ? (
          <Link href="/branches" className={buttonClasses('secondary', 'mt-6')}>
            <Store className="size-4" aria-hidden="true" />
            {t('floor.noBranch.action')}
          </Link>
        ) : null}
      </Card>
    );
  }

  let floor: FloorView;
  try {
    floor = await apiFetch<FloorView>(`/v1/branches/${current.id}/floor`);
  } catch (err) {
    if (err instanceof ApiProblem && (err.status === 403 || err.status === 404)) notFound();
    throw err;
  }
  return (
    <FloorManager
      key={current.id}
      branches={config.branches}
      branchId={current.id}
      floor={floor}
      qrEnabled={config.modules.some((m) => m.key === 'qr_ordering')}
    />
  );
}
