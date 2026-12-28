import { describe, it, expect } from 'vitest';
import {
  type LayerVisibility,
  DEFAULT_LAYERS,
  RENDER_UNIFORMS_BYTES,
  type RenderUniformValues,
  packLayerFlags,
  unpackLayerFlags,
  packRenderUniforms,
} from '../../src/ui/layers.js';

describe('LayerVisibility and RenderUniforms Packing', () => {
  it('defines DEFAULT_LAYERS with standard initial flags', () => {
    expect(DEFAULT_LAYERS).toEqual({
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
    });
    expect(packLayerFlags(DEFAULT_LAYERS)).toBe(0x1f);
  });

  it('packs individual layer flags to exact bit positions', () => {
    const allOff: LayerVisibility = {
      freeElectrons: false,
      bondingElectrons: false,
      vacancies: false,
      nucleiVibration: false,
      electricField: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    };

    expect(packLayerFlags(allOff)).toBe(0);

    expect(packLayerFlags({ ...allOff, freeElectrons: true })).toBe(1 << 0);
    expect(packLayerFlags({ ...allOff, bondingElectrons: true })).toBe(1 << 1);
    expect(packLayerFlags({ ...allOff, vacancies: true })).toBe(1 << 2);
    expect(packLayerFlags({ ...allOff, nucleiVibration: true })).toBe(1 << 3);
    expect(packLayerFlags({ ...allOff, electricField: true })).toBe(1 << 4);
    expect(packLayerFlags({ ...allOff, magneticField: true })).toBe(1 << 5);
    expect(packLayerFlags({ ...allOff, voltageMap: true })).toBe(1 << 6);
    expect(packLayerFlags({ ...allOff, energyFlow: true })).toBe(1 << 7);
    expect(packLayerFlags({ ...allOff, surfaceCharge: true })).toBe(1 << 8);
    expect(packLayerFlags({ ...allOff, currentDensity: true })).toBe(1 << 9);

    const allOn: LayerVisibility = {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: true,
      nucleiVibration: true,
      electricField: true,
      magneticField: true,
      voltageMap: true,
      energyFlow: true,
      surfaceCharge: true,
      currentDensity: true,
    };
    expect(packLayerFlags(allOn)).toBe(0x3ff);
  });

  it('round-trips all 1024 possible layer flag combinations', () => {
    for (let mask = 0; mask < 1024; mask++) {
      const unpacked = unpackLayerFlags(mask);
      const repacked = packLayerFlags(unpacked);
      expect(repacked).toBe(mask);
    }
  });

  it('packs RenderUniforms into exact 64-byte std140 buffer', () => {
    expect(RENDER_UNIFORMS_BYTES).toBe(64);

    const values: RenderUniformValues = {
      ndcTransform: [0.05, -0.05, 0.125, -0.25],
      viewportPx: [800, 600],
      zoom: 12.5,
      time: 3.75,
      layerFlags: 0x1f,
      fieldGain: 2.0,
      pointScale: 1.5,
    };

    const buffer = packRenderUniforms(values);
    expect(buffer.byteLength).toBe(64);

    const f32 = new Float32Array(buffer);
    const u32 = new Uint32Array(buffer);

    // offset 0: ndcTransform vec4<f32>
    expect(f32[0]).toBeCloseTo(0.05);
    expect(f32[1]).toBeCloseTo(-0.05);
    expect(f32[2]).toBeCloseTo(0.125);
    expect(f32[3]).toBeCloseTo(-0.25);

    // offset 16: viewportPx vec2<f32>
    expect(f32[4]).toBeCloseTo(800);
    expect(f32[5]).toBeCloseTo(600);

    // offset 24: zoom f32
    expect(f32[6]).toBeCloseTo(12.5);

    // offset 28: time f32
    expect(f32[7]).toBeCloseTo(3.75);

    // offset 32: layerFlags u32
    expect(u32[8]).toBe(0x1f);

    // offset 36: fieldGain f32
    expect(f32[9]).toBeCloseTo(2.0);

    // offset 40: pointScale f32
    expect(f32[10]).toBeCloseTo(1.5);

    // offset 44: _pad0 u32
    expect(u32[11]).toBe(0);

    // offset 48: voltageMapMode u32
    expect(u32[12]).toBe(0);

    // offset 52: invMu0 f32 (defaults to 1.0 when omitted)
    expect(f32[13]).toBe(1.0);

    // offset 56: f32 zoomRel (defaults to 1.0 when omitted)
    expect(f32[14]).toBe(1.0);
    expect(u32[15]).toBe(0);
  });

  it('packs finite positive zoomRel verbatim at byte offset 56 (f32[14]) and defaults invalid values to 1.0', () => {
    const base: RenderUniformValues = {
      ndcTransform: [1, 1, 0, 0],
      viewportPx: [256, 160],
      zoom: 1,
      time: 0,
      layerFlags: 0,
      fieldGain: 1,
      pointScale: 1,
    };
    const explicit = packRenderUniforms({ ...base, zoomRel: 2.75 });
    expect(new Float32Array(explicit)[14]).toBeCloseTo(2.75);
    expect(new Uint32Array(explicit)[15]).toBe(0);
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const packed = packRenderUniforms({ ...base, zoomRel: bad });
      expect(new Float32Array(packed)[14]).toBe(1.0);
      expect(new Uint32Array(packed)[15]).toBe(0);
    }
  });

  it('packs a finite positive invMu0 verbatim at byte offset 52 (f32[13])', () => {
    const base: RenderUniformValues = {
      ndcTransform: [1, 1, 0, 0],
      viewportPx: [256, 160],
      zoom: 1,
      time: 0,
      layerFlags: 0,
      fieldGain: 1,
      pointScale: 1,
    };
    expect(new Float32Array(packRenderUniforms({ ...base, invMu0: 25.0 }))[13]).toBe(25.0);
    expect(new Float32Array(packRenderUniforms({ ...base, invMu0: 100.0 }))[13]).toBe(100.0);
    expect(new Float32Array(packRenderUniforms({ ...base, invMu0: 0 }))[13]).toBe(1.0);
    expect(new Float32Array(packRenderUniforms({ ...base, invMu0: Number.NaN }))[13]).toBe(1.0);
    expect(new Float32Array(packRenderUniforms(base))[13]).toBe(1.0);
  });

  it('reuses an existing ArrayBuffer when passed to packRenderUniforms', () => {
    const existing = new ArrayBuffer(64);
    const values: RenderUniformValues = {
      ndcTransform: [1, 2, 3, 4],
      viewportPx: [256, 160],
      zoom: 10,
      time: 0,
      layerFlags: 0,
      fieldGain: 1,
      pointScale: 1,
    };

    const res = packRenderUniforms(values, existing);
    expect(res).toBe(existing);
    const f32 = new Float32Array(res);
    expect(f32[0]).toBe(1);
    expect(f32[1]).toBe(2);
    expect(f32[2]).toBe(3);
    expect(f32[3]).toBe(4);
  });

  it('packs voltageKernelRadius with clamping to [0..16] and voltageMapMode', () => {
    const values: RenderUniformValues = {
      ndcTransform: [1, 2, 3, 4],
      viewportPx: [256, 160],
      zoom: 1,
      time: 0,
      layerFlags: 0,
      fieldGain: 1,
      pointScale: 1,
      voltageKernelRadius: 5,
      voltageMapMode: 1,
    };

    const buf = packRenderUniforms(values);
    const u32 = new Uint32Array(buf);
    // offset 44: u32[11] is voltageKernelRadius
    expect(u32[11]).toBe(5);
    // offset 48: u32[12] is voltageMapMode
    expect(u32[12]).toBe(1);

    // Clamping to [0..16]
    const clampedOver = packRenderUniforms({ ...values, voltageKernelRadius: 25 });
    expect(new Uint32Array(clampedOver)[11]).toBe(16);

    const clampedUnder = packRenderUniforms({ ...values, voltageKernelRadius: -3 });
    expect(new Uint32Array(clampedUnder)[11]).toBe(0);

    // Default mode 0
    const defaultMode = packRenderUniforms({ ...values, voltageMapMode: 0 });
    expect(new Uint32Array(defaultMode)[12]).toBe(0);
  });
});

