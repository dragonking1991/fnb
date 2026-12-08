import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

export function validateDevices(value) {
  if (!Array.isArray(value) || value.length !== 500)
    throw new Error('Exactly 500 staging device sessions are required');
  const tenants = new Map();
  const tokens = new Set();
  for (const device of value) {
    if (
      !device ||
      typeof device.tenantId !== 'string' ||
      typeof device.token !== 'string' ||
      !device.tenantId ||
      !/^[A-Za-z0-9._~-]+$/.test(device.token) ||
      !['pos', 'waiter', 'kds', 'owner'].includes(device.surface)
    ) {
      throw new Error('Invalid staging device fixture');
    }
    if (tokens.has(device.token)) throw new Error('Each device needs a distinct session token');
    tokens.add(device.token);
    tenants.set(device.tenantId, (tenants.get(device.tenantId) ?? 0) + 1);
  }
  if (tenants.size !== 50 || [...tenants.values()].some((count) => count !== 10)) {
    throw new Error('Require 50 tenants with 10 device sessions each');
  }
  return value;
}

export function loadTarget(env) {
  const url = new URL(env.FNB_LOAD_URL);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Load target must be an HTTP(S) origin');
  if (env.FNB_LOAD_ENV !== 'staging')
    throw new Error('Only explicitly designated staging environments are allowed');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!local && (url.protocol !== 'https:' || env.FNB_LOAD_CONFIRM_HOST !== url.hostname)) {
    throw new Error(
      'Remote staging needs HTTPS and FNB_LOAD_CONFIRM_HOST matching the target host',
    );
  }
  return url.origin;
}

export async function runLoad(
  origin,
  devices,
  { durationMs = 60_000, concurrency = 20, request = fetch, now = () => performance.now() } = {},
) {
  if (
    !Number.isInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 500 ||
    !Number.isInteger(durationMs) ||
    durationMs < 1 ||
    durationMs > 300_000
  )
    throw new Error('Invalid load bounds');
  const end = now() + durationMs;
  const latencies = [];
  let index = 0;
  let failures = 0;
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (now() < end) {
        const device = devices[index++ % devices.length];
        const start = now();
        try {
          const response = await request(`${origin}/v1/app-config?surface=${device.surface}`, {
            headers: { authorization: `Bearer ${device.token}` },
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
          });
          if (!response.ok) {
            failures++;
            await response.body?.cancel();
          } else {
            const json = await response.json();
            if (json?.tenant?.id !== device.tenantId) failures++;
          }
        } catch {
          // Never log tokens, response bodies or transport errors containing request details.
          failures++;
        }
        latencies.push(now() - start);
        await new Promise((done) => setTimeout(done, 10));
      }
    }),
  );
  latencies.sort((a, b) => a - b);
  return {
    requests: latencies.length,
    devicesVisited: Math.min(index, devices.length),
    failures,
    errorRate: failures / latencies.length,
    p95Ms: latencies[Math.max(0, Math.ceil(latencies.length * 0.95) - 1)],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const origin = loadTarget(process.env);
    const file = process.env.FNB_LOAD_FIXTURES;
    if (!file || (statSync(file).mode & 0o077) !== 0)
      throw new Error('FNB_LOAD_FIXTURES must name an owner-only file (chmod 600)');
    const devices = validateDevices(JSON.parse(readFileSync(file, 'utf8')));
    const result = await runLoad(origin, devices);
    console.log(JSON.stringify(result));
    if (
      result.devicesVisited !== 500 ||
      !result.requests ||
      result.errorRate > 0.01 ||
      result.p95Ms > 1000
    )
      process.exitCode = 1;
  } catch {
    console.error(
      'Load smoke failed: check staging target, private fixtures and session validity. No request details were logged.',
    );
    process.exitCode = 1;
  }
}
