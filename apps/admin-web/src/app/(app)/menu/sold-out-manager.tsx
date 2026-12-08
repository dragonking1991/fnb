'use client';

import {
  MENU_LIMITS,
  type MenuItemKind,
  type MenuOptionView,
  type MenuProductView,
  type MenuView,
  type UpdateAvailabilityRequest,
} from '@fnb/contracts';
import { pluralKey } from '@fnb/web-kit';
import {
  Ban,
  CircleCheck,
  Folder,
  LayoutList,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Store,
  TriangleAlert,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import { updateAvailabilityAction } from '@/app/actions/menu';
import { Dialog, DialogBody, DialogFooter } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Select, Switch, buttonClasses, cx } from '@/components/ui';
import { useServerValue } from '@/components/use-server-value';
import { MenuHeader } from './menu-header';
import { EmptyList, MenuNotices, SearchBox } from './menu-parts';
import { menuHref, nameMatcher, ruleText, type MenuTab } from './menu-utils';

type Branch = { readonly id: string; readonly name: string };
type Filter = 'all' | 'sold-out';
type Items = UpdateAvailabilityRequest['items'];
/** A switch flipped on screen but not saved yet; `token` tells repeated flips apart. */
type Pending = { readonly available: boolean; readonly token: number };
type Named = { readonly id: string; readonly name: string; readonly group?: string };

const FILTERS: Record<Filter, { readonly icon: LucideIcon; readonly label: string }> = {
  all: { icon: LayoutList, label: 'menu.soldOut.filterAll' },
  'sold-out': { icon: Ban, label: 'menu.soldOut.filterSoldOut' },
};

/** `list` cut into runs of at most `size`. */
function chunks<T>(list: readonly T[], size: number): T[][] {
  const runs: T[][] = [];
  for (let i = 0; i < list.length; i += size) runs.push(list.slice(i, i + size));
  return runs;
}

export function SoldOutManager({
  tabs,
  branches,
  branchId,
  menu: serverMenu,
}: {
  tabs: readonly MenuTab[];
  /** Active branches this user covers. */
  branches: readonly Branch[];
  branchId: string;
  /** The branch's menu: what is listed there, and what has run out. */
  menu: MenuView;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [menu, setMenu] = useServerValue(serverMenu);
  const [refreshing, startRefresh] = useTransition();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  /** Switches flipped but not saved yet, by item id: they show the new state at once. */
  const [pending, setPending] = useState<ReadonlyMap<string, Pending>>(() => new Map());
  /** Put back on sale while only sold-out entries are listed: they stay until the filter changes. */
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);
  /** Saves run one after another, in the order the switches were flipped. */
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const lastTokenRef = useRef(0);

  const plural = (key: string, count: number) => t(pluralKey(locale, key, count), { count });
  const productOn = (p: MenuProductView) => pending.get(p.id)?.available ?? !p.soldOut;
  const optionOn = (o: MenuOptionView) => pending.get(o.id)?.available ?? o.available;
  /** On sale, yet a required option group has too few options left to order it. */
  const blocked = (p: MenuProductView) => productOn(p) && !p.soldOut && !p.available;

  const outProducts = menu.categories.flatMap((c) => c.products.filter((p) => !productOn(p)));
  const outOptions = menu.optionGroups.flatMap((g) =>
    g.options.filter((o) => !optionOn(o)).map((o) => ({ id: o.id, name: o.name, group: g.name })),
  );
  const outCount = outProducts.length + outOptions.length;
  const entryCount =
    menu.categories.reduce((sum, c) => sum + c.products.length, 0) +
    menu.optionGroups.reduce((sum, g) => sum + g.options.length, 0);
  const counts: Record<Filter, number> = { all: entryCount, 'sold-out': outCount };
  const branchName = branches.find((b) => b.id === branchId)?.name ?? '';

  const filtersRef = useRef<HTMLDivElement>(null);
  const canRestore = outCount > 0;
  const couldRestoreRef = useRef(canRestore);
  useEffect(() => {
    // Putting the last entries back on sale removes the focused "put all back" button: hand
    // the focus to the filter beside it rather than let it drop to the page.
    const removed = couldRestoreRef.current && !canRestore;
    couldRestoreRef.current = canRestore;
    if (removed && document.activeElement === document.body) {
      filtersRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
    }
  }, [canRestore]);

  /** Saves after every earlier change; false when it failed (the error is shown). */
  const save = (items: Items): Promise<boolean> => {
    const run = queueRef.current.then(async () => {
      const result = await updateAvailabilityAction(branchId, { items }).catch(() => null);
      if (result?.ok) {
        setMenu(result.data);
        return true;
      }
      setNotice(null);
      setError(t(`errors.${result?.code ?? 'internal_error'}`));
      return false;
    });
    queueRef.current = run.catch(() => undefined);
    return run;
  };

  const toggle = (kind: MenuItemKind, id: string, name: string, available: boolean) => {
    const token = ++lastTokenRef.current;
    setPending((map) => new Map(map).set(id, { available, token }));
    if (available && filter === 'sold-out') setKept((ids) => new Set(ids).add(id));
    setNotice(null);
    setError(null);
    void save([{ kind, id, available }]).then((saved) => {
      if (saved) {
        setNotice(t(available ? 'menu.soldOut.markedBack' : 'menu.soldOut.markedOut', { name }));
      }
      // A later flip of the same switch owns the entry now.
      setPending((map) => {
        if (map.get(id)?.token !== token) return map;
        const next = new Map(map);
        next.delete(id);
        return next;
      });
    });
  };

  const restoreAll = async () => {
    setConfirming(false);
    const items: Items = [
      ...outProducts.map((p) => ({ kind: 'product' as const, id: p.id, available: true })),
      ...outOptions.map((o) => ({ kind: 'option' as const, id: o.id, available: true })),
    ];
    if (items.length === 0) return;
    setRestoring(true);
    setNotice(null);
    setError(null);
    if (filter === 'sold-out') setKept((ids) => new Set([...ids, ...items.map((i) => i.id)]));
    let restored = 0;
    for (const run of chunks(items, MENU_LIMITS.itemsPerUpdate)) {
      if (!(await save(run))) {
        const names = new Map([...outProducts, ...outOptions].map((item) => [item.id, item.name]));
        setNotice(null);
        setError((message) =>
          [
            message,
            t('bulkResult.partial', { completed: restored, total: items.length }),
            t('bulkResult.failedItems', {
              names: run.map((item) => names.get(item.id) ?? item.id).join(', '),
            }),
          ]
            .filter(Boolean)
            .join(' '),
        );
        break;
      }
      restored += run.length;
    }
    setRestoring(false);
    if (restored === items.length) setNotice(plural('menu.soldOut.restored', restored));
  };

  const matches = nameMatcher(query);
  const searching = query.trim() !== '';
  const listProduct = (p: MenuProductView) =>
    filter === 'all' || !productOn(p) || blocked(p) || kept.has(p.id);
  const listOption = (o: MenuOptionView) => filter === 'all' || !optionOn(o) || kept.has(o.id);
  const categoryCards = menu.categories.flatMap((category) => {
    const listed = category.products.filter(listProduct);
    const found =
      !searching || matches(category.name) ? listed : listed.filter((p) => matches(p.name));
    return found.length > 0 ? [{ category, products: found }] : [];
  });
  const groupCards = menu.optionGroups.flatMap((group) => {
    const listed = group.options.filter(listOption);
    const found =
      !searching || matches(group.name) ? listed : listed.filter((o) => matches(o.name));
    return found.length > 0 ? [{ group, options: found }] : [];
  });

  return (
    <>
      <MenuHeader
        tabs={tabs}
        current="sold-out"
        actions={
          <Button
            variant="secondary"
            onClick={() => startRefresh(() => router.refresh())}
            busy={refreshing}
          >
            <RefreshCw className={cx('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
            {t('menu.soldOut.refresh')}
          </Button>
        }
      />

      <div className="mb-4 space-y-3 rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {branches.length > 1 ? (
            <div className="flex items-center gap-2">
              <Store className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
              <Select
                aria-label={t('common.labels.branch')}
                value={branchId}
                disabled={restoring}
                onChange={(event) => router.push(menuHref('sold-out', event.target.value))}
                className="min-w-52 font-semibold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <p className="flex items-center gap-2 font-semibold text-fg">
              <Store className="size-5 shrink-0 text-fg-muted" aria-hidden="true" />
              {branchName}
            </p>
          )}
          {entryCount === 0 ? null : outCount > 0 ? (
            <Badge tone="danger" icon={<Ban className="size-3.5" aria-hidden="true" />}>
              {plural('menu.soldOut.count', outCount)}
            </Badge>
          ) : (
            <Badge tone="success" icon={<CircleCheck className="size-3.5" aria-hidden="true" />}>
              {t('menu.soldOut.none')}
            </Badge>
          )}
        </div>
        <p className="text-sm text-fg-muted">{t('menu.soldOut.description')}</p>
        {entryCount > 0 ? (
          <div className="flex flex-col gap-3 pt-1 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-1">
              <SearchBox
                value={query}
                onChange={setQuery}
                placeholder={t('menu.soldOut.searchPlaceholder')}
              />
              <div
                ref={filtersRef}
                role="group"
                aria-label={t('menu.soldOut.filterLabel')}
                className="inline-flex self-start rounded-md border border-line bg-surface p-1 sm:self-auto"
              >
                {(Object.keys(FILTERS) as Filter[]).map((f) => {
                  const { icon: FilterIcon, label } = FILTERS[f];
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={filter === f}
                      onClick={() => {
                        setFilter(f);
                        setKept(new Set());
                      }}
                      className={cx(
                        'inline-flex min-h-9 items-center gap-1.5 rounded px-3 text-sm font-medium',
                        filter === f ? 'bg-primary text-on-primary' : 'text-fg-muted hover:text-fg',
                      )}
                    >
                      <FilterIcon className="size-4" aria-hidden="true" />
                      {t(label)}
                      <span className="text-xs opacity-80">{counts[f]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {outCount > 0 ? (
              <Button
                variant="secondary"
                className="min-h-9 self-start px-3 lg:self-auto"
                onClick={() => setConfirming(true)}
                disabled={pending.size > 0}
                busy={restoring}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {restoring ? t('common.states.saving') : t('menu.soldOut.restoreAll')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <MenuNotices notice={notice} error={error} />

      {entryCount === 0 ? (
        <section className="flex flex-col items-center rounded-lg border border-dashed border-line-strong/50 bg-surface px-6 py-12 text-center">
          <span className="mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
            <UtensilsCrossed className="size-8" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-fg">{t('menu.soldOut.empty')}</h2>
          {tabs.includes('products') ? (
            <Link href={menuHref('products')} className={buttonClasses('secondary', 'mt-6')}>
              <UtensilsCrossed className="size-4" aria-hidden="true" />
              {t('menu.tabs.products')}
            </Link>
          ) : null}
        </section>
      ) : categoryCards.length === 0 && groupCards.length === 0 ? (
        <EmptyList>
          {searching ? t('menu.noResults', { query: query.trim() }) : t('menu.soldOut.none')}
        </EmptyList>
      ) : (
        <div className="space-y-6">
          {categoryCards.length > 0 ? (
            <ListSection icon={UtensilsCrossed} title={t('menu.soldOut.products')}>
              {categoryCards.map(({ category, products }) => (
                <ItemCard key={category.id} icon={Folder} title={category.name}>
                  {products.map((p) => (
                    <EntryRow
                      key={p.id}
                      name={p.name}
                      on={productOn(p)}
                      blocked={blocked(p)}
                      disabled={restoring}
                      onToggle={(next) => toggle('product', p.id, p.name, next)}
                    />
                  ))}
                </ItemCard>
              ))}
            </ListSection>
          ) : null}
          {groupCards.length > 0 ? (
            <ListSection icon={SlidersHorizontal} title={t('menu.soldOut.options')}>
              {groupCards.map(({ group, options }) => (
                <ItemCard
                  key={group.id}
                  icon={SlidersHorizontal}
                  title={group.name}
                  badge={
                    <Badge tone={group.minSelect > 0 ? 'primary' : 'neutral'}>
                      {ruleText(t, group)}
                    </Badge>
                  }
                >
                  {options.map((o) => (
                    <EntryRow
                      key={o.id}
                      name={o.name}
                      on={optionOn(o)}
                      disabled={restoring}
                      onToggle={(next) => toggle('option', o.id, o.name, next)}
                    />
                  ))}
                </ItemCard>
              ))}
            </ListSection>
          ) : null}
        </div>
      )}

      <Dialog
        open={confirming && outCount > 0}
        onClose={() => setConfirming(false)}
        size="sm"
        icon={<RotateCcw className="size-5" aria-hidden="true" />}
        title={plural('menu.soldOut.restoreConfirm.title', outCount)}
        description={t('menu.soldOut.restoreConfirm.description', { branch: branchName })}
      >
        <DialogBody>
          {outProducts.length > 0 ? (
            <NameList title={t('menu.soldOut.products')} entries={outProducts} />
          ) : null}
          {outOptions.length > 0 ? (
            <NameList title={t('menu.soldOut.options')} entries={outOptions} />
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" data-autofocus onClick={() => setConfirming(false)}>
            <X className="size-4" aria-hidden="true" />
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={() => void restoreAll()}>
            <RotateCcw className="size-4" aria-hidden="true" />
            {t('menu.soldOut.restoreAll')}
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}

/** "Items" or "Options", with its cards side by side on wide screens. */
function ListSection({
  icon: SectionIcon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="mb-3 flex items-center gap-2 text-sm font-semibold tracking-wide text-fg-muted uppercase"
      >
        <SectionIcon className="size-4" aria-hidden="true" />
        {title}
      </h2>
      <div className="grid items-start gap-4 lg:grid-cols-2">{children}</div>
    </section>
  );
}

/** A category or an option group, with its entries. */
function ItemCard({
  icon: CardIcon,
  title,
  badge,
  children,
}: {
  icon: LucideIcon;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-lg border border-line bg-surface shadow-sm"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <CardIcon className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
        <h3 id={headingId} className="min-w-0 font-semibold wrap-break-word text-fg">
          {title}
        </h3>
        {badge}
      </header>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}

/** One product or option: its name, and a switch that is on while it is on sale. */
function EntryRow({
  name,
  on,
  blocked = false,
  disabled,
  onToggle,
}: {
  name: string;
  /** Not marked sold out. */
  on: boolean;
  /** On sale, yet it cannot be ordered (products whose required options ran out). */
  blocked?: boolean;
  disabled: boolean;
  onToggle: (available: boolean) => void;
}) {
  const { t } = useI18n();
  const noteId = useId();
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className={cx('text-sm wrap-break-word', on ? 'font-medium text-fg' : 'text-fg-muted')}>
          {name}
        </p>
        {blocked ? (
          <p
            id={noteId}
            className="mt-1 inline-flex items-start gap-1.5 rounded bg-warning-soft px-2 py-1 text-xs text-on-warning-soft"
          >
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {t('menu.soldOut.blocked')}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {!on ? (
          // The switch already tells screen readers; this makes sold-out rows easy to spot.
          <span aria-hidden="true" className="inline-flex">
            <Badge tone="danger">{t('menu.soldOut.out')}</Badge>
          </span>
        ) : null}
        <Switch
          checked={on}
          disabled={disabled}
          onChange={onToggle}
          label={t('menu.soldOut.available', { name })}
          describedBy={blocked ? noteId : undefined}
        />
      </div>
    </li>
  );
}

/** What "put everything back on sale" covers. */
function NameList({ title, entries }: { title: string; entries: readonly Named[] }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {entries.map(({ id, name, group }) => (
          <li
            key={id}
            className="rounded-md bg-surface-muted px-2.5 py-1 text-xs font-medium wrap-break-word text-fg"
          >
            {name}
            {group ? <span className="font-normal text-fg-muted"> · {group}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
