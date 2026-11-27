import { base } from '@fnb/eslint-config/base';

export default base({ tsconfigRootDir: import.meta.dirname, ignores: ['db/**'] });
