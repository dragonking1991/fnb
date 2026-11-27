import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { Redis } from 'ioredis';
import type { TestProject } from 'vitest/node';
import { migrate } from '../src/infra/database/migrator.js';

declare module 'vitest' {
  export interface ProvidedContext {
    appUrl: string;
    platformUrl: string;
    ownerUrl: string;
    redisUrl: string;
  }
}

function withDatabase(
  url: string,
  database: string,
  user?: { name: string; password: string },
): string {
  const u = new URL(url);
  u.pathname = `/${database}`;
  if (user) {
    u.username = user.name;
    u.password = user.password;
  }
  return u.toString();
}

/** Creates a throwaway database, migrates it, and drops it after the run. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const envFile = join(import.meta.dirname, '..', '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
  const appPassword = process.env.TEST_APP_PASSWORD;
  const platformPassword = process.env.TEST_PLATFORM_PASSWORD;
  const redisUrl = process.env.TEST_REDIS_URL;
  if (!adminUrl || !appPassword || !platformPassword || !redisUrl) {
    throw new Error(
      'Integration tests need TEST_* variables: run `pnpm setup:env && pnpm infra:up`',
    );
  }

  const database = `fnb_test_${randomBytes(4).toString('hex')}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();

  const ownerUrl = withDatabase(adminUrl, database);
  await migrate(ownerUrl, () => undefined);

  const redis = new Redis(redisUrl);
  await redis.flushdb();
  await redis.quit();

  project.provide('ownerUrl', ownerUrl);
  project.provide(
    'appUrl',
    withDatabase(adminUrl, database, { name: 'fnb_app', password: appPassword }),
  );
  project.provide(
    'platformUrl',
    withDatabase(adminUrl, database, { name: 'fnb_platform', password: platformPassword }),
  );
  project.provide('redisUrl', redisUrl);

  return async () => {
    const client = new pg.Client({ connectionString: adminUrl });
    await client.connect();
    await client.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
    await client.end();
  };
}
