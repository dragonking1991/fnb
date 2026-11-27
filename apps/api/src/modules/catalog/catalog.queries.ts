import type { MenuView, TableView } from '@fnb/contracts';
import type { Tx } from '../../infra/database/database.js';

export async function readMenu(
  trx: Tx,
  { onlyAvailable }: { onlyAvailable: boolean },
): Promise<MenuView> {
  const categories = await trx
    .selectFrom('menu_categories')
    .select(['id', 'name'])
    .where('is_active', '=', true)
    .orderBy('sort_order')
    .orderBy('name')
    .execute();
  let query = trx
    .selectFrom('products')
    .select(['id', 'category_id', 'name', 'price_vnd', 'is_available'])
    .where('is_active', '=', true);
  if (onlyAvailable) query = query.where('is_available', '=', true);
  const products = await query.orderBy('sort_order').orderBy('name').execute();
  return {
    categories: categories
      .map((c) => ({
        id: c.id,
        name: c.name,
        products: products
          .filter((p) => p.category_id === c.id)
          .map((p) => ({
            id: p.id,
            name: p.name,
            priceVnd: p.price_vnd,
            available: p.is_available,
          })),
      }))
      .filter((c) => c.products.length > 0),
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
