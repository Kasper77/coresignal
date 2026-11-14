import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['apps/web/**/*.{js,jsx,ts,tsx}'],
    settings: {
      next: {
        rootDir: 'apps/web/',
      },
    },
  },
  globalIgnores([
    '**/node_modules/**',
    '**/.next/**',
    '**/dist/**',
    '**/coverage/**',
    'next-env.d.ts',
  ]),
]);
