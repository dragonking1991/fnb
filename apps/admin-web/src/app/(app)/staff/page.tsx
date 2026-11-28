import type { RolesOverview, StaffMemberView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { StaffManager } from './staff-manager';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage() {
  const config = await getAppConfig();
  let staff: StaffMemberView[];
  let overview: RolesOverview;
  try {
    [staff, overview] = await Promise.all([
      apiFetch<StaffMemberView[]>('/v1/staff'),
      apiFetch<RolesOverview>('/v1/roles'),
    ]);
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return <StaffManager staff={staff} roles={overview.roles} branches={config.branches} />;
}
