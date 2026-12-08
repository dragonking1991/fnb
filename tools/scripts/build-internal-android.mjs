import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function internalAndroidConfig(env) {
  const url = new URL(env.FNB_PUBLIC_API_URL);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  ) {
    throw new Error('FNB_PUBLIC_API_URL must be an HTTPS origin without credentials or a path');
  }
  for (const key of [
    'FNB_ANDROID_KEYSTORE',
    'FNB_ANDROID_STORE_PASSWORD',
    'FNB_ANDROID_KEY_ALIAS',
    'FNB_ANDROID_KEY_PASSWORD',
  ]) {
    if (!env[key]?.trim()) throw new Error(`Missing signing configuration: ${key}`);
  }
  if (!isAbsolute(env.FNB_ANDROID_KEYSTORE) || !statSync(env.FNB_ANDROID_KEYSTORE).isFile()) {
    throw new Error('FNB_ANDROID_KEYSTORE must be an absolute file path');
  }
  return {
    command: env.FLUTTER_BIN || 'flutter',
    args: ['build', 'appbundle', '--release', `--dart-define=API_URL=${url.origin}`],
    env: { ...env, ORG_GRADLE_PROJECT_fnbInternalRelease: 'true' },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const config = internalAndroidConfig(process.env);
    const result = spawnSync(config.command, config.args, {
      cwd: resolve(dirname(fileURLToPath(import.meta.url)), '../../apps/mobile'),
      env: config.env,
      stdio: 'inherit',
      timeout: 20 * 60 * 1000,
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Internal Android build failed');
    process.exitCode = 1;
  }
}
