'use client';

import { LOCALES, type Locale } from '@fnb/contracts';
import type { ThemePreference } from '@fnb/web-kit';
import { Languages, Monitor, Moon, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setLocaleAction, setThemeAction } from '@/app/actions';
import { useI18n } from './i18n-provider';
import { cx } from './ui';

const THEME_OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
] as const;

const segment =
  'inline-flex min-h-9 min-w-9 items-center justify-center rounded-md px-2 text-xs font-semibold transition';

/** Compact theme + language switches for small screens; saved in cookies. */
export function PreferenceBar({ theme }: { theme: ThemePreference }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const chooseTheme = (value: ThemePreference) => {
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
    <div className={cx('flex shrink-0 items-center gap-1.5', pending && 'opacity-70')}>
      <div
        role="radiogroup"
        aria-label={t('common.theme.label')}
        className="inline-flex rounded-lg border border-line bg-surface p-0.5"
      >
        {THEME_OPTIONS.map(({ value, icon: IconCmp }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            aria-label={t(`common.theme.${value}`)}
            title={t(`common.theme.${value}`)}
            onClick={() => chooseTheme(value)}
            className={cx(
              segment,
              theme === value
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <IconCmp aria-hidden className="size-4" />
          </button>
        ))}
      </div>
      <div
        role="radiogroup"
        aria-label={t('common.language.label')}
        className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5"
      >
        <Languages aria-hidden className="mx-1.5 size-4 text-fg-muted" />
        {LOCALES.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            lang={value}
            aria-checked={locale === value}
            aria-label={t(`common.language.${value}`)}
            onClick={() => chooseLocale(value)}
            className={cx(
              segment,
              locale === value
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            {value.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
}
