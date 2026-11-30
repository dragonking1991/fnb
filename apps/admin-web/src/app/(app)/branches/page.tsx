import type { BranchesOverview } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { BranchesManager } from './branches-manager';

export const metadata: Metadata = { title: 'Branches' };

export default async function BranchesPage() {
  const config = await getAppConfig();
  let overview: BranchesOverview;
  try {
    overview = await apiFetch<BranchesOverview>('/v1/settings/branches');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return (
    <BranchesManager
      overview={overview}
      floorPlanLinks={config.nav.some((n) => n.route === '/tables')}
    />
  );
}
