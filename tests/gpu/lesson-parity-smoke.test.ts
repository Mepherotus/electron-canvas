/**
 * @module tests/gpu/lesson-parity-smoke.test.ts — Fast 1-seed smoke test for the app-faithful GPU lesson measurement harness (`runAppMeasurement`).
 * @scope Verifies that `runAppMeasurement` executes `f1-wide-vs-narrow` Step 0 on headless WebGPU (`SimulationController`) with tiny warmup/window counts and returns finite raw and HUD probe means.
 * @anti-scope Multi-seed storyboard contracts and voltmeter bound enforcement live in `tests/long/lesson-contracts.test.ts`.
 * @invariants
 * - THE lesson-parity-smoke module SHALL reuse the shared test `GPUDevice` from `tests/gpu/helpers/device.ts` and release it only in `afterAll`.
 * - WHEN `runAppMeasurement` runs `f1-wide-vs-narrow` Step 0 on GPU, THE lesson-parity-smoke module SHALL assert finite `mean` and `hud` values for every default probe and non-zero wide-wire current.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseMeasureArgs, runAppMeasurement } from '../../scripts/measure.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('lesson parity harness smoke test', () => {
  it('runs f1-wide-vs-narrow step 0 on GPU via SimulationController and reports finite raw and HUD means', async () => {
    const gpuReport = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--engine', 'gpu',
        '--step', '0',
        '--seeds', '1',
        '--warm', '4',
        '--window', '8',
      ]),
      { device },
    );

    expect(gpuReport.combos).toHaveLength(1);
    expect(gpuReport.adapter).toBeTruthy();

    const gpuChannels = gpuReport.combos[0].closed;
    expect(gpuChannels.map((c) => c.label)).toEqual(['V_wire', 'I_wide', 'I_narrow', 'T_wire']);

    const gpuWide = gpuChannels.find((c) => c.label === 'I_wide');
    const gpuNarrow = gpuChannels.find((c) => c.label === 'I_narrow');
    expect(Number.isFinite(gpuWide!.mean)).toBe(true);
    expect(Number.isFinite(gpuNarrow!.mean)).toBe(true);
    expect(Number.isFinite(gpuWide!.hud)).toBe(true);
    expect(Math.abs(gpuWide!.mean)).toBeGreaterThan(0);

    for (let i = 0; i < gpuChannels.length; i++) {
      expect(Number.isFinite(gpuChannels[i].mean)).toBe(true);
      expect(Number.isFinite(gpuChannels[i].hud)).toBe(true);
    }
  }, 120_000);
});
