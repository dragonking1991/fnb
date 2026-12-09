import { LayoutGrid } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { uuidSchema, type MilestoneView, type QuoteView } from '@fnb/contracts';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; quote?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'project_milestones') ||
    !config.permissions.includes('project.manage')
  )
    notFound();
  const query = await searchParams;
  if (query.quote && !uuidSchema.safeParse(query.quote).success) notFound();
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  const data = query.quote
    ? await apiFetch<{ milestones: readonly MilestoneView[] }>(
        `/v1/branches/${branch.id}/quotes/${query.quote}/milestones`,
      )
    : null;
  const quotes =
    !query.quote && config.permissions.includes('quote.view')
      ? await apiFetch<{ quotes: readonly QuoteView[] }>(`/v1/branches/${branch.id}/quotes`)
      : null;
  return (
    <>
      <PageHeader
        title={t('nav.project_milestones')}
        description={t('industry.projectHint')}
        icon={<LayoutGrid className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      {quotes?.quotes
        .filter((q) => q.acceptedVersion !== null)
        .map((q) => (
          <Card key={q.id}>
            <Link href={`/projects?branch=${branch.id}&quote=${q.id}`}>
              {q.title} · {q.customerName}
            </Link>
          </Card>
        ))}
      {query.quote ? (
        <Card>
          <IndustryForm
            branchId={branch.id}
            operation="milestone"
            entityId={query.quote}
            fields={[
              { name: 'name', label: 'industry.name' },
              { name: 'dueOn', label: 'industry.dueOn', type: 'date' },
            ]}
          />
        </Card>
      ) : (
        <Link href={`/quotes?branch=${branch.id}`}>{t('industry.selectAcceptedQuote')}</Link>
      )}
      <div className="mt-4 space-y-4">
        {data?.milestones.map((milestone) => (
          <Card key={`${milestone.id}-${milestone.version}`}>
            <h2 className="font-semibold">
              {milestone.name} · {milestone.dueOn}
            </h2>
            {milestone.done ? (
              <p>{t('industry.completed')}</p>
            ) : (
              <IndustryForm
                branchId={branch.id}
                operation="complete"
                entityId={query.quote}
                subId={milestone.id}
                button="industry.complete"
                fields={[
                  {
                    name: 'version',
                    label: 'industry.version',
                    type: 'number',
                    value: milestone.version,
                    min: milestone.version,
                    max: milestone.version,
                  },
                ]}
              />
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
