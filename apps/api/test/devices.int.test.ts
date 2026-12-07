import type { DeviceEnrollmentResult, DeviceView } from '@fnb/contracts';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  PASSWORD,
  api,
  asTenant,
  pool,
  provisionShop,
  randomIp,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let shop: Shop;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  shop = await provisionShop(platform);
});

afterAll(async () => {
  await app.close();
  await platform.end();
});

describe('device enrollment', () => {
  it('hashes one-time codes, binds login to an active device and revokes sessions immediately', async () => {
    const ownerToken = await tokenFor(app, shop.code, 'owner');
    const owner = api(app, ownerToken);
    const created = await owner.send('POST', '/v1/devices/enrollments', {
      branchId: shop.branchIds[0],
      name: 'Front counter',
      kind: 'pos',
    });
    expect(created.statusCode).toBe(201);
    const enrollment = created.json<{ deviceId: string; code: string; expiresAt: string }>();
    expect(enrollment.code).toMatch(/^\d{10}$/);
    expect(new Date(enrollment.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const stored = await asTenant<{ enrollment_code_hash: Buffer }>(
      platform,
      shop.tenantId,
      'SELECT enrollment_code_hash FROM devices WHERE id = $1',
      [enrollment.deviceId],
    );
    expect(stored.rows[0]!.enrollment_code_hash.toString('hex')).not.toBe(enrollment.code);

    const enroll = (tenantCode: string, code: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/devices/enroll',
        remoteAddress: randomIp(),
        payload: { tenantCode, code },
      });
    expect((await enroll(shop.code, '0000000000')).statusCode).toBe(401);
    const activated = await enroll(shop.code, enrollment.code);
    expect(activated.statusCode).toBe(200);
    const credentials = activated.json<DeviceEnrollmentResult>();
    expect(credentials).toMatchObject({
      deviceId: enrollment.deviceId,
      branchId: shop.branchIds[0],
      kind: 'pos',
    });
    expect(credentials.deviceSecret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await enroll(shop.code, enrollment.code)).statusCode).toBe(401);

    const unregisteredLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: randomIp(),
      payload: { tenantCode: shop.code, username: 'owner', password: PASSWORD },
    });
    expect(unregisteredLogin.statusCode).toBe(400);

    const untrustedWebLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/web-login',
      remoteAddress: randomIp(),
      headers: { 'x-fnb-web-login': 'incorrect' },
      payload: { tenantCode: shop.code, username: 'owner', password: PASSWORD },
    });
    expect(untrustedWebLogin.json()).toMatchObject({ code: 'invalid_credentials' });

    const missingSecret = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: randomIp(),
      payload: {
        tenantCode: shop.code,
        username: 'owner',
        password: PASSWORD,
        deviceId: enrollment.deviceId,
      },
    });
    expect(missingSecret.statusCode).toBe(400);

    const badLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: randomIp(),
      payload: {
        tenantCode: shop.code,
        username: 'owner',
        password: PASSWORD,
        deviceId: enrollment.deviceId,
        deviceSecret: 'A'.repeat(43),
      },
    });
    expect(badLogin.json()).toMatchObject({ code: 'invalid_credentials' });

    const goodLogin = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      remoteAddress: randomIp(),
      payload: {
        tenantCode: shop.code,
        username: 'owner',
        password: PASSWORD,
        deviceId: enrollment.deviceId,
        deviceSecret: credentials.deviceSecret,
      },
    });
    expect(goodLogin.statusCode).toBe(200);
    const tokens = goodLogin.json<{ accessToken: string; refreshToken: string }>();
    expect((await api(app, tokens.accessToken).get('/v1/auth/me')).statusCode).toBe(200);
    expect(
      (await api(app, tokens.accessToken).get('/v1/app-config?surface=pos')).json<{
        branches: { id: string }[];
      }>().branches,
    ).toMatchObject([{ id: shop.branchIds[0] }]);
    expect((await api(app, tokens.accessToken).get('/v1/app-config?surface=kds')).statusCode).toBe(
      403,
    );

    const list = await owner.get('/v1/devices');
    expect(list.json<DeviceView[]>()).toMatchObject([
      { id: enrollment.deviceId, name: 'Front counter', kind: 'pos', status: 'active' },
    ]);

    const revoked = await app.inject({
      method: 'DELETE',
      url: `/v1/devices/${enrollment.deviceId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      remoteAddress: randomIp(),
    });
    expect(revoked.statusCode).toBe(204);
    expect((await api(app, tokens.accessToken).get('/v1/auth/me')).statusCode).toBe(401);
    const refresh = await app.inject({
      method: 'POST',
      url: '/v1/auth/refresh',
      remoteAddress: randomIp(),
      payload: { refreshToken: tokens.refreshToken },
    });
    expect(refresh.json()).toMatchObject({ code: 'token_revoked' });
    expect((await owner.get('/v1/devices')).json<DeviceView[]>()[0]?.status).toBe('revoked');
  });

  it('limits device management to permissions and the caller’s branches', async () => {
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const waiter = api(app, await tokenFor(app, shop.code, 'waiter'));

    expect(
      (
        await manager.send('POST', '/v1/devices/enrollments', {
          branchId: shop.branchIds[1],
          name: 'Other branch',
          kind: 'pos',
        })
      ).json(),
    ).toMatchObject({ code: 'branch_forbidden' });
    expect((await waiter.get('/v1/devices')).statusCode).toBe(403);
    expect(
      (
        await owner.send('POST', '/v1/devices/enrollments', {
          branchId: shop.branchIds[0],
          name: 'Kitchen display',
          kind: 'kds',
        })
      ).statusCode,
    ).toBe(201);
  });

  it('rejects expired enrollment codes', async () => {
    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const created = await owner.send('POST', '/v1/devices/enrollments', {
      branchId: shop.branchIds[0],
      name: 'Expired device',
      kind: 'waiter',
    });
    const { deviceId, code } = created.json<{ deviceId: string; code: string }>();
    await asTenant(
      platform,
      shop.tenantId,
      "UPDATE devices SET enrollment_expires_at = now() - interval '1 second' WHERE id = $1",
      [deviceId],
    );
    const response = await app.inject({
      method: 'POST',
      url: '/v1/devices/enroll',
      remoteAddress: randomIp(),
      payload: { tenantCode: shop.code, code },
    });
    expect(response.json()).toMatchObject({ status: 401, code: 'invalid_enrollment' });
  });

  it('limits activation attempts across IP addresses for one tenant', async () => {
    const limitedShop = await provisionShop(platform);
    const attempts = await Promise.all(
      Array.from({ length: 61 }, () =>
        app.inject({
          method: 'POST',
          url: '/v1/devices/enroll',
          remoteAddress: randomIp(),
          payload: { tenantCode: limitedShop.code, code: '0000000000' },
        }),
      ),
    );
    expect(attempts.filter((attempt) => attempt.statusCode === 401)).toHaveLength(60);
    expect(attempts.filter((attempt) => attempt.statusCode === 429)).toHaveLength(1);
  });
});
