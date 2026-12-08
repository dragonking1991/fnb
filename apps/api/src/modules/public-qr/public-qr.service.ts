import { Inject, Injectable } from '@nestjs/common';
import {
  GUEST_LIVE_LIMITS,
  GUEST_TEXT_PREFIXES,
  ORDER_LIMITS,
  type KitchenTicketView,
  type PublicMenuView,
  type PublicOrderAccepted,
  type PublicOrderRequest,
  type PublicQrServiceRequest,
  type PublicQrServiceRequestAccepted,
  type PublicOrderLive,
  type PublicTableLive,
  type PrintJobEvent,
  type VoiceDraftView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { sha256 } from '../../common/security/crypto.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { loadModuleState, moduleSetting, type ModuleState } from '../app-config/module-state.js';
import { loadTextOverrides } from '../app-config/text-overrides.js';
import { AuditService } from '../audit/audit.service.js';
import { readMenu } from '../catalog/catalog.queries.js';
import { readKitchenTickets } from '../kitchen/kitchen.queries.js';
import { announceKitchenTicket } from '../kitchen/kitchen.service.js';
import { announcePrintJob, queueAutoPrint } from '../printing/print-jobs.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';
import { OrdersService } from '../orders/orders.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { parseVoiceOrder } from '../voice/voice-parser.js';
import { GuestTickets } from './guest-tickets.js';
import { QrProbeLimiter } from './qr-probe-limiter.js';
import { QrServiceRequestLimiter } from './qr-service-limiter.js';

interface ResolvedTable {
  readonly tenantId: string;
  readonly branchId: string;
  readonly tableId: string;
  readonly tableName: string;
  readonly branchName: string;
}

/** Unconfirmed QR orders a table session (or a table without one) may have waiting for staff. */
const MAX_PENDING_QR_ORDERS = 5;
/** QR orders one table may send per 10 minutes whatever their status (auto-confirm included). */
const MAX_RECENT_QR_ORDERS = 10;

type GuestMenuView = Omit<PublicMenuView, 'menuStamp'>;

/** Short digest of everything the guest page renders from the menu. */
const stampMenu = (view: GuestMenuView): PublicMenuView => ({
  ...view,
  menuStamp: sha256(JSON.stringify(view)).subarray(0, 12).toString('base64url'),
});

const guestVoice = (modules: ModuleState): boolean =>
  modules.enabled.has('voice_ordering') &&
  moduleSetting(modules, 'voice_ordering', 'guestVoice', true);

/**
 * Anonymous guest ordering. The QR token is a rotatable capability (only its
 * hash is stored); guests can only add *pending* orders to a table that staff
 * opened, never read other tables, and never influence prices.
 */
@Injectable()
export class PublicQrService {
  private readonly tickets: GuestTickets;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly db: Database,
    private readonly orders: OrdersService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly probes: QrProbeLimiter,
    private readonly serviceRequests: QrServiceRequestLimiter,
  ) {
    this.tickets = new GuestTickets(config.SECRETS_ENCRYPTION_KEY);
  }

  async menu(token: string, ip: string): Promise<PublicMenuView> {
    const table = await this.resolve(token, ip);
    return this.db.withTenant(
      { tenantId: table.tenantId, branches: [table.branchId] },
      async (trx) => this.readGuestMenu(trx, table, await this.assertEnabled(trx, table)),
    );
  }

  /**
   * What the table page polls: the menu stamp (it reloads the menu when that
   * changes: sold out, prices, texts) and the progress of the orders this
   * browser placed. Tickets of other tables, shops or older visits are ignored.
   */
  async live(token: string, tickets: readonly string[], ip: string): Promise<PublicTableLive> {
    const table = await this.resolve(token, ip);
    const byOrder = new Map<string, string>();
    for (const ticket of tickets.slice(0, GUEST_LIVE_LIMITS.ticketsMax)) {
      const orderId = this.tickets.verify(table.tenantId, table.tableId, ticket);
      if (orderId) byOrder.set(orderId, ticket);
    }
    return this.db.withTenant(
      { tenantId: table.tenantId, branches: [table.branchId] },
      async (trx) => {
        const modules = await this.assertEnabled(trx, table);
        const { menuStamp } = await this.readGuestMenu(trx, table, modules);
        if (byOrder.size === 0) return { menuStamp, orders: [] };
        const orders = await trx
          .selectFrom('orders')
          .select(['id', 'code', 'status', 'total_vnd', 'created_at'])
          .where('id', 'in', [...byOrder.keys()])
          .where('table_id', '=', table.tableId)
          .where('branch_id', '=', table.branchId)
          .where('source', '=', 'qr')
          .where(
            'created_at',
            '>',
            sql<Date>`now() - make_interval(hours => ${GUEST_LIVE_LIMITS.windowHours})`,
          )
          .orderBy('created_at', 'desc')
          .execute();
        const items =
          orders.length === 0
            ? []
            : await trx
                .selectFrom('order_items')
                .select(['order_id', 'name_snapshot', 'quantity', 'kitchen_status'])
                .where(
                  'order_id',
                  'in',
                  orders.map((o) => o.id),
                )
                .orderBy('created_at')
                .orderBy('id')
                .execute();
        return {
          menuStamp,
          orders: orders.map((o): PublicOrderLive => ({
            ticket: byOrder.get(o.id)!,
            orderCode: o.code,
            status: o.status,
            totalVnd: Number(o.total_vnd),
            createdAt: new Date(o.created_at).toISOString(),
            items: items
              .filter((i) => i.order_id === o.id)
              .map((i) => ({
                name: i.name_snapshot,
                quantity: i.quantity,
                kitchenStatus: i.kitchen_status,
              })),
          })),
        };
      },
    );
  }

  private async readGuestMenu(
    trx: Tx,
    table: ResolvedTable,
    modules: ModuleState,
  ): Promise<PublicMenuView> {
    return stampMenu({
      ...(await readMenu(trx, table.branchId)),
      branchName: table.branchName,
      tableName: table.tableName,
      textOverrides: await loadTextOverrides(trx, GUEST_TEXT_PREFIXES),
      voiceOrdering: guestVoice(modules),
    });
  }

  /** Dictated order → draft for the guest to check. No side effects, nothing stored. */
  async voiceDraft(token: string, transcript: string, ip: string): Promise<VoiceDraftView> {
    const table = await this.resolve(token, ip);
    return this.db.withTenant(
      { tenantId: table.tenantId, branches: [table.branchId] },
      async (trx) => {
        const modules = await this.assertEnabled(trx, table);
        if (!guestVoice(modules)) {
          throw new ApiError(403, 'module_disabled', { meta: { module: 'voice_ordering' } });
        }
        const maxItems = moduleSetting(modules, 'qr_ordering', 'maxItemsPerOrder', 20);
        return parseVoiceOrder(transcript, await readMenu(trx, table.branchId), {
          maxQuantity: ORDER_LIMITS.qrQuantityMax,
          maxLines: Math.min(ORDER_LIMITS.qrItemsMax, maxItems),
        });
      },
    );
  }

  async requestService(
    token: string,
    input: PublicQrServiceRequest,
    ip: string,
  ): Promise<PublicQrServiceRequestAccepted> {
    const table = await this.resolve(token, ip);
    const scopeId = await this.db.withTenant(
      { tenantId: table.tenantId, branches: [table.branchId] },
      async (trx) => {
        await this.assertEnabled(trx, table);
        await trx
          .selectFrom('dining_tables')
          .select('id')
          .where('id', '=', table.tableId)
          .forUpdate()
          .executeTakeFirstOrThrow();
        const session = await trx
          .selectFrom('table_sessions')
          .select('id')
          .where('table_id', '=', table.tableId)
          .where('status', '=', 'open')
          .executeTakeFirst();
        if (!session && input.requestType === 'request_bill') {
          throw ApiError.conflict('conflict', 'table_not_open');
        }
        return session?.id ?? table.tableId;
      },
    );

    const room = rooms.branchStaff(table.tenantId, table.branchId);
    if (!(await this.realtime.hasMembers(room))) {
      throw new ApiError(503, 'realtime_unavailable');
    }
    await this.serviceRequests.claim(table.tenantId, scopeId, input.requestType);
    this.realtime.emit(room, 'qr.service_requested', {
      branchId: table.branchId,
      tableId: table.tableId,
      tableName: table.tableName,
      requestType: input.requestType,
    });
    return { accepted: true };
  }

  async placeOrder(
    token: string,
    input: PublicOrderRequest,
    ip: string,
    requestId: string,
  ): Promise<PublicOrderAccepted> {
    const table = await this.resolve(token, ip);
    const result = await this.db.withTenant(
      { tenantId: table.tenantId, branches: [table.branchId] },
      async (
        trx,
      ): Promise<
        Omit<PublicOrderAccepted, 'ticket'> & {
          orderId: string;
          replay: boolean;
          kitchenTicket?: KitchenTicketView | undefined;
          print?: PrintJobEvent | null;
        }
      > => {
        const modules = await this.assertEnabled(trx, table);
        const maxItems = moduleSetting(modules, 'qr_ordering', 'maxItemsPerOrder', 20);
        const requireSession = moduleSetting(
          modules,
          'qr_ordering',
          'requireStaffOpenedSession',
          true,
        );
        const autoConfirm = moduleSetting(modules, 'qr_ordering', 'autoConfirm', false);
        if (input.items.length > maxItems) {
          throw ApiError.validation([{ path: 'items', message: `max_items:${maxItems}` }]);
        }

        // Share the table lock with staff ordering and payment finalisation.
        await trx
          .selectFrom('dining_tables')
          .select('id')
          .where('id', '=', table.tableId)
          .forUpdate()
          .executeTakeFirstOrThrow();
        const session = await trx
          .selectFrom('table_sessions')
          .select('id')
          .where('table_id', '=', table.tableId)
          .where('status', '=', 'open')
          .executeTakeFirst();
        if (!session && requireSession) throw ApiError.conflict('conflict', 'table_not_open');

        const scope = `qr:${session?.id ?? table.tableId}`;
        const claim = await claimIdempotencyKey<
          Omit<PublicOrderAccepted, 'ticket'> & { orderId: string }
        >(
          trx,
          table.tenantId,
          scope,
          input.clientRequestId.replaceAll('-', ''),
          requestHash(input),
        );
        if (claim.replay) return { ...claim.response, replay: true };

        // Kitchen-flood guard. Submissions for one table are serialised (the lock is
        // held until commit), so parallel requests cannot all pass the counts below.
        await sql`SELECT pg_advisory_xact_lock(hashtext(${`qr-table:${table.tableId}`}))`.execute(
          trx,
        );
        const { rows } = await sql<{ pending: number; recent: number }>`
          SELECT count(*) FILTER (
                   WHERE status = 'pending_confirmation'
                     AND table_session_id IS NOT DISTINCT FROM ${session?.id ?? null}::uuid
                 )::int AS pending,
                 count(*) FILTER (WHERE created_at > now() - interval '10 minutes')::int AS recent
            FROM orders
           WHERE table_id = ${table.tableId}::uuid
             AND source = 'qr'
             AND (status = 'pending_confirmation' OR created_at > now() - interval '10 minutes')`.execute(
          trx,
        );
        const counts = rows[0] ?? { pending: 0, recent: 0 };
        if (counts.pending >= MAX_PENDING_QR_ORDERS || counts.recent >= MAX_RECENT_QR_ORDERS) {
          throw new ApiError(429, 'rate_limited');
        }

        const order = await this.orders.create(trx, {
          tenantId: table.tenantId,
          branchId: table.branchId,
          source: 'qr',
          status: autoConfirm ? 'open' : 'pending_confirmation',
          tableId: table.tableId,
          tableSessionId: session?.id ?? null,
          createdBy: null,
          lines: input.items,
        });
        const accepted = {
          orderId: order.id,
          orderCode: order.code,
          status: order.status === 'open' ? ('open' as const) : ('pending_confirmation' as const),
          totalVnd: order.totalVnd,
        };
        await storeIdempotentResponse(
          trx,
          scope,
          input.clientRequestId.replaceAll('-', ''),
          accepted,
        );
        await this.audit.record(trx, table.tenantId, {
          action: 'order.qr_submitted',
          actorType: 'guest',
          branchId: table.branchId,
          entityType: 'order',
          entityId: order.id,
          data: { tableId: table.tableId, items: order.items.length, totalVnd: order.totalVnd },
          ip,
          requestId,
        });
        // Auto-confirmed rounds go straight to the kitchen; others wait for staff.
        const [kitchenTicket] =
          accepted.status === 'open'
            ? await readKitchenTickets(trx, table.branchId, { orderId: order.id })
            : [];
        const print = kitchenTicket
          ? await queueAutoPrint(
              trx,
              {
                tenantId: table.tenantId,
                branchId: table.branchId,
                kind: 'kitchen_ticket',
                orderIds: [order.id],
                requestedBy: null,
              },
              'printKitchenTicketOnSend',
            )
          : null;
        return { ...accepted, replay: false, kitchenTicket, print };
      },
    );

    if (!result.replay) {
      this.realtime.emit(rooms.branchStaff(table.tenantId, table.branchId), 'qr.order_requested', {
        orderId: result.orderId,
        code: result.orderCode,
        tableId: table.tableId,
        tableName: table.tableName,
      });
      if (result.kitchenTicket) {
        announceKitchenTicket(this.realtime, table.tenantId, {
          branchId: table.branchId,
          ...result.kitchenTicket,
        });
      }
      announcePrintJob(this.realtime, table.tenantId, result.print);
    }
    return {
      orderCode: result.orderCode,
      status: result.status,
      totalVnd: result.totalVnd,
      ticket: this.tickets.issue(table.tenantId, table.tableId, result.orderId),
    };
  }

  private async resolve(token: string, ip: string): Promise<ResolvedTable> {
    await this.probes.assertAllowed(ip);
    const row = await this.db.lookup(async (db) => {
      const { rows } = await sql<{
        tenant_id: string;
        branch_id: string;
        table_id: string;
        table_name: string;
        branch_name: string;
        tenant_status: string;
      }>`SELECT * FROM app.resolve_qr_token(${sha256(token)})`.execute(db);
      return rows[0];
    });
    // Unknown, rotated and suspended-tenant tokens all look the same.
    if (!row || row.tenant_status !== 'active') {
      await this.probes.registerMiss(ip);
      throw ApiError.notFound();
    }
    return {
      tenantId: row.tenant_id,
      branchId: row.branch_id,
      tableId: row.table_id,
      tableName: row.table_name,
      branchName: row.branch_name,
    };
  }

  private async assertEnabled(trx: Tx, table: ResolvedTable) {
    const plan = await trx
      .selectFrom('tenants')
      .select('plan')
      .where('id', '=', table.tenantId)
      .executeTakeFirst();
    if (!plan) throw ApiError.notFound();
    const modules = await loadModuleState(trx, plan.plan);
    if (!modules.enabled.has('qr_ordering'))
      throw new ApiError(403, 'module_disabled', { meta: { module: 'qr_ordering' } });
    return modules;
  }
}
