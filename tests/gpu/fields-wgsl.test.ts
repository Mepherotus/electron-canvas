import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { WGSL_FIELDS, FIELDS_WGSL } from '../../src/webgpu/stages/fields.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('FIELDS_WGSL Thevenin bridge closure and diagnostic relaxPhi', () => {
  it('exports WGSL_FIELDS and FIELDS_WGSL as identical shader strings', () => {
    expect(typeof FIELDS_WGSL).toBe('string');
    expect(FIELDS_WGSL.length).toBeGreaterThan(100);
    expect(FIELDS_WGSL).toBe(WGSL_FIELDS);
  });

  it('includes solveTheveninDrive, applyBridgeDrive, and pure-Neumann/conducting 4-color Mehrstellen relaxPhi without legacy pin/couple kernels', () => {
    expect(FIELDS_WGSL).toContain('fn solveTheveninDrive(');
    expect(FIELDS_WGSL).toContain('fn applyBridgeDrive');
    expect(FIELDS_WGSL).toContain('paramUsePinnedPhi()');
    expect(FIELDS_WGSL).toContain('let color = (i & 1u) | ((j & 1u) << 1u);');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor0');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor1');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor2');
    expect(FIELDS_WGSL).toContain('fn relaxPhiColor3');
    expect(FIELDS_WGSL).toContain('phi[0] = 0.0;');
    expect(FIELDS_WGSL).toContain(
      '(4.0 * (pN + pS + pE + pW) + (pNE + pNW + pSE + pSW) + 6.0 * dx2OverEps0 * rho[idx]) / 20.0',
    );

    expect(FIELDS_WGSL).not.toContain('couplePhiToE');
    expect(FIELDS_WGSL).not.toContain('snapshotPhi');
    expect(FIELDS_WGSL).not.toContain('pinPhi');
    expect(FIELDS_WGSL).not.toContain('isElectrodeMat');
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
