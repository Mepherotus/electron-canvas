// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/rngRef.ts — Implements the CPU TypeScript reference for the counter-based `pcg4d` hash, `uniform01` float conversion, and Box-Muller `normalPair` Gaussian sampling used in WGSL compute shaders.
 * @scope Owns `pcg4d`, `uniform01`, and `normalPair` pure functions.
 * @anti-scope Must never maintain mutable global state; must never import WebGPU, simulation, or UI modules; must never diverge from `WGSL_RNG` 32-bit unsigned integer overflow semantics.
 * @invariants
 * - THE rngRef module SHALL evaluate 32-bit unsigned integer arithmetic using `Math.imul` and `>>> 0` so output tuples `[x, y, z, w]` match the WGSL `pcg4d(vec4<u32>)` shader function bit-for-bit.
 * - WHEN `uniform01(u)` is called on any 32-bit integer `u`, THE rngRef module SHALL extract the upper 24 bits (`u >>> 8`) and multiply by `2^-24` (`1 / 16777216`), yielding a float in `[0, 1)`.
 * - WHEN `normalPair` is called, THE rngRef module SHALL draw `u1` and `u2` from two independent `pcg4d` calls using distinct step/stream offsets and clamp `u1` to `max(u1, 1e-7)` to prevent `log(0)` singularities.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

export function pcg4d(
  a: number,
  b: number,
  c: number,
  d: number,
): [number, number, number, number] {
  let x = (Math.imul(a >>> 0, 1664525) + 1013904223) >>> 0;
  let y = (Math.imul(b >>> 0, 1664525) + 1013904223) >>> 0;
  let z = (Math.imul(c >>> 0, 1664525) + 1013904223) >>> 0;
  let w = (Math.imul(d >>> 0, 1664525) + 1013904223) >>> 0;

  x = (x + Math.imul(y, w)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  w = (w + Math.imul(y, z)) >>> 0;

  x = (x ^ (x >>> 16)) >>> 0;
  y = (y ^ (y >>> 16)) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  w = (w ^ (w >>> 16)) >>> 0;

  x = (x + Math.imul(y, w)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  w = (w + Math.imul(y, z)) >>> 0;

  return [x, y, z, w];
}

export function uniform01(bits: number): number {
  return (bits >>> 8) * (2 ** -24);
}

export function normalPair(
  seed: number,
  step: number,
  stream: number,
  index: number,
  stepOffset: number = 0,
  streamOffset: number = 1000,
): [number, number] {
  const r1 = pcg4d(seed, step, stream, index);
  const r2 = pcg4d(seed, step + stepOffset, stream + streamOffset, index);
  const u1 = Math.max(uniform01(r1[0]), 1e-7);
  const u2 = uniform01(r2[0]);
  const r = Math.sqrt(-2.0 * Math.log(u1));
  const theta = 2.0 * Math.PI * u2;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}
