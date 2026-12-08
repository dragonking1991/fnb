'use client';

import type { NavItemDto } from '@fnb/contracts';
import { Pin, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Icon } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';

const changed = 'fnb:pinned-navigation';
const unavailable = '!unavailable';

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(changed, notify);
  };
}

export function PinnedNavigation({
  nav,
  storageKey,
  onNavigate,
}: {
  nav: readonly NavItemDto[];
  storageKey: string;
  onNavigate: () => void;
}) {
  const { t } = useI18n();
  const [writeFailed, setWriteFailed] = useState(false);
  const snapshot = useSyncExternalStore(
    subscribe,
    useCallback(() => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return unavailable;
      }
    }, [storageKey]),
    () => null,
  );
  let routes: string[] = [];
  let invalid = false;
  if (snapshot && snapshot !== unavailable) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === 'string')) {
        invalid = true;
      } else {
        routes = parsed;
      }
    } catch {
      invalid = true;
    }
  }
  const pinned = nav.filter((item) => routes.includes(item.route));
  const failed = writeFailed || snapshot === unavailable;

  function save(next: readonly string[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setWriteFailed(false);
      window.dispatchEvent(new Event(changed));
    } catch {
      setWriteFailed(true);
    }
  }

  return (
    <section className="space-y-1 pt-4">
      <h2 className="flex items-center gap-2 px-3 text-xs font-semibold text-fg-muted">
        <Pin className="size-4" aria-hidden="true" />
        {t('pinned.title')}
      </h2>
      {pinned.map((item) => (
        <Link
          key={item.route}
          href={item.route}
          onClick={onNavigate}
          className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-surface-muted"
        >
          <Icon name={item.icon} />
          {t(item.labelKey)}
        </Link>
      ))}
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md px-3 text-xs text-fg-muted hover:bg-surface-muted">
          <Settings2 className="size-4" aria-hidden="true" />
          {t('pinned.customize')}
        </summary>
        <p className="px-3 py-2 text-xs text-fg-muted">{t('pinned.hint')}</p>
        {failed ? (
          <p role="alert" className="px-3 py-2 text-xs text-danger">
            {t('pinned.failed')}
          </p>
        ) : null}
        {invalid ? (
          <div className="px-3 py-2 text-xs">
            <p role="alert">{t('pinned.invalid')}</p>
            <button type="button" onClick={() => save([])} className="min-h-12 underline">
              {t('pinned.reset')}
            </button>
          </div>
        ) : null}
        {nav.map((item) => (
          <label key={item.route} className="flex min-h-12 items-center gap-3 px-3 text-sm">
            <input
              type="checkbox"
              checked={routes.includes(item.route)}
              disabled={snapshot === unavailable || invalid}
              onChange={(event) =>
                save(
                  event.target.checked
                    ? [...pinned.map((entry) => entry.route), item.route]
                    : pinned
                        .filter((entry) => entry.route !== item.route)
                        .map((entry) => entry.route),
                )
              }
            />
            {t(item.labelKey)}
          </label>
        ))}
      </details>
    </section>
  );
}
