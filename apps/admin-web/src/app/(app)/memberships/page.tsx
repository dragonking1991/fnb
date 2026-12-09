import { BookOpen } from 'lucide-react';
import { notFound } from 'next/navigation';
import { uuidSchema, type MembershipList } from '@fnb/contracts';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader, Badge } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
export default async function MembershipsPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; after?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'memberships') ||
    !config.permissions.includes('membership.view')
  )
    notFound();
  const query = await searchParams;
  if (query.after && !uuidSchema.safeParse(query.after).success) notFound();
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  const data = await apiFetch<MembershipList>(
    `/v1/branches/${branch.id}/memberships${query.after ? `?after=${encodeURIComponent(query.after)}` : ''}`,
  );
  return (
    <>
      <PageHeader
        title={t('nav.memberships')}
        description={t('industry.membershipHint')}
        icon={<BookOpen className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      {config.permissions.includes('membership.sell') ? (
        <Card>
          <IndustryForm
            branchId={branch.id}
            operation="sell"
            customer
            fields={[
              { name: 'name', label: 'industry.name' },
              { name: 'priceVnd', label: 'industry.priceVnd', type: 'number', min: 1 },
              {
                name: 'kind',
                label: 'industry.kind',
                options: [
                  { value: 'sessions', label: 'industry.sessions' },
                  { value: 'time', label: 'industry.time' },
                ],
              },
              {
                name: 'sessions',
                label: 'industry.sessions',
                type: 'number',
                min: 1,
                max: 1000,
                optional: true,
              },
              { name: 'startsOn', label: 'industry.startsOn', type: 'date' },
              { name: 'endsOn', label: 'industry.endsOn', type: 'date' },
            ]}
          />
        </Card>
      ) : null}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {data.memberships.map((m) => (
          <Card key={m.id}>
            <h2 className="font-semibold">
              {m.name} · {m.customerName}
            </h2>
            <Badge>{t(`industry.${m.status}`)}</Badge>
            <p className="my-3 text-sm">
              {m.startsOn} — {m.endsOn} · {m.remaining ?? t('industry.unlimited')} ·{' '}
              {m.priceVnd.toLocaleString()} VND
            </p>
            {config.permissions.includes('membership.freeze') &&
            ['active', 'not_started'].includes(m.status) ? (
              <details>
                <summary className="cursor-pointer">{t('industry.freeze')}</summary>
                <IndustryForm
                  branchId={branch.id}
                  operation="freeze"
                  entityId={m.id}
                  fields={[
                    {
                      name: 'version',
                      label: 'industry.version',
                      type: 'number',
                      value: m.version,
                      min: m.version,
                      max: m.version,
                    },
                    { name: 'startsOn', label: 'industry.startsOn', type: 'date' },
                    { name: 'endsOn', label: 'industry.endsOn', type: 'date' },
                    { name: 'reason', label: 'industry.reason' },
                  ]}
                />
              </details>
            ) : null}
          </Card>
        ))}
      </div>
      {!data.memberships.length ? <p className="my-4">{t('industry.empty')}</p> : null}
      {query.after ? (
        <Link className="mr-4" href={`/memberships?branch=${branch.id}`}>
          {t('industry.firstPage')}
        </Link>
      ) : null}
      {data.nextCursor ? (
        <Link href={`/memberships?branch=${branch.id}&after=${data.nextCursor}`}>
          {t('industry.nextPage')}
        </Link>
      ) : null}
    </>
  );
}
