import { Inject, Injectable } from '@nestjs/common';
import {
  GUEST_TEXT_PREFIXES,
  customerSearchKey,
  type BookingLinkRotate,
  type BookingLinkUpdate,
  type BookingLinkView,
  type PublicBookingAccepted,
  type PublicBookingRequest,
  type PublicBookingView,
  type PublicSlots,
  type PublicSlotsQuery,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { SecretBox, randomToken, safeEqual, sha256 } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting } from '../app-config/module-state.js';
import { loadTextOverrides } from '../app-config/text-overrides.js';
import { AuditService } from '../audit/audit.service.js';
import { QrProbeLimiter } from '../public-qr/qr-probe-limiter.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';

interface Link {
  readonly tenantId: string;
  readonly branchId: string;
}

interface Rules {
  readonly slotMinutes: number;
  readonly daysAhead: number;
  readonly minNoticeMinutes: number;
  readonly maxActivePerPhone: number;
  readonly dailyLimit: number;
}

const tokenAad = (tenantId: string, branchId: string) => `booking-link:${tenantId}:${branchId}`;
const BLOCKING = ['booked', 'checked_in', 'completed'] as const;

/**
 * Public booking page of a branch. Guests only ever see free start times on an
 * aligned grid inside the resource's opening windows; every booking is checked
 * again under the resource lock, and the database exclusion constraint has the
 * last word on overlaps.
 */
@Injectable()
export class BookingService {
  private readonly box: SecretBox;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly probes: QrProbeLimiter,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }

  async info(token: string, ip: string): Promise<PublicBookingView> {
    const link = await this.resolve(token, ip);
    return this.db.withTenant(
      { tenantId: link.tenantId, branches: [link.branchId] },
      async (trx) => {
        const rules = await this.rules(trx, link);
        const branch = await trx
          .selectFrom('branches')
          .innerJoin('tenants', 'tenants.id', 'branches.tenant_id')
          .select([
            'branches.name as branch_name',
            'branches.timezone',
            'tenants.name as shop_name',
          ])
          .where('branches.id', '=', link.branchId)
          .executeTakeFirstOrThrow();
        const resources = await trx
          .selectFrom('resources')
          .select(['id', 'name'])
          .where('branch_id', '=', link.branchId)
          .where('is_active', '=', true)
          .orderBy('name')
          .execute();
        return {
          shopName: branch.shop_name,
          branchName: branch.branch_name,
          timezone: branch.timezone,
          slotMinutes: rules.slotMinutes,
          daysAhead: rules.daysAhead,
          resources,
          textOverrides: await loadTextOverrides(trx, GUEST_TEXT_PREFIXES),
        };
      },
    );
  }

  async slots(token: string, query: PublicSlotsQuery, ip: string): Promise<PublicSlots> {
    const link = await this.resolve(token, ip);
    return this.db.withTenant(
      { tenantId: link.tenantId, branches: [link.branchId] },
      async (trx) => {
        const rules = await this.rules(trx, link);
        const resource = await activeResource(trx, link.branchId, query.resourceId);
        if (!resource) throw ApiError.notFound();
        const free = await freeSlots(trx, link.branchId, resource.id, query.date, rules);
        return { date: query.date, slots: free.map((slot) => slot.toISOString()) };
      },
    );
  }

  async book(
    token: string,
    input: PublicBookingRequest,
    ip: string,
  ): Promise<PublicBookingAccepted> {
    const link = await this.resolve(token, ip);
    const result = await this.db
      .withTenant({ tenantId: link.tenantId, branches: [link.branchId] }, async (trx) => {
        const rules = await this.rules(trx, link);
        const resource = await activeResource(trx, link.branchId, input.resourceId, true);
        if (!resource) throw ApiError.notFound();

        const { count: recent } = await trx
          .selectFrom('appointments')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('branch_id', '=', link.branchId)
          .where('source', '=', 'online')
          .where('created_at', '>', sql<Date>`now() - interval '1 day'`)
          .executeTakeFirstOrThrow();
        if (Number(recent) >= rules.dailyLimit)
          throw new ApiError(429, 'rate_limited', { detail: 'booking_daily_limit' });

        const startsAt = new Date(input.startsAt);
        const { rows } = await sql<{ day: string }>`
          SELECT to_char((${startsAt}::timestamptz AT TIME ZONE b.timezone)::date, 'YYYY-MM-DD') AS day
            FROM branches b WHERE b.id = ${link.branchId}`.execute(trx);
        const free = await freeSlots(trx, link.branchId, resource.id, rows[0]!.day, rules);
        if (!free.some((slot) => slot.getTime() === startsAt.getTime()))
          throw ApiError.conflict('conflict', 'slot_unavailable');
        const endsAt = new Date(startsAt.getTime() + rules.slotMinutes * 60_000);

        const customerId = await customerFor(trx, link, input);
        const { count: active } = await trx
          .selectFrom('appointments')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('customer_id', '=', customerId)
          .where('source', '=', 'online')
          .where('status', '=', 'booked')
          .where('starts_at', '>', new Date())
          .executeTakeFirstOrThrow();
        if (Number(active) >= rules.maxActivePerPhone)
          throw ApiError.conflict('conflict', 'booking_limit_reached');

        const row = await trx
          .insertInto('appointments')
          .values({
            tenant_id: link.tenantId,
            branch_id: link.branchId,
            customer_id: customerId,
            resource_id: resource.id,
            starts_at: startsAt,
            ends_at: endsAt,
            created_by: null,
            source: 'online',
          })
          .returning(['id', 'version'])
          .executeTakeFirstOrThrow();
        await this.audit.record(trx, link.tenantId, {
          action: 'appointment.booked_online',
          actorType: 'guest',
          branchId: link.branchId,
          entityType: 'appointment',
          entityId: row.id,
        });
        return { row, resourceName: resource.name, startsAt, endsAt };
      })
      .catch((error: unknown) => {
        if ((error as { code?: string }).code === '23P01')
          throw ApiError.conflict('conflict', 'slot_unavailable');
        throw error;
      });
    this.realtime.emit(
      rooms.branchAppointments(link.tenantId, link.branchId),
      'appointment.changed',
      { branchId: link.branchId, appointmentId: result.row.id, version: result.row.version },
    );
    return {
      startsAt: result.startsAt.toISOString(),
      endsAt: result.endsAt.toISOString(),
      resourceName: result.resourceName,
    };
  }

  // --- Link management (staff) -------------------------------------------------

  getLink(principal: Principal, branchId: string): Promise<BookingLinkView> {
    return this.db.withTenant(contextOf(principal, branchId), (trx) =>
      this.linkView(trx, principal.tenantId, branchId),
    );
  }

  rotateLink(
    principal: Principal,
    branchId: string,
    input: BookingLinkRotate,
  ): Promise<BookingLinkView> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const current = await lockLink(trx, branchId);
      if ((current?.version ?? null) !== input.version)
        throw ApiError.conflict('conflict', 'stale_version');
      const branch = await trx
        .selectFrom('branches')
        .select('id')
        .where('id', '=', branchId)
        .where('is_active', '=', true)
        .executeTakeFirst();
      if (!branch) throw ApiError.notFound();
      const token = randomToken(24);
      const sealed = {
        token_hash: sha256(token),
        token_ciphertext: this.box.encrypt(token, tokenAad(principal.tenantId, branchId)),
      };
      if (current)
        await trx
          .updateTable('booking_links')
          .set({ ...sealed, version: current.version + 1, rotated_at: new Date() })
          .where('branch_id', '=', branchId)
          .execute();
      else
        await trx
          .insertInto('booking_links')
          .values({ tenant_id: principal.tenantId, branch_id: branchId, ...sealed })
          .execute();
      await this.recordStaff(trx, principal, branchId, current ? 'rotated' : 'created');
      return this.linkView(trx, principal.tenantId, branchId);
    });
  }

  updateLink(
    principal: Principal,
    branchId: string,
    input: BookingLinkUpdate,
  ): Promise<BookingLinkView> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const current = await lockLink(trx, branchId);
      if (!current) throw ApiError.notFound();
      if (current.version !== input.version) throw ApiError.conflict('conflict', 'stale_version');
      await trx
        .updateTable('booking_links')
        .set({ is_enabled: input.enabled, version: current.version + 1 })
        .where('branch_id', '=', branchId)
        .execute();
      await this.recordStaff(trx, principal, branchId, input.enabled ? 'enabled' : 'disabled');
      return this.linkView(trx, principal.tenantId, branchId);
    });
  }

  private async linkView(trx: Tx, tenantId: string, branchId: string): Promise<BookingLinkView> {
    const row = await trx
      .selectFrom('booking_links')
      .selectAll()
      .where('branch_id', '=', branchId)
      .executeTakeFirst();
    if (!row) return { branchId, token: null, enabled: false, version: 0, rotatedAt: null };
    let token: string | null = null;
    try {
      const plain = this.box.decrypt(row.token_ciphertext, tokenAad(tenantId, branchId));
      if (safeEqual(sha256(plain), row.token_hash)) token = plain;
    } catch {
      // Encryption key changed without re-encrypting: rotating issues a fresh link.
    }
    return {
      branchId,
      token,
      enabled: row.is_enabled,
      version: row.version,
      rotatedAt: row.rotated_at.toISOString(),
    };
  }

  private recordStaff(trx: Tx, principal: Principal, branchId: string, change: string) {
    return this.audit.record(trx, principal.tenantId, {
      action: `booking_link.${change}`,
      actorType: 'user',
      actorId: principal.userId,
      branchId,
      entityType: 'branch',
      entityId: branchId,
    });
  }

  // --- Guest helpers -------------------------------------------------------------

  private async resolve(token: string, ip: string): Promise<Link> {
    await this.probes.assertAllowed(ip);
    const row = await this.db.lookup(async (db) => {
      const { rows } = await sql<{ tenant_id: string; branch_id: string; tenant_status: string }>`
        SELECT * FROM app.resolve_booking_token(${sha256(token)})`.execute(db);
      return rows[0];
    });
    if (!row || row.tenant_status !== 'active') {
      await this.probes.registerMiss(ip);
      throw ApiError.notFound();
    }
    return { tenantId: row.tenant_id, branchId: row.branch_id };
  }

  private async rules(trx: Tx, link: Link): Promise<Rules> {
    const tenant = await trx
      .selectFrom('tenants')
      .select('plan')
      .where('id', '=', link.tenantId)
      .executeTakeFirstOrThrow();
    const modules = await loadModuleState(trx, tenant.plan);
    if (!modules.enabled.has('online_booking'))
      throw new ApiError(403, 'module_disabled', { meta: { module: 'online_booking' } });
    const setting = (name: keyof Rules, fallback: number) =>
      moduleSetting(modules, 'online_booking', name, fallback);
    return {
      slotMinutes: setting('slotMinutes', 60),
      daysAhead: setting('daysAhead', 30),
      minNoticeMinutes: setting('minNoticeMinutes', 120),
      maxActivePerPhone: setting('maxActivePerPhone', 2),
      dailyLimit: setting('dailyLimit', 50),
    };
  }
}

function lockLink(trx: Tx, branchId: string) {
  return trx
    .selectFrom('booking_links')
    .select('version')
    .where('branch_id', '=', branchId)
    .forUpdate()
    .executeTakeFirst();
}

function activeResource(trx: Tx, branchId: string, resourceId: string, lock = false) {
  let query = trx
    .selectFrom('resources')
    .select(['id', 'name'])
    .where('id', '=', resourceId)
    .where('branch_id', '=', branchId)
    .where('is_active', '=', true);
  if (lock) query = query.forUpdate();
  return query.executeTakeFirst();
}

/**
 * Existing customers are matched by phone and never modified from the public
 * page: a stranger typing someone's number must not rename them or change
 * their messaging consent. Only new records take the guest's name and consent.
 */
async function customerFor(
  trx: Tx,
  link: Link,
  input: { name: string; phone: string; consent: boolean },
): Promise<string> {
  const inserted = await trx
    .insertInto('customers')
    .values({
      tenant_id: link.tenantId,
      name: input.name,
      phone: input.phone,
      search_key: customerSearchKey(`${input.name} ${input.phone}`),
      tags: [],
      notes: '',
      messaging_consent: input.consent,
    })
    .onConflict((oc) => oc.columns(['tenant_id', 'phone']).doNothing())
    .returning('id')
    .executeTakeFirst();
  if (inserted) return inserted.id;
  const existing = await trx
    .selectFrom('customers')
    .select('id')
    .where('phone', '=', input.phone)
    .executeTakeFirstOrThrow();
  return existing.id;
}

/** Free, aligned start times of one resource on one local day of the branch. */
async function freeSlots(
  trx: Tx,
  branchId: string,
  resourceId: string,
  day: string,
  rules: Rules,
): Promise<Date[]> {
  const { rows } = await sql<{ day_start: Date; day_end: Date; in_range: boolean }>`
    SELECT (${day}::date::timestamp AT TIME ZONE b.timezone) AS day_start,
           ((${day}::date + 1)::timestamp AT TIME ZONE b.timezone) AS day_end,
           ${day}::date BETWEEN (now() AT TIME ZONE b.timezone)::date
             AND (now() AT TIME ZONE b.timezone)::date + ${rules.daysAhead}::int AS in_range
      FROM branches b WHERE b.id = ${branchId}`.execute(trx);
  const bounds = rows[0];
  if (!bounds?.in_range) return [];
  const windows = await trx
    .selectFrom('resource_availability')
    .select(['starts_at', 'ends_at'])
    .where('resource_id', '=', resourceId)
    .where('branch_id', '=', branchId)
    .where('starts_at', '<', bounds.day_end)
    .where('ends_at', '>', bounds.day_start)
    .orderBy('starts_at')
    .execute();
  const taken = await trx
    .selectFrom('appointments')
    .select(['starts_at', 'ends_at'])
    .where('resource_id', '=', resourceId)
    .where('branch_id', '=', branchId)
    .where('status', 'in', BLOCKING)
    .where('starts_at', '<', bounds.day_end)
    .where('ends_at', '>', bounds.day_start)
    .execute();
  const step = rules.slotMinutes * 60_000;
  const earliest = Date.now() + rules.minNoticeMinutes * 60_000;
  const slots: Date[] = [];
  for (const window of windows) {
    const from = Math.max(window.starts_at.getTime(), bounds.day_start.getTime());
    const until = Math.min(window.ends_at.getTime(), bounds.day_end.getTime());
    for (let t = from; t + step <= until; t += step) {
      if (t < earliest) continue;
      const clash = taken.some((a) => a.starts_at.getTime() < t + step && a.ends_at.getTime() > t);
      if (!clash) slots.push(new Date(t));
    }
  }
  return slots;
}
