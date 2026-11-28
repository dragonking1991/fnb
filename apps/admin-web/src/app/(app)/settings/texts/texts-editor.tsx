'use client';

import type { Locale, TextEntryView } from '@fnb/contracts';
import { placeholdersOf } from '@fnb/i18n';
import { CircleAlert, CircleCheck, Lock, Save, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { saveTextsAction } from '@/app/actions/settings';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Input, cx } from '@/components/ui';

export function TextsEditor({
  locale,
  entries,
}: {
  locale: Locale;
  entries: readonly TextEntryView[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const dirtyKeys = Object.keys(draft).filter(
    (k) => (draft[k] ?? '') !== (entries.find((e) => e.key === k)?.override ?? ''),
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (!onlyCustom || e.override !== null || draft[e.key]) &&
        (!q || [e.key, e.defaultValue, e.override ?? ''].some((v) => v.toLowerCase().includes(q))),
    );
  }, [entries, query, onlyCustom, draft]);

  const save = () =>
    startTransition(async () => {
      setErrors({});
      setSaved(null);
      const payload = {
        locale,
        entries: dirtyKeys.map((key) => ({ key, value: draft[key]?.trim() ? draft[key] : null })),
      };
      const result = await saveTextsAction(payload);
      if (result.ok) {
        setSaved(dirtyKeys.length);
        setDraft({});
        router.refresh();
        return;
      }
      const map: Record<string, string> = {};
      for (const f of result.fields ?? []) {
        const index = Number(/^entries\.(\d+)/.exec(f.path)?.[1]);
        const key = payload.entries[index]?.key;
        if (key) map[key] = t(`errors.${f.message}`);
      }
      if (Object.keys(map).length === 0) map['*'] = t(`errors.${result.code}`);
      setErrors(map);
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-3 left-3 size-5 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('settings.texts.searchPlaceholder')}
            aria-label={t('common.actions.search')}
            className="pl-10"
          />
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={onlyCustom}
            onChange={(e) => setOnlyCustom(e.target.checked)}
            className="size-4 accent-primary"
          />
          {t('settings.texts.onlyCustom')}
        </label>
        <Button onClick={save} disabled={pending || dirtyKeys.length === 0}>
          <Save className="size-4" aria-hidden="true" />
          {pending ? t('common.states.saving') : t('common.actions.save')}
          {dirtyKeys.length > 0 ? (
            <span className="rounded bg-on-primary/20 px-1.5 text-xs">{dirtyKeys.length}</span>
          ) : null}
        </Button>
      </div>

      {saved !== null ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-md bg-success-soft p-3 text-sm text-on-success-soft"
        >
          <CircleCheck className="size-4" aria-hidden="true" />
          {t('settings.texts.saved', { count: saved })}
        </p>
      ) : null}
      {errors['*'] ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-md bg-danger-soft p-3 text-sm text-on-danger-soft"
        >
          <CircleAlert className="size-4" aria-hidden="true" />
          {errors['*']}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.4fr)] gap-4 border-b border-line bg-surface-muted px-4 py-2 text-xs font-semibold tracking-wide text-fg-muted uppercase md:grid">
          <span>{t('settings.texts.key')}</span>
          <span>{t('settings.texts.default')}</span>
          <span>{t('settings.texts.custom')}</span>
        </div>
        {visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-fg-muted">{t('settings.texts.noResults')}</p>
        ) : null}
        <ul className="divide-y divide-line">
          {visible.slice(0, 300).map((entry) => {
            const value = draft[entry.key] ?? entry.override ?? '';
            const placeholders = placeholdersOf(entry.defaultValue);
            const id = `text-${entry.key}`;
            return (
              <li
                key={entry.key}
                className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.4fr)] md:items-center md:gap-4"
              >
                <label htmlFor={id} className="font-mono text-xs break-all text-fg-muted">
                  {entry.key}
                </label>
                <p className="text-sm text-fg">{entry.defaultValue}</p>
                <div>
                  {entry.locked ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral" icon={<Lock className="size-3" aria-hidden="true" />}>
                        {t(
                          entry.lockReason === 'owner_only'
                            ? 'settings.texts.ownerOnly'
                            : 'settings.texts.locked',
                        )}
                      </Badge>
                      {entry.override ? (
                        <span className="text-sm text-fg">{entry.override}</span>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <Input
                        id={id}
                        value={value}
                        maxLength={200}
                        placeholder={entry.defaultValue}
                        onChange={(e) => setDraft((d) => ({ ...d, [entry.key]: e.target.value }))}
                        aria-invalid={Boolean(errors[entry.key])}
                        className={cx(errors[entry.key] && 'border-danger')}
                      />
                      {errors[entry.key] ? (
                        <p role="alert" className="mt-1 text-xs text-danger">
                          {errors[entry.key]}
                        </p>
                      ) : placeholders.length > 0 ? (
                        <p className="mt-1 text-xs text-fg-muted">
                          {t('settings.texts.placeholdersHint', {
                            placeholders: placeholders.map((p) => `{${p}}`).join(' '),
                          })}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
