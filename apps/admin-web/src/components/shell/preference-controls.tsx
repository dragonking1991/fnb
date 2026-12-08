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
  const ThemeIcon = THEME_OPTIONS.find((option) => option.value === theme)!.icon;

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
    <div className={cx('flex shrink-0 items-center gap-1 sm:gap-2', pending && 'opacity-70')}>
      <span className="relative inline-flex md:hidden">
        <ThemeIcon
          className="pointer-events-none absolute top-1/2 left-1/2 size-4 -translate-1/2 text-fg-muted"
          aria-hidden="true"
        />
        <select
          aria-label={t('common.theme.label')}
          title={`${t('common.theme.label')}: ${t(`common.theme.${theme}`)}`}
          value={theme}
          disabled={pending}
          onChange={(event) => {
            const option = THEME_OPTIONS.find((entry) => entry.value === event.target.value);
            if (option) chooseTheme(option.value);
          }}
          className="h-11 w-11 appearance-none rounded-md border border-line bg-surface text-transparent"
        >
          {THEME_OPTIONS.map(({ value }) => (
            <option key={value} value={value} className="bg-surface text-fg">
              {t(`common.theme.${value}`)}
            </option>
          ))}
        </select>
      </span>
      <div
        role="radiogroup"
        aria-label={t('common.theme.label')}
        className="hidden h-11 shrink-0 items-center rounded-md bg-surface ring-1 ring-line ring-inset md:inline-flex"
      >
        {THEME_OPTIONS.map(({ value, icon: IconCmp }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            title={t(`common.theme.${value}`)}
            disabled={pending}
            onClick={() => chooseTheme(value)}
            className={cx(
              'inline-flex h-full min-w-11 shrink-0 items-center justify-center gap-1.5 rounded px-2 text-xs font-medium whitespace-nowrap',
              theme === value
                ? 'bg-primary-soft text-on-primary-soft'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <IconCmp className="size-4 shrink-0" aria-hidden="true" />
            {compact ? (
              <span className="sr-only">{t(`common.theme.${value}`)}</span>
            ) : (
              <span className="hidden sm:inline">{t(`common.theme.${value}`)}</span>
            )}
          </button>
        ))}
      </div>
      <span className="relative inline-flex shrink-0 items-center">
        <Languages
          className="pointer-events-none absolute left-2 hidden size-4 text-fg-muted sm:block"
          aria-hidden="true"
        />
        <select
          aria-label={t('common.language.label')}
          title={`${t('common.language.label')}: ${t(`common.language.${locale}`)}`}
          value={locale}
          disabled={pending}
          onChange={(e) => chooseLocale(e.target.value as Locale)}
          className={cx(
            'h-11 shrink-0 rounded-md border border-line bg-surface py-0 pr-1 pl-1 text-xs font-medium text-fg sm:pl-7',
            compact ? 'w-12 sm:w-22' : 'w-auto pr-2',
          )}
        >
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {compact ? l.toUpperCase() : t(`common.language.${l}`)}
            </option>
          ))}
        </select>
      </span>
    </div>
  );
}
