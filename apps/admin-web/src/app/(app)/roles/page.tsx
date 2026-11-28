import type { RolesOverview } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { RolesManager } from './roles-manager';

export const metadata: Metadata = { title: 'Roles' };

export default async function RolesPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('role.manage')) notFound();
  let overview: RolesOverview;
  try {
    overview = await apiFetch<RolesOverview>('/v1/roles');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return (
    <RolesManager
      roles={overview.roles}
      grantable={overview.grantablePermissions}
      enabledModules={config.modules.map((m) => m.key)}
    />
  );
}
