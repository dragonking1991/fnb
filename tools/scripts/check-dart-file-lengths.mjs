import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function findLongDartFiles(root) {
  const deleted = new Set(
    execFileSync('git', ['ls-files', '-z', '--deleted', '--', '*.dart'], {
      cwd: root,
      encoding: 'utf8',
    }).split('\0'),
  );
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.dart'],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => file && !deleted.has(file) && !file.startsWith('lib/generated/'));
  const violations = [];
  for (const file of files.sort()) {
    const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|[\r\n\u2028\u2029]/u);
    // Like ESLint max-lines, a final newline terminates a line, not an extra blank line.
    if (lines.at(-1) === '') lines.pop();
    if (lines.length > 300) violations.push({ file, lines: lines.length });
  }
  return violations;
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../apps/mobile/', import.meta.url));
  const violations = findLongDartFiles(root);
  for (const { file, lines } of violations) {
    console.error(`apps/mobile/${file}: ${lines} lines exceeds the 300-line limit`);
  }
  if (violations.length) {
    console.error(
      `${violations.length} Dart file(s) exceed 300 lines (lib/generated/** excluded).`,
    );
    process.exitCode = 1;
  } else {
    console.log('Dart file lengths OK (max 300, including blank lines and comments).');
  }
}
