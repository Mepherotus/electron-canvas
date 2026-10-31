import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene } from './helpers/scenes.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { evaluateProbe, ProbeManager, type AmmeterProbe } from '../../src/ui/probes.js';
import { CANONICAL_LESSON_WORLD } from '../../src/ui/experiments.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('ThermostatStage and finishStep', () => {
  it('nuclei velocity variance matches Langevin thermal noise within +-10%', async () => {
    const scene = createScene(44, 44, 1);
    paintRect(scene, 2, 2, 42, 42, MaterialCode.Metal);
    const cpu = new Engine(scene, {
      heatExchangeRate: 0.05,
      surroundingsTemperature: 0.5,
    });
    cpu.nuclei.vx.fill(0);
    cpu.nuclei.vy.fill(0);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.runStages(['thermostat']);
      const snap = await gpu.readSnapshot();

      expect(snap.nuclei.vx.length).toBe(1600);
      const samples: number[] = [];
      for (let i = 0; i < snap.nuclei.vx.length; i++) {
        samples.push(snap.nuclei.vx[i]);
        samples.push(snap.nuclei.vy[i]);
      }
      expect(samples.length).toBe(3200);

      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance =
        samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length;

      const expectedVar = (2 * 0.05 * 0.5 * 0.025) / 200; // 6.25e-6
      expect(variance).toBeGreaterThanOrEqual(expectedVar * 0.9);
      expect(variance).toBeLessThanOrEqual(expectedVar * 1.1);

      const stdMean = Math.sqrt(variance / samples.length);
      expect(Math.abs(mean)).toBeLessThan(4 * stdMean);
    } finally {
      gpu.destroy();
    }
  });

  it('bound electrons velocity variance matches Langevin thermal noise within +-10%', async () => {
    const scene = createScene(34, 34, 1);
    paintRect(scene, 2, 2, 32, 32, MaterialCode.Silicon);
    const cpu = new Engine(scene, {
      heatExchangeRate: 0.05,
      surroundingsTemperature: 0.5,
    });

    for (let i = 0; i < cpu.electrons.count; i++) {
      if (cpu.electrons.bound[i] === 1) {
        cpu.electrons.vx[i] = 0;
        cpu.electrons.vy[i] = 0;
      }
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.runStages(['thermostat']);
      const snap = await gpu.readSnapshot();

      const samples: number[] = [];
      for (let i = 0; i < snap.electrons.x.length; i++) {
        if (snap.electrons.bound[i] === 1) {
          samples.push(snap.electrons.vx[i]);
          samples.push(snap.electrons.vy[i]);
        }
      }
      expect(samples.length).toBeGreaterThan(1000);

      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      const variance =
        samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length;

      const expectedVar = (2 * 0.05 * 0.5 * 0.025) / 1; // 0.00125
      expect(variance).toBeGreaterThanOrEqual(expectedVar * 0.9);
      expect(variance).toBeLessThanOrEqual(expectedVar * 1.1);

      const stdMean = Math.sqrt(variance / samples.length);
      expect(Math.abs(mean)).toBeLessThan(4 * stdMean);
    } finally {
      gpu.destroy();
    }
  });

  it('thermostat off leaves velocities unchanged bit for bit', async () => {
    const scene = mixedScene();
    const cpu = new Engine(scene, { heatExchangeRate: 0 });
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const before = await gpu.readSnapshot();
      gpu.runStages(['thermostat']);
      const after = await gpu.readSnapshot();

      expect(Array.from(after.nuclei.vx)).toEqual(Array.from(before.nuclei.vx));
      expect(Array.from(after.nuclei.vy)).toEqual(Array.from(before.nuclei.vy));
      expect(Array.from(after.electrons.vx)).toEqual(Array.from(before.electrons.vx));
      expect(Array.from(after.electrons.vy)).toEqual(Array.from(before.electrons.vy));
    } finally {
      gpu.destroy();
    }
  });

  it('keys change with step; identical uploads yield identical results and finishStep increments step', async () => {
    const scene = createScene(20, 20, 1);
    paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);
    const cpu = new Engine(scene, {
      heatExchangeRate: 0.05,
      surroundingsTemperature: 0.5,
    });

    const gpu1 = await WebGPUEngine.create(device, cpu);
    const gpu2 = await WebGPUEngine.create(device, cpu);

    try {
      gpu1.runStages(['thermostat']);
      gpu2.runStages(['thermostat']);

      const snap1 = await gpu1.readSnapshot();
      const snap2 = await gpu2.readSnapshot();

      // Identical uploads and step -> identical velocities
      expect(Array.from(snap1.nuclei.vx)).toEqual(Array.from(snap2.nuclei.vx));
      expect(Array.from(snap1.nuclei.vy)).toEqual(Array.from(snap2.nuclei.vy));

      // finishStep increments step
      expect(snap1.stepState.step).toBe(0);
      gpu1.runStages(['finishStep']);
      const snapStep1 = await gpu1.readSnapshot();
      expect(snapStep1.stepState.step).toBe(1);

      // Now running thermostat on step 1 produces different numbers than step 0
      gpu1.runStages(['thermostat']);
      const snapAfterStep = await gpu1.readSnapshot();
      expect(Array.from(snapAfterStep.nuclei.vx)).not.toEqual(
        Array.from(snap1.nuclei.vx),
      );
    } finally {
      gpu1.destroy();
      gpu2.destroy();
    }
  });

  it('damps and thermalizes free electrons in dampedWall regime (coreRadius = 0.5) while leaving them untouched in legacy regime (coreRadius = 0.3)', async () => {
    const scene = createScene(20, 20, 1);
    paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);

    // 1. Delocalized / dampedWall world: coreRadius = 0.50 -> free electrons ARE Langevin-damped and thermalized
    const gamma = 2.0;
    const T = 0.25;
    const cpuDamped = new Engine(scene, {
      coreRadius: 0.5,
      heatExchangeRate: gamma,
      surroundingsTemperature: T,
    });
    for (let i = 0; i < cpuDamped.electrons.count; i++) {
      if (cpuDamped.electrons.bound[i] === 0) {
        cpuDamped.electrons.vx[i] = 1.5;
        cpuDamped.electrons.vy[i] = 0.0;
      }
    }

    const gpuDamped = await WebGPUEngine.create(device, cpuDamped);
    try {
      await gpuDamped.syncTo(cpuDamped);
      cpuDamped.stageThermostat();
      gpuDamped.runStages(['thermostat']);

      const snapDamped = await gpuDamped.readSnapshot();
      const dt = cpuDamped.world.dt;
      const gDt = gamma * dt;
      const expectedMeanVx = 1.5 * Math.exp(-gDt);
      const expectedVar = (1 - Math.exp(-2 * gDt)) * (T / cpuDamped.world.electronMass);

      let count = 0;
      let cpuSumVx = 0;
      let gpuSumVx = 0;
      let gpuSumVy2 = 0;
      for (let i = 0; i < cpuDamped.electrons.count; i++) {
        if (cpuDamped.electrons.bound[i] === 0) {
          count++;
          cpuSumVx += cpuDamped.electrons.vx[i];
          gpuSumVx += snapDamped.electrons.vx[i];
          gpuSumVy2 += snapDamped.electrons.vy[i] * snapDamped.electrons.vy[i];
        }
      }
      expect(count).toBeGreaterThan(100);
      expect(Math.abs(cpuSumVx / count - expectedMeanVx)).toBeLessThan(0.05);
      expect(Math.abs(gpuSumVx / count - expectedMeanVx)).toBeLessThan(0.05);
      expect(Math.abs(gpuSumVy2 / count - expectedVar) / expectedVar).toBeLessThan(0.25);
    } finally {
      gpuDamped.destroy();
    }

    // 2. Standard world: coreRadius = 0.30 (DEFAULT_WORLD, dampedWall = false) -> free electrons UNTOUCHED
    const cpuStandard = new Engine(scene, {
      coreRadius: 0.3,
      heatExchangeRate: 2.0,
      surroundingsTemperature: 0.25,
    });
    for (let i = 0; i < cpuStandard.electrons.count; i++) {
      if (cpuStandard.electrons.bound[i] === 0) {
        cpuStandard.electrons.vx[i] = 1.5;
        cpuStandard.electrons.vy[i] = 0.0;
        break;
      }
    }

    const gpuStandard = await WebGPUEngine.create(device, cpuStandard);
    try {
      await gpuStandard.syncTo(cpuStandard);
      cpuStandard.stageThermostat();
      gpuStandard.runStages(['thermostat']);

      const snapStandard = await gpuStandard.readSnapshot();
      let freeIdx = -1;
      for (let i = 0; i < cpuStandard.electrons.count; i++) {
        if (cpuStandard.electrons.bound[i] === 0) {
          freeIdx = i;
          break;
        }
      }
      expect(freeIdx).toBeGreaterThanOrEqual(0);
      expect(cpuStandard.electrons.vx[freeIdx]).toBe(1.5);
      expect(snapStandard.electrons.vx[freeIdx]).toBe(1.5);
    } finally {
      gpuStandard.destroy();
    }
  });

  it('ammeter probe reduction matches CPU 5-slice Gaussian-weighted Eulerian jx/jy band integral', async () => {
    const scene = createScene(24, 24, 42);
    paintRect(scene, 4, 4, 20, 20, MaterialCode.Metal);
    const cpu = new Engine(scene, CANONICAL_LESSON_WORLD);

    // Populate spatially varying jx and jy fields
    for (let j = 0; j <= cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx; i++) {
        cpu.grid.jx[j * cpu.grid.nx + i] =
          0.4 + 0.25 * Math.cos(0.2 * i) * Math.sin(0.15 * j);
      }
    }
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i <= cpu.grid.nx; i++) {
        cpu.grid.jy[j * (cpu.grid.nx + 1) + i] =
          -0.3 + 0.2 * Math.sin(0.25 * i + 0.1 * j);
      }
    }

    const ammeterV: AmmeterProbe = {
      id: 'aV',
      type: 'ammeter',
      label: 'I_v',
      x0: 12,
      y0: 6,
      x1: 12,
      y1: 18,
    };
    const ammeterH: AmmeterProbe = {
      id: 'aH',
      type: 'ammeter',
      label: 'I_h',
      x0: 6,
      y0: 12,
      x1: 18,
      y1: 12,
    };

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.updateProbes([ammeterV, ammeterH]);
      gpu.runDiagnostics();
      const diag = await gpu.flushDiagnostics();

      const cpuIV = evaluateProbe(ammeterV, cpu);
      const cpuIH = evaluateProbe(ammeterH, cpu);

      expect(diag.probeResults[0]).toBeCloseTo(cpuIV, 4);
      expect(diag.probeResults[1]).toBeCloseTo(cpuIH, 4);
    } finally {
      gpu.destroy();
    }
  });

  it('ammeter at 0.0 V with ProbeManager EMA smoothing stays near 0.00 A under thermal noise', async () => {
    const scene = createScene(32, 20, 7);
    paintRect(scene, 4, 4, 28, 8, MaterialCode.Metal);
    paintRect(scene, 4, 4, 8, 16, MaterialCode.Metal);
    paintRect(scene, 24, 4, 28, 16, MaterialCode.Metal);
    paintRect(scene, 4, 12, 13, 16, MaterialCode.ContactMinus);
    paintRect(scene, 13, 12, 19, 16, MaterialCode.Insulator);
    paintRect(scene, 19, 12, 28, 16, MaterialCode.ContactPlus);
    scene.source = { voltage: 0.0, on: true };

    const cpu = new Engine(scene, CANONICAL_LESSON_WORLD);
    const gpu = await WebGPUEngine.create(device, cpu);
    const manager = new ProbeManager(128);
    const ammeter: AmmeterProbe = {
      id: 'a0',
      type: 'ammeter',
      label: 'I_0V',
      x0: 16,
      y0: 4,
      x1: 16,
      y1: 8,
    };

    try {
      gpu.updateProbes([ammeter]);
      for (let f = 0; f < 30; f++) {
        gpu.step(4);
        const diag = await gpu.flushDiagnostics();
        manager.sample([ammeter], (f + 1) * 4 * cpu.world.dt, cpu, diag);
      }
      const smoothed0V = manager.latestValues.get('a0') ?? 0;
      expect(Math.abs(smoothed0V)).toBeLessThan(0.05);
    } finally {
      gpu.destroy();
    }
  });

  it('workgroup 16u of reduceDiagnostics samples 32-point spatial (phi, eTangential) bandProfile matching CPU FieldGrid', async () => {
    const scene = createScene(24, 16, 99);
    paintRect(scene, 2, 4, 22, 12, MaterialCode.Silicon);
    const cpu = new Engine(scene, CANONICAL_LESSON_WORLD);

    // Populate linearly varying phi and E fields on the CPU grid
    const nx = cpu.grid.nx;
    const ny = cpu.grid.ny;
    const dx = cpu.grid.dx;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        const y = j * dx;
        cpu.grid.phi[j * (nx + 1) + i] = -2.0 + 0.15 * x + 0.05 * y;
      }
    }
    cpu.grid.ex.fill(-0.15);
    cpu.grid.ey.fill(-0.05);

    const voltmeter = {
      id: 'v1',
      type: 'voltmeter' as const,
      label: 'V_1',
      ax: 4,
      ay: 8,
      bx: 20,
      by: 8,
    };

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.updateProbes([voltmeter]);
      gpu.runDiagnostics();
      const diag = await gpu.flushDiagnostics();

      expect(diag.bandProfile).toBeDefined();
      expect(diag.bandProfile!.length).toBe(64);

      const eOut = { x: 0, y: 0 };
      for (let k = 0; k < 32; k++) {
        const t = k / 31;
        const x = voltmeter.ax + t * (voltmeter.bx - voltmeter.ax);
        const y = voltmeter.ay + t * (voltmeter.by - voltmeter.ay);
        const cpuPhi = cpu.grid.samplePhi(x, y);
        cpu.grid.sampleE(x, y, eOut);
        const cpuETang = eOut.x; // horizontal segment -> unitDir = (1, 0)

        expect(diag.bandProfile![2 * k]).toBeCloseTo(cpuPhi, 4);
        expect(diag.bandProfile![2 * k + 1]).toBeCloseTo(cpuETang, 4);
      }
    } finally {
      gpu.destroy();
    }
  });

  it('voltmeter probe reduction uses samplePhi(b) - samplePhi(a) when switchOpen == 0 and -int E · dl when switchOpen == 1', async () => {
    const scene = createScene(24, 16, 77);
    paintRect(scene, 2, 4, 8, 12, MaterialCode.ContactMinus);
    paintRect(scene, 8, 4, 16, 12, MaterialCode.Metal);
    paintRect(scene, 16, 4, 22, 12, MaterialCode.ContactPlus);
    scene.source = { voltage: 4.0, on: true };
    scene.switchOpen = false;

    const cpu = new Engine(scene, CANONICAL_LESSON_WORLD);
    // Deliberately inflate Ex above -grad(phi) to simulate longitudinal shot-noise ratchet
    cpu.grid.ex.fill(-1.5);

    const voltmeter = {
      id: 'v1',
      type: 'voltmeter' as const,
      label: 'V_1',
      ax: 6,
      ay: 8,
      bx: 18,
      by: 8,
    };

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.updateProbes([voltmeter]);

      // 1. Closed switch (switchOpen == 0): both CPU evaluateProbe and GPU reduceDiagnostics return samplePhi(b) - samplePhi(a)
      gpu.runDiagnostics();
      const diagClosed = await gpu.flushDiagnostics();
      const cpuClosedV = evaluateProbe(voltmeter, cpu);
      const expectedDPhi = cpu.grid.samplePhi(18, 8) - cpu.grid.samplePhi(6, 8);
      expect(cpuClosedV).toBeCloseTo(expectedDPhi, 4);
      expect(diagClosed.probeResults[0]).toBeCloseTo(expectedDPhi, 4);
      expect(Math.abs(diagClosed.probeResults[0])).toBeLessThanOrEqual(4.0 * 1.15);

      // 2. Open switch (switchOpen == 1): both CPU evaluateProbe and GPU reduceDiagnostics capture -int E · dl
      cpu.scene.switchOpen = true;
      gpu.setSwitchOpen(true);
      gpu.runDiagnostics();
      const diagOpen = await gpu.flushDiagnostics();
      const cpuOpenV = evaluateProbe(voltmeter, cpu);
      expect(cpuOpenV).toBeCloseTo(18.0, 3);
      expect(diagOpen.probeResults[0]).toBeCloseTo(cpuOpenV, 3);
    } finally {
      gpu.destroy();
    }
  });
});
