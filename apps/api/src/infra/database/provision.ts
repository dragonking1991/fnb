import { randomUUID } from 'node:crypto';
import {
  DEFAULT_ROLE_PERMISSIONS,
  INDUSTRY_CATALOG,
  MODULE_CATALOG,
  type ModuleKey,
  type IndustryKey,
  type Plan,
  type SystemRoleKey,
} from '@fnb/contracts';
import type pg from 'pg';
import type { SecretBox } from '../../common/security/crypto.js';
import { issueQrToken } from '../../common/security/qr-token.js';

const ROLE_NAMES: Record<SystemRoleKey, string> = {
  owner: 'Chủ quán',
  manager: 'Quản lý',
  cashier: 'Thu ngân',
  waiter: 'Phục vụ',
  kitchen: 'Bếp / Bar',
};

export interface ProvisionInput {
  readonly code: string;
  readonly name: string;
  readonly plan: Plan;
  readonly industryKey?: IndustryKey;
  readonly branches: readonly string[];
  readonly users: readonly {
    readonly username: string;
    readonly displayName: string;
    readonly password: string;
    readonly role: SystemRoleKey;
    /** Branch indexes; omitted = all branches (owner-style). */
    readonly branches?: readonly number[];
  }[];
  readonly modules?: readonly { readonly key: ModuleKey; readonly enabled: boolean }[];
  readonly menu?: readonly {
    readonly category: string;
    readonly products: readonly { name: string; priceVnd: number }[];
  }[];
  /** Option groups, each offered by the listed products (names from `menu`). */
  readonly optionGroups?: readonly {
    readonly name: string;
    readonly minSelect?: number;
    readonly maxSelect?: number;
    readonly options: readonly { name: string; priceVnd?: number }[];
    readonly products: readonly string[];
  }[];
  readonly tables?: readonly {
    readonly branch: number;
    readonly area: string;
    readonly names: readonly string[];
  }[];
  readonly bankAccount?: {
    readonly bankBin: string;
    readonly accountNumber: string;
    readonly accountName: string;
  };
  readonly webhook?: {
    readonly provider: 'sepay' | 'casso';
    readonly authScheme: 'sepay_hmac' | 'sepay_apikey' | 'casso_v2';
    readonly secret: string;
  };
}

export interface ProvisionResult {
  readonly tenantId: string;
  readonly branchIds: string[];
  readonly userIds: Record<string, string>;
  readonly productIds: Record<string, string>;
  readonly groupIds: Record<string, string>;
  /** Keyed by `Group/Option`. */
  readonly optionIds: Record<string, string>;
  readonly tableIds: Record<string, string>;
  readonly qrTokens: Record<string, string>;
  readonly bankAccountId: string | null;
  readonly webhookEndpointId: string | null;
}

export interface ProvisionDeps {
  readonly hashPassword: (password: string) => Promise<string>;
  readonly secretBox: SecretBox;
  readonly secretAad: (tenantId: string, endpointId: string) => string;
}

/**
 * Creates a complete tenant as the platform role. The platform role is still
 * subject to RLS: after inserting the tenant row it must set the tenant
 * context like any other caller.
 */
export async function provisionTenant(
  pool: pg.Pool,
  input: ProvisionInput,
  deps: ProvisionDeps,
): Promise<ProvisionResult> {
  const industryKey = input.industryKey ?? 'fnb';
  const industry = INDUSTRY_CATALOG.find((item) => item.key === industryKey);
  if (!industry || industry.availability !== 'available')
    throw new Error(`Industry preset is not available for provisioning: ${industryKey}`);
  const client = await pool.connect();
  const q = <R extends pg.QueryResultRow = Record<string, unknown>>(
    text: string,
    values: unknown[] = [],
  ) => client.query<R>(text, values);
  try {
    await q('BEGIN');
    const tenant = await q<{ id: string }>(
      'INSERT INTO tenants (code, name, plan, industry_key) VALUES ($1, $2, $3, $4) RETURNING id',
      [input.code, input.name, input.plan, industryKey],
    );
    const tenantId = tenant.rows[0]!.id;
    await q(
      `SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', 'on', true), set_config('app.user_id', '', true)`,
      [tenantId],
    );

    const branchIds: string[] = [];
    for (const name of input.branches) {
      const r = await q<{ id: string }>(
        'INSERT INTO branches (tenant_id, name) VALUES ($1, $2) RETURNING id',
        [tenantId, name],
      );
      branchIds.push(r.rows[0]!.id);
    }

    const roleIds = new Map<SystemRoleKey, string>();
    for (const [key, permissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS) as [
      SystemRoleKey,
      readonly string[],
    ][]) {
      const r = await q<{ id: string }>(
        'INSERT INTO roles (tenant_id, key, name, is_system) VALUES ($1, $2, $3, true) RETURNING id',
        [tenantId, key, ROLE_NAMES[key]],
      );
      const roleId = r.rows[0]!.id;
      roleIds.set(key, roleId);
      for (const permission of permissions) {
        await q(
          'INSERT INTO role_permissions (tenant_id, role_id, permission) VALUES ($1, $2, $3)',
          [tenantId, roleId, permission],
        );
      }
    }

    const userIds: Record<string, string> = {};
    for (const u of input.users) {
      const allBranches = u.branches === undefined;
      const r = await q<{ id: string }>(
        `INSERT INTO users (tenant_id, username, display_name, password_hash, all_branches)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [tenantId, u.username, u.displayName, await deps.hashPassword(u.password), allBranches],
      );
      const userId = r.rows[0]!.id;
      userIds[u.username] = userId;
      await q('INSERT INTO user_roles (tenant_id, user_id, role_id) VALUES ($1, $2, $3)', [
        tenantId,
        userId,
        roleIds.get(u.role),
      ]);
      for (const index of u.branches ?? []) {
        await q('INSERT INTO user_branches (tenant_id, user_id, branch_id) VALUES ($1, $2, $3)', [
          tenantId,
          userId,
          branchIds[index],
        ]);
      }
    }

    for (const m of input.modules ?? []) {
      await q('INSERT INTO tenant_modules (tenant_id, module_key, enabled) VALUES ($1, $2, $3)', [
        tenantId,
        m.key,
        m.enabled,
      ]);
    }
    if (!input.modules) {
      for (const m of MODULE_CATALOG.filter((x) => x.canDisable)) {
        await q('INSERT INTO tenant_modules (tenant_id, module_key, enabled) VALUES ($1, $2, $3)', [
          tenantId,
          m.key,
          industry.moduleDefaults[m.key] ?? m.defaultEnabled,
        ]);
      }
    }

    const productIds: Record<string, string> = {};
    let categoryOrder = 0;
    for (const c of input.menu ?? []) {
      const cat = await q<{ id: string }>(
        'INSERT INTO menu_categories (tenant_id, name, sort_order) VALUES ($1, $2, $3) RETURNING id',
        [tenantId, c.category, categoryOrder++],
      );
      let productOrder = 0;
      for (const p of c.products) {
        const r = await q<{ id: string }>(
          'INSERT INTO products (tenant_id, category_id, name, price_vnd, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [tenantId, cat.rows[0]!.id, p.name, p.priceVnd, productOrder++],
        );
        productIds[p.name] = r.rows[0]!.id;
      }
    }

    const groupIds: Record<string, string> = {};
    const optionIds: Record<string, string> = {};
    let groupOrder = 0;
    for (const g of input.optionGroups ?? []) {
      const group = await q<{ id: string }>(
        `INSERT INTO modifier_groups (tenant_id, name, min_select, max_select, sort_order)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [tenantId, g.name, g.minSelect ?? 0, g.maxSelect ?? 1, groupOrder++],
      );
      const groupId = group.rows[0]!.id;
      groupIds[g.name] = groupId;
      let optionOrder = 0;
      for (const o of g.options) {
        const r = await q<{ id: string }>(
          `INSERT INTO modifiers (tenant_id, group_id, name, price_vnd, sort_order)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [tenantId, groupId, o.name, o.priceVnd ?? 0, optionOrder++],
        );
        optionIds[`${g.name}/${o.name}`] = r.rows[0]!.id;
      }
      for (const product of g.products) {
        const productId = productIds[product];
        if (!productId) throw new Error(`option group ${g.name}: unknown product ${product}`);
        await q(
          'INSERT INTO product_modifier_groups (tenant_id, product_id, group_id) VALUES ($1, $2, $3)',
          [tenantId, productId, groupId],
        );
      }
    }

    const tableIds: Record<string, string> = {};
    const qrTokens: Record<string, string> = {};
    let areaOrder = 0;
    for (const t of input.tables ?? []) {
      const branchId = branchIds[t.branch]!;
      const area = await q<{ id: string }>(
        'INSERT INTO areas (tenant_id, branch_id, name, sort_order) VALUES ($1, $2, $3, $4) RETURNING id',
        [tenantId, branchId, t.area, areaOrder++],
      );
      let tableOrder = 0;
      for (const name of t.names) {
        const id = (await q<{ id: string }>('SELECT uuidv7() AS id')).rows[0]!.id;
        const qr = issueQrToken(deps.secretBox, tenantId, id);
        await q(
          `INSERT INTO dining_tables (id, tenant_id, branch_id, area_id, name, sort_order, qr_token_hash, qr_token_ciphertext, qr_rotated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
          [id, tenantId, branchId, area.rows[0]!.id, name, tableOrder++, qr.hash, qr.ciphertext],
        );
        tableIds[name] = id;
        qrTokens[name] = qr.token;
      }
    }

    let bankAccountId: string | null = null;
    let webhookEndpointId: string | null = null;
    if (input.bankAccount) {
      const r = await q<{ id: string }>(
        `INSERT INTO bank_accounts (tenant_id, bank_bin, account_number, account_name, status, activates_at)
         VALUES ($1, $2, $3, $4, 'active', now()) RETURNING id`,
        [
          tenantId,
          input.bankAccount.bankBin,
          input.bankAccount.accountNumber,
          input.bankAccount.accountName,
        ],
      );
      bankAccountId = r.rows[0]!.id;
      if (input.webhook) {
        webhookEndpointId = randomUUID();
        await q(
          `INSERT INTO payment_webhook_endpoints (id, tenant_id, bank_account_id, provider, auth_scheme, secret_ciphertext, secret_hint)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            webhookEndpointId,
            tenantId,
            bankAccountId,
            input.webhook.provider,
            input.webhook.authScheme,
            deps.secretBox.encrypt(
              input.webhook.secret,
              deps.secretAad(tenantId, webhookEndpointId),
            ),
            input.webhook.secret.slice(-4),
          ],
        );
      }
    }

    await q('COMMIT');
    return {
      tenantId,
      branchIds,
      userIds,
      productIds,
      groupIds,
      optionIds,
      tableIds,
      qrTokens,
      bankAccountId,
      webhookEndpointId,
    };
  } catch (err) {
    await q('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
