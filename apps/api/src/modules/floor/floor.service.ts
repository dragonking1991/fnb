import { Inject, Injectable } from '@nestjs/common';
import {
  FLOOR_LIMITS,
  compareNames,
  nameKey,
  type AreaRequest,
  type CreateTablesRequest,
  type FloorView,
  type QrCodeSheet,
  type QrCodeView,
  type ReorderFloorRequest,
  type RotateQrRequest,
  type RotateQrResult,
  type UpdateTableRequest,
} from '@fnb/contracts';
import { sql, type Updateable } from 'kysely';
import { ApiError } from '../../common/http/api-error.js';
import { SecretBox, safeEqual, sha256 } from '../../common/security/crypto.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { issueQrToken, qrTokenAad } from '../../common/security/qr-token.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Database, type Tx } from '../../infra/database/database.js';
import type { DiningTablesTable } from '../../infra/database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from '../auth/auth.service.js';
import { NEEDS_STEP_UP, StepUpService } from '../auth/step-up.service.js';
import { RealtimeService, rooms } from '../realtime/realtime.service.js';
import {
  limitReached,
  loadAreas,
  loadFloor,
  loadTables,
  lockFloor,
  rethrowUnique,
  tableInUse,
} from './floor.queries.js';

/** Names quoted in audit records and error details (audit records are capped at 16 KB). */
const SAMPLE = 20;

const areaNotFound = () => ApiError.validation([{ path: 'areaId', message: 'area_not_found' }]);
const unknownIds = (path: string) => ApiError.validation([{ path, message: 'unknown_id' }]);

function assertNameFree(
  rows: readonly { id: string; name: string }[],
  name: string,
  code: 'area_name_taken' | 'table_name_taken',
  exceptId?: string,
): void {
  const key = nameKey(name);
  if (rows.some((r) => r.id !== exceptId && nameKey(r.name) === key)) throw ApiError.conflict(code);
}

/** Position after the last of these rows. */
const nextPosition = (rows: readonly { sort_order: number }[]) =>
  rows.reduce((max, r) => Math.max(max, r.sort_order + 1), 0);

/** Gives every listed row of the branch its list position; ids outside the branch fail. */
async function reposition(
  trx: Tx,
  table: 'areas' | 'dining_tables',
  branchId: string,
  ids: readonly string[],
  path: string,
): Promise<void> {
  const result = await sql`
    UPDATE ${sql.table(table)} AS x
       SET sort_order = o.position
      FROM unnest(${[...ids]}::uuid[]) WITH ORDINALITY AS o(id, position)
     WHERE x.id = o.id AND x.branch_id = ${branchId}::uuid`.execute(trx);
  if (Number(result.numAffectedRows ?? 0) !== ids.length) throw unknownIds(path);
}

interface AuditTarget {
  readonly entityType: 'area' | 'table' | 'branch';
  readonly entityId?: string;
  readonly data: Record<string, unknown>;
}

/**
 * Floor plan of a branch: areas, tables and their QR codes. Every change of
 * one branch is serialised (names, caps and positions are checked under the
 * lock) and tells the branch's staff screens to reload.
 *
 * QR tokens are capabilities: only their hash resolves the public order page
 * and the reprintable copy is encrypted with a key kept outside the database.
 */
@Injectable()
export class FloorService {
  private readonly box: SecretBox;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly stepUp: StepUpService,
    private readonly realtime: RealtimeService,
  ) {
    this.box = new SecretBox(config.SECRETS_ENCRYPTION_KEY);
  }

  floor(principal: Principal, branchId: string): Promise<FloorView> {
    return this.db.withTenant(contextOf(principal, branchId), (trx) => loadFloor(trx, branchId));
  }

  createArea(
    principal: Principal,
    branchId: string,
    input: AreaRequest,
    meta: ClientMeta,
  ): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      const areas = await loadAreas(trx, branchId);
      if (areas.length >= FLOOR_LIMITS.areasPerBranch)
        throw limitReached(FLOOR_LIMITS.areasPerBranch);
      assertNameFree(areas, input.name, 'area_name_taken');
      const { id } = await trx
        .insertInto('areas')
        .values({
          tenant_id: principal.tenantId,
          branch_id: branchId,
          name: input.name,
          sort_order: nextPosition(areas),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch(rethrowUnique('area_name_taken'));
      await this.record(trx, principal, branchId, meta, 'area.created', {
        entityType: 'area',
        entityId: id,
        data: { name: input.name },
      });
    });
  }

  updateArea(
    principal: Principal,
    branchId: string,
    areaId: string,
    input: AreaRequest,
    meta: ClientMeta,
  ): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      const areas = await loadAreas(trx, branchId);
      const area = areas.find((a) => a.id === areaId);
      if (!area) throw ApiError.notFound();
      if (input.name === area.name) return;
      assertNameFree(areas, input.name, 'area_name_taken', areaId);
      await trx
        .updateTable('areas')
        .set({ name: input.name })
        .where('id', '=', areaId)
        .where('branch_id', '=', branchId)
        .execute()
        .catch(rethrowUnique('area_name_taken'));
      await this.record(trx, principal, branchId, meta, 'area.updated', {
        entityType: 'area',
        entityId: areaId,
        data: { changes: { name: { from: area.name, to: input.name } } },
      });
    });
  }

  /** Only areas without active tables; deactivated tables keep their history and lose the area. */
  deleteArea(
    principal: Principal,
    branchId: string,
    areaId: string,
    meta: ClientMeta,
  ): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      const area = await trx
        .selectFrom('areas')
        .select('name')
        .where('id', '=', areaId)
        .where('branch_id', '=', branchId)
        .executeTakeFirst();
      if (!area) throw ApiError.notFound();
      const tables = await trx
        .selectFrom('dining_tables')
        .select('is_active')
        .where('branch_id', '=', branchId)
        .where('area_id', '=', areaId)
        .execute();
      const active = tables.filter((t) => t.is_active).length;
      if (active > 0) throw new ApiError(409, 'area_not_empty', { meta: { tables: active } });

      if (tables.length > 0)
        await trx
          .updateTable('dining_tables')
          .set({ area_id: null })
          .where('branch_id', '=', branchId)
          .where('area_id', '=', areaId)
          .execute();
      await trx
        .deleteFrom('areas')
        .where('id', '=', areaId)
        .where('branch_id', '=', branchId)
        .execute();
      await this.record(trx, principal, branchId, meta, 'area.deleted', {
        entityType: 'area',
        entityId: areaId,
        data: { name: area.name, detachedTables: tables.length },
      });
    });
  }

  reorder(principal: Principal, branchId: string, input: ReorderFloorRequest): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      if (input.areaIds) await reposition(trx, 'areas', branchId, input.areaIds, 'areaIds');
      if (input.tableIds)
        await reposition(trx, 'dining_tables', branchId, input.tableIds, 'tableIds');
    });
  }

  /** One table or a numbered series, each with its own QR code. */
  createTables(
    principal: Principal,
    branchId: string,
    input: CreateTablesRequest,
    meta: ClientMeta,
  ): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      const tables = await loadTables(trx, branchId);
      if (tables.length + input.names.length > FLOOR_LIMITS.tablesPerBranch)
        throw limitReached(FLOOR_LIMITS.tablesPerBranch);
      const areaId = input.areaId;
      if (areaId !== null && !(await loadAreas(trx, branchId)).some((a) => a.id === areaId))
        throw areaNotFound();
      const taken = new Set(tables.map((t) => nameKey(t.name)));
      const clashes = input.names.filter((n) => taken.has(nameKey(n)));
      if (clashes.length > 0)
        throw new ApiError(409, 'table_name_taken', { meta: { names: clashes.slice(0, SAMPLE) } });

      // Ids come first: each QR ciphertext is bound to its table id.
      const { rows: ids } = await sql<{
        id: string;
      }>`SELECT uuidv7() AS id FROM generate_series(1, ${input.names.length})`.execute(trx);
      const first = nextPosition(tables.filter((t) => t.area_id === areaId));
      await trx
        .insertInto('dining_tables')
        .values(
          input.names.map((name, i) => {
            const id = ids[i]!.id;
            const qr = issueQrToken(this.box, principal.tenantId, id);
            return {
              id,
              tenant_id: principal.tenantId,
              branch_id: branchId,
              area_id: areaId,
              name,
              seats: input.seats,
              sort_order: first + i,
              qr_token_hash: qr.hash,
              qr_token_ciphertext: qr.ciphertext,
              qr_rotated_at: sql<Date>`now()`,
            };
          }),
        )
        .execute()
        .catch(rethrowUnique('table_name_taken'));
      await this.record(trx, principal, branchId, meta, 'table.created', {
        entityType: 'table',
        entityId: ids.length === 1 ? ids[0]!.id : undefined,
        data: {
          count: input.names.length,
          names: input.names.slice(0, SAMPLE),
          areaId,
          seats: input.seats,
        },
      });
    });
  }

  updateTable(
    principal: Principal,
    branchId: string,
    tableId: string,
    input: UpdateTableRequest,
    meta: ClientMeta,
  ): Promise<FloorView> {
    return this.change(principal, branchId, async (trx) => {
      // The row lock the orders service takes to seat guests: deactivation and
      // seating cannot interleave.
      const before = await trx
        .selectFrom('dining_tables')
        .select(['name', 'area_id', 'seats', 'is_active'])
        .where('id', '=', tableId)
        .where('branch_id', '=', branchId)
        .forUpdate()
        .executeTakeFirst();
      if (!before) throw ApiError.notFound();

      const patch: Updateable<DiningTablesTable> = {};
      const changes: Record<string, unknown> = {};
      if (input.name !== undefined && input.name !== before.name) {
        const tables = await trx
          .selectFrom('dining_tables')
          .select(['id', 'name'])
          .where('branch_id', '=', branchId)
          .execute();
        assertNameFree(tables, input.name, 'table_name_taken', tableId);
        patch.name = input.name;
        changes.name = { from: before.name, to: input.name };
      }
      if (input.areaId !== undefined && input.areaId !== before.area_id) {
        const areaId = input.areaId;
        if (areaId !== null && !(await loadAreas(trx, branchId)).some((a) => a.id === areaId))
          throw areaNotFound();
        const siblings = await trx
          .selectFrom('dining_tables')
          .select('sort_order')
          .where('branch_id', '=', branchId)
          .where((eb) => (areaId === null ? eb('area_id', 'is', null) : eb('area_id', '=', areaId)))
          .execute();
        patch.area_id = areaId;
        patch.sort_order = nextPosition(siblings);
        changes.areaId = { from: before.area_id, to: areaId };
      }
      if (input.seats !== undefined && input.seats !== before.seats) {
        patch.seats = input.seats;
        changes.seats = { from: before.seats, to: input.seats };
      }
      if (input.isActive !== undefined && input.isActive !== before.is_active) {
        if (!input.isActive && (await tableInUse(trx, tableId)))
          throw ApiError.conflict('table_busy');
        patch.is_active = input.isActive;
        changes.isActive = { from: before.is_active, to: input.isActive };
      }
      if (Object.keys(changes).length === 0) return;

      await trx
        .updateTable('dining_tables')
        .set(patch)
        .where('id', '=', tableId)
        .where('branch_id', '=', branchId)
        .execute()
        .catch(rethrowUnique('table_name_taken'));
      await this.record(trx, principal, branchId, meta, 'table.updated', {
        entityType: 'table',
        entityId: tableId,
        data: { name: before.name, changes },
      });
    });
  }

  /** Printable codes of the branch's active tables (or of one table), in floor order. */
  qrCodes(
    principal: Principal,
    branchId: string,
    tableId: string | undefined,
    meta: ClientMeta,
  ): Promise<QrCodeSheet> {
    return this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      const branch = await trx
        .selectFrom('branches')
        .select('name')
        .where('id', '=', branchId)
        .executeTakeFirstOrThrow();
      const areas = await loadAreas(trx, branchId);
      const rows = await trx
        .selectFrom('dining_tables')
        .select(['id', 'name', 'area_id', 'sort_order', 'qr_token_hash', 'qr_token_ciphertext'])
        .where('branch_id', '=', branchId)
        .where('is_active', '=', true)
        .$if(tableId !== undefined, (qb) => qb.where('id', '=', tableId!))
        .execute();
      if (tableId !== undefined && rows.length === 0) throw ApiError.notFound();

      const areaPosition = new Map(areas.map((a, i) => [a.id, i]));
      const areaName = new Map(areas.map((a) => [a.id, a.name]));
      const position = (areaId: string | null) =>
        (areaId === null ? undefined : areaPosition.get(areaId)) ?? areas.length;
      rows.sort(
        (a, b) =>
          position(a.area_id) - position(b.area_id) ||
          a.sort_order - b.sort_order ||
          compareNames(a.name, b.name),
      );

      const codes: QrCodeView[] = [];
      const missing: { tableId: string; tableName: string }[] = [];
      for (const row of rows) {
        const token = this.reveal(principal.tenantId, row);
        if (token === null) missing.push({ tableId: row.id, tableName: row.name });
        else
          codes.push({
            tableId: row.id,
            tableName: row.name,
            areaName: (row.area_id && areaName.get(row.area_id)) ?? null,
            token,
          });
      }
      await this.record(trx, principal, branchId, meta, 'table.qr_exported', {
        entityType: tableId === undefined ? 'branch' : 'table',
        entityId: tableId ?? branchId,
        data: { count: codes.length },
      });
      return { branchId, branchName: branch.name, codes, missing };
    });
  }

  /** New codes for these tables: the printed ones stop working at once. */
  async rotateQr(
    principal: Principal,
    branchId: string,
    input: RotateQrRequest,
    meta: ClientMeta,
  ): Promise<RotateQrResult> {
    const rotated = await this.stepUp.guard(principal, input.currentPassword, meta, (steppedUp) =>
      this.db.withTenant(
        contextOf(principal, branchId),
        async (trx): Promise<number | typeof NEEDS_STEP_UP> => {
          await lockFloor(trx, branchId);
          const tables = await trx
            .selectFrom('dining_tables')
            .select(['id', 'name'])
            .where('branch_id', '=', branchId)
            .where('id', 'in', input.tableIds)
            .forUpdate()
            .execute();
          if (tables.length !== input.tableIds.length) throw unknownIds('tableIds');
          // Guests holding a printed code lose the table page: confirm it is really you.
          if (!steppedUp) return NEEDS_STEP_UP;

          const issued = tables.map((t) => ({
            id: t.id,
            ...issueQrToken(this.box, principal.tenantId, t.id),
          }));
          await sql`
            UPDATE dining_tables AS t
               SET qr_token_hash = decode(v.hash, 'hex'),
                   qr_token_ciphertext = decode(v.ciphertext, 'hex'),
                   qr_rotated_at = now()
              FROM unnest(
                     ${issued.map((q) => q.id)}::uuid[],
                     ${issued.map((q) => q.hash.toString('hex'))}::text[],
                     ${issued.map((q) => q.ciphertext.toString('hex'))}::text[]
                   ) AS v(id, hash, ciphertext)
             WHERE t.id = v.id AND t.branch_id = ${branchId}::uuid`.execute(trx);
          await this.record(trx, principal, branchId, meta, 'table.qr_rotated', {
            entityType: tables.length === 1 ? 'table' : 'branch',
            entityId: tables.length === 1 ? tables[0]!.id : branchId,
            data: { count: tables.length, tables: tables.map((t) => t.name).slice(0, SAMPLE) },
          });
          return tables.length;
        },
      ),
    );
    this.notify(principal, branchId);
    return { rotated };
  }

  /** The table's current token, or null when it cannot be shown (older code, tampered or stale copy). */
  private reveal(
    tenantId: string,
    row: { id: string; qr_token_hash: Buffer | null; qr_token_ciphertext: Buffer | null },
  ): string | null {
    if (!row.qr_token_hash || !row.qr_token_ciphertext) return null;
    try {
      const token = this.box.decrypt(row.qr_token_ciphertext, qrTokenAad(tenantId, row.id));
      return safeEqual(sha256(token), row.qr_token_hash) ? token : null;
    } catch {
      return null;
    }
  }

  private async change(
    principal: Principal,
    branchId: string,
    apply: (trx: Tx) => Promise<void>,
  ): Promise<FloorView> {
    const floor = await this.db.withTenant(contextOf(principal, branchId), async (trx) => {
      await lockFloor(trx, branchId);
      await apply(trx);
      return loadFloor(trx, branchId);
    });
    this.notify(principal, branchId);
    return floor;
  }

  private notify(principal: Principal, branchId: string): void {
    this.realtime.emit(rooms.branchStaff(principal.tenantId, branchId), 'floor.changed', {
      branchId,
    });
  }

  private record(
    trx: Tx,
    principal: Principal,
    branchId: string,
    meta: ClientMeta,
    action: string,
    target: AuditTarget,
  ): Promise<void> {
    return this.audit.record(trx, principal.tenantId, {
      action,
      actorType: 'user',
      actorId: principal.userId,
      branchId,
      ...target,
      ip: meta.ip,
      requestId: meta.requestId,
    });
  }
}
