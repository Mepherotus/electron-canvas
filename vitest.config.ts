import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [
      'tests/gpu/**',
      'tests/long/**',
      'node_modules/**',
    ],
  },
});
