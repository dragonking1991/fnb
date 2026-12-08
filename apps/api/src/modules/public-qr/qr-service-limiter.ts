import { Inject, Injectable } from '@nestjs/common';
import { QR_SERVICE_REQUEST_COOLDOWN_SECONDS, type PublicQrServiceRequest } from '@fnb/contracts';
import type { Redis } from 'ioredis';
import { ApiError } from '../../common/http/api-error.js';
import { sha256 } from '../../common/security/crypto.js';
import { REDIS } from '../../infra/redis/redis.js';

@Injectable()
export class QrServiceRequestLimiter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async claim(
    tenantId: string,
    scopeId: string,
    requestType: PublicQrServiceRequest['requestType'],
  ) {
    const scope = sha256(`${tenantId}:${scopeId}:${requestType}`).subarray(0, 16).toString('hex');
    const key = `qr:service:${scope}`;
    const accepted = await this.redis.set(
      key,
      '1',
      'EX',
      QR_SERVICE_REQUEST_COOLDOWN_SECONDS,
      'NX',
    );
    if (accepted === 'OK') return;

    const retryAfter = Math.max(1, await this.redis.ttl(key));
    throw new ApiError(429, 'rate_limited', { meta: { retryAfter } });
  }
}
