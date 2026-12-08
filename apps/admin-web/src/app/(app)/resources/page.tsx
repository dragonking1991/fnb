import type { ResourceList } from '@fnb/contracts';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { ResourcesManager } from './resources-manager';

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'appointments') ||
    !config.permissions.includes('resource.view')
  )
    notFound();
  const { branch } = await searchParams;
  const current = config.branches.find((item) => item.id === branch) ?? config.branches[0];
  if (!current) {
    const { t } = await getI18n();
    return <p>{t('sharedScheduling.noBranch')}</p>;
  }
  let data: ResourceList;
  try {
    data = await apiFetch<ResourceList>(`/v1/branches/${current.id}/resources`);
  } catch (error) {
    if (error instanceof ApiProblem && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  }
  return (
    <ResourcesManager
      key={current.id}
      data={data}
      branchId={current.id}
      branches={config.branches}
      canManage={config.permissions.includes('resource.manage')}
    />
  );
}
