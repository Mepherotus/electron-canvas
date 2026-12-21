/**
 * @module tests/gpu/tier1-conservation.test.ts — ADR-0021 Tier 1 Rank 1 closed-box symplectic energy conservation smoke checks (`F6.1`, `F6.2`) on `WebGPUEngine` and `evaluators.ts`; `F6.3` lives in `tests/long/lesson-contracts.test.ts`.
 * @scope Verifies `F6.1` (2,000-step closed-box energy drift `< 0.02` at seed 11) and `F6.2` (100-step particle-field energy exchange `< 0.05` at seed 12); the 3-seed `F6.3` `dt`-convergence matrix is enforced by the RTX `tier1ConservationF63` job.
 * @anti-scope Must never import `Engine`, lesson presets, or change seed 11 or the `< 0.02` threshold on `F6.1`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation target SHALL pair with strictly positive companion norms via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { closedBox } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import type { WorldSettings } from '../../src/sim/world.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { evaluatorContext, snapshotEnergy } from '../../src/webgpu/evaluators.js';

const UNDAMPED_FULL_WORLD: Partial<WorldSettings> = {
  dampedWall: false,
  mirrorBoundaryCore: false,
  latticeScattering: 'full',
  c: 10,
  coreRepulsion: 2.0,
  coreRadius: 0.3,
  heatExchangeRate: 0,
  surroundingsTemperature: 0.5,
};

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('Tier 1 Rank 1: Closed-Box Symplectic Energy Conservation (F6.1, F6.2)', () => {
  it('F6.1: Total energy drift <= 2% over 2,000 steps in closed conducting box', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(closedBox(20, 20, 11), UNDAMPED_FULL_WORLD);
      const ctx = evaluatorContext(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const snap0 = await gpu.readSnapshot();
        const e0 = snapshotEnergy(snap0, ctx).total;
        expectPositiveNorm('F6.1 initial total energy E0', e0);

        gpu.step(2000);

        const snap1 = await gpu.readSnapshot();
        const e1 = snapshotEnergy(snap1, ctx).total;
        const drift = Math.abs(e1 / e0 - 1);
        expect(drift).toBeLessThan(0.02);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('F6.2: Conservative energy exchange between particles and EM Yee grid over 100 steps', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(closedBox(16, 16, 12), UNDAMPED_FULL_WORLD);
      const ctx = evaluatorContext(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const snap0 = await gpu.readSnapshot();
        const e0 = snapshotEnergy(snap0, ctx);
        expectPositiveNorm('F6.2 initial total energy', e0.total);

        gpu.step(100);

        const snap1 = await gpu.readSnapshot();
        const e1 = snapshotEnergy(snap1, ctx);
        expectPositiveNorm('F6.2 kineticElectrons', e1.kineticElectrons);
        expectPositiveNorm('F6.2 field energy', e1.field);
        expectPositiveNorm(
          'F6.2 kinetic energy exchange |dEk|',
          Math.abs(e1.kineticElectrons - e0.kineticElectrons),
        );
        expectPositiveNorm(
          'F6.2 field energy exchange |dEf|',
          Math.abs(e1.field - e0.field),
        );
        expect(Math.abs(e1.total / e0.total - 1)).toBeLessThan(0.05);
      } finally {
        gpu.destroy();
      }
    });
  });

});
