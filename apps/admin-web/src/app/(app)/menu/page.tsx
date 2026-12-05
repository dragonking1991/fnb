import type { MenuAdminView, MenuView, PermissionKey } from '@fnb/contracts';
import { Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, buttonClasses } from '@/components/ui';
import { ApiProblem, apiFetch } from '@/lib/api';
import { getAppConfig, getI18n } from '@/lib/server-context';
import { MenuHeader } from './menu-header';
import { MENU_TABS, type MenuTab } from './menu-utils';
import { OptionsManager } from './options-manager';
import { ProductsManager } from './products-manager';
import { SoldOutManager } from './sold-out-manager';

export const metadata: Metadata = { title: 'Menu' };

/** What each part needs; the API checks the same permissions again. */
const TAB_PERMISSIONS: Record<MenuTab, readonly PermissionKey[]> = {
  products: ['menu.manage'],
  options: ['menu.manage'],
  'sold-out': ['menu.view', 'menu.toggle_availability'],
};

/** Data for the page; a part this user may not see is simply not there. */
async function load<T>(path: string): Promise<T> {
  try {
    return await apiFetch<T>(path);
  } catch (err) {
    if (err instanceof ApiProblem && (err.status === 403 || err.status === 404)) notFound();
    throw err;
  }
}

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; branch?: string | string[] }>;
}) {
  const config = await getAppConfig();
  if (!config.nav.some((n) => n.route === '/menu')) notFound();
  const tabs = MENU_TABS.filter((tab) =>
    TAB_PERMISSIONS[tab].every((permission) => config.permissions.includes(permission)),
  );
  const { tab, branch } = await searchParams;
  const current = tabs.find((name) => name === tab) ?? tabs[0];
  if (!current) notFound();

  if (current === 'sold-out') {
    // Only branches this user covers are offered; anything else falls back to the first.
    const selected = config.branches.find((b) => b.id === branch) ?? config.branches[0];
    if (!selected) {
      const { t } = await getI18n();
      return (
        <>
          <MenuHeader tabs={tabs} current="sold-out" />
          <Card className="mx-auto mt-10 max-w-xl text-center">
            <span className="mx-auto mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
              <Store className="size-8" aria-hidden="true" />
            </span>
            <h2 className="text-xl font-bold text-fg">{t('menu.soldOut.noBranch.title')}</h2>
            <p className="mt-1 text-sm text-fg-muted">{t('menu.soldOut.noBranch.description')}</p>
            {config.nav.some((n) => n.route === '/branches') ? (
              <Link href="/branches" className={buttonClasses('secondary', 'mt-6')}>
                <Store className="size-4" aria-hidden="true" />
                {t('menu.soldOut.noBranch.action')}
              </Link>
            ) : null}
          </Card>
        </>
      );
    }
    const menu = await load<MenuView>(`/v1/branches/${selected.id}/menu`);
    return (
      <SoldOutManager
        key={selected.id}
        tabs={tabs}
        branches={config.branches}
        branchId={selected.id}
        menu={menu}
      />
    );
  }

  const menu = await load<MenuAdminView>('/v1/menu');
  return current === 'options' ? (
    <OptionsManager tabs={tabs} menu={menu} />
  ) : (
    <ProductsManager tabs={tabs} menu={menu} />
  );
}
