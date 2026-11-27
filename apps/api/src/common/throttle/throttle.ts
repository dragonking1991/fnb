import { type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  DEFAULT_IPV6_SUBNET_PREFIX,
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  normalizeIp,
  type ThrottlerModuleOptions,
  type ThrottlerOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { TokenService } from '../../modules/auth/token.service.js';
import { ACCESS_RULE, type AccessRule } from '../security/access.js';
import { sha256 } from '../security/crypto.js';

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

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
 * Coarse per-client ceiling across ALL routes (the `default` throttler is per
 * route). Generous on purpose: a busy shop's devices share one NAT address.
 */
export const GLOBAL_IP_THROTTLER: ThrottlerOptions = {
  name: 'ip',
  ttl: 60_000,
  limit: 3_000,
  getTracker: (req: Record<string, unknown>) =>
    normalizeIp(String(req.ip), DEFAULT_IPV6_SUBNET_PREFIX),
  generateKey: (_context: ExecutionContext, tracker: string, name: string) => `${name}:${tracker}`,
};

/**
 * Picks the `default` bucket from the route's access rule, never from headers
 * alone (a made-up `Authorization` header must not buy a fresh bucket):
 * - authenticated routes: one bucket per session, only once the access token's
 *   signature has been verified (many POS devices share one shop NAT address);
 * - public routes and unverifiable tokens: the client IP (IPv6 per /64);
 * - public QR routes: per table *and* client, because guests of different
 *   tables often share an address (venue Wi-Fi, carrier-grade NAT);
 *   `QrProbeLimiter` stops one client from spreading requests over many tokens.
 */
@Injectable()
export class FnbThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly tokens: TokenService,
  ) {
    super(options, storage, reflector);
  }

  protected override async getTracker(
    req: Record<string, unknown>,
    context?: ExecutionContext,
  ): Promise<string> {
    const ip = await super.getTracker(req);
    const rule = context
      ? this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, [
          context.getHandler(),
          context.getClass(),
        ])
      : undefined;
    if (rule && rule.kind !== 'public') {
      const sessionId = await this.verifiedSessionId(req);
      if (sessionId) return `sid:${sessionId}`;
    }
    const qrToken = rule?.kind === 'public' ? publicQrToken(req) : null;
    if (qrToken) return `qr:${sha256(qrToken).subarray(0, 12).toString('hex')}:${ip}`;
    return `ip:${ip}`;
  }

  /** Session of a correctly signed, unexpired access token (no database round trip). */
  private async verifiedSessionId(req: Record<string, unknown>): Promise<string | null> {
    const auth = (req.headers as Record<string, string | undefined> | undefined)?.authorization;
    if (!auth?.startsWith('Bearer ') || auth.length > 4096) return null;
    try {
      return (await this.tokens.verifyAccess(auth.slice('Bearer '.length))).sessionId;
    } catch {
      return null;
    }
  }
}

function publicQrToken(req: Record<string, unknown>): string | null {
  const route = (req.routeOptions as { url?: string } | undefined)?.url;
  const token = (req.params as Record<string, unknown> | undefined)?.token;
  return route?.startsWith('/v1/public/qr/') && typeof token === 'string' ? token : null;
}
