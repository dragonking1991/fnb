import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AUDIT_PAGE_SIZE, type AuditPageView } from '@fnb/contracts';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { api, asTenant, pool, provisionShop, startApp, tokenFor, type Shop } from './helpers.js';

let app: NestFastifyApplication;
let platform: pg.Pool;
beforeAll(async () => {
  app = await startApp();
  platform = pool(inject('platformUrl'));
});
afterAll(async () => {
  await app.close();
  await platform.end();
});

/** `count` entries for one branch (or store-wide), oldest first, one second apart. */
async function seed(shop: Shop, branchId: string | null, action: string, count: number) {
  await asTenant(
    platform,
    shop.tenantId,
    `INSERT INTO audit_log (tenant_id, branch_id, actor_type, actor_id, action, data, created_at)
     SELECT $1, $2, 'user', $3, $4, jsonb_build_object('n', i),
            now() - interval '1 hour' + make_interval(secs => i)
       FROM generate_series(1, $5::int) AS i`,
    [shop.tenantId, branchId, shop.userIds.owner, action, count],
  );
}

describe('activity log', () => {
  it('scopes entries to the viewer branches and pages with a stable cursor', async () => {
    const shop = await provisionShop(platform);
    const [main, second] = shop.branchIds as [string, string];
    await seed(shop, main, 'menu.product_updated', AUDIT_PAGE_SIZE + 5);
    await seed(shop, second, 'table.created', 2);
    await seed(shop, null, 'settings.updated', 1);

    const owner = api(app, await tokenFor(app, shop.code, 'owner'));
    const manager = api(app, await tokenFor(app, shop.code, 'manager'));
    const cashier = api(app, await tokenFor(app, shop.code, 'cashier'));

    expect((await cashier.get('/v1/audit')).statusCode).toBe(403);
    expect((await manager.get(`/v1/audit?branchId=${second}`)).statusCode).toBe(403);
    expect((await owner.get('/v1/audit?domain=nope')).statusCode).toBe(400);

    const ownerSecond = (await owner.get(`/v1/audit?branchId=${second}`)).json<AuditPageView>();
    expect(ownerSecond.entries.map((e) => e.action)).toEqual(['table.created', 'table.created']);
    expect(ownerSecond.entries[0]!.branchName).toBe('Second');
    const ownerSettings = (await owner.get('/v1/audit?domain=settings')).json<AuditPageView>();
    expect(ownerSettings.entries.some((e) => e.branchId === null)).toBe(true);

    // Manager works on branch 0 only: no store-wide rows, nothing from Second.
    const seen: string[] = [];
    let before: string | null = null;
    let pages = 0;
    do {
      const url: string = `/v1/audit?domain=menu${before ? `&before=${before}` : ''}`;
      const res = await manager.get(url);
      expect(res.statusCode, res.body).toBe(200);
      const page = res.json<AuditPageView>();
      for (const entry of page.entries) {
        expect(entry.branchId).toBe(main);
        expect(entry.actorName).toBeTruthy();
        seen.push(entry.id);
      }
      before = page.nextBefore;
      pages += 1;
    } while (before && pages < 5);
    expect(pages).toBe(2);
    expect(new Set(seen).size).toBe(AUDIT_PAGE_SIZE + 5);
    const unscoped = (await manager.get('/v1/audit')).json<AuditPageView>();
    expect(unscoped.entries.every((e) => e.branchId === main)).toBe(true);

    const ownerId = shop.userIds.owner!;
    const byActor = (
      await owner.get(`/v1/audit?branchId=${second}&actorId=${ownerId}`)
    ).json<AuditPageView>();
    expect(byActor.entries).toHaveLength(2);
  });
});
