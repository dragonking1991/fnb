import { ArrowLeft, SearchX } from 'lucide-react';
import Link from 'next/link';
import { getAppConfig, getI18n } from '@/lib/server-context';

export default async function NotFound() {
  const config = await getAppConfig();
  const { t } = await getI18n();
  const first = config.nav[0];
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <SearchX className="size-12 text-primary" aria-hidden="true" strokeWidth={1.5} />
      <p className="text-5xl font-bold text-primary">404</p>
      <p className="max-w-md text-sm text-fg-muted">{t('common.guidance.notFound')}</p>
      {first ? (
        <Link
          href={first.route}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-medium hover:bg-surface-muted"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('common.guidance.return')}
        </Link>
      ) : null}
    </main>
  );
}
