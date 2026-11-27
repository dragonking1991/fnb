import { Inject, Injectable } from '@nestjs/common';
import { DEFAULT_IPV6_SUBNET_PREFIX, normalizeIp } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { ApiError } from '../../common/http/api-error.js';
import { sha256 } from '../../common/security/crypto.js';
import { REDIS } from '../../infra/redis/redis.js';

/** Unknown tokens a client may present per window before being blocked. */
export const QR_PROBE_MAX_MISSES = 20;
const WINDOW_SECONDS = 600;

/**
 * QR throttling is per table, so on its own it would let one client try many
 * tokens. Unknown tokens are counted per client (IPv6 per /64) instead:
 * guests only ever miss after staff rotate a code, probing scripts miss always.
 */
@Injectable()
export class QrProbeLimiter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  private key(ip: string): string {
    const client = normalizeIp(ip, DEFAULT_IPV6_SUBNET_PREFIX);
    return `qr:miss:${sha256(client).subarray(0, 12).toString('hex')}`;
  }

  async assertAllowed(ip: string): Promise<void> {
    const key = this.key(ip);
    const misses = Number((await this.redis.get(key)) ?? 0);
    if (misses >= QR_PROBE_MAX_MISSES) {
      const retryAfter = Math.max(1, await this.redis.ttl(key));
      throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });
    }
  }

  async registerMiss(ip: string): Promise<void> {
    const key = this.key(ip);
    const misses = await this.redis.incr(key);
    if (misses === 1) await this.redis.expire(key, WINDOW_SECONDS);
  }
}
