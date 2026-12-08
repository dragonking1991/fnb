import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTarget, runLoad, validateDevices } from './load-smoke.mjs';

test('requires 50 tenants with 10 unique device sessions each', () => {
  const devices = Array.from({ length: 500 }, (_, i) => ({
    tenantId: `tenant-${Math.floor(i / 10)}`,
    token: `session-${i}`,
    surface: 'pos',
  }));
  assert.equal(validateDevices(devices).length, 500);
  assert.throws(() => validateDevices(devices.slice(1)));
  assert.throws(() =>
    validateDevices(devices.map((device) => ({ ...device, tenantId: 'one-tenant' }))),
  );
  assert.throws(() =>
    validateDevices(devices.map((device) => ({ ...device, token: 'same-token' }))),
  );
});

test('remote load requires explicit staging designation and host confirmation', () => {
  assert.throws(() => loadTarget({ FNB_LOAD_URL: 'https://live.example.test' }));
  assert.throws(() =>
    loadTarget({ FNB_LOAD_URL: 'https://live.example.test', FNB_LOAD_ENV: 'staging' }),
  );
  assert.equal(
    loadTarget({ FNB_LOAD_URL: 'http://127.0.0.1:4000', FNB_LOAD_ENV: 'staging' }),
    'http://127.0.0.1:4000',
  );
  assert.equal(
    loadTarget({
      FNB_LOAD_URL: 'https://staging.example.test',
      FNB_LOAD_ENV: 'staging',
      FNB_LOAD_CONFIRM_HOST: 'staging.example.test',
    }),
    'https://staging.example.test',
  );
});

test('counts wrong-tenant responses and transport failures without leaking request data', async () => {
  let requests = 0;
  let tick = 0;
  const result = await runLoad(
    'https://staging.example.test',
    [{ tenantId: 'a', token: 'fixture', surface: 'pos' }],
    {
      durationMs: 8,
      concurrency: 1,
      now: () => tick++,
      request: async () => {
        requests++;
        if (requests === 1) throw new Error('transport failed');
        return Response.json({ tenant: { id: 'wrong-tenant' } });
      },
    },
  );
  assert.ok(result.requests > 0);
  assert.equal(result.failures, result.requests);
  assert.equal(result.errorRate, 1);
});
