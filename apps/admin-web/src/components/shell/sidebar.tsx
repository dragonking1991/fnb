'use client';

import type { NavItemDto } from '@fnb/contracts';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/icons';
import { useI18n } from '@/components/i18n-provider';
import { cx } from '@/components/ui';
import { PinnedNavigation } from './pinned-navigation';

/** Navigation is data: it comes from the API (enabled modules ∩ user permissions). */
export function Sidebar({
  nav,
  tenantName,
  pinScope,
}: {
  nav: readonly NavItemDto[];
  tenantName: string;
  pinScope: string;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const management = nav.filter((n) => n.order < 800);
  const setup = nav.filter((n) => n.order >= 800);

  const section = (title: string, items: readonly NavItemDto[]) =>
    items.length === 0 ? null : (
      <div className="space-y-1">
        <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase">
          {title}
        </p>
        {items.map((item) => {
          const active = pathname === item.route || pathname.startsWith(`${item.route}/`);
          return (
            <Link
              key={item.route}
              href={item.route}
              onClick={() => setOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition',
                active
                  ? 'bg-primary-soft text-on-primary-soft'
                  : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
              )}
            >
              <Icon name={item.icon} />
              <span className="truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed top-2.5 left-3 z-30 inline-flex size-11 items-center justify-center rounded-md border border-line bg-surface lg:hidden print:hidden"
        aria-label={t('common.a11y.openMenu')}
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden print:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform lg:translate-x-0 print:hidden',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-line px-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-primary">{t('common.appName')}</p>
            <p className="truncate text-xs text-fg-muted">{tenantName}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex size-10 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted lg:hidden"
            aria-label={t('common.a11y.closeMenu')}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav
          aria-label={t('common.a11y.mainNavigation')}
          className="flex-1 overflow-y-auto px-3 pb-6"
        >
          <PinnedNavigation
            nav={nav}
            storageKey={`fnb.pins.${pinScope}`}
            onNavigate={() => setOpen(false)}
          />
          {section(t('nav.sections.management'), management)}
          {section(t('nav.sections.settings'), setup)}
        </nav>
      </aside>
    </>
  );
}
