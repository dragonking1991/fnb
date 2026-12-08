import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { renderMessage, type MessageTemplate } from '@fnb/contracts';
import { sql } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting } from '../app-config/module-state.js';
import {
  MESSAGE_PROVIDER,
  type MessageProvider,
  type OutgoingMessage,
} from './message-provider.js';

const BATCH = 50;
const MAX_ATTEMPTS = 5;
const LEASE_MINUTES = 5;

interface DueRow {
  id: string;
  template: MessageTemplate;
  attempts: number;
  customer_name: string;
  phone: string;
  messaging_consent: boolean;
  branch_name: string;
  timezone: string;
  starts_at: Date | null;
  appointment_status: string | null;
}

/** Why a due message is dropped instead of sent; null = deliver. */
function skipReason(row: DueRow): string | null {
  if (!row.messaging_consent) return 'no_consent';
  const expected = row.template === 'appointment_cancelled' ? 'cancelled' : 'booked';
  if (row.starts_at && row.appointment_status !== expected) return 'appointment_changed';
  return null;
}

function render(row: DueRow): string {
  const at = row.starts_at ?? new Date();
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('vi-VN', { timeZone: row.timezone, ...options }).format(at);
  return renderMessage('vi', row.template, {
    shop: row.branch_name,
    name: row.customer_name,
    time: part({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
    date: part({ day: '2-digit', month: '2-digit', year: 'numeric' }),
  });
}

/**
 * Polls the outbox. Claiming (with a lease) and recording the outcome are two
 * short transactions; the provider call happens outside any transaction, so a
 * slow provider never holds row locks. A crash mid-send leaves a lease that
 * expires and is retried with the same message id (at-least-once).
 */
@Injectable()
export class MessageDispatcher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MessageDispatcher.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MESSAGE_PROVIDER) private readonly provider: MessageProvider | null,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.provider || this.config.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), this.config.MESSAGING_POLL_SECONDS * 1000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.runOnce();
    } catch (error) {
      this.logger.error({ err: (error as Error).message }, 'message dispatch failed');
    } finally {
      this.running = false;
    }
  }

  /** One pass over every tenant with due work; returns the number of messages delivered. */
  async runOnce(provider: MessageProvider | null = this.provider): Promise<number> {
    if (!provider) return 0;
    const { rows } = await this.db.lookup((db) =>
      sql<{ tenant_id: string }>`SELECT tenant_id FROM app.message_due_tenants(${100})`.execute(db),
    );
    let delivered = 0;
    for (const { tenant_id } of rows) delivered += await this.runTenant(tenant_id, provider);
    return delivered;
  }

  private async runTenant(tenantId: string, provider: MessageProvider): Promise<number> {
    const claimed = await this.db.withTenant({ tenantId, branches: '*' }, async (trx) => {
      await trx
        .updateTable('message_outbox')
        .set({ status: 'skipped', last_error: 'expired', locked_until: null })
        .where('status', 'in', ['queued', 'sending'])
        .where('expires_at', '<=', new Date())
        .execute();
      const tenant = await trx
        .selectFrom('tenants')
        .select('plan')
        .where('id', '=', tenantId)
        .executeTakeFirstOrThrow();
      const modules = await loadModuleState(trx, tenant.plan);
      if (!modules.enabled.has('reminders')) return [];
      const setting = (name: string, fallback: number) =>
        moduleSetting(modules, 'reminders', name, fallback);
      const { count } = await trx
        .selectFrom('message_outbox')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('status', '=', 'sent')
        .where('sent_at', '>', sql<Date>`now() - interval '1 hour'`)
        .executeTakeFirstOrThrow();
      const quota = Math.min(BATCH, setting('hourlyLimit', 60) - Number(count));
      if (quota <= 0) return [];
      const { rows } = await sql<DueRow>`
        SELECT o.id, o.template, o.attempts, c.name AS customer_name, c.phone,
               c.messaging_consent, b.name AS branch_name, b.timezone,
               a.starts_at, a.status AS appointment_status
          FROM message_outbox o
          JOIN customers c ON c.tenant_id = o.tenant_id AND c.id = o.customer_id
          JOIN branches b ON b.tenant_id = o.tenant_id AND b.id = o.branch_id
          LEFT JOIN appointments a ON a.tenant_id = o.tenant_id AND a.id = o.appointment_id
         WHERE ((o.status = 'queued' AND o.send_after <= now())
             OR (o.status = 'sending' AND o.locked_until < now()))
           AND app.outside_quiet_hours(now(), b.timezone,
                 ${setting('quietStartHour', 21)}::int, ${setting('quietEndHour', 8)}::int)
         ORDER BY o.send_after
         LIMIT ${quota}
           FOR UPDATE OF o SKIP LOCKED`.execute(trx);
      const out: (OutgoingMessage & { attempts: number })[] = [];
      for (const row of rows) {
        const reason = skipReason(row);
        if (reason) {
          await trx
            .updateTable('message_outbox')
            .set({ status: 'skipped', last_error: reason, locked_until: null })
            .where('id', '=', row.id)
            .execute();
          continue;
        }
        await trx
          .updateTable('message_outbox')
          .set({
            status: 'sending',
            attempts: row.attempts + 1,
            locked_until: sql<Date>`now() + make_interval(mins => ${LEASE_MINUTES})`,
          })
          .where('id', '=', row.id)
          .execute();
        out.push({ id: row.id, to: row.phone, text: render(row), attempts: row.attempts + 1 });
      }
      return out;
    });

    let delivered = 0;
    for (const message of claimed) {
      let update: Parameters<typeof this.finish>[2];
      try {
        const { ref } = await provider.send(message);
        update = { status: 'sent', sent_at: new Date(), provider_ref: ref.slice(0, 200) };
        delivered++;
      } catch (error) {
        const code = (error as { code?: unknown }).code;
        const lastError = (typeof code === 'string' ? code : 'provider_error').slice(0, 200);
        update =
          message.attempts >= MAX_ATTEMPTS
            ? { status: 'failed', last_error: lastError }
            : {
                status: 'queued',
                last_error: lastError,
                send_after: new Date(Date.now() + 2 ** message.attempts * 60_000),
              };
      }
      await this.finish(tenantId, message.id, update);
    }
    return delivered;
  }

  private finish(
    tenantId: string,
    id: string,
    update:
      | { status: 'sent'; sent_at: Date; provider_ref: string }
      | { status: 'failed'; last_error: string }
      | { status: 'queued'; last_error: string; send_after: Date },
  ): Promise<unknown> {
    return this.db.withTenant({ tenantId, branches: '*' }, (trx) =>
      trx
        .updateTable('message_outbox')
        .set({ ...update, locked_until: null })
        .where('id', '=', id)
        .where('status', '=', 'sending')
        .execute(),
    );
  }
}
