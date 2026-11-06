/**
 * @module tests/gpu/pump.test.ts — Stage-level GPU verification for `PumpStage` terminal transfers, uniform-field voltage measurement, 5-step cooldown, contact synchronization, and conductor-boundary injection.
 * @scope Verifies forward/reverse electron transfers between `ContactPlus` and `ContactMinus`, closed-form `-int E.dl` voltage measurement (`lastVMeas`), 4-vs-5 step cooldown boundary enforcement, `hasSmoothed` reset, `updatePumpContacts`, `hasElectrodes`, and boundary-edge injection on `buildSimState` scenes.
 * @anti-scope Must never import `Engine`, `voltageBetween`, or `solvePoissonInit`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY voltage or zero-current assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { loopWithSwitchScene } from '../sim/helpers.js';
import { buildSimState, syncElectrodes } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { siteMaterial, MaterialCode, createScene } from '../../src/sim/scene.js';
import { packElectrons, packStepState, unpackSimParams } from '../../src/webgpu/layout.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('PumpStage', () => {
  it('transfers one electron from ContactPlus to ContactMinus and measures voltage', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4));
      state.scene.source = { voltage: 1, on: true };
      syncElectrodes(state);
      const exSeed = -0.1;
      state.grid.ex.fill(exSeed);
      state.grid.ey.fill(0);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();

        gpu.runStages(['pump']);
        const after = await gpu.readSnapshot();

        expect(after.stepState.transfers).toBe(1);

        let changedCount = 0;
        let changedIdx = -1;
        for (let i = 0; i < state.electrons.count; i++) {
          if (
            before.electrons.x[i] !== after.electrons.x[i] ||
            before.electrons.y[i] !== after.electrons.y[i]
          ) {
            changedCount++;
            changedIdx = i;
          }
        }
        expect(changedCount).toBe(1);

        const beforeSite = siteMaterial(
          state.scene,
          Math.floor(before.electrons.x[changedIdx]),
          Math.floor(before.electrons.y[changedIdx]),
        );
        const afterSite = siteMaterial(
          state.scene,
          Math.floor(after.electrons.x[changedIdx]),
          Math.floor(after.electrons.y[changedIdx]),
        );
        expect(beforeSite).toBe(MaterialCode.ContactPlus);
        expect(afterSite).toBe(MaterialCode.ContactMinus);

        const expectedV =
          -exSeed * (state.pump.plusCentroid.x - state.pump.minusCentroid.x);
        expectPositiveNorm('after.stepState.lastVMeas', after.stepState.lastVMeas);
        expect(Math.abs(after.stepState.lastVMeas - expectedV)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('respects 5-step cooldown before next transfer', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4));
      state.scene.source = { voltage: 1, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        // First transfer at step 0
        gpu.runStages(['pump']);
        const snap1 = await gpu.readSnapshot();
        expectPositiveNorm('snap1.stepState.transfers', snap1.stepState.transfers);
        expect(snap1.stepState.transfers).toBe(1);

        // Second pump run immediately: cooldown active (0 - 0 < 5), no transfer
        gpu.runStages(['pump']);
        const snap2 = await gpu.readSnapshot();
        expect(snap2.stepState.transfers).toBe(1);

        // Run 4 finishStep passes then pump: cooldown still active (4 - 0 < 5), no transfer (kills U1)
        gpu.runStages(['finishStep', 'finishStep', 'finishStep', 'finishStep', 'pump']);
        const snapStep4 = await gpu.readSnapshot();
        expect(snapStep4.stepState.step).toBe(4);
        expect(snapStep4.stepState.transfers).toBe(1);

        // Run 5th finishStep pass then pump: cooldown expired (5 - 0 >= 5), transfer 2 occurs
        gpu.runStages(['finishStep', 'pump']);
        const snapStep5 = await gpu.readSnapshot();
        expect(snapStep5.stepState.step).toBe(5);
        expect(snapStep5.stepState.transfers).toBe(2);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('resets smoothing when source is off', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4));
      state.scene.source = { voltage: 1, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.runStages(['pump']);
        const snap1 = await gpu.readSnapshot();
        expectPositiveNorm('snap1.stepState.hasSmoothed', snap1.stepState.hasSmoothed);
        expect(snap1.stepState.hasSmoothed).toBe(1);

        gpu.state.params.sourceOn = 0;
        gpu.state.writeParams();
        gpu.runStages(['pump']);
        const snap2 = await gpu.readSnapshot();
        expect(snap2.stepState.hasSmoothed).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles empty scene without error', async () => {
    await withValidationScope(device, async () => {
      const emptyScene = createScene(10, 10, 1);
      const emptyState = buildSimState(emptyScene);
      const gpuEmpty = await WebGPUEngine.create(device, emptyState);

      try {
        expect(() => gpuEmpty.runStages(['pump'])).not.toThrow();
      } finally {
        gpuEmpty.destroy();
      }
    });
  });

  it('transfers electron in reverse (ContactMinus to ContactPlus) when sourceVoltage < 0', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: -1, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const before = await gpu.readSnapshot();

        gpu.runStages(['pump']);
        const after = await gpu.readSnapshot();

        expectPositiveNorm('after.stepState.transfers', after.stepState.transfers);
        expect(after.stepState.transfers).toBe(1);

        let changedCount = 0;
        let changedIdx = -1;
        for (let i = 0; i < state.electrons.count; i++) {
          if (
            before.electrons.x[i] !== after.electrons.x[i] ||
            before.electrons.y[i] !== after.electrons.y[i]
          ) {
            changedCount++;
            changedIdx = i;
          }
        }
        expect(changedCount).toBe(1);

        const beforeSite = siteMaterial(
          state.scene,
          Math.floor(before.electrons.x[changedIdx]),
          Math.floor(before.electrons.y[changedIdx]),
        );
        const afterSite = siteMaterial(
          state.scene,
          Math.floor(after.electrons.x[changedIdx]),
          Math.floor(after.electrons.y[changedIdx]),
        );
        expect(beforeSite).toBe(MaterialCode.ContactMinus);
        expect(afterSite).toBe(MaterialCode.ContactPlus);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('zero non-local teleportation current on pump transfer when coreRadius > 0.3001', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: -1, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.runStages(['pump', 'deposit']);
        const snapAfter = await gpu.readSnapshot();
        expectPositiveNorm('snapAfter.stepState.transfers', snapAfter.stepState.transfers);
        expectPositiveNorm('snapAfter.rho', snapAfter.rho);
        expect(snapAfter.stepState.transfers).toBe(1);

        let maxJ = 0;
        for (let i = 0; i < snapAfter.jx.length; i++) {
          if (Math.abs(snapAfter.jx[i]) > maxJ) maxJ = Math.abs(snapAfter.jx[i]);
        }
        for (let i = 0; i < snapAfter.jy.length; i++) {
          if (Math.abs(snapAfter.jy[i]) > maxJ) maxJ = Math.abs(snapAfter.jy[i]);
        }
        expect(maxJ).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('updatePumpContacts updates centroids and contact site buffers', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4));
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const origMinusCentroid = [...gpu.state.params.minusCentroid];
        const origPlusCentroid = [...gpu.state.params.plusCentroid];
        expectPositiveNorm('origMinusCentroid', origMinusCentroid);
        expect(gpu.state.params.minusSiteCount).toBeGreaterThan(0);
        expect(gpu.state.params.plusSiteCount).toBeGreaterThan(0);

        const emptyScene = createScene(24, 20, 1);
        state.pump.rebuild(emptyScene);
        gpu.updatePumpContacts(state.pump);

        expect(gpu.state.params.minusSiteCount).toBe(0);
        expect(gpu.state.params.plusSiteCount).toBe(0);
        expect(gpu.state.params.minusCentroid).toEqual([0, 0]);
        expect(gpu.state.params.plusCentroid).toEqual([0, 0]);

        state.pump.rebuild(loopWithSwitchScene(4));
        gpu.updatePumpContacts(state.pump);

        expect(gpu.state.params.minusCentroid).toEqual(origMinusCentroid);
        expect(gpu.state.params.plusCentroid).toEqual(origPlusCentroid);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('updatePumpContacts clears hasElectrodes flag when the last electrode is removed', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4));
      const gpu = await WebGPUEngine.create(device, state);

      try {
        expect(gpu.state.params.hasElectrodes).toBe(true);
        const initialParams = unpackSimParams(
          await gpu.state.readBuffer(gpu.state.buffers.params),
        );
        expect(initialParams.hasElectrodes).toBe(true);
        expectPositiveNorm('state.pump.electrodes.length', state.pump.electrodes.length);

        const emptyScene = createScene(24, 20, 1);
        state.pump.rebuild(emptyScene);
        expect(state.pump.electrodes.length).toBe(0);
        gpu.updatePumpContacts(state.pump);

        expect(gpu.state.params.hasElectrodes).toBe(false);
        const clearedParams = unpackSimParams(
          await gpu.state.readBuffer(gpu.state.buffers.params),
        );
        expect(clearedParams.hasElectrodes).toBeUndefined();

        state.pump.rebuild(loopWithSwitchScene(4));
        expect(state.pump.electrodes.length).toBeGreaterThan(0);
        gpu.updatePumpContacts(state.pump);

        expect(gpu.state.params.hasElectrodes).toBe(true);
        const restoredParams = unpackSimParams(
          await gpu.state.readBuffer(gpu.state.buffers.params),
        );
        expect(restoredParams.hasElectrodes).toBe(true);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('sustains multi-step continuous electron transfers in reverse bias without deadband stall', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: -4.0, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        for (let s = 0; s < 80; s++) {
          gpu.step();
        }
        const snap = await gpu.readSnapshot();
        const totalTransfers = snap.stepState.transfers;
        expectPositiveNorm('totalTransfers', totalTransfers);
        expect(totalTransfers).toBeGreaterThan(2);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('swaps sink and source terminals when sourceVoltage is inverted', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: -4.0, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const before = await gpu.readSnapshot();
        gpu.runStages(['pump']);
        const after = await gpu.readSnapshot();

        expectPositiveNorm('after.stepState.transfers', after.stepState.transfers);
        expect(after.stepState.transfers).toBe(1);

        let changedIdx = -1;
        for (let i = 0; i < state.electrons.count; i++) {
          if (
            before.electrons.x[i] !== after.electrons.x[i] ||
            before.electrons.y[i] !== after.electrons.y[i]
          ) {
            changedIdx = i;
            break;
          }
        }
        expect(changedIdx).toBeGreaterThanOrEqual(0);

        const beforeSite = siteMaterial(
          state.scene,
          Math.floor(before.electrons.x[changedIdx]),
          Math.floor(before.electrons.y[changedIdx]),
        );
        const afterSite = siteMaterial(
          state.scene,
          Math.floor(after.electrons.x[changedIdx]),
          Math.floor(after.electrons.y[changedIdx]),
        );

        expect(beforeSite).toBe(MaterialCode.ContactMinus);
        expect(afterSite).toBe(MaterialCode.ContactPlus);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('WebGPU pump contacts buffer synchronization preserves parity under dynamic polarity updates', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: 4.0, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        expectPositiveNorm('minusSiteCount', state.pump.minusSites.length);
        expect(gpu.state.params.sourceVoltage).toBe(4.0);
        expect(gpu.state.params.minusSiteCount).toBe(state.pump.minusSites.length);
        expect(gpu.state.params.plusSiteCount).toBe(state.pump.plusSites.length);

        state.scene.source = { voltage: -4.0, on: true };
        syncElectrodes(state);
        gpu.setSource(-4.0, true);
        gpu.updatePumpContacts(state.pump);

        expect(gpu.state.params.sourceVoltage).toBe(-4.0);
        expect(gpu.state.params.minusCentroid).toEqual([
          state.pump.minusCentroid.x,
          state.pump.minusCentroid.y,
        ]);
        expect(gpu.state.params.plusCentroid).toEqual([
          state.pump.plusCentroid.x,
          state.pump.plusCentroid.y,
        ]);
        expect(gpu.state.params.minusSiteCount).toBe(state.pump.minusSites.length);
        expect(gpu.state.params.plusSiteCount).toBe(state.pump.plusSites.length);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('does not stall electron transfers when reverse bias reaches target voltage', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: -4.0, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        device.queue.writeBuffer(
          gpu.state.buffers.stepState,
          0,
          packStepState({
            step: 100,
            transfers: 0,
            lastTransferStep: 80,
            hasSmoothed: 1,
            smoothedVoltage: -4.0,
            lastVMeas: -4.0,
          }),
        );

        gpu.runStages(['pump']);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.stepState.transfers', snap.stepState.transfers);
        expect(snap.stepState.transfers).toBeGreaterThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('does not consume dormant reservoir electrons (bound == 2) in two-terminal conduction circuits', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: 20.0, on: true };
      syncElectrodes(state);
      const e = state.electrons;

      let k = 0;
      let markedReservoir = 0;
      for (let i = 0; i < e.count; i++) {
        if (e.bound[i] !== 0) continue;
        const si = Math.floor(e.x[i]);
        const sj = Math.floor(e.y[i]);
        const mat = siteMaterial(state.scene, si, sj);
        if (mat === MaterialCode.ContactPlus && markedReservoir < 2) {
          e.bound[i] = 2;
          e.slot[i] = -1;
          markedReservoir++;
          continue;
        }
        if (
          mat === MaterialCode.ContactPlus ||
          ((mat === MaterialCode.Metal || mat === MaterialCode.Switch) && si >= 14 && si <= 15)
        ) {
          e.x[i] = 7.5 + (k % 3);
          e.y[i] = 3.5 + (Math.floor(k / 3) % 6);
          k++;
        }
      }
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        let reservoirBefore = 0;
        for (let i = 0; i < state.electrons.count; i++) {
          if (before.electrons.bound[i] === 2) reservoirBefore++;
        }
        expectPositiveNorm('reservoirBefore', reservoirBefore);

        gpu.runStages(['pump']);
        const after = await gpu.readSnapshot();
        let reservoirAfter = 0;
        for (let i = 0; i < state.electrons.count; i++) {
          if (after.electrons.bound[i] === 2) reservoirAfter++;
        }
        expect(reservoirAfter).toBe(reservoirBefore);
        expect(after.stepState.transfers).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('never teleports wire electrons outside highElec.sites when PSU source contact is depleted', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: 20.0, on: true };
      syncElectrodes(state);
      const e = state.electrons;

      let k = 0;
      for (let i = 0; i < e.count; i++) {
        const inPlus =
          e.bound[i] === 0 &&
          siteMaterial(state.scene, Math.floor(e.x[i]), Math.floor(e.y[i])) ===
            MaterialCode.ContactPlus;
        if (inPlus) {
          e.bound[i] = 0;
          e.slot[i] = -1;
          e.x[i] = 7.5 + (k % 3);
          e.y[i] = 3.5 + (Math.floor(k / 3) % 6);
          e.vx[i] = 0;
          e.vy[i] = 0;
          k++;
        }
      }
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        expectPositiveNorm('before.electrons.x', before.electrons.x);
        gpu.runStages(['pump']);
        const after = await gpu.readSnapshot();
        expect(after.stepState.transfers).toBe(0);

        for (let i = 0; i < state.electrons.count; i++) {
          expect(after.electrons.x[i]).toBe(before.electrons.x[i]);
          expect(after.electrons.y[i]).toBe(before.electrons.y[i]);
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('always injects PSU transfers at a conductor-facing destination boundary edge', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(loopWithSwitchScene(4), { coreRadius: 0.5 });
      state.scene.source = { voltage: 4.0, on: true };
      syncElectrodes(state);
      const gpu = await WebGPUEngine.create(device, state);
      const initElectrons = (await gpu.readSnapshot()).electrons;
      try {
        for (let trial = 0; trial < 6; trial++) {
          state.electrons.x.set(initElectrons.x);
          state.electrons.y.set(initElectrons.y);
          state.electrons.vx.set(initElectrons.vx);
          state.electrons.vy.set(initElectrons.vy);
          state.electrons.bound.set(initElectrons.bound);
          state.electrons.slot.set(initElectrons.slot);
          device.queue.writeBuffer(gpu.state.buffers.electrons, 0, packElectrons(state.electrons));
          device.queue.writeBuffer(
            gpu.state.buffers.stepState,
            0,
            packStepState({
              step: 100 + 20 * trial,
              transfers: 0,
              lastTransferStep: 0,
              hasSmoothed: 0,
              smoothedVoltage: 0,
              lastVMeas: 0,
            }),
          );
          const before = await gpu.readSnapshot();
          gpu.runStages(['pump']);
          const after = await gpu.readSnapshot();
          expectPositiveNorm('after.stepState.transfers', after.stepState.transfers);
          expect(after.stepState.transfers).toBe(1);
          for (let i = 0; i < state.electrons.count; i++) {
            if (
              before.electrons.x[i] === after.electrons.x[i] &&
              before.electrons.y[i] === after.electrons.y[i]
            )
              continue;
            const si = Math.floor(after.electrons.x[i]);
            const sj = Math.floor(after.electrons.y[i]);
            expect(siteMaterial(state.scene, si, sj)).toBe(MaterialCode.ContactMinus);
            let touchesConductor = false;
            for (const [di, dj] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ] as const) {
              const m = siteMaterial(state.scene, si + di, sj + dj);
              if (m === MaterialCode.Metal || m === MaterialCode.Switch) touchesConductor = true;
            }
            expect(touchesConductor).toBe(true);
          }
        }
      } finally {
        gpu.destroy();
      }
    });
  });
});
