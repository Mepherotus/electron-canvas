/**
 * @module tests/long/feasibility-parity.test.ts — Full 3-seed CPU/GPU statistical parity suite (`runGpuParity` with `{ quick: false }`).
 * @scope Executes `runGpuParity(device, { quick: false })` once in `beforeAll`, writes the full report to `artifacts/long/feasibility-parity.json`, and asserts each observable (`F7_free_T03`, `F7_free_T08`, `F1_crossings`), the `F7` temperature monotonicity check (`gpuMean(T=0.8) > gpuMean(T=0.3)`), and `gaussGrowth < 1e-3` in individual `it` (or `it.fails` via `KNOWN_GAPS`) blocks.
 * @anti-scope Fast 1-seed smoke verification lives in `tests/gpu/parity.test.ts`; lesson storyboard parity lives in `tests/long/lesson-parity.test.ts`.
 * @invariants
 * - THE feasibility-parity module SHALL run `runGpuParity(device, { quick: false })` inside `beforeAll` so a simulation crash fails the suite rather than passing an `it.fails` block.
 * - WHEN `runGpuParity` completes, THE feasibility-parity module SHALL write the JSON result to `artifacts/long/feasibility-parity.json` and assert each observable in its own test case.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runGpuParity, type GpuParityResult } from '../../feasibility/gpu-parity.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

export interface FeasibilityParityGap {
  name: string;
  cause: string;
  reason: string;
}

export const KNOWN_GAPS: readonly FeasibilityParityGap[] = [];

function isKnownGap(name: string): boolean {
  return KNOWN_GAPS.some((g) => g.name === name);
}

let device: GPUDevice;
let parityResult: GpuParityResult;

const OBSERVABLE_NAMES = ['F7_free_T03', 'F7_free_T08', 'F1_crossings'] as const;

beforeAll(async () => {
  device = await getTestDevice();
  parityResult = await runGpuParity(device, { quick: false });
  const outPath = path.join('artifacts', 'long', 'feasibility-parity.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(parityResult, null, 2), 'utf-8');
}, 3_600_000);

afterAll(() => {
  releaseTestDevice();
});

describe('Feasibility 3-seed CPU/GPU statistical parity (quick: false)', () => {
  for (const obsName of OBSERVABLE_NAMES) {
    const testFn = isKnownGap(obsName) ? it.fails : it;
    testFn(`observable ${obsName} passes 3-seed CPU/GPU parity tolerance`, () => {
      const obs = parityResult.observables.find((o) => o.name === obsName);
      expect(obs, `Missing observable ${obsName}`).toBeDefined();
      expect(
        obs!.passed,
        `${obsName}: cpuMean=${obs!.cpuMean.toFixed(4)} (sd=${obs!.cpuSd.toFixed(4)}), gpuMean=${obs!.gpuMean.toFixed(4)} (sd=${obs!.gpuSd.toFixed(4)}), tol=${obs!.tolerance.toFixed(4)}`,
      ).toBe(true);
    });
  }

  const monoTestFn = isKnownGap('F7_T08_gt_T03') ? it.fails : it;
  monoTestFn('F7 GPU free-carrier count increases with temperature (T=0.8 > T=0.3)', () => {
    const obs03 = parityResult.observables.find((o) => o.name === 'F7_free_T03')!;
    const obs08 = parityResult.observables.find((o) => o.name === 'F7_free_T08')!;
    expect(obs08.gpuMean).toBeGreaterThan(obs03.gpuMean);
  });

  const gaussTestFn = isKnownGap('gaussGrowth_lt_1e-3') ? it.fails : it;
  gaussTestFn('Gauss divergence error growth stays below 1e-3', () => {
    expect(parityResult.gaussGrowth).toBeLessThan(1e-3);
  });
});
