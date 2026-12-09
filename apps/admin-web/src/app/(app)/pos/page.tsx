import { Store } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { posSnapshotAction } from '@/app/actions/pos';
import { PosTerminal } from '@/components/pos/pos-terminal';
import { BranchFilter } from '@/components/shared-scheduling';
import { Card, PageHeader } from '@/components/ui';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Point of sale' };

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** Counter and waiter screen in the browser, for shops without the app or a POS device. */
export default async function PosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.nav.some((n) => n.route === '/pos')) notFound();
  const { t } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === single(params.branch)) ?? config.branches[0];
  const has = (key: string) => config.permissions.includes(key as never);
  const initial = branch ? await posSnapshotAction(branch.id).catch(() => null) : null;

  return (
    <>
      <PageHeader
        title={t('webPos.title')}
        description={t('webPos.hint')}
        icon={<Store className="size-6" aria-hidden="true" />}
      />
      {config.branches.length > 1 && branch ? (
        <BranchFilter branches={config.branches} branchId={branch.id} />
      ) : null}
      {!branch ? (
        <Card className="p-6 text-sm text-fg-muted">{t('webPos.noBranch')}</Card>
      ) : (
        <PosTerminal
          key={branch.id}
          branchId={branch.id}
          userId={config.user.id}
          staffName={config.user.displayName}
          initial={initial?.ok ? initial.data : null}
          can={{
            order: has('order.create'),
            pay: has('payment.collect'),
            openShift: has('shift.open'),
            closeShift: has('shift.close'),
            voucher: has('cash_voucher.create'),
            vietqr: has('payment.collect') && config.modules.some((m) => m.key === 'vietqr'),
            move: has('table.transfer'),
            splitMerge: has('order.split_merge'),
            confirmQr:
              has('qr_ordering.confirm') && config.modules.some((m) => m.key === 'qr_ordering'),
          }}
        />
      )}
    </>
  );
}
