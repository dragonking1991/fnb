'use client';

import {
  MENU_LIMITS,
  ORDER_LIMITS,
  PRINT_STATIONS,
  VND_MAX,
  type MenuAdminCategoryView,
  type PrintStation,
  type MenuAdminProductView,
  type MenuAdminView,
} from '@fnb/contracts';
import { formatVnd, pluralKey } from '@fnb/web-kit';
import { EyeOff, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  createCategoryAction,
  createProductAction,
  deleteCategoryAction,
  setBranchPricesAction,
  updateCategoryAction,
  updateProductAction,
} from '@/app/actions/menu';
import { DialogBody, DialogFooter, Notice } from '@/components/dialog';
import { useI18n } from '@/components/i18n-provider';
import { Badge, Button, Field, Input, Select, cx } from '@/components/ui';
import { FormFooter, PriceInput, SwitchField } from './form-parts';
import { STATION_ICONS, amountText, fieldError, parseVnd, ruleText } from './menu-utils';

export type MenuDone = (menu: MenuAdminView, message: string) => void;

const SAVE_ICON = <Save className="size-4" aria-hidden="true" />;
const ADD_ICON = <Plus className="size-4" aria-hidden="true" />;

export function CategoryForm({
  category,
  onCancel,
  onDone,
}: {
  /** null: new category. */
  category: MenuAdminCategoryView | null;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(category?.name ?? '');
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [station, setStation] = useState<PrintStation>(category?.station ?? 'kitchen');
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next) {
      setErrors({ name: t('menu.categoryForm.nameRequired') });
      return;
    }
    const changes = category
      ? {
          ...(next !== category.name ? { name: next } : {}),
          ...(isActive !== category.isActive ? { isActive } : {}),
          ...(station !== category.station ? { station } : {}),
        }
      : null;
    if (changes && Object.keys(changes).length === 0) {
      onCancel();
      return;
    }
    setBusy(true);
    setErrors({});
    const result = category
      ? await updateCategoryAction(category.id, changes)
      : await createCategoryAction({ name: next, station });
    setBusy(false);
    if (result.ok) {
      onDone(
        result.data,
        t(category ? 'menu.categoryForm.saved' : 'menu.categoryForm.created', { name: next }),
      );
    } else if (result.code === 'category_name_taken') {
      setErrors({ name: t('errors.category_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('menu.categoryForm.limit', {
          limit: result.detail?.limit ?? MENU_LIMITS.categoriesPerTenant,
        }),
      });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <Field
          label={t('menu.categoryForm.name')}
          htmlFor="category-name"
          hint={t('menu.categoryForm.nameHint')}
          error={errors.name}
        >
          <Input
            id="category-name"
            data-autofocus
            required
            maxLength={60}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <fieldset>
          <legend className="text-sm font-medium text-fg">{t('menu.categoryForm.station')}</legend>
          <p className="mt-0.5 text-xs text-fg-muted">{t('menu.categoryForm.stationHint')}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PRINT_STATIONS.map((value) => {
              const StationIcon = STATION_ICONS[value];
              return (
                <label
                  key={value}
                  className={cx(
                    'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3',
                    station === value ? 'border-primary bg-primary-soft/40' : 'border-line',
                  )}
                >
                  <input
                    type="radio"
                    name="category-station"
                    className="mt-0.5 size-4 accent-primary"
                    checked={station === value}
                    onChange={() => setStation(value)}
                  />
                  <StationIcon
                    className="mt-0.5 size-4 shrink-0 text-fg-muted"
                    aria-hidden="true"
                  />
                  <span className="text-sm">
                    <span className="block font-semibold text-fg">
                      {t(`menu.categoryForm.stations.${value}`)}
                    </span>
                    <span className="text-xs text-fg-muted">
                      {t(`menu.categoryForm.stationHints.${value}`)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {category ? (
          <SwitchField
            label={t('menu.categoryForm.active')}
            hint={t('menu.categoryForm.activeHint')}
            checked={isActive}
            onChange={setIsActive}
          />
        ) : null}
      </DialogBody>
      <FormFooter
        busy={busy}
        onCancel={onCancel}
        submitIcon={category ? SAVE_ICON : ADD_ICON}
        submitLabel={t(category ? 'common.actions.save' : 'menu.categoryForm.create')}
      />
    </form>
  );
}

export function DeleteCategoryForm({
  category,
  onCancel,
  onDone,
}: {
  category: MenuAdminCategoryView;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t, locale } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = t(pluralKey(locale, 'menu.deleteCategory.blocked', category.productCount), {
    count: category.productCount,
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await deleteCategoryAction(category.id);
    setBusy(false);
    if (result.ok) onDone(result.data, t('menu.deleteCategory.done', { name: category.name }));
    else if (result.code === 'category_not_empty') setError(t('errors.category_not_empty'));
    else setError(t(`errors.${result.code}`));
  };

  return (
    <form onSubmit={submit}>
      {error || category.productCount > 0 ? (
        <DialogBody>
          <Notice tone="danger">{error ?? blocked}</Notice>
        </DialogBody>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
          <X className="size-4" aria-hidden="true" />
          {t('common.actions.cancel')}
        </Button>
        <Button type="submit" variant="danger" disabled={busy || category.productCount > 0}>
          <Trash2 className="size-4" aria-hidden="true" />
          {busy ? t('common.states.saving') : t('menu.deleteCategory.confirm')}
        </Button>
      </DialogFooter>
    </form>
  );
}

type ProductErrors = {
  name?: string;
  category?: string;
  price?: string;
  groups?: string;
  form?: string;
};

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

export function ProductForm({
  menu,
  product,
  initialCategoryId,
  onCancel,
  onDone,
}: {
  menu: MenuAdminView;
  /** null: new item. */
  product: MenuAdminProductView | null;
  initialCategoryId: string;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(product?.name ?? '');
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? initialCategoryId);
  const [price, setPrice] = useState(() => (product ? amountText(locale, product.priceVnd) : ''));
  const [groupIds, setGroupIds] = useState<readonly string[]>(product?.optionGroupIds ?? []);
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [errors, setErrors] = useState<ProductErrors>({});
  const [busy, setBusy] = useState(false);
  const maxGroups = MENU_LIMITS.optionGroupsPerProduct;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const amount = parseVnd(price, VND_MAX);
    // Groups follow the order set on the Options tab.
    const picked = menu.optionGroups.filter((g) => groupIds.includes(g.id));
    const required = picked.reduce((sum, g) => sum + g.minSelect, 0);
    const problems: ProductErrors = {
      ...(nextName ? {} : { name: t('menu.productForm.nameRequired') }),
      ...(amount === null
        ? { price: t('menu.productForm.priceInvalid', { max: formatVnd(locale, VND_MAX) }) }
        : {}),
      ...(picked.length > maxGroups
        ? { groups: t('menu.productForm.groupsTooMany', { max: maxGroups }) }
        : required > ORDER_LIMITS.optionsPerLine
          ? { groups: t('menu.productForm.groupsTooManyRequired') }
          : {}),
    };
    if (Object.keys(problems).length > 0 || amount === null) {
      setErrors(problems);
      return;
    }
    const optionGroupIds = picked.map((g) => g.id);
    let changes: Record<string, unknown> | null = null;
    if (product) {
      changes = {
        ...(nextName !== product.name ? { name: nextName } : {}),
        ...(categoryId !== product.categoryId ? { categoryId } : {}),
        ...(amount !== product.priceVnd ? { priceVnd: amount } : {}),
        ...(isActive !== product.isActive ? { isActive } : {}),
        ...(sameSet(product.optionGroupIds, optionGroupIds) ? {} : { optionGroupIds }),
      };
      if (Object.keys(changes).length === 0) {
        onCancel();
        return;
      }
    }
    setBusy(true);
    setErrors({});
    const result = product
      ? await updateProductAction(product.id, changes)
      : await createProductAction({
          categoryId,
          name: nextName,
          priceVnd: amount,
          ...(optionGroupIds.length > 0 ? { optionGroupIds } : {}),
        });
    setBusy(false);
    if (result.ok) {
      onDone(
        result.data,
        t(product ? 'menu.productForm.saved' : 'menu.productForm.created', { name: nextName }),
      );
    } else if (result.code === 'product_name_taken') {
      setErrors({ name: t('errors.product_name_taken') });
    } else if (result.code === 'limit_reached') {
      setErrors({
        form: t('menu.productForm.limit', {
          limit: result.detail?.limit ?? MENU_LIMITS.productsPerTenant,
        }),
      });
    } else if (fieldError(result, 'optionGroupIds') === 'too_many_required') {
      setErrors({ groups: t('menu.productForm.groupsTooManyRequired') });
    } else if (fieldError(result, 'categoryId')) {
      setErrors({ category: t('errors.not_found') });
    } else {
      setErrors({ form: t(`errors.${result.code}`) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <Field
          label={t('menu.productForm.name')}
          htmlFor="product-name"
          hint={t('menu.productForm.nameHint')}
          error={errors.name}
        >
          <Input
            id="product-name"
            data-autofocus
            required
            maxLength={120}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('menu.productForm.category')}
            htmlFor="product-category"
            error={errors.category}
          >
            <Select
              id="product-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {menu.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.isActive
                    ? category.name
                    : t('menu.productForm.hiddenCategory', { name: category.name })}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={t('menu.productForm.price')}
            htmlFor="product-price"
            hint={t('menu.productForm.priceHint')}
            error={errors.price}
          >
            <PriceInput
              id="product-price"
              required
              max={VND_MAX}
              placeholder="0"
              aria-invalid={errors.price ? true : undefined}
              value={price}
              onChange={setPrice}
            />
          </Field>
        </div>

        <fieldset aria-describedby="product-groups-hint">
          <legend className="flex w-full items-center justify-between gap-2 text-sm font-medium text-fg">
            {t('menu.productForm.groups')}
            {menu.optionGroups.length > 0 ? (
              <span className="text-xs font-normal text-fg-muted">
                {t('menu.productForm.groupsCount', { count: groupIds.length, max: maxGroups })}
              </span>
            ) : null}
          </legend>
          <p id="product-groups-hint" className="mt-0.5 text-xs text-fg-muted">
            {t('menu.productForm.groupsHint')}
          </p>
          {menu.optionGroups.length === 0 ? (
            <p className="mt-2 rounded-md bg-surface-muted p-3 text-sm text-fg-muted">
              {t('menu.productForm.groupsNone')}
            </p>
          ) : (
            <ul className="mt-2 grid max-h-72 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
              {menu.optionGroups.map((group) => {
                const checked = groupIds.includes(group.id);
                const locked = !checked && groupIds.length >= maxGroups;
                const options = group.options.filter((o) => o.isActive).map((o) => o.name);
                return (
                  <li key={group.id}>
                    <label
                      className={cx(
                        'flex min-h-11 cursor-pointer items-start gap-3 rounded-md border p-3 transition',
                        checked ? 'border-primary bg-primary-soft/40' : 'border-line',
                        locked && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-primary"
                        checked={checked}
                        disabled={locked}
                        onChange={(event) =>
                          setGroupIds((ids) =>
                            event.target.checked
                              ? [...ids, group.id]
                              : ids.filter((id) => id !== group.id),
                          )
                        }
                      />
                      <span className="min-w-0 flex-1 text-sm font-semibold wrap-break-word text-fg">
                        {group.name}
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-normal text-fg-muted">
                          {ruleText(t, group)}
                          {!group.isActive ? (
                            <Badge
                              tone="neutral"
                              icon={<EyeOff className="size-3" aria-hidden="true" />}
                            >
                              {t('menu.hidden')}
                            </Badge>
                          ) : null}
                        </span>
                        {options.length > 0 ? (
                          <span className="mt-0.5 block truncate text-xs font-normal text-fg-muted">
                            {options.join(', ')}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {errors.groups ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errors.groups}
            </p>
          ) : null}
        </fieldset>

        {product ? (
          <SwitchField
            label={t('menu.productForm.active')}
            hint={t('menu.productForm.activeHint')}
            checked={isActive}
            onChange={setIsActive}
          />
        ) : null}
      </DialogBody>
      <FormFooter
        busy={busy}
        onCancel={onCancel}
        submitIcon={product ? SAVE_ICON : ADD_ICON}
        submitLabel={t(product ? 'common.actions.save' : 'menu.productForm.create')}
      />
    </form>
  );
}

export function BranchPricesForm({
  branches,
  product,
  onCancel,
  onDone,
}: {
  /** Branches the viewer manages. */
  branches: MenuAdminView['branches'];
  product: MenuAdminProductView;
  onCancel: () => void;
  onDone: MenuDone;
}) {
  const { t, locale } = useI18n();
  const ownPrice = (branchId: string) =>
    product.branchPrices.find((p) => p.branchId === branchId)?.priceVnd ?? null;
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      branches.map((b) => {
        const own = ownPrice(b.id);
        return [b.id, own === null ? '' : amountText(locale, own)];
      }),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const storePrice = formatVnd(locale, product.priceVnd);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problems: Record<string, string> = {};
    const changed: { branchId: string; priceVnd: number | null }[] = [];
    for (const branch of branches) {
      const text = prices[branch.id]?.trim() ?? '';
      const amount = text === '' ? null : parseVnd(text, VND_MAX);
      if (text !== '' && amount === null) {
        problems[branch.id] = t('menu.branchPrices.invalid', { max: formatVnd(locale, VND_MAX) });
        continue;
      }
      // The store price itself means "no own price".
      const next = amount === product.priceVnd ? null : amount;
      if (next !== ownPrice(branch.id)) changed.push({ branchId: branch.id, priceVnd: next });
    }
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }
    if (changed.length === 0) {
      onCancel();
      return;
    }
    setBusy(true);
    setErrors({});
    const result = await setBranchPricesAction(product.id, { prices: changed });
    setBusy(false);
    if (result.ok) onDone(result.data, t('menu.branchPrices.saved', { name: product.name }));
    else setErrors({ form: t(`errors.${result.code}`) });
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody>
        {errors.form ? <Notice tone="danger">{errors.form}</Notice> : null}
        <ul className="space-y-4">
          {branches.map((branch, index) => {
            const id = `branch-price-${branch.id}`;
            const value = prices[branch.id] ?? '';
            return (
              <li key={branch.id}>
                <Field label={branch.name} htmlFor={id} error={errors[branch.id]}>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <PriceInput
                        id={id}
                        max={VND_MAX}
                        placeholder={t('menu.branchPrices.storePrice')}
                        aria-invalid={errors[branch.id] ? true : undefined}
                        data-autofocus={index === 0 ? true : undefined}
                        value={value}
                        onChange={(next) => setPrices((p) => ({ ...p, [branch.id]: next }))}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      className="px-3"
                      disabled={value === ''}
                      aria-label={t('menu.branchPrices.useStore', { branch: branch.name })}
                      title={t('menu.branchPrices.useStore', { branch: branch.name })}
                      onClick={() => setPrices((p) => ({ ...p, [branch.id]: '' }))}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </Field>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-fg-muted">
          {t('menu.branchPrices.description', { price: storePrice })}
        </p>
      </DialogBody>
      <FormFooter
        busy={busy}
        onCancel={onCancel}
        submitIcon={SAVE_ICON}
        submitLabel={t('common.actions.save')}
      />
    </form>
  );
}
