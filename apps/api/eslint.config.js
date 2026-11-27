import { base } from '@fnb/eslint-config/base';

export default [
  ...base({ tsconfigRootDir: import.meta.dirname, ignores: ['db/**'] }),
  { files: ['src/cli/**/*.ts', 'scripts/**/*.ts'], rules: { 'no-console': 'off' } },
];
