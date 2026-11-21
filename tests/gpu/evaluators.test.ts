/**
 * @module tests/gpu/evaluators.test.ts — Dawn WebGPU tests for standalone GPU evaluators (`snapshotEnergy`, `snapshotTotalCharge`, `snapshotMomentum`, `poissonResidual`, `continuityResidual`), `layout.ts` nuclear velocity decoding (M12), and `withValidationScope` / `expectPositiveNorm` guards.
 * @scope Verifies GPU round-trip decoding on `buildSimState`, Rank 1 action-reaction momentum conservation over 100 `push`-only steps, Rank 1 closed-box energy and charge conservation over 500 full steps, isolated GPU 4-color Mehrstellen `poissonResidual`, and GPU `DepositStage` integer `continuityResidual`.
 * @anti-scope Must never import `Engine`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY zero or bounded-residual target SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene } from './helpers/scenes.js';
import { metalBlockScene } from '../sim/helpers.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import type { WorldSettings } from '../../src/sim/world.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DepositStage } from '../../src/webgpu/stages/deposit.js';
import { FieldStage } from '../../src/webgpu/stages/fields.js';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotTotalCharge,
  snapshotMomentum,
  poissonResidual,
  continuityResidual,
} from '../../src/webgpu/evaluators.js';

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

describe('Dawn GPU evaluators and validation guard', () => {
  it('M12: decodes nucleus vy distinct from vx through GPU readSnapshot round-trip', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 1, 5, 5, MaterialCode.Metal);
      const state = buildSimState(scene);
      const diffs = new Float32Array(state.nuclei.count);
      for (let k = 0; k < state.nuclei.count; k++) {
        state.nuclei.vx[k] = 0.15 * (k + 1);
        state.nuclei.vy[k] = -0.35 * (k + 1);
        diffs[k] = Math.abs(state.nuclei.vy[k] - state.nuclei.vx[k]);
      }
      expectPositiveNorm('nucleus |vy - vx|', diffs);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snap = await gpu.state.readSnapshot();
        for (let k = 0; k < state.nuclei.count; k++) {
          expect(snap.nuclei.vx[k]).toBeCloseTo(state.nuclei.vx[k], 5);
          expect(snap.nuclei.vy[k]).toBeCloseTo(state.nuclei.vy[k], 5);
        }
        const ctx = evaluatorContext(state);
        const p = snapshotMomentum(snap, ctx);
        expectPositiveNorm('pyNuclei', p.pyNuclei);
        expect(p.pyNuclei).not.toBeCloseTo(p.pxNuclei, 1);
      } finally {
        gpu.destroy();
      }
    });
  });

  it(
    'U3: stepped encodeAdvanceE relaxes read-only phi on a charged conducting box without a manual relaxPhi dispatch',
    async () => {
      await withValidationScope(device, async () => {
        const scene = createScene(10, 8, 21);
        scene.fieldBoundary = 'conducting';
        paintRect(scene, 2, 2, 8, 6, MaterialCode.Metal);
        scene.source = { voltage: 3.0, on: true };
        const state = buildSimState(scene);
        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.step(40);
          await gpu.state.device.queue.onSubmittedWorkDone();
          const nx = gpu.state.layout.nx;
          const ny = gpu.state.layout.ny;
          const stride = nx + 1;
          const totalNodes = stride * (ny + 1);
          const phiBuffer = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
          const rhoBuffer = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
          const phi = phiBuffer.slice(0, totalNodes);
          const rho = rhoBuffer.slice(0, totalNodes);
          expectPositiveNorm('stepped diagnostic phi', phi);
          const residual = poissonResidual(
            phi,
            rho,
            nx,
            ny,
            state.world.dx,
            state.world.epsilon0,
          );
          expect(Number.isFinite(residual)).toBe(true);
          expect(residual).toBeLessThan(0.05);
        } finally {
          gpu.destroy();
        }
      });
    },
    120_000,
  );

  it('Rank 1 momentum conservation: |dP_e + dP_n| stays within rounding budget over 100 push-only steps', async () => {
    await withValidationScope(device, async () => {
      const width = 24;
      const height = 24;
      const scene = createScene(width, height, 1);
      paintRect(scene, 0, 0, width, height, MaterialCode.Metal);
      scene.fieldBoundary = 'conducting';

      const state = buildSimState(scene, {
        ...UNDAMPED_FULL_WORLD,
        nucleusSpring: 0,
        fermiPressure: 0,
      });

      let nActive = 0;
      for (let i = 0; i < state.electrons.count; i++) {
        const x = state.electrons.x[i];
        const y = state.electrons.y[i];
        if (Math.min(x, y, width - x, height - y) < 4) {
          state.electrons.bound[i] = ElectronBoundState.Inactive;
          state.electrons.vx[i] = 0;
          state.electrons.vy[i] = 0;
          state.electrons.x[i] = width * 0.5;
          state.electrons.y[i] = height * 0.5;
        } else {
          state.electrons.vx[i] *= 0.25;
          state.electrons.vy[i] *= 0.25;
          nActive++;
        }
      }
      expect(nActive).toBe(256);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const zeroEB = new Float32Array(gpu.state.buffers.fieldEB.size / 4);
        device.queue.writeBuffer(gpu.state.buffers.fieldEB, 0, zeroEB);

        const ctx = evaluatorContext(state);
        const snap0 = await gpu.state.readSnapshot();
        const p0 = snapshotMomentum(snap0, ctx);

        const N = 100;
        for (let step = 0; step < N; step++) {
          gpu.runStages(['push']);
        }

        const snap1 = await gpu.state.readSnapshot();
        const p1 = snapshotMomentum(snap1, ctx);

        const dPeX = p1.pxElectrons - p0.pxElectrons;
        const dPeY = p1.pyElectrons - p0.pyElectrons;
        const dPnX = p1.pxNuclei - p0.pxNuclei;
        const dPnY = p1.pyNuclei - p0.pyNuclei;

        const dPeNorm = Math.hypot(dPeX, dPeY);
        const dPTotalNorm = Math.hypot(dPeX + dPnX, dPeY + dPnY);
        expectPositiveNorm('electron momentum change |dP_e|', dPeNorm);

        let sumMV = 0;
        const me = state.world.electronMass;
        for (let i = 0; i < snap1.electrons.bound.length; i++) {
          if (snap1.electrons.bound[i] !== ElectronBoundState.Inactive) {
            sumMV += me * Math.hypot(snap1.electrons.vx[i], snap1.electrons.vy[i]);
          }
        }
        for (let k = 0; k < snap1.nuclei.mass.length; k++) {
          sumMV += snap1.nuclei.mass[k] * Math.hypot(snap1.nuclei.vx[k], snap1.nuclei.vy[k]);
        }

        const dt = state.world.dt;
        const budget = N * dt * nActive * 9 * Math.pow(2, -17) + N * sumMV * Math.pow(2, -23);
        expect(budget).toBeLessThan(0.1 * dPeNorm);
        expect(dPTotalNorm).toBeLessThanOrEqual(budget);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('Rank 1 energy and charge conservation: |e1 / e0 - 1| < 0.02 and exact charge over 500 steps in conducting box', async () => {
    await withValidationScope(device, async () => {
      const scene = metalBlockScene();
      scene.fieldBoundary = 'conducting';
      const state = buildSimState(scene, UNDAMPED_FULL_WORLD);
      const ctx = evaluatorContext(state);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snap0 = await gpu.state.readSnapshot();
        const e0 = snapshotEnergy(snap0, ctx).total;
        const q0 = snapshotTotalCharge(snap0);
        expectPositiveNorm('initial total energy e0', e0);

        gpu.step(500);

        const snap1 = await gpu.state.readSnapshot();
        const e1 = snapshotEnergy(snap1, ctx).total;
        const q1 = snapshotTotalCharge(snap1);
        const relDrift = Math.abs(e1 / e0 - 1);

        expect(relDrift).toBeLessThan(0.02);
        expect(q1).toBe(q0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('evaluates GPU isolated Mehrstellen poissonResidual and DepositStage continuityResidual with positive companion norms', async () => {
    await withValidationScope(device, async () => {
      // 1. Isolated 4-color Mehrstellen relaxation on GPU (conducting Dirichlet box)
      const scene = createScene(8, 8, 7);
      scene.fieldBoundary = 'conducting';
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      const fieldStage = await FieldStage.create(gpu.state);
      const depStage = await DepositStage.create(gpu.state);

      try {
        const nx = gpu.state.layout.nx;
        const ny = gpu.state.layout.ny;
        const stride = nx + 1;
        const totalNodes = stride * (ny + 1);
        const rho = new Float32Array(totalNodes).fill(0.5);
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

        const phi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        expectPositiveNorm('relaxed phi', phi);
        const pRes = poissonResidual(phi, rho, nx, ny, state.world.dx, state.world.epsilon0);
        expect(pRes).toBeLessThan(1e-4);

        // 1b. Absorbing (open) zero-mean rho pure-Neumann relaxation with corner gauge phi[0] = 0
        const openScene = createScene(6, 6, 8);
        const openState = buildSimState(openScene);
        const openGpu = await WebGPUEngine.create(device, openState);
        const openFieldStage = await FieldStage.create(openGpu.state);
        try {
          const oNx = openGpu.state.layout.nx;
          const oNy = openGpu.state.layout.ny;
          const oStride = oNx + 1;
          const oTotal = oStride * (oNy + 1);
          const zeroMeanRho = new Float32Array(oTotal);
          for (let j = 1; j < oNy; j++) {
            for (let i = 1; i < oNx; i++) {
              zeroMeanRho[j * oStride + i] = 0.25 * (i - j);
            }
          }
          expectPositiveNorm('zeroMeanRho', zeroMeanRho);
          device.queue.writeBuffer(openGpu.state.buffers.rho, 0, zeroMeanRho);
          openGpu.state.clearBuffer(openGpu.state.buffers.phi);

          const oWorkgroups = Math.ceil(oTotal / 64);
          openGpu.state.runPass((pass) => {
            pass.setBindGroup(0, openGpu.state.group0);
            pass.setBindGroup(1, openFieldStage.group1);
            for (let sweep = 0; sweep < 600; sweep++) {
              pass.setPipeline(openFieldStage.pipelineRelaxPhiColor1);
              pass.dispatchWorkgroups(oWorkgroups);
              pass.setPipeline(openFieldStage.pipelineRelaxPhiColor2);
              pass.dispatchWorkgroups(oWorkgroups);
              pass.setPipeline(openFieldStage.pipelineRelaxPhiColor0);
              pass.dispatchWorkgroups(oWorkgroups);
              pass.setPipeline(openFieldStage.pipelineRelaxPhiColor3);
              pass.dispatchWorkgroups(oWorkgroups);
            }
          });

          const openPhi = new Float32Array(await openGpu.state.readBuffer(openGpu.state.buffers.phi));
          expectPositiveNorm('relaxed pure-Neumann phi', openPhi);
          expect(openPhi[0]).toBe(0);
          const openRes = poissonResidual(
            openPhi,
            zeroMeanRho,
            oNx,
            oNy,
            openState.world.dx,
            openState.world.epsilon0,
          );
          expect(openRes).toBeLessThan(1e-4);
        } finally {
          openGpu.destroy();
        }

        // 2. Integer Esirkepov continuity residual on DepositStage
        const stateMix = buildSimState(mixedScene(11));
        const gpuMix = await WebGPUEngine.create(device, stateMix);
        const depMix = await DepositStage.create(gpuMix.state);
        try {
          const mNx = gpuMix.state.layout.nx;
          const mNy = gpuMix.state.layout.ny;
          const nEx = gpuMix.state.layout.nEx;
          const nEy = gpuMix.state.layout.nEy;
          const nRho = gpuMix.state.layout.nRho;
          const rhoBase = nEx + nEy;

          const p0ex = stateMix.electrons.x.slice();
          const p0ey = stateMix.electrons.y.slice();
          const p0nx = stateMix.nuclei.x.slice();
          const p0ny = stateMix.nuclei.y.slice();

          gpuMix.state.clearBuffer(gpuMix.state.buffers.accum);
          gpuMix.state.uploadParticles(stateMix, {
            electronX: p0ex,
            electronY: p0ey,
            nucleusX: p0nx,
            nucleusY: p0ny,
          });
          gpuMix.state.runPass((pass) => depMix.encodeParticles(pass));
          const a0 = new Int32Array(await gpuMix.state.readBuffer(gpuMix.state.buffers.accum));
          const rho0 = a0.subarray(rhoBase, rhoBase + nRho);

          for (let i = 0; i < stateMix.electrons.count; i++) {
            stateMix.electrons.x[i] = Math.min(
              stateMix.scene.width - 0.05,
              Math.max(0.05, p0ex[i] + 0.12 * Math.cos(i + 1)),
            );
            stateMix.electrons.y[i] = Math.min(
              stateMix.scene.height - 0.05,
              Math.max(0.05, p0ey[i] + 0.12 * Math.sin(i + 1)),
            );
          }
          gpuMix.state.clearBuffer(gpuMix.state.buffers.accum);
          gpuMix.state.uploadParticles(stateMix, {
            electronX: p0ex,
            electronY: p0ey,
            nucleusX: p0nx,
            nucleusY: p0ny,
          });
          gpuMix.state.runPass((pass) => depMix.encodeParticles(pass));
          const a1 = new Int32Array(await gpuMix.state.readBuffer(gpuMix.state.buffers.accum));
          const jx = a1.subarray(0, nEx);
          const jy = a1.subarray(nEx, nEx + nEy);
          const rho1 = a1.subarray(rhoBase, rhoBase + nRho);

          expectPositiveNorm('accum jx', jx);
          expectPositiveNorm('accum jy', jy);
          expect(continuityResidual(rho0, rho1, jx, jy, mNx, mNy)).toBe(0);
        } finally {
          gpuMix.destroy();
        }
      } finally {
        void depStage;
        gpu.destroy();
      }
    });
  });
});
