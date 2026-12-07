'use server';

import { salesReportQuerySchema, uuidSchema } from '@fnb/contracts';
import { failure, invalid, type ActionResult } from '@/lib/action-result';
import { apiFetch } from '@/lib/api';

export async function exportSalesReportAction(
  branchId: string,
  input: unknown,
): Promise<ActionResult<{ csv: string }>> {
  const branch = uuidSchema.safeParse(branchId);
  const query = salesReportQuerySchema.safeParse(input);
  if (!branch.success || !query.success) return invalid();
  try {
    const data = await apiFetch<{ csv: string }>(
      `/v1/branches/${branch.data}/reports/sales/export?from=${query.data.from}&to=${query.data.to}`,
    );
    return { ok: true, data };
  } catch (err) {
    return failure(err);
  }
}
