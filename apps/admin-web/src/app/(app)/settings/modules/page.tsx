import type { IndustrySettingsView, ModuleAdminView } from '@fnb/contracts';
import type { Metadata } from 'next';
import { Icon } from '@/components/icons';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { ModuleCard } from './module-card';
import { IndustrySettings } from './industry-settings';

export const metadata: Metadata = { title: 'Modules' };

export default async function ModulesPage() {
  const { t } = await getI18n();
  const config = await getAppConfig();
  const industry = config.permissions.includes('settings.manage')
    ? await apiFetch<IndustrySettingsView>('/v1/settings/industries')
    : null;
  let modules: ModuleAdminView[];
  try {
    modules = await apiFetch<ModuleAdminView[]>('/v1/settings/modules');
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  const enabled = modules.filter((m) => m.enabled).length;
  return (
    <>
      <PageHeader
        title={t('modules.page.title')}
        icon={<Icon name="puzzle" className="size-6" />}
        description={`${t('modules.page.description')} ${t('modules.page.summary', { enabled, total: modules.length })}`}
      />
      {industry ? <IndustrySettings settings={industry} /> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((m) => (
          <ModuleCard key={m.key} module={m} />
        ))}
      </div>
    </>
  );
}
