import type { InsightGraphView } from '@fnb/contracts';
import { Network } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { InsightGraph } from './insight-graph';

export const metadata: Metadata = { title: 'Insights' };
export const dynamic = 'force-dynamic';

export default async function InsightsPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('insight.view')) notFound();
  const { t } = await getI18n();
  const view = await apiFetch<InsightGraphView>('/v1/insights/graph');
  return (
    <>
      <PageHeader
        title={t('insights.title')}
        description={t('insights.description')}
        icon={<Network className="size-6" aria-hidden="true" />}
      />
      <InsightGraph view={view} />
    </>
  );
}
