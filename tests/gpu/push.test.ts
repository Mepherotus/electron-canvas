import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene } from './helpers/scenes.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function maxAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > max) max = diff;
  }
  return max;
}

describe('PushStage', () => {
  it('matches CPU push stage over 10 iterations in full lattice mode', async () => {
    const scene = mixedScene(3);
    const cpu = new Engine(scene);
    cpu.grid.bz.fill(0.3);
    cpu.setExternalField(0.05, -0.02);
    cpu.addCrossingCounter(16.5, 1.5, 16.5, 5.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      for (let step = 0; step < 10; step++) {
        cpu.stagePush();
        gpu.runStages(['push']);
      }

      const snap = await gpu.readSnapshot();

      const maxDiffEx = maxAbsDiff(snap.electrons.x, cpu.electrons.x);
      const maxDiffEy = maxAbsDiff(snap.electrons.y, cpu.electrons.y);
      const maxDiffEvx = maxAbsDiff(snap.electrons.vx, cpu.electrons.vx);
      const maxDiffEvy = maxAbsDiff(snap.electrons.vy, cpu.electrons.vy);

      const maxDiffNx = maxAbsDiff(snap.nuclei.x, cpu.nuclei.x);
      const maxDiffNy = maxAbsDiff(snap.nuclei.y, cpu.nuclei.y);
      const maxDiffNvx = maxAbsDiff(snap.nuclei.vx, cpu.nuclei.vx);
      const maxDiffNvy = maxAbsDiff(snap.nuclei.vy, cpu.nuclei.vy);

      expect(maxDiffEx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEy).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEvx).toBeLessThanOrEqual(2e-3);
      expect(maxDiffEvy).toBeLessThanOrEqual(2e-3);

      expect(maxDiffNx).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNy).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNvx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffNvy).toBeLessThanOrEqual(2e-4);

      expect(snap.counters[0]).toBe(cpu.crossingCounters[0].electronCount);
    } finally {
      gpu.destroy();
    }
  });

  it('matches CPU push stage over 10 iterations with displacementOnly lattice mode', async () => {
    const scene = mixedScene(3);
    const cpu = new Engine(scene, { latticeScattering: 'displacementOnly' });
    cpu.grid.bz.fill(0.3);
    cpu.setExternalField(0.05, -0.02);
    cpu.addCrossingCounter(16.5, 1.5, 16.5, 5.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      for (let step = 0; step < 10; step++) {
        cpu.stagePush();
        gpu.runStages(['push']);
      }

      const snap = await gpu.readSnapshot();

      const maxDiffEx = maxAbsDiff(snap.electrons.x, cpu.electrons.x);
      const maxDiffEy = maxAbsDiff(snap.electrons.y, cpu.electrons.y);
      const maxDiffEvx = maxAbsDiff(snap.electrons.vx, cpu.electrons.vx);
      const maxDiffEvy = maxAbsDiff(snap.electrons.vy, cpu.electrons.vy);

      const maxDiffNx = maxAbsDiff(snap.nuclei.x, cpu.nuclei.x);
      const maxDiffNy = maxAbsDiff(snap.nuclei.y, cpu.nuclei.y);
      const maxDiffNvx = maxAbsDiff(snap.nuclei.vx, cpu.nuclei.vx);
      const maxDiffNvy = maxAbsDiff(snap.nuclei.vy, cpu.nuclei.vy);

      expect(maxDiffEx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEy).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEvx).toBeLessThanOrEqual(2e-3);
      expect(maxDiffEvy).toBeLessThanOrEqual(2e-3);

      expect(maxDiffNx).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNy).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNvx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffNvy).toBeLessThanOrEqual(2e-4);

      expect(snap.counters[0]).toBe(cpu.crossingCounters[0].electronCount);
    } finally {
      gpu.destroy();
    }
  });

  it('handles edge reflection in f32 (Review Focus 3)', async () => {
    const scene = createScene(10, 10, 1);
    paintRect(scene, 0, 4, 10, 6, MaterialCode.Metal);
    const cpu = new Engine(scene);
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    expect(cpu.electrons.count).toBeGreaterThan(0);
    cpu.electrons.x[0] = 10 - 1e-6;
    cpu.electrons.vx[0] = 3;
    cpu.electrons.vy[0] = 0;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.runStages(['push']);
      const snap = await gpu.readSnapshot();

      const x = snap.electrons.x[0];
      const vx = snap.electrons.vx[0];

      expect(x).toBeLessThan(10);
      expect(Math.floor(x)).toBeLessThanOrEqual(9);
      expect(vx).toBeLessThan(0);
    } finally {
      gpu.destroy();
    }
  });

  it('handles empty scene without particles cleanly', async () => {
    const scene = createScene(10, 10, 1);
    const cpu = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      expect(() => gpu.runStages(['push'])).not.toThrow();
    } finally {
      gpu.destroy();
    }
  });

  it('keeps all free electrons strictly inside conductor sites under high field and corner collisions', async () => {
    const scene = createScene(20, 20, 1);
    paintRect(scene, 4, 4, 16, 7, MaterialCode.Metal);
    paintRect(scene, 13, 7, 16, 16, MaterialCode.Metal);
    const cpu = new Engine(scene);
    cpu.setExternalField(2.5, 2.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      for (let step = 0; step < 40; step++) {
        cpu.stagePush();
        gpu.runStages(['push']);
      }
      const snap = await gpu.readSnapshot();
      for (let i = 0; i < snap.electrons.x.length; i++) {
        if (snap.electrons.bound[i] === 0) {
          const si = Math.floor(snap.electrons.x[i]);
          const sj = Math.floor(snap.electrons.y[i]);
          expect(siteMaterial(scene, si, sj)).toBe(MaterialCode.Metal);
        }
      }
    } finally {
      gpu.destroy();
    }
  });

  it('matches CPU push stage with coreRadius=0.5 (damped wall reflection and phonon drag)', async () => {
    const scene = mixedScene(3);
    const cpu = new Engine(scene, { coreRepulsion: 0.45, coreRadius: 0.5 });
    cpu.grid.bz.fill(0.1);
    cpu.setExternalField(0.05, -0.02);

    // Initialize free electrons with super-thermal velocity
    for (let i = 0; i < cpu.electrons.count; i++) {
      if (cpu.electrons.bound[i] === 0) {
        cpu.electrons.vx[i] = 1.8;
        cpu.electrons.vy[i] = 0.5;
      }
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      for (let step = 0; step < 10; step++) {
        cpu.stagePush();
        gpu.runStages(['push']);
      }

      const snap = await gpu.readSnapshot();

      const maxDiffEx = maxAbsDiff(snap.electrons.x, cpu.electrons.x);
      const maxDiffEy = maxAbsDiff(snap.electrons.y, cpu.electrons.y);
      const maxDiffEvx = maxAbsDiff(snap.electrons.vx, cpu.electrons.vx);
      const maxDiffEvy = maxAbsDiff(snap.electrons.vy, cpu.electrons.vy);

      const maxDiffNx = maxAbsDiff(snap.nuclei.x, cpu.nuclei.x);
      const maxDiffNy = maxAbsDiff(snap.nuclei.y, cpu.nuclei.y);
      const maxDiffNvx = maxAbsDiff(snap.nuclei.vx, cpu.nuclei.vx);
      const maxDiffNvy = maxAbsDiff(snap.nuclei.vy, cpu.nuclei.vy);

      expect(maxDiffEx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEy).toBeLessThanOrEqual(2e-4);
      expect(maxDiffEvx).toBeLessThanOrEqual(2e-3);
      expect(maxDiffEvy).toBeLessThanOrEqual(2e-3);

      expect(maxDiffNx).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNy).toBeLessThanOrEqual(2e-5);
      expect(maxDiffNvx).toBeLessThanOrEqual(2e-4);
      expect(maxDiffNvy).toBeLessThanOrEqual(2e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('free electron near conductor-vacuum boundary does not receive fictitious boundary-core repulsion on CPU and GPU', async () => {
    const scene = createScene(6, 6, 1);
    paintRect(scene, 1, 1, 3, 3, MaterialCode.Metal);

    const cpu = new Engine(scene, {
      coreRepulsion: 0.45,
      coreRadius: 0.5,
      latticeScattering: 'displacementOnly',
      heatExchangeRate: 0,
    });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    cpu.electrons.x[0] = 2.85;
    cpu.electrons.y[0] = 2.5;
    cpu.electrons.vx[0] = 0;
    cpu.electrons.vy[0] = 0;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      cpu.stagePush();
      gpu.runStages(['push']);

      const snap = await gpu.readSnapshot();
      expect(cpu.electrons.vx[0]).toBe(0);
      expect(snap.electrons.vx[0]).toBe(0);
      expect(Math.abs(snap.electrons.vx[0] - cpu.electrons.vx[0])).toBeLessThanOrEqual(2e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('open switch reflects electrons in GPU push stage matching CPU', async () => {
    const scene = createScene(6, 6, 1);
    paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
    paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
    scene.switchOpen = true;

    const cpu = new Engine(scene, {
      coreRepulsion: 0.45,
      coreRadius: 0.5,
      latticeScattering: 'displacementOnly',
    });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Place electron in Metal moving right into Switch
    cpu.electrons.x[0] = 2.99;
    cpu.electrons.y[0] = 2.5;
    cpu.electrons.vx[0] = 2.0;
    cpu.electrons.vy[0] = 0;
    cpu.setElectronOldPos(0, 2.99, 2.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(true);
      await gpu.syncTo(cpu);
      cpu.stagePush();
      gpu.runStages(['push']);

      const snap = await gpu.readSnapshot();
      // Both CPU and GPU must reflect electron back into Metal (< 3.0) with vx < 0
      expect(cpu.electrons.x[0]).toBeLessThan(3.0);
      expect(cpu.electrons.vx[0]).toBeLessThan(0);
      expect(snap.electrons.x[0]).toBeLessThan(3.0);
      expect(snap.electrons.vx[0]).toBeLessThan(0);
      expect(Math.abs(snap.electrons.x[0] - cpu.electrons.x[0])).toBeLessThanOrEqual(2e-4);
      expect(Math.abs(snap.electrons.vx[0] - cpu.electrons.vx[0])).toBeLessThanOrEqual(2e-3);
    } finally {
      gpu.destroy();
    }
  });

  it('open switch reflects electrons attempting to leave switch in GPU push stage matching CPU', async () => {
    const scene = createScene(6, 6, 1);
    paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
    paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
    scene.switchOpen = true;

    const cpu = new Engine(scene, {
      coreRepulsion: 0.45,
      coreRadius: 0.5,
      latticeScattering: 'displacementOnly',
    });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Place electron in Switch moving left into Metal
    cpu.electrons.x[0] = 3.01;
    cpu.electrons.y[0] = 2.5;
    cpu.electrons.vx[0] = -2.0;
    cpu.electrons.vy[0] = 0;
    cpu.setElectronOldPos(0, 3.01, 2.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(true);
      await gpu.syncTo(cpu);
      cpu.stagePush();
      gpu.runStages(['push']);

      const snapLeave = await gpu.readSnapshot();
      expect(cpu.electrons.x[0]).toBeGreaterThanOrEqual(3.0);
      expect(cpu.electrons.vx[0]).toBeGreaterThan(0);
      expect(snapLeave.electrons.x[0]).toBeGreaterThanOrEqual(3.0);
      expect(snapLeave.electrons.vx[0]).toBeGreaterThan(0);
      expect(Math.abs(snapLeave.electrons.x[0] - cpu.electrons.x[0])).toBeLessThanOrEqual(2e-4);
      expect(Math.abs(snapLeave.electrons.vx[0] - cpu.electrons.vx[0])).toBeLessThanOrEqual(2e-3);
    } finally {
      gpu.destroy();
    }
  });

  it('contact-shielded electrode nuclei do not exert core repulsion in GPU push stage matching CPU', async () => {
    const scene = createScene(6, 6, 1);
    paintRect(scene, 1, 1, 3, 3, MaterialCode.ContactPlus);
    paintRect(scene, 3, 1, 5, 3, MaterialCode.Metal);

    const cpu = new Engine(scene, {
      coreRepulsion: 0.45,
      coreRadius: 0.5,
      latticeScattering: 'displacementOnly',
      heatExchangeRate: 0,
    });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Place an electron right next to the ContactPlus boundary nucleus
    cpu.electrons.x[0] = 2.85;
    cpu.electrons.y[0] = 1.5;
    cpu.electrons.vx[0] = 0;
    cpu.electrons.vy[0] = 0;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      cpu.stagePush();
      gpu.runStages(['push']);

      const snap = await gpu.readSnapshot();
      // Since ContactPlus nuclei are shielded, no core repulsion is exerted
      expect(cpu.electrons.vx[0]).toBe(0);
      expect(snap.electrons.vx[0]).toBe(0);
      expect(Math.abs(snap.electrons.vx[0] - cpu.electrons.vx[0])).toBeLessThanOrEqual(2e-4);
    } finally {
      gpu.destroy();
    }
  });
});

