import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/gpu/**/*.test.ts', 'tests/webgpu/**/*.test.ts'],
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    testTimeout: 120_000,
    hookTimeout: 60_000,
    teardownTimeout: 10_000,
    reporters: ['basic'],
  },
});
