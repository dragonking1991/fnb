import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./build-android-ci.sh', import.meta.url));

function run(scenario) {
  const dir = mkdtempSync(join(tmpdir(), 'fnb-gradle-retry-'));
  try {
    writeFileSync(join(dir, 'count'), '0');
    writeFileSync(join(dir, 'waits'), '');
    writeFileSync(
      join(dir, 'flutter'),
      `#!/usr/bin/env bash
count=$(cat "$TEST_DIR/count")
count=$((count + 1))
echo "$count" > "$TEST_DIR/count"
if [[ "$*" != "build apk --release --split-per-abi" ]]; then exit 90; fi
if [[ "$TEST_SCENARIO" == "success" ]] || [[ "$TEST_SCENARIO" == "recovers" && "$count" -gt 1 ]]; then exit 0; fi
if [[ "$TEST_SCENARIO" == "compile" ]]; then
  echo "Compilation failed at line 429"
else
  echo "Could not GET https://repo.maven.apache.org/example.pom. Received status code 429: Too Many Requests"
fi
exit 42
`,
      { mode: 0o700 },
    );
    writeFileSync(
      join(dir, 'sleep'),
      `#!/usr/bin/env bash
echo "$1" >> "$TEST_DIR/waits"
`,
      { mode: 0o700 },
    );
    const result = spawnSync('bash', [script], {
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        TEST_DIR: dir,
        TEST_SCENARIO: scenario,
      },
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.ifError(result.error);
    return {
      status: result.status,
      count: Number(readFileSync(join(dir, 'count'), 'utf8')),
      waits: readFileSync(join(dir, 'waits'), 'utf8').trim(),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a successful Android build runs once without waiting', () => {
  assert.deepEqual(run('success'), { status: 0, count: 1, waits: '' });
});

test('a Maven 429 is retried with backoff and may recover', () => {
  assert.deepEqual(run('recovers'), { status: 0, count: 2, waits: '30' });
});

test('compilation errors are not retried, even when diagnostics contain 429', () => {
  assert.deepEqual(run('compile'), { status: 42, count: 1, waits: '' });
});

test('persistent download failures stop after three attempts and remain failures', () => {
  assert.deepEqual(run('exhausted'), { status: 42, count: 3, waits: '30\n60' });
});
