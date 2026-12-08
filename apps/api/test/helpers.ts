import 'reflect-metadata';
import { randomBytes, randomInt } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { hash } from '@node-rs/argon2';
import pg from 'pg';
import { inject } from 'vitest';
import { createApp } from '../src/bootstrap.js';
import { loadConfig, type AppConfig } from '../src/config/config.js';
import { SecretBox, randomToken } from '../src/common/security/crypto.js';
import {
  provisionTenant,
  type ProvisionInput,
  type ProvisionResult,
} from '../src/infra/database/provision.js';
import { endpointSecretAad } from '../src/modules/payments/secrets.js';

export const PASSWORD = 'integration-Passw0rd!';
export const ENCRYPTION_KEY = randomBytes(32).toString('base64');
const WEB_BFF_LOGIN_SECRET = randomBytes(32).toString('base64url');

export function testConfig(): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: inject('appUrl'),
    DATABASE_POOL_MAX: '5',
    REDIS_URL: inject('redisUrl'),
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64url'),
    WEB_BFF_LOGIN_SECRET,
    SECRETS_ENCRYPTION_KEY: ENCRYPTION_KEY,
    CORS_ORIGINS: 'http://localhost:3000',
    TRUST_PROXY: 'false',
    PUBLIC_API_URL: 'https://api.fnb.test',
  });
}

export async function startApp(): Promise<NestFastifyApplication> {
  const app = await createApp(testConfig());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

export const pool = (url: string, max = 2) => new pg.Pool({ connectionString: url, max });

const unique = () => randomBytes(3).toString('hex');

export interface Shop extends ProvisionResult {
  readonly code: string;
  readonly webhookSecret: string;
  readonly accountNumber: string;
}

/** Two branches, five staff, a small menu, tables, payout account and SePay HMAC endpoint. */
export async function provisionShop(
  platform: pg.Pool,
  overrides: Partial<ProvisionInput> = {},
): Promise<Shop> {
  const code = `shop-${unique()}`;
  const webhookSecret = randomToken(32);
  const accountNumber = `01${randomInt(10 ** 8, 10 ** 9)}`;
  const result = await provisionTenant(
    platform,
    {
      code,
      name: `Shop ${code}`,
      plan: 'pro',
      branches: ['Main', 'Second'],
      users: [
        { username: 'owner', displayName: 'Owner', password: PASSWORD, role: 'owner' },
        {
          username: 'manager',
          displayName: 'Manager',
          password: PASSWORD,
          role: 'manager',
          branches: [0],
        },
        {
          username: 'cashier',
          displayName: 'Cashier',
          password: PASSWORD,
          role: 'cashier',
          branches: [0],
        },
        {
          username: 'waiter',
          displayName: 'Waiter',
          password: PASSWORD,
          role: 'waiter',
          branches: [0],
        },
        {
          username: 'kitchen',
          displayName: 'Kitchen',
          password: PASSWORD,
          role: 'kitchen',
          branches: [0],
        },
      ],
      modules: [{ key: 'qr_ordering', enabled: true }],
      menu: [
        {
          category: 'Coffee',
          products: [
            { name: 'Latte', priceVnd: 45_000 },
            { name: 'Espresso', priceVnd: 30_000 },
          ],
        },
      ],
      tables: [
        { branch: 0, area: 'Hall', names: ['T1', 'T2'] },
        { branch: 1, area: 'Patio', names: ['P1'] },
      ],
      bankAccount: { bankBin: '970436', accountNumber, accountName: 'SHOP TEST' },
      webhook: { provider: 'sepay', authScheme: 'sepay_hmac', secret: webhookSecret },
      ...overrides,
    },
    {
      hashPassword: (p) => hash(p, { memoryCost: 19_456, timeCost: 2, parallelism: 1 }),
      secretBox: new SecretBox(ENCRYPTION_KEY),
      secretAad: endpointSecretAad,
    },
  );
  return { ...result, code, webhookSecret, accountNumber };
}

/** A fresh client address per call keeps per-IP throttling out of unrelated tests. */
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export async function login(
  app: NestFastifyApplication,
  tenantCode: string,
  username: string,
  password = PASSWORD,
) {
  const res = await app.inject({
    method: 'POST',
    url: '/v1/auth/web-login',
    remoteAddress: randomIp(),
    headers: { 'x-fnb-web-login': WEB_BFF_LOGIN_SECRET },
    payload: { tenantCode, username, password },
  });
  return { status: res.statusCode, body: res.json<Record<string, string>>() };
}

export async function tokenFor(
  app: NestFastifyApplication,
  tenantCode: string,
  username: string,
): Promise<string> {
  const res = await login(app, tenantCode, username);
  if (res.status !== 200)
    throw new Error(`login failed for ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.accessToken!;
}

export function api(app: NestFastifyApplication, token?: string) {
  const headers = (extra: Record<string, string> = {}) => ({
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...extra,
  });
  return {
    get: (url: string) =>
      app.inject({ method: 'GET', url, headers: headers(), remoteAddress: randomIp() }),
    send: (
      method: 'POST' | 'PUT' | 'PATCH',
      url: string,
      payload: unknown,
      extra: Record<string, string> = {},
    ) =>
      app.inject({
        method,
        url,
        payload: payload as object,
        headers: headers(extra),
        remoteAddress: randomIp(),
      }),
  };
}

export const idempotencyKey = () => randomBytes(12).toString('hex');

/**
 * Work as the platform role in a tenant's context, committed. Tenant tables
 * force row-level security, so without the context even the table owner
 * silently reads and writes nothing — assert `rowCount` on writes.
 */
export async function inTenant<T>(
  platform: pg.Pool,
  tenantId: string,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await platform.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      "SELECT set_config('app.tenant_id', $1, true), set_config('app.all_branches', 'on', true)",
      [tenantId],
    );
    const result = await work(c);
    await c.query('COMMIT');
    return result;
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  } finally {
    c.release();
  }
}

/** One statement through {@link inTenant}. */
export const asTenant = <R extends pg.QueryResultRow>(
  platform: pg.Pool,
  tenantId: string,
  text: string,
  values: unknown[] = [],
): Promise<pg.QueryResult<R>> => inTenant(platform, tenantId, (c) => c.query<R>(text, values));
