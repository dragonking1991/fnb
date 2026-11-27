import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { REDIS } from '../../infra/redis/redis.js';
import { sha256 } from '../../common/security/crypto.js';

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

  async retryAfterSeconds(tenantCode: string, username: string): Promise<number> {
    const key = this.key(tenantCode, username);
    const failures = Number((await this.redis.get(key)) ?? 0);
    if (failures < this.config.LOGIN_MAX_FAILURES) return 0;
    return Math.max(1, await this.redis.ttl(key));
  }

  async registerFailure(tenantCode: string, username: string): Promise<void> {
    const key = this.key(tenantCode, username);
    const failures = await this.redis.incr(key);
    if (failures === 1 || failures === this.config.LOGIN_MAX_FAILURES) {
      await this.redis.expire(key, this.config.LOGIN_LOCKOUT_SECONDS);
    }
  }

  async reset(tenantCode: string, username: string): Promise<void> {
    await this.redis.del(this.key(tenantCode, username));
  }
}
