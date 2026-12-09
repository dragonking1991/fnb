import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import {
  PRINT_LIMITS,
  idempotencyKeySchema,
  printBillRequestSchema,
  printJobParamsSchema,
  tableParamsSchema,
  type PrintActivityView,
  type PrintBillRequest,
  type PrintDocumentView,
  type PrintJobEvent,
  type PrintJobRef,
  type PrintRequestedView,
} from '@fnb/contracts';
import { sql, type ExpressionBuilder } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequireModule, RequirePermissions } from '../../common/security/access.js';
import { assertDeviceSurface, contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { DB } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';
import { OrdersService } from '../orders/orders.service.js';
import { TableOpsService } from '../orders/table-ops.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import { announcePrintJob, queuePrintJob, readPrintDocument } from './print-jobs.js';

type JobParams = z.infer<typeof printJobParamsSchema>;
type TableParams = z.infer<typeof tableParamsSchema>;

const JOB_COLUMNS = [
  'id',
  'branch_id',
  'kind',
  'order_ids',
  'copy',
  'requested_by',
  'created_at',
] as const;

/**
 * Not printed, and never claimed or claimed without a confirmation once the
 * lease ran out (same rule as app.guard_print_jobs, migration 0029).
 */
const claimable = (eb: ExpressionBuilder<DB, 'print_jobs'>) =>
  eb.and([
    eb('printed_at', 'is', null),
    eb.or([
      eb('claimed_at', 'is', null),
      eb.and([
        eb(
          'claimed_at',
          '<',
          sql<Date>`now() - make_interval(mins => ${PRINT_LIMITS.leaseMinutes})`,
        ),
        eb('claims', '<', PRINT_LIMITS.claimsMax),
      ]),
    ]),
  ]);

function keyOf(value: string | undefined): string {
  const key = idempotencyKeySchema.safeParse(value);
  if (!key.success) throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return key.data;
}

/**
 * Print hub. Jobs are filed by the API (kitchen tickets on send, receipts on
 * payment, bills and reprints on request) and pushed to the branch's hubs;
 * the first hub to claim a job prints it, the others get 409. A claim the hub
 * does not confirm within the lease is offered again (KL-06).
 */
@Controller('v1/branches/:branchId')
@RequireModule('printing')
export class PrintingController {
  constructor(
    private readonly db: Database,
    private readonly orders: OrdersService,
    private readonly tables: TableOpsService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /** What the branch printed in the last day and whether a hub is listening (admin view). */
  @Get('print-jobs')
  @RequirePermissions('printer.manage')
  async activity(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: z.strictObject({ branchId: z.uuid() }) }) params: { branchId: string },
  ): Promise<PrintActivityView> {
    const since = new Date(Date.now() - PRINT_LIMITS.pendingWindowMinutes * 60_000);
    const data = await this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const { rows } = await sql<{
        id: string;
        kind: PrintActivityView['jobs'][number]['kind'];
        copy: number;
        orderCodes: string[];
        tableName: string | null;
        requestedByName: string | null;
        createdAt: Date;
        printedAt: Date | null;
        printedDeviceName: string | null;
      }>`
        SELECT j.id, j.kind, j.copy,
               ARRAY(SELECT o.code FROM orders o
                      WHERE o.tenant_id = j.tenant_id AND o.id = ANY (j.order_ids)
                      ORDER BY o.created_at) AS "orderCodes",
               (SELECT t.name FROM orders o
                  JOIN dining_tables t ON t.tenant_id = o.tenant_id AND t.id = o.table_id
                 WHERE o.tenant_id = j.tenant_id AND o.id = j.order_ids[1]) AS "tableName",
               u.display_name AS "requestedByName", j.created_at AS "createdAt",
               j.printed_at AS "printedAt",
               CASE WHEN j.printed_at IS NOT NULL THEN d.name END AS "printedDeviceName"
        FROM print_jobs j
        LEFT JOIN users u ON u.tenant_id = j.tenant_id AND u.id = j.requested_by
        LEFT JOIN devices d ON d.tenant_id = j.tenant_id AND d.id = j.claimed_device_id
        WHERE j.branch_id = ${params.branchId}::uuid
          AND j.created_at > now() - interval '24 hours'
        ORDER BY j.created_at DESC, j.id DESC
        LIMIT 100
      `.execute(trx);
      const waiting = await trx
        .selectFrom('print_jobs')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .where('branch_id', '=', params.branchId)
        .where('printed_at', 'is', null)
        .where('created_at', '>', since)
        .executeTakeFirstOrThrow();
      return { rows, waiting: Number(waiting.n) };
    });
    const hubOnline = await this.realtime.hasMembers(
      rooms.branchPrintHub(principal.tenantId, params.branchId),
    );
    return {
      hubOnline,
      waiting: data.waiting,
      jobs: data.rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        printedAt: row.printedAt?.toISOString() ?? null,
      })),
    };
  }

  /** Jobs no hub has taken yet (a hub asks on start and after reconnecting). */
  @Get('print-jobs/pending')
  @RequirePermissions('payment.collect')
  pending(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: z.strictObject({ branchId: z.uuid() }) }) params: { branchId: string },
  ): Promise<PrintJobRef[]> {
    assertDeviceSurface(principal, 'pos');
    const since = new Date(Date.now() - PRINT_LIMITS.pendingWindowMinutes * 60_000);
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const rows = await trx
        .selectFrom('print_jobs')
        .select(['id', 'kind', 'copy', 'created_at'])
        .where('branch_id', '=', params.branchId)
        .where(claimable)
        .where('created_at', '>', since)
        .orderBy('created_at')
        .orderBy('id')
        .limit(PRINT_LIMITS.pendingMax)
        .execute();
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        copy: r.copy,
        createdAt: r.created_at.toISOString(),
      }));
    });
  }

  /** Takes the job for this device and returns what to print; exactly one claim wins. */
  @Post('print-jobs/:jobId/claim')
  @HttpCode(200)
  @RequirePermissions('payment.collect')
  claim(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: printJobParamsSchema }) params: JobParams,
  ): Promise<PrintDocumentView> {
    assertDeviceSurface(principal, 'pos');
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const job = await trx
        .updateTable('print_jobs')
        .set({ claimed_by: principal.userId, claimed_device_id: principal.deviceId })
        .where('id', '=', params.jobId)
        .where('branch_id', '=', params.branchId)
        .where(claimable)
        .returning(JOB_COLUMNS)
        .executeTakeFirst();
      if (!job) {
        const exists = await trx
          .selectFrom('print_jobs')
          .select('id')
          .where('id', '=', params.jobId)
          .where('branch_id', '=', params.branchId)
          .executeTakeFirst();
        throw exists ? ApiError.conflict('print_job_claimed') : ApiError.notFound();
      }
      return readPrintDocument(trx, this.orders, job);
    });
  }

  /** The claiming hub confirms the paper is out; repeating it is harmless. */
  @Post('print-jobs/:jobId/printed')
  @HttpCode(204)
  @RequirePermissions('payment.collect')
  async printed(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: printJobParamsSchema }) params: JobParams,
  ): Promise<void> {
    assertDeviceSurface(principal, 'pos');
    await this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const job = await trx
        .selectFrom('print_jobs')
        .select(['claimed_by', 'claimed_device_id', 'printed_at'])
        .where('id', '=', params.jobId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!job) throw ApiError.notFound();
      if (job.claimed_by !== principal.userId || job.claimed_device_id !== principal.deviceId)
        throw ApiError.conflict('print_job_claimed');
      if (job.printed_at) return;
      await trx
        .updateTable('print_jobs')
        .set({ printed_at: new Date() })
        .where('id', '=', params.jobId)
        .execute();
    });
  }

  /** The next numbered copy of a printed document; audited. */
  @Post('print-jobs/:jobId/reprint')
  @HttpCode(200)
  @RequirePermissions('payment.collect')
  async reprint(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: printJobParamsSchema }) params: JobParams,
    @Headers('idempotency-key') key: string | undefined,
    @Client() meta: ClientMeta,
  ): Promise<PrintRequestedView> {
    return this.request(
      principal,
      params.branchId,
      meta,
      keyOf(key),
      'print.reprint',
      params,
      async (trx) => {
        const original = await trx
          .selectFrom('print_jobs')
          .select(['kind', 'order_ids'])
          .where('id', '=', params.jobId)
          .where('branch_id', '=', params.branchId)
          .executeTakeFirst();
        if (!original) throw ApiError.notFound();
        const job = await queuePrintJob(trx, {
          tenantId: principal.tenantId,
          branchId: params.branchId,
          kind: original.kind,
          orderIds: original.order_ids,
          requestedBy: principal.userId,
        });
        return { job, action: 'print.reprinted', from: params.jobId, orderIds: original.order_ids };
      },
    );
  }

  /** Provisional bill of the table's unpaid rounds, exactly as on the requester's screen. */
  @Post('tables/:tableId/print-bill')
  @HttpCode(200)
  @RequirePermissions('payment.collect')
  async printBill(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: tableParamsSchema }) params: TableParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: printBillRequestSchema }) body: PrintBillRequest,
    @Client() meta: ClientMeta,
  ): Promise<PrintRequestedView> {
    return this.request(
      principal,
      params.branchId,
      meta,
      keyOf(key),
      'print.bill',
      { params, body },
      async (trx) => {
        const orderIds = await this.tables.billRounds(
          trx,
          params.branchId,
          params.tableId,
          body.rounds,
        );
        const job = await queuePrintJob(trx, {
          tenantId: principal.tenantId,
          branchId: params.branchId,
          kind: 'bill',
          orderIds,
          requestedBy: principal.userId,
        });
        return { job, action: 'print.bill_requested', from: params.tableId, orderIds };
      },
    );
  }

  /** Idempotent, audited print request; the hubs hear about it after commit. */
  private async request(
    principal: Principal,
    branchId: string,
    meta: ClientMeta,
    key: string,
    action: string,
    hashed: unknown,
    work: (trx: Tx) => Promise<{
      job: PrintJobEvent | null;
      action: string;
      from: string;
      orderIds: readonly string[];
    }>,
  ): Promise<PrintRequestedView> {
    const scope = `${action}:${principal.userId}`;
    const done = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const claim = await claimIdempotencyKey<Omit<PrintRequestedView, 'hubOnline'>>(
        trx,
        principal.tenantId,
        scope,
        key,
        requestHash(hashed),
      );
      if (claim.replay) return { result: claim.response, job: null };
      const outcome = await work(trx);
      if (!outcome.job) throw ApiError.conflict();
      const result = { jobId: outcome.job.jobId, copy: outcome.job.copy };
      await storeIdempotentResponse(trx, scope, key, result);
      await this.audit.record(trx, principal.tenantId, {
        action: outcome.action,
        actorType: 'user',
        actorId: principal.userId,
        branchId,
        entityType: 'print_job',
        entityId: outcome.job.jobId,
        data: {
          kind: outcome.job.kind,
          copy: outcome.job.copy,
          from: outcome.from,
          orderIds: outcome.orderIds,
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return { result, job: outcome.job };
    });
    announcePrintJob(this.realtime, principal.tenantId, done.job);
    const hubOnline = await this.realtime.hasMembers(
      rooms.branchPrintHub(principal.tenantId, branchId),
    );
    return { ...done.result, hubOnline };
  }
}
