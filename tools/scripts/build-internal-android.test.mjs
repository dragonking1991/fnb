import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { internalAndroidConfig } from './build-internal-android.mjs';

test('internal builds require a keystore, all signing inputs and an HTTPS API origin', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fnb-internal-signing-'));
  try {
    const key = join(dir, 'test.jks');
    writeFileSync(key, 'test fixture, not a signing key');
    const env = {
      FNB_PUBLIC_API_URL: 'https://staging.example.test',
      FNB_ANDROID_KEYSTORE: key,
      FNB_ANDROID_STORE_PASSWORD: 'fixture-only',
      FNB_ANDROID_KEY_ALIAS: 'fixture-only',
      FNB_ANDROID_KEY_PASSWORD: 'fixture-only',
    };
    const config = internalAndroidConfig(env);
    assert.deepEqual(config.args, [
      'build',
      'appbundle',
      '--release',
      '--dart-define=API_URL=https://staging.example.test',
    ]);
    assert.equal(config.env.ORG_GRADLE_PROJECT_fnbInternalRelease, 'true');
    assert.equal(
      config.args.some((arg) => arg.includes('fixture-only')),
      false,
    );
    for (const name of Object.keys(env)) {
      assert.throws(() => internalAndroidConfig({ ...env, [name]: '' }));
    }
    for (const url of [
      'http://staging.test',
      'https://user:pass@staging.test',
      'https://staging.test/path',
      'https://staging.test/?key=x',
    ]) {
      assert.throws(() => internalAndroidConfig({ ...env, FNB_PUBLIC_API_URL: url }));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
