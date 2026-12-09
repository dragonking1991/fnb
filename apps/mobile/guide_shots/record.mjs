// Records the API responses the screenshot harness asked for but did not have
// (`<SHOTS>/fixtures/<profile>.missing`) from a local API running the demo seed.
//   SEED_PASSWORD='…' node guide_shots/record.mjs   (run from apps/mobile)
// Development only: it signs in with the web BFF secret from apps/api/.env.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const shots = process.env.SHOTS ?? '/tmp/fnb-shots';
const api = process.env.API_URL ?? 'http://127.0.0.1:4000';
const password = process.env.SEED_PASSWORD;
if (!password) throw new Error('Set SEED_PASSWORD to the demo seed password.');
const env = readFileSync(new URL('../../api/.env', import.meta.url), 'utf8');
const secret = env.match(/^WEB_BFF_LOGIN_SECRET=(.*)$/m)?.[1];
if (!secret) throw new Error('WEB_BFF_LOGIN_SECRET is missing from apps/api/.env.');

const profiles = {
  'fnb-owner': ['demo-fnb', 'owner'],
  'fnb-staff': ['demo-fnb', 'staff'],
  'spa-owner': ['demo-spa', 'owner'],
  'clinic-owner': ['demo-clinic', 'owner'],
  'fitness-owner': ['demo-fitness', 'owner'],
  'services-owner': ['demo-services', 'owner'],
};

async function login(tenantCode, username) {
  const response = await fetch(`${api}/v1/auth/web-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-fnb-web-login': secret },
    body: JSON.stringify({ tenantCode, username, password }),
  });
  if (!response.ok) throw new Error(`login ${tenantCode}/${username} → ${response.status}`);
  return (await response.json()).accessToken;
}

const dir = `${shots}/fixtures`;
let total = 0;
for (const file of readdirSync(dir).filter((name) => name.endsWith('.missing'))) {
  const profile = file.replace('.missing', '');
  const who = profiles[profile];
  if (!who) throw new Error(`Unknown profile ${profile}`);
  const keys = [...new Set(readFileSync(`${dir}/${file}`, 'utf8').split('\n').filter(Boolean))];
  const fixturePath = `${dir}/${profile}.json`;
  const data = existsSync(fixturePath) ? JSON.parse(readFileSync(fixturePath, 'utf8')) : {};
  const token = await login(...who);
  for (const key of keys) {
    const [method, path] = key.split(' ');
    if (method !== 'GET') {
      console.log('skip', profile, key);
      continue;
    }
    const response = await fetch(api + path, { headers: { authorization: `Bearer ${token}` } });
    const text = await response.text();
    data[key] = { status: response.status, body: text ? JSON.parse(text) : null };
    total++;
    console.log(profile, response.status, key);
  }
  writeFileSync(fixturePath, JSON.stringify(data, null, 1));
  rmSync(`${dir}/${file}`);
}
console.log('recorded', total);
