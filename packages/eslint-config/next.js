// Shared ESLint flat config for the Next.js apps (ESLint 10 compatible).
import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import { defineConfig, globalIgnores } from 'eslint/config';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { sharedRules } from './base.js';

/**
 * @param {{ tsconfigRootDir: string }} options
 */
export function next({ tsconfigRootDir }) {
  return defineConfig([
    globalIgnores(['.next/**', 'out/**', 'build/**', 'dist/**', 'next-env.d.ts']),
    js.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    {
      languageOptions: {
        globals: { ...globals.browser, ...globals.node },
        parserOptions: { projectService: true, tsconfigRootDir },
      },
    },
    nextPlugin.configs['core-web-vitals'],
    reactHooks.configs.flat['recommended-latest'],
    eslintReact.configs['recommended-type-checked'],
    jsxA11y.configs.recommended,
    {
      rules: {
        ...sharedRules,
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': [
          'error',
          { checksVoidReturn: { attributes: false } },
        ],
        // Tenant-controlled text must never be rendered as HTML (stored XSS).
        '@eslint-react/dom-no-dangerously-set-innerhtml': 'error',
        '@eslint-react/dom-no-dangerously-set-innerhtml-with-children': 'error',
        'no-restricted-syntax': [
          'error',
          {
            selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML)$/]',
            message: 'Do not write HTML strings; render text through React.',
          },
        ],
      },
    },
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      extends: [tseslint.configs.disableTypeChecked],
    },
  ]);
}
