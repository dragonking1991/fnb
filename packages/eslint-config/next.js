// Shared ESLint flat config for the Next.js apps.
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { sharedRules } from './base.js';

export function next() {
  return defineConfig([
    ...nextVitals,
    ...nextTs,
    {
      rules: {
        ...sharedRules,
        // Tenant-controlled text must never be rendered as HTML (stored XSS).
        'react/no-danger': 'error',
        'no-restricted-syntax': [
          'error',
          {
            selector: "MemberExpression[property.name='innerHTML']",
            message: 'Do not write innerHTML; render text through React.',
          },
        ],
      },
    },
    globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
  ]);
}
