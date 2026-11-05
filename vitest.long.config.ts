import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/long/**/*.test.ts'],
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    testTimeout: 3_600_000,
    hookTimeout: 3_600_000,
    teardownTimeout: 30_000,
    reporters: ['basic'],
  },
});
