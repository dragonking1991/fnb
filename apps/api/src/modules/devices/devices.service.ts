import { Inject, Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { Redis } from 'ioredis';
import type {
  CreateDeviceEnrollmentRequest,
  DeviceEnrollmentCreated,
  DeviceEnrollmentRequest,
  DeviceEnrollmentResult,
  DeviceView,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { randomCode, randomToken, sha256 } from '../../common/security/crypto.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { REDIS } from '../../infra/redis/redis.js';
import { ApiError } from '../../common/http/api-error.js';
import type { Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

const ENROLLMENT_TTL_MS = 10 * 60_000;
const ENROLLMENT_TENANT_LIMIT = 60;
const ENROLLMENT_TENANT_WINDOW_MS = 60_000;
const ENROLLMENT_TENANT_COUNTER = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return hits
`;

@Injectable()
export class DevicesService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async list(principal: Principal): Promise<DeviceView[]> {
    return this.db.withTenant(
      { tenantId: principal.tenantId, userId: principal.userId, branches: principal.branchScope },
      async (trx) => {
        const rows = await trx
          .selectFrom('devices as d')
          .innerJoin('branches as b', (join) =>
            join.onRef('b.tenant_id', '=', 'd.tenant_id').onRef('b.id', '=', 'd.branch_id'),
          )
          .select([
            'd.id',
            'd.branch_id',
            'b.name as branch_name',
            'd.name',
            'd.kind',
            'd.status',
            'd.created_at',
            'd.enrolled_at',
            'd.revoked_at',
          ])
          .orderBy('d.created_at', 'desc')
          .execute();
        return rows.map((row) => ({
          id: row.id,
          branchId: row.branch_id,
          branchName: row.branch_name,
          name: row.name,
          kind: row.kind,
          status: row.status,
          createdAt: row.created_at.toISOString(),
          enrolledAt: row.enrolled_at?.toISOString() ?? null,
          revokedAt: row.revoked_at?.toISOString() ?? null,
        }));
      },
    );
  }

  async createEnrollment(
    principal: Principal,
    input: CreateDeviceEnrollmentRequest,
    meta: { readonly ip: string; readonly requestId: string },
  ): Promise<DeviceEnrollmentCreated> {
    if (!principal.branchIds.includes(input.branchId)) throw ApiError.forbidden('branch_forbidden');
    const expiresAt = new Date(Date.now() + ENROLLMENT_TTL_MS);
    return this.db.withTenant(
      { tenantId: principal.tenantId, userId: principal.userId, branches: principal.branchScope },
      async (trx) => {
        const branch = await trx
          .selectFrom('branches')
          .select('id')
          .where('id', '=', input.branchId)
          .where('is_active', '=', true)
          .executeTakeFirst();
        if (!branch) throw ApiError.notFound();

        await trx
          .updateTable('devices')
          .set({ enrollment_code_hash: null, enrollment_expires_at: null })
          .where('branch_id', '=', input.branchId)
          .where('status', '=', 'pending')
          .where('enrollment_expires_at', '<=', new Date())
          .execute();

        let enrollment: { readonly id: string; readonly code: string } | null = null;
        for (let attempt = 0; attempt < 10 && enrollment === null; attempt += 1) {
          const code = randomCode(10, '0123456789');
          const device = await trx
            .insertInto('devices')
            .values({
              tenant_id: principal.tenantId,
              branch_id: input.branchId,
              name: input.name,
              kind: input.kind,
              enrollment_code_hash: this.hashEnrollmentCode(code),
              enrollment_expires_at: expiresAt,
            })
            .onConflict((conflict) =>
              conflict
                .columns(['tenant_id', 'enrollment_code_hash'])
                .where('enrollment_code_hash', 'is not', null)
                .doNothing(),
            )
            .returning('id')
            .executeTakeFirst();
          if (device) enrollment = { id: device.id, code };
        }
        if (!enrollment) throw new ApiError(503, 'internal_error');
        await this.audit.record(trx, principal.tenantId, {
          action: 'device.enrollment_created',
          actorType: 'user',
          actorId: principal.userId,
          branchId: input.branchId,
          entityType: 'device',
          entityId: enrollment.id,
          data: { kind: input.kind, name: input.name },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return {
          deviceId: enrollment.id,
          code: enrollment.code,
          expiresAt: expiresAt.toISOString(),
        };
      },
    );
  }

  async enroll(
    input: DeviceEnrollmentRequest,
    meta: { readonly ip: string; readonly requestId: string },
  ): Promise<DeviceEnrollmentResult> {
    const tenant = await this.db.lookup(async (db) => {
      const { rows } = await sql<{ tenant_id: string; status: string }>`
        SELECT tenant_id, status FROM app.resolve_tenant(${input.tenantCode})`.execute(db);
      return rows[0];
    });
    if (!tenant || tenant.status !== 'active') throw ApiError.unauthenticated('invalid_enrollment');
    const attempts = Number(
      await this.redis.eval(
        ENROLLMENT_TENANT_COUNTER,
        1,
        `throttle:device-enroll:${tenant.tenant_id}`,
        ENROLLMENT_TENANT_WINDOW_MS,
      ),
    );
    if (attempts > ENROLLMENT_TENANT_LIMIT) throw new ApiError(429, 'rate_limited');

    const deviceSecret = randomToken(32);
    const result = await this.db.withTenant(
      { tenantId: tenant.tenant_id, branches: '*' },
      async (trx) => {
        const device = await trx
          .selectFrom('devices')
          .select(['id', 'branch_id', 'kind'])
          .where('enrollment_code_hash', '=', this.hashEnrollmentCode(input.code))
          .where('status', '=', 'pending')
          .where('enrollment_expires_at', '>', new Date())
          .forUpdate()
          .executeTakeFirst();
        if (!device) return null;

        await trx
          .updateTable('devices')
          .set({
            status: 'active',
            enrollment_code_hash: null,
            enrollment_expires_at: null,
            device_secret_hash: sha256(deviceSecret),
            enrolled_at: new Date(),
          })
          .where('id', '=', device.id)
          .execute();
        await this.audit.record(trx, tenant.tenant_id, {
          action: 'device.enrolled',
          actorType: 'system',
          branchId: device.branch_id,
          entityType: 'device',
          entityId: device.id,
          data: { kind: device.kind },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return {
          deviceId: device.id,
          deviceSecret,
          branchId: device.branch_id,
          kind: device.kind,
        };
      },
    );
    if (!result) throw ApiError.unauthenticated('invalid_enrollment');
    return result;
  }

  async revoke(
    principal: Principal,
    deviceId: string,
    meta: { readonly ip: string; readonly requestId: string },
  ): Promise<void> {
    if (!principal.branchIds.length) throw ApiError.notFound();
    const sessionIds = await this.db.withTenant(
      { tenantId: principal.tenantId, userId: principal.userId, branches: principal.branchScope },
      async (trx) => {
        const device = await trx
          .selectFrom('devices')
          .select(['id', 'branch_id', 'status'])
          .where('id', '=', deviceId)
          .executeTakeFirst();
        if (!device) throw ApiError.notFound();
        if (device.status === 'revoked') return [];

        await trx
          .updateTable('devices')
          .set({
            status: 'revoked',
            revoked_at: new Date(),
            enrollment_code_hash: null,
            enrollment_expires_at: null,
            device_secret_hash: null,
          })
          .where('id', '=', deviceId)
          .execute();
        const sessions = await trx
          .updateTable('auth_sessions')
          .set({ revoked_at: new Date(), revoke_reason: 'admin' })
          .where('tenant_id', '=', principal.tenantId)
          .where('device_id', '=', deviceId)
          .where('revoked_at', 'is', null)
          .returning('id')
          .execute();
        await this.audit.record(trx, principal.tenantId, {
          action: 'device.revoked',
          actorType: 'user',
          actorId: principal.userId,
          branchId: device.branch_id,
          entityType: 'device',
          entityId: deviceId,
          data: { sessionsEnded: sessions.length },
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return sessions.map((session) => session.id);
      },
    );
    for (const sessionId of sessionIds)
      this.realtime.disconnectSession(principal.tenantId, sessionId);
  }

  private hashEnrollmentCode(code: string): Buffer {
    return createHmac('sha256', this.config.JWT_ACCESS_SECRET).update(code).digest();
  }
}
