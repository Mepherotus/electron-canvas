import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [
      'tests/gpu/**',
      'tests/long/**',
      'tests/webgpu/fields.test.ts',
      'tests/webgpu/stages.test.ts',
      'tests/webgpu/diagnostics.test.ts',
      'node_modules/**',
    ],
  },
});
