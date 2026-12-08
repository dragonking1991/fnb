import type { MomoSettingsView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { MomoManager } from './momo-manager';

export const metadata: Metadata = { title: 'MoMo wallet' };

export default async function MomoSettingsPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('momo.manage') || !config.modules.some((m) => m.key === 'momo'))
    notFound();
  let settings: MomoSettingsView;
  try {
    settings = await apiFetch<MomoSettingsView>('/v1/payments/momo');
  } catch (err) {
    if (err instanceof ApiProblem && (err.status === 403 || err.status === 404)) notFound();
    throw err;
  }
  return <MomoManager settings={settings} />;
}
