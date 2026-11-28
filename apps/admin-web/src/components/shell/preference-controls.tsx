'use client';

import { LOCALES, type Locale } from '@fnb/contracts';
import { Languages, Monitor, Moon, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setLocaleAction, setThemeAction } from '@/app/actions/preferences';
import { useI18n } from '@/components/i18n-provider';
import { cx } from '@/components/ui';

type Theme = 'light' | 'dark' | 'system';
const THEME_OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
] as const;

/** Theme + language switches; applied instantly, persisted in cookies by server actions. */
export function PreferenceControls({
  theme,
  compact = false,
}: {
  theme: Theme;
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const chooseTheme = (value: Theme) => {
    document.documentElement.setAttribute('data-theme', value);
    startTransition(async () => {
      await setThemeAction(value);
      router.refresh();
    });
  };
  const chooseLocale = (value: Locale) =>
    startTransition(async () => {
      await setLocaleAction(value);
      router.refresh();
    });

  return (
    <div className={cx('flex items-center gap-2', pending && 'opacity-70')}>
      <div
        role="radiogroup"
        aria-label={t('common.theme.label')}
        className="inline-flex rounded-md border border-line bg-surface p-0.5"
      >
        {THEME_OPTIONS.map(({ value, icon: IconCmp }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            title={t(`common.theme.${value}`)}
            onClick={() => chooseTheme(value)}
            className={cx(
              'inline-flex min-h-9 items-center gap-1.5 rounded px-2 text-xs font-medium',
              theme === value
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <IconCmp className="size-4" aria-hidden="true" />
            {compact ? (
              <span className="sr-only">{t(`common.theme.${value}`)}</span>
            ) : (
              <span className="hidden sm:inline">{t(`common.theme.${value}`)}</span>
            )}
          </button>
        ))}
      </div>
      <label className="sr-only" htmlFor="locale-select">
        {t('common.language.label')}
      </label>
      <span className="relative inline-flex items-center">
        <Languages
          className="pointer-events-none absolute left-2 size-4 text-fg-muted"
          aria-hidden="true"
        />
        <select
          id="locale-select"
          value={locale}
          onChange={(e) => chooseLocale(e.target.value as Locale)}
          className="min-h-9 rounded-md border border-line bg-surface py-0 pr-2 pl-7 text-xs font-medium text-fg"
        >
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {t(`common.language.${l}`)}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}
