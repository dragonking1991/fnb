import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  branchParamsSchema,
  cashbookCategoryParamsSchema,
  cashbookCategoryRequestSchema,
  cashbookCategoryUpdateSchema,
  cashbookDecisionSchema,
  cashbookEntryListQuerySchema,
  cashbookEntryParamsSchema,
  cashbookEntryRequestSchema,
  cashbookSummaryQuerySchema,
  escapeSpreadsheetCell,
  idempotencyKeySchema,
  type CashbookCategoryList,
  type CashbookCategoryView,
  type CashbookEntryList,
  type CashbookEntryView,
  type CashbookSummaryView,
} from '@fnb/contracts';
import { sql, type Selectable } from 'kysely';
import { z } from 'zod';
import { ApiError } from '../../common/http/api-error.js';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import {
  RequireAnyPermission,
  RequireModule,
  RequirePermissions,
} from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { CashbookCategoriesTable, CashbookEntriesTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import {
  claimIdempotencyKey,
  requestHash,
  storeIdempotentResponse,
} from '../orders/idempotency.js';

const PAGE = 50;
/** One export holds at most this many entries; narrow the range for more. */
const EXPORT_MAX = 10_000;

type EntryRow = Selectable<CashbookEntriesTable> & { category_name: string; day: string };

function categoryView(row: Selectable<CashbookCategoriesTable>): CashbookCategoryView {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    isActive: row.is_active,
    version: row.version,
  };
}

function entryView(row: EntryRow): CashbookEntryView {
  return {
    id: row.id,
    branchId: row.branch_id,
    kind: row.kind,
    categoryId: row.category_id,
    categoryName: row.category_name,
    amountVnd: row.amount_vnd,
    method: row.method,
    occurredOn: row.day,
    reason: row.reason,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    approvedBy: row.approved_by,
  };
}

function keyOf(value: string | undefined) {
  const parsed = idempotencyKeySchema.safeParse(value);
  if (!parsed.success)
    throw ApiError.validation([{ path: 'Idempotency-Key', message: 'required' }]);
  return parsed.data;
}

function rethrowNameTaken(error: unknown): never {
  if ((error as { code?: string }).code === '23505')
    throw ApiError.conflict('conflict', 'cashbook_category_taken');
  throw error;
}

function selectEntries(trx: Tx) {
  return trx
    .selectFrom('cashbook_entries as e')
    .innerJoin('cashbook_categories as c', (join) =>
      join.onRef('c.tenant_id', '=', 'e.tenant_id').onRef('c.id', '=', 'e.category_id'),
    )
    .selectAll('e')
    .select([
      'c.name as category_name',
      sql<string>`to_char(e.occurred_on, 'YYYY-MM-DD')`.as('day'),
    ]);
}

@Controller('v1')
@RequireModule('cashbook')
export class CashbookController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  @Get('cashbook/categories')
  @RequireAnyPermission('cashbook.view', 'cashbook.create', 'cashbook.manage')
  listCategories(@CurrentPrincipal() principal: Principal): Promise<CashbookCategoryList> {
    return this.db.withTenant(contextOf(principal), async (trx) => {
      const rows = await trx
        .selectFrom('cashbook_categories')
        .selectAll()
        .orderBy('kind')
        .orderBy(sql`lower(name)`)
        .limit(500)
        .execute();
      return { categories: rows.map(categoryView) };
    });
  }

  @Post('cashbook/categories')
  @RequirePermissions('cashbook.manage')
  createCategory(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: cashbookCategoryRequestSchema })
    body: z.infer<typeof cashbookCategoryRequestSchema>,
  ): Promise<CashbookCategoryView> {
    return this.db
      .withTenant(contextOf(principal), async (trx) => {
        const row = await trx
          .insertInto('cashbook_categories')
          .values({ tenant_id: principal.tenantId, kind: body.kind, name: body.name })
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.audit.record(trx, principal.tenantId, {
          action: 'cashbook_category.created',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'cashbook_category',
          entityId: row.id,
          data: { kind: row.kind },
        });
        return categoryView(row);
      })
      .catch(rethrowNameTaken);
  }

  @Patch('cashbook/categories/:categoryId')
  @RequirePermissions('cashbook.manage')
  updateCategory(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: cashbookCategoryParamsSchema }) params: { categoryId: string },
    @Body({ schema: cashbookCategoryUpdateSchema })
    body: z.infer<typeof cashbookCategoryUpdateSchema>,
  ): Promise<CashbookCategoryView> {
    return this.db
      .withTenant(contextOf(principal), async (trx) => {
        const before = await trx
          .selectFrom('cashbook_categories')
          .selectAll()
          .where('id', '=', params.categoryId)
          .forUpdate()
          .executeTakeFirst();
        if (!before) throw ApiError.notFound();
        if (before.version !== body.version) throw ApiError.conflict('conflict', 'stale_version');
        const row = await trx
          .updateTable('cashbook_categories')
          .set({
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.isActive !== undefined ? { is_active: body.isActive } : {}),
            version: before.version + 1,
          })
          .where('id', '=', before.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await this.audit.record(trx, principal.tenantId, {
          action: 'cashbook_category.updated',
          actorType: 'user',
          actorId: principal.userId,
          entityType: 'cashbook_category',
          entityId: row.id,
          data: { isActive: row.is_active, version: row.version },
        });
        return categoryView(row);
      })
      .catch(rethrowNameTaken);
  }

  @Get('branches/:branchId/cashbook/entries')
  @RequireAnyPermission('cashbook.view', 'cashbook.create', 'cashbook.approve')
  listEntries(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: cashbookEntryListQuerySchema })
    query: z.infer<typeof cashbookEntryListQuerySchema>,
  ): Promise<CashbookEntryList> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      let select = selectEntries(trx)
        .where('e.branch_id', '=', params.branchId)
        .orderBy('e.id', 'desc')
        .limit(PAGE + 1);
      // Creators without review rights only ever see their own entries.
      if (
        !principal.permissions.has('cashbook.view') &&
        !principal.permissions.has('cashbook.approve')
      )
        select = select.where('e.created_by', '=', principal.userId);
      if (query.after) select = select.where('e.id', '<', query.after);
      if (query.status) select = select.where('e.status', '=', query.status);
      const rows = await select.execute();
      const page = rows.slice(0, PAGE);
      return {
        entries: page.map(entryView),
        nextCursor: rows.length > PAGE ? page.at(-1)!.id : null,
      };
    });
  }

  @Post('branches/:branchId/cashbook/entries')
  @RequirePermissions('cashbook.create')
  createEntry(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: cashbookEntryRequestSchema })
    body: z.infer<typeof cashbookEntryRequestSchema>,
  ): Promise<CashbookEntryView> {
    const requestKey = keyOf(key);
    const scope = `cashbook.create:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<CashbookEntryView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const branch = await trx
        .selectFrom('branches')
        .select([
          sql<string>`to_char((now() AT TIME ZONE timezone)::date, 'YYYY-MM-DD')`.as('today'),
          sql<string>`to_char((now() AT TIME ZONE timezone)::date - 366, 'YYYY-MM-DD')`.as(
            'earliest',
          ),
        ])
        .where('id', '=', params.branchId)
        .executeTakeFirst();
      if (!branch) throw ApiError.notFound();
      // ISO dates compare correctly as strings.
      if (body.occurredOn > branch.today || body.occurredOn < branch.earliest)
        throw ApiError.validation([{ path: 'occurredOn', message: 'occurred_on_out_of_range' }]);
      const category = await trx
        .selectFrom('cashbook_categories')
        .select(['id', 'kind', 'is_active'])
        .where('id', '=', body.categoryId)
        .executeTakeFirst();
      if (!category || category.kind !== body.kind || !category.is_active)
        throw ApiError.validation([{ path: 'categoryId', message: 'cashbook_category_invalid' }]);
      const row = await trx
        .insertInto('cashbook_entries')
        .values({
          tenant_id: principal.tenantId,
          branch_id: params.branchId,
          kind: body.kind,
          category_id: category.id,
          amount_vnd: body.amountVnd,
          method: body.method,
          occurred_on: body.occurredOn,
          reason: body.reason,
          created_by: principal.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const result = entryView(
        await selectEntries(trx).where('e.id', '=', row.id).executeTakeFirstOrThrow(),
      );
      await storeIdempotentResponse(trx, scope, requestKey, result);
      await this.audit.record(trx, principal.tenantId, {
        action: 'cashbook_entry.created',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'cashbook_entry',
        entityId: row.id,
        data: { kind: body.kind, amountVnd: body.amountVnd, method: body.method },
      });
      return result;
    });
  }

  @Post('branches/:branchId/cashbook/entries/:entryId/decision')
  @HttpCode(200)
  @RequirePermissions('cashbook.approve')
  decide(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: cashbookEntryParamsSchema }) params: z.infer<typeof cashbookEntryParamsSchema>,
    @Headers('idempotency-key') key: string | undefined,
    @Body({ schema: cashbookDecisionSchema }) body: z.infer<typeof cashbookDecisionSchema>,
  ): Promise<CashbookEntryView> {
    const requestKey = keyOf(key);
    const scope = `cashbook.decide:${principal.userId}`;
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const claim = await claimIdempotencyKey<CashbookEntryView>(
        trx,
        principal.tenantId,
        scope,
        requestKey,
        requestHash({ params, body }),
      );
      if (claim.replay) return claim.response;
      const row = await trx
        .selectFrom('cashbook_entries')
        .selectAll()
        .where('id', '=', params.entryId)
        .where('branch_id', '=', params.branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!row) throw ApiError.notFound();
      if (row.created_by === principal.userId) throw ApiError.forbidden('approval_self');
      if (row.status !== 'pending') throw ApiError.conflict();
      await trx
        .updateTable('cashbook_entries')
        .set({ status: body.status, approved_by: principal.userId, approved_at: new Date() })
        .where('id', '=', row.id)
        .execute();
      const result = entryView(
        await selectEntries(trx).where('e.id', '=', row.id).executeTakeFirstOrThrow(),
      );
      await storeIdempotentResponse(trx, scope, requestKey, result);
      await this.audit.record(trx, principal.tenantId, {
        action: `cashbook_entry.${body.status}`,
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        entityType: 'cashbook_entry',
        entityId: row.id,
        data: { amountVnd: row.amount_vnd, kind: row.kind, createdBy: row.created_by },
      });
      return result;
    });
  }

  @Get('branches/:branchId/cashbook/summary')
  @RequirePermissions('cashbook.view')
  summary(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: cashbookSummaryQuerySchema })
    query: z.infer<typeof cashbookSummaryQuerySchema>,
  ): Promise<CashbookSummaryView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      // One statement keeps every figure on the same snapshot.
      const { rows } = await sql<Omit<CashbookSummaryView, 'from' | 'to' | 'netVnd'>>`
        WITH b AS (
          SELECT id, timezone,
            (${query.from}::date::timestamp AT TIME ZONE timezone) AS start_at,
            ((${query.to}::date + 1)::timestamp AT TIME ZONE timezone) AS end_at
          FROM branches WHERE id = ${params.branchId}::uuid
        ), entries AS MATERIALIZED (
          SELECT e.kind, e.category_id, e.amount_vnd, e.status FROM cashbook_entries e
          WHERE e.branch_id = ${params.branchId}::uuid
            AND e.occurred_on BETWEEN ${query.from}::date AND ${query.to}::date
        ), cats AS (
          SELECT e.category_id AS "categoryId", c.name, e.kind,
            sum(e.amount_vnd)::bigint AS "amountVnd", count(*)::int AS count
          FROM entries e JOIN cashbook_categories c ON c.id = e.category_id
          WHERE e.status = 'approved' GROUP BY e.category_id, c.name, e.kind
        )
        SELECT b.timezone,
          COALESCE((SELECT sum(amount_vnd) FROM entries
            WHERE status = 'approved' AND kind = 'in'), 0)::bigint AS "inVnd",
          COALESCE((SELECT sum(amount_vnd) FROM entries
            WHERE status = 'approved' AND kind = 'out'), 0)::bigint AS "outVnd",
          (SELECT count(*) FROM entries WHERE status = 'pending')::int AS "pendingCount",
          COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.kind, c."amountVnd" DESC, c.name)
            FROM cats c), '[]'::jsonb) AS categories,
          COALESCE((SELECT sum(p.amount_vnd) FROM payments p WHERE p.branch_id = b.id
            AND p.created_at >= b.start_at AND p.created_at < b.end_at), 0)::bigint AS "salesVnd",
          COALESCE((SELECT sum(v.amount_vnd) FROM cash_vouchers v WHERE v.branch_id = b.id
            AND v.kind = 'in' AND v.status = 'approved'
            AND v.created_at >= b.start_at AND v.created_at < b.end_at), 0)::bigint
            AS "shiftVoucherInVnd",
          COALESCE((SELECT sum(v.amount_vnd) FROM cash_vouchers v WHERE v.branch_id = b.id
            AND v.kind = 'out' AND v.status = 'approved'
            AND v.created_at >= b.start_at AND v.created_at < b.end_at), 0)::bigint
            AS "shiftVoucherOutVnd"
        FROM b
      `.execute(trx);
      const data = rows[0];
      if (!data) throw ApiError.notFound();
      if (!data.categories.every((c) => Number.isSafeInteger(c.amountVnd)))
        throw new Error('cashbook summary exceeds safe integer range');
      return {
        ...data,
        from: query.from,
        to: query.to,
        netVnd:
          data.salesVnd +
          data.inVnd +
          data.shiftVoucherInVnd -
          data.outVnd -
          data.shiftVoucherOutVnd,
      };
    });
  }

  /** Every entry dated in the range, any status, as CSV; each export is audited. */
  @Get('branches/:branchId/cashbook/export')
  @RequirePermissions('cashbook.view', 'report.export')
  export(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: cashbookSummaryQuerySchema })
    query: z.infer<typeof cashbookSummaryQuerySchema>,
    @Client() meta: ClientMeta,
  ): Promise<{ csv: string }> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const rows = await selectEntries(trx)
        .where('e.branch_id', '=', params.branchId)
        .where('e.occurred_on', '>=', sql<Date>`${query.from}::date`)
        .where('e.occurred_on', '<=', sql<Date>`${query.to}::date`)
        .orderBy('e.occurred_on')
        .orderBy('e.created_at')
        .limit(EXPORT_MAX + 1)
        .execute();
      if (rows.length > EXPORT_MAX)
        throw ApiError.validation([{ path: 'from', message: 'export_too_large' }]);
      const cell = (value: string | number | null) =>
        `"${escapeSpreadsheetCell(String(value ?? '')).replaceAll('"', '""')}"`;
      const lines: (string | number | null)[][] = [
        ['date', 'kind', 'category', 'amount_vnd', 'method', 'status', 'reason', 'id'],
        ...rows.map((r) => [
          r.day,
          r.kind,
          r.category_name,
          r.amount_vnd,
          r.method,
          r.status,
          r.reason,
          r.id,
        ]),
      ];
      await this.audit.record(trx, principal.tenantId, {
        action: 'cashbook.exported',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        data: { ...query, rows: rows.length },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return { csv: lines.map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n' };
    });
  }
}
