import { Injectable } from '@nestjs/common';
import {
  PAYOUT_ACCOUNT_RULES,
  bankNameOf,
  type CreatePayoutAccountRequest,
  type PayoutAccountState,
  type PayoutAccountView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { StepUpService } from '../auth/step-up.service.js';
import { limitReached } from '../floor/floor.queries.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';

const HOUR = 3_600_000;
/** Open requests at once; a stolen session cannot flood the owners' devices. */
const PENDING_MAX = 3;
const LIST_MAX = 50;
const APPROVING_DEVICE_KINDS = new Set(['pos', 'owner']);

export function payoutState(
  row: { status: string; created_at: Date; activates_at: Date },
  now: number,
): PayoutAccountState {
  if (row.status === 'disabled') return 'disabled';
  if (row.status === 'pending')
    return row.created_at.getTime() + PAYOUT_ACCOUNT_RULES.approvalHours * HOUR > now
      ? 'awaiting_device'
      : 'expired';
  return row.activates_at.getTime() > now ? 'cooling_off' : 'live';
}

/**
 * Payout accounts (H2, account substitution). A change takes two steps:
 * 1. an owner files it with their password (any surface);
 * 2. an owner approves it, again with a password, on an enrolled POS or
 *    owner device that existed before the request and is not the device the
 *    request came from;
 * then the account waits a 24-hour cooling-off before QR codes use it.
 * Every step is audited (old → new) and pushed to all owners' screens, so a
 * stolen web session alone can never redirect the shop's money. The
 * database enforces the same rules (`0014`).
 */
@Injectable()
export class PayoutAccountsService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly stepUp: StepUpService,
  ) {}

  list(principal: Principal): Promise<PayoutAccountView[]> {
    return this.db.withTenant(contextOf(principal), (trx) => this.read(trx));
  }

  async create(
    principal: Principal,
    body: CreatePayoutAccountRequest,
    meta: ClientMeta,
  ): Promise<PayoutAccountView> {
    await this.stepUp.require(principal, body.currentPassword, meta);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext('payout-accounts:' || current_setting('app.tenant_id')))`.execute(
        trx,
      );
      // An unapproved request that ran out of time no longer blocks the number.
      await trx
        .updateTable('bank_accounts')
        .set({ status: 'disabled', disabled_by: principal.userId, disabled_at: new Date() })
        .where('status', '=', 'pending')
        .where('bank_bin', '=', body.bankBin)
        .where('account_number', '=', body.accountNumber)
        .where('created_at', '<', sql<Date>`now() - interval '24 hours'`)
        .execute();
      const pending = await trx
        .selectFrom('bank_accounts')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('status', '=', 'pending')
        .where('created_at', '>=', sql<Date>`now() - interval '24 hours'`)
        .executeTakeFirstOrThrow();
      if (Number(pending.n) >= PENDING_MAX) throw limitReached(PENDING_MAX);

      const before = await trx
        .selectFrom('bank_accounts')
        .select(['bank_bin', 'account_number', 'account_name'])
        .where('status', '=', 'active')
        .orderBy('created_at')
        .execute();
      const inserted = await trx
        .insertInto('bank_accounts')
        .values({
          tenant_id: principal.tenantId,
          bank_bin: body.bankBin,
          account_number: body.accountNumber,
          account_name: body.accountName,
          created_by: principal.userId,
          requested_device_id: principal.deviceId,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch((err: unknown) => {
          if ((err as { code?: string }).code === '23505')
            throw ApiError.conflict('payout_account_exists');
          throw err;
        });
      await this.audit.record(trx, principal.tenantId, {
        action: 'payout_account.requested',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'bank_account',
        entityId: inserted.id,
        data: {
          from: before.map(describe),
          to: {
            bankBin: body.bankBin,
            accountNumber: body.accountNumber,
            accountName: body.accountName,
          },
          deviceId: principal.deviceId,
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return this.one(trx, inserted.id);
    });
    this.announce(principal, view);
    return view;
  }

  async verify(
    principal: Principal,
    id: string,
    password: string,
    meta: ClientMeta,
  ): Promise<PayoutAccountView> {
    const deviceId = principal.deviceId;
    if (!deviceId || !principal.deviceKind || !APPROVING_DEVICE_KINDS.has(principal.deviceKind))
      throw ApiError.forbidden('device_approval_required');
    await this.stepUp.confirm(principal, password, meta);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      const account = await this.lock(trx, id);
      if (account.status !== 'pending')
        throw ApiError.conflict('conflict', 'not awaiting approval');
      if (payoutState(account, Date.now()) === 'expired')
        throw ApiError.conflict('payout_request_expired');
      const device = await trx
        .selectFrom('devices')
        .select(['name', 'enrolled_at', 'status'])
        .where('id', '=', deviceId)
        .executeTakeFirst();
      if (
        account.requested_device_id === deviceId ||
        device?.status !== 'active' ||
        !device.enrolled_at ||
        device.enrolled_at >= account.created_at
      )
        throw ApiError.forbidden('device_approval_required');

      await trx
        .updateTable('bank_accounts')
        .set({
          status: 'active',
          verified_by: principal.userId,
          verified_device_id: deviceId,
          verified_at: sql<Date>`now()`,
          activates_at: sql<Date>`now() + interval '24 hours'`,
        })
        .where('id', '=', id)
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'payout_account.verified',
        actorType: 'user',
        actorId: principal.userId,
        branchId: principal.deviceBranchId,
        entityType: 'bank_account',
        entityId: id,
        data: { account: describe(account), deviceId, deviceName: device.name },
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
  ): Promise<PayoutAccountView> {
    await this.stepUp.require(principal, password, meta);
    const view = await this.db.withTenant(contextOf(principal), async (trx) => {
      const account = await this.lock(trx, id);
      if (account.status === 'disabled') throw ApiError.conflict('conflict', 'already disabled');
      await trx
        .updateTable('bank_accounts')
        .set({ status: 'disabled', disabled_by: principal.userId, disabled_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'payout_account.disabled',
        actorType: 'user',
        actorId: principal.userId,
        entityType: 'bank_account',
        entityId: id,
        data: { account: describe(account), state: payoutState(account, Date.now()) },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return this.one(trx, id);
    });
    this.announce(principal, view);
    return view;
  }

  private announce(principal: Principal, view: PayoutAccountView): void {
    this.realtime.emit(rooms.payoutOwners(principal.tenantId), 'payout_account.changed', {
      accountId: view.id,
      state: view.state,
    });
  }

  private async lock(trx: Tx, id: string) {
    await sql`SELECT pg_advisory_xact_lock(hashtext('payout-accounts:' || current_setting('app.tenant_id')))`.execute(
      trx,
    );
    const account = await trx
      .selectFrom('bank_accounts')
      .select([
        'id',
        'status',
        'bank_bin',
        'account_number',
        'account_name',
        'created_at',
        'activates_at',
        'requested_device_id',
      ])
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!account) throw ApiError.notFound();
    return account;
  }

  private async one(trx: Tx, id: string): Promise<PayoutAccountView> {
    const all = await this.read(trx, id);
    const view = all.find((a) => a.id === id);
    if (!view) throw ApiError.notFound();
    return view;
  }

  /** Newest first; `inUse` mirrors the account VietQR intents pick (oldest live one). */
  private async read(trx: Tx, onlyId?: string): Promise<PayoutAccountView[]> {
    let query = trx
      .selectFrom('bank_accounts as a')
      .leftJoin('users as cu', (j) =>
        j.onRef('cu.tenant_id', '=', 'a.tenant_id').onRef('cu.id', '=', 'a.created_by'),
      )
      .leftJoin('users as vu', (j) =>
        j.onRef('vu.tenant_id', '=', 'a.tenant_id').onRef('vu.id', '=', 'a.verified_by'),
      )
      .leftJoin('users as du', (j) =>
        j.onRef('du.tenant_id', '=', 'a.tenant_id').onRef('du.id', '=', 'a.disabled_by'),
      )
      .leftJoin('devices as d', (j) =>
        j.onRef('d.tenant_id', '=', 'a.tenant_id').onRef('d.id', '=', 'a.verified_device_id'),
      )
      .select([
        'a.id',
        'a.bank_bin',
        'a.account_number',
        'a.account_name',
        'a.status',
        'a.created_at',
        'a.activates_at',
        'a.verified_at',
        'a.disabled_at',
        'cu.display_name as created_by_name',
        'vu.display_name as verified_by_name',
        'du.display_name as disabled_by_name',
        'd.name as device_name',
      ])
      .orderBy('a.created_at', 'desc')
      .limit(LIST_MAX);
    if (onlyId) query = query.where('a.id', '=', onlyId);
    const rows = await query.execute();
    const inUse = await trx
      .selectFrom('bank_accounts')
      .select('id')
      .where('status', '=', 'active')
      .where('activates_at', '<=', new Date())
      .orderBy('created_at')
      .executeTakeFirst();
    const now = Date.now();
    return rows.map((r) => {
      const state = payoutState(r, now);
      return {
        id: r.id,
        bankBin: r.bank_bin,
        bankName: bankNameOf(r.bank_bin),
        accountNumber: r.account_number,
        accountName: r.account_name,
        state,
        inUse: r.id === inUse?.id,
        createdAt: r.created_at.toISOString(),
        createdBy: r.created_by_name,
        approveBefore:
          r.status === 'pending'
            ? new Date(
                r.created_at.getTime() + PAYOUT_ACCOUNT_RULES.approvalHours * HOUR,
              ).toISOString()
            : null,
        verifiedAt: r.verified_at?.toISOString() ?? null,
        verifiedBy: r.verified_by_name,
        verifiedDevice: r.device_name,
        activatesAt: r.status === 'active' ? r.activates_at.toISOString() : null,
        disabledAt: r.disabled_at?.toISOString() ?? null,
        disabledBy: r.disabled_by_name,
      };
    });
  }
}

function describe(account: { bank_bin: string; account_number: string; account_name: string }) {
  return {
    bankBin: account.bank_bin,
    accountNumber: account.account_number,
    accountName: account.account_name,
  };
}
