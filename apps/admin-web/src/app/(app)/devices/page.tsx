import type { DeviceView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig } from '@/lib/server-context';
import { DevicesManager } from './devices-manager';

export const metadata: Metadata = { title: 'Devices' };

export default async function DevicesPage() {
  const config = await getAppConfig();
  if (!config.permissions.includes('device.manage')) notFound();
  let devices: DeviceView[];
  try {
    devices = await apiFetch<DeviceView[]>('/v1/devices');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return <DevicesManager devices={devices} branches={config.branches} />;
}
