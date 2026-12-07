import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  branchParamsSchema,
  escapeSpreadsheetCell,
  salesReportQuerySchema,
  type SalesReportView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { z } from 'zod';
import { Client, CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';

type QueryInput = z.infer<typeof salesReportQuerySchema>;

async function report(trx: Tx, branchId: string, query: QueryInput): Promise<SalesReportView> {
  // One statement gives every section the same snapshot during live payment writes.
  const { rows } = await sql<Pick<SalesReportView, 'collections' | 'shifts' | 'topProducts'>>`
    WITH receipts AS MATERIALIZED (
    SELECT to_char(p.created_at AT TIME ZONE b.timezone, 'YYYY-MM-DD') AS day,
           p.method, p.amount_vnd, p.shift_id
      FROM payments p JOIN branches b ON b.tenant_id = p.tenant_id AND b.id = p.branch_id
     WHERE p.branch_id = ${branchId}::uuid
       AND p.created_at >= (${query.from}::date::timestamp AT TIME ZONE b.timezone)
       AND p.created_at < ((${query.to}::date + 1)::timestamp AT TIME ZONE b.timezone)
    ), daily AS (
      SELECT day, method, sum(amount_vnd)::bigint AS "amountVnd", count(*)::int AS transactions
      FROM receipts GROUP BY day, method
    ), shift_totals AS (
      SELECT shift_id AS "shiftId", sum(amount_vnd)::bigint AS "amountVnd"
      FROM receipts WHERE shift_id IS NOT NULL GROUP BY shift_id
    ), top AS (
    SELECT i.name_snapshot AS name, sum(i.quantity)::bigint AS quantity
      FROM order_items i
      JOIN orders o ON o.tenant_id = i.tenant_id AND o.id = i.order_id
      JOIN branches b ON b.tenant_id = o.tenant_id AND b.id = o.branch_id
     WHERE o.branch_id = ${branchId}::uuid AND o.status = 'paid' AND i.kitchen_status <> 'voided'
       AND o.closed_at >= (${query.from}::date::timestamp AT TIME ZONE b.timezone)
       AND o.closed_at < ((${query.to}::date + 1)::timestamp AT TIME ZONE b.timezone)
     GROUP BY i.name_snapshot ORDER BY quantity DESC, name LIMIT 20
    )
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day, d.method) FROM daily d), '[]'::jsonb) AS collections,
      COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s."shiftId") FROM shift_totals s), '[]'::jsonb) AS shifts,
      COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.quantity DESC, t.name) FROM top t), '[]'::jsonb) AS "topProducts"
  `.execute(trx);
  const data = rows[0];
  if (!data) throw new Error('sales report returned no aggregate');
  const numbers = [
    ...data.collections.flatMap((r) => [r.amountVnd, r.transactions]),
    ...data.shifts.map((r) => r.amountVnd),
    ...data.topProducts.map((r) => r.quantity),
  ];
  if (!numbers.every(Number.isSafeInteger))
    throw new Error('sales report exceeds safe integer range');
  return { ...query, ...data };
}

@Controller('v1/branches/:branchId/reports/sales')
export class ReportsController {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('report.view')
  sales(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: salesReportQuerySchema }) query: QueryInput,
  ): Promise<SalesReportView> {
    return this.db.withTenant(contextOf(principal, params.branchId), (trx) =>
      report(trx, params.branchId, query),
    );
  }

  @Get('export')
  @RequirePermissions('report.view', 'report.export')
  export(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
    @Query({ schema: salesReportQuerySchema }) query: QueryInput,
    @Client() meta: ClientMeta,
  ): Promise<{ csv: string }> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const data = await report(trx, params.branchId, query);
      const cell = (value: string | number) =>
        `"${escapeSpreadsheetCell(String(value)).replaceAll('"', '""')}"`;
      const rows: (string | number)[][] = [
        ['section', 'date_or_name', 'method', 'amount_vnd_or_quantity'],
        ...data.collections.map((r) => ['collections', r.day, r.method, r.amountVnd]),
        ...data.shifts.map((r) => ['shift_collections', r.shiftId, '', r.amountVnd]),
        ...data.topProducts.map((r) => ['top_products', r.name, '', r.quantity]),
      ];
      await this.audit.record(trx, principal.tenantId, {
        action: 'report.exported',
        actorType: 'user',
        actorId: principal.userId,
        branchId: params.branchId,
        data: query,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return { csv: rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n' };
    });
  }
}
