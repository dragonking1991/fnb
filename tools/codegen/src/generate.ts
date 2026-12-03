// Generates Dart sources for the Flutter app from the TypeScript sources of
// truth (contracts, i18n, design tokens). `--check` fails on stale output.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateModules, generateOrderRules, generatePermissions } from './contracts.ts';
import { generateI18n } from './i18n.ts';
import { generateTokens } from './tokens.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const outDir = join(root, 'apps', 'mobile', 'lib', 'generated');

const outputs: Record<string, string> = {
  'design_tokens.g.dart': generateTokens(),
  'i18n.g.dart': generateI18n(),
  'permissions.g.dart': generatePermissions(),
  'modules.g.dart': generateModules(),
  'order_rules.g.dart': generateOrderRules(),
};

const check = process.argv.includes('--check');
const stale: string[] = [];

for (const [name, content] of Object.entries(outputs)) {
  const target = join(outDir, name);
  const current = existsSync(target) ? readFileSync(target, 'utf8') : null;
  if (current === content) continue;
  if (check) {
    stale.push(relative(root, target));
    continue;
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(target, content);
  console.log(`generated ${relative(root, target)}`);
}

if (stale.length > 0) {
  console.error(`Stale generated files (run \`pnpm codegen\`):\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
if (check) console.log('generated Dart sources are up to date');
