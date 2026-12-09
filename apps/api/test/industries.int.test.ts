import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import type { IndustryChangePreview, IndustrySettingsView } from '@fnb/contracts';
import {
  PASSWORD,
  api,
  asTenant,
  pool,
  provisionShop,
  startApp,
  tokenFor,
  type Shop,
} from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
let ownerDb: pg.Pool;
let shop: Shop;
let token: string;

beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
  ownerDb = pool(inject('ownerUrl'));
});

beforeEach(async () => {
  shop = await provisionShop(platform);
  token = await tokenFor(app, shop.code, 'owner');
});

afterAll(async () => {
  await app.close();
  await platform.end();
  await ownerDb.end();
});

const settings = async () =>
  (await api(app, token).get('/v1/settings/industries')).json<IndustrySettingsView>();
const preview = (industryKey: string) =>
  api(app, token).send('POST', '/v1/settings/industry/preview', { industryKey });
const change = (body: unknown) => api(app, token).send('PUT', '/v1/settings/industry', body);

async function customizeModules() {
  expect(
    (
      await api(app, token).send('PATCH', '/v1/settings/modules/qr_ordering', {
        enabled: false,
        settings: { maxItemsPerOrder: 8 },
        sortOrder: 29,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await api(app, token).send('PATCH', '/v1/settings/modules/tables', {
        enabled: false,
      })
    ).statusCode,
  ).toBe(200);
}

describe('industry settings', () => {
  it('requires owner-level permission and offers code-ready presets without bypassing step-up', async () => {
    const manager = await tokenFor(app, shop.code, 'manager');
    expect((await api(app).get('/v1/settings/industries')).statusCode).toBe(401);
    expect((await api(app, manager).get('/v1/settings/industries')).statusCode).toBe(403);
    for (const [method, path, body] of [
      ['POST', '/v1/settings/industry/preview', { industryKey: 'fnb' }],
      ['PUT', '/v1/settings/industry', { industryKey: 'fnb', configVersion: '1' }],
    ] as const) {
      expect((await api(app, manager).send(method, path, body)).statusCode).toBe(403);
    }
    const current = await settings();
    expect(current.industryKey).toBe('fnb');
    expect(
      current.industries
        .filter((industry) => industry.availability === 'available')
        .map((industry) => industry.key),
    ).toEqual(['fnb', 'spa', 'clinic', 'fitness', 'services']);
    expect((await preview('no-such-industry')).statusCode).toBe(400);
    const planned = (await preview('clinic')).json<IndustryChangePreview>();
    expect(planned.available).toBe(true);
    expect(planned.modulesToEnable).toContain('patient_records');
    expect(
      (await change({ industryKey: 'clinic', configVersion: current.configVersion })).json(),
    ).toMatchObject({ code: 'reauth_required' });
    expect(await settings()).toEqual(current);
  });
  it('provisions each non-FnB preset with usable module dependencies and neutral navigation', async () => {
    for (const industryKey of ['spa', 'clinic', 'fitness', 'services'] as const) {
      const tenant = await provisionShop(platform, { industryKey, modules: undefined });
      const owner = api(app, await tokenFor(app, tenant.code, 'owner'));
      const config = (await owner.get('/v1/app-config?surface=admin')).json<{
        modules: { key: string }[];
        nav: { route: string }[];
      }>();
      expect(config.modules.some((m) => m.key === 'customers')).toBe(true);
      expect(
        config.nav.some(
          (m) => m.route === '/menu' || m.route === '/orders' || m.route === '/tables',
        ),
      ).toBe(false);
      const vertical = {
        spa: 'treatment-packages',
        clinic: 'recalls',
        fitness: 'memberships',
        services: 'quotes',
      }[industryKey];
      const response = await owner.get(`/v1/branches/${tenant.branchIds[0]}/${vertical}`);
      expect(response.statusCode, response.body).toBe(200);
    }
  });

  it('does not reset module customizations or bump config on an unchanged selection', async () => {
    await customizeModules();
    const before = await settings();
    const response = await change({ industryKey: 'fnb', configVersion: before.configVersion });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      configVersion: before.configVersion,
      modulesToEnable: [],
      modulesToDisable: [],
    });
    expect(await settings()).toEqual(before);
    expect((await api(app, token).get('/v1/settings/modules')).json()).toContainEqual(
      expect.objectContaining({
        key: 'qr_ordering',
        enabled: false,
        settings: expect.objectContaining({ maxItemsPerOrder: 8 }),
        sortOrder: 29,
      }),
    );
  });

  it('requires step-up and preserves tenant data, text overrides and module settings', async () => {
    await customizeModules();
    // Exercise recovery from a stored preset without changing its module customizations.
    const restored = await asTenant(
      platform,
      shop.tenantId,
      'UPDATE tenants SET industry_key = $1 WHERE id = $2',
      ['spa', shop.tenantId],
    );
    expect(restored.rowCount).toBe(1);
    expect(
      (await api(app, token).get('/v1/settings/texts?locale=en&q=terms.resource')).json(),
    ).toContainEqual(
      expect.objectContaining({
        key: 'terms.resource',
        defaultValue: 'Treatment bed',
      }),
    );
    await api(app, token).send('PUT', '/v1/settings/texts', {
      locale: 'en',
      entries: [{ key: 'terms.client', value: 'Our guests' }],
    });

    const before = await settings();
    const body = { industryKey: 'fnb', configVersion: before.configVersion };
    const projected = (await preview('fnb')).json<IndustryChangePreview>();
    expect(projected.available).toBe(true);
    expect(projected.modulesToEnable).toContain('tables');
    expect(projected.terminologyChanges).not.toContainEqual(
      expect.objectContaining({ locale: 'en', key: 'terms.client' }),
    );
    expect((await change(body)).json()).toMatchObject({ code: 'reauth_required' });
    expect((await change({ ...body, currentPassword: 'incorrect' })).json()).toMatchObject({
      code: 'reauth_required',
    });
    expect((await settings()).industryKey).toBe('spa');
    const counts = async () =>
      (
        await asTenant(
          ownerDb,
          shop.tenantId,
          `SELECT (SELECT count(*) FROM products WHERE tenant_id = $1) AS products,
                (SELECT count(*) FROM dining_tables WHERE tenant_id = $1) AS tables,
                (SELECT count(*) FROM roles WHERE tenant_id = $1) AS roles,
                (SELECT count(*) FROM users WHERE tenant_id = $1) AS users`,
          [shop.tenantId],
        )
      ).rows[0];
    const preserved = await counts();
    const res = await change({ ...body, currentPassword: PASSWORD });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      industryKey: 'fnb',
      previousIndustryKey: 'spa',
      configVersion: String(Number(before.configVersion) + 1),
      modulesToEnable: projected.modulesToEnable,
    });
    expect(await counts()).toEqual(preserved);
    expect((await api(app, token).get('/v1/app-config?surface=admin')).json()).toMatchObject({
      tenant: { industryKey: 'fnb' },
      textOverrides: { en: { 'terms.client': 'Our guests' } },
    });
    expect((await api(app, token).get('/v1/settings/modules')).json()).toContainEqual(
      expect.objectContaining({
        key: 'qr_ordering',
        enabled: false,
        settings: expect.objectContaining({ maxItemsPerOrder: 8 }),
        sortOrder: 29,
      }),
    );
    const audit = await asTenant(
      ownerDb,
      shop.tenantId,
      "SELECT data FROM audit_log WHERE tenant_id = $1 AND action = 'settings.industry_changed'",
      [shop.tenantId],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]!.data).toMatchObject({ from: 'spa', to: 'fnb' });
    expect(JSON.stringify(audit.rows)).not.toContain(PASSWORD);
    expect((await change({ ...body, currentPassword: PASSWORD })).json()).toMatchObject({
      code: 'stale_version',
    });
  });

  it('serializes competing preset changes and rejects an out-of-date preview', async () => {
    await asTenant(platform, shop.tenantId, 'UPDATE tenants SET industry_key = $1 WHERE id = $2', [
      'spa',
      shop.tenantId,
    ]);
    const before = await settings();
    const body = {
      industryKey: 'fnb',
      configVersion: before.configVersion,
      currentPassword: PASSWORD,
    };
    const results = await Promise.all([change(body), change(body)]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([200, 409]);
    expect(results.find((result) => result.statusCode === 409)?.json()).toMatchObject({
      code: 'stale_version',
    });
    const events = await asTenant(
      ownerDb,
      shop.tenantId,
      "SELECT count(*)::int AS n FROM audit_log WHERE tenant_id = $1 AND action = 'settings.industry_changed'",
      [shop.tenantId],
    );
    expect(events.rows[0]!.n).toBe(1);
  });

  it('isolates another tenant configuration during preset preview', async () => {
    const other = await provisionShop(platform);
    const otherToken = await tokenFor(app, other.code, 'owner');
    const current = (await api(app, otherToken).get('/v1/settings/industries')).json();
    const before = await settings();
    expect(
      (
        await api(app, otherToken).send('POST', '/v1/settings/industry/preview', {
          industryKey: 'spa',
        })
      ).json(),
    ).toMatchObject({ previousIndustryKey: 'fnb', available: true });
    expect(await settings()).toEqual(before);
    expect((await api(app, otherToken).get('/v1/settings/industries')).json()).toEqual(current);
  });
});
