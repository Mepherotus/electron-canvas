/**
 * @module tests/gpu/helpers/round.ts — Maximum absolute difference helper for typed array comparisons in GPU tests.
 * @scope Owns `maxAbsDiff`.
 * @anti-scope Must never import solver modules (`src/sim/engine.ts`).
 * @invariants
 * - WHEN `maxAbsDiff(a, b)` is called, THE round helper module SHALL return `max_i |a[i] - b[i]|` across `min(a.length, b.length)`.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

export function maxAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  let max = 0;
  for (let i = 0; i < len; i++) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > max) {
      max = diff;
    }
  }
  return max;
}
