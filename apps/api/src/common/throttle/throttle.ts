import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;
import type { Redis } from 'ioredis';
import { sha256 } from '../security/crypto.js';

// Fixed-window counter + block key, atomically in one round trip.
const INCREMENT_SCRIPT = `
local hits_key = KEYS[1]
local block_key = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local block = tonumber(ARGV[3])
local block_ttl = redis.call('PTTL', block_key)
if block_ttl > 0 then
  local hits = tonumber(redis.call('GET', hits_key) or '0')
  return {hits, redis.call('PTTL', hits_key), 1, block_ttl}
end
local hits = redis.call('INCR', hits_key)
if hits == 1 then redis.call('PEXPIRE', hits_key, ttl) end
local hits_ttl = redis.call('PTTL', hits_key)
if hits > limit then
  redis.call('SET', block_key, '1', 'PX', block)
  return {hits, hits_ttl, 1, block}
end
return {hits, hits_ttl, 0, 0}
`;

/** Shared (multi-instance) throttling storage on Redis. */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const base = `throttle:${throttlerName}:${key}`;
    const [hits, hitsTtl, blocked, blockTtl] = (await this.redis.eval(
      INCREMENT_SCRIPT,
      2,
      `${base}:hits`,
      `${base}:block`,
      ttl,
      limit,
      blockDuration,
    )) as [number, number, number, number];
    return {
      totalHits: hits,
      timeToExpire: Math.max(0, Math.ceil(hitsTtl / 1000)),
      isBlocked: blocked === 1,
      timeToBlockExpire: Math.max(0, Math.ceil(blockTtl / 1000)),
    };
  }
}

/**
 * Buckets authenticated traffic per access token (many POS devices share one
 * shop NAT address) and anonymous traffic per client IP. Forged tokens only
 * buy an attacker cheap 401s: signature checks need no database round trip.
 *
 * Guests of different tables often share one address too (venue Wi-Fi,
 * carrier-grade NAT), so public QR traffic is bucketed per table *and* client;
 * `QrProbeLimiter` stops a client from spreading requests over many tokens.
 */
@Injectable()
export class FnbThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = req.headers as Record<string, string | undefined> | undefined;
    const auth = headers?.authorization;
    if (auth?.startsWith('Bearer ') && auth.length < 4096) {
      return `tok:${sha256(auth).subarray(0, 12).toString('hex')}`;
    }
    const ip = await super.getTracker(req);
    const qrToken = publicQrToken(req);
    if (qrToken) return `qr:${sha256(qrToken).subarray(0, 12).toString('hex')}:${ip}`;
    return `ip:${ip}`;
  }
}

function publicQrToken(req: Record<string, unknown>): string | null {
  const route = (req.routeOptions as { url?: string } | undefined)?.url;
  const token = (req.params as Record<string, unknown> | undefined)?.token;
  return route?.startsWith('/v1/public/qr/') && typeof token === 'string' ? token : null;
}
