'use client';

import { Ban, SlidersHorizontal, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Icon } from '@/components/icons';
import { PageHeader, cx } from '@/components/ui';
import { menuHref, type MenuTab } from './menu-utils';

const TABS: Record<MenuTab, { readonly icon: LucideIcon; readonly label: string }> = {
  products: { icon: UtensilsCrossed, label: 'menu.tabs.products' },
  options: { icon: SlidersHorizontal, label: 'menu.tabs.options' },
  'sold-out': { icon: Ban, label: 'menu.tabs.soldOut' },
};

/** Page title, the tab's own actions, and links between the menu's parts. */
export function MenuHeader({
  tabs,
  current,
  actions,
}: {
  /** Parts this user may open. */
  tabs: readonly MenuTab[];
  current: MenuTab;
  actions?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <>
      <PageHeader
        title={t('menu.title')}
        description={t('menu.description')}
        icon={<Icon name="utensils" className="size-6" />}
        actions={actions}
      />
      <nav
        aria-label={t('menu.tabs.label')}
        className="mb-4 flex gap-1 overflow-x-auto border-b border-line"
      >
        {tabs.map((tab) => {
          const { icon: TabIcon, label } = TABS[tab];
          const active = tab === current;
          return (
            <Link
              key={tab}
              href={menuHref(tab)}
              aria-current={active ? 'page' : undefined}
              className={cx(
                '-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-semibold transition',
                active
                  ? 'border-primary text-fg'
                  : 'border-transparent text-fg-muted hover:border-line-strong/50 hover:text-fg',
              )}
            >
              <TabIcon
                className={cx('size-4', active ? 'text-primary' : undefined)}
                aria-hidden="true"
              />
              {t(label)}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
