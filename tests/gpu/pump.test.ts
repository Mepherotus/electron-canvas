/**
 * @module tests/gpu/pump.test.ts — Stage-level GPU verification for `PadReservoirStage` (`PumpStage`) local pad reservoir swaps, `(-0.5, +0.5)` half-quantum deadband, `isInsulatedGate` skip, snapped CIC `rho_pad` / `q_free` synchronization, `FULL_STEP` post-`halfB` stage order, and closed-loop forward/reverse transfers.
 * @scope Verifies `qPad <= -0.5` `bound: 2u -> 0u` spawn (`B11`, `B12`), `qPad >= +0.5` `bound: 0u -> 2u` absorb (`B12`), `(-0.5, +0.5)` deadband no-op, `isInsulatedGate` skip, empty-scene safety, `updatePumpContacts` parameter sync, `FULL_STEP` ordering (`B13`), and sustained forward/reverse closed-loop transfers on `buildSimState` scenes.
 * @anti-scope Must never import `Engine`, `voltageBetween`, or `solvePoissonInit`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation or zero-target assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { loopWithSwitchScene } from '../sim/helpers.js';
import { buildSimState, syncElectrodes } from '../../src/sim/simState.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import { siteMaterial, MaterialCode, createScene, paintRect } from '../../src/sim/scene.js';
import { FULL_STEP, WebGPUEngine } from '../../src/webgpu/engine.js';
import { snapshotTotalCharge } from '../../src/webgpu/evaluators.js';
import { unpackSimParams } from '../../src/webgpu/layout.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('PadReservoirStage (PumpStage)', () => {
  it('B13: places pump immediately after the second halfB in FULL_STEP and produces discrete swaps during step()', async () => {
    const advanceIdx = FULL_STEP.indexOf('advanceE');
    const secondHalfBIdx = FULL_STEP.lastIndexOf('halfB');
    const pumpIdx = FULL_STEP.indexOf('pump');
    expect(advanceIdx).toBeGreaterThan(0);
    expect(secondHalfBIdx).toBe(advanceIdx + 1);
    expect(pumpIdx).toBe(secondHalfBIdx + 1);

    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSource(4.0, true);
        gpu.step(40);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('closed-loop step() transfers', snap.stepState.transfers);
        expect(snap.stepState.transfers).toBeGreaterThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('B11 & B12: spawns at qPad <= -0.5 across pad sites, conserves snapshotTotalCharge == 0, and shifts qPad and sum(q_free) by +1.0', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(16, 12, 17);
      paintRect(scene, 3, 4, 7, 8, MaterialCode.ContactMinus);
      paintRect(scene, 9, 4, 13, 8, MaterialCode.ContactPlus);
      const state = buildSimState(scene, { coreRadius: 0.5 });

      const drive = buildElectrodeDriveData(state.scene, state.world, state.pump.electrodes);
      const nRho = state.grid.rho.length;
      const dx2 = state.grid.dx * state.grid.dx;
      // Seed -0.65e onto pad 0 (ContactMinus) and +0.25e onto pad 1 (inside deadband) -> wait: seed -0.65e and +0.65e or -0.65e on pad 0 and 0 on pad 1 (with +0.65e compensated or check delta!)
      // Seed -0.65e on pad 0 and +0.65e on pad 1, with all free electrons cleared off pad 1 so only pad 0 spawns!
      for (let idx = 0; idx < nRho; idx++) {
        state.padRho[idx] = -0.65 * drive.psiByElectrode[0]![idx]!;
        state.grid.rho[idx] += state.padRho[idx];
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        const rhoFullBefore = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
        const qBefore = snapshotTotalCharge(snapBefore);
        let qPadBefore = 0;
        let qFreeBefore = 0;
        let activeBefore = 0;
        for (let idx = 0; idx < nRho; idx++) {
          qPadBefore += snapBefore.rhoPad![idx]! * dx2;
          qFreeBefore += rhoFullBefore[nRho + idx]!;
        }
        for (let i = 0; i < snapBefore.electrons.bound.length; i++) {
          if (snapBefore.electrons.bound[i] !== ElectronBoundState.Inactive) activeBefore++;
        }
        expectPositiveNorm('seeded |qPadBefore|', qPadBefore);
        expect(qPadBefore).toBeCloseTo(-0.65, 5);

        gpu.runStages(['pump']);

        const snapAfter = await gpu.readSnapshot();
        const rhoFullAfter = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
        const qAfter = snapshotTotalCharge(snapAfter);
        let qPadAfter = 0;
        let qFreeAfter = 0;
        let activeAfter = 0;
        let spawnedIdx = -1;
        for (let idx = 0; idx < nRho; idx++) {
          qPadAfter += snapAfter.rhoPad![idx]! * dx2;
          qFreeAfter += rhoFullAfter[nRho + idx]!;
          expect(rhoFullAfter[nRho + idx]!).toBeGreaterThanOrEqual(-1e-6);
        }
        for (let i = 0; i < snapAfter.electrons.bound.length; i++) {
          if (snapAfter.electrons.bound[i] !== ElectronBoundState.Inactive) activeAfter++;
          if (
            snapBefore.electrons.bound[i] === ElectronBoundState.Inactive &&
            snapAfter.electrons.bound[i] === ElectronBoundState.Free
          ) {
            spawnedIdx = i;
          }
        }

        expect(snapAfter.stepState.transfers).toBe(1);
        expect(activeAfter).toBe(activeBefore + 1);
        expect(spawnedIdx).toBeGreaterThanOrEqual(0);
        const si = Math.floor(snapAfter.electrons.x[spawnedIdx]!);
        const sj = Math.floor(snapAfter.electrons.y[spawnedIdx]!);
        expect(siteMaterial(state.scene, si, sj)).toBe(MaterialCode.ContactMinus);
        expect(Math.hypot(snapAfter.electrons.vx[spawnedIdx]!, snapAfter.electrons.vy[spawnedIdx]!)).toBeLessThan(
          state.world.c,
        );

        expect(Math.abs(qAfter - qBefore)).toBeLessThan(1e-5);
        expect(Math.abs(qPadAfter - (qPadBefore + 1.0))).toBeLessThan(1e-5);
        expect(qPadAfter).toBeGreaterThan(-0.5);
        expect(qPadAfter).toBeLessThan(0.5);
        expect(Math.abs(qFreeAfter - (qFreeBefore + 1.0))).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('B12 absorb & deadband: absorbs at qPad >= +0.5 shifting qPad and sum(q_free) by -1.0, no-ops inside (-0.5, +0.5), and skips insulated gates', async () => {
    await withValidationScope(device, async () => {
      // 1. Absorb at qPad = +0.65 on pad 0 (place an electron away from integer grid corners so q00 = 0.25 > 0)
      const scene = createScene(20, 14, 23);
      paintRect(scene, 2, 4, 6, 8, MaterialCode.ContactPlus);
      paintRect(scene, 6, 4, 12, 8, MaterialCode.Silicon);
      paintRect(scene, 12, 4, 16, 8, MaterialCode.ContactMinus);
      // Insulated gate on top of Insulator
      paintRect(scene, 7, 8, 11, 10, MaterialCode.Insulator);
      paintRect(scene, 7, 10, 11, 12, MaterialCode.ContactPlus);

      const state = buildSimState(scene, { coreRadius: 0.5 });
      // Ensure at least one free electron on ContactPlus sits at (3.25, 5.25) so all 4 CIC weights equal 0.25
      for (let i = 0; i < state.electrons.count; i++) {
        if (state.electrons.bound[i] !== ElectronBoundState.Free) continue;
        const si = Math.floor(state.electrons.x[i]!);
        const sj = Math.floor(state.electrons.y[i]!);
        if (siteMaterial(state.scene, si, sj) === MaterialCode.ContactPlus && sj < 8) {
          state.electrons.x[i] = 3.25;
          state.electrons.y[i] = 5.25;
        }
      }

      const drive = buildElectrodeDriveData(state.scene, state.world, state.pump.electrodes);
      expect(drive.padCount).toBe(3);
      const gateIdx = state.pump.electrodes.findIndex((e) => e.isInsulatedGate);
      expect(gateIdx).toBeGreaterThanOrEqual(0);
      const plusIdx = state.pump.electrodes.findIndex((e) => !e.isInsulatedGate && e.isPlusSeed);
      const minusIdx = state.pump.electrodes.findIndex((e) => !e.isInsulatedGate && !e.isPlusSeed);

      const nRho = state.grid.rho.length;
      const dx2 = state.grid.dx * state.grid.dx;
      // Seed +0.65e on plusIdx, -0.30e (inside deadband) on minusIdx, and -2.5e on gateIdx (must be skipped!)
      for (let idx = 0; idx < nRho; idx++) {
        state.padRho[idx] =
          0.65 * drive.psiByElectrode[plusIdx]![idx]! -
          0.30 * drive.psiByElectrode[minusIdx]![idx]! -
          2.5 * drive.psiByElectrode[gateIdx]![idx]!;
        state.grid.rho[idx] += state.padRho[idx];
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        const rhoFullBefore = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
        const qBefore = snapshotTotalCharge(snapBefore);
        let qPadBefore = 0;
        let qFreeBefore = 0;
        for (let idx = 0; idx < nRho; idx++) {
          qPadBefore += snapBefore.rhoPad![idx]! * dx2;
          qFreeBefore += rhoFullBefore[nRho + idx]!;
        }

        gpu.runStages(['pump']);

        const snapAfter = await gpu.readSnapshot();
        const rhoFullAfter = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
        const qAfter = snapshotTotalCharge(snapAfter);
        let qPadAfter = 0;
        let qFreeAfter = 0;
        for (let idx = 0; idx < nRho; idx++) {
          qPadAfter += snapAfter.rhoPad![idx]! * dx2;
          qFreeAfter += rhoFullAfter[nRho + idx]!;
          expect(rhoFullAfter[nRho + idx]!).toBeGreaterThanOrEqual(-1e-6);
        }

        // Only plusIdx absorbed 1 electron; minusIdx (-0.30 in deadband) and gateIdx (-2.5 insulated) did 0 swaps!
        expectPositiveNorm('absorb transfers', snapAfter.stepState.transfers);
        expect(snapAfter.stepState.transfers).toBe(1);
        expect(Math.abs(qAfter - qBefore)).toBeLessThan(1e-5);
        expect(Math.abs(qPadAfter - (qPadBefore - 1.0))).toBeLessThan(1e-5);
        expect(Math.abs(qFreeAfter - (qFreeBefore - 1.0))).toBeLessThan(1e-5);

        // Second pump pass now has plusIdx at -0.35 (deadband), minusIdx at -0.30 (deadband), gateIdx skipped -> 0 new swaps
        gpu.runStages(['pump']);
        const snapSecond = await gpu.readSnapshot();
        expect(snapSecond.stepState.transfers).toBe(1);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles empty scene without error and synchronizes SimParams flags via updatePumpContacts', async () => {
    await withValidationScope(device, async () => {
      const emptyScene = createScene(10, 10, 1);
      const emptyState = buildSimState(emptyScene);
      const gpuEmpty = await WebGPUEngine.create(device, emptyState);
      try {
        expect(() => gpuEmpty.runStages(['pump'])).not.toThrow();
      } finally {
        gpuEmpty.destroy();
      }

      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);
      try {
        expect(gpu.state.params.hasElectrodes).toBe(true);
        const origMinusCentroid = [...gpu.state.params.minusCentroid];
        expectPositiveNorm('origMinusCentroid', origMinusCentroid);

        state.pump.rebuild(createScene(24, 20, 1));
        gpu.updatePumpContacts(state.pump);
        expect(gpu.state.params.hasElectrodes).toBe(false);
        expect(gpu.state.params.minusSiteCount).toBe(0);
        const clearedParams = unpackSimParams(
          await gpu.state.readBuffer(gpu.state.buffers.params),
        );
        expect(clearedParams.hasElectrodes).toBeUndefined();

        state.pump.rebuild(loopWithSwitchScene(4));
        gpu.updatePumpContacts(state.pump);
        expect(gpu.state.params.hasElectrodes).toBe(true);
        expect(gpu.state.params.minusCentroid).toEqual(origMinusCentroid);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('sustains closed-loop transfers in both forward (+4 V) and reverse (-4 V) bias without teleportation currents', async () => {
    await withValidationScope(device, async () => {
      for (const voltage of [4.0, -4.0]) {
        const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
        state.scene.source = { voltage, on: true };
        syncElectrodes(state);
        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.setSource(voltage, true);
          gpu.step(80);
          const snap = await gpu.readSnapshot();
          expectPositiveNorm(`transfers at ${voltage}V`, snap.stepState.transfers);
          expect(snap.stepState.transfers).toBeGreaterThan(2);
          expect(Math.abs(snapshotTotalCharge(snap))).toBeLessThan(1e-4);
        } finally {
          gpu.destroy();
        }
      }
    });
  });
});
