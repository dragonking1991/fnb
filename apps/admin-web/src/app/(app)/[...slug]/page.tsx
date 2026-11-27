import { getModule } from '@fnb/contracts';
import { Sparkles } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icons';
import { Card } from '@/components/ui';
import { getAppConfig, getI18n } from '@/lib/server-context';

/**
 * Every navigation entry of an enabled module resolves to a page. Screens
 * that are not built yet show a clear "coming soon" state instead of a 404,
 * while unknown or unauthorised routes still 404.
 */
export default async function ModulePlaceholderPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const route = `/${(await params).slug.join('/')}`;
  const config = await getAppConfig();
  const entry = config.nav.find((n) => n.route === route);
  if (!entry) notFound();
  const { t } = await getI18n();
  const mod = getModule(entry.moduleKey);
  return (
    <Card className="mx-auto mt-10 max-w-xl text-center">
      <span className="mx-auto mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
        <Icon name={entry.icon} className="size-8" />
      </span>
      <h1 className="text-xl font-bold text-fg">{t(entry.labelKey)}</h1>
      <p className="mt-1 text-sm text-fg-muted">{t(mod.descriptionKey)}</p>
      <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-on-warning-soft">
        <Sparkles className="size-4" aria-hidden="true" />
        {t('common.comingSoon.title')}
      </p>
      <p className="mt-3 text-sm text-fg-muted">{t('common.comingSoon.description')}</p>
    </Card>
  );
}
