import { Injectable } from '@nestjs/common';
import {
  MENU_LIMITS,
  ORDER_LIMITS,
  nameKey,
  type BranchPricesRequest,
  type CreateCategoryRequest,
  type CreateOptionGroupRequest,
  type CreateOptionRequest,
  type CreateProductRequest,
  type ErrorCode,
  type MenuAdminView,
  type MenuView,
  type ReorderMenuRequest,
  type UpdateAvailabilityRequest,
  type UpdateCategoryRequest,
  type UpdateOptionGroupRequest,
  type UpdateOptionRequest,
  type UpdateProductRequest,
} from '@fnb/contracts';
import { sql, type Updateable } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { canAccessBranch, contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type {
  MenuCategoriesTable,
  ModifierGroupsTable,
  ModifiersTable,
  ProductsTable,
} from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { limitReached, rethrowUnique } from '../floor/floor.queries.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { readMenu } from './catalog.queries.js';
import { loadMenuAdmin, lockMenu } from './menu.queries.js';

/** Items quoted in one audit record (records are capped at 16 KB). */
const SAMPLE = 20;

const invalid = (path: string, message: string) => ApiError.validation([{ path, message }]);

function assertNameFree(
  rows: readonly { id: string; name: string }[],
  name: string,
  code: Extract<ErrorCode, `${string}_name_taken`>,
  exceptId?: string,
): void {
  const key = nameKey(name);
  if (rows.some((r) => r.id !== exceptId && nameKey(r.name) === key)) throw ApiError.conflict(code);
}

/** Position after the last of these rows. */
const nextPosition = (rows: readonly { sort_order: number }[]) =>
  rows.reduce((max, r) => Math.max(max, r.sort_order + 1), 0);

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && b.every((x) => a.includes(x));

/** The catalog is shared by every branch: only staff covering all of them change it. */
function requireStoreWide(principal: Principal): void {
  if (principal.branchScope !== '*') throw ApiError.forbidden('branch_forbidden');
}

/** Gives every listed row its list position; unknown ids fail. */
async function reposition(
  trx: Tx,
  table: 'menu_categories' | 'products' | 'modifier_groups' | 'modifiers',
  ids: readonly string[],
  path: string,
): Promise<void> {
  const result = await sql`
    UPDATE ${sql.table(table)} AS x
       SET sort_order = o.position
      FROM unnest(${[...ids]}::uuid[]) WITH ORDINALITY AS o(id, position)
     WHERE x.id = o.id`.execute(trx);
  if (Number(result.numAffectedRows ?? 0) !== ids.length) throw invalid(path, 'unknown_id');
}

/**
 * Option groups a product will offer: they exist, and one line can hold all
 * their required options together.
 */
async function assertOfferable(trx: Tx, groupIds: readonly string[]): Promise<void> {
  if (groupIds.length === 0) return;
  const groups = await trx
    .selectFrom('modifier_groups')
    .select(['id', 'min_select'])
    .where('id', 'in', groupIds)
    .execute();
  if (groups.length !== groupIds.length) throw invalid('optionGroupIds', 'unknown_id');
  const required = groups.reduce((sum, g) => sum + g.min_select, 0);
  if (required > ORDER_LIMITS.optionsPerLine) throw invalid('optionGroupIds', 'too_many_required');
}

/** Raising a group's minimum keeps every product offering it orderable on one line. */
async function assertMinimumFits(trx: Tx, groupId: string, minSelect: number): Promise<void> {
  const { rows } = await sql<{ over: boolean }>`
    SELECT EXISTS (
      SELECT 1
        FROM product_modifier_groups pg
        JOIN modifier_groups g ON g.tenant_id = pg.tenant_id AND g.id = pg.group_id
       WHERE pg.product_id IN (SELECT product_id FROM product_modifier_groups
                                WHERE group_id = ${groupId}::uuid)
       GROUP BY pg.product_id
      HAVING sum(CASE WHEN g.id = ${groupId}::uuid THEN ${minSelect}::int ELSE g.min_select END)
             > ${ORDER_LIMITS.optionsPerLine}::int
    ) AS over`.execute(trx);
  if (rows[0]?.over) throw invalid('minSelect', 'too_many_required');
}

interface AuditTarget {
  readonly entityType: 'menu' | 'menu_category' | 'product' | 'option_group' | 'option';
  readonly entityId?: string;
  readonly branchId?: string;
  readonly data: Record<string, unknown>;
}

/**
 * Menu management. The catalog (categories, products, option groups) is one
 * list for the whole store, changed only by staff covering every branch;
 * branch staff set their branches' own prices and sold-out items. Catalog
 * changes of a tenant are serialised (names, caps and positions are checked
 * under the lock), audited, and tell every screen to reload its menu.
 */
@Injectable()
export class MenuService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  overview(principal: Principal): Promise<MenuAdminView> {
    return this.db.withTenant(contextOf(principal), (trx) => loadMenuAdmin(trx, principal));
  }

  createCategory(
    principal: Principal,
    input: CreateCategoryRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const categories = await trx
        .selectFrom('menu_categories')
        .select(['id', 'name', 'sort_order'])
        .execute();
      if (categories.length >= MENU_LIMITS.categoriesPerTenant)
        throw limitReached(MENU_LIMITS.categoriesPerTenant);
      assertNameFree(categories, input.name, 'category_name_taken');
      const { id } = await trx
        .insertInto('menu_categories')
        .values({
          tenant_id: principal.tenantId,
          name: input.name,
          sort_order: nextPosition(categories),
          station: input.station,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('category_name_taken'));
      await this.record(trx, principal, meta, 'menu.category_created', {
        entityType: 'menu_category',
        entityId: id,
        data: { name: input.name, station: input.station },
      });
    });
  }

  updateCategory(
    principal: Principal,
    id: string,
    input: UpdateCategoryRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const categories = await trx
        .selectFrom('menu_categories')
        .select(['id', 'name', 'is_active', 'station'])
        .execute();
      const current = categories.find((c) => c.id === id);
      if (!current) throw ApiError.notFound();
      const patch: Updateable<MenuCategoriesTable> = {};
      if (input.name !== undefined && input.name !== current.name) {
        assertNameFree(categories, input.name, 'category_name_taken', id);
        patch.name = input.name;
      }
      if (input.isActive !== undefined && input.isActive !== current.is_active)
        patch.is_active = input.isActive;
      if (input.station !== undefined && input.station !== current.station)
        patch.station = input.station;
      if (Object.keys(patch).length === 0) return;
      await trx
        .updateTable('menu_categories')
        .set(patch)
        .where('id', '=', id)
        .execute()
        .catch(rethrowUnique('category_name_taken'));
      await this.record(trx, principal, meta, 'menu.category_updated', {
        entityType: 'menu_category',
        entityId: id,
        data: {
          name: current.name,
          changes: { name: patch.name, isActive: patch.is_active, station: patch.station },
        },
      });
    });
  }

  /** Only empty categories go; products are hidden instead (order history points at them). */
  deleteCategory(principal: Principal, id: string, meta: ClientMeta): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const current = await trx
        .selectFrom('menu_categories')
        .select(['id', 'name'])
        .where('id', '=', id)
        .executeTakeFirst();
      if (!current) throw ApiError.notFound();
      const used = await trx
        .selectFrom('products')
        .select('id')
        .where('category_id', '=', id)
        .limit(1)
        .executeTakeFirst();
      if (used) throw ApiError.conflict('category_not_empty');
      await trx.deleteFrom('menu_categories').where('id', '=', id).execute();
      await this.record(trx, principal, meta, 'menu.category_deleted', {
        entityType: 'menu_category',
        entityId: id,
        data: { name: current.name },
      });
    });
  }

  createProduct(
    principal: Principal,
    input: CreateProductRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const products = await trx
        .selectFrom('products')
        .select(['id', 'name', 'category_id', 'sort_order'])
        .execute();
      if (products.length >= MENU_LIMITS.productsPerTenant)
        throw limitReached(MENU_LIMITS.productsPerTenant);
      assertNameFree(products, input.name, 'product_name_taken');
      await this.assertCategory(trx, input.categoryId);
      const groupIds = input.optionGroupIds ?? [];
      await assertOfferable(trx, groupIds);
      const { id } = await trx
        .insertInto('products')
        .values({
          tenant_id: principal.tenantId,
          category_id: input.categoryId,
          name: input.name,
          price_vnd: input.priceVnd,
          sort_order: nextPosition(products.filter((p) => p.category_id === input.categoryId)),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('product_name_taken'));
      await this.link(trx, principal, id, groupIds);
      await this.record(trx, principal, meta, 'menu.product_created', {
        entityType: 'product',
        entityId: id,
        data: {
          name: input.name,
          priceVnd: input.priceVnd,
          categoryId: input.categoryId,
          optionGroupIds: groupIds,
        },
      });
    });
  }

  updateProduct(
    principal: Principal,
    id: string,
    input: UpdateProductRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const products = await trx
        .selectFrom('products')
        .select(['id', 'name', 'category_id', 'price_vnd', 'is_active', 'sort_order'])
        .execute();
      const current = products.find((p) => p.id === id);
      if (!current) throw ApiError.notFound();
      const patch: Updateable<ProductsTable> = {};
      const changes: Record<string, unknown> = {};
      if (input.name !== undefined && input.name !== current.name) {
        assertNameFree(products, input.name, 'product_name_taken', id);
        patch.name = changes.name = input.name;
      }
      if (input.priceVnd !== undefined && input.priceVnd !== current.price_vnd) {
        patch.price_vnd = input.priceVnd;
        changes.priceVnd = { from: current.price_vnd, to: input.priceVnd };
      }
      if (input.isActive !== undefined && input.isActive !== current.is_active)
        patch.is_active = changes.isActive = input.isActive;
      if (input.categoryId !== undefined && input.categoryId !== current.category_id) {
        await this.assertCategory(trx, input.categoryId);
        patch.category_id = changes.categoryId = input.categoryId;
        patch.sort_order = nextPosition(products.filter((p) => p.category_id === input.categoryId));
      }
      if (input.optionGroupIds !== undefined) {
        const links = await trx
          .selectFrom('product_modifier_groups')
          .select('group_id')
          .where('product_id', '=', id)
          .execute();
        const linked = links.map((l) => l.group_id);
        if (!sameSet(linked, input.optionGroupIds)) {
          await assertOfferable(trx, input.optionGroupIds);
          await trx.deleteFrom('product_modifier_groups').where('product_id', '=', id).execute();
          await this.link(trx, principal, id, input.optionGroupIds);
          changes.optionGroupIds = input.optionGroupIds;
        }
      }
      if (Object.keys(changes).length === 0) return;
      if (Object.keys(patch).length > 0) {
        await trx
          .updateTable('products')
          .set(patch)
          .where('id', '=', id)
          .execute()
          .catch(rethrowUnique('product_name_taken'));
      }
      await this.record(trx, principal, meta, 'menu.product_updated', {
        entityType: 'product',
        entityId: id,
        data: { name: current.name, changes },
      });
    });
  }

  /**
   * A product's own price in some branches (null or the store price = follow
   * the store price). Branch managers may set it for their own branches.
   */
  async setBranchPrices(
    principal: Principal,
    productId: string,
    input: BranchPricesRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    const branchIds = input.prices.map((p) => p.branchId);
    if (!branchIds.every((id) => canAccessBranch(principal, id)))
      throw ApiError.forbidden('branch_forbidden');
    const { view, changed } = await this.db.withTenant(contextOf(principal), async (trx) => {
      const product = await trx
        .selectFrom('products')
        .select(['id', 'name', 'price_vnd'])
        .where('id', '=', productId)
        .executeTakeFirst();
      if (!product) throw ApiError.notFound();
      const current = await trx
        .selectFrom('branch_products')
        .select(['branch_id', 'price_vnd'])
        .where('product_id', '=', productId)
        .where('branch_id', 'in', branchIds)
        .execute();
      const before = new Map(current.map((row) => [row.branch_id, row.price_vnd]));
      // null on either side = the store price.
      const changes = input.prices.flatMap(({ branchId, priceVnd }) => {
        const from = before.get(branchId) ?? null;
        const to = priceVnd === product.price_vnd ? null : priceVnd;
        return from === to ? [] : [{ branchId, from, to }];
      });
      if (changes.length > 0) {
        const stamp = { updated_at: new Date(), updated_by: principal.userId };
        await trx
          .insertInto('branch_products')
          .values(
            changes.map((c) => ({
              tenant_id: principal.tenantId,
              branch_id: c.branchId,
              product_id: productId,
              price_vnd: c.to,
              ...stamp,
            })),
          )
          .onConflict((oc) =>
            oc.columns(['tenant_id', 'branch_id', 'product_id']).doUpdateSet((eb) => ({
              price_vnd: eb.ref('excluded.price_vnd'),
              updated_at: eb.ref('excluded.updated_at'),
              updated_by: eb.ref('excluded.updated_by'),
            })),
          )
          .execute();
        await trx
          .deleteFrom('branch_products')
          .where('product_id', '=', productId)
          .where(
            'branch_id',
            'in',
            changes.map((c) => c.branchId),
          )
          .where('price_vnd', 'is', null)
          .where('is_available', '=', true)
          .execute();
        await this.record(trx, principal, meta, 'menu.branch_prices_updated', {
          entityType: 'product',
          entityId: productId,
          data: { name: product.name, storePriceVnd: product.price_vnd, changes },
        });
      }
      return {
        view: await loadMenuAdmin(trx, principal),
        changed: changes.map((c) => c.branchId),
      };
    });
    for (const branchId of changed) {
      this.realtime.emit(rooms.branchStaff(principal.tenantId, branchId), 'menu.changed', {
        branchId,
      });
    }
    return view;
  }

  /** Sold out (or back on sale) in one branch; answers with the branch's menu. */
  async updateAvailability(
    principal: Principal,
    branchId: string,
    input: UpdateAvailabilityRequest,
    meta: ClientMeta,
  ): Promise<MenuView> {
    const ids = (kind: 'product' | 'option', available: boolean) =>
      input.items.filter((i) => i.kind === kind && i.available === available).map((i) => i.id);
    const menu = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const productIds = input.items.filter((i) => i.kind === 'product').map((i) => i.id);
      const optionIds = input.items.filter((i) => i.kind === 'option').map((i) => i.id);
      const products =
        productIds.length === 0
          ? []
          : await trx
              .selectFrom('products')
              .select(['id', 'name'])
              .where('id', 'in', productIds)
              .execute();
      const options =
        optionIds.length === 0
          ? []
          : await trx
              .selectFrom('modifiers')
              .select(['id', 'name'])
              .where('id', 'in', optionIds)
              .execute();
      if (products.length !== productIds.length || options.length !== optionIds.length)
        throw invalid('items', 'unknown_id');

      const stamp = { updated_at: new Date(), updated_by: principal.userId };
      const keys = { tenant_id: principal.tenantId, branch_id: branchId };
      const soldOutProducts = ids('product', false);
      if (soldOutProducts.length > 0) {
        await trx
          .insertInto('branch_products')
          .values(
            soldOutProducts.map((id) => ({
              ...keys,
              product_id: id,
              is_available: false,
              ...stamp,
            })),
          )
          .onConflict((oc) =>
            oc
              .columns(['tenant_id', 'branch_id', 'product_id'])
              .doUpdateSet({ is_available: false, ...stamp }),
          )
          .execute();
      }
      const backProducts = ids('product', true);
      if (backProducts.length > 0) {
        await trx
          .updateTable('branch_products')
          .set({ is_available: true, ...stamp })
          .where('branch_id', '=', branchId)
          .where('product_id', 'in', backProducts)
          .execute();
        // Rows back at the store default are removed (own prices stay).
        await trx
          .deleteFrom('branch_products')
          .where('branch_id', '=', branchId)
          .where('product_id', 'in', backProducts)
          .where('price_vnd', 'is', null)
          .execute();
      }
      const soldOutOptions = ids('option', false);
      if (soldOutOptions.length > 0) {
        await trx
          .insertInto('branch_modifiers')
          .values(
            soldOutOptions.map((id) => ({
              ...keys,
              modifier_id: id,
              is_available: false,
              ...stamp,
            })),
          )
          .onConflict((oc) =>
            oc
              .columns(['tenant_id', 'branch_id', 'modifier_id'])
              .doUpdateSet({ is_available: false, ...stamp }),
          )
          .execute();
      }
      const backOptions = ids('option', true);
      if (backOptions.length > 0) {
        await trx
          .deleteFrom('branch_modifiers')
          .where('branch_id', '=', branchId)
          .where('modifier_id', 'in', backOptions)
          .execute();
      }

      const names = new Map([...products, ...options].map((x) => [x.id, x.name]));
      const quote = (list: readonly string[]) => list.slice(0, SAMPLE).map((id) => names.get(id));
      await this.record(trx, principal, meta, 'menu.availability_updated', {
        entityType: 'menu',
        branchId,
        data: {
          count: input.items.length,
          soldOut: quote([...soldOutProducts, ...soldOutOptions]),
          backOnSale: quote([...backProducts, ...backOptions]),
        },
      });
      return readMenu(trx, branchId);
    });
    this.realtime.emit(rooms.branchStaff(principal.tenantId, branchId), 'menu.changed', {
      branchId,
    });
    return menu;
  }

  createOptionGroup(
    principal: Principal,
    input: CreateOptionGroupRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const groups = await trx
        .selectFrom('modifier_groups')
        .select(['id', 'name', 'sort_order'])
        .execute();
      if (groups.length >= MENU_LIMITS.optionGroupsPerTenant)
        throw limitReached(MENU_LIMITS.optionGroupsPerTenant);
      assertNameFree(groups, input.name, 'option_group_name_taken');
      const { id } = await trx
        .insertInto('modifier_groups')
        .values({
          tenant_id: principal.tenantId,
          name: input.name,
          min_select: input.minSelect,
          max_select: input.maxSelect,
          sort_order: nextPosition(groups),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('option_group_name_taken'));
      await trx
        .insertInto('modifiers')
        .values(
          input.options.map((o, i) => ({
            tenant_id: principal.tenantId,
            group_id: id,
            name: o.name,
            price_vnd: o.priceVnd,
            sort_order: i,
          })),
        )
        .execute()
        .catch(rethrowUnique('option_name_taken'));
      await this.record(trx, principal, meta, 'menu.option_group_created', {
        entityType: 'option_group',
        entityId: id,
        data: {
          name: input.name,
          minSelect: input.minSelect,
          maxSelect: input.maxSelect,
          options: input.options.map((o) => o.name),
        },
      });
    });
  }

  updateOptionGroup(
    principal: Principal,
    id: string,
    input: UpdateOptionGroupRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const groups = await trx
        .selectFrom('modifier_groups')
        .select(['id', 'name', 'min_select', 'max_select', 'is_active'])
        .execute();
      const current = groups.find((g) => g.id === id);
      if (!current) throw ApiError.notFound();
      const minSelect = input.minSelect ?? current.min_select;
      const maxSelect = input.maxSelect ?? current.max_select;
      if (minSelect > maxSelect) throw invalid('minSelect', 'min_above_max');
      const patch: Updateable<ModifierGroupsTable> = {};
      if (input.name !== undefined && input.name !== current.name) {
        assertNameFree(groups, input.name, 'option_group_name_taken', id);
        patch.name = input.name;
      }
      if (minSelect > current.min_select) {
        const { count } = await trx
          .selectFrom('modifiers')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('group_id', '=', id)
          .where('is_active', '=', true)
          .executeTakeFirstOrThrow();
        if (minSelect > Number(count)) throw invalid('minSelect', 'min_above_options');
        await assertMinimumFits(trx, id, minSelect);
      }
      if (minSelect !== current.min_select) patch.min_select = minSelect;
      if (maxSelect !== current.max_select) patch.max_select = maxSelect;
      if (input.isActive !== undefined && input.isActive !== current.is_active)
        patch.is_active = input.isActive;
      if (Object.keys(patch).length === 0) return;
      await trx
        .updateTable('modifier_groups')
        .set(patch)
        .where('id', '=', id)
        .execute()
        .catch(rethrowUnique('option_group_name_taken'));
      await this.record(trx, principal, meta, 'menu.option_group_updated', {
        entityType: 'option_group',
        entityId: id,
        data: {
          name: current.name,
          changes: {
            name: patch.name,
            minSelect: patch.min_select,
            maxSelect: patch.max_select,
            isActive: patch.is_active,
          },
        },
      });
    });
  }

  createOption(
    principal: Principal,
    groupId: string,
    input: CreateOptionRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const group = await trx
        .selectFrom('modifier_groups')
        .select(['id', 'name'])
        .where('id', '=', groupId)
        .executeTakeFirst();
      if (!group) throw ApiError.notFound();
      const options = await trx
        .selectFrom('modifiers')
        .select(['id', 'name', 'sort_order'])
        .where('group_id', '=', groupId)
        .execute();
      if (options.length >= MENU_LIMITS.optionsPerGroup)
        throw limitReached(MENU_LIMITS.optionsPerGroup);
      assertNameFree(options, input.name, 'option_name_taken');
      const { id } = await trx
        .insertInto('modifiers')
        .values({
          tenant_id: principal.tenantId,
          group_id: groupId,
          name: input.name,
          price_vnd: input.priceVnd,
          sort_order: nextPosition(options),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('option_name_taken'));
      await this.record(trx, principal, meta, 'menu.option_created', {
        entityType: 'option',
        entityId: id,
        data: { group: group.name, name: input.name, priceVnd: input.priceVnd },
      });
    });
  }

  updateOption(
    principal: Principal,
    groupId: string,
    optionId: string,
    input: UpdateOptionRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      const group = await trx
        .selectFrom('modifier_groups')
        .select(['id', 'name', 'min_select'])
        .where('id', '=', groupId)
        .executeTakeFirst();
      if (!group) throw ApiError.notFound();
      const options = await trx
        .selectFrom('modifiers')
        .select(['id', 'name', 'price_vnd', 'is_active'])
        .where('group_id', '=', groupId)
        .execute();
      const current = options.find((o) => o.id === optionId);
      if (!current) throw ApiError.notFound();
      const patch: Updateable<ModifiersTable> = {};
      const changes: Record<string, unknown> = {};
      if (input.name !== undefined && input.name !== current.name) {
        assertNameFree(options, input.name, 'option_name_taken', optionId);
        patch.name = changes.name = input.name;
      }
      if (input.priceVnd !== undefined && input.priceVnd !== current.price_vnd) {
        patch.price_vnd = input.priceVnd;
        changes.priceVnd = { from: current.price_vnd, to: input.priceVnd };
      }
      if (input.isActive !== undefined && input.isActive !== current.is_active) {
        // A group never offers fewer options than it requires.
        const left = options.filter((o) => o.is_active && o.id !== optionId).length;
        if (!input.isActive && left < group.min_select)
          throw invalid('isActive', 'min_above_options');
        patch.is_active = changes.isActive = input.isActive;
      }
      if (Object.keys(patch).length === 0) return;
      await trx
        .updateTable('modifiers')
        .set(patch)
        .where('id', '=', optionId)
        .execute()
        .catch(rethrowUnique('option_name_taken'));
      await this.record(trx, principal, meta, 'menu.option_updated', {
        entityType: 'option',
        entityId: optionId,
        data: { group: group.name, name: current.name, changes },
      });
    });
  }

  reorder(
    principal: Principal,
    input: ReorderMenuRequest,
    meta: ClientMeta,
  ): Promise<MenuAdminView> {
    return this.change(principal, async (trx) => {
      if (input.categoryIds)
        await reposition(trx, 'menu_categories', input.categoryIds, 'categoryIds');
      if (input.productIds) await reposition(trx, 'products', input.productIds, 'productIds');
      if (input.optionGroupIds)
        await reposition(trx, 'modifier_groups', input.optionGroupIds, 'optionGroupIds');
      if (input.optionIds) await reposition(trx, 'modifiers', input.optionIds, 'optionIds');
      await this.record(trx, principal, meta, 'menu.reordered', {
        entityType: 'menu',
        data: {
          categories: input.categoryIds?.length,
          products: input.productIds?.length,
          optionGroups: input.optionGroupIds?.length,
          options: input.optionIds?.length,
        },
      });
    });
  }

  private async assertCategory(trx: Tx, categoryId: string): Promise<void> {
    const category = await trx
      .selectFrom('menu_categories')
      .select('id')
      .where('id', '=', categoryId)
      .executeTakeFirst();
    if (!category) throw invalid('categoryId', 'unknown_id');
  }

  private async link(
    trx: Tx,
    principal: Principal,
    productId: string,
    groupIds: readonly string[],
  ): Promise<void> {
    if (groupIds.length === 0) return;
    await trx
      .insertInto('product_modifier_groups')
      .values(
        groupIds.map((groupId) => ({
          tenant_id: principal.tenantId,
          product_id: productId,
          group_id: groupId,
        })),
      )
      .execute();
  }

  /** A catalog change: store-wide staff only, one at a time per tenant, then every screen reloads. */
  private async change(
    principal: Principal,
    apply: (trx: Tx) => Promise<void>,
  ): Promise<MenuAdminView> {
    requireStoreWide(principal);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      await lockMenu(trx);
      await apply(trx);
      return loadMenuAdmin(trx, principal);
    });
    this.realtime.emit(rooms.tenant(principal.tenantId), 'menu.changed', {});
    return view;
  }

  private record(
    trx: Tx,
    principal: Principal,
    meta: ClientMeta,
    action: string,
    target: AuditTarget,
  ): Promise<void> {
    return this.audit.record(trx, principal.tenantId, {
      action,
      actorType: 'user',
      actorId: principal.userId,
      ...target,
      ip: meta.ip,
      requestId: meta.requestId,
    });
  }
}
