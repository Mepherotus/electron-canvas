// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/wgsl/rng.ts — Provides the counter-based `pcg4d` WGSL random number generator and Box-Muller Gaussian sampling functions for parallel GPU threads.
 * @scope Owns stream ID constants (`STREAM_THERMO_NUCLEUS`, `STREAM_THERMO_BOUND`, `STREAM_PUMP`, `STREAM_THERMO_FREE`) and `WGSL_RNG` (`pcg4d`, `uniform01`, `randPair`, `normalPair`).
 * @anti-scope Must never use shared mutable RNG state across GPU threads; must never import runtime WebGPU or UI modules.
 * @invariants
 * - THE wgsl/rng module SHALL key every random draw purely by `(seed, step, stream, index)` so parallel thread execution order never alters random values.
 * - WHEN `normalPair` transforms uniform variates `(u1, u2)` into Gaussian variates, THE wgsl/rng module SHALL draw `u1` and `u2` from two independent `pcg4d` calls using distinct stream offsets (`stream` and `stream + 1000u`) and clamp `u1` to `max(u1, 1e-7)` to prevent `log(0.0)` NaNs on GPU hardware.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

export const STREAM_THERMO_NUCLEUS = 0;
export const STREAM_THERMO_BOUND = 1;
export const STREAM_PUMP = 2;
export const STREAM_THERMO_FREE = 3;

export const WGSL_RNG = `
const STREAM_THERMO_NUCLEUS: u32 = 0u;
const STREAM_THERMO_BOUND: u32 = 1u;
const STREAM_PUMP: u32 = 2u;
const STREAM_THERMO_FREE: u32 = 3u;
const TWO_PI: f32 = 6.283185307179586;

fn pcg4d(v: vec4<u32>) -> vec4<u32> {
  var state = v * 1664525u + 1013904223u;
  state.x += state.y * state.w;
  state.y += state.z * state.x;
  state.z += state.x * state.y;
  state.w += state.y * state.z;
  state ^= (state >> vec4<u32>(16u));
  state.x += state.y * state.w;
  state.y += state.z * state.x;
  state.z += state.x * state.y;
  state.w += state.y * state.z;
  return state;
}

fn rand4(stream: u32, index: u32) -> vec4<u32> {
  return pcg4d(vec4<u32>(params.seed, stepState.step, stream, index));
}

fn uniform01(bits: u32) -> f32 {
  return f32(bits >> 8u) * 5.9604645e-8;
}

fn randPair(stream: u32, index: u32) -> vec2<f32> {
  let r1 = rand4(stream, index);
  let r2 = rand4(stream + 1000u, index);
  return vec2<f32>(uniform01(r1.x), uniform01(r2.x));
}

fn normalPairWithOffsets(seed: u32, step: u32, stream: u32, index: u32, stepOffset: u32, streamOffset: u32) -> vec2<f32> {
  let r1 = pcg4d(vec4<u32>(seed, step, stream, index));
  let r2 = pcg4d(vec4<u32>(seed, step + stepOffset, stream + streamOffset, index));
  let u1 = max(uniform01(r1.x), 1e-7);
  let u2 = uniform01(r2.x);
  let r = sqrt(-2.0 * log(u1));
  let theta = TWO_PI * u2;
  return vec2<f32>(r * cos(theta), r * sin(theta));
}

fn normalPair(stream: u32, index: u32) -> vec2<f32> {
  return normalPairWithOffsets(params.seed, stepState.step, stream, index, 0u, 1000u);
}

fn normal2(bits: vec2<u32>) -> vec2<f32> {
  let u1 = max((f32(bits.x >> 8u) + 1.0) * 5.9604645e-8, 1e-7);
  let u2 = f32(bits.y >> 8u) * 5.9604645e-8;
  let r = sqrt(-2.0 * log(u1));
  let theta = TWO_PI * u2;
  return vec2<f32>(r * cos(theta), r * sin(theta));
}
`;
