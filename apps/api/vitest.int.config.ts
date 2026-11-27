import { defineConfig } from 'vitest/config';

// Integration tests need the local Postgres + Redis (`pnpm infra:up`).
// Each run creates and drops its own throwaway database.
export default defineConfig({
  test: {
    include: ['test/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
