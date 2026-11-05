/**
 * @module tests/gpu/thermostat.test.ts — Headless Dawn GPU verification of Langevin thermostat stages, `finishStep`, and `reduceDiagnostics` voltmeter/ammeter/band-profile reductions (including analytical oracles G1–G4 and B1a/B1b/B2 parity pins).
 * @scope `ThermostatStage` (`thermostatNuclei`, `thermostatElectrons`, `finishStep`, `reduceDiagnostics`), GPU voltmeter closed-form oracles (`G1`–`G4`), and branch/quadrature pins (`B1a`, `B1b`, `B2`).
 * @anti-scope Must never weaken derived `f32` error budgets or omit non-zero companions on zero-valued assertions.
 * @invariants
 * - WHEN `evalGpuProbes` dispatches `updateProbes`, `runDiagnostics`, and `flushDiagnostics`, THE thermostat GPU tests SHALL wrap the sequence in `device.pushErrorScope('validation')` and assert `popErrorScope()` returns `null`.
 * - WHEN closed-branch GPU voltmeter oracles (`G1`, `G2`, `G4`) are evaluated, THE thermostat GPU tests SHALL verify readings within `8*eps*|phi|max + 2*eps*L*|grad phi|` (`eps = 2^-23`).
 * - WHEN open-branch GPU voltmeter oracle `G3` is evaluated, THE thermostat GPU tests SHALL verify the line integral within `8*N*eps*|V|` (`N = 206`).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene } from './helpers/scenes.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import {
  evaluateProbe,
  ProbeManager,
  type AmmeterProbe,
  type VoltmeterProbe,
} from '../../src/ui/probes.js';
import { CANONICAL_LESSON_WORLD } from '../../src/ui/experiments.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { voltageBetween } from '../../src/sim/diagnostics.js';
import type { GpuProbeDef, DecodedDiagnostics } from '../../src/webgpu/layout.js';

// IEEE-754 binary32 machine epsilon: 2^-23 ~= 1.1920929e-7.
const EPS_F32 = 2 ** -23;
// CPU IEEE-754 binary64 algebraic tolerance.
const CPU_ALGEBRA_TOL = 1e-12;

let device: GPUDevice;

async function evalGpuProbes(
  gpu: WebGPUEngine,
  probes: ReadonlyArray<GpuProbeDef>,
): Promise<DecodedDiagnostics> {
  device.pushErrorScope('validation');
  gpu.updateProbes(probes);
  gpu.runDiagnostics();
  const diag = await gpu.flushDiagnostics();
  const err = await device.popErrorScope();
  expect(err).toBeNull();
  return diag;
}

function interp1D(fn: (z: number) => number, z: number, dx: number): number {
  const u = z / dx;
  const i0 = Math.floor(u);
  const f = u - i0;
  return (1 - f) * fn(i0 * dx) + f * fn((i0 + 1) * dx);
}

function createVer5fSceneAndCpu(): Engine {
  const scene = createScene(37, 23, 5);
  paintRect(scene, 3, 3, 9, 20, MaterialCode.ContactMinus);
  paintRect(scene, 28, 3, 34, 20, MaterialCode.ContactPlus);
  scene.source = { voltage: 4, on: true };
  scene.switchOpen = false;
  return new Engine(scene, CANONICAL_LESSON_WORLD);
}

async function runB1aCase(): Promise<{
  cpuV: number;
  gpuV: number;
}> {
  const scene = createScene(30, 18, 1);
  scene.source = { voltage: 2, on: true };
  scene.switchOpen = false;
  const cpu = new Engine(scene, DEFAULT_WORLD);
  cpu.grid.ex.fill(0.5);
  cpu.grid.phi.fill(0);

  const probe: VoltmeterProbe = {
    id: 'b1a-v0',
    type: 'voltmeter',
    label: 'V_b1a',
    ax: 10,
    ay: 10,
    bx: 20,
    by: 10,
  };

  const gpu = await WebGPUEngine.create(device, cpu);
  try {
    gpu.uploadPhi(cpu.grid.phi);
    const diag = await evalGpuProbes(gpu, [probe]);
    return {
      cpuV: evaluateProbe(probe, cpu),
      gpuV: diag.probeResults[0],
    };
  } finally {
    gpu.destroy();
  }
}

async function runB1bCase(): Promise<{
  cpuV0: number;
  cpuV1: number;
  v0Line: number;
  gpuV0: number;
  gpuV1: number;
}> {
  const scene = createScene(30, 18, 1);
  paintRect(scene, 2, 4, 6, 14, MaterialCode.ContactMinus);
  paintRect(scene, 24, 4, 28, 14, MaterialCode.ContactPlus);
  scene.source = { voltage: 2, on: false };
  scene.switchOpen = false;
  const cpu = new Engine(scene, DEFAULT_WORLD);
  cpu.grid.ex.fill(0.5);

  const { nx, ny, dx } = cpu.grid;
  const stride = nx + 1;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = i * dx;
      cpu.grid.phi[j * stride + i] = x <= 21 ? 0 : 0.2 * (x - 21);
    }
  }

  const probe0: VoltmeterProbe = {
    id: 'b1b-v0',
    type: 'voltmeter',
    label: 'V_b1b_0',
    ax: 10,
    ay: 10,
    bx: 20,
    by: 10,
  };
  const probe1: VoltmeterProbe = {
    id: 'b1b-v1',
    type: 'voltmeter',
    label: 'V_b1b_1',
    ax: 22,
    ay: 10,
    bx: 23,
    by: 10,
  };

  const gpu = await WebGPUEngine.create(device, cpu);
  try {
    gpu.uploadPhi(cpu.grid.phi);
    const diag = await evalGpuProbes(gpu, [probe0, probe1]);
    return {
      cpuV0: evaluateProbe(probe0, cpu),
      cpuV1: evaluateProbe(probe1, cpu),
      v0Line: voltageBetween(cpu.grid, probe0.ax, probe0.ay, probe0.bx, probe0.by),
      gpuV0: diag.probeResults[0],
      gpuV1: diag.probeResults[1],
    };
  } finally {
    gpu.destroy();
  }
}

async function runB2Case(): Promise<{
  cpuV: number;
  gpuV: number;
  reference: number;
}> {
  const scene = createScene(30, 18, 42);
  scene.switchOpen = true;
  const cpu = new Engine(scene, DEFAULT_WORLD);
  const { nx, ny } = cpu.grid;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i < nx; i++) {
      cpu.grid.ex[j * nx + i] = (i % 2 === 1 ? 1 : -1) * 0.8 + 0.05;
    }
  }

  const probe: VoltmeterProbe = {
    id: 'b2-v0',
    type: 'voltmeter',
    label: 'V_b2',
    ax: 10.1,
    ay: 9.3,
    bx: 13.2,
    by: 9.3,
  };
  const reference = voltageBetween(
    cpu.grid,
    probe.ax,
    probe.ay,
    probe.bx,
    probe.by,
    200000,
  );

  const gpu = await WebGPUEngine.create(device, cpu);
  try {
    const diag = await evalGpuProbes(gpu, [probe]);
    return {
      cpuV: evaluateProbe(probe, cpu),
      gpuV: diag.probeResults[0],
      reference,
    };
  } finally {
    gpu.destroy();
  }
}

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
      // At zero steps, the startup ramp in evaluateElectrodeVoltage pins electrodes 1 and 2 to +-0.7 V
      // (difference = 1.4 V > 1). Closed-branch GPU budget: 8*eps*|phi|max + 2*eps*L*|grad phi|, with
      // |phi|max = 0.7, L = 18, and |grad phi| <= 1.4 / 8 = 0.175 across the 8-site bridge.
      const pinDiff = cpu.grid.electrodeVoltages[2] - cpu.grid.electrodeVoltages[1];
      expect(pinDiff).toBeGreaterThan(1);
      const closedPinBudget = 8 * EPS_F32 * 0.7 + 2 * EPS_F32 * 18 * (1.4 / 8);
      expect(Math.abs(diagClosed.probeResults[0] - pinDiff)).toBeLessThanOrEqual(closedPinBudget);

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

  it('G1: two off-node voltmeters at slots 0 and 1 on linear phi match their independent closed forms within closed-branch f32 budget', async () => {
    const cpu = createVer5fSceneAndCpu();
    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    for (let j = 0; j <= ny; j++) {
      const y = j * dx;
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        cpu.grid.phi[j * stride + i] = -1.25 + 0.15 * x - 0.07 * y;
      }
    }

    const probe0: VoltmeterProbe = {
      id: 'g1-v0',
      type: 'voltmeter',
      label: 'V_g1_0',
      ax: 3.3,
      ay: 4.6,
      bx: 20.85,
      by: 17.35,
    };
    const probe1: VoltmeterProbe = {
      id: 'g1-v1',
      type: 'voltmeter',
      label: 'V_g1_1',
      ax: 30.2,
      ay: 19.9,
      bx: 1.1,
      by: 2.7,
    };

    const expected0 = 0.15 * (probe0.bx - probe0.ax) - 0.07 * (probe0.by - probe0.ay);
    const expected1 = 0.15 * (probe1.bx - probe1.ax) - 0.07 * (probe1.by - probe1.ay);
    expect(Math.abs(expected0)).toBeGreaterThan(1);
    expect(Math.abs(expected1)).toBeGreaterThan(1);

    // Closed-branch GPU budget: 8*eps*|phi|max + 2*eps*L*|grad phi|.
    // On [0, 37] x [0, 23], |phi|max = |-1.25 + 0.15*37| = 4.30 and |grad phi| = hypot(0.15, -0.07).
    const phiMax = 4.30;
    const gradPhi = Math.hypot(0.15, -0.07);
    const L0 = Math.max(probe0.ax, probe0.ay, probe0.bx, probe0.by);
    const L1 = Math.max(probe1.ax, probe1.ay, probe1.bx, probe1.by);
    const tol0 = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L0 * gradPhi;
    const tol1 = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L1 * gradPhi;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.uploadPhi(cpu.grid.phi);
      const diag = await evalGpuProbes(gpu, [probe0, probe1]);
      expect(Math.abs(diag.probeResults[0] - expected0)).toBeLessThanOrEqual(tol0);
      expect(Math.abs(diag.probeResults[1] - expected1)).toBeLessThanOrEqual(tol1);
    } finally {
      gpu.destroy();
    }
  });

  it('G2: separable quadratic phi = 0.002x^2 - 0.003y^2 up to last column/row matches 1D linear node interpolation within closed-branch f32 budget', async () => {
    const cpu = createVer5fSceneAndCpu();
    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    const X = (x: number) => 0.002 * x * x;
    const Y = (y: number) => -0.003 * y * y;
    for (let j = 0; j <= ny; j++) {
      const y = j * dx;
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        cpu.grid.phi[j * stride + i] = X(x) + Y(y);
      }
    }

    const probe: VoltmeterProbe = {
      id: 'g2-v0',
      type: 'voltmeter',
      label: 'V_g2',
      ax: 10.1,
      ay: 9.3,
      bx: 36.8,
      by: 22.7,
    };

    const expectedV =
      interp1D(X, probe.bx, dx) +
      interp1D(Y, probe.by, dx) -
      interp1D(X, probe.ax, dx) -
      interp1D(Y, probe.ay, dx);
    expect(Math.abs(expectedV)).toBeGreaterThan(1);

    // Closed-branch GPU budget: 8*eps*|phi|max + 2*eps*L*|grad phi|.
    // On [0, 37] x [0, 23], |phi|max = 0.002 * 37^2 = 2.738, |grad phi|max = hypot(0.004*37, -0.006*23) ~= 0.202356, L = 36.8.
    const phiMax = 2.738;
    const gradPhiMax = Math.hypot(0.004 * 37, -0.006 * 23);
    const L = Math.max(probe.ax, probe.ay, probe.bx, probe.by);
    const tol = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L * gradPhiMax;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.uploadPhi(cpu.grid.phi);
      const diag = await evalGpuProbes(gpu, [probe]);
      expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(tol);
    } finally {
      gpu.destroy();
    }
  });

  it('G3: open-switch voltmeter with source off and non-zero phi = 0.1x integrates -int E . dl on both CPU and GPU', async () => {
    const scene = createScene(37, 23, 5);
    scene.source = { voltage: 0, on: false };
    scene.switchOpen = true;
    const cpu = new Engine(scene, DEFAULT_WORLD);
    cpu.grid.ex.fill(0.4);
    cpu.grid.ey.fill(-0.3);

    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        cpu.grid.phi[j * stride + i] = 0.1 * (i * dx);
      }
    }

    const probe: VoltmeterProbe = {
      id: 'g3-v0',
      type: 'voltmeter',
      label: 'V_g3',
      ax: 5.25,
      ay: 6.75,
      bx: 29.5,
      by: 15.25,
    };

    const deltaX = probe.bx - probe.ax;
    const deltaY = probe.by - probe.ay;
    const expectedV = -0.4 * deltaX + 0.3 * deltaY; // -7.15
    const dPhiValue = 0.1 * deltaX; // 2.425
    expect(Math.abs(expectedV)).toBeGreaterThan(1);
    expect(Math.abs(expectedV - dPhiValue)).toBeGreaterThan(1);

    // Open-branch GPU budget: 8*N*eps*|V| with N = 206 (voltmeterSampleCount for length hypot(24.25, 8.5) = 25.6965).
    const N = 206;
    const openTol = 8 * N * EPS_F32 * Math.abs(expectedV);

    const cpuV = evaluateProbe(probe, cpu);
    expect(Math.abs(cpuV - expectedV)).toBeLessThanOrEqual(CPU_ALGEBRA_TOL);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.uploadPhi(cpu.grid.phi);
      gpu.setSwitchOpen(true);
      const diag = await evalGpuProbes(gpu, [probe]);
      expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(openTol);
    } finally {
      gpu.destroy();
    }
  });

  it('G4: small-signal closed-branch reading V = 0.004 V on phi = 1e-3*x is preserved within 8*eps*0.037 without flushing to zero', async () => {
    const cpu = createVer5fSceneAndCpu();
    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        cpu.grid.phi[j * stride + i] = 1e-3 * (i * dx);
      }
    }

    const probe: VoltmeterProbe = {
      id: 'g4-v0',
      type: 'voltmeter',
      label: 'V_g4',
      ax: 12.25,
      ay: 8.5,
      bx: 16.25,
      by: 8.5,
    };
    const expectedV = 0.004;
    expect(expectedV).toBeGreaterThan(0);

    // Closed-branch GPU budget: 8*eps*|phi|max with |phi|max = 1e-3 * 37 = 0.037.
    // Lead coordinates 12.25, 16.25, 8.5 and weights 0.5, 0.0 are exact dyadic floats in f32 (coordinate rounding = 0).
    const tol = 8 * EPS_F32 * 0.037;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.uploadPhi(cpu.grid.phi);
      const diag = await evalGpuProbes(gpu, [probe]);
      expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(tol);
    } finally {
      gpu.destroy();
    }
  });

  it('B1a (passes today): CPU reads -5 on no-contact scene with source on and phi = 0', async () => {
    const { cpuV } = await runB1aCase();
    expect(Math.abs(cpuV)).toBeGreaterThan(1);
    // CPU f64 algebra tolerance 1e-12.
    expect(Math.abs(cpuV - -5)).toBeLessThanOrEqual(CPU_ALGEBRA_TOL);
  });

  // Target-oracle pin for FIX-5F: GPU currently checks params.sourceOn != 0u instead of electrode presence,
  // returning dPhi = 0 instead of falling back to -int E . dl = -5 when no contacts exist.
  it.fails('B1a (fails today, FIX-5F target): GPU reads -5 on no-contact scene with source on and phi = 0', async () => {
    const { gpuV } = await runB1aCase();
    // Open-branch GPU budget: 8*N*eps*|V| with N = 200 and |V| = 5.
    const openTol = 8 * 200 * EPS_F32 * 5;
    expect(Math.abs(gpuV - -5)).toBeLessThanOrEqual(openTol);
  });

  it('B1b (passes today): CPU probe 0 reads 0 V with |voltageBetween| > 1 and CPU/GPU probe 1 read 0.2 V', async () => {
    const { cpuV0, cpuV1, v0Line, gpuV1 } = await runB1bCase();
    expect(Math.abs(v0Line)).toBeGreaterThan(1);
    expect(Math.abs(cpuV0)).toBeLessThan(CPU_ALGEBRA_TOL);
    expect(Math.abs(cpuV1 - 0.2)).toBeLessThan(CPU_ALGEBRA_TOL);
    // Closed-branch GPU budget on [0, 30] x [0, 18]: |phi|max = 0.2*(30 - 21) = 1.8, |grad phi| = 0.2, L = 23.
    const closedTol1 = 8 * EPS_F32 * 1.8 + 2 * EPS_F32 * 23 * 0.2;
    expect(Math.abs(gpuV1 - 0.2)).toBeLessThanOrEqual(closedTol1);
  });

  // Target-oracle pin for FIX-5F: when contacts exist and source is off, GPU probe 0 on flat phi = 0
  // currently falls through to -int E . dl = -5 because params.sourceOn == 0u.
  it.fails('B1b (fails today, FIX-5F target): GPU probe 0 reads |V| < 1e-6 when contacts exist and source is off', async () => {
    const { gpuV0, gpuV1 } = await runB1bCase();
    // Closed-branch GPU budget for companion probe 1 asserted before probe 0 so companion stays in block after flip.
    const closedTol1 = 8 * EPS_F32 * 1.8 + 2 * EPS_F32 * 23 * 0.2;
    expect(Math.abs(gpuV1 - 0.2)).toBeLessThanOrEqual(closedTol1);
    // Target assertion for probe 0: |V| < 1e-6 (spec table bound for zero dPhi).
    expect(Math.abs(gpuV0)).toBeLessThan(1e-6);
  });

  it('B2 (passes today): GPU open-switch sawtooth integral matches N=200000 reference within 1e-3', async () => {
    const { gpuV, reference } = await runB2Case();
    expect(Math.abs(reference)).toBeGreaterThan(0.01);
    // Quadrature parity tolerance 1e-3 against N = 200000 midpoint reference.
    expect(Math.abs(gpuV - reference)).toBeLessThan(1e-3);
  });

  // Target-oracle pin for FIX-5F: CPU open-switch evaluateProbe uses ceil(2*L) = 8 samples on L = 3.1.
  it.fails('B2 (fails today, FIX-5F target): CPU open-switch sawtooth evaluateProbe matches N=200000 reference within 1e-3', async () => {
    const { cpuV, reference } = await runB2Case();
    expect(Math.abs(reference)).toBeGreaterThan(0.01);
    // Quadrature parity tolerance 1e-3 against N = 200000 midpoint reference.
    expect(Math.abs(cpuV - reference)).toBeLessThan(1e-3);
  });
});
