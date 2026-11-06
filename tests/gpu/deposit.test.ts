/**
 * @module tests/gpu/deposit.test.ts — Stage-level GPU verification for `DepositStage` exact integer and floating-point charge continuity, 32-bit accumulator headroom, and `runStages(['deposit'])`.
 * @scope Verifies exact fixed-point (`CHARGE_SCALE = 131072`) discrete continuity and `continuityResidual` across random and multi-cell particle displacements, accumulator zeroing on `encodeConvert`, 32-bit headroom on dense scenes, and `WebGPUEngine.runStages(['deposit'])` on `buildSimState` scenes.
 * @anti-scope Single-electron bilinear deposit weight oracle lives in `tests/gpu/tier1-particles.test.ts`; must never import `Engine`, `FieldGrid`, or CPU `deposit*` routines.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY continuity or zeroed-accumulator assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0007-exact-2d-continuity-current-deposition.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene } from './helpers/scenes.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DepositStage } from '../../src/webgpu/stages/deposit.js';
import { continuityResidual } from '../../src/webgpu/evaluators.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('DepositStage', () => {
  it('conserves integer and floating-point charge continuity under random and long moves', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene(42));
      const gpu = await WebGPUEngine.create(device, state);
      const dep = await DepositStage.create(gpu.state);

      try {
        const W = state.scene.width;
        const H = state.scene.height;
        const { nx, ny, dx } = state.grid;
        const dt = state.world.dt;
        const nEx = nx * (ny + 1);
        const nEy = (nx + 1) * ny;
        const nRho = (nx + 1) * (ny + 1);
        const CHARGE_SCALE = 131072;

        const P0ex = state.electrons.x.slice();
        const P0ey = state.electrons.y.slice();
        const P0nx = state.nuclei.x.slice();
        const P0ny = state.nuclei.y.slice();

        const rng = mulberry32(12345);
        const P1ex = new Float32Array(state.electrons.count);
        const P1ey = new Float32Array(state.electrons.count);
        for (let i = 0; i < state.electrons.count; i++) {
          const dpx = (rng() * 2 - 1) * 0.1;
          const dpy = (rng() * 2 - 1) * 0.1;
          P1ex[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + dpx));
          P1ey[i] = Math.min(H - 0.01, Math.max(0.01, P0ey[i] + dpy));
        }
        const longCount = Math.min(10, state.electrons.count);
        for (let i = 0; i < longCount; i++) {
          P1ex[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + 3.0));
        }

        const P1nx = new Float32Array(state.nuclei.count);
        const P1ny = new Float32Array(state.nuclei.count);
        for (let k = 0; k < state.nuclei.count; k++) {
          const dpx = (rng() * 2 - 1) * 0.1;
          const dpy = (rng() * 2 - 1) * 0.1;
          P1nx[k] = Math.min(W - 0.01, Math.max(0.01, P0nx[k] + dpx));
          P1ny[k] = Math.min(H - 0.01, Math.max(0.01, P0ny[k] + dpy));
        }

        // 1. Upload P0 with old = P0, run encodeParticles, read a0
        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: P0nx,
          nucleusY: P0ny,
        });
        gpu.state.runPass((pass) => dep.encodeParticles(pass));
        const a0 = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));

        let totalRho0 = 0;
        const rhoBase = nEx + nEy;
        for (let idx = 0; idx < nRho; idx++) {
          totalRho0 += a0[rhoBase + idx];
        }
        let sumNucleiQ = 0;
        for (let k = 0; k < state.nuclei.count; k++) {
          sumNucleiQ += state.nuclei.charge[k];
        }
        const expectedCharge = CHARGE_SCALE * (sumNucleiQ - state.electrons.count);
        expect(totalRho0).toBe(expectedCharge);

        gpu.state.runPass((pass) => dep.encodeConvert(pass));
        const rho0Gpu = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.rho),
          0,
          nRho,
        );

        // 2. Write P1 into state arrays, upload with old = P0, run encodeParticles, read a1
        state.electrons.x.set(P1ex);
        state.electrons.y.set(P1ey);
        state.nuclei.x.set(P1nx);
        state.nuclei.y.set(P1ny);
        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: P0nx,
          nucleusY: P0ny,
        });
        gpu.state.runPass((pass) => dep.encodeParticles(pass));
        const a1 = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));

        // 3. Check exact integer discrete continuity at every grid node
        let mismatches = 0;
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            const rhoIdx = rhoBase + j * (nx + 1) + i;
            const rho0 = a0[rhoIdx];
            const rho1 = a1[rhoIdx];

            const jxCurr = i < nx ? a1[j * nx + i] : 0;
            const jxPrev = i > 0 ? a1[j * nx + (i - 1)] : 0;

            const jyCurr = j < ny ? a1[nEx + j * (nx + 1) + i] : 0;
            const jyPrev = j > 0 ? a1[nEx + (j - 1) * (nx + 1) + i] : 0;

            const continuity = rho1 - rho0 + (jxCurr - jxPrev) + (jyCurr - jyPrev);
            if (continuity !== 0) {
              mismatches++;
            }
          }
        }
        expect(mismatches).toBe(0);

        // 4. Run encodeConvert, verify accumulator zeroed and floating-point continuityResidual
        gpu.state.runPass((pass) => dep.encodeConvert(pass));

        const accumZeroed = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));
        for (let i = 0; i < accumZeroed.length; i++) {
          expect(accumZeroed[i]).toBe(0);
        }

        const fieldJBuf = await gpu.state.readBuffer(gpu.state.buffers.fieldJ);
        const rhoBuf = await gpu.state.readBuffer(gpu.state.buffers.rho);
        const jxGpu = new Float32Array(fieldJBuf, 0, nEx);
        const jyGpu = new Float32Array(fieldJBuf, nEx * 4, nEy);
        const rhoGpu = new Float32Array(rhoBuf, 0, nRho);

        expectPositiveNorm('rho0Gpu', rho0Gpu);
        expectPositiveNorm('jxGpu', jxGpu);
        expectPositiveNorm('jyGpu', jyGpu);
        expectPositiveNorm('rhoGpu', rhoGpu);

        const contRes = continuityResidual(
          a0.subarray(rhoBase, rhoBase + nRho),
          a1.subarray(rhoBase, rhoBase + nRho),
          a1.subarray(0, nEx),
          a1.subarray(nEx, nEx + nEy),
          nx,
          ny,
        );
        expect(contRes).toBe(0);
        expect(
          Math.abs(rhoGpu[0] - a1[rhoBase] / (CHARGE_SCALE * dx * dx)) +
            Math.abs(jxGpu[0] - a1[0] / (CHARGE_SCALE * dx * dt)),
        ).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('keeps accumulator values well within 32-bit integer headroom on dense scenes', async () => {
    await withValidationScope(device, async () => {
      const denseScene = createScene(34, 34, 1);
      paintRect(denseScene, 2, 2, 32, 32, MaterialCode.Insulator);
      const state = buildSimState(denseScene);
      const gpu = await WebGPUEngine.create(device, state);
      const dep = await DepositStage.create(gpu.state);

      try {
        const W = state.scene.width;
        const H = state.scene.height;
        const P0ex = state.electrons.x.slice();
        const P0ey = state.electrons.y.slice();
        const P0nx = state.nuclei.x.slice();
        const P0ny = state.nuclei.y.slice();

        const rng = mulberry32(9999);
        for (let i = 0; i < state.electrons.count; i++) {
          state.electrons.x[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + (rng() * 2 - 1) * 0.3));
          state.electrons.y[i] = Math.min(H - 0.01, Math.max(0.01, P0ey[i] + (rng() * 2 - 1) * 0.3));
        }
        for (let k = 0; k < state.nuclei.count; k++) {
          state.nuclei.x[k] = Math.min(W - 0.01, Math.max(0.01, P0nx[k] + (rng() * 2 - 1) * 0.3));
          state.nuclei.y[k] = Math.min(H - 0.01, Math.max(0.01, P0ny[k] + (rng() * 2 - 1) * 0.3));
        }

        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: P0nx,
          nucleusY: P0ny,
        });

        gpu.state.runPass((pass) => dep.encodeParticles(pass));

        const accum = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));
        expectPositiveNorm('accum', accum);

        let maxAbsAccum = 0;
        for (let i = 0; i < accum.length; i++) {
          const val = Math.abs(accum[i]);
          if (val > maxAbsAccum) {
            maxAbsAccum = val;
          }
        }

        expect(maxAbsAccum).toBeGreaterThan(0);
        expect(maxAbsAccum).toBeLessThan(536870912);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('runs deposit stage via WebGPUEngine.runStages', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene(77));
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.runStages(['deposit']);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.rho', snap.rho);
        expect(snap.rho.length).toBe(state.grid.rho.length);
        expect(snap.jx.length).toBe(state.grid.jx.length);
      } finally {
        gpu.destroy();
      }
    });
  });
});
