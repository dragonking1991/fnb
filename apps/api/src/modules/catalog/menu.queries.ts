import { compareNames, type MenuAdminView } from '@fnb/contracts';
import { sql } from 'kysely';
import type { Principal } from '../../common/security/principal.js';
import type { Tx } from '../../infra/database/database.js';
import { byPosition, groupBy } from './catalog.queries.js';

/** Serialises catalog changes of one tenant (names, caps and positions are checked under it). */
export async function lockMenu(trx: Tx): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('menu:' || current_setting('app.tenant_id')))`.execute(
    trx,
  );
}

/** The whole catalog (hidden items included) and the viewer's branch prices. */
export async function loadMenuAdmin(trx: Tx, principal: Principal): Promise<MenuAdminView> {
  const categories = (
    await trx
      .selectFrom('menu_categories')
      .select(['id', 'name', 'is_active', 'sort_order', 'station'])
      .execute()
  ).sort(byPosition);
  const products = await trx
    .selectFrom('products')
    .select(['id', 'category_id', 'name', 'price_vnd', 'is_active', 'sort_order'])
    .execute();
  const groups = (
    await trx
      .selectFrom('modifier_groups')
      .select(['id', 'name', 'min_select', 'max_select', 'is_active', 'sort_order'])
      .execute()
  ).sort(byPosition);
  const options = (
    await trx
      .selectFrom('modifiers')
      .select(['id', 'group_id', 'name', 'price_vnd', 'is_active', 'sort_order'])
      .execute()
  ).sort(byPosition);
  const links = await trx
    .selectFrom('product_modifier_groups')
    .select(['product_id', 'group_id'])
    .execute();
  const branches =
    principal.branchIds.length === 0
      ? []
      : (
          await trx
            .selectFrom('branches')
            .select(['id', 'name'])
            .where('is_active', '=', true)
            .where('id', 'in', principal.branchIds)
            .execute()
        ).sort((a, b) => compareNames(a.name, b.name));
  const prices =
    branches.length === 0
      ? []
      : await trx
          .selectFrom('branch_products')
          .select(['product_id', 'branch_id', 'price_vnd'])
          .where('price_vnd', 'is not', null)
          .where(
            'branch_id',
            'in',
            branches.map((b) => b.id),
          )
          .$narrowType<{ price_vnd: number }>()
          .execute();

  const categoryPosition = new Map(categories.map((c, i) => [c.id, i]));
  const groupPosition = new Map(groups.map((g, i) => [g.id, i]));
  const branchPosition = new Map(branches.map((b, i) => [b.id, i]));
  const productsByCategory = groupBy(products, (p) => p.category_id);
  const linksByProduct = groupBy(links, (l) => l.product_id);
  const linksByGroup = groupBy(links, (l) => l.group_id);
  const optionsByGroup = groupBy(options, (o) => o.group_id);
  const pricesByProduct = groupBy(prices, (p) => p.product_id);

  return {
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      isActive: c.is_active,
      station: c.station,
      productCount: productsByCategory.get(c.id)?.length ?? 0,
    })),
    products: products
      .sort(
        (a, b) =>
          categoryPosition.get(a.category_id)! - categoryPosition.get(b.category_id)! ||
          byPosition(a, b),
      )
      .map((p) => ({
        id: p.id,
        categoryId: p.category_id,
        name: p.name,
        priceVnd: p.price_vnd,
        isActive: p.is_active,
        optionGroupIds: (linksByProduct.get(p.id) ?? [])
          .map((l) => l.group_id)
          .sort((a, b) => groupPosition.get(a)! - groupPosition.get(b)!),
        branchPrices: (pricesByProduct.get(p.id) ?? [])
          .sort((a, b) => branchPosition.get(a.branch_id)! - branchPosition.get(b.branch_id)!)
          .map((bp) => ({ branchId: bp.branch_id, priceVnd: bp.price_vnd })),
      })),
    optionGroups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      minSelect: g.min_select,
      maxSelect: g.max_select,
      isActive: g.is_active,
      options: (optionsByGroup.get(g.id) ?? []).map((o) => ({
        id: o.id,
        name: o.name,
        priceVnd: o.price_vnd,
        isActive: o.is_active,
      })),
      productCount: linksByGroup.get(g.id)?.length ?? 0,
    })),
    branches,
    canManageCatalog: principal.branchScope === '*',
  };
}
