import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { runBenchmark } from '../../bench/run.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('WebGPU benchmark harness', () => {
  it('runBenchmark on F7 returns correct counts and positive throughput', async () => {
    const result = await runBenchmark(device, 'F7', { steps: 50, batch: 25, warmupSteps: 0 });

    expect(result.scene).toBe('F7');
    expect(result.particles).toBe(1200);
    expect(result.sites).toBe(1200);
    expect(result.fieldCells).toBe(4800);
    expect(result.steps).toBe(50);
    expect(result.stepsPerSecond).toBeGreaterThan(0);
    expect(typeof result.adapter).toBe('string');
    expect(result.adapter.length).toBeGreaterThan(0);
    expect(typeof result.userAgent).toBe('string');
  });
});
