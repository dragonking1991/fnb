import type { PayoutAccountView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { PayoutAccountsManager } from './payout-accounts-manager';

export const metadata: Metadata = { title: 'Payout accounts' };

export default async function PayoutAccountsPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('payout_account.manage')) notFound();
  let accounts: PayoutAccountView[];
  try {
    accounts = await apiFetch<PayoutAccountView[]>('/v1/payout-accounts');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return <PayoutAccountsManager accounts={accounts} />;
}
