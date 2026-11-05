/**
 * @module tests/gpu/lesson-parity-smoke.test.ts — Fast 1-seed smoke test for the app-faithful CPU/GPU lesson measurement harness (`runAppMeasurement`).
 * @scope Verifies that `runAppMeasurement` executes `f1-wide-vs-narrow` Step 0 on both CPU and headless WebGPU (`SimulationController`) with tiny warmup/window counts and returns finite raw and HUD probe means.
 * @anti-scope Multi-seed statistical parity and voltmeter bound enforcement live in `tests/long/lesson-parity.test.ts`.
 * @invariants
 * - THE lesson-parity-smoke module SHALL reuse the shared test `GPUDevice` from `tests/gpu/helpers/device.ts` and release it only in `afterAll`.
 * - WHEN `runAppMeasurement` runs `f1-wide-vs-narrow` Step 0 on CPU and GPU, THE lesson-parity-smoke module SHALL assert finite `mean` and `hud` values for every default probe.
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
  it('runs f1-wide-vs-narrow step 0 on CPU and GPU via SimulationController and reports finite raw and HUD means', async () => {
    const cpuReport = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--engine', 'cpu',
        '--step', '0',
        '--seeds', '1',
        '--warm', '4',
        '--window', '8',
      ]),
    );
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

    expect(cpuReport.combos).toHaveLength(1);
    expect(gpuReport.combos).toHaveLength(1);
    expect(gpuReport.adapter).toBeTruthy();

    const cpuChannels = cpuReport.combos[0].closed;
    const gpuChannels = gpuReport.combos[0].closed;
    expect(cpuChannels.map((c) => c.label)).toEqual(['V_wire', 'I_wide', 'I_narrow', 'T_wire']);
    expect(gpuChannels.map((c) => c.label)).toEqual(['V_wire', 'I_wide', 'I_narrow', 'T_wire']);

    for (let i = 0; i < cpuChannels.length; i++) {
      expect(Number.isFinite(cpuChannels[i].mean)).toBe(true);
      expect(Number.isFinite(cpuChannels[i].hud)).toBe(true);
      expect(Number.isFinite(gpuChannels[i].mean)).toBe(true);
      expect(Number.isFinite(gpuChannels[i].hud)).toBe(true);
    }
  }, 120_000);
});
