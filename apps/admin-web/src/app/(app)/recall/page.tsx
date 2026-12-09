import { Bell } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { uuidSchema, type RecallView } from '@fnb/contracts';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
export default async function RecallPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; after?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'recall') ||
    !config.permissions.includes('recall.manage')
  )
    notFound();
  const query = await searchParams;
  if (query.after && !uuidSchema.safeParse(query.after).success) notFound();
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  const data = await apiFetch<{ recalls: readonly RecallView[]; nextCursor: string | null }>(
    `/v1/branches/${branch.id}/recalls${query.after ? `?after=${query.after}` : ''}`,
  );
  return (
    <>
      <PageHeader
        title={t('nav.recall')}
        description={t('industry.recallHint')}
        icon={<Bell className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      <Card>
        <IndustryForm
          operation="recall"
          branchId={branch.id}
          customer
          fields={[{ name: 'dueOn', label: 'industry.dueOn', type: 'date' }]}
        />
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {data.recalls.map((recall) => (
          <Card key={recall.id}>
            <h2 className="font-semibold">
              {recall.customerName} · {recall.dueOn}
            </h2>
            {recall.appointmentId ? (
              <Link href={`/appointments?branch=${branch.id}`}>{t('industry.scheduled')}</Link>
            ) : (
              <>
                <Link
                  className="my-3 block"
                  href={`/appointments?branch=${branch.id}&customer=${recall.customerId}`}
                >
                  {t('industry.bookRecall')}
                </Link>
                <IndustryForm
                  branchId={branch.id}
                  operation="recallSchedule"
                  entityId={recall.id}
                  fields={[{ name: 'appointmentId', label: 'industry.appointmentId' }]}
                />
              </>
            )}
          </Card>
        ))}
      </div>
      {!data.recalls.length ? <p className="my-4">{t('industry.empty')}</p> : null}
      {data.nextCursor ? (
        <Link href={`/recall?branch=${branch.id}&after=${data.nextCursor}`}>
          {t('industry.nextPage')}
        </Link>
      ) : null}
      {query.after ? (
        <Link href={`/recall?branch=${branch.id}`}>{t('industry.firstPage')}</Link>
      ) : null}
    </>
  );
}
