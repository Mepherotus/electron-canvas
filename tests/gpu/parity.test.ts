import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { runGpuParity } from '../../feasibility/gpu-parity.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('WebGPU / CPU statistical parity', () => {
  it('runGpuParity in quick mode resolves with 3 observables and finite statistics', async () => {
    const result = await runGpuParity(device, { quick: true });

    expect(result.quick).toBe(true);
    expect(result.adapter).toBeTruthy();
    expect(typeof result.adapter).toBe('string');
    expect(result.observables).toHaveLength(3);

    for (const obs of result.observables) {
      expect(typeof obs.name).toBe('string');
      expect(Number.isFinite(obs.cpuMean)).toBe(true);
      expect(Number.isFinite(obs.cpuSd)).toBe(true);
      expect(Number.isFinite(obs.gpuMean)).toBe(true);
      expect(Number.isFinite(obs.gpuSd)).toBe(true);
      expect(Number.isFinite(obs.tolerance)).toBe(true);
      expect(typeof obs.passed).toBe('boolean');
    }

    expect(Number.isFinite(result.gaussGrowth)).toBe(true);
    expect(typeof result.passed).toBe('boolean');
    expect(typeof result.engineCommit).toBe('string');
    expect(typeof result.engineDirty).toBe('boolean');
  }, 120000);
});
