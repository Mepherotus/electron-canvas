import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';
import { WGSL_FIELDS, FIELDS_WGSL } from '../../src/webgpu/stages/fields.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('FIELDS_WGSL and relaxPhi multi-electrode potential parity', () => {
  it('exports WGSL_FIELDS and FIELDS_WGSL as identical shader strings', () => {
    expect(typeof FIELDS_WGSL).toBe('string');
    expect(FIELDS_WGSL.length).toBeGreaterThan(100);
    expect(FIELDS_WGSL).toBe(WGSL_FIELDS);
  });

  it('includes the usePinnedPhi pinned-electrode branch (pinPhi targets) and 4-color 9-point Mehrstellen stencil in relaxPhi', () => {
    expect(FIELDS_WGSL).toContain('fn isElectrodeNode(i: u32, j: u32) -> i32');
    expect(FIELDS_WGSL).toContain('let m = isElectrodeNode(i, j);');
    expect(FIELDS_WGSL).toContain('if (m > 0) {');
    expect(FIELDS_WGSL).toContain('if (params.sourceOn == 0u) {');
    expect(FIELDS_WGSL).toContain('} else if (paramUsePinnedPhi()) {');
    expect(FIELDS_WGSL).toContain('phi[idx] = pinPhi[idx];');
    expect(FIELDS_WGSL).toContain('phi[idx] = 0.5 * params.sourceVoltage;');
    expect(FIELDS_WGSL).toContain('phi[idx] = -0.5 * params.sourceVoltage;');
    expect(FIELDS_WGSL).toContain('let color = (i & 1u) | ((j & 1u) << 1u);');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor0');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor1');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor2');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor3');
    expect(FIELDS_WGSL).toContain('clamp(i32(i) + 1, 0, i32(nx))');
    expect(FIELDS_WGSL).toContain('clamp(i32(j) + 1, 0, i32(ny))');
    expect(FIELDS_WGSL).toContain('(4.0 * (pN + pS + pE + pW) + (pNE + pNW + pSE + pSW) + 6.0 * dx2OverEps0 * rho[idx]) / 20.0');
  });

  it('compiles FIELDS_WGSL cleanly on WebGPU device without compilation errors', async () => {
    expect(device).toBeDefined();
    const shaderModule = device.createShaderModule({
      label: 'fields-test',
      code: FIELDS_WGSL,
    });
    const info = await shaderModule.getCompilationInfo();
    const errors = info.messages.filter((m) => m.type === 'error');
    expect(errors).toEqual([]);
  });
});
