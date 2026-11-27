import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import pg from 'pg';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { isUuid } from '../../common/security/crypto.js';
import type { DB } from './schema.js';

// int8 → number (all money/count values are far below 2^53); fail loudly otherwise.
pg.types.setTypeParser(pg.types.builtins.INT8, (value: string) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new Error('int8 value exceeds the safe integer range');
  return n;
});

/**
 * Row-Level Security context for one transaction. `branches: '*'` means every
 * branch of the tenant (owner, system jobs); otherwise an explicit allowlist.
 */
export interface TenantContext {
  readonly tenantId: string;
  readonly userId?: string | null;
  readonly branches: '*' | readonly string[];
}

export type Tx = Transaction<DB>;

export function createPool(
  connectionString: string,
  max: number,
  applicationName: string,
): pg.Pool {
  return new pg.Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    application_name: applicationName,
  });
}

@Injectable()
export class Database implements OnModuleDestroy {
  private readonly logger = new Logger(Database.name);
  readonly pool: pg.Pool;
  /** Runtime connection (fnb_app). Only use inside withTenant() or lookup(). */
  private readonly db: Kysely<DB>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.pool = createPool(config.DATABASE_URL, config.DATABASE_POOL_MAX, 'fnb-api');
    this.pool.on('error', (err) =>
      this.logger.error({ err: err.message }, 'idle database client error'),
    );
    this.db = new Kysely<DB>({ dialect: new PostgresDialect({ pool: this.pool }) });
  }

  /**
   * Runs `fn` in a transaction whose RLS context is set with
   * set_config(..., is_local => true): the settings vanish at COMMIT/ROLLBACK,
   * so pooled connections never carry one tenant's context into another request.
   */
  withTenant<T>(ctx: TenantContext, fn: (trx: Tx) => Promise<T>): Promise<T> {
    if (!isUuid(ctx.tenantId)) throw new Error('withTenant: invalid tenant id');
    if (ctx.userId != null && !isUuid(ctx.userId)) throw new Error('withTenant: invalid user id');
    const all = ctx.branches === '*';
    const ids = all ? [] : [...ctx.branches];
    if (!ids.every(isUuid)) throw new Error('withTenant: invalid branch id');
    return this.db.transaction().execute(async (trx) => {
      await sql`
        SELECT set_config('app.tenant_id', ${ctx.tenantId}, true),
               set_config('app.user_id', ${ctx.userId ?? ''}, true),
               set_config('app.all_branches', ${all ? 'on' : 'off'}, true),
               set_config('app.branch_ids', ${`{${ids.join(',')}}`}, true)
      `.execute(trx);
      return fn(trx);
    });
  }

  /** Calls pre-context SECURITY DEFINER lookups (no tenant context exists yet). */
  lookup<T>(fn: (db: Kysely<DB>) => Promise<T>): Promise<T> {
    return fn(this.db);
  }

  async ping(): Promise<void> {
    await sql`SELECT 1`.execute(this.db);
  }

  async onModuleDestroy(): Promise<void> {
    await this.db.destroy();
  }
}
