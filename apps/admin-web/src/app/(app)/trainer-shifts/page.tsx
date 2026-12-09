import { notFound } from 'next/navigation';
import { getAppConfig } from '@/lib/server-context';
import ResourcesPage from '../resources/page';
export default async function TrainerShiftsPage(props: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const config = await getAppConfig();
  if (
    !config.modules.some((m) => m.key === 'trainer_shifts') ||
    !config.permissions.includes('trainer_shift.manage')
  )
    notFound();
  return ResourcesPage(props);
}
