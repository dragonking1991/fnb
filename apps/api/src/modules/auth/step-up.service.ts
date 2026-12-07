import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApiError } from '../../common/http/api-error.js';
import { contextOf, type Principal } from '../../common/security/principal.js';
import { Database } from '../../infra/database/database.js';
import { REDIS } from '../../infra/redis/redis.js';
import { AuditService } from '../audit/audit.service.js';
import type { ClientMeta } from './auth.service.js';
import { LoginLockout } from './lockout.service.js';
import { PasswordService } from './password.service.js';

/** How long one successful re-authentication unlocks sensitive actions for the session. */
export const STEP_UP_WINDOW_SECONDS = 300;

/** Returned by a {@link StepUpService.guard} callback when the change needs a fresh password. */
export const NEEDS_STEP_UP: unique symbol = Symbol('needs-step-up');

/**
 * "Sudo mode": granting sensitive permissions or resetting a colleague's
 * password needs the signed-in user's password again, so a session left open
 * on a shared counter PC cannot be used to take over accounts or plant a
 * backdoor account. Failed attempts consume the login lockout budget, so the
 * check is no password-guessing oracle for a stolen session.
 */
@Injectable()
export class StepUpService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly db: Database,
    private readonly passwords: PasswordService,
    private readonly lockout: LoginLockout,
    private readonly audit: AuditService,
  ) {}

  private key(principal: Principal): string {
    return `stepup:${principal.tenantId}:${principal.sessionId}`;
  }

  async isActive(principal: Principal): Promise<boolean> {
    return (await this.redis.exists(this.key(principal))) === 1;
  }

  /** Passes when the session re-authenticated recently, otherwise verifies `password`. */
  async require(
    principal: Principal,
    password: string | undefined,
    meta: ClientMeta,
  ): Promise<void> {
    if (await this.isActive(principal)) return;
    await this.confirm(principal, password, meta);
  }

  /** Always verifies `password`, even inside the window (approvals that must be typed each time). */
  async confirm(
    principal: Principal,
    password: string | undefined,
    meta: ClientMeta,
  ): Promise<void> {
    if (password === undefined) throw ApiError.forbidden('reauth_required');

    const retryAfter = await this.lockout.reserveAttempt(principal.tenantCode, principal.username);
    if (retryAfter > 0) throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });

    const ctx = contextOf(principal);
    const user = await this.db.withTenant(ctx, (trx) =>
      trx
        .selectFrom('users')
        .select(['password_hash', 'status'])
        .where('id', '=', principal.userId)
        .executeTakeFirst(),
    );
    const ok = await this.passwords.verify(
      user?.status === 'active' ? user.password_hash : null,
      password,
    );
    await this.db.withTenant(ctx, (trx) =>
      this.audit.record(trx, principal.tenantId, {
        action: ok ? 'auth.reauthenticated' : 'auth.reauth_failed',
        actorType: 'user',
        actorId: principal.userId,
        ip: meta.ip,
        requestId: meta.requestId,
      }),
    );
    if (!ok) throw ApiError.forbidden('reauth_required');

    await this.lockout.reset(principal.tenantCode, principal.username);
    await this.redis.set(this.key(principal), '1', 'EX', STEP_UP_WINDOW_SECONDS);
  }

  /**
   * Runs `change` and, when it reports {@link NEEDS_STEP_UP} (before writing
   * anything), re-authenticates and runs it again. The decision is taken
   * inside the change's own transaction, so it always reflects current data.
   */
  async guard<T>(
    principal: Principal,
    password: string | undefined,
    meta: ClientMeta,
    change: (steppedUp: boolean) => Promise<T | typeof NEEDS_STEP_UP>,
  ): Promise<T> {
    const first = await change(await this.isActive(principal));
    if (first !== NEEDS_STEP_UP) return first;
    await this.require(principal, password, meta);
    const second = await change(true);
    if (second === NEEDS_STEP_UP) throw ApiError.forbidden('reauth_required');
    return second;
  }
}
