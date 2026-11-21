/**
 * @module tests/gpu/tier1-conservation.test.ts — ADR-0021 Tier 1 Rank 1 & Rank 3 closed-box symplectic energy conservation (`F6.1`, `F6.2`, `F6.3`) on `WebGPUEngine` and `evaluators.ts`.
 * @scope Verifies `F6.1` (2,000-step closed-box energy drift `< 0.02` at seed 11), `F6.2` (100-step particle-field energy exchange `< 0.05` at seed 12), and `F6.3` (50-time-unit `dt`-convergence of closed-box `K = 0.6` energy drift slope across seeds `11, 12, 13` with `|fineK.slope| < 2.0e-4`, `|fineK.slope| <= 0.5 * |coarseK.slope|`, and `< 0.05` 100-step bound).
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

  it(
    'F6.3: Closed-box K = 0.6 secular energy drift slope halves from dt = 0.025 to dt = 0.0125 (< 2.0e-4) over 50 time units across seeds 11..13 and stays < 0.05 over 100 steps',
    async () => {
      await withValidationScope(device, async () => {
        const T_END = 50;
        const SAMPLE_T = 0.625;

        async function runClosedBox(
          seed: number,
          dt: number,
          K: number,
        ): Promise<{ slope: number; max100: number; uf0: number }> {
          const state = buildSimState(closedBox(20, 20, seed), {
            ...UNDAMPED_FULL_WORLD,
            fermiPressure: K,
            dt,
          });
          const ctx = evaluatorContext(state);
          const gpu = await WebGPUEngine.create(device, state);
          try {
            const totalSteps = Math.round(T_END / dt);
            const every = Math.round(SAMPLE_T / dt);
            const ts: number[] = [];
            const es: number[] = [];
            const s0 = snapshotEnergy(await gpu.readSnapshot(), ctx);
            expectPositiveNorm(`F6.3 E0 seed=${seed} dt=${dt} K=${K}`, s0.total);
            ts.push(0);
            es.push(s0.total);

            let done = 0;
            let max100 = 0;
            for (let k = 0; k < 4; k++) {
              gpu.step(25);
              done += 25;
              const e = snapshotEnergy(await gpu.readSnapshot(), ctx);
              max100 = Math.max(max100, Math.abs(e.total / s0.total - 1));
              ts.push(done * dt);
              es.push(e.total);
            }
            while (done < totalSteps) {
              const n = Math.min(every, totalSteps - done);
              gpu.step(n);
              done += n;
              const e = snapshotEnergy(await gpu.readSnapshot(), ctx);
              ts.push(done * dt);
              es.push(e.total);
            }

            const pts = ts
              .map((t, i) => [t, es[i]! / s0.total - 1] as const)
              .filter(([t]) => t >= 6.25);
            const mt = pts.reduce((a, [t]) => a + t, 0) / pts.length;
            const me = pts.reduce((a, [, e]) => a + e, 0) / pts.length;
            const num = pts.reduce((a, [t, e]) => a + (t - mt) * (e - me), 0);
            const den = pts.reduce((a, [t]) => a + (t - mt) ** 2, 0);
            return { slope: num / den, max100, uf0: s0.fermi };
          } finally {
            gpu.destroy();
          }
        }

        for (const seed of [11, 12, 13]) {
          const coarseK = await runClosedBox(seed, 0.025, 0.6);
          const fineK = await runClosedBox(seed, 0.0125, 0.6);

          expectPositiveNorm(`F6.3 seed=${seed} U_F(0)`, coarseK.uf0);
          expectPositiveNorm(`F6.3 seed=${seed} |coarseK.slope|`, Math.abs(coarseK.slope));
          expect(coarseK.max100, `F6.3 seed=${seed} 100-step max |E/E0 - 1|`).toBeLessThan(0.05);
          expect(
            Math.abs(fineK.slope),
            `F6.3 seed=${seed} |fineK.slope|=${Math.abs(fineK.slope)}`,
          ).toBeLessThan(2.0e-4);
          expect(
            Math.abs(fineK.slope),
            `F6.3 seed=${seed} |fineK.slope|=${Math.abs(fineK.slope)} vs 0.5*|coarseK.slope|=${0.5 * Math.abs(coarseK.slope)}`,
          ).toBeLessThanOrEqual(0.5 * Math.abs(coarseK.slope));
        }
      });
    },
    480_000,
  );
});
