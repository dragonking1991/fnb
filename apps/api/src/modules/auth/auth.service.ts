import { Inject, Injectable } from '@nestjs/common';
import type {
  AuthTokens,
  ChangePasswordRequest,
  LoginRequest,
  MeResponse,
  WebLoginRequest,
} from '@fnb/contracts';
import { sql } from 'kysely';
import { timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { ApiError } from '../../common/http/api-error.js';
import { sha256 } from '../../common/security/crypto.js';
import type { Principal } from '../../common/security/principal.js';
import { Database, type Tx } from '../../infra/database/database.js';
import { AuditService } from '../audit/audit.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { LoginLockout } from './lockout.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

export interface ClientMeta {
  readonly ip: string;
  readonly userAgent: string | null;
  readonly requestId: string;
}

/** A refresh token re-presented within this window is treated as a client race, not theft. */
const REUSE_GRACE_MS = 5_000;

@Injectable()
export class AuthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Database,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly lockout: LoginLockout,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  async login(input: LoginRequest | WebLoginRequest, meta: ClientMeta): Promise<AuthTokens> {
    const retryAfter = await this.lockout.reserveAttempt(input.tenantCode, input.username);
    if (retryAfter > 0) throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });

    const deviceId = 'deviceId' in input ? input.deviceId : null;
    const deviceSecret = 'deviceSecret' in input ? input.deviceSecret : null;
    const tenant = await this.db.lookup(async (db) => {
      const { rows } = await sql<{ tenant_id: string; status: string }>`
        SELECT tenant_id, status FROM app.resolve_tenant(${input.tenantCode})`.execute(db);
      return rows[0];
    });

    if (!tenant || tenant.status !== 'active') {
      await this.passwords.verify(null, input.password);
      throw ApiError.unauthenticated('invalid_credentials');
    }

    const result = await this.db.withTenant(
      { tenantId: tenant.tenant_id, branches: '*' },
      async (trx) => {
        const user = await trx
          .selectFrom('users')
          .select(['id', 'password_hash', 'status'])
          .where('username', '=', input.username)
          .executeTakeFirst();
        const ok = await this.passwords.verify(
          user?.status === 'active' ? user.password_hash : null,
          input.password,
        );
        if (!user || !ok) {
          await this.audit.record(trx, tenant.tenant_id, {
            action: 'auth.login_failed',
            actorType: 'guest',
            actorId: user?.id ?? null,
            data: { reason: user ? 'bad_password_or_disabled' : 'unknown_user' },
            ip: meta.ip,
            requestId: meta.requestId,
          });
          return null;
        }
        if (deviceId && deviceSecret) {
          const device = await trx
            .selectFrom('devices')
            .select(['status', 'device_secret_hash'])
            .where('id', '=', deviceId)
            .executeTakeFirst();
          const expected = device?.device_secret_hash;
          const presented = sha256(deviceSecret);
          if (
            device?.status !== 'active' ||
            !expected ||
            expected.length !== presented.length ||
            !timingSafeEqual(expected, presented)
          ) {
            await this.audit.record(trx, tenant.tenant_id, {
              action: 'auth.login_failed',
              actorType: 'user',
              actorId: user.id,
              data: { reason: 'invalid_device' },
              ip: meta.ip,
              requestId: meta.requestId,
            });
            return null;
          }
        }
        const tokens = await this.startSession(trx, tenant.tenant_id, user.id, deviceId, meta);
        await this.audit.record(trx, tenant.tenant_id, {
          action: 'auth.login',
          actorType: 'user',
          actorId: user.id,
          ip: meta.ip,
          requestId: meta.requestId,
        });
        return tokens;
      },
    );

    if (!result) throw ApiError.unauthenticated('invalid_credentials');
    await this.lockout.reset(input.tenantCode, input.username);
    return result;
  }

  /** Rotates the refresh token; re-use of a rotated token revokes the whole session (RFC 9700). */
  async refresh(refreshToken: string, meta: ClientMeta): Promise<AuthTokens> {
    const parsed = this.tokens.parseRefresh(refreshToken);
    const outcome = await this.db.withTenant(
      { tenantId: parsed.tenantId, branches: '*' },
      async (trx) => {
        const session = await trx
          .selectFrom('auth_sessions as s')
          .innerJoin('users as u', (j) =>
            j.onRef('u.tenant_id', '=', 's.tenant_id').onRef('u.id', '=', 's.user_id'),
          )
          .leftJoin('devices as d', (j) =>
            j.onRef('d.tenant_id', '=', 's.tenant_id').onRef('d.id', '=', 's.device_id'),
          )
          .select([
            's.id',
            's.user_id',
            's.revoked_at',
            's.expires_at',
            's.device_id',
            'u.status',
            'd.status as device_status',
          ])
          .where('s.id', '=', parsed.sessionId)
          .forUpdate('s')
          .executeTakeFirst();
        if (
          !session ||
          session.revoked_at ||
          session.expires_at.getTime() <= Date.now() ||
          session.status !== 'active' ||
          (session.device_id !== null && session.device_status !== 'active')
        ) {
          return { kind: 'revoked' as const };
        }
        const stored = await trx
          .selectFrom('refresh_tokens')
          .select(['id', 'used_at'])
          .where('session_id', '=', session.id)
          .where('token_hash', '=', parsed.secretHash)
          .executeTakeFirst();
        if (!stored) return { kind: 'invalid' as const };
        if (stored.used_at) {
          if (Date.now() - stored.used_at.getTime() < REUSE_GRACE_MS)
            return { kind: 'race' as const };
          await trx
            .updateTable('auth_sessions')
            .set({ revoked_at: new Date(), revoke_reason: 'reuse_detected' })
            .where('id', '=', session.id)
            .execute();
          await this.audit.record(trx, parsed.tenantId, {
            action: 'auth.refresh_reuse_detected',
            actorType: 'system',
            actorId: session.user_id,
            entityType: 'auth_session',
            entityId: session.id,
            ip: meta.ip,
            requestId: meta.requestId,
          });
          return { kind: 'reuse' as const, userId: session.user_id };
        }
        await trx
          .updateTable('refresh_tokens')
          .set({ used_at: new Date() })
          .where('id', '=', stored.id)
          .execute();
        await trx
          .updateTable('auth_sessions')
          .set({ last_seen_at: new Date() })
          .where('id', '=', session.id)
          .execute();
        const next = this.tokens.issueRefresh(parsed.tenantId, session.id);
        await trx
          .insertInto('refresh_tokens')
          .values({
            tenant_id: parsed.tenantId,
            session_id: session.id,
            token_hash: next.secretHash,
          })
          .execute();
        const access = await this.tokens.signAccess({
          userId: session.user_id,
          tenantId: parsed.tenantId,
          sessionId: session.id,
        });
        return {
          kind: 'ok' as const,
          tokens: {
            tokenType: 'Bearer',
            accessToken: access.token,
            accessTokenExpiresAt: access.expiresAt.toISOString(),
            refreshToken: next.token,
            refreshTokenExpiresAt: session.expires_at.toISOString(),
          } satisfies AuthTokens,
        };
      },
    );

    switch (outcome.kind) {
      case 'ok':
        return outcome.tokens;
      case 'reuse':
        this.realtime.disconnectSession(parsed.tenantId, parsed.sessionId);
        throw ApiError.unauthenticated('token_revoked');
      case 'race':
        throw ApiError.unauthenticated('token_expired');
      default:
        throw ApiError.unauthenticated('token_revoked');
    }
  }

  async logout(principal: Principal, meta: ClientMeta): Promise<void> {
    await this.db.withTenant(
      { tenantId: principal.tenantId, userId: principal.userId, branches: '*' },
      async (trx) => {
        await trx
          .updateTable('auth_sessions')
          .set({ revoked_at: new Date(), revoke_reason: 'logout' })
          .where('id', '=', principal.sessionId)
          .where('revoked_at', 'is', null)
          .execute();
        await this.audit.record(trx, principal.tenantId, {
          action: 'auth.logout',
          actorType: 'user',
          actorId: principal.userId,
          ip: meta.ip,
          requestId: meta.requestId,
        });
      },
    );
    this.realtime.disconnectSession(principal.tenantId, principal.sessionId);
  }

  /**
   * Self-service password change. The current password is checked against the
   * login lockout budget (a stolen session cannot use this to guess it), and
   * every other session of the user ends — the one making the change stays.
   */
  async changePassword(
    principal: Principal,
    input: ChangePasswordRequest,
    meta: ClientMeta,
  ): Promise<void> {
    const retryAfter = await this.lockout.reserveAttempt(principal.tenantCode, principal.username);
    if (retryAfter > 0) throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });

    const ctx = { tenantId: principal.tenantId, userId: principal.userId, branches: '*' } as const;
    const user = await this.db.withTenant(ctx, (trx) =>
      trx
        .selectFrom('users')
        .select('password_hash')
        .where('id', '=', principal.userId)
        .executeTakeFirst(),
    );
    if (!(await this.passwords.verify(user?.password_hash ?? null, input.currentPassword))) {
      await this.db.withTenant(ctx, (trx) =>
        this.audit.record(trx, principal.tenantId, {
          action: 'auth.password_change_failed',
          actorType: 'user',
          actorId: principal.userId,
          ip: meta.ip,
          requestId: meta.requestId,
        }),
      );
      throw ApiError.forbidden('reauth_required');
    }
    await this.lockout.reset(principal.tenantCode, principal.username);

    const passwordHash = await this.passwords.hash(input.newPassword);
    const ended = await this.db.withTenant(ctx, async (trx) => {
      await trx
        .updateTable('users')
        .set({ password_hash: passwordHash, password_changed_at: new Date() })
        .where('id', '=', principal.userId)
        .execute();
      const sessions = await trx
        .updateTable('auth_sessions')
        .set({ revoked_at: new Date(), revoke_reason: 'password_changed' })
        .where('user_id', '=', principal.userId)
        .where('id', '!=', principal.sessionId)
        .where('revoked_at', 'is', null)
        .returning('id')
        .execute();
      await this.audit.record(trx, principal.tenantId, {
        action: 'auth.password_changed',
        actorType: 'user',
        actorId: principal.userId,
        data: { otherSessionsEnded: sessions.length },
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return sessions.map((s) => s.id);
    });
    for (const sessionId of ended) this.realtime.disconnectSession(principal.tenantId, sessionId);
  }

  me(principal: Principal): MeResponse {
    return {
      user: {
        id: principal.userId,
        username: principal.username,
        displayName: principal.displayName,
      },
      tenant: {
        id: principal.tenantId,
        code: principal.tenantCode,
        name: principal.tenantName,
        plan: principal.plan,
      },
      roles: principal.roles,
      permissions: [...principal.permissions].sort(),
      branchScope: principal.branchScope,
    };
  }

  private async startSession(
    trx: Tx,
    tenantId: string,
    userId: string,
    deviceId: string | null,
    meta: ClientMeta,
  ): Promise<AuthTokens> {
    const expiresAt = new Date(Date.now() + this.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const session = await trx
      .insertInto('auth_sessions')
      .values({
        tenant_id: tenantId,
        user_id: userId,
        device_id: deviceId,
        user_agent: meta.userAgent?.slice(0, 300) ?? null,
        ip: meta.ip,
        expires_at: expiresAt,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const refresh = this.tokens.issueRefresh(tenantId, session.id);
    await trx
      .insertInto('refresh_tokens')
      .values({ tenant_id: tenantId, session_id: session.id, token_hash: refresh.secretHash })
      .execute();
    const access = await this.tokens.signAccess({ userId, tenantId, sessionId: session.id });
    return {
      tokenType: 'Bearer',
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken: refresh.token,
      refreshTokenExpiresAt: expiresAt.toISOString(),
    };
  }
}
