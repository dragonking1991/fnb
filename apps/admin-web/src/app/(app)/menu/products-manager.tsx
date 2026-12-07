'use client';

import {
  MENU_LIMITS,
  type MenuAdminCategoryView,
  type MenuAdminOptionGroupView,
  type MenuAdminProductView,
  type MenuAdminView,
  type PrintStation,
} from '@fnb/contracts';
import { formatVnd, pluralKey } from '@fnb/web-kit';
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Store,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { reorderMenuAction } from '@/app/actions/menu';
import { Dialog } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Icon } from '@/components/icons';
import { MoveButton, refocusMove, type Step } from '@/components/move-button';
import { Badge, Button, cx } from '@/components/ui';
import { useServerValue } from '@/components/use-server-value';
import { sameOrder, swapWithNeighbour } from '@/lib/reorder';
import { MenuHeader } from './menu-header';
import { ArrangeBar, EmptyList, MenuNotices, MenuToolbar, Note } from './menu-parts';
import { STATION_ICONS, nameMatcher, type MenuTab } from './menu-utils';
import {
  BranchPricesForm,
  CategoryForm,
  DeleteCategoryForm,
  ProductForm,
  type MenuDone,
} from './product-forms';

type Open =
  | { readonly kind: 'category-create' }
  | { readonly kind: 'category-edit' | 'category-delete'; readonly category: MenuAdminCategoryView }
  | { readonly kind: 'product-create'; readonly categoryId: string }
  | { readonly kind: 'product-edit' | 'branch-prices'; readonly product: MenuAdminProductView }
  | null;

type Order = Pick<MenuAdminView, 'categories' | 'products'>;

/** Products of each category, in display order. */
function byCategory(order: Order): Map<string, MenuAdminProductView[]> {
  const map = new Map<string, MenuAdminProductView[]>(order.categories.map((c) => [c.id, []]));
  for (const product of order.products) map.get(product.categoryId)?.push(product);
  return map;
}

/** Every product, category by category: positions only matter within a category. */
const productOrder = (order: Order) => [...byCategory(order).values()].flat();

export function ProductsManager({
  tabs,
  menu: serverMenu,
}: {
  tabs: readonly MenuTab[];
  menu: MenuAdminView;
}) {
  const { t, locale } = useI18n();
  const [menu, setMenu] = useServerValue(serverMenu);
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  /** Unsaved display order while rearranging. */
  const [draft, setDraft] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);

  const canEdit = menu.canManageCatalog;
  const arranging = draft !== null;
  const view = draft ?? menu;
  const grouped = byCategory(view);
  const matches = nameMatcher(query);
  const searching = query.trim() !== '';
  const groupsById = new Map(menu.optionGroups.map((g) => [g.id, g]));
  const shownCategory = (c: MenuAdminCategoryView) => showHidden || c.isActive;
  const shownProduct = (p: MenuAdminProductView) => showHidden || p.isActive;
  const activeCategoryIds = new Set(menu.categories.filter((c) => c.isActive).map((c) => c.id));
  const onSale = menu.products.filter((p) => p.isActive && activeCategoryIds.has(p.categoryId));
  const hiddenCount =
    menu.categories.length -
    activeCategoryIds.size +
    menu.products.filter((p) => !p.isActive).length;
  const categoriesFull = menu.categories.length >= MENU_LIMITS.categoriesPerTenant;
  const productsFull = menu.products.length >= MENU_LIMITS.productsPerTenant;
  const defaultCategory = menu.categories.find((c) => c.isActive) ?? menu.categories[0];
  const canArrange =
    canEdit &&
    (menu.categories.length > 1 || [...byCategory(menu).values()].some((list) => list.length > 1));
  // One-branch stores sell at the store price; branch prices stay reachable once set.
  const branchPricing = (product: MenuAdminProductView) =>
    menu.branches.length > 0 &&
    (!canEdit || menu.branches.length > 1 || product.branchPrices.length > 0);
  const plural = (key: string, count: number) => t(pluralKey(locale, key, count), { count });

  const show = (next: Open) => {
    setNotice(null);
    setError(null);
    setOpen(next);
  };
  const close = () => setOpen(null);
  const applied: MenuDone = (next, text) => {
    setMenu(next);
    setOpen(null);
    setNotice(text);
  };

  const startArranging = () => {
    setNotice(null);
    setError(null);
    setQuery('');
    setDraft({ categories: menu.categories, products: menu.products });
  };
  const moveCategory = (categoryId: string, step: Step) => {
    if (!draft) return;
    const categories = swapWithNeighbour(draft.categories, categoryId, step, shownCategory);
    if (!categories) return;
    setDraft({ ...draft, categories });
    refocusMove(`category-${categoryId}`, step);
  };
  const moveProduct = (product: MenuAdminProductView, step: Step) => {
    if (!draft) return;
    const inCategory = (p: MenuAdminProductView) => p.categoryId === product.categoryId;
    const moved = swapWithNeighbour(
      draft.products.filter(inCategory),
      product.id,
      step,
      shownProduct,
    );
    if (!moved) return;
    let next = 0;
    setDraft({
      ...draft,
      products: draft.products.map((p) => (inCategory(p) ? moved[next++]! : p)),
    });
    refocusMove(`product-${product.id}`, step);
  };
  const saveOrder = async () => {
    if (!draft) return;
    const categoriesMoved = !sameOrder(menu.categories, draft.categories);
    const productsMoved = !sameOrder(
      productOrder(menu),
      productOrder({ categories: menu.categories, products: draft.products }),
    );
    if (!categoriesMoved && !productsMoved) {
      setDraft(null);
      return;
    }
    setSaving(true);
    setError(null);
    const result = await reorderMenuAction({
      ...(categoriesMoved ? { categoryIds: draft.categories.map((c) => c.id) } : {}),
      ...(productsMoved ? { productIds: productOrder(draft).map((p) => p.id) } : {}),
    });
    setSaving(false);
    if (result.ok) {
      setMenu(result.data);
      setDraft(null);
      setNotice(t('menu.arrange.saved'));
    } else {
      setError(t(`errors.${result.code}`));
    }
  };

  const shownCategories = view.categories.filter(shownCategory);
  const sections = shownCategories.flatMap((category, index) => {
    const products = (grouped.get(category.id) ?? []).filter(shownProduct);
    if (!searching || matches(category.name)) return [{ category, index, products }];
    const found = products.filter((p) => matches(p.name));
    return found.length > 0 ? [{ category, index, products: found }] : [];
  });

  return (
    <>
      <MenuHeader
        tabs={tabs}
        current="products"
        actions={
          canEdit && !arranging ? (
            <>
              <Button
                variant="secondary"
                onClick={() => show({ kind: 'category-create' })}
                disabled={categoriesFull}
              >
                <FolderPlus className="size-4" aria-hidden="true" />
                {t('menu.addCategory')}
              </Button>
              <Button
                onClick={() =>
                  defaultCategory &&
                  show({ kind: 'product-create', categoryId: defaultCategory.id })
                }
                disabled={!defaultCategory || productsFull}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t('menu.addProduct')}
              </Button>
            </>
          ) : undefined
        }
      />

      {!canEdit ? <Note tone="info">{t('menu.readOnly')}</Note> : null}

      {menu.categories.length > 0 ? (
        <MenuToolbar
          query={query}
          onQuery={setQuery}
          placeholder={t('menu.searchPlaceholder')}
          stats={[
            plural('menu.stats.categories', activeCategoryIds.size),
            plural('menu.stats.products', onSale.length),
          ]}
          hiddenCount={hiddenCount}
          showHidden={showHidden}
          onShowHidden={setShowHidden}
          arranging={arranging}
          canArrange={canArrange}
          onArrange={startArranging}
        />
      ) : null}

      {arranging ? (
        <ArrangeBar
          saving={saving}
          onCancel={() => {
            setDraft(null);
            setError(null);
          }}
          onSave={saveOrder}
        />
      ) : null}

      <MenuNotices notice={notice} error={error} />
      {canEdit && !arranging && (categoriesFull || productsFull) ? (
        <Note tone="warning">
          {productsFull
            ? t('menu.productForm.limit', { limit: MENU_LIMITS.productsPerTenant })
            : t('menu.categoryForm.limit', { limit: MENU_LIMITS.categoriesPerTenant })}
        </Note>
      ) : null}

      {menu.categories.length === 0 ? (
        <section className="flex flex-col items-center rounded-lg border border-dashed border-line-strong/50 bg-surface px-6 py-12 text-center">
          <span className="mb-4 inline-flex rounded-full bg-primary-soft p-4 text-on-primary-soft">
            <Icon name="utensils" className="size-8" />
          </span>
          <h2 className="text-lg font-bold text-fg">{t('menu.empty.title')}</h2>
          <p className="mt-1 max-w-lg text-sm text-fg-muted">
            {t(canEdit ? 'menu.empty.description' : 'menu.empty.readOnly')}
          </p>
          {canEdit ? (
            <Button className="mt-6" onClick={() => show({ kind: 'category-create' })}>
              <FolderPlus className="size-4" aria-hidden="true" />
              {t('menu.addCategory')}
            </Button>
          ) : null}
        </section>
      ) : sections.length === 0 ? (
        <EmptyList>
          {searching ? t('menu.noResults', { query: query.trim() }) : t('menu.allHidden')}
        </EmptyList>
      ) : (
        <div className="space-y-4">
          {sections.map(({ category, index, products }) => {
            const headingId = `category-${category.id}`;
            const inUse = (grouped.get(category.id) ?? []).filter((p) => p.isActive).length;
            return (
              <section
                key={category.id}
                aria-labelledby={headingId}
                className="rounded-lg border border-line bg-surface shadow-sm"
              >
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Folder className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    <h2 id={headingId} className="min-w-0 font-semibold wrap-break-word text-fg">
                      {category.name}
                    </h2>
                    <Badge tone="neutral">{plural('menu.category.count', inUse)}</Badge>
                    <StationBadge station={category.station} />
                    {!category.isActive ? (
                      <Badge tone="neutral" icon={<EyeOff className="size-3" aria-hidden="true" />}>
                        {t('menu.hidden')}
                      </Badge>
                    ) : null}
                  </div>
                  {arranging ? (
                    <div className="flex gap-1">
                      <MoveButton
                        moveKey={`category-${category.id}`}
                        step={-1}
                        icon={ChevronUp}
                        label={t('menu.category.moveUp', { name: category.name })}
                        disabled={index <= 0}
                        onMove={() => moveCategory(category.id, -1)}
                      />
                      <MoveButton
                        moveKey={`category-${category.id}`}
                        step={1}
                        icon={ChevronDown}
                        label={t('menu.category.moveDown', { name: category.name })}
                        disabled={index >= shownCategories.length - 1}
                        onMove={() => moveCategory(category.id, 1)}
                      />
                    </div>
                  ) : canEdit ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        variant="ghost"
                        className="min-h-9 px-3"
                        disabled={productsFull}
                        aria-label={t('menu.category.addTo', { name: category.name })}
                        onClick={() => show({ kind: 'product-create', categoryId: category.id })}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        {t('menu.addProduct')}
                      </Button>
                      <Button
                        variant="ghost"
                        className="min-h-9 px-2.5"
                        aria-label={t('menu.category.edit', { name: category.name })}
                        title={t('menu.category.edit', { name: category.name })}
                        onClick={() => show({ kind: 'category-edit', category })}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="danger-ghost"
                        className="min-h-9 px-2.5"
                        aria-label={t('menu.category.delete', { name: category.name })}
                        title={t('menu.category.delete', { name: category.name })}
                        onClick={() => show({ kind: 'category-delete', category })}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </header>
                {products.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-fg-muted">
                    {t('menu.category.empty')}
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {products.map((product, position) => (
                      <li key={product.id}>
                        <ProductRow
                          product={product}
                          groups={product.optionGroupIds.flatMap((id) => {
                            const group = groupsById.get(id);
                            return group ? [group] : [];
                          })}
                          arranging={arranging}
                          first={position === 0}
                          last={position === products.length - 1}
                          canEdit={canEdit}
                          branchPricing={branchPricing(product)}
                          onEdit={() => show({ kind: 'product-edit', product })}
                          onPrices={() => show({ kind: 'branch-prices', product })}
                          onMove={(step) => moveProduct(product, step)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog
        open={open?.kind === 'category-create' || open?.kind === 'category-edit'}
        onClose={close}
        size="sm"
        icon={
          open?.kind === 'category-edit' ? (
            <Pencil className="size-5" aria-hidden="true" />
          ) : (
            <FolderPlus className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'category-edit'
            ? t('menu.categoryForm.editTitle', { name: open.category.name })
            : t('menu.categoryForm.createTitle')
        }
      >
        <CategoryForm
          category={open?.kind === 'category-edit' ? open.category : null}
          onCancel={close}
          onDone={applied}
        />
      </Dialog>

      <Dialog
        open={open?.kind === 'category-delete'}
        onClose={close}
        size="sm"
        tone="danger"
        icon={<Trash2 className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'category-delete'
            ? t('menu.deleteCategory.title', { name: open.category.name })
            : ''
        }
        description={t('menu.deleteCategory.description')}
      >
        {open?.kind === 'category-delete' ? (
          <DeleteCategoryForm category={open.category} onCancel={close} onDone={applied} />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'product-create' || open?.kind === 'product-edit'}
        onClose={close}
        size="lg"
        icon={
          open?.kind === 'product-edit' ? (
            <Pencil className="size-5" aria-hidden="true" />
          ) : (
            <Plus className="size-5" aria-hidden="true" />
          )
        }
        title={
          open?.kind === 'product-edit'
            ? t('menu.productForm.editTitle', { name: open.product.name })
            : t('menu.productForm.createTitle')
        }
      >
        {open?.kind === 'product-create' || open?.kind === 'product-edit' ? (
          <ProductForm
            menu={menu}
            product={open.kind === 'product-edit' ? open.product : null}
            initialCategoryId={
              open.kind === 'product-create' ? open.categoryId : open.product.categoryId
            }
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={open?.kind === 'branch-prices'}
        onClose={close}
        icon={<Store className="size-5" aria-hidden="true" />}
        title={
          open?.kind === 'branch-prices'
            ? t('menu.branchPrices.title', { name: open.product.name })
            : ''
        }
      >
        {open?.kind === 'branch-prices' ? (
          <BranchPricesForm
            branches={menu.branches}
            product={open.product}
            onCancel={close}
            onDone={applied}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function StationBadge({ station }: { station: PrintStation }) {
  const { t } = useI18n();
  const StationIcon = STATION_ICONS[station];
  const name = t(`menu.categoryForm.stations.${station}`);
  const label = t('menu.category.station', { station: name });
  return (
    <span title={label}>
      <Badge tone="neutral" icon={<StationIcon className="size-3" aria-hidden="true" />}>
        <span className="sr-only">{label}</span>
        <span aria-hidden="true">{name}</span>
      </Badge>
    </span>
  );
}

function ProductRow({
  product,
  groups,
  arranging,
  first,
  last,
  canEdit,
  branchPricing,
  onEdit,
  onPrices,
  onMove,
}: {
  product: MenuAdminProductView;
  /** Its option groups, in display order. */
  groups: readonly MenuAdminOptionGroupView[];
  arranging: boolean;
  first: boolean;
  last: boolean;
  canEdit: boolean;
  branchPricing: boolean;
  onEdit: () => void;
  onPrices: () => void;
  onMove: (step: Step) => void;
}) {
  const { t, locale } = useI18n();
  const ownPrices = product.branchPrices.length;
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span
            className={cx(
              'font-semibold wrap-break-word',
              product.isActive ? 'text-fg' : 'text-fg-muted',
            )}
          >
            {product.name}
          </span>
          {!product.isActive ? (
            <Badge tone="neutral" icon={<EyeOff className="size-3" aria-hidden="true" />}>
              {t('menu.hidden')}
            </Badge>
          ) : null}
        </p>
        {groups.length > 0 ? (
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {groups.map((group) => (
              <Badge
                key={group.id}
                tone={group.isActive ? 'info' : 'neutral'}
                icon={
                  group.isActive ? (
                    <SlidersHorizontal className="size-3" aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-3" aria-hidden="true" />
                  )
                }
              >
                {group.isActive ? group.name : t('menu.product.hiddenGroup', { name: group.name })}
              </Badge>
            ))}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <div className="sm:text-right">
          <p className="font-semibold text-fg tabular-nums">
            {formatVnd(locale, product.priceVnd)}
          </p>
          {ownPrices > 0 ? (
            <p className="flex items-center gap-1 text-xs text-fg-muted sm:justify-end">
              <Store className="size-3.5" aria-hidden="true" />
              {t(pluralKey(locale, 'menu.product.ownPrices', ownPrices), { count: ownPrices })}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 gap-1">
          {arranging ? (
            <>
              <MoveButton
                moveKey={`product-${product.id}`}
                step={-1}
                icon={ChevronUp}
                label={t('menu.product.moveUp', { name: product.name })}
                disabled={first}
                onMove={() => onMove(-1)}
              />
              <MoveButton
                moveKey={`product-${product.id}`}
                step={1}
                icon={ChevronDown}
                label={t('menu.product.moveDown', { name: product.name })}
                disabled={last}
                onMove={() => onMove(1)}
              />
            </>
          ) : (
            <>
              {branchPricing ? (
                <Button
                  variant="ghost"
                  className="min-h-9 px-2.5"
                  aria-label={t('menu.product.branchPricesOf', { name: product.name })}
                  title={t('menu.product.branchPricesOf', { name: product.name })}
                  onClick={onPrices}
                >
                  <Store className="size-4" aria-hidden="true" />
                  <span aria-hidden="true" className="hidden md:inline">
                    {t('menu.product.branchPrices')}
                  </span>
                </Button>
              ) : null}
              {canEdit ? (
                <Button
                  variant="ghost"
                  className="min-h-9 px-2.5"
                  aria-label={t('menu.product.edit', { name: product.name })}
                  title={t('menu.product.edit', { name: product.name })}
                  onClick={onEdit}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
