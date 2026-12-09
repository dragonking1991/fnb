import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { uuidSchema, type InstallmentView, type QuoteView } from '@fnb/contracts';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
export default async function InstallmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; quote?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'installment_billing') ||
    !config.permissions.includes('installment.view')
  )
    notFound();
  const query = await searchParams;
  if (query.quote && !uuidSchema.safeParse(query.quote).success) notFound();
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  const data = query.quote
    ? await apiFetch<{ installments: readonly InstallmentView[] }>(
        `/v1/branches/${branch.id}/quotes/${query.quote}/installments`,
      )
    : null;
  const quotes =
    !query.quote && config.permissions.includes('quote.view')
      ? await apiFetch<{ quotes: readonly QuoteView[] }>(`/v1/branches/${branch.id}/quotes`)
      : null;
  return (
    <>
      <PageHeader
        title={t('nav.installment_billing')}
        description={t('industry.installmentHint')}
        icon={<Wallet className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      {quotes?.quotes
        .filter((q) => q.acceptedVersion !== null)
        .map((q) => (
          <Card key={q.id}>
            <Link href={`/installments?branch=${branch.id}&quote=${q.id}`}>
              {q.title} · {q.customerName}
            </Link>
          </Card>
        ))}
      {query.quote &&
      data?.installments.length === 0 &&
      config.permissions.includes('installment.reconcile') ? (
        <Card>
          <IndustryForm
            branchId={branch.id}
            operation="plan"
            entityId={query.quote}
            repeat={[
              { name: 'itemName', label: 'industry.name' },
              { name: 'amountVnd', label: 'industry.amountVnd', type: 'number', min: 1 },
              { name: 'dueOn', label: 'industry.dueOn', type: 'date' },
            ]}
          />
        </Card>
      ) : null}
      {!query.quote ? (
        <Link href={`/quotes?branch=${branch.id}`}>{t('industry.selectAcceptedQuote')}</Link>
      ) : null}
      <div className="mt-4 space-y-4">
        {data?.installments.map((installment) => (
          <Card key={installment.id}>
            <h2 className="font-semibold">
              {installment.name} · {installment.dueOn}
            </h2>
            <p className="my-3">
              {t('industry.received')} {installment.paidVnd.toLocaleString()} /{' '}
              {installment.amountVnd.toLocaleString()} VND
            </p>
            {installment.paidVnd < installment.amountVnd &&
            config.permissions.includes('installment.reconcile') ? (
              <IndustryForm
                branchId={branch.id}
                operation="reconcile"
                entityId={query.quote}
                subId={installment.id}
                fields={[
                  { name: 'bankTransactionId', label: 'industry.bankTransactionId' },
                  { name: 'reason', label: 'industry.reason' },
                ]}
              />
            ) : null}
          </Card>
        ))}
      </div>
    </>
  );
}
