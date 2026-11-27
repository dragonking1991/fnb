import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { Public } from '../../common/security/access.js';
import { Database } from '../../infra/database/database.js';
import { REDIS } from '../../infra/redis/redis.js';

@Controller('health')
// Probes come from the load balancer at a fixed rate.
@SkipThrottle({ default: true, ip: true })
export class HealthController {
  constructor(
    private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get('live')
  @Public()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Dependency check for the load balancer; reveals no details. */
  @Get('ready')
  @Public()
  async ready(): Promise<{ status: 'ok' }> {
    try {
      await Promise.all([this.db.ping(), this.redis.ping()]);
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
