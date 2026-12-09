import 'reflect-metadata';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { MODULE_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { FEATURE_MODULES } from '../../app.module.js';
import { ACCESS_RULE, type AccessRule } from './access.js';

type Ctor = abstract new (...args: never[]) => unknown;

function controllers(): Ctor[] {
  return FEATURE_MODULES.flatMap(
    (m) => (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, m) as Ctor[] | undefined) ?? [],
  );
}

function routes() {
  return controllers().flatMap((controller) => {
    const proto = controller.prototype as Record<string, unknown>;
    return Object.getOwnPropertyNames(proto)
      .filter((name) => name !== 'constructor' && typeof proto[name] === 'function')
      .map((name) => proto[name] as object)
      .filter((handler) => Reflect.getMetadata(PATH_METADATA, handler) !== undefined)
      .map((handler) => ({
        id: `${controller.name}.${(handler as { name: string }).name}`,
        method: Reflect.getMetadata(METHOD_METADATA, handler) as number,
        rule: (Reflect.getMetadata(ACCESS_RULE, handler) ??
          Reflect.getMetadata(ACCESS_RULE, controller)) as AccessRule | undefined,
      }));
  });
}

/** Routes that may be called without a session; anything new here needs a security review. */
const PUBLIC_ROUTES = new Set([
  'HealthController.live',
  'HealthController.ready',
  'AuthController.login',
  'AuthController.refresh',
  'AuthController.webLogin',
  'DevicesController.enroll',
  'WebhooksController.receive',
  'MomoWebhookController.ipn',
  'PublicQrController.menu',
  'PublicQrController.order',
  'PublicQrController.serviceRequest',
  'PublicQrController.live',
  'PublicQrController.voiceDraft',
  'PublicBookingController.info',
  'PublicBookingController.slots',
  'PublicBookingController.book',
  'PublicQuotesController.info',
  'PublicQuotesController.accept',
]);

describe('route access rules', () => {
  const all = routes();

  it('discovers the API routes', () => {
    expect(all.length).toBeGreaterThan(10);
  });

  it('declares an access rule on every route (the guard fails closed otherwise)', () => {
    expect(all.filter((r) => !r.rule).map((r) => r.id)).toEqual([]);
  });

  it('keeps the public surface to the reviewed allowlist', () => {
    const publicRoutes = all.filter((r) => r.rule?.kind === 'public').map((r) => r.id);
    expect(new Set(publicRoutes)).toEqual(PUBLIC_ROUTES);
  });
});
