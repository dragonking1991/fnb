import { LOCALES, type Locale, type TextEntryView } from '@fnb/contracts';
import { resolveLocale } from '@fnb/web-kit';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/icons';
import { PageHeader, cx } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/server-context';
import { TextsEditor } from './texts-editor';

export const metadata: Metadata = { title: 'Texts' };

export default async function TextsPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>;
}) {
  const { locale: uiLocale, t } = await getI18n();
  const editing: Locale = resolveLocale((await searchParams).locale ?? uiLocale);
  let entries: TextEntryView[];
  try {
    entries = await apiFetch<TextEntryView[]>(`/v1/settings/texts?locale=${editing}`);
  } catch (err) {
    if (err instanceof ApiProblem && err.status === 403) notFound();
    throw err;
  }
  return (
    <>
      <PageHeader
        title={t('settings.texts.title')}
        description={t('settings.texts.description')}
        icon={<Icon name="languages" className="size-6" />}
      />
      <nav
        aria-label={t('settings.texts.editingLocale')}
        className="mb-4 inline-flex rounded-md border border-line bg-surface p-1"
      >
        {LOCALES.map((l) => (
          <Link
            key={l}
            href={`/settings/texts?locale=${l}`}
            aria-current={l === editing ? 'page' : undefined}
            className={cx(
              'min-h-9 rounded px-4 py-2 text-sm font-medium',
              l === editing ? 'bg-primary text-on-primary' : 'text-fg-muted hover:text-fg',
            )}
          >
            {t(`common.language.${l}`)}
          </Link>
        ))}
      </nav>
      <TextsEditor key={editing} locale={editing} entries={entries} />
    </>
  );
}
