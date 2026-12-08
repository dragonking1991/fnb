'use client';

import type { ModuleAdminView, ModuleKey } from '@fnb/contracts';
import { getModule } from '@fnb/contracts';
import { CircleAlert, CircleCheck, Lock, SlidersHorizontal } from 'lucide-react';
import { useOptimistic, useState, useTransition } from 'react';
import {
  setModuleOptionAction,
  toggleModuleAction,
  type ActionResult,
} from '@/app/actions/settings';
import { Icon } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Switch, cx } from '@/components/ui';
import { MODULE_SWITCHES } from '@/lib/module-switches';
import { QuickNotesEditor } from './quick-notes-editor';

export function ModuleCard({ module: m }: { module: ModuleAdminView }) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [enabled, setOptimistic] = useOptimistic(m.enabled);
  const [settings, setOptimisticOption] = useOptimistic(
    m.settings,
    (current, change: { name: string; value: boolean }) => ({
      ...current,
      [change.name]: change.value,
    }),
  );
  const [error, setError] = useState<Extract<ActionResult, { ok: false }> | null>(null);
  const [optionSaved, setOptionSaved] = useState(false);
  const names = (keys: readonly ModuleKey[]) =>
    keys.map((k) => t(getModule(k).labelKey)).join(', ');
  const active = enabled && m.entitled;
  const options = (MODULE_SWITCHES[m.key] ?? []).filter(
    (name) => typeof m.settings[name] === 'boolean',
  );

  const toggle = (next: boolean) => {
    setError(null);
    setOptionSaved(false);
    startTransition(async () => {
      setOptimistic(next);
      const result = await toggleModuleAction(m.key, next);
      if (!result.ok) setError(result);
    });
  };

  const setOption = (name: string, value: boolean) => {
    setError(null);
    setOptionSaved(false);
    startTransition(async () => {
      setOptimisticOption({ name, value });
      const result = await setModuleOptionAction(m.key, name, value);
      if (result.ok) setOptionSaved(true);
      else setError(result);
    });
  };

  const status = !m.entitled ? (
    <Badge tone="info" icon={<Lock className="size-3" aria-hidden="true" />}>
      {t('modules.page.requiresPlan', { plan: t(`modules.plans.${m.tier}`) })}
    </Badge>
  ) : !m.canDisable ? (
    <Badge tone="neutral">{t('modules.page.alwaysOn')}</Badge>
  ) : enabled ? (
    <Badge tone="success">{t('modules.page.on')}</Badge>
  ) : (
    <Badge tone="neutral">{t('modules.page.off')}</Badge>
  );

  const errorText =
    error?.code === 'module_has_dependents' && error.modules
      ? t('modules.page.hasDependents', { modules: names(error.modules) })
      : error?.code === 'module_missing_dependencies' && error.modules
        ? t('modules.page.missingDependencies', { modules: names(error.modules) })
        : error
          ? t(`errors.${error.code}`)
          : null;

  return (
    <article
      className={cx(
        'flex flex-col rounded-lg border bg-surface p-5 shadow-sm transition',
        active ? 'border-primary/40' : 'border-line',
        !m.entitled && 'opacity-80',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cx(
            'rounded-md p-2.5',
            enabled ? 'bg-primary-soft text-on-primary-soft' : 'bg-surface-muted text-fg-muted',
          )}
        >
          <Icon name={m.icon} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-fg">{t(m.labelKey)}</h3>
          <p className="mt-0.5 text-sm text-fg-muted">{t(m.descriptionKey)}</p>
        </div>
        <Switch
          checked={active}
          disabled={!m.canDisable || !m.entitled || pending}
          onChange={toggle}
          label={`${enabled ? t('modules.page.disable') : t('modules.page.enable')}: ${t(m.labelKey)}`}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {status}
        {m.tier !== 'core' && m.entitled ? (
          <Badge tone="primary">{t(`modules.plans.${m.tier}`)}</Badge>
        ) : null}
      </div>
      {m.dependsOn.length > 0 ? (
        <p className="mt-3 text-xs text-fg-muted">
          {t('modules.page.dependsOn', { modules: names(m.dependsOn) })}
        </p>
      ) : null}
      {options.length > 0 ? (
        <section aria-labelledby={`options-${m.key}`} className="mt-4 border-t border-line pt-4">
          <h4
            id={`options-${m.key}`}
            className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-fg-muted uppercase"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            {t('modules.page.options')}
          </h4>
          <ul className="mt-3 space-y-3">
            {options.map((name) => {
              const label = t(`modules.${m.key}.settings.${name}`);
              return (
                <li key={name} className="flex items-center justify-between gap-3">
                  <span className={cx('text-sm', active ? 'text-fg' : 'text-fg-muted')}>
                    {label}
                  </span>
                  <Switch
                    checked={settings[name] === true}
                    disabled={!active || pending}
                    onChange={(next) => setOption(name, next)}
                    label={label}
                  />
                </li>
              );
            })}
          </ul>
          {!active ? (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-fg-muted">
              <Lock className="size-3.5 shrink-0" aria-hidden="true" />
              {t('modules.page.optionsLocked')}
            </p>
          ) : null}
          <p
            role="status"
            className={cx('flex items-center gap-1.5 text-sm text-success', optionSaved && 'mt-2')}
          >
            {optionSaved ? (
              <>
                <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
                {t('modules.page.optionSaved')}
              </>
            ) : null}
          </p>
        </section>
      ) : null}
      {m.key === 'orders' ? (
        <QuickNotesEditor value={m.settings['quickNotes']} disabled={!active} />
      ) : null}
      {errorText ? (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-sm text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {errorText}
        </p>
      ) : null}
    </article>
  );
}
