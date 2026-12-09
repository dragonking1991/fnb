import { ChefHat } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KitchenBoard } from '@/components/pos/kitchen-board';
import { BranchFilter } from '@/components/shared-scheduling';
import { Card, PageHeader } from '@/components/ui';
import { getAppConfig, getI18n } from '@/lib/server-context';

export const metadata: Metadata = { title: 'Kitchen' };

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** Kitchen display in a browser (TV, laptop or tablet in the kitchen). */
export default async function KitchenPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const config = await getAppConfig();
  if (!config.nav.some((n) => n.route === '/kitchen')) notFound();
  const { t } = await getI18n();
  const params = await searchParams;
  const branch = config.branches.find((b) => b.id === single(params.branch)) ?? config.branches[0];

  return (
    <>
      <PageHeader
        title={t('webPos.kitchenTitle')}
        description={t('webPos.kitchenHint')}
        icon={<ChefHat className="size-6" aria-hidden="true" />}
      />
      {config.branches.length > 1 && branch ? (
        <BranchFilter branches={config.branches} branchId={branch.id} />
      ) : null}
      {!branch ? (
        <Card className="p-6 text-sm text-fg-muted">{t('webPos.noBranch')}</Card>
      ) : (
        <KitchenBoard
          key={branch.id}
          branchId={branch.id}
          userId={config.user.id}
          staffName={config.user.displayName}
          canUpdate={config.permissions.includes('kitchen.update_status')}
        />
      )}
    </>
  );
}
