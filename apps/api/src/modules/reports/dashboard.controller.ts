import { Controller, Get, Param } from '@nestjs/common';
import { branchParamsSchema, type DashboardView } from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { CurrentPrincipal } from '../../common/http/request.decorators.js';
import { RequirePermissions } from '../../common/security/access.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';

@Controller('v1/branches/:branchId/dashboard')
export class DashboardController {
  constructor(private readonly db: Database) {}

  @Get()
  @RequirePermissions('dashboard.view')
  summary(
    @CurrentPrincipal() principal: Principal,
    @Param({ schema: branchParamsSchema }) params: { branchId: string },
  ): Promise<DashboardView> {
    return this.db.withTenant(contextOf(principal, params.branchId), async (trx) => {
      const { rows } = await sql<DashboardView>`
        WITH scope AS (
          SELECT id, timezone, (now() AT TIME ZONE timezone)::date AS day
          FROM branches WHERE id = ${params.branchId}::uuid
        )
        SELECT to_char(b.day, 'YYYY-MM-DD') AS day, b.timezone,
          to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "generatedAt",
          COALESCE((SELECT sum(p.amount_vnd)::bigint FROM payments p
            WHERE p.branch_id = b.id
              AND p.created_at >= (b.day::timestamp AT TIME ZONE b.timezone)
              AND p.created_at < ((b.day + 1)::timestamp AT TIME ZONE b.timezone)), 0)::bigint AS "netReceiptsVnd",
          (SELECT count(*)::int FROM orders o WHERE o.branch_id = b.id AND o.status = 'paid'
            AND o.closed_at >= (b.day::timestamp AT TIME ZONE b.timezone)
            AND o.closed_at < ((b.day + 1)::timestamp AT TIME ZONE b.timezone)) AS "paidOrders",
          (SELECT count(*)::int FROM dining_tables t WHERE t.branch_id = b.id AND t.status = 'occupied') AS "openTables"
        FROM scope b
      `.execute(trx);
      const data = rows[0];
      if (!data) throw ApiError.notFound();
      if (![data.netReceiptsVnd, data.paidOrders, data.openTables].every(Number.isSafeInteger)) {
        throw new Error('Dashboard exceeds safe integer range');
      }
      return data;
    });
  }
}
