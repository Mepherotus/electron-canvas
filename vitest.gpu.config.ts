import os from 'node:os';
import { defineConfig } from 'vitest/config';

const rawMaxForks = process.env.EC_GPU_MAX_FORKS?.trim() ?? '';
const parsedMaxForks = /^[1-9]\d*$/.test(rawMaxForks)
  ? Number.parseInt(rawMaxForks, 10)
  : Number.NaN;
const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
const maxForks = Number.isFinite(parsedMaxForks)
  ? parsedMaxForks
  : cpuCount >= 6
    ? 2
    : 1;

export default defineConfig({
  test: {
    include: [
      'tests/gpu/**/*.test.ts',
    ],
    pool: 'forks',
    poolOptions: {
      forks: maxForks === 1 ? { singleFork: true } : { minForks: 1, maxForks },
    },
    testTimeout: 120_000,
    hookTimeout: 60_000,
    teardownTimeout: 10_000,
    reporters: ['basic'],
  },
});
