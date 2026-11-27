import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Redis } from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';
import type { AppConfig } from '../../config/config.js';
import { createRedis } from '../../infra/redis/redis.js';

/**
 * Socket.IO server hardening + Redis pub/sub fan-out across API instances.
 * Websocket transport only (no long-polling): works behind load balancers
 * without sticky sessions and removes the polling CSRF surface.
 */
export class RedisIoAdapter extends IoAdapter {
  private pub: Redis | undefined;
  private sub: Redis | undefined;

  constructor(
    app: INestApplicationContext,
    private readonly config: AppConfig,
  ) {
    super(app, { maxConcurrentMessages: 4, maxWaitingMessages: 16 });
  }

  async connect(): Promise<void> {
    // No auto-pipelining: the adapter's fire-and-forget (un)subscribe calls
    // must reach Redis before QUIT during shutdown.
    this.pub = createRedis(this.config.REDIS_URL, 'fnb-io-pub', { autoPipelining: false });
    this.sub = this.pub.duplicate({ connectionName: 'fnb-io-sub' });
    await Promise.all([
      new Promise<void>((resolve) =>
        this.pub?.status === 'ready' ? resolve() : this.pub?.once('ready', resolve),
      ),
      new Promise<void>((resolve) =>
        this.sub?.status === 'ready' ? resolve() : this.sub?.once('ready', resolve),
      ),
    ]);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      path: '/realtime',
      serveClient: false,
      transports: ['websocket'],
      maxHttpBufferSize: 16 * 1024,
      pingInterval: 25_000,
      pingTimeout: 20_000,
      connectTimeout: 10_000,
      cors: { origin: this.config.CORS_ORIGINS, credentials: false },
      allowRequest: (req, callback) => {
        // Browsers must come from an allowed origin; native apps send none.
        const origin = req.headers.origin;
        callback(null, origin === undefined || this.config.CORS_ORIGINS.includes(origin));
      },
    } as ServerOptions);
    if (this.pub && this.sub) server.adapter(createAdapter(this.pub, this.sub, { key: 'fnb-io' }));
    else this.logger.warn('Socket.IO running without the Redis adapter (single instance only)');
    return server;
  }

  override async dispose(): Promise<void> {
    await super.dispose();
    await Promise.allSettled([this.pub?.quit(), this.sub?.quit()]);
  }
}
