import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  MOMO_RULES,
  type MomoEnvironment,
  type MomoMerchantState,
  type MomoMerchantView,
  type MomoSettingsView,
  type SaveMomoMerchantRequest,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { ApiError } from '../../common/http/api-error.js';
import { SecretBox } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { StepUpService } from '../auth/step-up.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import type { MomoCredentials } from './momo-gateway.js';

const HOUR = 3_600_000;
const LIST_MAX = 20;

export const momoSecretAad = (tenantId: string, merchantId: string): string =>
  `momo:${tenantId}:${merchantId}`;

export interface ResolvedMomoMerchant extends MomoCredentials {
  readonly id: string;
  readonly tenantId: string;
}

export function momoMerchantState(
  row: { status: string; activates_at: Date },
  now: number,
): MomoMerchantState {
  if (row.status === 'disabled') return 'disabled';
  return row.activates_at.getTime() > now ? 'cooling_off' : 'live';
}

/**
 * MoMo Business credentials (where MoMo money lands). Saving needs a fresh
 * password; production credentials wait a 24-hour cooling-off (enforced by
 * the database too) while every owner's screen is told, so a stolen session
 * cannot quietly redirect payments. The secret key is sealed at rest and the
 * API role cannot read the column; only the narrow lookup returns it.
 */
@Injectable()
export class MomoMerchantsService {
  private readonly logger = new Logger(MomoMerchantsService.name);
  private readonly box: SecretBox;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly stepUp: StepUpService,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }

  get sandboxAllowed(): boolean {
    return this.config.MOMO_ALLOW_SANDBOX
      ? this.config.MOMO_ALLOW_SANDBOX === 'true'
      : this.config.NODE_ENV !== 'production';
  }

  async settings(principal: Principal): Promise<MomoSettingsView> {
    const merchants = await this.db.withTenant(contextOf(principal), (trx) => this.read(trx));
    return {
      serverReady: Boolean(this.config.PUBLIC_API_URL),
      sandboxAllowed: this.sandboxAllowed,
      merchants,
    };
  }

  async save(
    principal: Principal,
    body: SaveMomoMerchantRequest,
    meta: ClientMeta,
  ): Promise<MomoMerchantView> {
    if (body.environment === 'sandbox' && !this.sandboxAllowed)
      throw ApiError.validation([{ path: 'environment', message: 'sandbox_not_allowed' }]);
    await this.stepUp.require(principal, body.currentPassword, meta);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      await this.lockTenant(trx);
      const now = Date.now();
      const rows = await this.rows(trx);
      // One change at a time: a second request cannot shorten the first one's cooling-off.
      if (rows.some((r) => momoMerchantState(r, now) === 'cooling_off'))
        throw ApiError.conflict('momo_change_pending');
      const activatesAt =
        body.environment === 'production'
          ? new Date(now + MOMO_RULES.coolingOffHours * HOUR + 60_000)
          : new Date(now + 1_000);
      // The AAD binds the sealed secret to its row, so the id is chosen here.
      const id = randomUUID();
      await trx
        .insertInto('momo_merchants')
        .values({
          id,
          tenant_id: principal.tenantId,
          environment: body.environment,
          partner_code: body.partnerCode,
          access_key: body.accessKey,
          secret_ciphertext: this.box.encrypt(
            body.secretKey,
            momoSecretAad(principal.tenantId, id),
          ),
          secret_hint: body.secretKey.slice(-4),
          activates_at: activatesAt,
          created_by: principal.userId,
        })
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'payout_account.momo_requested',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'momo_merchant',
        entityId: id,
        data: {
          from: rows
            .filter((r) => r.status === 'active')
            .map((r) => ({ environment: r.environment, partnerCode: r.partner_code })),
          to: { environment: body.environment, partnerCode: body.partnerCode },
          activatesAt: activatesAt.toISOString(),
          deviceId: principal.deviceId,
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return this.one(trx, id);
    });
    this.announce(principal, view);
    return view;
  }

  async disable(
    principal: Principal,
    id: string,
    password: string | undefined,
    meta: ClientMeta,
  ): Promise<MomoMerchantView> {
    await this.stepUp.require(principal, password, meta);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      await this.lockTenant(trx);
      const row = await trx
        .selectFrom('momo_merchants')
        .select(['id', 'status', 'environment', 'partner_code', 'activates_at'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!row) throw ApiError.notFound();
      if (row.status === 'disabled') throw ApiError.conflict('conflict', 'already disabled');
      await trx
        .updateTable('momo_merchants')
        .set({ status: 'disabled', disabled_by: principal.userId, disabled_at: new Date() })
        .where('id', '=', id)
        .execute();
      // Codes already shown for this merchant must not be paid any more.
      await trx
        .updateTable('momo_payments')
        .set({ status: 'cancelled' })
        .where('merchant_id', '=', id)
        .where('status', '=', 'pending')
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'payout_account.momo_disabled',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'momo_merchant',
        entityId: id,
        data: {
          environment: row.environment,
          partnerCode: row.partner_code,
          state: momoMerchantState(row, Date.now()),
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return this.one(trx, id);
    });
    this.announce(principal, view);
    return view;
  }

  /** The merchant new payments use: the most recently activated live one. */
  async current(trx: Tx): Promise<{ id: string; environment: MomoEnvironment } | undefined> {
    return trx
      .selectFrom('momo_merchants')
      .select(['id', 'environment'])
      .where('status', '=', 'active')
      .where('activates_at', '<=', new Date())
      .orderBy('activates_at', 'desc')
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
  }

  /**
   * Credentials for a merchant, outside any tenant context (narrow DEFINER
   * lookup). `null` when unknown, disabled-before-use or undecryptable.
   */
  async resolve(merchantId: string): Promise<ResolvedMomoMerchant | null> {
    const row = await this.db.lookup(async (db) => {
      const { rows } = await sql<{
        tenant_id: string;
        environment: MomoEnvironment;
        partner_code: string;
        access_key: string;
        secret_ciphertext: Buffer;
        status: string;
      }>`SELECT * FROM app.resolve_momo_merchant(${merchantId}::uuid)`.execute(db);
      return rows[0];
    });
    if (!row || row.secret_ciphertext.length === 0) return null;
    if (row.environment === 'sandbox' && !this.sandboxAllowed) return null;
    try {
      return {
        id: merchantId,
        tenantId: row.tenant_id,
        environment: row.environment,
        partnerCode: row.partner_code,
        accessKey: row.access_key,
        secretKey: this.box.decrypt(
          row.secret_ciphertext,
          momoSecretAad(row.tenant_id, merchantId),
        ),
      };
    } catch {
      this.logger.error(
        { merchantId },
        'MoMo secret cannot be decrypted (wrong key or tampered row)',
      );
      return null;
    }
  }

  private announce(principal: Principal, view: MomoMerchantView): void {
    this.realtime.emit(rooms.payoutOwners(principal.tenantId), 'payout_account.changed', {
      momoMerchantId: view.id,
      state: view.state,
    });
  }

  private async lockTenant(trx: Tx): Promise<void> {
    await sql`SELECT pg_advisory_xact_lock(hashtext('momo-merchants:' || current_setting('app.tenant_id')))`.execute(
      trx,
    );
  }

  private rows(trx: Tx, id?: string) {
    let query = trx
      .selectFrom('momo_merchants as m')
      .leftJoin('users as u', 'u.id', 'm.created_by')
      .select([
        'm.id',
        'm.environment',
        'm.partner_code',
        'm.secret_hint',
        'm.status',
        'm.activates_at',
        'm.created_at',
        'm.last_ipn_at',
        'u.display_name as created_by_name',
      ])
      .orderBy('m.created_at', 'desc')
      .limit(LIST_MAX);
    if (id) query = query.where('m.id', '=', id);
    return query.execute();
  }

  private async read(trx: Tx): Promise<MomoMerchantView[]> {
    const rows = await this.rows(trx);
    const current = await this.current(trx);
    const now = Date.now();
    return rows.map((r) => ({
      id: r.id,
      environment: r.environment,
      partnerCode: r.partner_code,
      secretHint: r.secret_hint,
      state: momoMerchantState(r, now),
      inUse: r.id === current?.id,
      activatesAt: r.activates_at.toISOString(),
      createdAt: r.created_at.toISOString(),
      createdBy: r.created_by_name,
      lastIpnAt: r.last_ipn_at?.toISOString() ?? null,
    }));
  }

  private async one(trx: Tx, id: string): Promise<MomoMerchantView> {
    const view = (await this.read(trx)).find((m) => m.id === id);
    if (!view) throw ApiError.notFound();
    return view;
  }
}
