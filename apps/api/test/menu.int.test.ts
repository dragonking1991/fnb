import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  MENU_LIMITS,
  type KitchenTicketView,
  type MenuAdminView,
  type MenuView,
  type OrderView,
  type PublicMenuView,
} from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  api,
  asTenant,
  idempotencyKey,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

/** Latte offers a required size and up to two toppings; Espresso has no options. */
const OPTION_GROUPS = [
  {
    name: 'Size',
    minSelect: 1,
    maxSelect: 1,
    options: [{ name: 'M' }, { name: 'L', priceVnd: 10_000 }],
    products: ['Latte'],
  },
  {
    name: 'Topping',
    minSelect: 0,
    maxSelect: 2,
    options: [
      { name: 'Pearl', priceVnd: 5_000 },
      { name: 'Jelly', priceVnd: 7_000 },
      { name: 'Cheese', priceVnd: 9_000 },
    ],
    products: ['Latte'],
  },
];

let app: NestFastifyApplication;
let platform: pg.Pool;
let shop: Shop;
let other: Shop;

const fresh = () => provisionShop(platform, { optionGroups: OPTION_GROUPS });

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  [shop, other] = await Promise.all([fresh(), fresh()]);
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

type Res = Awaited<ReturnType<ReturnType<typeof api>['get']>>;

function ok<T>(res: Res, status = 200): T {
  expect(res.statusCode, res.body).toBe(status);
  return res.json<T>();
}

/** A fresh session of `username` in shop `s`. */
async function as(username: string, s: Shop = shop) {
  const token = await tokenFor(app, s.code, username);
  return {
    ...api(app, token),
    delete: (url: string) =>
      app.inject({
        method: 'DELETE',
        url,
        headers: { authorization: `Bearer ${token}` },
        remoteAddress: randomIp(),
      }),
  };
}

const MENU = '/v1/menu';
const at = (s: Shop, branch: number, path: string) => `/v1/branches/${s.branchIds[branch]}/${path}`;
const named = <T extends { name: string }>(list: readonly T[], name: string): T => {
  const found = list.find((x) => x.name === name);
  if (!found) throw new Error(`${name} is not listed`);
  return found;
};
const productIn = (menu: MenuView, name: string) =>
  menu.categories.flatMap((c) => c.products).find((p) => p.name === name);
const guestMenu = (s: Shop, table: string) =>
  app.inject({
    method: 'GET',
    url: `/v1/public/qr/${s.qrTokens[table]}/menu`,
    remoteAddress: randomIp(),
  });

const audits = async (s: Shop, action: string) =>
  (
    await asTenant<{ actor_id: string | null; entity_id: string | null; data: unknown }>(
      platform,
      s.tenantId,
      'SELECT actor_id, entity_id, data FROM audit_log WHERE action = $1 ORDER BY created_at, id',
      [action],
    )
  ).rows;

describe('menu management', () => {
  it('is for staff holding menu.manage; only store-wide staff change the catalog', async () => {
    const view = ok<MenuAdminView>(await (await as('owner')).get(MENU));
    expect(view).toMatchObject({
      canManageCatalog: true,
      branches: [{ name: 'Main' }, { name: 'Second' }],
      categories: [{ name: 'Coffee', isActive: true, productCount: 2 }],
    });
    expect(view.optionGroups.map((g) => [g.name, g.productCount])).toEqual([
      ['Size', 1],
      ['Topping', 1],
    ]);
    expect(named(view.products, 'Latte').optionGroupIds).toEqual([
      shop.groupIds.Size,
      shop.groupIds.Topping,
    ]);

    const manager = await as('manager');
    const own = ok<MenuAdminView>(await manager.get(MENU));
    expect(own).toMatchObject({ canManageCatalog: false, branches: [{ id: shop.branchIds[0] }] });
    const edits = [
      await manager.send('POST', `${MENU}/categories`, { name: 'Tea' }),
      await manager.send('PATCH', `${MENU}/products/${shop.productIds.Latte}`, { priceVnd: 1 }),
      await manager.send('PUT', `${MENU}/order`, { categoryIds: own.categories.map((c) => c.id) }),
    ];
    expect(edits.map((r) => [r.statusCode, r.json<{ code: string }>().code])).toEqual(
      Array(3).fill([403, 'branch_forbidden']),
    );

    for (const username of ['cashier', 'waiter', 'kitchen']) {
      expect((await (await as(username)).get(MENU)).statusCode).toBe(403);
    }
  });

  it('keeps category names unique ignoring case and removes only empty categories', async () => {
    const owner = await as('owner');
    let view = ok<MenuAdminView>(
      await owner.send('POST', `${MENU}/categories`, { name: 'Tea' }),
      201,
    );
    expect(view.categories.map((c) => c.name)).toEqual(['Coffee', 'Tea']);
    const coffee = named(view.categories, 'Coffee');
    const tea = named(view.categories, 'Tea');

    const taken = [
      await owner.send('POST', `${MENU}/categories`, { name: 'COFFEE' }),
      await owner.send('PATCH', `${MENU}/categories/${tea.id}`, { name: 'coffee' }),
    ];
    expect(taken.map((r) => [r.statusCode, r.json<{ code: string }>().code])).toEqual(
      Array(2).fill([409, 'category_name_taken']),
    );
    expect(
      (await owner.send('POST', `${MENU}/categories`, { name: 'Juice', sortOrder: 0 })).statusCode,
    ).toBe(400);
    expect((await owner.send('PATCH', `${MENU}/categories/${tea.id}`, {})).statusCode).toBe(400);

    view = ok(
      await owner.send('PATCH', `${MENU}/categories/${tea.id}`, { name: 'Trà', isActive: false }),
    );
    expect(named(view.categories, 'Trà')).toEqual({
      id: tea.id,
      name: 'Trà',
      isActive: false,
      productCount: 0,
      station: 'kitchen',
    });

    expect((await owner.delete(`${MENU}/categories/${coffee.id}`)).json()).toMatchObject({
      status: 409,
      code: 'category_not_empty',
    });
    view = ok(await owner.delete(`${MENU}/categories/${tea.id}`));
    expect(view.categories.map((c) => c.name)).toEqual(['Coffee']);
    expect((await owner.delete(`${MENU}/categories/${tea.id}`)).statusCode).toBe(404);
    expect((await owner.delete(`${MENU}/categories/not-a-uuid`)).statusCode).toBe(400);

    expect(await audits(shop, 'menu.category_created')).toEqual([
      {
        actor_id: shop.userIds.owner,
        entity_id: tea.id,
        data: { name: 'Tea', station: 'kitchen' },
      },
    ]);
    expect((await audits(shop, 'menu.category_deleted')).map((a) => a.data)).toEqual([
      { name: 'Trà' },
    ]);
  });

  it('adds, edits, moves and hides products; hidden items leave every menu', async () => {
    const s = await fresh();
    const [owner, cashier] = await Promise.all([as('owner', s), as('cashier', s)]);
    const { Size, Topping } = s.groupIds as { Size: string; Topping: string };
    let view = ok<MenuAdminView>(
      await owner.send('POST', `${MENU}/categories`, { name: 'Tea' }),
      201,
    );
    const tea = named(view.categories, 'Tea').id;

    view = ok(
      await owner.send('POST', `${MENU}/products`, {
        categoryId: tea,
        name: 'Peach tea',
        priceVnd: 35_000,
        optionGroupIds: [Topping],
      }),
      201,
    );
    const peach = named(view.products, 'Peach tea');
    expect(peach).toEqual({
      id: expect.any(String),
      categoryId: tea,
      name: 'Peach tea',
      priceVnd: 35_000,
      isActive: true,
      optionGroupIds: [Topping],
      branchPrices: [],
    });
    expect(view.products.map((p) => p.name)).toEqual(['Latte', 'Espresso', 'Peach tea']);

    const product = (body: object) => owner.send('POST', `${MENU}/products`, body);
    const rejected = [
      await product({ categoryId: tea, name: 'LATTE', priceVnd: 1 }),
      await product({ categoryId: randomUUID(), name: 'Mocha', priceVnd: 1 }),
      await product({
        categoryId: tea,
        name: 'Mocha',
        priceVnd: 1,
        optionGroupIds: [other.groupIds.Size],
      }),
      await owner.send('PATCH', `${MENU}/products/${peach.id}`, { name: 'espresso' }),
    ];
    expect(rejected.map((r) => r.json<object>())).toEqual([
      expect.objectContaining({ status: 409, code: 'product_name_taken' }),
      expect.objectContaining({
        status: 422,
        errors: [{ path: 'categoryId', message: 'unknown_id' }],
      }),
      expect.objectContaining({
        status: 422,
        errors: [{ path: 'optionGroupIds', message: 'unknown_id' }],
      }),
      expect.objectContaining({ status: 409, code: 'product_name_taken' }),
    ]);
    const malformed = [
      { categoryId: tea, name: 'Mocha', priceVnd: -1 },
      { categoryId: tea, name: 'Mocha', priceVnd: 1, tenantId: other.tenantId },
      { categoryId: tea, name: 'Mocha', priceVnd: 1, optionGroupIds: [Size, Size] },
      { categoryId: tea, name: '  ', priceVnd: 1 },
    ];
    for (const body of malformed) expect((await product(body)).statusCode).toBe(400);

    view = ok(
      await owner.send('PATCH', `${MENU}/products/${peach.id}`, {
        name: 'Peach iced tea',
        priceVnd: 39_000,
        optionGroupIds: [Size, Topping],
      }),
    );
    expect(named(view.products, 'Peach iced tea')).toMatchObject({
      priceVnd: 39_000,
      optionGroupIds: [Size, Topping],
    });
    expect(named(view.optionGroups, 'Size').productCount).toBe(2);
    const branchMenu = async () => ok<MenuView>(await cashier.get(at(s, 0, 'menu')));
    expect(productIn(await branchMenu(), 'Peach iced tea')).toMatchObject({
      priceVnd: 39_000,
      available: true,
      optionGroupIds: [Size, Topping],
    });

    // A moved product goes last in its new category.
    view = ok(
      await owner.send('PATCH', `${MENU}/products/${s.productIds.Latte}`, { categoryId: tea }),
    );
    expect(view.products.map((p) => p.name)).toEqual(['Espresso', 'Peach iced tea', 'Latte']);
    expect(view.categories.map((c) => [c.name, c.productCount])).toEqual([
      ['Coffee', 1],
      ['Tea', 2],
    ]);

    // Hidden products, and products of hidden categories, cannot be ordered.
    view = ok(await owner.send('PATCH', `${MENU}/products/${peach.id}`, { isActive: false }));
    expect(named(view.products, 'Peach iced tea').isActive).toBe(false);
    expect(productIn(await branchMenu(), 'Peach iced tea')).toBeUndefined();
    const hidden = await cashier.send(
      'POST',
      at(s, 0, 'orders'),
      { items: [{ productId: peach.id, quantity: 1, optionIds: [s.optionIds['Size/M']] }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(hidden.json()).toMatchObject({
      status: 422,
      errors: [{ path: 'items', message: `product_unavailable:${peach.id}` }],
    });
    ok(await owner.send('PATCH', `${MENU}/categories/${tea}`, { isActive: false }));
    const guest = ok<PublicMenuView>(await guestMenu(s, 'T1'));
    expect(guest.categories.map((c) => c.products.map((p) => p.name))).toEqual([['Espresso']]);
    expect(guest.optionGroups).toEqual([]);

    expect((await audits(s, 'menu.product_updated')).map((a) => a.data)).toContainEqual({
      name: 'Peach tea',
      changes: {
        name: 'Peach iced tea',
        priceVnd: { from: 35_000, to: 39_000 },
        optionGroupIds: [Size, Topping],
      },
    });
  });

  it('keeps option group rules satisfiable', async () => {
    const s = await fresh();
    const owner = await as('owner', s);
    const { Size, Topping } = s.groupIds as { Size: string; Topping: string };
    const [M, L] = [s.optionIds['Size/M']!, s.optionIds['Size/L']!];
    const options = (...names: string[]) => names.map((name) => ({ name, priceVnd: 0 }));

    let view = ok<MenuAdminView>(
      await owner.send('POST', `${MENU}/option-groups`, {
        name: 'Sugar',
        minSelect: 1,
        maxSelect: 1,
        options: options('0%', '50%', '100%'),
      }),
      201,
    );
    const sugar = named(view.optionGroups, 'Sugar');
    expect(sugar).toMatchObject({ minSelect: 1, maxSelect: 1, isActive: true, productCount: 0 });
    expect(sugar.options.map((o) => o.name)).toEqual(['0%', '50%', '100%']);

    const malformed = [
      { name: 'Ice', minSelect: 2, maxSelect: 1, options: options('A', 'B') },
      { name: 'Ice', minSelect: 2, maxSelect: 2, options: options('A') },
      { name: 'Ice', minSelect: 0, maxSelect: 1, options: options('A', 'a') },
      { name: 'Ice', minSelect: 0, maxSelect: 1, options: [] },
      { name: 'Ice', minSelect: 0, maxSelect: 11, options: options('A') },
    ];
    for (const body of malformed) {
      expect((await owner.send('POST', `${MENU}/option-groups`, body)).statusCode).toBe(400);
    }
    expect(
      (
        await owner.send('POST', `${MENU}/option-groups`, {
          name: 'SUGAR',
          minSelect: 0,
          maxSelect: 1,
          options: options('A'),
        })
      ).json(),
    ).toMatchObject({ status: 409, code: 'option_group_name_taken' });

    const group = (body: object) => owner.send('PATCH', `${MENU}/option-groups/${Size}`, body);
    const option = (id: string, body: object) =>
      owner.send('PATCH', `${MENU}/option-groups/${Size}/options/${id}`, body);
    const problem = (path: string, message: string) => ({
      status: 422,
      errors: [{ path, message }],
    });
    expect((await group({ minSelect: 2 })).json()).toMatchObject(
      problem('minSelect', 'min_above_max'),
    );
    expect((await group({ minSelect: 3, maxSelect: 3 })).json()).toMatchObject(
      problem('minSelect', 'min_above_options'),
    );
    view = ok(await group({ minSelect: 2, maxSelect: 2 }));
    expect(named(view.optionGroups, 'Size')).toMatchObject({ minSelect: 2, maxSelect: 2 });
    expect((await option(M, { isActive: false })).json()).toMatchObject(
      problem('isActive', 'min_above_options'),
    );
    ok(await group({ minSelect: 1, maxSelect: 1 }));
    view = ok(await option(M, { isActive: false, name: 'Medium', priceVnd: 2_000 }));
    expect(named(view.optionGroups, 'Size').options).toEqual([
      { id: M, name: 'Medium', priceVnd: 2_000, isActive: false },
      { id: L, name: 'L', priceVnd: 10_000, isActive: true },
    ]);
    expect((await option(L, { isActive: false })).json()).toMatchObject(
      problem('isActive', 'min_above_options'),
    );

    // New options go last; names are unique within their group only.
    const add = (groupId: string, name: string) =>
      owner.send('POST', `${MENU}/option-groups/${groupId}/options`, { name, priceVnd: 0 });
    view = ok(await add(Size, 'XL'), 201);
    expect(named(view.optionGroups, 'Size').options.map((o) => o.name)).toEqual([
      'Medium',
      'L',
      'XL',
    ]);
    expect((await add(Size, 'xl')).json()).toMatchObject({
      status: 409,
      code: 'option_name_taken',
    });
    ok(await add(sugar.id, 'XL'), 201);
    expect((await option(sugar.options[0]!.id, { name: 'x' })).statusCode).toBe(404);
    expect((await add(randomUUID(), 'Z')).statusCode).toBe(404);

    // A hidden group leaves the menus; products keep their other groups.
    ok(await group({ isActive: false }));
    const branch = ok<MenuView>(await (await as('cashier', s)).get(at(s, 0, 'menu')));
    expect(productIn(branch, 'Latte')!.optionGroupIds).toEqual([Topping]);
    expect(branch.optionGroups.map((g) => g.name)).toEqual(['Topping']);
  });

  it('never requires more options than one order line holds', async () => {
    const s = await fresh();
    const owner = await as('owner', s);
    let view = ok<MenuAdminView>(await owner.get(MENU));
    const coffee = named(view.categories, 'Coffee').id;
    const group = async (name: string, minSelect: number, count: number) => {
      view = ok(
        await owner.send('POST', `${MENU}/option-groups`, {
          name,
          minSelect,
          maxSelect: Math.max(minSelect, 1),
          options: Array.from({ length: count }, (_, i) => ({ name: `${name}${i}`, priceVnd: 0 })),
        }),
        201,
      );
      return named(view.optionGroups, name).id;
    };
    const a = await group('A', 10, 10);
    const b = await group('B', 10, 10);
    const c = await group('C', 0, 2);
    const d = await group('D', 1, 1);
    const tooMany = {
      status: 422,
      errors: [{ path: 'optionGroupIds', message: 'too_many_required' }],
    };
    const create = (name: string, optionGroupIds: string[]) =>
      owner.send('POST', `${MENU}/products`, {
        categoryId: coffee,
        name,
        priceVnd: 10_000,
        optionGroupIds,
      });

    expect((await create('Too much', [a, b, d])).json()).toMatchObject(tooMany);
    view = ok(await create('Just enough', [a, b, c]), 201);
    const product = named(view.products, 'Just enough').id;
    expect(
      (
        await owner.send('PATCH', `${MENU}/products/${product}`, { optionGroupIds: [a, b, d] })
      ).json(),
    ).toMatchObject(tooMany);
    expect(
      (await owner.send('PATCH', `${MENU}/option-groups/${c}`, { minSelect: 1 })).json(),
    ).toMatchObject({ status: 422, errors: [{ path: 'minSelect', message: 'too_many_required' }] });

    // The fullest line still fits one order line.
    const picks = view.optionGroups
      .filter((g) => g.id === a || g.id === b)
      .flatMap((g) => g.options.map((o) => o.id));
    const order = await owner.send(
      'POST',
      at(s, 0, 'orders'),
      { items: [{ productId: product, quantity: 1, optionIds: picks }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(ok<OrderView>(order, 201).items[0]!.options).toHaveLength(20);
  });

  it('reorders the menu; unknown ids change nothing', async () => {
    const s = await fresh();
    const owner = await as('owner', s);
    let view = ok<MenuAdminView>(
      await owner.send('POST', `${MENU}/categories`, { name: 'Tea' }),
      201,
    );
    const [coffee, tea] = view.categories.map((c) => c.id) as [string, string];
    const { Latte, Espresso } = s.productIds as { Latte: string; Espresso: string };
    const { Size, Topping } = s.groupIds as { Size: string; Topping: string };
    const reorder = (body: object) => owner.send('PUT', `${MENU}/order`, body);

    view = ok(
      await reorder({
        categoryIds: [tea, coffee],
        productIds: [Espresso, Latte],
        optionGroupIds: [Topping, Size],
        optionIds: [s.optionIds['Size/L'], s.optionIds['Size/M']],
      }),
    );
    expect(view.categories.map((c) => c.name)).toEqual(['Tea', 'Coffee']);
    expect(view.products.map((p) => p.name)).toEqual(['Espresso', 'Latte']);
    expect(view.optionGroups.map((g) => g.name)).toEqual(['Topping', 'Size']);
    expect(named(view.optionGroups, 'Size').options.map((o) => o.name)).toEqual(['L', 'M']);
    // A product's groups follow the store-wide group order.
    expect(named(view.products, 'Latte').optionGroupIds).toEqual([Topping, Size]);
    const branch = ok<MenuView>(await owner.get(at(s, 0, 'menu')));
    expect(branch.categories.map((c) => [c.name, c.products.map((p) => p.name)])).toEqual([
      ['Coffee', ['Espresso', 'Latte']],
    ]);
    expect(productIn(branch, 'Latte')!.optionGroupIds).toEqual([Topping, Size]);

    const rejected = [
      await reorder({ categoryIds: [coffee, randomUUID()] }),
      await reorder({ productIds: [Latte, other.productIds.Latte] }),
    ];
    expect(rejected.map((r) => r.json<object>())).toEqual([
      expect.objectContaining({
        status: 422,
        errors: [{ path: 'categoryIds', message: 'unknown_id' }],
      }),
      expect.objectContaining({
        status: 422,
        errors: [{ path: 'productIds', message: 'unknown_id' }],
      }),
    ]);
    expect((await reorder({ categoryIds: [tea, tea] })).statusCode).toBe(400);
    expect((await reorder({})).statusCode).toBe(400);
    expect(ok<MenuAdminView>(await owner.get(MENU)).categories.map((c) => c.name)).toEqual([
      'Tea',
      'Coffee',
    ]);
  });

  it('caps categories and options per group', async () => {
    const s = await fresh();
    await asTenant(
      platform,
      s.tenantId,
      "INSERT INTO menu_categories (tenant_id, name) SELECT $1::uuid, 'C' || g FROM generate_series(2, $2::int) g",
      [s.tenantId, MENU_LIMITS.categoriesPerTenant],
    );
    await asTenant(
      platform,
      s.tenantId,
      "INSERT INTO modifiers (tenant_id, group_id, name) SELECT $1::uuid, $2::uuid, 'T' || g FROM generate_series(4, $3::int) g",
      [s.tenantId, s.groupIds.Topping, MENU_LIMITS.optionsPerGroup],
    );
    const owner = await as('owner', s);
    expect(
      (await owner.send('POST', `${MENU}/categories`, { name: 'One more' })).json(),
    ).toMatchObject({
      status: 409,
      code: 'limit_reached',
      meta: { limit: MENU_LIMITS.categoriesPerTenant },
    });
    expect(
      (
        await owner.send('POST', `${MENU}/option-groups/${s.groupIds.Topping}/options`, {
          name: 'One more',
          priceVnd: 0,
        })
      ).json(),
    ).toMatchObject({
      status: 409,
      code: 'limit_reached',
      meta: { limit: MENU_LIMITS.optionsPerGroup },
    });
  });

  it("never reaches another shop's catalog", async () => {
    const owner = await as('owner');
    const { rows } = await asTenant<{ id: string }>(
      platform,
      other.tenantId,
      'SELECT id FROM menu_categories',
    );
    const theirCategory = rows[0]!.id;
    const { Latte } = other.productIds;
    const { Size } = other.groupIds;
    const attempts = [
      await owner.send('PATCH', `${MENU}/categories/${theirCategory}`, { name: 'Pwned' }),
      await owner.delete(`${MENU}/categories/${theirCategory}`),
      await owner.send('PATCH', `${MENU}/products/${Latte}`, { priceVnd: 1 }),
      await owner.send('PUT', `${MENU}/products/${Latte}/branch-prices`, {
        prices: [{ branchId: shop.branchIds[0], priceVnd: 1 }],
      }),
      await owner.send('PATCH', `${MENU}/option-groups/${Size}`, { name: 'Pwned' }),
      await owner.send('POST', `${MENU}/option-groups/${Size}/options`, {
        name: 'Pwned',
        priceVnd: 0,
      }),
      await owner.send(
        'PATCH',
        `${MENU}/option-groups/${Size}/options/${other.optionIds['Size/M']}`,
        {
          priceVnd: 1,
        },
      ),
    ];
    expect(attempts.map((r) => r.statusCode)).toEqual(Array(attempts.length).fill(404));
    expect(
      (
        await owner.send('PUT', `${MENU}/products/${shop.productIds.Latte}/branch-prices`, {
          prices: [{ branchId: other.branchIds[0], priceVnd: 1 }],
        })
      ).json(),
    ).toMatchObject({ status: 403, code: 'branch_forbidden' });

    const theirs = ok<MenuAdminView>(await (await as('owner', other)).get(MENU));
    expect(theirs.categories.map((c) => c.name)).toEqual(['Coffee']);
    expect(named(theirs.products, 'Latte')).toMatchObject({ priceVnd: 45_000, branchPrices: [] });
    expect(named(theirs.optionGroups, 'Size').options.map((o) => [o.name, o.priceVnd])).toEqual([
      ['M', 0],
      ['L', 10_000],
    ]);
  });
});

describe('ordering with options', () => {
  const placeOrder = async (username: string, body: object) =>
    (await as(username)).send('POST', at(shop, 0, 'orders'), body, {
      'idempotency-key': idempotencyKey(),
    });

  it('prices lines with their options on the server, listed in menu order', async () => {
    const o = shop.optionIds;
    const order = ok<OrderView>(
      await placeOrder('cashier', {
        items: [
          {
            productId: shop.productIds.Latte,
            quantity: 2,
            optionIds: [o['Topping/Jelly'], o['Size/L'], o['Topping/Pearl']],
          },
          { productId: shop.productIds.Latte, quantity: 1, optionIds: [o['Size/M']] },
          { productId: shop.productIds.Espresso, quantity: 1 },
        ],
      }),
      201,
    );
    const describeLine = (line: OrderView['items'][number]) => [
      line.name,
      line.unitPriceVnd,
      line.options.map((x) => `${x.groupName}: ${x.name} +${x.priceVnd}`),
    ];
    expect(order.items.map(describeLine)).toEqual([
      ['Latte', 45_000, ['Size: L +10000', 'Topping: Pearl +5000', 'Topping: Jelly +7000']],
      ['Latte', 45_000, ['Size: M +0']],
      ['Espresso', 30_000, []],
    ]);
    expect(order.totalVnd).toBe(2 * (45_000 + 10_000 + 5_000 + 7_000) + 45_000 + 30_000);
    const read = ok<OrderView>(await (await as('cashier')).get(at(shop, 0, `orders/${order.id}`)));
    expect(read.items).toEqual(order.items);
  });

  it('rejects missing, extra, unoffered and foreign options', async () => {
    const o = shop.optionIds;
    const { Latte, Espresso } = shop.productIds;
    const { Size, Topping } = shop.groupIds;
    const foreign = other.optionIds['Size/M'];
    const res = await placeOrder('cashier', {
      items: [
        { productId: Latte, quantity: 1 },
        { productId: Latte, quantity: 1, optionIds: [o['Size/M'], o['Size/L']] },
        {
          productId: Latte,
          quantity: 1,
          optionIds: [o['Size/M'], o['Topping/Pearl'], o['Topping/Jelly'], o['Topping/Cheese']],
        },
        { productId: Espresso, quantity: 1, optionIds: [o['Topping/Pearl']] },
        { productId: Latte, quantity: 1, optionIds: [foreign] },
      ],
    });
    expect(res.json()).toMatchObject({
      status: 422,
      errors: [
        { path: 'items.0.optionIds', message: `option_required:${Size}` },
        { path: 'items.1.optionIds', message: `option_too_many:${Size}` },
        { path: 'items.2.optionIds', message: `option_too_many:${Topping}` },
        { path: 'items.3.optionIds', message: `option_unavailable:${o['Topping/Pearl']}` },
        { path: 'items.4.optionIds', message: `option_unavailable:${foreign}` },
        { path: 'items.4.optionIds', message: `option_required:${Size}` },
      ],
    });
    const line = { productId: Latte, quantity: 1, optionIds: [o['Size/M']] };
    for (const item of [
      { ...line, optionIds: [o['Size/M'], o['Size/M']] },
      { ...line, optionPrices: [0] },
      { ...line, optionIds: ['not-a-uuid'] },
    ]) {
      expect((await placeOrder('cashier', { items: [item] })).statusCode).toBe(400);
    }
  });

  it('lets guests pick options from the QR menu', async () => {
    const menu = ok<PublicMenuView>(await guestMenu(shop, 'T2'));
    expect(
      menu.optionGroups.map((g) => [
        g.name,
        g.minSelect,
        g.maxSelect,
        g.options.map((o) => o.name),
      ]),
    ).toEqual([
      ['Size', 1, 1, ['M', 'L']],
      ['Topping', 0, 2, ['Pearl', 'Jelly', 'Cheese']],
    ]);
    expect(productIn(menu, 'Latte')!.optionGroupIds).toEqual([
      shop.groupIds.Size,
      shop.groupIds.Topping,
    ]);
    const guestOrder = (items: object[]) =>
      app.inject({
        method: 'POST',
        url: `/v1/public/qr/${shop.qrTokens.T2}/orders`,
        remoteAddress: randomIp(),
        payload: { clientRequestId: randomUUID(), items },
      });
    // Guests order at tables staff have opened.
    ok(
      await placeOrder('waiter', {
        tableId: shop.tableIds.T2,
        items: [{ productId: shop.productIds.Espresso, quantity: 1 }],
      }),
      201,
    );
    expect(
      (await guestOrder([{ productId: shop.productIds.Latte, quantity: 1 }])).json(),
    ).toMatchObject({
      status: 422,
      errors: [{ path: 'items.0.optionIds', message: `option_required:${shop.groupIds.Size}` }],
    });
    const accepted = await guestOrder([
      { productId: shop.productIds.Latte, quantity: 2, optionIds: [shop.optionIds['Size/L']] },
    ]);
    expect(accepted.statusCode, accepted.body).toBe(202);
    expect(accepted.json()).toMatchObject({ totalVnd: 2 * 55_000 });
  });

  it('shows the kitchen each line with its options', async () => {
    const o = shop.optionIds;
    const order = ok<OrderView>(
      await placeOrder('cashier', {
        tableId: shop.tableIds.T1,
        items: [
          {
            productId: shop.productIds.Latte,
            quantity: 1,
            note: 'ít đá',
            optionIds: [o['Topping/Cheese'], o['Size/L']],
          },
        ],
      }),
      201,
    );
    const tickets = ok<KitchenTicketView[]>(
      await (await as('kitchen')).get(at(shop, 0, 'kitchen/tickets')),
    );
    expect(tickets.find((t) => t.orderId === order.id)!.items).toEqual([
      expect.objectContaining({
        name: 'Latte',
        note: 'ít đá',
        options: [
          { name: 'L', groupName: 'Size' },
          { name: 'Cheese', groupName: 'Topping' },
        ],
      }),
    ]);
  });
});

describe('branch settings', () => {
  it('prices products per branch; branch managers price their own branches only', async () => {
    const s = await fresh();
    const [main, second] = s.branchIds as [string, string];
    const { Espresso } = s.productIds;
    const url = `${MENU}/products/${Espresso}/branch-prices`;
    const [owner, manager] = await Promise.all([as('owner', s), as('manager', s)]);

    let view = ok<MenuAdminView>(
      await owner.send('PUT', url, { prices: [{ branchId: second, priceVnd: 35_000 }] }),
    );
    expect(named(view.products, 'Espresso')).toMatchObject({
      priceVnd: 30_000,
      branchPrices: [{ branchId: second, priceVnd: 35_000 }],
    });
    const priceIn = async (branch: number) =>
      productIn(ok<MenuView>(await owner.get(at(s, branch, 'menu'))), 'Espresso')!.priceVnd;
    expect([await priceIn(0), await priceIn(1)]).toEqual([30_000, 35_000]);
    const order = await owner.send(
      'POST',
      at(s, 1, 'orders'),
      { items: [{ productId: Espresso, quantity: 2 }] },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(ok<OrderView>(order, 201)).toMatchObject({
      totalVnd: 70_000,
      items: [{ unitPriceVnd: 35_000 }],
    });

    for (const prices of [
      [{ branchId: second, priceVnd: 1 }],
      [
        { branchId: main, priceVnd: 1 },
        { branchId: second, priceVnd: 1 },
      ],
    ]) {
      expect((await manager.send('PUT', url, { prices })).json()).toMatchObject({
        status: 403,
        code: 'branch_forbidden',
      });
    }
    view = ok(await manager.send('PUT', url, { prices: [{ branchId: main, priceVnd: 28_000 }] }));
    expect(named(view.products, 'Espresso').branchPrices).toEqual([
      { branchId: main, priceVnd: 28_000 },
    ]);
    view = ok(await owner.get(MENU));
    expect(named(view.products, 'Espresso').branchPrices).toEqual([
      { branchId: main, priceVnd: 28_000 },
      { branchId: second, priceVnd: 35_000 },
    ]);

    // Back to the store price (null or the same amount) removes the override.
    view = ok(
      await owner.send('PUT', url, {
        prices: [
          { branchId: main, priceVnd: null },
          { branchId: second, priceVnd: 30_000 },
        ],
      }),
    );
    expect(named(view.products, 'Espresso').branchPrices).toEqual([]);
    expect((await asTenant(platform, s.tenantId, 'SELECT 1 FROM branch_products')).rowCount).toBe(
      0,
    );
    // Saving what is already there changes nothing and is not audited.
    ok(await owner.send('PUT', url, { prices: [{ branchId: main, priceVnd: 30_000 }] }));

    for (const prices of [
      [],
      [
        { branchId: main, priceVnd: 1 },
        { branchId: main, priceVnd: 2 },
      ],
      [{ branchId: main, priceVnd: -1 }],
    ]) {
      expect((await owner.send('PUT', url, { prices })).statusCode).toBe(400);
    }
    expect(
      (
        await owner.send('PUT', `${MENU}/products/${randomUUID()}/branch-prices`, {
          prices: [{ branchId: main, priceVnd: 1 }],
        })
      ).statusCode,
    ).toBe(404);
    const audited = { name: 'Espresso', storePriceVnd: 30_000 };
    expect(
      (await audits(s, 'menu.branch_prices_updated')).map((a) => [a.actor_id, a.data]),
    ).toEqual([
      [s.userIds.owner, { ...audited, changes: [{ branchId: second, from: null, to: 35_000 }] }],
      [s.userIds.manager, { ...audited, changes: [{ branchId: main, from: null, to: 28_000 }] }],
      [
        s.userIds.owner,
        {
          ...audited,
          changes: [
            { branchId: main, from: 28_000, to: null },
            { branchId: second, from: 35_000, to: null },
          ],
        },
      ],
    ]);
  });

  it('marks products and options sold out per branch', async () => {
    const s = await fresh();
    const { Latte, Espresso } = s.productIds as { Latte: string; Espresso: string };
    const [M, L] = [s.optionIds['Size/M']!, s.optionIds['Size/L']!];
    const [kitchen, cashier, owner] = await Promise.all([
      as('kitchen', s),
      as('cashier', s),
      as('owner', s),
    ]);
    const set = (items: object[]) => kitchen.send('PUT', at(s, 0, 'menu/availability'), { items });

    let menu = ok<MenuView>(
      await set([
        { kind: 'product', id: Espresso, available: false },
        { kind: 'option', id: L, available: false },
      ]),
    );
    expect(productIn(menu, 'Espresso')).toMatchObject({ soldOut: true, available: false });
    expect(productIn(menu, 'Latte')).toMatchObject({ soldOut: false, available: true });
    expect(named(menu.optionGroups, 'Size').options.map((o) => [o.name, o.available])).toEqual([
      ['M', true],
      ['L', false],
    ]);
    const second = ok<MenuView>(await owner.get(at(s, 1, 'menu')));
    expect(productIn(second, 'Espresso')).toMatchObject({ soldOut: false, available: true });

    const order = await cashier.send(
      'POST',
      at(s, 0, 'orders'),
      {
        items: [
          { productId: Espresso, quantity: 1 },
          { productId: Latte, quantity: 1, optionIds: [L] },
        ],
      },
      { 'idempotency-key': idempotencyKey() },
    );
    expect(order.json()).toMatchObject({
      status: 422,
      errors: [
        { path: 'items', message: `product_unavailable:${Espresso}` },
        { path: 'items.1.optionIds', message: `option_unavailable:${L}` },
        { path: 'items.1.optionIds', message: `option_required:${s.groupIds.Size}` },
      ],
    });

    // Nothing left in a required group: not orderable, though not marked sold out.
    menu = ok(await set([{ kind: 'option', id: M, available: false }]));
    expect(productIn(menu, 'Latte')).toMatchObject({ soldOut: false, available: false });

    // Back on sale removes the overrides; a branch price stays.
    ok(
      await owner.send('PUT', `${MENU}/products/${Espresso}/branch-prices`, {
        prices: [{ branchId: s.branchIds[0], priceVnd: 33_000 }],
      }),
    );
    menu = ok(
      await set([
        { kind: 'product', id: Espresso, available: true },
        { kind: 'option', id: M, available: true },
        { kind: 'option', id: L, available: true },
      ]),
    );
    expect(productIn(menu, 'Espresso')).toMatchObject({
      soldOut: false,
      available: true,
      priceVnd: 33_000,
    });
    expect(productIn(menu, 'Latte')!.available).toBe(true);
    const overrides = await asTenant(
      platform,
      s.tenantId,
      'SELECT product_id, price_vnd::int AS price, is_available FROM branch_products',
    );
    expect(overrides.rows).toEqual([{ product_id: Espresso, price: 33_000, is_available: true }]);
    expect((await asTenant(platform, s.tenantId, 'SELECT 1 FROM branch_modifiers')).rowCount).toBe(
      0,
    );

    expect((await audits(s, 'menu.availability_updated'))[0]).toMatchObject({
      actor_id: s.userIds.kitchen,
      data: { count: 2, soldOut: ['Espresso', 'L'], backOnSale: [] },
    });
  });

  it("rejects sold-out changes outside the caller's branches, permissions or shop", async () => {
    const kitchen = await as('kitchen');
    const url = at(shop, 0, 'menu/availability');
    const item = { kind: 'product', id: shop.productIds.Espresso, available: false };
    expect(
      (await kitchen.send('PUT', at(shop, 1, 'menu/availability'), { items: [item] })).json(),
    ).toMatchObject({
      status: 403,
      code: 'branch_forbidden',
    });
    expect((await (await as('waiter')).send('PUT', url, { items: [item] })).statusCode).toBe(403);
    for (const unknown of [
      { kind: 'product', id: randomUUID(), available: false },
      { kind: 'option', id: shop.productIds.Latte, available: false },
      { kind: 'product', id: other.productIds.Latte, available: false },
    ]) {
      expect((await kitchen.send('PUT', url, { items: [item, unknown] })).json()).toMatchObject({
        status: 422,
        errors: [{ path: 'items', message: 'unknown_id' }],
      });
    }
    for (const items of [[], [item, item], [{ ...item, kind: 'category' }]]) {
      expect((await kitchen.send('PUT', url, { items })).statusCode).toBe(400);
    }
    const menu = ok<MenuView>(await kitchen.get(at(shop, 0, 'menu')));
    expect(productIn(menu, 'Espresso')!.soldOut).toBe(false);
  });
});
