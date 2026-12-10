import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { findLongDartFiles } from './check-dart-file-lengths.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'fnb-dart-lines-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '--quiet', root]);
  return {
    root,
    write(file, text) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    },
  };
}

test('allows 300 lines but rejects 301, counting blank lines and comments', (t) => {
  const { root, write } = fixture(t);
  write('lib/exact.dart', '// comment\n'.repeat(300));
  write('lib/exact_no_newline.dart', Array(300).fill('// comment').join('\n'));
  write('lib/exact_crlf.dart', '// comment\r\n'.repeat(300));
  write('lib/blank.dart', '\n'.repeat(301));
  write('lib/comments.dart', '// comment\n'.repeat(301));
  write('test/crlf.dart', '// comment\r\n'.repeat(301));
  write('test/no_newline.dart', Array(301).fill('// comment').join('\n'));
  assert.deepEqual(findLongDartFiles(root), [
    { file: 'lib/blank.dart', lines: 301 },
    { file: 'lib/comments.dart', lines: 301 },
    { file: 'test/crlf.dart', lines: 301 },
    { file: 'test/no_newline.dart', lines: 301 },
  ]);
});

test('excludes generated Dart and ignored artifacts, but checks other tracked and new Dart', (t) => {
  const { root, write } = fixture(t);
  const long = '// comment\n'.repeat(301);
  write('.gitignore', 'build/\n.dart_tool/\n');
  write('lib/generated/nested/models.dart', long);
  write('build/artifact.dart', long);
  write('.dart_tool/artifact.dart', long);
  write('lib/tracked.dart', long);
  execFileSync('git', ['add', 'lib/tracked.dart'], { cwd: root });
  write('lib/new.dart', long);
  write('lib/generated_extra.dart', long);
  write('lib/not_dart.txt', long);
  assert.deepEqual(findLongDartFiles(root), [
    { file: 'lib/generated_extra.dart', lines: 301 },
    { file: 'lib/new.dart', lines: 301 },
    { file: 'lib/tracked.dart', lines: 301 },
  ]);
});

test('allows removing a tracked Dart file before staging its deletion', (t) => {
  const { root, write } = fixture(t);
  write('lib/removed.dart', '// comment\n'.repeat(301));
  execFileSync('git', ['add', 'lib/removed.dart'], { cwd: root });
  unlinkSync(join(root, 'lib/removed.dart'));
  assert.deepEqual(findLongDartFiles(root), []);
});
