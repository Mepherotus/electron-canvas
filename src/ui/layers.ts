// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/layers.ts — Encodes and decodes visualization layer bitmasks and packs 64-byte std140 `RenderUniforms` buffers for the WebGPU renderer.
 * @scope Re-exports `LayerVisibility`, `DEFAULT_LAYERS`, `LayerBit`, `VoltageMapMode`, `RenderUniformValues`, `RENDER_UNIFORMS_BYTES`, `packLayerFlags`, `unpackLayerFlags`, and `packRenderUniforms` from `src/webgpu/renderContracts.ts`.
 * @anti-scope Must never import DOM or simulation engine modules; uniform structures must maintain parity with `src/webgpu/renderContracts.ts`.
 * @invariants
 * - THE ui/layers module SHALL pack `RenderUniformValues` into exactly `RENDER_UNIFORMS_BYTES = 64` bytes (four 16-byte std140 `vec4` slots) in little-endian format.
 * - WHEN `packLayerFlags` and `unpackLayerFlags` are composed on any `LayerVisibility` object, THE ui/layers module SHALL round-trip all 10 boolean layer flags losslessly.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

export {
  type LayerVisibility,
  DEFAULT_LAYERS,
  LayerBit,
  type VoltageMapMode,
  type RenderUniformValues,
  RENDER_UNIFORMS_BYTES,
  packLayerFlags,
  unpackLayerFlags,
  packRenderUniforms,
} from '../webgpu/renderContracts.js';
