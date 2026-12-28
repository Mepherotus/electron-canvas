// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/renderContracts.ts — Shared contracts, layer bitmasks, uniform structures, and camera interfaces for WebGPU rendering pipelines.
 * @scope Owns `LayerVisibility`, `DEFAULT_LAYERS`, `LayerBit`, `VoltageMapMode`, `RenderUniformValues`, `RENDER_UNIFORMS_BYTES`, `packLayerFlags`, `unpackLayerFlags`, `packRenderUniforms`, and `CameraTransform`.
 * @anti-scope Must never import DOM, UI components, simulation engine, or WebGPU device modules; must never alter the 64-byte std140 uniform layout without updating `RenderUniforms` WGSL structs.
 * @invariants
 * - THE webgpu/renderContracts module SHALL pack `RenderUniformValues` into exactly `RENDER_UNIFORMS_BYTES = 64` bytes (four 16-byte std140 `vec4` slots) in little-endian format.
 * - WHEN `RenderUniformValues.invMu0` is a finite positive number, THE webgpu/renderContracts module SHALL pack it verbatim at byte offset `52` (`f32[13]`) and otherwise pack `1.0`.
 * - WHEN `RenderUniformValues.zoomRel` is a finite positive number, THE webgpu/renderContracts module SHALL pack it verbatim at byte offset `56` (`f32[14]`) and otherwise pack `1.0`, with `u32[15]` always `0`.
 * - WHEN `packLayerFlags` and `unpackLayerFlags` are composed on any `LayerVisibility` object, THE webgpu/renderContracts module SHALL round-trip all 10 boolean layer flags losslessly.
 * - THE webgpu/renderContracts module SHALL define `CameraTransform` as the minimal viewport and projection contract required by `CanvasRenderer`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

export interface LayerVisibility {
  freeElectrons: boolean;
  bondingElectrons: boolean;
  vacancies: boolean;
  nucleiVibration: boolean;
  electricField: boolean;
  magneticField: boolean;
  voltageMap: boolean;
  energyFlow: boolean;
  surfaceCharge: boolean;
  currentDensity: boolean;
}

export const DEFAULT_LAYERS: LayerVisibility = {
  freeElectrons: true,
  bondingElectrons: true,
  vacancies: true,
  nucleiVibration: true,
  electricField: true,
  magneticField: false,
  voltageMap: false,
  energyFlow: false,
  surfaceCharge: false,
  currentDensity: false,
};

export const LayerBit = {
  FreeElectrons: 1 << 0,
  BondingElectrons: 1 << 1,
  Vacancies: 1 << 2,
  NucleiVibration: 1 << 3,
  ElectricField: 1 << 4,
  MagneticField: 1 << 5,
  VoltageMap: 1 << 6,
  EnergyFlow: 1 << 7,
  SurfaceCharge: 1 << 8,
  CurrentDensity: 1 << 9,
} as const;

export type LayerBit = (typeof LayerBit)[keyof typeof LayerBit];

export const RENDER_UNIFORMS_BYTES = 64;

export type VoltageMapMode = 'potential' | 'rho';

export interface RenderUniformValues {
  ndcTransform: [number, number, number, number]; // scaleX, scaleY, offsetX, offsetY
  viewportPx: [number, number];
  zoom: number;
  time: number;
  layerFlags: number; // bitmask of LayerVisibility (bits 0..9)
  fieldGain: number; // default 1.0
  pointScale: number; // default 1.0
  voltageKernelRadius?: number; // 0..16 cells (default 3)
  voltageMapMode?: number; // 0 = 'potential' (default), 1 = 'rho'
  invMu0?: number; // 1 / mu0 = eps0 * c^2 (default 1.0)
  zoomRel?: number; // relative zoom multiplier (finite > 0, default 1.0)
}

/**
 * Minimal camera contract required by CanvasRenderer.
 */
export interface CameraTransform {
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
  state: {
    zoom: number;
  };
  toNdcTransform(): [number, number, number, number];
}

/**
 * Packs LayerVisibility into a 10-bit unsigned integer mask.
 * Bit 0: freeElectrons
 * Bit 1: bondingElectrons
 * Bit 2: vacancies
 * Bit 3: nucleiVibration
 * Bit 4: electricField
 * Bit 5: magneticField
 * Bit 6: voltageMap
 * Bit 7: energyFlow
 * Bit 8: surfaceCharge
 * Bit 9: currentDensity
 */
export function packLayerFlags(layers: LayerVisibility): number {
  let mask = 0;
  if (layers.freeElectrons) mask |= 1 << 0;
  if (layers.bondingElectrons) mask |= 1 << 1;
  if (layers.vacancies) mask |= 1 << 2;
  if (layers.nucleiVibration) mask |= 1 << 3;
  if (layers.electricField) mask |= 1 << 4;
  if (layers.magneticField) mask |= 1 << 5;
  if (layers.voltageMap) mask |= 1 << 6;
  if (layers.energyFlow) mask |= 1 << 7;
  if (layers.surfaceCharge) mask |= 1 << 8;
  if (layers.currentDensity) mask |= 1 << 9;
  return mask >>> 0;
}

/**
 * Unpacks a 10-bit integer mask into a LayerVisibility object.
 */
export function unpackLayerFlags(mask: number): LayerVisibility {
  return {
    freeElectrons: (mask & (1 << 0)) !== 0,
    bondingElectrons: (mask & (1 << 1)) !== 0,
    vacancies: (mask & (1 << 2)) !== 0,
    nucleiVibration: (mask & (1 << 3)) !== 0,
    electricField: (mask & (1 << 4)) !== 0,
    magneticField: (mask & (1 << 5)) !== 0,
    voltageMap: (mask & (1 << 6)) !== 0,
    energyFlow: (mask & (1 << 7)) !== 0,
    surfaceCharge: (mask & (1 << 8)) !== 0,
    currentDensity: (mask & (1 << 9)) !== 0,
  };
}

/**
 * Packs RenderUniformValues into a 64-byte std140 buffer:
 * offset 0:  ndcTransform vec4<f32> (16 bytes)
 * offset 16: viewportPx vec2<f32> (8 bytes)
 * offset 24: zoom f32 (4 bytes)
 * offset 28: time f32 (4 bytes)
 * offset 32: layerFlags u32 (4 bytes)
 * offset 36: fieldGain f32 (4 bytes)
 * offset 40: pointScale f32 (4 bytes)
 * offset 44: voltageKernelRadius u32 (4 bytes)
 * offset 48: voltageMapMode u32 (4 bytes)
 * offset 52: invMu0 f32 (4 bytes)
 * offset 56: zoomRel f32 (4 bytes)
 * offset 60: _pad1c u32 (4 bytes)
 * Total stride: 64 bytes.
 */
export function packRenderUniforms(
  v: RenderUniformValues,
  out?: ArrayBuffer,
): ArrayBuffer {
  const buf = out ?? new ArrayBuffer(RENDER_UNIFORMS_BYTES);
  const f32 = new Float32Array(buf);
  const u32 = new Uint32Array(buf);

  // offset 0: vec4<f32> ndcTransform
  f32[0] = v.ndcTransform[0];
  f32[1] = v.ndcTransform[1];
  f32[2] = v.ndcTransform[2];
  f32[3] = v.ndcTransform[3];

  // offset 16: vec2<f32> viewportPx
  f32[4] = v.viewportPx[0];
  f32[5] = v.viewportPx[1];

  // offset 24: f32 zoom
  f32[6] = v.zoom;

  // offset 28: f32 time
  f32[7] = v.time;

  // offset 32: u32 layerFlags
  u32[8] = v.layerFlags >>> 0;

  // offset 36: f32 fieldGain
  f32[9] = v.fieldGain ?? 1.0;

  // offset 40: f32 pointScale
  f32[10] = v.pointScale ?? 1.0;

  // offset 44: u32 voltageKernelRadius
  const radius = Math.max(0, Math.min(16, Math.round(v.voltageKernelRadius ?? 0)));
  u32[11] = radius >>> 0;

  // offset 48: u32 voltageMapMode
  const mode = (v.voltageMapMode ?? 0) ? 1 : 0;
  u32[12] = mode >>> 0;

  // offset 52: f32 invMu0 (1 / mu0 = eps0 * c^2)
  const invMu0 = v.invMu0 !== undefined && Number.isFinite(v.invMu0) && v.invMu0 > 0 ? v.invMu0 : 1.0;
  f32[13] = invMu0;
  // offset 56: f32 zoomRel (finite > 0, else default 1.0)
  const zoomRel = v.zoomRel !== undefined && Number.isFinite(v.zoomRel) && v.zoomRel > 0 ? v.zoomRel : 1.0;
  f32[14] = zoomRel;
  u32[15] = 0;

  return buf;
}
