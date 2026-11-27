import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { REDIS } from '../../infra/redis/redis.js';
import { sha256 } from '../../common/security/crypto.js';

// Counts the attempt BEFORE the password is checked, in one atomic step, so a
// burst of parallel guesses cannot all read "not locked yet" and slip through.
// Returns 0 when the attempt may proceed, otherwise the seconds until unlock.
const RESERVE_ATTEMPT = `
local attempts = redis.call('INCR', KEYS[1])
local max = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
if attempts == 1 or attempts == max or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], window)
end
if attempts > max then
  return math.max(redis.call('TTL', KEYS[1]), 1)
end
return 0
`;

/**
 * Per-account brute-force protection (complements per-IP throttling, which a
 * botnet or a shop's shared NAT address would defeat on its own).
 */
@Injectable()
export class LoginLockout {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private key(tenantCode: string, username: string): string {
    // Hashed so Redis never stores usernames in clear text.
    return `auth:fail:${sha256(`${tenantCode}\u0000${username}`).subarray(0, 16).toString('hex')}`;
  }

  /** Reserves one attempt; a successful sign-in calls {@link reset}. */
  async reserveAttempt(tenantCode: string, username: string): Promise<number> {
    const retryAfter = await this.redis.eval(
      RESERVE_ATTEMPT,
      1,
      this.key(tenantCode, username),
      this.config.LOGIN_MAX_FAILURES,
      this.config.LOGIN_LOCKOUT_SECONDS,
    );
    return Number(retryAfter);
  }

  async reset(tenantCode: string, username: string): Promise<void> {
    await this.redis.del(this.key(tenantCode, username));
  }
}
