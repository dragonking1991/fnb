import {
  compareNames,
  type BranchAdminView,
  type FloorAreaView,
  type FloorTableView,
  type FloorView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import type { Tx } from '../../infra/database/database.js';

export const limitReached = (limit: number) =>
  new ApiError(409, 'limit_reached', { meta: { limit } });

/** Maps a unique violation (the case-insensitive name indexes) to a friendly code. */
export function rethrowUnique(code: 'branch_name_taken' | 'area_name_taken' | 'table_name_taken') {
  return (err: unknown): never => {
    if ((err as { code?: string }).code === '23505') throw ApiError.conflict(code);
    throw err;
  };
}

const byPosition = <T extends { sort_order: number; name: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || compareNames(a.name, b.name);

/** Serialises branch changes of one tenant (name uniqueness, caps, last active branch). */
export async function lockBranches(trx: Tx): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('tenant-branches:' || current_setting('app.tenant_id')))`.execute(
    trx,
  );
}

/** Serialises floor-plan changes of one branch (names, caps, positions). */
export async function lockFloor(trx: Tx, branchId: string): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`floor:${branchId}`}))`.execute(trx);
}

export async function loadBranches(trx: Tx, id?: string): Promise<BranchAdminView[]> {
  const { rows } = await sql<{
    id: string;
    name: string;
    address: string | null;
    is_active: boolean;
    created_at: Date;
    table_count: number;
    staff_count: number;
  }>`
    SELECT b.id, b.name, b.address, b.is_active, b.created_at,
           (SELECT count(*)::int FROM dining_tables t
             WHERE t.tenant_id = b.tenant_id AND t.branch_id = b.id AND t.is_active) AS table_count,
           (SELECT count(*)::int FROM user_branches ub
              JOIN users u ON u.tenant_id = ub.tenant_id AND u.id = ub.user_id
             WHERE ub.tenant_id = b.tenant_id AND ub.branch_id = b.id
               AND u.status = 'active' AND NOT u.all_branches) AS staff_count
      FROM branches b
     WHERE ${id ?? null}::uuid IS NULL OR b.id = ${id ?? null}::uuid`.execute(trx);
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      address: r.address,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
      tableCount: r.table_count,
      staffCount: r.staff_count,
    }))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || compareNames(a.name, b.name));
}

/** Something still runs in the branch: unfinished orders, open shifts or open tables. */
export async function branchInUse(trx: Tx, branchId: string): Promise<boolean> {
  const { rows } = await sql<{ busy: boolean }>`
    SELECT EXISTS (SELECT 1 FROM orders WHERE branch_id = ${branchId}::uuid
                     AND status IN ('open', 'pending_confirmation', 'awaiting_payment'))
        OR EXISTS (SELECT 1 FROM shifts WHERE branch_id = ${branchId}::uuid AND status = 'open')
        OR EXISTS (SELECT 1 FROM table_sessions WHERE branch_id = ${branchId}::uuid AND status = 'open')
        AS busy`.execute(trx);
  return rows[0]?.busy ?? false;
}

/** Guests or staff are still using the table (open session or unfinished order). */
export async function tableInUse(trx: Tx, tableId: string): Promise<boolean> {
  const { rows } = await sql<{ busy: boolean }>`
    SELECT EXISTS (SELECT 1 FROM table_sessions WHERE table_id = ${tableId}::uuid AND status = 'open')
        OR EXISTS (SELECT 1 FROM orders WHERE table_id = ${tableId}::uuid
                     AND status IN ('open', 'pending_confirmation', 'awaiting_payment'))
        AS busy`.execute(trx);
  return rows[0]?.busy ?? false;
}

/** Active users whose scope includes the branch (all-branch staff and its assigned staff). */
export async function usersCoveringBranch(trx: Tx, branchId: string): Promise<string[]> {
  const { rows } = await sql<{ id: string }>`
    SELECT u.id FROM users u
     WHERE u.status = 'active'
       AND (u.all_branches OR EXISTS (
             SELECT 1 FROM user_branches ub
              WHERE ub.tenant_id = u.tenant_id AND ub.user_id = u.id
                AND ub.branch_id = ${branchId}::uuid))`.execute(trx);
  return rows.map((r) => r.id);
}

/** Branch names are part of the app configuration (branch pickers, receipts). */
export async function bumpConfigVersion(trx: Tx, tenantId: string): Promise<void> {
  await trx
    .updateTable('tenants')
    .set((eb) => ({ config_version: eb('config_version', '+', 1) }))
    .where('id', '=', tenantId)
    .execute();
}

export interface AreaRecord {
  readonly id: string;
  readonly name: string;
  readonly sort_order: number;
}

export interface TableRecord {
  readonly id: string;
  readonly name: string;
  readonly area_id: string | null;
  readonly seats: number;
  readonly is_active: boolean;
  readonly status: FloorTableView['status'];
  readonly sort_order: number;
  readonly qr_printable: boolean;
  readonly qr_rotated_at: Date | null;
}

/** Areas of the branch in display order. */
export async function loadAreas(trx: Tx, branchId: string): Promise<AreaRecord[]> {
  const rows = await trx
    .selectFrom('areas')
    .select(['id', 'name', 'sort_order'])
    .where('branch_id', '=', branchId)
    .execute();
  return rows.sort(byPosition);
}

/** Tables of the branch (active or not) in display order within their area. */
export async function loadTables(trx: Tx, branchId: string): Promise<TableRecord[]> {
  const rows = await trx
    .selectFrom('dining_tables')
    .select((eb) => [
      'id',
      'name',
      'area_id',
      'seats',
      'is_active',
      'status',
      'sort_order',
      'qr_rotated_at',
      eb('qr_token_ciphertext', 'is not', null).as('qr_printable'),
    ])
    .where('branch_id', '=', branchId)
    .execute();
  return rows.map((r) => ({ ...r, qr_printable: Boolean(r.qr_printable) })).sort(byPosition);
}

const areaView = (a: AreaRecord): FloorAreaView => ({ id: a.id, name: a.name });
const tableView = (t: TableRecord): FloorTableView => ({
  id: t.id,
  name: t.name,
  areaId: t.area_id,
  seats: t.seats,
  isActive: t.is_active,
  status: t.status,
  qrPrintable: t.qr_printable,
  qrUpdatedAt: t.qr_rotated_at?.toISOString() ?? null,
});

export async function loadFloor(trx: Tx, branchId: string): Promise<FloorView> {
  const areas = await loadAreas(trx, branchId);
  const tables = await loadTables(trx, branchId);
  return { branchId, areas: areas.map(areaView), tables: tables.map(tableView) };
}
