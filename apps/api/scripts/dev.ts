// Dev loop without extra tooling: tsc in watch mode + node --watch on output.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const tsc = spawn(
  'pnpm',
  ['exec', 'tsc', '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'],
  {
    cwd: root,
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);

let server: ReturnType<typeof spawn> | undefined;
tsc.stdout.on('data', (chunk: Buffer) => {
  process.stdout.write(chunk);
  if (
    !server &&
    /Found 0 errors/.test(chunk.toString()) &&
    existsSync(join(root, 'dist/main.js'))
  ) {
    server = spawn('node', ['--env-file-if-exists=.env', '--watch-path=dist', 'dist/main.js'], {
      cwd: root,
      stdio: 'inherit',
    });
  }
});

const stop = (): void => {
  server?.kill('SIGTERM');
  tsc.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
