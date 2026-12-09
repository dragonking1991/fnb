import { FileText } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { uuidSchema, type QuoteView } from '@fnb/contracts';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { Card, PageHeader, Badge } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { IndustryForm } from '@/components/industry-form';
const itemFields = [
  { name: 'itemName', label: 'industry.name' },
  { name: 'quantity', label: 'industry.quantity', type: 'number', min: 1 },
  { name: 'unitPriceVnd', label: 'industry.priceVnd', type: 'number', min: 1 },
] as const;
export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; after?: string }>;
}) {
  const config = await getAppConfig();
  if (!config.modules.some((m) => m.key === 'quotes') || !config.permissions.includes('quote.view'))
    notFound();
  const query = await searchParams;
  if (query.after && !uuidSchema.safeParse(query.after).success) notFound();
  const branch = config.branches.find((b) => b.id === query.branch) ?? config.branches[0];
  const { t } = await getI18n();
  if (!branch) return <p>{t('sharedScheduling.noBranch')}</p>;
  const data = await apiFetch<{ quotes: readonly QuoteView[]; nextCursor: string | null }>(
    `/v1/branches/${branch.id}/quotes${query.after ? `?after=${query.after}` : ''}`,
  );
  return (
    <>
      <PageHeader
        title={t('nav.quotes')}
        description={t('industry.quoteHint')}
        icon={<FileText className="size-6" />}
      />
      <BranchFilter branches={config.branches} branchId={branch.id} />
      {config.permissions.includes('quote.manage') ? (
        <Card>
          <IndustryForm
            operation="quote"
            branchId={branch.id}
            customer
            fields={[{ name: 'title', label: 'industry.title' }]}
            repeat={itemFields}
          />
        </Card>
      ) : null}
      <div className="mt-4 space-y-4">
        {data.quotes.map((quote) => (
          <Card key={`${quote.id}-${quote.version}`}>
            <h2 className="font-semibold">
              {quote.title} · {quote.customerName}
            </h2>
            <Badge>
              {t(quote.acceptedVersion !== null ? 'industry.accepted' : 'industry.draft')}
            </Badge>
            <p className="my-3">
              {t('industry.version')} {quote.version} · {quote.totalVnd.toLocaleString()} VND
            </p>
            <ul className="mb-3 text-sm">
              {quote.items.map((item, index) => (
                <li key={index}>
                  {item.name} × {item.quantity} · {item.unitPriceVnd.toLocaleString()} VND
                </li>
              ))}
            </ul>
            {quote.acceptedVersion === null && config.permissions.includes('quote.manage') ? (
              <>
                <details>
                  <summary className="cursor-pointer">{t('industry.revise')}</summary>
                  <IndustryForm
                    branchId={branch.id}
                    operation="revise"
                    entityId={quote.id}
                    fields={[
                      {
                        name: 'version',
                        label: 'industry.version',
                        type: 'number',
                        value: quote.version,
                        min: quote.version,
                        max: quote.version,
                      },
                      { name: 'customerId', label: 'industry.customerId', value: quote.customerId },
                      { name: 'title', label: 'industry.title', value: quote.title },
                    ]}
                    repeat={itemFields}
                    initialItems={quote.items.map((item) => ({
                      itemName: item.name,
                      quantity: item.quantity,
                      unitPriceVnd: item.unitPriceVnd,
                    }))}
                  />
                </details>
                <details className="mt-3">
                  <summary className="cursor-pointer">{t('industry.customerLink')}</summary>
                  <IndustryForm
                    branchId={branch.id}
                    operation="publish"
                    entityId={quote.id}
                    button="industry.issueLink"
                    fields={[
                      {
                        name: 'version',
                        label: 'industry.version',
                        type: 'number',
                        value: quote.version,
                        min: quote.version,
                        max: quote.version,
                      },
                      {
                        name: 'validDays',
                        label: 'industry.validDays',
                        type: 'number',
                        value: 7,
                        min: 1,
                        max: 30,
                      },
                    ]}
                  />
                </details>
              </>
            ) : null}
            {quote.acceptedVersion !== null ? (
              <div className="mt-3 flex gap-4">
                {config.permissions.includes('project.manage') ? (
                  <Link href={`/projects?branch=${branch.id}&quote=${quote.id}`}>
                    {t('nav.project_milestones')}
                  </Link>
                ) : null}
                {config.permissions.includes('installment.view') ? (
                  <Link href={`/installments?branch=${branch.id}&quote=${quote.id}`}>
                    {t('nav.installment_billing')}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </Card>
        ))}
      </div>
      {!data.quotes.length ? <p className="my-4">{t('industry.empty')}</p> : null}
      {data.nextCursor ? (
        <Link href={`/quotes?branch=${branch.id}&after=${data.nextCursor}`}>
          {t('industry.nextPage')}
        </Link>
      ) : null}
      {query.after ? (
        <Link href={`/quotes?branch=${branch.id}`}>{t('industry.firstPage')}</Link>
      ) : null}
    </>
  );
}
