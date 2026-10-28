import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { loopWithSwitchScene } from '../sim/helpers.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { siteMaterial, MaterialCode, createScene } from '../../src/sim/scene.js';
import { voltageBetween } from '../../src/sim/diagnostics.js';
import { gaussError, solvePoissonInit } from '../../src/sim/poisson.js';
import { packStepState } from '../../src/webgpu/layout.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('PumpStage', () => {
  it('transfers one electron from ContactPlus to ContactMinus and measures voltage', async () => {
    const cpu = new Engine(loopWithSwitchScene(4));
    cpu.setSource(1, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      await gpu.syncTo(cpu);
      const before = await gpu.readSnapshot();

      gpu.runStages(['pump']);
      const after = await gpu.readSnapshot();

      expect(after.stepState.transfers).toBe(1);

      let changedCount = 0;
      let changedIdx = -1;
      for (let i = 0; i < cpu.electrons.count; i++) {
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
        cpu.scene,
        Math.floor(before.electrons.x[changedIdx]),
        Math.floor(before.electrons.y[changedIdx]),
      );
      const afterSite = siteMaterial(
        cpu.scene,
        Math.floor(after.electrons.x[changedIdx]),
        Math.floor(after.electrons.y[changedIdx]),
      );
      expect(beforeSite).toBe(MaterialCode.ContactPlus);
      expect(afterSite).toBe(MaterialCode.ContactMinus);

      const expectedV = voltageBetween(
        cpu.grid,
        cpu.pump.minusCentroid.x,
        cpu.pump.minusCentroid.y,
        cpu.pump.plusCentroid.x,
        cpu.pump.plusCentroid.y,
      );
      expect(Math.abs(after.stepState.lastVMeas - expectedV)).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('respects 5-step cooldown before next transfer', async () => {
    const cpu = new Engine(loopWithSwitchScene(4));
    cpu.setSource(1, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      await gpu.syncTo(cpu);

      // First transfer
      gpu.runStages(['pump']);
      const snap1 = await gpu.readSnapshot();
      expect(snap1.stepState.transfers).toBe(1);

      // Second pump run immediately: cooldown active (0 - 0 < 5), no transfer
      gpu.runStages(['pump']);
      const snap2 = await gpu.readSnapshot();
      expect(snap2.stepState.transfers).toBe(1);

      // Run 5 finishStep passes then pump: cooldown expired (5 - 0 >= 5), transfer 2 occurs
      gpu.runStages([
        'finishStep',
        'finishStep',
        'finishStep',
        'finishStep',
        'finishStep',
        'pump',
      ]);
      const snap3 = await gpu.readSnapshot();
      expect(snap3.stepState.transfers).toBe(2);
    } finally {
      gpu.destroy();
    }
  });

  it('resets smoothing when source is off', async () => {
    const cpu = new Engine(loopWithSwitchScene(4));
    cpu.setSource(1, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      await gpu.syncTo(cpu);

      // First run with source on: hasSmoothed becomes 1
      gpu.runStages(['pump']);
      const snap1 = await gpu.readSnapshot();
      expect(snap1.stepState.hasSmoothed).toBe(1);

      // Turn source off and run pump: hasSmoothed becomes 0
      gpu.state.params.sourceOn = 0;
      gpu.state.writeParams();
      gpu.runStages(['pump']);
      const snap2 = await gpu.readSnapshot();
      expect(snap2.stepState.hasSmoothed).toBe(0);
    } finally {
      gpu.destroy();
    }
  });

  it('handles empty scene without error', async () => {
    const emptyScene = createScene(10, 10, 1);
    const cpuEmpty = new Engine(emptyScene);
    const gpuEmpty = await WebGPUEngine.create(device, cpuEmpty);

    try {
      expect(() => gpuEmpty.runStages(['pump'])).not.toThrow();
    } finally {
      gpuEmpty.destroy();
    }
  });

  it('transfers electron in reverse (ContactMinus to ContactPlus) when sourceVoltage < 0', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(-1, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      await gpu.syncTo(cpu);
      const before = await gpu.readSnapshot();

      gpu.runStages(['pump']);
      const after = await gpu.readSnapshot();

      expect(after.stepState.transfers).toBe(1);

      let changedCount = 0;
      let changedIdx = -1;
      for (let i = 0; i < cpu.electrons.count; i++) {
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
        cpu.scene,
        Math.floor(before.electrons.x[changedIdx]),
        Math.floor(before.electrons.y[changedIdx]),
      );
      const afterSite = siteMaterial(
        cpu.scene,
        Math.floor(after.electrons.x[changedIdx]),
        Math.floor(after.electrons.y[changedIdx]),
      );
      expect(beforeSite).toBe(MaterialCode.ContactMinus);
      expect(afterSite).toBe(MaterialCode.ContactPlus);
    } finally {
      gpu.destroy();
    }
  });

  it('zero non-local teleportation current on pump transfer when coreRadius > 0.3001', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(-1, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.runStages(['pump', 'deposit']);
      const snapAfter = await gpu.readSnapshot();
      expect(snapAfter.stepState.transfers).toBe(1);

      // Verify zero non-local teleportation current is deposited across the domain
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

  it('updatePumpContacts updates centroids and contact site buffers', async () => {
    const cpu = new Engine(loopWithSwitchScene(4));
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const origMinusCentroid = [...gpu.state.params.minusCentroid];
      const origPlusCentroid = [...gpu.state.params.plusCentroid];
      expect(gpu.state.params.minusSiteCount).toBeGreaterThan(0);
      expect(gpu.state.params.plusSiteCount).toBeGreaterThan(0);

      // Rebuild with empty contacts
      const emptyScene = createScene(24, 20, 1);
      cpu.pump.rebuild(emptyScene);
      gpu.updatePumpContacts(cpu.pump);

      expect(gpu.state.params.minusSiteCount).toBe(0);
      expect(gpu.state.params.plusSiteCount).toBe(0);
      expect(gpu.state.params.minusCentroid).toEqual([0, 0]);
      expect(gpu.state.params.plusCentroid).toEqual([0, 0]);

      // Rebuild back with original scene
      cpu.pump.rebuild(loopWithSwitchScene(4));
      gpu.updatePumpContacts(cpu.pump);

      expect(gpu.state.params.minusCentroid).toEqual(origMinusCentroid);
      expect(gpu.state.params.plusCentroid).toEqual(origPlusCentroid);
    } finally {
      gpu.destroy();
    }
  });

  it('sustains multi-step continuous electron transfers in reverse bias without deadband stall', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(-4.0, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      let totalTransfers = 0;
      // Step 50 pump passes with simulated time progression
      for (let s = 0; s < 50; s++) {
        gpu.runStages(['finishStep', 'finishStep', 'finishStep', 'finishStep', 'finishStep', 'finishStep', 'pump', 'deposit']);
        const snap = await gpu.readSnapshot();
        totalTransfers = snap.stepState.transfers;
      }
      // Must sustain multiple transfers without stalling on deadband check
      expect(totalTransfers).toBeGreaterThan(4);
    } finally {
      gpu.destroy();
    }
  });

  it('swaps sink and source terminals when sourceVoltage is inverted', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(-4.0, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const before = await gpu.readSnapshot();
      gpu.runStages(['pump']);
      const after = await gpu.readSnapshot();

      expect(after.stepState.transfers).toBe(1);

      // In reverse bias, electron must be extracted from ContactMinus and injected into ContactPlus
      let changedIdx = -1;
      for (let i = 0; i < cpu.electrons.count; i++) {
        if (before.electrons.x[i] !== after.electrons.x[i] || before.electrons.y[i] !== after.electrons.y[i]) {
          changedIdx = i;
          break;
        }
      }
      expect(changedIdx).toBeGreaterThanOrEqual(0);

      const beforeSite = siteMaterial(cpu.scene, Math.floor(before.electrons.x[changedIdx]), Math.floor(before.electrons.y[changedIdx]));
      const afterSite = siteMaterial(cpu.scene, Math.floor(after.electrons.x[changedIdx]), Math.floor(after.electrons.y[changedIdx]));

      expect(beforeSite).toBe(MaterialCode.ContactMinus);
      expect(afterSite).toBe(MaterialCode.ContactPlus);
    } finally {
      gpu.destroy();
    }
  });

  it('WebGPU pump contacts buffer synchronization preserves parity under dynamic polarity updates', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(4.0, true);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      expect(gpu.state.params.sourceVoltage).toBe(4.0);
      expect(gpu.state.params.minusSiteCount).toBe(cpu.pump.minusSites.length);
      expect(gpu.state.params.plusSiteCount).toBe(cpu.pump.plusSites.length);

      // Invert polarity
      cpu.setSource(-4.0, true);
      gpu.setSource(-4.0, true);
      gpu.updatePumpContacts(cpu.pump);

      expect(gpu.state.params.sourceVoltage).toBe(-4.0);
      expect(gpu.state.params.minusCentroid).toEqual([cpu.pump.minusCentroid.x, cpu.pump.minusCentroid.y]);
      expect(gpu.state.params.plusCentroid).toEqual([cpu.pump.plusCentroid.x, cpu.pump.plusCentroid.y]);
      expect(gpu.state.params.minusSiteCount).toBe(cpu.pump.minusSites.length);
      expect(gpu.state.params.plusSiteCount).toBe(cpu.pump.plusSites.length);
    } finally {
      gpu.destroy();
    }
  });

  it('does not stall electron transfers when reverse bias reaches target voltage', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(-4.0, true);
    const gpu = await WebGPUEngine.create(device, cpu);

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
      expect(snap.stepState.transfers).toBeGreaterThan(0);
    } finally {
      gpu.destroy();
    }
  });

  it('activates a dormant reservoir electron (bound == 2) when the PSU source contact is depleted', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(4.0, true);
    const e = cpu.electrons;
    let parked = 0;
    for (let i = 0; i < e.count; i++) {
      if (e.bound[i] !== 0) continue;
      if (siteMaterial(cpu.scene, Math.floor(e.x[i]), Math.floor(e.y[i])) === MaterialCode.ContactPlus) {
        e.bound[i] = 2;
        e.slot[i] = -1;
        e.vx[i] = 0;
        e.vy[i] = 0;
        parked++;
      }
    }
    expect(parked).toBeGreaterThan(0);
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      const before = await gpu.readSnapshot();
      let firstReservoir = -1;
      for (let i = 0; i < cpu.electrons.count; i++) {
        if (before.electrons.bound[i] === 2) {
          firstReservoir = i;
          break;
        }
      }
      expect(firstReservoir).toBeGreaterThanOrEqual(0);

      gpu.runStages(['pump']);
      const after = await gpu.readSnapshot();
      expect(after.stepState.transfers).toBe(1);
      expect(after.electrons.bound[firstReservoir]).toBe(0);
      expect(after.electrons.slot[firstReservoir]).toBe(-1);
      const mat = siteMaterial(
        cpu.scene,
        Math.floor(after.electrons.x[firstReservoir]),
        Math.floor(after.electrons.y[firstReservoir]),
      );
      expect(mat).toBe(MaterialCode.ContactMinus);
    } finally {
      gpu.destroy();
    }
  });

  it('replenishes a depleted PSU source contact from the closest reachable lead electron', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(4.0, true);
    const e = cpu.electrons;
    // Empty the source contact and the reservoir (test setup only): move those
    // electrons into the ContactMinus pad so the pump must use the lead.
    let k = 0;
    for (let i = 0; i < e.count; i++) {
      const inPlus =
        e.bound[i] === 0 &&
        siteMaterial(cpu.scene, Math.floor(e.x[i]), Math.floor(e.y[i])) === MaterialCode.ContactPlus;
      if (inPlus || e.bound[i] === 2) {
        e.bound[i] = 0;
        e.slot[i] = -1;
        e.x[i] = 7.5 + (k % 3);
        e.y[i] = 3.5 + (Math.floor(k / 3) % 6);
        e.vx[i] = 0;
        e.vy[i] = 0;
        k++;
      }
    }
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      const before = await gpu.readSnapshot();
      gpu.runStages(['pump']);
      const after = await gpu.readSnapshot();
      expect(after.stepState.transfers).toBe(1);

      let moved = -1;
      for (let i = 0; i < cpu.electrons.count; i++) {
        if (before.electrons.x[i] !== after.electrons.x[i] || before.electrons.y[i] !== after.electrons.y[i]) {
          expect(moved).toBe(-1);
          moved = i;
        }
      }
      expect(moved).toBeGreaterThanOrEqual(0);
      const from = siteMaterial(
        cpu.scene,
        Math.floor(before.electrons.x[moved]),
        Math.floor(before.electrons.y[moved]),
      );
      expect([MaterialCode.Metal, MaterialCode.Switch]).toContain(from);
      const to = siteMaterial(
        cpu.scene,
        Math.floor(after.electrons.x[moved]),
        Math.floor(after.electrons.y[moved]),
      );
      expect(to).toBe(MaterialCode.ContactMinus);
    } finally {
      gpu.destroy();
    }
  });

  it('always injects PSU transfers at a conductor-facing destination boundary edge', async () => {
    const cpu = new Engine(loopWithSwitchScene(4), { coreRadius: 0.5 });
    cpu.setSource(4.0, true);
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      for (let trial = 0; trial < 6; trial++) {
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
        for (let i = 0; i < cpu.electrons.count; i++) {
          if (before.electrons.x[i] === after.electrons.x[i] && before.electrons.y[i] === after.electrons.y[i]) continue;
          const si = Math.floor(after.electrons.x[i]);
          const sj = Math.floor(after.electrons.y[i]);
          expect(siteMaterial(cpu.scene, si, sj)).toBe(MaterialCode.ContactMinus);
          let touchesConductor = false;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const m = siteMaterial(cpu.scene, si + di, sj + dj);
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
