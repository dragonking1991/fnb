'use client';

import { pluralKey } from '@fnb/web-kit';
import { ArrowUpDown, Check, Info, Search, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button, Input, Switch, cx } from '@/components/ui';

/** Search box with a magnifier; the placeholder says what it finds. */
export function SearchBox({
  value,
  onChange,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="relative sm:max-w-sm sm:flex-1">
      <Search
        className="pointer-events-none absolute top-3 left-3 size-5 text-fg-muted"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={t('common.actions.search')}
        className="pl-10"
      />
    </div>
  );
}

/** Search, counts, the "show hidden" switch and the way into arranging. */
export function MenuToolbar({
  query,
  onQuery,
  placeholder,
  stats,
  hiddenCount,
  showHidden,
  onShowHidden,
  arranging,
  canArrange,
  onArrange,
}: {
  query: string;
  onQuery: (next: string) => void;
  placeholder: string;
  /** Short counts shown as chips ("12 items on the menu"). */
  stats: readonly string[];
  hiddenCount: number;
  showHidden: boolean;
  onShowHidden: (next: boolean) => void;
  arranging: boolean;
  canArrange: boolean;
  onArrange: () => void;
}) {
  const { t, locale } = useI18n();
  const hiddenLabel = t(pluralKey(locale, 'menu.showHidden', hiddenCount), { count: hiddenCount });
  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-1">
        <SearchBox
          value={query}
          onChange={onQuery}
          placeholder={placeholder}
          disabled={arranging}
        />
        <ul className="flex flex-wrap gap-2 text-xs font-medium text-fg-muted">
          {stats.map((text) => (
            <li key={text} className="rounded-full bg-surface-muted px-2.5 py-1">
              {text}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {hiddenCount > 0 ? (
          <div className="flex items-center gap-2 text-sm text-fg">
            <Switch checked={showHidden} onChange={onShowHidden} label={hiddenLabel} />
            <span aria-hidden="true">{hiddenLabel}</span>
          </div>
        ) : null}
        {canArrange && !arranging ? (
          <Button variant="secondary" className="min-h-9 px-3" onClick={onArrange}>
            <ArrowUpDown className="size-4" aria-hidden="true" />
            {t('menu.arrange.start')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Sticky bar while arranging: how it works, then cancel or save. */
export function ArrangeBar({
  saving,
  onCancel,
  onSave,
}: {
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="sticky top-16 z-10 mb-4 flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary-soft p-3 text-on-primary-soft shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-sm">
        <ArrowUpDown className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('menu.arrange.hint')}
      </p>
      <div className="flex shrink-0 gap-2">
        <Button variant="secondary" className="min-h-9 px-3" onClick={onCancel} disabled={saving}>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button className="min-h-9 px-3" onClick={onSave} disabled={saving}>
          <Check className="size-4" aria-hidden="true" />
          {saving ? t('common.states.saving') : t('menu.arrange.save')}
        </Button>
      </div>
    </div>
  );
}

/** Outcome of the last change on the page. */
export function MenuNotices({ notice, error }: { notice: string | null; error: string | null }) {
  return (
    <>
      {notice ? (
        <div className="mb-4">
          <Notice tone="success">{notice}</Notice>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}
    </>
  );
}

/** Explanation strip: what this user may do here, or a limit that was reached. */
export function Note({ tone, children }: { tone: 'info' | 'warning'; children: ReactNode }) {
  const NoteIcon = tone === 'info' ? Info : TriangleAlert;
  return (
    <p
      className={cx(
        'mb-4 flex items-start gap-2 rounded-md p-3 text-sm',
        tone === 'info' ? 'bg-info-soft text-on-info-soft' : 'bg-warning-soft text-on-warning-soft',
      )}
    >
      <NoteIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}

/** Nothing listed (no results, everything hidden). */
export function EmptyList({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-line-strong/50 bg-surface px-6 py-10 text-center text-sm text-fg-muted">
      {children}
    </p>
  );
}
