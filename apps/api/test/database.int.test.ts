import { randomBytes } from 'node:crypto';
import { KITCHEN_SETTABLE_STATUSES, canMoveKitchenItem } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { pool, provisionShop, type Shop } from './helpers.js';

/** Tables that legitimately have no tenant_id column. */
const NON_TENANT_TABLES = new Set(['tenants', 'schema_migrations']);
const DEFINER_ALLOWLIST = new Set([
  'resolve_tenant',
  'resolve_qr_token',
  'resolve_webhook_endpoint',
  'resolve_momo_merchant',
  'resolve_booking_token',
  'message_due_tenants',
  'retention_tenants',
]);
const APPEND_ONLY = [
  'payments',
  'audit_log',
  'inventory_transactions',
  'device_events',
  'recipes',
  'recipe_lines',
];

let owner: pg.Pool;
let app: pg.Pool;
let platform: pg.Pool;
let a: Shop;
let b: Shop;

interface Q {
  query<R extends pg.QueryResultRow = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<pg.QueryResult<R>>;
}

/** Each statement runs in its own savepoint so expected failures don't abort the test transaction. */
function atomic(raw: pg.PoolClient): Q {
  return {
    async query<R extends pg.QueryResultRow>(text: string, values?: unknown[]) {
      await raw.query('SAVEPOINT stmt');
      try {
        const result = await raw.query<R>(text, values);
        await raw.query('RELEASE SAVEPOINT stmt');
        return result;
      } catch (err) {
        await raw.query('ROLLBACK TO SAVEPOINT stmt');
        throw err;
      }
    },
  };
}

/** Runs `fn` as fnb_app inside a rolled-back transaction with the given tenant context. */
async function asTenant<T>(
  tenantId: string,
  fn: (c: Q) => Promise<T>,
  branches: 'all' | string[] = 'all',
): Promise<T> {
  const c = await app.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      "SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', $2, true), set_config('app.branch_ids', $3, true)",
      [
        tenantId,
        branches === 'all' ? 'on' : 'off',
        branches === 'all' ? '{}' : `{${branches.join(',')}}`,
      ],
    );
    return await fn(atomic(c));
  } finally {
    await c.query('ROLLBACK');
    c.release();
  }
}

async function sqlState(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (err) {
    return (err as { code?: string }).code;
  }
}

beforeAll(async () => {
  owner = pool(inject('ownerUrl'));
  app = pool(inject('appUrl'), 1);
  platform = pool(inject('platformUrl'));
  [a, b] = await Promise.all([provisionShop(platform), provisionShop(platform)]);
});

afterAll(async () => {
  await Promise.all([owner.end(), app.end(), platform.end()]);
});

describe('schema invariants (catalog checks)', () => {
  it('forces RLS with a tenant policy on every tenant table', async () => {
    const { rows } = await owner.query<{
      relname: string;
      rls: boolean;
      forced: boolean;
      has_tenant: boolean;
      policy_ok: boolean;
    }>(`
      SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
             EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped) AS has_tenant,
             EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'tenant_isolation' AND p.polcmd = '*'
                      AND pg_get_expr(p.polqual, p.polrelid) LIKE '%current_tenant_id()%'
                      AND pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%current_tenant_id()%') AS policy_ok
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`);
    const problems = rows
      .filter((r) => !NON_TENANT_TABLES.has(r.relname))
      .filter((r) => !r.has_tenant || !r.rls || !r.forced || !r.policy_ok)
      .map((r) => r.relname);
    expect(problems).toEqual([]);
    const tenants = rows.find((r) => r.relname === 'tenants');
    expect(tenants).toMatchObject({ rls: true, forced: true });
  });

  it('runs the API as a least-privilege role that owns nothing', async () => {
    const { rows } = await owner.query<{
      rolsuper: boolean;
      rolbypassrls: boolean;
      owned: number;
    }>(`
      SELECT r.rolsuper, r.rolbypassrls,
             (SELECT count(*) FROM pg_class c WHERE c.relowner = r.oid)::int
             + (SELECT count(*) FROM pg_proc p WHERE p.proowner = r.oid)::int
             + (SELECT count(*) FROM pg_namespace s WHERE s.nspowner = r.oid)::int AS owned
        FROM pg_roles r WHERE r.rolname = 'fnb_app'`);
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, owned: 0 });
  });

  it('limits SECURITY DEFINER functions to the reviewed lookups with a pinned search_path', async () => {
    const { rows } = await owner.query<{
      proname: string;
      owner: string;
      config: string[] | null;
      public_exec: boolean;
    }>(`
      SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE p.prosecdef AND n.nspname IN ('public', 'app')`);
    expect(new Set(rows.map((r) => r.proname))).toEqual(DEFINER_ALLOWLIST);
    for (const r of rows) {
      expect(r.owner).toBe('fnb_lookup');
      expect(r.config).toContain('search_path=""');
      expect(r.public_exec).toBe(false);
    }
  });

  it('uses security_invoker for every view', async () => {
    const { rows } = await owner.query<{ relname: string; opts: string[] | null }>(`
      SELECT c.relname, c.reloptions AS opts FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')`);
    expect(
      rows.filter((r) => !(r.opts ?? []).includes('security_invoker=true')).map((r) => r.relname),
    ).toEqual([]);
  });

  it('includes tenant_id in every foreign key between tenant tables', async () => {
    const { rows } = await owner.query<{ conname: string }>(`
      SELECT con.conname
        FROM pg_constraint con
        JOIN pg_class src ON src.oid = con.conrelid
        JOIN pg_class dst ON dst.oid = con.confrelid
       WHERE con.contype = 'f' AND dst.relname <> 'tenants'
         AND EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = src.oid AND x.attname = 'tenant_id')
         AND EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = dst.oid AND x.attname = 'tenant_id')
         AND NOT EXISTS (
           SELECT 1 FROM unnest(con.conkey, con.confkey) AS k(src_col, dst_col)
             JOIN pg_attribute sa ON sa.attrelid = src.oid AND sa.attnum = k.src_col
             JOIN pg_attribute da ON da.attrelid = dst.oid AND da.attnum = k.dst_col
            WHERE sa.attname = 'tenant_id' AND da.attname = 'tenant_id')`);
    expect(rows.map((r) => r.conname)).toEqual([]);
  });

  it('keeps ledgers append-only for the API role', async () => {
    for (const table of APPEND_ONLY) {
      const { rows } = await owner.query<{ upd: boolean; del: boolean }>(
        "SELECT has_table_privilege('fnb_app', $1, 'UPDATE') AS upd, has_table_privilege('fnb_app', $1, 'DELETE') AS del",
        [table],
      );
      expect(rows[0], table).toEqual({ upd: false, del: false });
    }
  });

  it('never lets the API write money columns or read encrypted secrets', async () => {
    const { rows } = await owner.query<Record<string, boolean>>(`
      SELECT has_column_privilege('fnb_app', 'orders', 'total_vnd', 'UPDATE') AS total,
             has_column_privilege('fnb_app', 'orders', 'paid_vnd', 'UPDATE') AS paid,
             has_column_privilege('fnb_app', 'tenants', 'plan', 'UPDATE') AS plan,
             has_column_privilege('fnb_app', 'payment_webhook_endpoints', 'secret_ciphertext', 'SELECT') AS secret`);
    expect(rows[0]).toEqual({ total: false, paid: false, plan: false, secret: false });
  });
});

describe('tenant isolation (behaviour)', () => {
  it('returns nothing without a tenant context (fail closed)', async () => {
    const c = await app.connect();
    try {
      const { rows } = await c.query<{ n: number }>(
        'SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM orders) + (SELECT count(*) FROM tenants) AS n',
      );
      expect(Number(rows[0]!.n)).toBe(0);
    } finally {
      c.release();
    }
  });

  it('does not leak context to the next request on a pooled connection', async () => {
    const seen = await asTenant(
      a.tenantId,
      async (c) => (await c.query('SELECT id FROM users')).rowCount,
    );
    expect(seen).toBe(5);
    const c = await app.connect(); // pool max = 1 → same physical connection
    try {
      expect((await c.query('SELECT id FROM users')).rowCount).toBe(0);
    } finally {
      c.release();
    }
  });

  it('hides and protects other tenants rows', async () => {
    await asTenant(a.tenantId, async (c) => {
      expect(
        (await c.query('SELECT id FROM products WHERE id = $1', [b.productIds.Latte])).rowCount,
      ).toBe(0);
      expect(
        await sqlState(
          c.query("INSERT INTO menu_categories (tenant_id, name) VALUES ($1, 'Injected')", [
            b.tenantId,
          ]),
        ),
      ).toBe('42501');
    });
  });

  it('rejects references to another tenant via composite foreign keys', async () => {
    await asTenant(a.tenantId, async (c) => {
      const order = await c.query<{ id: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, 'X-0001', 'pos') RETURNING id",
        [a.tenantId, a.branchIds[0]],
      );
      const state = await sqlState(
        c.query(
          `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
           VALUES ($1, $2, $3, $4, 'Stolen', 0, 1)`,
          [a.tenantId, a.branchIds[0], order.rows[0]!.id, b.productIds.Latte],
        ),
      );
      expect(state).toBe('23503');
    });
  });

  it('confines branch-scoped staff to their branches', async () => {
    const visible = await asTenant(
      a.tenantId,
      async (c) => (await c.query('SELECT id FROM dining_tables')).rowCount,
      [a.branchIds[0]!],
    );
    expect(visible).toBe(2);
  });
});

describe('financial integrity (database rules)', () => {
  it('derives totals from catalog prices and ignores client money fields', async () => {
    await asTenant(a.tenantId, async (c) => {
      const order = await c.query<{ id: string; total_vnd: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source, status) VALUES ($1, $2, 'X-0002', 'pos', 'open') RETURNING id, total_vnd",
        [a.tenantId, a.branchIds[0]],
      );
      const id = order.rows[0]!.id;
      await c.query(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
         VALUES ($1, $2, $3, $4, 'Latte', 45000, 2)`,
        [a.tenantId, a.branchIds[0], id, a.productIds.Latte],
      );
      const after = await c.query<{ total_vnd: number; version: number }>(
        'SELECT total_vnd, version FROM orders WHERE id = $1',
        [id],
      );
      expect(Number(after.rows[0]!.total_vnd)).toBe(90_000);
      expect(await sqlState(c.query('UPDATE orders SET total_vnd = 1 WHERE id = $1', [id]))).toBe(
        '42501',
      );
      expect(await sqlState(c.query("UPDATE orders SET status = 'paid' WHERE id = $1", [id]))).toBe(
        'FN409',
      );
    });
  });

  it('refuses initial "paid" orders, notes with control bytes and over-payment', async () => {
    await asTenant(a.tenantId, async (c) => {
      expect(
        await sqlState(
          c.query(
            "INSERT INTO orders (tenant_id, branch_id, code, source, status) VALUES ($1, $2, 'X-0003', 'pos', 'paid')",
            [a.tenantId, a.branchIds[0]],
          ),
        ),
      ).toBe('FN422');
      const order = await c.query<{ id: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, 'X-0004', 'pos') RETURNING id",
        [a.tenantId, a.branchIds[0]],
      );
      const id = order.rows[0]!.id;
      const withNote = (note: string) =>
        sqlState(
          c.query(
            `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity, note)
             VALUES ($1, $2, $3, $4, 'Latte', 45000, 1, $5)`,
            [a.tenantId, a.branchIds[0], id, a.productIds.Latte, note],
          ),
        );
      expect(await withNote('less ice\u001bp\u0000\u0019')).toBe('22021'); // NUL: rejected by Postgres itself
      expect(await withNote('less ice\u001bp')).toBe('23514'); // ESC p = cash-drawer kick: CHECK constraint
    });
  });

  it('makes payment ledgers append-only and requires evidence for transfers', async () => {
    await asTenant(a.tenantId, async (c) => {
      const order = await c.query<{ id: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, 'X-0005', 'pos') RETURNING id",
        [a.tenantId, a.branchIds[0]],
      );
      const id = order.rows[0]!.id;
      await c.query(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
         VALUES ($1, $2, $3, $4, 'Espresso', 30000, 1)`,
        [a.tenantId, a.branchIds[0], id, a.productIds.Espresso],
      );
      const pay = (method: string, amount: number) =>
        c.query(
          "INSERT INTO payments (tenant_id, branch_id, order_id, kind, method, amount_vnd) VALUES ($1, $2, $3, 'payment', $4, $5)",
          [a.tenantId, a.branchIds[0], id, method, amount],
        );
      expect(await sqlState(pay('bank_transfer', 30_000))).toBe('23514'); // no bank txn, no approver
      expect(await sqlState(pay('cash', 30_000))).toBe('23514'); // cash outside a shift
      expect(await sqlState(pay('card', 30_001))).toBe('23514'); // over-payment
      await pay('card', 30_000);
      const paid = await c.query<{ status: string }>('SELECT status FROM orders WHERE id = $1', [
        id,
      ]);
      expect(paid.rows[0]!.status).toBe('paid');
    });
    const c = await platform.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        "SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', 'on', true)",
        [a.tenantId],
      );
      await c.query(
        "INSERT INTO audit_log (tenant_id, actor_type, action) VALUES ($1, 'platform', 'test.entry')",
        [a.tenantId],
      );
      // Even a role holding UPDATE/DELETE privileges is stopped by the append-only trigger.
      await c.query('SAVEPOINT s');
      expect(await sqlState(c.query("UPDATE audit_log SET action = 'x.y'"))).toBe('FN409');
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(await sqlState(c.query('DELETE FROM audit_log'))).toBe('42501');
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });

  it('computes expected cash in the database and freezes closed shifts', async () => {
    await asTenant(a.tenantId, async (c) => {
      const shift = await c.query<{ id: string }>(
        'INSERT INTO shifts (tenant_id, branch_id, opened_by, opening_cash_vnd) VALUES ($1, $2, $3, 500000) RETURNING id',
        [a.tenantId, a.branchIds[0], a.userIds.cashier],
      );
      const id = shift.rows[0]!.id;
      await c.query(
        "INSERT INTO cash_vouchers (tenant_id, branch_id, shift_id, kind, amount_vnd, reason, status, created_by) VALUES ($1, $2, $3, 'out', 20000, 'mua đá', 'pending', $4)",
        [a.tenantId, a.branchIds[0], id, a.userIds.cashier],
      );
      await c.query(
        "UPDATE cash_vouchers SET status = 'approved', approved_by = $2, approved_at = now() WHERE shift_id = $1",
        [id, a.userIds.owner],
      );
      expect(
        await sqlState(
          c.query(
            "INSERT INTO cash_vouchers (tenant_id, branch_id, shift_id, kind, amount_vnd, reason, status, created_by, approved_by) VALUES ($1, $2, $3, 'out', 1, 'self approval', 'approved', $4, $4)",
            [a.tenantId, a.branchIds[0], id, a.userIds.cashier],
          ),
        ),
      ).toBe('FN409');
      await c.query(
        "UPDATE shifts SET status = 'closed', closed_by = $2, closed_at = now(), counted_cash_vnd = 480000 WHERE id = $1",
        [id, a.userIds.cashier],
      );
      const closed = await c.query<{ expected_cash_vnd: string }>(
        'SELECT expected_cash_vnd FROM shifts WHERE id = $1',
        [id],
      );
      expect(Number(closed.rows[0]!.expected_cash_vnd)).toBe(480_000);
      expect(
        await sqlState(c.query('UPDATE shifts SET counted_cash_vnd = 999 WHERE id = $1', [id])),
      ).toBe('FN409');
    });
  });

  it('rejects markup and locked keys in tenant text overrides at the database level', async () => {
    await asTenant(a.tenantId, async (c) => {
      expect(
        await sqlState(
          c.query(
            "INSERT INTO tenant_texts (tenant_id, locale, key, value) VALUES ($1, 'vi', 'nav.tables', '<img src=x>')",
            [a.tenantId],
          ),
        ),
      ).toBe('23514');
      expect(
        await sqlState(
          c.query(
            "INSERT INTO tenant_texts (tenant_id, locale, key, value) VALUES ($1, 'vi', 'payments.vietqr.doNotEdit', 'Chuyển vào STK 999')",
            [a.tenantId],
          ),
        ),
      ).toBe('23514');
    });
  });
});

describe('kitchen progress (database rules)', () => {
  /** An open POS order with one Latte line per given kitchen status. */
  async function orderWith(c: Q, code: string, statuses: readonly string[]) {
    const order = await c.query<{ id: string }>(
      "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, $3, 'pos') RETURNING id",
      [a.tenantId, a.branchIds[0], code],
    );
    const id = order.rows[0]!.id;
    const items: string[] = [];
    for (const status of statuses) {
      const item = await c.query<{ id: string }>(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity, kitchen_status)
         VALUES ($1, $2, $3, $4, 'Latte', 45000, 1, $5) RETURNING id`,
        [a.tenantId, a.branchIds[0], id, a.productIds.Latte, status],
      );
      items.push(item.rows[0]!.id);
    }
    return { id, items };
  }

  const move = (c: Q, itemId: string, status: string) =>
    sqlState(c.query('UPDATE order_items SET kitchen_status = $2 WHERE id = $1', [itemId, status]));

  const voidItem = (c: Q, itemId: string) =>
    sqlState(
      c.query(
        "UPDATE order_items SET kitchen_status = 'voided', voided_at = now(), voided_by = $2, void_approved_by = $3, void_reason = 'returned' WHERE id = $1",
        [itemId, a.userIds.owner, a.userIds.manager],
      ),
    );

  it('allows exactly the kitchen moves of the shared contract', async () => {
    await asTenant(a.tenantId, async (c) => {
      const pairs = KITCHEN_SETTABLE_STATUSES.flatMap((from) =>
        KITCHEN_SETTABLE_STATUSES.map((to) => [from, to] as const),
      );
      const { items } = await orderWith(
        c,
        'K-0001',
        pairs.map(([from]) => from),
      );
      for (const [n, [from, to]] of pairs.entries()) {
        expect(await move(c, items[n]!, to), `${from} → ${to}`).toBe(
          canMoveKitchenItem(from, to) ? undefined : 'FN409',
        );
      }
    });
  });

  it('lets the kitchen finish a paid order and freezes everything else', async () => {
    await asTenant(a.tenantId, async (c) => {
      const {
        id,
        items: [itemId],
      } = await orderWith(c, 'K-0002', ['pending']);
      await c.query(
        "INSERT INTO payments (tenant_id, branch_id, order_id, kind, method, amount_vnd) VALUES ($1, $2, $3, 'payment', 'card', 45000)",
        [a.tenantId, a.branchIds[0], id],
      );
      for (const status of ['preparing', 'ready', 'served']) {
        expect(await move(c, itemId!, status), status).toBeUndefined();
      }
      expect(await voidItem(c, itemId!)).toBe('FN409'); // a refund, not a kitchen move
      expect(
        await sqlState(
          c.query('UPDATE order_items SET void_approved_by = $2 WHERE id = $1', [
            itemId,
            a.userIds.manager,
          ]),
        ),
      ).toBe('FN409');
      expect(
        await sqlState(
          c.query(
            `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
             VALUES ($1, $2, $3, $4, 'Latte', 45000, 1)`,
            [a.tenantId, a.branchIds[0], id, a.productIds.Latte],
          ),
        ),
      ).toBe('FN409');
      const order = await c.query<{ status: string; kitchen_status: string }>(
        'SELECT o.status, i.kitchen_status FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.id = $1',
        [id],
      );
      expect(order.rows).toEqual([{ status: 'paid', kitchen_status: 'served' }]);
    });
  });

  it('keeps cancelled and unconfirmed orders off the stove', async () => {
    await asTenant(a.tenantId, async (c) => {
      const cancelled = await orderWith(c, 'K-0003', ['pending']);
      await c.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [cancelled.id]);
      expect(await move(c, cancelled.items[0]!, 'preparing')).toBe('FN409');

      const qr = await c.query<{ id: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source, status) VALUES ($1, $2, 'K-0004', 'qr', 'pending_confirmation') RETURNING id",
        [a.tenantId, a.branchIds[0]],
      );
      const line = await c.query<{ id: string }>(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
         VALUES ($1, $2, $3, $4, 'Latte', 45000, 1) RETURNING id`,
        [a.tenantId, a.branchIds[0], qr.rows[0]!.id, a.productIds.Latte],
      );
      expect(await move(c, line.rows[0]!.id, 'preparing')).toBe('FN409');
      expect(await voidItem(c, line.rows[0]!.id)).toBeUndefined(); // staff may still reject it
    });
  });

  it('recomputes the bill when a line is voided, not on kitchen moves', async () => {
    await asTenant(a.tenantId, async (c) => {
      const { id, items } = await orderWith(c, 'K-0005', ['pending', 'pending']);
      const bill = async () =>
        (
          await c.query<{ total_vnd: string; version: number }>(
            'SELECT total_vnd, version FROM orders WHERE id = $1',
            [id],
          )
        ).rows[0]!;
      const before = await bill();
      expect(Number(before.total_vnd)).toBe(90_000);
      expect(await move(c, items[0]!, 'preparing')).toBeUndefined();
      expect(await bill()).toEqual(before);
      expect(await voidItem(c, items[1]!)).toBeUndefined();
      const after = await bill();
      expect(Number(after.total_vnd)).toBe(45_000);
      expect(after.version).toBe(before.version + 1);
    });
  });
});

describe('access control (database rules)', () => {
  it('keeps system roles platform-managed and assigned roles undeletable', async () => {
    await asTenant(a.tenantId, async (c) => {
      const system = await c.query<{ id: string }>("SELECT id FROM roles WHERE key = 'owner'");
      const ownerRole = system.rows[0]!.id;
      const insertRole = (key: string, isSystem = false) =>
        c.query(
          "INSERT INTO roles (tenant_id, key, name, is_system) VALUES ($1, $2, 'X', $3) RETURNING id",
          [a.tenantId, key, isSystem],
        );
      // Only random custom keys; never a new "system" role or a look-alike key.
      expect(await sqlState(insertRole('owner2'))).toBe('FN422');
      expect(await sqlState(insertRole('custom_abcdefgh', true))).toBe('FN422');
      expect(
        await sqlState(c.query("UPDATE roles SET name = 'Boss' WHERE id = $1", [ownerRole])),
      ).toBe('FN409');
      expect(await sqlState(c.query('DELETE FROM roles WHERE id = $1', [ownerRole]))).toBe('FN409');
      expect(
        await sqlState(
          c.query(
            "INSERT INTO role_permissions (tenant_id, role_id, permission) VALUES ($1, $2, 'future.permission')",
            [a.tenantId, ownerRole],
          ),
        ),
      ).toBe('FN409');
      expect(
        await sqlState(c.query('DELETE FROM role_permissions WHERE role_id = $1', [ownerRole])),
      ).toBe('FN409');

      const custom = (await insertRole('custom_abcdefgh')).rows[0]!.id;
      await c.query(
        "INSERT INTO role_permissions (tenant_id, role_id, permission) VALUES ($1, $2, 'menu.view')",
        [a.tenantId, custom],
      );
      await c.query('INSERT INTO user_roles (tenant_id, user_id, role_id) VALUES ($1, $2, $3)', [
        a.tenantId,
        a.userIds.waiter,
        custom,
      ]);
      expect(await sqlState(c.query('DELETE FROM roles WHERE id = $1', [custom]))).toBe('FN409');
      await c.query('DELETE FROM user_roles WHERE role_id = $1', [custom]);
      await c.query('DELETE FROM roles WHERE id = $1', [custom]);
      expect(
        (await c.query('SELECT 1 FROM role_permissions WHERE role_id = $1', [custom])).rowCount,
      ).toBe(0);
    });
  });
});

describe('floor rules (database)', () => {
  it('caps branches, areas and tables for the API role', async () => {
    await asTenant(a.tenantId, async (c) => {
      const [main] = a.branchIds;
      // Provisioned: 2 branches, 1 area and 2 tables in the main branch.
      expect(
        await sqlState(
          c.query(
            "INSERT INTO branches (tenant_id, name) SELECT $1, 'B' || g FROM generate_series(1, 49) g",
            [a.tenantId],
          ),
        ),
      ).toBe('FN409');
      expect(
        await sqlState(
          c.query(
            "INSERT INTO areas (tenant_id, branch_id, name) SELECT $1, $2, 'A' || g FROM generate_series(1, 30) g",
            [a.tenantId, main],
          ),
        ),
      ).toBe('FN409');
      expect(
        await sqlState(
          c.query(
            "INSERT INTO dining_tables (tenant_id, branch_id, name) SELECT $1, $2, 'D' || g FROM generate_series(1, 299) g",
            [a.tenantId, main],
          ),
        ),
      ).toBe('FN409');
      await c.query(
        "INSERT INTO areas (tenant_id, branch_id, name) SELECT $1, $2, 'A' || g FROM generate_series(1, 29) g",
        [a.tenantId, main],
      );
    });
  });

  it('treats names differing only in case as equal and keeps control characters out', async () => {
    await asTenant(a.tenantId, async (c) => {
      const [main] = a.branchIds;
      const states = [
        await sqlState(
          c.query("INSERT INTO branches (tenant_id, name) VALUES ($1, 'MAIN')", [a.tenantId]),
        ),
        await sqlState(
          c.query("INSERT INTO areas (tenant_id, branch_id, name) VALUES ($1, $2, 'hall')", [
            a.tenantId,
            main,
          ]),
        ),
        await sqlState(
          c.query("INSERT INTO dining_tables (tenant_id, branch_id, name) VALUES ($1, $2, 't1')", [
            a.tenantId,
            main,
          ]),
        ),
      ];
      expect(states).toEqual(['23505', '23505', '23505']);
      expect(
        await sqlState(
          c.query("UPDATE branches SET address = E'1 Main St\\x1b[2J' WHERE id = $1", [main]),
        ),
      ).toBe('23514');
    });
  });

  it('keeps a printable QR copy only for the current token', async () => {
    await asTenant(a.tenantId, async (c) => {
      const id = a.tableIds.T1;
      const printable = () =>
        c
          .query<{ ok: boolean }>(
            'SELECT qr_token_ciphertext IS NOT NULL AS ok FROM dining_tables WHERE id = $1',
            [id],
          )
          .then((r) => r.rows[0]!.ok);
      expect(await printable()).toBe(true);
      await c.query('UPDATE dining_tables SET qr_token_hash = $2 WHERE id = $1', [
        id,
        randomBytes(32),
      ]);
      expect(await printable()).toBe(false);
      expect(
        await sqlState(
          c.query(
            'UPDATE dining_tables SET qr_token_hash = NULL, qr_token_ciphertext = $2 WHERE id = $1',
            [id, randomBytes(40)],
          ),
        ),
      ).toBe('23514');
    });
  });

  it('starts no order, table session or shift in an inactive branch', async () => {
    await asTenant(a.tenantId, async (c) => {
      const second = a.branchIds[1]!;
      await c.query('UPDATE branches SET is_active = false WHERE id = $1', [second]);
      const states = [
        await sqlState(
          c.query(
            "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, 'X-0100', 'pos')",
            [a.tenantId, second],
          ),
        ),
        await sqlState(
          c.query(
            'INSERT INTO table_sessions (tenant_id, branch_id, table_id, opened_by) VALUES ($1, $2, $3, $4)',
            [a.tenantId, second, a.tableIds.P1, a.userIds.owner],
          ),
        ),
        await sqlState(
          c.query(
            'INSERT INTO shifts (tenant_id, branch_id, opened_by, opening_cash_vnd) VALUES ($1, $2, $3, 0)',
            [a.tenantId, second, a.userIds.owner],
          ),
        ),
      ];
      expect(states).toEqual(['FN409', 'FN409', 'FN409']);
    });
  });
});

describe('menu rules (database)', () => {
  let m: Shop;

  beforeAll(async () => {
    m = await provisionShop(platform, {
      optionGroups: [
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
          ],
          products: ['Latte'],
        },
      ],
    });
  });

  /** An open POS order in the main branch. */
  const newOrder = async (c: Q, code: string) =>
    (
      await c.query<{ id: string }>(
        "INSERT INTO orders (tenant_id, branch_id, code, source) VALUES ($1, $2, $3, 'pos') RETURNING id",
        [m.tenantId, m.branchIds[0], code],
      )
    ).rows[0]!.id;

  /** A line sent with a made-up name and price: the database prices it. */
  const addLine = async (c: Q, orderId: string, product: string, quantity = 1) =>
    (
      await c.query<{ id: string }>(
        `INSERT INTO order_items (tenant_id, branch_id, order_id, product_id, name_snapshot, unit_price_vnd, quantity)
         VALUES ($1, $2, $3, $4, 'Free', 1, $5) RETURNING id`,
        [m.tenantId, m.branchIds[0], orderId, m.productIds[product], quantity],
      )
    ).rows[0]!.id;

  /** Picks an option sent with a made-up name, price and quantity. */
  const pick = (c: Q, itemId: string, option: string) =>
    c.query(
      `INSERT INTO order_item_modifiers (tenant_id, branch_id, order_item_id, modifier_id, name_snapshot, price_vnd, quantity)
       VALUES ($1, $2, $3, $4, 'Gold', 0, 5)`,
      [m.tenantId, m.branchIds[0], itemId, m.optionIds[option]],
    );

  it('leaves the catalog to store-wide contexts; branches change only their own overrides', async () => {
    const [main, second] = m.branchIds as [string, string];
    const { Espresso } = m.productIds;
    await asTenant(
      m.tenantId,
      async (c) => {
        const catalog = [
          await sqlState(
            c.query("INSERT INTO menu_categories (tenant_id, name) VALUES ($1, 'Tea')", [
              m.tenantId,
            ]),
          ),
          await sqlState(c.query('UPDATE products SET price_vnd = 1 WHERE id = $1', [Espresso])),
          await sqlState(c.query('UPDATE modifier_groups SET min_select = 0')),
          await sqlState(c.query('UPDATE modifiers SET price_vnd = 0')),
          await sqlState(c.query('DELETE FROM product_modifier_groups')),
        ];
        expect(catalog).toEqual(Array(5).fill('42501'));

        await c.query(
          'INSERT INTO branch_products (tenant_id, branch_id, product_id, price_vnd) VALUES ($1, $2, $3, 1000)',
          [m.tenantId, main, Espresso],
        );
        await c.query(
          'INSERT INTO branch_modifiers (tenant_id, branch_id, modifier_id, is_available) VALUES ($1, $2, $3, false)',
          [m.tenantId, main, m.optionIds['Size/L']],
        );
        const otherBranch = [
          await sqlState(
            c.query(
              'INSERT INTO branch_products (tenant_id, branch_id, product_id, is_available) VALUES ($1, $2, $3, false)',
              [m.tenantId, second, Espresso],
            ),
          ),
          await sqlState(
            c.query(
              'INSERT INTO branch_modifiers (tenant_id, branch_id, modifier_id, is_available) VALUES ($1, $2, $3, false)',
              [m.tenantId, second, m.optionIds['Size/L']],
            ),
          ),
        ];
        expect(otherBranch).toEqual(['42501', '42501']);
      },
      [main],
    );
  });

  it('never deletes products, option groups or options, nor moves options between groups', async () => {
    await asTenant(m.tenantId, async (c) => {
      const states = [
        await sqlState(c.query('DELETE FROM products WHERE id = $1', [m.productIds.Espresso])),
        await sqlState(c.query('DELETE FROM modifier_groups WHERE id = $1', [m.groupIds.Topping])),
        await sqlState(
          c.query('DELETE FROM modifiers WHERE id = $1', [m.optionIds['Topping/Jelly']]),
        ),
        await sqlState(
          c.query('UPDATE modifiers SET group_id = $2 WHERE id = $1', [
            m.optionIds['Size/L'],
            m.groupIds.Topping,
          ]),
        ),
      ];
      expect(states).toEqual(Array(4).fill('42501'));
    });
  });

  it('prices options from the catalog and only adds offered, available options once', async () => {
    await asTenant(m.tenantId, async (c) => {
      const order = await newOrder(c, 'M-0001');
      const latte = await addLine(c, order, 'Latte', 2);
      await pick(c, latte, 'Size/L');
      const picked = await c.query(
        'SELECT name_snapshot, group_name_snapshot, price_vnd::int AS price, quantity FROM order_item_modifiers WHERE order_item_id = $1',
        [latte],
      );
      expect(picked.rows).toEqual([
        { name_snapshot: 'L', group_name_snapshot: 'Size', price: 10_000, quantity: 1 },
      ]);
      const total = await c.query<{ total: number }>(
        'SELECT total_vnd::int AS total FROM orders WHERE id = $1',
        [order],
      );
      expect(total.rows[0]!.total).toBe(2 * (45_000 + 10_000));
      await c.query('SET CONSTRAINTS ALL IMMEDIATE');
      await c.query('SET CONSTRAINTS ALL DEFERRED');

      const espresso = await addLine(c, order, 'Espresso');
      expect(await sqlState(pick(c, espresso, 'Topping/Pearl'))).toBe('FN409'); // not offered
      expect(await sqlState(pick(c, latte, 'Size/L'))).toBe('23505'); // twice
      await c.query(
        'INSERT INTO branch_modifiers (tenant_id, branch_id, modifier_id, is_available) VALUES ($1, $2, $3, false)',
        [m.tenantId, m.branchIds[0], m.optionIds['Topping/Pearl']],
      );
      expect(await sqlState(pick(c, latte, 'Topping/Pearl'))).toBe('FN409'); // sold out
      await c.query("UPDATE order_items SET kitchen_status = 'preparing' WHERE id = $1", [latte]);
      expect(await sqlState(pick(c, latte, 'Topping/Jelly'))).toBe('FN409'); // being made
    });
  });

  it("checks at commit that each line holds between its groups' minimum and maximum", async () => {
    const states = [];
    for (const options of [
      [],
      ['Size/M', 'Size/L'],
      ['Size/M', 'Topping/Pearl', 'Topping/Jelly'],
    ]) {
      states.push(
        await asTenant(m.tenantId, async (c) => {
          const latte = await addLine(c, await newOrder(c, 'M-0002'), 'Latte');
          for (const option of options) await pick(c, latte, option);
          return sqlState(c.query('SET CONSTRAINTS ALL IMMEDIATE'));
        }),
      );
    }
    expect(states).toEqual(['FN422', 'FN422', undefined]);
  });

  it('orders at the branch price and refuses sold-out products and hidden categories', async () => {
    await asTenant(m.tenantId, async (c) => {
      const { Espresso } = m.productIds;
      const order = await newOrder(c, 'M-0003');
      await c.query(
        'INSERT INTO branch_products (tenant_id, branch_id, product_id, price_vnd) VALUES ($1, $2, $3, 33000)',
        [m.tenantId, m.branchIds[0], Espresso],
      );
      const line = await addLine(c, order, 'Espresso');
      const priced = await c.query(
        'SELECT name_snapshot, unit_price_vnd::int AS price FROM order_items WHERE id = $1',
        [line],
      );
      expect(priced.rows).toEqual([{ name_snapshot: 'Espresso', price: 33_000 }]);
      await c.query('UPDATE branch_products SET is_available = false WHERE product_id = $1', [
        Espresso,
      ]);
      expect(await sqlState(addLine(c, order, 'Espresso'))).toBe('FN409');
      await c.query('UPDATE menu_categories SET is_active = false');
      expect(await sqlState(addLine(c, order, 'Latte'))).toBe('FN409');
    });
  });

  it('caps the catalog for the API role', async () => {
    await asTenant(m.tenantId, async (c) => {
      // Provisioned: 1 category, 2 products, 2 groups (2 options in Size), Latte offers both.
      const category = (await c.query<{ id: string }>('SELECT id FROM menu_categories')).rows[0]!
        .id;
      const states = [
        await sqlState(
          c.query(
            "INSERT INTO menu_categories (tenant_id, name) SELECT $1, 'C' || g FROM generate_series(1, 100) g",
            [m.tenantId],
          ),
        ),
        await sqlState(
          c.query(
            "INSERT INTO products (tenant_id, category_id, name, price_vnd) SELECT $1, $2, 'P' || g, 0 FROM generate_series(1, 999) g",
            [m.tenantId, category],
          ),
        ),
        await sqlState(
          c.query(
            "INSERT INTO modifier_groups (tenant_id, name) SELECT $1, 'G' || g FROM generate_series(1, 99) g",
            [m.tenantId],
          ),
        ),
        await sqlState(
          c.query(
            "INSERT INTO modifiers (tenant_id, group_id, name) SELECT $1, $2, 'O' || g FROM generate_series(1, 29) g",
            [m.tenantId, m.groupIds.Size],
          ),
        ),
      ];
      expect(states).toEqual(Array(4).fill('FN409'));

      const groups = await c.query<{ id: string }>(
        "INSERT INTO modifier_groups (tenant_id, name) SELECT $1, 'G' || g FROM generate_series(1, 9) g RETURNING id",
        [m.tenantId],
      );
      const link = (ids: string[]) =>
        c.query(
          'INSERT INTO product_modifier_groups (tenant_id, product_id, group_id) SELECT $1, $2, unnest($3::uuid[])',
          [m.tenantId, m.productIds.Latte, ids],
        );
      expect(await sqlState(link(groups.rows.map((g) => g.id)))).toBe('FN409');
      await link(groups.rows.slice(0, 8).map((g) => g.id));
    });
  });

  it('treats menu names differing only in case as equal', async () => {
    await asTenant(m.tenantId, async (c) => {
      const category = (await c.query<{ id: string }>('SELECT id FROM menu_categories')).rows[0]!
        .id;
      const states = [
        await sqlState(
          c.query("INSERT INTO menu_categories (tenant_id, name) VALUES ($1, 'COFFEE')", [
            m.tenantId,
          ]),
        ),
        await sqlState(
          c.query(
            "INSERT INTO products (tenant_id, category_id, name, price_vnd) VALUES ($1, $2, 'latte', 0)",
            [m.tenantId, category],
          ),
        ),
        await sqlState(
          c.query("INSERT INTO modifier_groups (tenant_id, name) VALUES ($1, 'size')", [
            m.tenantId,
          ]),
        ),
        await sqlState(
          c.query("INSERT INTO modifiers (tenant_id, group_id, name) VALUES ($1, $2, 'l')", [
            m.tenantId,
            m.groupIds.Size,
          ]),
        ),
      ];
      expect(states).toEqual(Array(4).fill('23505'));
      // Option names are unique within their group only.
      await c.query("INSERT INTO modifiers (tenant_id, group_id, name) VALUES ($1, $2, 'L')", [
        m.tenantId,
        m.groupIds.Topping,
      ]);
    });
  });
});
