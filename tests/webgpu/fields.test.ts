import { describe, it, expect } from 'vitest';
import { create, globals } from 'webgpu';
import { WGSL_FIELDS, FIELDS_WGSL } from '../../src/webgpu/stages/fields.js';

describe('FIELDS_WGSL and relaxPhi multi-electrode potential parity', () => {
  it('exports WGSL_FIELDS and FIELDS_WGSL as identical shader strings', () => {
    expect(typeof FIELDS_WGSL).toBe('string');
    expect(FIELDS_WGSL.length).toBeGreaterThan(100);
    expect(FIELDS_WGSL).toBe(WGSL_FIELDS);
  });

  it('includes the params._pad0 == 0u pinned-electrode preservation branch in relaxPhi', () => {
    expect(FIELDS_WGSL).toContain('fn isElectrodeNode(i: u32, j: u32) -> i32');
    expect(FIELDS_WGSL).toContain('let m = isElectrodeNode(i, j);');
    expect(FIELDS_WGSL).toContain('if (m > 0) {');
    expect(FIELDS_WGSL).toContain('if (params.sourceOn == 0u) {');
    expect(FIELDS_WGSL).toContain('} else if (params._pad0 == 0u) {');
    expect(FIELDS_WGSL).toContain('phi[idx] = 0.5 * params.sourceVoltage;');
    expect(FIELDS_WGSL).toContain('phi[idx] = -0.5 * params.sourceVoltage;');
  });

  it('compiles FIELDS_WGSL cleanly on WebGPU device without compilation errors', async () => {
    Object.assign(globalThis, globals);
    const gpu = create([]);
    const adapter = await gpu.requestAdapter();
    expect(adapter).not.toBeNull();
    const device = await adapter?.requestDevice();
    expect(device).toBeDefined();

    if (device) {
      try {
        const shaderModule = device.createShaderModule({
          label: 'fields-test',
          code: FIELDS_WGSL,
        });
        const info = await shaderModule.getCompilationInfo();
        const errors = info.messages.filter((m) => m.type === 'error');
        expect(errors).toEqual([]);
      } finally {
        device.destroy();
      }
    }
  });
});
