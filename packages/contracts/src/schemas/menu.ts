import { z } from 'zod';
import { hasNoDuplicates, idList, plainText, uuidSchema, vndSchema } from './common.js';
import { FLOOR_LIMITS, nameKey } from './floor.js';
import { PRINT_STATIONS, type PrintStation } from './printing.js';

/**
 * Caps per tenant (abuse and accident guard). The database enforces the same
 * numbers for the runtime role (migration 0009) — change both.
 */
export const MENU_LIMITS = {
  categoriesPerTenant: 100,
  productsPerTenant: 1000,
  optionGroupsPerTenant: 100,
  optionsPerGroup: 30,
  optionGroupsPerProduct: 10,
  /** Highest "pick at least / at most" of a group. */
  selectMax: 10,
  optionPriceMax: 100_000_000,
  /** Products and options switched by one sold-out request. */
  itemsPerUpdate: 100,
} as const;

export const categoryNameSchema = plainText(60);
export const productNameSchema = plainText(120);
export const optionGroupNameSchema = plainText(60);
export const optionNameSchema = plainText(60);
export const optionPriceSchema = z.int().min(0).max(MENU_LIMITS.optionPriceMax);
const minSelectSchema = z.int().min(0).max(MENU_LIMITS.selectMax);
const maxSelectSchema = z.int().min(1).max(MENU_LIMITS.selectMax);

const hasChanges = (v: Record<string, unknown>) => Object.values(v).some((x) => x !== undefined);
const minNotAboveMax = (v: { minSelect?: number | undefined; maxSelect?: number | undefined }) =>
  v.minSelect === undefined || v.maxSelect === undefined || v.minSelect <= v.maxSelect;

export const menuItemParamsSchema = z.strictObject({ id: uuidSchema });
export const optionParamsSchema = z.strictObject({ groupId: uuidSchema, optionId: uuidSchema });

// ---------------------------------------------------------------------------
// Catalog administration (shared by every branch)
// ---------------------------------------------------------------------------

export const createCategoryRequestSchema = z.strictObject({
  name: categoryNameSchema,
  station: z.enum(PRINT_STATIONS).default('kitchen'),
});
export type CreateCategoryRequest = z.infer<typeof createCategoryRequestSchema>;

export const updateCategoryRequestSchema = z
  .strictObject({
    name: categoryNameSchema.optional(),
    isActive: z.boolean().optional(),
    station: z.enum(PRINT_STATIONS).optional(),
  })
  .refine(hasChanges, 'empty_update');
export type UpdateCategoryRequest = z.infer<typeof updateCategoryRequestSchema>;

/** Option groups a product offers ([] = none); they show in the store-wide group order. */
const productGroupsSchema = idList(MENU_LIMITS.optionGroupsPerProduct, 0);

export const createProductRequestSchema = z.strictObject({
  categoryId: uuidSchema,
  name: productNameSchema,
  priceVnd: vndSchema,
  optionGroupIds: productGroupsSchema.optional(),
});
export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;

export const updateProductRequestSchema = z
  .strictObject({
    categoryId: uuidSchema.optional(),
    name: productNameSchema.optional(),
    priceVnd: vndSchema.optional(),
    /** false = hidden from every menu (kept for order history). */
    isActive: z.boolean().optional(),
    optionGroupIds: productGroupsSchema.optional(),
  })
  .refine(hasChanges, 'empty_update');
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;

export const createOptionRequestSchema = z.strictObject({
  name: optionNameSchema,
  priceVnd: optionPriceSchema,
});
export type CreateOptionRequest = z.infer<typeof createOptionRequestSchema>;

export const createOptionGroupRequestSchema = z
  .strictObject({
    name: optionGroupNameSchema,
    minSelect: minSelectSchema,
    maxSelect: maxSelectSchema,
    options: z
      .array(createOptionRequestSchema)
      .min(1)
      .max(MENU_LIMITS.optionsPerGroup)
      .refine(
        (o) =>
          hasNoDuplicates(
            o.map((x) => x.name),
            nameKey,
          ),
        'duplicate_names',
      ),
  })
  .refine(minNotAboveMax, { message: 'min_above_max', path: ['minSelect'] })
  .refine((v) => v.minSelect <= v.options.length, {
    message: 'min_above_options',
    path: ['minSelect'],
  });
export type CreateOptionGroupRequest = z.infer<typeof createOptionGroupRequestSchema>;

export const updateOptionGroupRequestSchema = z
  .strictObject({
    name: optionGroupNameSchema.optional(),
    minSelect: minSelectSchema.optional(),
    maxSelect: maxSelectSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(hasChanges, 'empty_update')
  .refine(minNotAboveMax, { message: 'min_above_max', path: ['minSelect'] });
export type UpdateOptionGroupRequest = z.infer<typeof updateOptionGroupRequestSchema>;

export const updateOptionRequestSchema = z
  .strictObject({
    name: optionNameSchema.optional(),
    priceVnd: optionPriceSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(hasChanges, 'empty_update');
export type UpdateOptionRequest = z.infer<typeof updateOptionRequestSchema>;

/** New display order: every listed id gets its list position (unknown ids are rejected). */
export const reorderMenuRequestSchema = z
  .strictObject({
    categoryIds: idList(MENU_LIMITS.categoriesPerTenant).optional(),
    /** Products of one category. */
    productIds: idList(MENU_LIMITS.productsPerTenant).optional(),
    optionGroupIds: idList(MENU_LIMITS.optionGroupsPerTenant).optional(),
    /** Options of one group. */
    optionIds: idList(MENU_LIMITS.optionsPerGroup).optional(),
  })
  .refine(hasChanges, 'empty_update');
export type ReorderMenuRequest = z.infer<typeof reorderMenuRequestSchema>;

// ---------------------------------------------------------------------------
// Branch settings: own prices and sold-out items
// ---------------------------------------------------------------------------

export const branchPricesRequestSchema = z.strictObject({
  prices: z
    .array(
      z.strictObject({
        branchId: uuidSchema,
        /** null = the store price. */
        priceVnd: vndSchema.nullable(),
      }),
    )
    .min(1)
    .max(FLOOR_LIMITS.branchesPerTenant)
    .refine((p) => hasNoDuplicates(p.map((x) => x.branchId)), 'duplicate_ids'),
});
export type BranchPricesRequest = z.infer<typeof branchPricesRequestSchema>;

export const MENU_ITEM_KINDS = ['product', 'option'] as const;
export type MenuItemKind = (typeof MENU_ITEM_KINDS)[number];

/** Sold out (available: false) or back on sale, in one branch. */
export const updateAvailabilityRequestSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({ kind: z.enum(MENU_ITEM_KINDS), id: uuidSchema, available: z.boolean() }),
    )
    .min(1)
    .max(MENU_LIMITS.itemsPerUpdate)
    .refine((items) => hasNoDuplicates(items.map((i) => i.id)), 'duplicate_ids'),
});
export type UpdateAvailabilityRequest = z.infer<typeof updateAvailabilityRequestSchema>;

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

export interface MenuOptionView {
  readonly id: string;
  readonly name: string;
  readonly priceVnd: number;
  /** False while sold out in this branch. */
  readonly available: boolean;
}

export interface MenuOptionGroupView {
  readonly id: string;
  readonly name: string;
  /** Pick at least / at most this many (0 = optional). */
  readonly minSelect: number;
  readonly maxSelect: number;
  /** In display order. */
  readonly options: readonly MenuOptionView[];
}

export interface MenuProductView {
  readonly id: string;
  readonly name: string;
  /** Price in this branch. */
  readonly priceVnd: number;
  /** Can be ordered now: not sold out and every required group has enough options left. */
  readonly available: boolean;
  /** Marked sold out in this branch. */
  readonly soldOut: boolean;
  /** Option groups offered, in display order (see {@link MenuView.optionGroups}). */
  readonly optionGroupIds: readonly string[];
}

export interface MenuCategoryView {
  readonly id: string;
  readonly name: string;
  readonly products: readonly MenuProductView[];
}

/** A branch's menu: what staff and guests order from. */
export interface MenuView {
  readonly categories: readonly MenuCategoryView[];
  /** Groups offered by the listed products. */
  readonly optionGroups: readonly MenuOptionGroupView[];
}

export interface MenuAdminCategoryView {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  /** Which printer its dishes' ticket lines go to. */
  readonly station: PrintStation;
  /** Products filed under it, hidden ones included (only empty categories can be deleted). */
  readonly productCount: number;
}

export interface MenuAdminProductView {
  readonly id: string;
  readonly categoryId: string;
  readonly name: string;
  /** Store price. */
  readonly priceVnd: number;
  readonly isActive: boolean;
  readonly optionGroupIds: readonly string[];
  /** Own prices of the branches listed in {@link MenuAdminView.branches}. */
  readonly branchPrices: readonly { readonly branchId: string; readonly priceVnd: number }[];
}

export interface MenuAdminOptionView {
  readonly id: string;
  readonly name: string;
  readonly priceVnd: number;
  readonly isActive: boolean;
}

export interface MenuAdminOptionGroupView {
  readonly id: string;
  readonly name: string;
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly isActive: boolean;
  readonly options: readonly MenuAdminOptionView[];
  /** Products offering the group. */
  readonly productCount: number;
}

/** Everything in display order. */
export interface MenuAdminView {
  readonly categories: readonly MenuAdminCategoryView[];
  readonly products: readonly MenuAdminProductView[];
  readonly optionGroups: readonly MenuAdminOptionGroupView[];
  /** Active branches the viewer manages (own prices, sold-out items). */
  readonly branches: readonly { readonly id: string; readonly name: string }[];
  /** The catalog is shared by every branch: only staff covering all branches change it. */
  readonly canManageCatalog: boolean;
}

/** Realtime `menu.changed`: reload the menu (no `branchId` = every branch). */
export interface MenuChangedEvent {
  readonly branchId?: string;
}

// ---------------------------------------------------------------------------
// Options of an order line (shared by the API and the ordering screens)
// ---------------------------------------------------------------------------

type GroupLookup = ReadonlyMap<string, MenuOptionGroupView>;
type ProductOptions = Pick<MenuProductView, 'optionGroupIds'>;

export const optionGroupIndex = (menu: Pick<MenuView, 'optionGroups'>): GroupLookup =>
  new Map(menu.optionGroups.map((g) => [g.id, g]));

/**
 * What is wrong with the options picked for a line of `product`, as validation
 * messages: `option_unavailable:<optionId>` (not offered for the product, or
 * sold out), `option_required:<groupId>` (too few), `option_too_many:<groupId>`.
 * Empty when the picks are valid.
 */
export function checkOptionPicks(
  product: ProductOptions,
  groups: GroupLookup,
  optionIds: readonly string[],
): string[] {
  const problems: string[] = [];
  const counts = new Map<string, number>();
  for (const id of optionIds) {
    let groupId: string | undefined;
    for (const gid of product.optionGroupIds) {
      const option = groups.get(gid)?.options.find((o) => o.id === id);
      if (option) {
        if (option.available) groupId = gid;
        break;
      }
    }
    if (groupId === undefined) problems.push(`option_unavailable:${id}`);
    else counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
  }
  for (const gid of product.optionGroupIds) {
    const group = groups.get(gid);
    if (!group) continue;
    const picked = counts.get(gid) ?? 0;
    if (picked < group.minSelect) problems.push(`option_required:${gid}`);
    else if (picked > group.maxSelect) problems.push(`option_too_many:${gid}`);
  }
  return problems;
}

/**
 * Options preselected when a product is added in one go (voice drafts, quick
 * add): the first available options of each required group, up to its
 * minimum. Null when a required group cannot be filled.
 */
export function defaultOptionIds(product: ProductOptions, groups: GroupLookup): string[] | null {
  const picked: string[] = [];
  for (const gid of product.optionGroupIds) {
    const group = groups.get(gid);
    if (!group || group.minSelect === 0) continue;
    const options = group.options.filter((o) => o.available).slice(0, group.minSelect);
    if (options.length < group.minSelect) return null;
    picked.push(...options.map((o) => o.id));
  }
  return picked;
}

/** The picked options in menu order, with their group (for display). */
export function pickedOptions(
  product: ProductOptions,
  groups: GroupLookup,
  optionIds: readonly string[],
): { readonly group: MenuOptionGroupView; readonly option: MenuOptionView }[] {
  const ids = new Set(optionIds);
  const out: { group: MenuOptionGroupView; option: MenuOptionView }[] = [];
  for (const gid of product.optionGroupIds) {
    const group = groups.get(gid);
    for (const option of group?.options ?? []) {
      if (ids.has(option.id)) out.push({ group: group!, option });
    }
  }
  return out;
}

/** Unit price with the picked options — for display; the server prices every order. */
export function unitPriceWithOptions(
  product: Pick<MenuProductView, 'priceVnd' | 'optionGroupIds'>,
  groups: GroupLookup,
  optionIds: readonly string[],
): number {
  return pickedOptions(product, groups, optionIds).reduce(
    (sum, { option }) => sum + option.priceVnd,
    product.priceVnd,
  );
}
