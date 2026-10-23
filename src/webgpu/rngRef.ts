/**
 * @module src/webgpu/rngRef.ts — Implements the CPU TypeScript reference for the counter-based `pcg4d` hash and `uniform01` float conversion used in WGSL compute shaders.
 * @scope Owns `pcg4d` and `uniform01` pure functions.
 * @anti-scope Must never maintain mutable global state; must never import WebGPU, simulation, or UI modules; must never diverge from `WGSL_RNG` 32-bit unsigned integer overflow semantics.
 * @invariants
 * - THE rngRef module SHALL evaluate 32-bit unsigned integer arithmetic using `Math.imul` and `>>> 0` so output tuples `[x, y, z, w]` match the WGSL `pcg4d(vec4<u32>)` shader function bit-for-bit.
 * - WHEN `uniform01(u)` is called on any 32-bit integer `u`, THE rngRef module SHALL extract the upper 24 bits (`u >>> 8`) and multiply by `2^-24` (`1 / 16777216`), yielding a float in `[0, 1)`.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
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
