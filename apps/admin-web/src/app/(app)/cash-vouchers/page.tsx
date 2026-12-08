import type { CashVoucherList } from '@fnb/contracts';
import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, PageHeader } from '@/components/ui';
import { BranchFilter } from '@/components/shared-scheduling';
import { apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { VoucherDecision } from './voucher-decision';

export default async function CashVouchersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.permissions.includes('cash_voucher.approve')) notFound();
  const { t, locale } = await getI18n();
  const params = await searchParams;
  const branchId = typeof params.branch === 'string' ? params.branch : config.branches[0]?.id;
  const branch = config.branches.find((item) => item.id === branchId);
  const after = typeof params.after === 'string' ? params.after : undefined;
  const data = branch
    ? await apiFetch<CashVoucherList>(
        `/v1/branches/${branch.id}/cash-vouchers${after ? `?after=${encodeURIComponent(after)}` : ''}`,
      )
    : null;
  return (
    <>
      <PageHeader
        title={t('cashVouchers.title')}
        description={t('cashVouchers.hint')}
        icon={<Wallet className="size-6" />}
      />
      {branch ? <BranchFilter branches={config.branches} branchId={branch.id} /> : null}
      {!data?.vouchers.length ? (
        <Card>{t('common.states.empty')}</Card>
      ) : (
        data.vouchers.map((voucher) => (
          <Card key={voucher.id} className="mb-3">
            <h2 className="font-semibold">
              {t(`cashVouchers.${voucher.kind}`)} ·{' '}
              {new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(
                voucher.amountVnd,
              )}
            </h2>
            <p>{voucher.reason}</p>
            <p>{voucher.category}</p>
            <p className="text-sm text-fg-muted">
              {t(`cashVouchers.${voucher.status}`)} · {voucher.createdAt}
            </p>
            {voucher.status === 'pending' && voucher.createdBy !== config.user.id ? (
              <VoucherDecision branchId={voucher.branchId} voucherId={voucher.id} />
            ) : null}
          </Card>
        ))
      )}
      {branch && after ? (
        <Link
          className="inline-flex min-h-11 items-center px-3"
          href={`/cash-vouchers?branch=${branch.id}`}
        >
          {t('sharedScheduling.firstPage')}
        </Link>
      ) : null}
      {branch && data?.nextCursor ? (
        <Link
          className="inline-flex min-h-11 items-center px-3"
          href={`/cash-vouchers?branch=${branch.id}&after=${data.nextCursor}`}
        >
          {t('sharedScheduling.nextPage')}
        </Link>
      ) : null}
    </>
  );
}
