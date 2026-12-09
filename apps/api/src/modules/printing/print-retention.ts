import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { sql } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database } from '../../infra/database/database.js';

const RETENTION_DAYS = 90;
const BATCH = 1000;
const PAGE = 500;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Deletes print jobs older than 90 days (KL-07), tenant by tenant under RLS.
 * The database refuses to delete anything younger (app.guard_print_jobs).
 */
@Injectable()
export class PrintRetention implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PrintRetention.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), HOUR_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const deleted = await this.runOnce();
      if (deleted > 0) this.logger.log({ deleted }, 'old print jobs purged');
    } catch (error) {
      this.logger.error({ err: (error as Error).message }, 'print retention failed');
    } finally {
      this.running = false;
    }
  }

  /** One pass; returns the number of jobs deleted. */
  async runOnce(): Promise<number> {
    let deleted = 0;
    let after: string | null = null;
    for (;;) {
      const { rows } = await this.db.lookup((db) =>
        sql<{
          tenant_id: string;
        }>`SELECT tenant_id FROM app.retention_tenants(${after}::uuid, ${PAGE})`.execute(db),
      );
      for (const { tenant_id: tenantId } of rows) deleted += await this.purge(tenantId);
      if (rows.length < PAGE) return deleted;
      after = rows.at(-1)!.tenant_id;
    }
  }

  private purge(tenantId: string): Promise<number> {
    return this.db.withTenant({ tenantId, branches: '*' }, async (trx) => {
      const result = await trx
        .deleteFrom('print_jobs')
        .where(
          'id',
          'in',
          trx
            .selectFrom('print_jobs')
            .select('id')
            .where('created_at', '<', sql<Date>`now() - make_interval(days => ${RETENTION_DAYS})`)
            .limit(BATCH),
        )
        .executeTakeFirst();
      return Number(result.numDeletedRows);
    });
  }
}
