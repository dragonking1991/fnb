import {
  treatmentPackageListQuerySchema,
  uuidSchema,
  type PermissionKey,
  type TreatmentPackageList,
  type TreatmentPackageRefundList,
} from '@fnb/contracts';
import { BookOpen, Search } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Button, Card, Field, Select, PageHeader, buttonClasses } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { PackageSaleForm } from './sale-form';
import { RefundRequestForm, RefundDecision } from './refund-form';

export default async function TreatmentPackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  const can = (permission: PermissionKey) => config.permissions.includes(permission);
  if (
    !config.modules.some((module) => module.key === 'treatment_packages') ||
    !can('treatment_package.view')
  )
    notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branch =
    config.branches.find((item) => item.id === params.branch) ?? config.branches[0] ?? undefined;
  const query = treatmentPackageListQuerySchema.safeParse({ after: params.after });
  if (!query.success) notFound();
  const after = query.data.after;
  const refundQuery = treatmentPackageListQuerySchema.safeParse({ after: params.refundAfter });
  if (!refundQuery.success) notFound();
  const appointment = uuidSchema.safeParse(params.appointmentId);
  const [list, refunds] = branch
    ? await Promise.all([
        apiFetch<TreatmentPackageList>(
          `/v1/branches/${branch.id}/treatment-packages${after ? `?after=${after}` : ''}`,
        ),
        apiFetch<TreatmentPackageRefundList>(
          `/v1/branches/${branch.id}/treatment-packages/refunds${refundQuery.data.after ? `?after=${refundQuery.data.after}` : ''}`,
        ),
      ])
    : [null, null];
  const money = (value: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);

  return (
    <>
      <PageHeader
        title={t('treatmentPackages.title')}
        description={t('treatmentPackages.hint')}
        icon={<BookOpen className="size-6" aria-hidden="true" />}
      />
      {branch ? (
        <form className="mb-5 flex flex-wrap items-end gap-3">
          <Field htmlFor="treatment-branch" label={t('common.labels.branch')}>
            <Select id="treatment-branch" name="branch" defaultValue={branch.id}>
              {config.branches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="secondary">
            <Search className="size-4" aria-hidden="true" />
            {t('sharedScheduling.apply')}
          </Button>
        </form>
      ) : null}
      {branch && can('treatment_package.sell') ? (
        <Card className="mb-5">
          <h2 className="mb-3 text-lg font-semibold">{t('treatmentPackages.sell')}</h2>
          {can('customer.view') ? (
            <PackageSaleForm key={branch.id} branchId={branch.id} />
          ) : (
            <p>{t('treatmentPackages.customerPermission')}</p>
          )}
        </Card>
      ) : null}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('treatmentPackages.packages')}</h2>
        {list?.packages.length ? (
          <ul className="space-y-3">
            {list.packages.map((item) => (
              <li key={item.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{item.name}</h3>
                    <p className="text-sm text-fg-muted">
                      {item.customerName} · {item.sessionsRemaining}/{item.sessions}{' '}
                      {t('treatmentPackages.sessions')} · {money(item.priceVnd)}
                    </p>
                    {item.expiresOn ? (
                      <p className="text-xs text-fg-muted">
                        {t('treatmentPackages.expiresOn')}: {item.expiresOn}
                      </p>
                    ) : null}
                  </div>
                  <Badge tone={item.status === 'active' ? 'success' : 'neutral'}>
                    {t(`treatmentPackages.status.${item.status}`)}
                  </Badge>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <Card>{t('treatmentPackages.empty')}</Card>
        )}
      </section>
      {branch ? (
        <section className="mt-5 space-y-3">
          <h2 className="text-lg font-semibold">{t('treatmentPackages.refunds')}</h2>
          <p className="text-sm text-fg-muted">{t('treatmentPackages.refundHint')}</p>
          {can('treatment_package.refund_request') ? (
            <Card>
              <RefundRequestForm
                key={`${branch.id}:${appointment.data ?? ''}`}
                branchId={branch.id}
                appointmentId={appointment.success ? appointment.data : undefined}
              />
            </Card>
          ) : null}
          {refunds?.refunds.map((refund) => (
            <Card key={refund.id} className="space-y-2">
              <h3 className="font-semibold">
                {refund.packageName} · {refund.customerName}
              </h3>
              <p className="text-sm">{refund.reason}</p>
              <Badge>{t(`cashbook.status.${refund.status}`)}</Badge>
              {can('treatment_package.refund_approve') &&
              refund.status === 'pending' &&
              refund.requestedBy !== config.user.id ? (
                <RefundDecision branchId={branch.id} refundId={refund.id} />
              ) : null}
            </Card>
          ))}
          {refunds?.nextCursor ? (
            <Link
              className={buttonClasses('secondary')}
              href={`/treatment-packages?branch=${branch.id}&refundAfter=${refunds.nextCursor}${after ? `&after=${after}` : ''}`}
            >
              {t('sharedScheduling.nextPage')}
            </Link>
          ) : null}
        </section>
      ) : null}
      {branch ? (
        <div className="mt-4 flex gap-3">
          <Link className={buttonClasses('ghost')} href={`/treatment-packages?branch=${branch.id}`}>
            {t('sharedScheduling.firstPage')}
          </Link>
          {list?.nextCursor ? (
            <Link
              className={buttonClasses('secondary')}
              href={`/treatment-packages?branch=${branch.id}&after=${list.nextCursor}`}
            >
              {t('sharedScheduling.nextPage')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
