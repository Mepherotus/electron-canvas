/**
 * @module tests/gpu/tier1-fields.test.ts — ADR-0021 Tier 1 Rank 2 analytical GPU verification for `FieldStage` (`halfB`, `updateE`, `boundaryE`, `relaxPhiColor0..3`, `couplePhiToE`).
 * @scope Verifies 1D D'Alembert plane-pulse propagation, conducting-wall method-of-images reflection and edge clamping, 1st-order Mur ABC absorption, Ampere current-source injection, 4-color 9-point Mehrstellen discrete eigenmode relaxation, and `dirichletBox` harmonic potential / incremental `E` coupling.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU field steppers; must never pin `jAlpha` (`0.05`) or the global `switchOpen` gate.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual or zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox, dirichletBox } from './helpers/microScenes.js';
import { maxAbsDiff } from './helpers/round.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { FieldStage } from '../../src/webgpu/stages/fields.js';
import { poissonResidual } from '../../src/webgpu/evaluators.js';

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

describe('Tier 1 Rank 2: FieldStage Analytical Oracles', () => {
  it('propagates y-uniform D\'Alembert plane pulse and reflects via conducting-wall method of images', async () => {
    await withValidationScope(device, async () => {
      const W = 60;
      const H = 8;
      const s = 2;
      const x0 = 30;
      const sign = 1;
      const state = buildSimState(vacuumBox(W, H, 'conducting'));
      const { nx, ny, dx } = state.grid;
      const c = state.world.c;
      const dt = state.world.dt;

      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const xBz = (i + 0.5) * dx;
          state.grid.bz[j * nx + i] = gaussian(xBz, x0, s);
        }
        for (let i = 1; i < nx; i++) {
          const xEy = i * dx;
          state.grid.ey[j * (nx + 1) + i] = sign * c * gaussian(xEy, x0, s);
        }
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        // 1. Travelling wave at ct = 25 (before hitting right wall at x = 60)
        const ct1 = 25;
        const steps1 = Math.round(ct1 / (c * dt));
        for (let step = 0; step < steps1; step++) {
          gpu.runStages(['halfB', 'advanceE', 'halfB']);
        }

        const snap1 = await gpu.readSnapshot();
        expectPositiveNorm('snap1.bz', snap1.bz);
        expectPositiveNorm('snap1.ey', snap1.ey);

        const budget1 = (1.2 * ct1 * dx * dx * 1.38) / (24 * s ** 3);
        const expectedBz1 = new Float32Array(snap1.bz.length);
        const expectedEyOverC1 = new Float32Array(snap1.ey.length);
        const actualEyOverC1 = new Float32Array(snap1.ey.length);

        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const xBz = (i + 0.5) * dx;
            expectedBz1[j * nx + i] = gaussian(xBz - sign * ct1, x0, s);
          }
          for (let i = 0; i <= nx; i++) {
            const idx = j * (nx + 1) + i;
            const xEy = i * dx;
            expectedEyOverC1[idx] =
              i === 0 || i === nx ? 0 : sign * gaussian(xEy - sign * ct1, x0, s);
            actualEyOverC1[idx] = snap1.ey[idx] / c;
          }
        }

        expect(maxAbsDiff(snap1.bz, expectedBz1)).toBeLessThan(budget1);
        expect(maxAbsDiff(actualEyOverC1, expectedEyOverC1)).toBeLessThan(budget1);

        // 2. Method-of-images reflection at ct = 75 (Bz even, Ey odd across x = W)
        const ct2 = 75;
        const steps2 = Math.round((ct2 - ct1) / (c * dt));
        for (let step = 0; step < steps2; step++) {
          gpu.runStages(['halfB', 'advanceE', 'halfB']);
        }

        const snap2 = await gpu.readSnapshot();
        expectPositiveNorm('snap2.bz', snap2.bz);
        expectPositiveNorm('snap2.ey', snap2.ey);

        const budget2 = (1.2 * ct2 * dx * dx * 1.38) / (24 * s ** 3);
        const expectedBz2 = new Float32Array(snap2.bz.length);
        const expectedEyOverC2 = new Float32Array(snap2.ey.length);
        const actualEyOverC2 = new Float32Array(snap2.ey.length);

        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const xBz = (i + 0.5) * dx;
            expectedBz2[j * nx + i] =
              gaussian(xBz - ct2, x0, s) + gaussian(2 * W - xBz - ct2, x0, s);
          }
          for (let i = 0; i <= nx; i++) {
            const idx = j * (nx + 1) + i;
            const xEy = i * dx;
            expectedEyOverC2[idx] =
              i === 0 || i === nx
                ? 0
                : gaussian(xEy - ct2, x0, s) - gaussian(2 * W - xEy - ct2, x0, s);
            actualEyOverC2[idx] = snap2.ey[idx] / c;
          }
        }

        expect(maxAbsDiff(snap2.bz, expectedBz2)).toBeLessThan(budget2);
        expect(maxAbsDiff(actualEyOverC2, expectedEyOverC2)).toBeLessThan(budget2);
      } finally {
        gpu.destroy();
      }

      // 3. Seed Ey = 1 on both x walls and assert 0 after one advanceE (kills F5)
      const wallState = buildSimState(vacuumBox(12, 6, 'conducting'));
      const wNx = wallState.grid.nx;
      const wNy = wallState.grid.ny;
      for (let j = 0; j < wNy; j++) {
        wallState.grid.ey[j * (wNx + 1) + 0] = 1.0;
        wallState.grid.ey[j * (wNx + 1) + wNx] = 1.0;
        wallState.grid.ey[j * (wNx + 1) + Math.floor(wNx / 2)] = 0.5;
      }
      const wallGpu = await WebGPUEngine.create(device, wallState);
      try {
        wallGpu.runStages(['advanceE']);
        const wallSnap = await wallGpu.readSnapshot();
        expectPositiveNorm('interior Ey companion', wallSnap.ey);
        for (let j = 0; j < wNy; j++) {
          expect(wallSnap.ey[j * (wNx + 1) + 0]).toBe(0);
          expect(wallSnap.ey[j * (wNx + 1) + wNx]).toBe(0);
        }
      } finally {
        wallGpu.destroy();
      }
    });
  });

  it('absorbs plane pulse at open boundaries via 1st-order Mur ABC (max |Bz| < 0.01 at ct = 40)', async () => {
    await withValidationScope(device, async () => {
      const W = 60;
      const H = 8;
      const s = 2;
      const x0 = 30;
      const state = buildSimState(vacuumBox(W, H, 'absorbing'));
      const { nx, ny, dx } = state.grid;
      const c = state.world.c;
      const dt = state.world.dt;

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
      expectPositiveNorm('initial Bz', state.grid.bz);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const steps = Math.round(40 / (c * dt));
        for (let step = 0; step < steps; step++) {
          gpu.runStages(['halfB', 'advanceE', 'halfB']);
        }
        const snap = await gpu.readSnapshot();
        const maxBz = expectPositiveNorm('post-Mur Bz residual', snap.bz);
        expect(maxBz).toBeLessThan(0.01);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('advances electric field from current source by exact -dt * J / eps0', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(vacuumBox(20, 20, 'conducting'));
      const jxIdx = state.grid.indexJx(10, 10);
      const jyIdx = state.grid.indexJy(12, 12);
      state.grid.jx[jxIdx] = 0.5;
      state.grid.jy[jyIdx] = -0.4;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['advanceE']);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.ex', snap.ex);
        expectPositiveNorm('snap.ey', snap.ey);

        const expectedEx = (-state.world.dt * 0.5) / state.world.epsilon0;
        const expectedEy = (-state.world.dt * -0.4) / state.world.epsilon0;
        expect(Math.abs(snap.ex[jxIdx] - expectedEx)).toBeLessThan(1e-7);
        expect(Math.abs(snap.ey[jyIdx] - expectedEy)).toBeLessThan(1e-7);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('relaxes 4-color 9-point Mehrstellen discrete eigenmode to within 1e-5', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(vacuumBox(8, 8, 'conducting'));
      const { nx, ny, dx } = state.grid;
      const eps0 = state.world.epsilon0;
      const stride = nx + 1;
      const totalNodes = stride * (ny + 1);

      const a = Math.PI / nx;
      const b = Math.PI / ny;
      const lambda = 20 - 8 * (Math.cos(a) + Math.cos(b)) - 4 * Math.cos(a) * Math.cos(b);

      const exactPhi = new Float32Array(totalNodes);
      const rho = new Float32Array(totalNodes);
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const idx = j * stride + i;
          const phiVal = Math.sin(a * i) * Math.sin(b * j);
          exactPhi[idx] = phiVal;
          rho[idx] = (lambda * eps0 * phiVal) / (6 * dx * dx);
        }
      }

      const gpu = await WebGPUEngine.create(device, state);
      const fieldStage = await FieldStage.create(gpu.state);
      try {
        device.queue.writeBuffer(gpu.state.buffers.rho, 0, rho);
        gpu.state.clearBuffer(gpu.state.buffers.phi);

        const phiWorkgroups = Math.ceil(totalNodes / 64);
        gpu.state.runPass((pass) => {
          pass.setBindGroup(0, gpu.state.group0);
          pass.setBindGroup(1, fieldStage.group1);
          for (let sweep = 0; sweep < 250; sweep++) {
            pass.setPipeline(fieldStage.pipelineRelaxPhiColor1);
            pass.dispatchWorkgroups(phiWorkgroups);
            pass.setPipeline(fieldStage.pipelineRelaxPhiColor2);
            pass.dispatchWorkgroups(phiWorkgroups);
            pass.setPipeline(fieldStage.pipelineRelaxPhiColor0);
            pass.dispatchWorkgroups(phiWorkgroups);
            pass.setPipeline(fieldStage.pipelineRelaxPhiColor3);
            pass.dispatchWorkgroups(phiWorkgroups);
          }
        });

        const relaxedPhi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        expectPositiveNorm('relaxedPhi', relaxedPhi);
        expect(maxAbsDiff(relaxedPhi, exactPhi)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('relaxes harmonic dirichletBox, pins electrodes at +-V/2, and couples incremental -grad(phi - phiPrev) once', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(dirichletBox(24, 16, 4), {
        coreRadius: 0.5,
        c: 5,
        dt: 0.02,
        coreRepulsion: 0,
      });
      state.grid.rho.fill(0);
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const zeroPhi = new Float32Array(gpu.state.layout.nRho);
        device.queue.writeBuffer(gpu.state.buffers.phi, 0, zeroPhi);
        device.queue.writeBuffer(gpu.state.buffers.phiPrev, 0, zeroPhi);
        gpu.setSource(4, true);

        for (let step = 0; step < 400; step++) {
          gpu.runStages(['advanceE']);
        }

        const snap1 = await gpu.readSnapshot();
        const phi1 = snap1.phi!;
        expect(phi1).toBeDefined();
        expectPositiveNorm('phi1', phi1);

        const { nx, ny, dx, nodeElectrodeId } = state.grid;
        const stride = nx + 1;

        // 1. Pinned nodes read +2 and -2 within 1e-6 (kills F10)
        let plusCount = 0;
        let minusCount = 0;
        for (let idx = 0; idx < nodeElectrodeId.length; idx++) {
          const elId = nodeElectrodeId[idx];
          if (elId === 1) {
            expect(Math.abs(phi1[idx] - 2.0)).toBeLessThan(1e-6);
            plusCount++;
          } else if (elId === 2) {
            expect(Math.abs(phi1[idx] - -2.0)).toBeLessThan(1e-6);
            minusCount++;
          }
        }
        expect(plusCount).toBeGreaterThan(0);
        expect(minusCount).toBeGreaterThan(0);

        // 2. poissonResidual with nodeElectrodeId as pinned is below 1e-4
        const res = poissonResidual(
          phi1,
          state.grid.rho,
          nx,
          ny,
          dx,
          state.world.epsilon0,
          nodeElectrodeId,
        );
        expect(res).toBeLessThan(1e-4);

        // 3. Antisymmetry phi(i, j) + phi(nx - i, j) within 1e-4
        let maxAsym = 0;
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            const sum = Math.abs(phi1[j * stride + i] + phi1[j * stride + (nx - i)]);
            if (sum > maxAsym) maxAsym = sum;
          }
        }
        expect(maxAsym).toBeLessThan(1e-4);

        // 4. Vacuum Ex = -dphi/dx within 1e-4 at node (nx / 2 - 3, ny / 2)
        const testI = nx / 2 - 3;
        const testJ = ny / 2;
        const exIdx = testJ * nx + testI;
        const dPhiDx = -(phi1[testJ * stride + testI + 1] - phi1[testJ * stride + testI]) / dx;
        expectPositiveNorm('vacuum Ex at test node', snap1.ex[exIdx]);
        expect(Math.abs(snap1.ex[exIdx] - dPhiDx)).toBeLessThan(1e-4);

        // 5. One more advanceE at steady phi leaves Ex unchanged within 1e-5 (kills F9)
        gpu.runStages(['advanceE']);
        const snap2 = await gpu.readSnapshot();
        expect(Math.abs(snap2.ex[exIdx] - snap1.ex[exIdx])).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });
});
