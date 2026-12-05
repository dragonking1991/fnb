import {
  compareNames,
  type MenuCategoryView,
  type MenuOptionGroupView,
  type MenuProductView,
  type MenuView,
  type TableView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import type { Tx } from '../../infra/database/database.js';

/** Catalog display order: position, then name. */
export const byPosition = <T extends { sort_order: number; name: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || compareNames(a.name, b.name);

export function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = map.get(k);
    if (list) list.push(row);
    else map.set(k, [row]);
  }
  return map;
}

interface GroupState {
  readonly view: MenuOptionGroupView;
  readonly position: number;
  /** Active options not sold out in the branch. */
  readonly onSale: number;
}

/**
 * A branch's menu: active products of active categories at the branch's
 * prices, with what is sold out there. A product can be ordered when it is
 * not sold out and each of its required option groups still has enough
 * options on sale. `productIds` narrows the menu to those products (order checks).
 */
export async function readMenu(
  trx: Tx,
  branchId: string,
  { productIds }: { productIds?: readonly string[] } = {},
): Promise<MenuView> {
  if (productIds?.length === 0) return { categories: [], optionGroups: [] };
  const categories = (
    await trx
      .selectFrom('menu_categories')
      .select(['id', 'name', 'sort_order'])
      .where('is_active', '=', true)
      .execute()
  ).sort(byPosition);
  const products = (
    await trx
      .selectFrom('products as p')
      .leftJoin('branch_products as bp', (j) =>
        j
          .onRef('bp.tenant_id', '=', 'p.tenant_id')
          .on('bp.branch_id', '=', branchId)
          .onRef('bp.product_id', '=', 'p.id'),
      )
      .select([
        'p.id',
        'p.category_id',
        'p.name',
        'p.sort_order',
        sql<number>`COALESCE(bp.price_vnd, p.price_vnd)`.as('price_vnd'),
        sql<boolean>`COALESCE(bp.is_available, true)`.as('on_sale'),
      ])
      .where('p.is_active', '=', true)
      .$if(productIds !== undefined, (q) => q.where('p.id', 'in', productIds!))
      .execute()
  ).sort(byPosition);
  const links = await trx
    .selectFrom('product_modifier_groups')
    .select(['product_id', 'group_id'])
    .$if(productIds !== undefined, (q) => q.where('product_id', 'in', productIds!))
    .execute();
  const linkedGroupIds = [...new Set(links.map((l) => l.group_id))];
  const groups =
    linkedGroupIds.length === 0
      ? []
      : (
          await trx
            .selectFrom('modifier_groups')
            .select(['id', 'name', 'min_select', 'max_select', 'sort_order'])
            .where('is_active', '=', true)
            .where('id', 'in', linkedGroupIds)
            .execute()
        ).sort(byPosition);
  const options =
    groups.length === 0
      ? []
      : (
          await trx
            .selectFrom('modifiers as m')
            .leftJoin('branch_modifiers as bm', (j) =>
              j
                .onRef('bm.tenant_id', '=', 'm.tenant_id')
                .on('bm.branch_id', '=', branchId)
                .onRef('bm.modifier_id', '=', 'm.id'),
            )
            .select([
              'm.id',
              'm.group_id',
              'm.name',
              'm.price_vnd',
              'm.sort_order',
              sql<boolean>`COALESCE(bm.is_available, true)`.as('available'),
            ])
            .where('m.is_active', '=', true)
            .where(
              'm.group_id',
              'in',
              groups.map((g) => g.id),
            )
            .execute()
        ).sort(byPosition);

  const optionsByGroup = groupBy(options, (o) => o.group_id);
  const groupStates = new Map<string, GroupState>(
    groups.map((g, position) => {
      const own = optionsByGroup.get(g.id) ?? [];
      return [
        g.id,
        {
          position,
          onSale: own.filter((o) => o.available).length,
          view: {
            id: g.id,
            name: g.name,
            minSelect: g.min_select,
            maxSelect: g.max_select,
            options: own.map((o) => ({
              id: o.id,
              name: o.name,
              priceVnd: o.price_vnd,
              available: o.available,
            })),
          },
        },
      ];
    }),
  );

  const linksByProduct = groupBy(links, (l) => l.product_id);
  const productView = (p: (typeof products)[number]): MenuProductView => {
    const linked = (linksByProduct.get(p.id) ?? [])
      .flatMap((link) => {
        const group = groupStates.get(link.group_id);
        return group ? [group] : [];
      })
      .sort((a, b) => a.position - b.position);
    const fillable = linked.every((group) => group.onSale >= group.view.minSelect);
    return {
      id: p.id,
      name: p.name,
      priceVnd: p.price_vnd,
      available: p.on_sale && fillable,
      soldOut: !p.on_sale,
      optionGroupIds: linked
        .filter((group) => group.view.options.length > 0)
        .map((group) => group.view.id),
    };
  };

  const productsByCategory = groupBy(products, (p) => p.category_id);
  const categoryViews: MenuCategoryView[] = categories.flatMap((c) => {
    const list = productsByCategory.get(c.id);
    return list ? [{ id: c.id, name: c.name, products: list.map(productView) }] : [];
  });
  const offered = new Set(
    categoryViews.flatMap((c) => c.products.flatMap((p) => p.optionGroupIds)),
  );
  return {
    categories: categoryViews,
    optionGroups: groups.filter((g) => offered.has(g.id)).map((g) => groupStates.get(g.id)!.view),
  };
}

export async function readTables(trx: Tx, branchId: string): Promise<TableView[]> {
  const rows = await trx
    .selectFrom('dining_tables as t')
    .leftJoin('areas as a', (j) =>
      j
        .onRef('a.tenant_id', '=', 't.tenant_id')
        .onRef('a.branch_id', '=', 't.branch_id')
        .onRef('a.id', '=', 't.area_id'),
    )
    .select(['t.id', 't.name', 't.area_id', 'a.name as area_name', 't.seats', 't.status'])
    .where('t.branch_id', '=', branchId)
    .where('t.is_active', '=', true)
    .orderBy('a.sort_order')
    .orderBy('t.sort_order')
    .orderBy('t.name')
    .execute();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    areaId: r.area_id,
    areaName: r.area_name,
    seats: r.seats,
    status: r.status,
  }));
}
