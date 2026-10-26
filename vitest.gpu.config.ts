import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'tests/gpu/**/*.test.ts',
      'tests/webgpu/fields.test.ts',
      'tests/webgpu/stages.test.ts',
      'tests/webgpu/diagnostics.test.ts',
    ],
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
    testTimeout: 120_000,
    hookTimeout: 60_000,
    teardownTimeout: 10_000,
    reporters: ['basic'],
  },
});
