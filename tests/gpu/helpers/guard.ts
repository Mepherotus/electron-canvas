/**
 * @module tests/gpu/helpers/guard.ts — WebGPU validation error scope wrapper and strictly positive companion norm assertion helper.
 * @scope Owns `withValidationScope` and `expectPositiveNorm`.
 * @anti-scope Must never swallow WebGPU validation errors; must never accept zero, negative, NaN, or infinite norms in `expectPositiveNorm`.
 * @invariants
 * - WHEN `withValidationScope(device, fn)` is called, THE guard helper module SHALL push a `'validation'` error scope before `fn()`, pop the error scope after `fn()` settles, and fail if `popErrorScope()` resolves to a non-null `GPUError`.
 * - WHEN `expectPositiveNorm(label, values)` is called, THE guard helper module SHALL compute `max |v|` across `values`, fail unless `Number.isFinite(norm) && norm > 0`, and return `norm`.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { expect } from 'vitest';

export async function withValidationScope<T>(
  device: GPUDevice,
  fn: () => T | Promise<T>,
): Promise<T> {
  device.pushErrorScope('validation');
  let result!: T;
  let fnError: unknown;
  let fnFailed = false;
  try {
    result = await fn();
  } catch (err) {
    fnError = err;
    fnFailed = true;
  }
  const gpuError = await device.popErrorScope();
  if (fnFailed) {
    throw fnError;
  }
  expect(gpuError, gpuError ? `GPUValidationError: ${gpuError.message}` : undefined).toBeNull();
  return result;
}

export function expectPositiveNorm(label: string, values: number | ArrayLike<number>): number {
  let norm = 0;
  if (typeof values === 'number') {
    norm = Math.abs(values);
  } else {
    for (let i = 0; i < values.length; i++) {
      const abs = Math.abs(values[i]);
      if (Number.isNaN(abs) || abs > norm) {
        norm = abs;
        if (Number.isNaN(norm)) break;
      }
    }
  }
  expect(Number.isFinite(norm), `${label}: expected finite norm, got ${norm}`).toBe(true);
  expect(norm, `${label}: expected strictly positive norm, got ${norm}`).toBeGreaterThan(0);
  return norm;
}
