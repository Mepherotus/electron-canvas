/**
 * @module tests/gpu/tier1-convergence.test.ts — ADR-0021 Tier 1 Rank 3 GPU `2^p` spatial and temporal self-convergence tests on smooth fields.
 * @scope Verifies `O(dx^2)` spatial convergence of 1D D'Alembert plane-pulse propagation in `FieldStage` (`dx = 0.5, 0.25, 0.125`) and `O(dt^2)` temporal phase convergence of relativistic Boris cyclotron gyration in `PushStage` (`dt = 0.04, 0.02, 0.01, 0.005`), stopping before the `f32` precision floor.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU solver routines; must never run `dt = 0.0025` where `f32` roundoff dominates truncation error.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY convergence error series SHALL verify positive companion norms via `expectPositiveNorm` and assert successive error ratios in `[3.5, 4.5]`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox } from './helpers/microScenes.js';
import { maxAbsDiff } from './helpers/round.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function gaussian(x: number, x0: number, s: number): number {
  const z = (x - x0) / s;
  return Math.exp(-0.5 * z * z);
}

describe('Tier 1 Rank 3: GPU 2^p Self-Convergence', () => {
  it('converges spatially as O(dx^2) on a y-uniform D\'Alembert plane pulse across dx = 0.5, 0.25, 0.125', async () => {
    await withValidationScope(device, async () => {
      const dxList = [0.5, 0.25, 0.125];
      const c = 5;
      const s = 2;
      const x0 = 15;
      const ct = 25;
      const errors: number[] = [];

      for (const dx of dxList) {
        const dt = (0.2 * dx) / c;
        const state = buildSimState(vacuumBox(60, 4, 'conducting'), {
          dx,
          c,
          dt,
        });
        const { nx, ny } = state.grid;

        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const xBz = (i + 0.5) * dx;
            state.grid.bz[j * nx + i] = gaussian(xBz, x0, s);
          }
          for (let i = 1; i < nx; i++) {
            const xEy = i * dx;
            state.grid.ey[j * (nx + 1) + i] = c * gaussian(xEy, x0, s);
          }
        }

        const gpu = await WebGPUEngine.create(device, state);
        try {
          const steps = Math.round(ct / (c * dt));
          for (let step = 0; step < steps; step++) {
            gpu.runStages(['halfB', 'advanceE', 'halfB']);
          }

          const snap = await gpu.readSnapshot();
          expectPositiveNorm(`snap.bz at dx=${dx}`, snap.bz);

          const expectedBz = new Float32Array(snap.bz.length);
          for (let j = 0; j < ny; j++) {
            for (let i = 0; i < nx; i++) {
              const xBz = (i + 0.5) * dx;
              expectedBz[j * nx + i] = gaussian(xBz - ct, x0, s);
            }
          }

          const err = maxAbsDiff(snap.bz, expectedBz);
          expectPositiveNorm(`pulse error at dx=${dx}`, err);
          errors.push(err);
        } finally {
          gpu.destroy();
        }
      }

      const ratio01 = errors[0] / errors[1];
      const ratio12 = errors[1] / errors[2];
      expect(ratio01).toBeGreaterThanOrEqual(3.5);
      expect(ratio01).toBeLessThanOrEqual(4.5);
      expect(ratio12).toBeGreaterThanOrEqual(3.5);
      expect(ratio12).toBeLessThanOrEqual(4.5);
    });
  });

  it('converges temporally as O(dt^2) on Boris cyclotron phase across dt = 0.04, 0.02, 0.01, 0.005', async () => {
    await withValidationScope(device, async () => {
      const dtList = [0.04, 0.02, 0.01, 0.005];
      const B = 1.0;
      const errors: number[] = [];

      for (const dt of dtList) {
        const state = buildSimState(vacuumBox(16, 16), {
          dt,
          c: 5,
          coreRepulsion: 0,
          heatExchangeRate: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(B);
        state.electrons.add(8, 8, 1.0, 0.0);

        const gpu = await WebGPUEngine.create(device, state);
        try {
          const n = Math.round(1.0 / dt);
          for (let step = 0; step < n; step++) {
            gpu.runStages(['push']);
          }

          const snap = await gpu.readSnapshot();
          const vx = snap.electrons.vx[0];
          const vy = snap.electrons.vy[0];
          const angle = Math.atan2(vy, vx);
          expectPositiveNorm(`cyclotron angle at dt=${dt}`, angle);

          const gamma = 1 / Math.sqrt(1 - 1 / (5 * 5));
          const exactAngle = (n * dt * B) / gamma;
          const err = Math.abs(angle - exactAngle);
          expectPositiveNorm(`cyclotron phase error at dt=${dt}`, err);
          errors.push(err);
        } finally {
          gpu.destroy();
        }
      }

      for (let k = 0; k < errors.length - 1; k++) {
        const ratio = errors[k] / errors[k + 1];
        expect(ratio).toBeGreaterThanOrEqual(3.5);
        expect(ratio).toBeLessThanOrEqual(4.5);
      }
    });
  });
});
