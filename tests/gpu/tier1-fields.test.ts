/**
 * @module tests/gpu/tier1-fields.test.ts — ADR-0021 Tier 1 Rank 1/2 analytical GPU verification for `FieldStage` (`halfB`, `updateE`, `solveTheveninDrive`, `applyBridgeDrive`, `boundaryE`, `relaxPhiColor0..3`), discrete Faraday circulation and magnetic-energy oracles.
 * @scope Verifies 1D D'Alembert plane-pulse propagation, conducting-wall method-of-images reflection and edge clamping, 1st-order Mur ABC absorption, Ampere current-source injection, 4-color 9-point Mehrstellen discrete eigenmode relaxation, collocated `dirichletBox` Thevenin bridge EMF / stability / Gauss conservation (`B5`, `B8`, `B9`), single-electrode grounded-pad closed-form charging (`padCount === 1`), discrete Faraday balance through an interrupted open-`Switch` loop with `100%` Switch unit-cell confinement, and wide hollow-core vs zero-core bifilar magnetic-energy / reverse-kick scaling (`F5`).
 * @anti-scope Must never import `Engine`, lesson presets, or CPU field steppers.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual or zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * - WHEN `FULL_STEP` runs on an interrupted loop with an open `Switch`, THE test SHALL verify `|(Phi_B^{k+1} - Phi_B^k)/dt + 0.5 * (C^k + C^{k+1})| < 1e-5` and exact `Switch` home-cell confinement without position snapping.
 * - WHEN the `F5` loop warmup runs, THE test SHALL advance `1,200` closed steps in `<= 100`-step drained chunks via `stepDrained` and sample the `480` open-switch two-step intervals with `gpu.step(2)` + packed `readSnapshot()` + CPU `evaluateProbe`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox, dirichletBox } from './helpers/microScenes.js';
import { maxAbsDiff } from './helpers/round.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { buildSimState, setSwitchOpen } from '../../src/sim/simState.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { gaussError } from '../../src/sim/poisson.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import { CANONICAL_LESSON_WORLD } from '../../src/sim/world.js';
import { evaluateProbe, type Probe } from '../../src/ui/probes.js';
import { FULL_STEP, WebGPUEngine } from '../../src/webgpu/engine.js';
import {
  evaluatorContext,
  snapshotTotalCharge,
  yeeSubBoxElectricCirculation,
  yeeSubBoxMagneticEnergy,
  yeeSubBoxMagneticFlux,
  type YeeSubBox,
} from '../../src/webgpu/evaluators.js';
import { FieldStage } from '../../src/webgpu/stages/fields.js';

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

async function stepDrained(
  gpu: WebGPUEngine,
  totalSteps: number,
  chunk = 100,
): Promise<void> {
  let done = 0;
  while (done < totalSteps) {
    const k = Math.min(chunk, totalSteps - done);
    gpu.step(k);
    done += k;
    await gpu.state.device.queue.onSubmittedWorkDone();
  }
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
      const state = buildSimState(vacuumBox(W, H, 'absorbing'), { c: 10, dampedWall: false, mirrorBoundaryCore: false });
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

  it('B5, B8 & B9: drives collocated V_bridge(E) == 4.0 V on step 1 and over 400 steps on vacuum dirichletBox while preserving discrete Gauss law and antisymmetry', async () => {
    await withValidationScope(device, async () => {
      const evalBridgeV = (
        ex: Float32Array,
        ey: Float32Array,
        edges: ReadonlyArray<{ edgeIdx: number; gVal: number }>,
        nEx: number,
        dx: number,
      ): number => {
        const dx2 = dx * dx;
        let vBridge = 0;
        for (const { edgeIdx, gVal } of edges) {
          const eVal = edgeIdx < nEx ? ex[edgeIdx]! : ey[edgeIdx - nEx]!;
          vBridge -= gVal * eVal * dx2;
        }
        return vBridge;
      };

      const runVacuumDirichletBox = async (voltage: number) => {
        const state = buildSimState(dirichletBox(24, 16, voltage), {
          coreRadius: 0.5,
          c: 5,
          dt: 0.02,
          coreRepulsion: 0,
        });
        state.grid.rho.fill(0);
        state.padRho.fill(0);
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);
        state.grid.jx.fill(0);
        state.grid.jy.fill(0);

        const drive = buildElectrodeDriveData(
          state.scene,
          state.world,
          state.pump.electrodes,
        );
        expect(drive.branchCount).toBe(1);
        const branchEdges = drive.branches[0]!.edges;
        const nEx = state.grid.nx * (state.grid.ny + 1);
        const dx = state.grid.dx;

        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.setSource(voltage, true);

          // Step 1: exact zero-rInt single-step drive (kills B5 & B9)
          gpu.runStages(['halfB', 'advanceE', 'halfB']);
          const snap1 = await gpu.readSnapshot();
          const v1 = evalBridgeV(snap1.ex, snap1.ey, branchEdges, nEx, dx);
          state.grid.ex.set(snap1.ex);
          state.grid.ey.set(snap1.ey);
          state.grid.rho.set(snap1.rho);
          const g1 = gaussError(state.grid);

          for (let step = 1; step < 399; step++) {
            gpu.runStages(['halfB', 'advanceE', 'halfB']);
          }
          const snap399 = await gpu.readSnapshot();
          const v399 = evalBridgeV(snap399.ex, snap399.ey, branchEdges, nEx, dx);

          gpu.runStages(['halfB', 'advanceE', 'halfB']);
          const snap400 = await gpu.readSnapshot();
          const v400 = evalBridgeV(snap400.ex, snap400.ey, branchEdges, nEx, dx);
          state.grid.ex.set(snap400.ex);
          state.grid.ey.set(snap400.ey);
          state.grid.rho.set(snap400.rho);
          const g400 = gaussError(state.grid);

          return { v1, v399, v400, g1, g400, snap400 };
        } finally {
          gpu.destroy();
        }
      };

      const pos = await runVacuumDirichletBox(4.0);
      const neg = await runVacuumDirichletBox(-4.0);

      expectPositiveNorm('dirichletBox +4V Ex', pos.snap400.ex);
      expect(Math.abs(pos.v1 - 4.0)).toBeLessThan(1e-5);
      expect(Math.abs(pos.v400 - 4.0)).toBeLessThan(1e-5);
      expect(Math.abs(pos.v400 - pos.v399)).toBeLessThan(1e-5);
      expect(Math.abs(pos.v400 + neg.v400)).toBeLessThan(1e-5);
      expect(pos.g1).toBeLessThan(1e-5);
      expect(pos.g400).toBeLessThan(1e-5);
    });
  });

  it('charges a single-electrode grounded pad (padCount === 1) to closed-form C_eff * V_pad while preserving V_bridge and Gauss law', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(16, 12, 3);
      scene.fieldBoundary = 'conducting';
      paintRect(scene, 6, 4, 10, 8, MaterialCode.ContactPlus);
      // discoverElectrodes sets dcVoltage = +0.5 * source.voltage = +2.0 V for a single ContactPlus seed
      scene.source = { voltage: 4.0, on: true };

      const state = buildSimState(scene, {
        coreRadius: 0.5,
        c: 5,
        dt: 0.02,
        coreRepulsion: 0,
      });
      state.grid.rho.fill(0);
      state.padRho.fill(0);
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);
      state.grid.jx.fill(0);
      state.grid.jy.fill(0);

      const drive = buildElectrodeDriveData(
        state.scene,
        state.world,
        state.pump.electrodes,
      );
      expect(drive.padCount).toBe(1);
      expect(drive.branchCount).toBe(1);
      expect(drive.branches[0]!.grounded).toBe(true);

      const vPad = 2.0;
      const cEff = state.world.dt / drive.mMatrix[0]!;
      const nEx = state.grid.nx * (state.grid.ny + 1);
      const dx = state.grid.dx;
      const dx2 = dx * dx;
      const edges = drive.branches[0]!.edges;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSource(4.0, true);
        for (let step = 0; step < 50; step++) {
          gpu.runStages(['halfB', 'advanceE', 'halfB']);
        }
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('grounded pad Ex', snap.ex);
        expectPositiveNorm('grounded pad rhoPad', snap.rhoPad!);

        let vBridge = 0;
        for (const { edgeIdx, gVal } of edges) {
          const eVal = edgeIdx < nEx ? snap.ex[edgeIdx]! : snap.ey[edgeIdx - nEx]!;
          vBridge -= gVal * eVal * dx2;
        }
        expect(Math.abs(vBridge - vPad)).toBeLessThan(1e-5);

        state.grid.ex.set(snap.ex);
        state.grid.ey.set(snap.ey);
        state.grid.rho.set(snap.rho);
        expect(gaussError(state.grid)).toBeLessThan(1e-5);

        let qPad = 0;
        for (let idx = 0; idx < snap.rhoPad!.length; idx++) {
          qPad += snap.rhoPad![idx]! * dx2;
        }
        expect(Math.abs(qPad - cEff * vPad)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it(
    'conserves discrete Faraday circulation, Gauss law and Switch unit-cell confinement through an interrupted open-switch loop',
    async () => {
      await withValidationScope(device, async () => {
        const scene = createScene(36, 24, 1);
        paintRect(scene, 4, 4, 9, 11, MaterialCode.ContactMinus);
        paintRect(scene, 4, 13, 9, 20, MaterialCode.ContactPlus);
        paintRect(scene, 9, 4, 31, 8, MaterialCode.Metal);
        paintRect(scene, 15, 4, 18, 8, MaterialCode.Switch);
        paintRect(scene, 27, 4, 31, 20, MaterialCode.Metal);
        paintRect(scene, 9, 16, 31, 20, MaterialCode.Metal);
        scene.source = { voltage: 8.0, on: true };

        const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD });
        const ctx = evaluatorContext(state);
        const coreBox: YeeSubBox = { i0: 20, i1: 50, j0: 16, j1: 32 };
        const dt = state.world.dt;

        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.setSource(8.0, true);
          // Bridge-stability guard: an 8 V driven loop stays O(1) V/cell, while a
          // sign-flipped Thevenin feedback grows ~1e6x in 20 steps and would wedge
          // the later readback loop; fail fast before the 400-step warmup.
          for (let step = 0; step < 20; step++) {
            gpu.runStages(FULL_STEP);
          }
          const snapGuard = await gpu.readSnapshot();
          let maxExGuard = 0;
          for (const v of snapGuard.ex) maxExGuard = Math.max(maxExGuard, Math.abs(v));
          expect(maxExGuard).toBeLessThan(1e3);
          for (let step = 20; step < 400; step++) {
            gpu.runStages(FULL_STEP);
          }
          const snapClosed = await gpu.readSnapshot();
          const phiClosed = yeeSubBoxMagneticFlux(snapClosed, ctx, coreBox);
          expectPositiveNorm('closed |Phi_B|', phiClosed);
          expect(Math.abs(phiClosed)).toBeGreaterThan(0.5);

          const switchElectrons: Array<{ index: number; homeI: number; homeJ: number }> = [];
          for (let i = 0; i < snapClosed.electrons.x.length; i++) {
            if (snapClosed.electrons.bound[i] !== ElectronBoundState.Free) continue;
            const si = Math.floor(snapClosed.electrons.x[i]!);
            const sj = Math.floor(snapClosed.electrons.y[i]!);
            if (si >= 15 && si < 18 && sj >= 4 && sj < 8) {
              switchElectrons.push({ index: i, homeI: si, homeJ: sj });
            }
          }
          expect(switchElectrons.length).toBeGreaterThanOrEqual(10);

          state.grid.ex.set(snapClosed.ex);
          state.grid.ey.set(snapClosed.ey);
          state.grid.rho.set(snapClosed.rho);
          const gaussBefore = gaussError(state.grid);
          const qBefore = snapshotTotalCharge(snapClosed);

          setSwitchOpen(state, true);
          gpu.setSwitchOpen(true);
          gpu.runStages(FULL_STEP);

          const snapAfter1 = await gpu.readSnapshot();
          state.grid.ex.set(snapAfter1.ex);
          state.grid.ey.set(snapAfter1.ey);
          state.grid.rho.set(snapAfter1.rho);
          const gaussAfter1 = gaussError(state.grid);
          const qAfter1 = snapshotTotalCharge(snapAfter1);
          expect(Math.abs(gaussAfter1 - gaussBefore)).toBeLessThan(1e-5);
          expect(Math.abs(qAfter1 - qBefore)).toBeLessThan(1e-4);

          let phiPrev = yeeSubBoxMagneticFlux(snapAfter1, ctx, coreBox);
          let circPrev = yeeSubBoxElectricCirculation(snapAfter1, ctx, coreBox);
          let maxResidual = 0;
          let maxCirc = Math.abs(circPrev);
          for (let k = 0; k < 112; k++) {
            gpu.runStages(FULL_STEP);
            const snap = await gpu.readSnapshot();
            const phiNext = yeeSubBoxMagneticFlux(snap, ctx, coreBox);
            const circNext = yeeSubBoxElectricCirculation(snap, ctx, coreBox);
            const residual = Math.abs((phiNext - phiPrev) / dt + 0.5 * (circPrev + circNext));
            if (residual > maxResidual) maxResidual = residual;
            const absCirc = Math.abs(circNext);
            if (absCirc > maxCirc) maxCirc = absCirc;
            phiPrev = phiNext;
            circPrev = circNext;
          }
          expect(maxCirc).toBeGreaterThan(0.1);
          expect(maxResidual).toBeLessThan(1e-5);

          const snapFinal = await gpu.readSnapshot();
          let confined = 0;
          for (const rec of switchElectrons) {
            const si = Math.floor(snapFinal.electrons.x[rec.index]!);
            const sj = Math.floor(snapFinal.electrons.y[rec.index]!);
            if (
              si === rec.homeI &&
              sj === rec.homeJ &&
              snapFinal.electrons.bound[rec.index] === ElectronBoundState.Free
            ) {
              confined++;
            }
          }
          expect(confined).toBe(switchElectrons.length);
        } finally {
          gpu.destroy();
        }
      });
    },
    60_000,
  );

  it(
    'stores >= 3x magnetic energy and produces >= 3x reverse inductive kick in a wide hollow-core loop vs a zero-core bifilar hairpin',
    async () => {
      await withValidationScope(device, async () => {
        interface LoopResult {
          uB: number;
          maxReverseBackEmf: number;
        }

        const measureLoop = async (
          paint: (scene: Scene) => void,
          coilRegion: YeeSubBox,
          vTermProbe: Probe,
        ): Promise<LoopResult> => {
          const scene = createScene(84, 52, 1);
          paint(scene);
          scene.source = { voltage: 14.0, on: true };
          const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD });
          const ctx = evaluatorContext(state);
          const gpu = await WebGPUEngine.create(device, state);
          try {
            gpu.setSource(14.0, true);
            // Same fast divergence guard as the Faraday loop: a sign-flipped bridge
            // solve would otherwise hang the 1,200-step warmup before its assertion.
            await stepDrained(gpu, 20);
            const snapGuard = await gpu.readSnapshot();
            let maxExGuard = 0;
            for (const v of snapGuard.ex) maxExGuard = Math.max(maxExGuard, Math.abs(v));
            expect(maxExGuard).toBeLessThan(1e3);
            await stepDrained(gpu, 1180);
            const snapClosed = await gpu.readSnapshot();
            const uB = yeeSubBoxMagneticEnergy(snapClosed, ctx, coilRegion);
            expectPositiveNorm('closed-loop uB', uB);

            setSwitchOpen(state, true);
            gpu.setSwitchOpen(true);
            let maxReverseBackEmf = 0;
            // 480 two-step samples = 960 open steps, matching the L05 collector's 60 x 16-step
            // open frames; the first reverse terminal lobe peaks around step 950.
            for (let batch = 0; batch < 480; batch++) {
              gpu.step(2);
              const snap = await gpu.readSnapshot();
              state.grid.ex.set(snap.ex);
              state.grid.ey.set(snap.ey);
              const vTerm = evaluateProbe(vTermProbe, state);
              if (-vTerm > maxReverseBackEmf) maxReverseBackEmf = -vTerm;
            }
            return { uB, maxReverseBackEmf };
          } finally {
            gpu.destroy();
          }
        };

        const loopRes = await measureLoop(
          (scene) => {
            paintRect(scene, 8, 7, 17, 25, MaterialCode.ContactMinus);
            paintRect(scene, 8, 27, 17, 45, MaterialCode.ContactPlus);
            paintRect(scene, 17, 7, 52, 13, MaterialCode.Metal);
            paintRect(scene, 23, 7, 25, 13, MaterialCode.Switch);
            paintRect(scene, 46, 7, 52, 45, MaterialCode.Metal);
            paintRect(scene, 17, 39, 52, 45, MaterialCode.Metal);
          },
          { i0: 34, i1: 104, j0: 14, j1: 90 },
          { id: 'vt', type: 'voltmeter', label: 'V_t', ax: 30, ay: 10, bx: 30, by: 42 },
        );
        const hpRes = await measureLoop(
          (scene) => {
            paintRect(scene, 8, 19, 17, 25, MaterialCode.ContactMinus);
            paintRect(scene, 8, 25, 17, 26, MaterialCode.Insulator);
            paintRect(scene, 8, 26, 17, 32, MaterialCode.ContactPlus);
            paintRect(scene, 17, 19, 74, 25, MaterialCode.Metal);
            paintRect(scene, 23, 19, 25, 25, MaterialCode.Switch);
            paintRect(scene, 17, 25, 68, 26, MaterialCode.Insulator);
            paintRect(scene, 68, 19, 74, 32, MaterialCode.Metal);
            paintRect(scene, 17, 26, 74, 32, MaterialCode.Metal);
          },
          { i0: 34, i1: 148, j0: 38, j1: 64 },
          { id: 'vt', type: 'voltmeter', label: 'V_t', ax: 30, ay: 22, bx: 30, by: 29 },
        );

        expect(loopRes.uB).toBeGreaterThan(50.0);
        expect(loopRes.uB).toBeGreaterThanOrEqual(3.0 * hpRes.uB);
        expect(loopRes.maxReverseBackEmf).toBeGreaterThan(1.0);
        expect(loopRes.maxReverseBackEmf).toBeGreaterThanOrEqual(
          3.0 * Math.max(hpRes.maxReverseBackEmf, 0.25),
        );
      });
    },
    180_000,
  );
});
