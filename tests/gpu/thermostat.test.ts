/**
 * @module tests/gpu/thermostat.test.ts — Headless Dawn GPU verification of Dunkel-Hänggi relativistic Langevin thermostat stages, `finishStep`, and `reduceDiagnostics` voltmeter/ammeter/band-profile reductions (including analytical oracles `G3` and `G4`).
 * @scope Verifies `ThermostatStage` (`thermostatNuclei`, Dunkel-Hänggi `thermostatElectrons` including `T = 5, c = 5` Maxwell-Jüttner equipartition, `finishStep`, `reduceDiagnostics`), prescribed `J` ammeter 5-slice quadrature, 0 V `ProbeManager` EMA smoothing, prescribed linear `phi` 32-point `bandProfile`, switch-closed vs switch-open voltmeter reductions, and analytical voltmeter oracles `G3` and `G4` on `buildSimState` scenes.
 * @anti-scope Tier 1 voltmeter calibration oracles `C1`–`C3` (`G1`, `G2`) and `B1a`/`B1b`/`B2` live in `tests/gpu/tier1-probes.test.ts`; must never import `Engine`, `voltageBetween`, or `src/ui/experiments.ts`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN stage-isolated Dunkel-Hänggi thermostatting runs 600 steps on a `64x64` Metal free-electron gas at `T = 5, c = 5`, THE ensemble SHALL satisfy `max |v| < c`, `0.5 <p . v> == 5.0` within `<= 3%`, and `<K_e> == 35/6` within `<= 3%` (killing `PHYS-1A` mutants `A10` and `A13`).
 * - WHEN closed-branch GPU voltmeter oracle `G4` is evaluated, THE thermostat GPU tests SHALL verify readings within `8*eps*|phi|max` (`eps = 2^-23`).
 * - WHEN open-branch GPU voltmeter oracle `G3` is evaluated, THE thermostat GPU tests SHALL verify the line integral within `8*N*eps*|V|` (`N = 206`).
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene } from './helpers/scenes.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import {
  ProbeManager,
  type AmmeterProbe,
  type VoltmeterProbe,
} from '../../src/ui/probes.js';
import { DEFAULT_WORLD, CANONICAL_LESSON_WORLD } from '../../src/sim/world.js';
import type { GpuProbeDef, DecodedDiagnostics } from '../../src/webgpu/layout.js';

// IEEE-754 binary32 machine epsilon: 2^-23 ~= 1.1920929e-7.
const EPS_F32 = 2 ** -23;

let device: GPUDevice;

async function evalGpuProbes(
  gpu: WebGPUEngine,
  probes: ReadonlyArray<GpuProbeDef>,
): Promise<DecodedDiagnostics> {
  gpu.updateProbes(probes);
  gpu.runDiagnostics();
  return gpu.flushDiagnostics();
}

function createVer5fSceneAndState(): SimState {
  const scene = createScene(37, 23, 5);
  paintRect(scene, 3, 3, 9, 20, MaterialCode.ContactMinus);
  paintRect(scene, 28, 3, 34, 20, MaterialCode.ContactPlus);
  scene.source = { voltage: 4, on: true };
  scene.switchOpen = false;
  return buildSimState(scene, CANONICAL_LESSON_WORLD);
}

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('ThermostatStage and finishStep', () => {
  it('nuclei velocity variance matches Langevin thermal noise within +-10%', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(44, 44, 1);
      paintRect(scene, 2, 2, 42, 42, MaterialCode.Metal);
      const state = buildSimState(scene, {
        heatExchangeRate: 0.05,
        surroundingsTemperature: 0.5,
      });
      state.nuclei.vx.fill(0);
      state.nuclei.vy.fill(0);

      const gpu = await WebGPUEngine.create(device, state);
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
        expectPositiveNorm('nuclei velocity variance', variance);
        expect(variance).toBeGreaterThanOrEqual(expectedVar * 0.9);
        expect(variance).toBeLessThanOrEqual(expectedVar * 1.1);

        const stdMean = Math.sqrt(variance / samples.length);
        expect(Math.abs(mean)).toBeLessThan(4 * stdMean);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('bound electrons velocity variance matches Langevin thermal noise within +-10%', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(34, 34, 1);
      paintRect(scene, 2, 2, 32, 32, MaterialCode.Silicon);
      const state = buildSimState(scene, {
        heatExchangeRate: 0.05,
        surroundingsTemperature: 0.5,
      });

      for (let i = 0; i < state.electrons.count; i++) {
        if (state.electrons.bound[i] === 1) {
          state.electrons.vx[i] = 0;
          state.electrons.vy[i] = 0;
        }
      }

      const gpu = await WebGPUEngine.create(device, state);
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
        expectPositiveNorm('bound electrons velocity variance', variance);
        expect(variance).toBeGreaterThanOrEqual(expectedVar * 0.9);
        expect(variance).toBeLessThanOrEqual(expectedVar * 1.1);

        const stdMean = Math.sqrt(variance / samples.length);
        expect(Math.abs(mean)).toBeLessThan(4 * stdMean);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('stage-isolated dampedWall bound-electron Dunkel-Hanggi thermostat equilibrates virial 0.5 <p . v> to T within 5%', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(14, 14, 9);
      paintRect(scene, 1, 1, 13, 13, MaterialCode.Silicon);
      const T = 0.5;
      const state = buildSimState(scene, {
        coreRadius: 0.5,
        dampedWall: true,
        heatExchangeRate: 0.5,
        surroundingsTemperature: T,
        fermiPressure: 0,
        coreRepulsion: 0,
      });
      for (let i = 0; i < state.electrons.count; i++) {
        if (state.electrons.bound[i] === 1) {
          state.electrons.vx[i] = 0;
          state.electrons.vy[i] = 0;
        }
      }
      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let n = 0; n < 1500; n++) {
          gpu.runStages(['thermostat', 'finishStep']);
        }
        const c = state.world.c;
        const me = state.world.electronMass;
        const invC2 = 1 / (c * c);
        let sumPV = 0;
        let samples = 0;
        let maxKe = 0;
        for (let frame = 0; frame < 100; frame++) {
          for (let n = 0; n < 20; n++) {
            gpu.runStages(['thermostat', 'finishStep']);
          }
          const snap = await gpu.readSnapshot();
          for (let i = 0; i < snap.electrons.x.length; i++) {
            if (snap.electrons.bound[i] !== 1) continue;
            const vx = snap.electrons.vx[i];
            const vy = snap.electrons.vy[i];
            const v2 = vx * vx + vy * vy;
            const gamma = 1 / Math.sqrt(Math.max(1e-7, 1 - v2 * invC2));
            sumPV += gamma * me * v2;
            samples++;
            const ke = (gamma - 1) * me * c * c;
            if (ke > maxKe) maxKe = ke;
          }
        }
        expect(samples).toBeGreaterThan(10000);
        expectPositiveNorm('bound electron kinetic energy', maxKe);
        const meanVirialHalf = 0.5 * (sumPV / samples);
        expect(Math.abs(meanVirialHalf - T) / T).toBeLessThan(0.05);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('thermostat off leaves velocities unchanged bit for bit', async () => {
    await withValidationScope(device, async () => {
      const scene = mixedScene();
      const state = buildSimState(scene, { heatExchangeRate: 0 });
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const before = await gpu.readSnapshot();
        expectPositiveNorm('before.electrons.vx', before.electrons.vx);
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
  });

  it('keys change with step; identical uploads yield identical results and finishStep increments step', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);
      const state = buildSimState(scene, {
        heatExchangeRate: 0.05,
        surroundingsTemperature: 0.5,
      });

      const gpu1 = await WebGPUEngine.create(device, state);
      const gpu2 = await WebGPUEngine.create(device, state);

      try {
        gpu1.runStages(['thermostat']);
        gpu2.runStages(['thermostat']);

        const snap1 = await gpu1.readSnapshot();
        const snap2 = await gpu2.readSnapshot();

        expectPositiveNorm('snap1.nuclei.vx', snap1.nuclei.vx);
        expect(Array.from(snap1.nuclei.vx)).toEqual(Array.from(snap2.nuclei.vx));
        expect(Array.from(snap1.nuclei.vy)).toEqual(Array.from(snap2.nuclei.vy));

        expect(snap1.stepState.step).toBe(0);
        gpu1.runStages(['finishStep']);
        const snapStep1 = await gpu1.readSnapshot();
        expect(snapStep1.stepState.step).toBe(1);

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
  });

  it('damps and thermalizes free electrons in dampedWall regime (coreRadius = 0.5) while leaving them untouched in legacy regime (coreRadius = 0.3)', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);

      // 1. Delocalized / dampedWall world: coreRadius = 0.50 -> free electrons ARE Langevin-damped and thermalized
      const gamma = 2.0;
      const T = 0.25;
      const stateDamped = buildSimState(scene, {
        coreRadius: 0.5,
        heatExchangeRate: gamma,
        surroundingsTemperature: T,
      });
      for (let i = 0; i < stateDamped.electrons.count; i++) {
        if (stateDamped.electrons.bound[i] === 0) {
          stateDamped.electrons.vx[i] = 1.5;
          stateDamped.electrons.vy[i] = 0.0;
        }
      }

      const gpuDamped = await WebGPUEngine.create(device, stateDamped);
      try {
        gpuDamped.runStages(['thermostat']);

        const snapDamped = await gpuDamped.readSnapshot();
        const dt = stateDamped.world.dt;
        const c = stateDamped.world.c;
        const invC2 = 1 / (c * c);
        const gamma0 = 1 / Math.sqrt(1 - 1.5 * 1.5 * invC2);
        const u0x = gamma0 * 1.5;
        const gDt = (gamma / gamma0) * dt;
        const damping = Math.exp(-gDt);
        const uMeanX = u0x * damping;
        const sigmaU2 = (1 - damping * damping) * gamma0 * (T / stateDamped.world.electronMass);
        const denomSq = 1 + (uMeanX * uMeanX + 2 * sigmaU2) * invC2;
        const expectedMeanVx = uMeanX / Math.sqrt(denomSq);
        const expectedVar = sigmaU2 / denomSq;

        let count = 0;
        let gpuSumVx = 0;
        let gpuSumVy2 = 0;
        for (let i = 0; i < stateDamped.electrons.count; i++) {
          if (stateDamped.electrons.bound[i] === 0) {
            count++;
            gpuSumVx += snapDamped.electrons.vx[i];
            gpuSumVy2 += snapDamped.electrons.vy[i] * snapDamped.electrons.vy[i];
          }
        }
        expect(count).toBeGreaterThan(100);
        expectPositiveNorm('gpuSumVx / count', gpuSumVx / count);
        expect(Math.abs(gpuSumVx / count - expectedMeanVx)).toBeLessThan(0.05);
        expect(Math.abs(gpuSumVy2 / count - expectedVar) / expectedVar).toBeLessThan(0.25);
      } finally {
        gpuDamped.destroy();
      }

      // 2. Standard world: coreRadius = 0.30 (DEFAULT_WORLD, dampedWall = false) -> free electrons UNTOUCHED
      const stateStandard = buildSimState(scene, {
        coreRadius: 0.3,
        heatExchangeRate: 2.0,
        surroundingsTemperature: 0.25,
      });
      for (let i = 0; i < stateStandard.electrons.count; i++) {
        if (stateStandard.electrons.bound[i] === 0) {
          stateStandard.electrons.vx[i] = 1.5;
          stateStandard.electrons.vy[i] = 0.0;
          break;
        }
      }

      const gpuStandard = await WebGPUEngine.create(device, stateStandard);
      try {
        gpuStandard.runStages(['thermostat']);

        const snapStandard = await gpuStandard.readSnapshot();
        let freeIdx = -1;
        for (let i = 0; i < stateStandard.electrons.count; i++) {
          if (stateStandard.electrons.bound[i] === 0) {
            freeIdx = i;
            break;
          }
        }
        expect(freeIdx).toBeGreaterThanOrEqual(0);
        expectPositiveNorm('snapStandard.electrons.vx[freeIdx]', snapStandard.electrons.vx[freeIdx]);
        expect(snapStandard.electrons.vx[freeIdx]).toBe(1.5);
      } finally {
        gpuStandard.destroy();
      }
    });
  });

  it('Dunkel-Hänggi relativistic Langevin thermostat equilibrates a 64x64 Metal free-electron gas to 2D Maxwell-Jüttner within 3% at T = 5, c = 5', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(64, 64, 1);
      paintRect(scene, 0, 0, 64, 64, MaterialCode.Metal);
      const c = 5;
      const T = 5;
      const state = buildSimState(scene, {
        c,
        surroundingsTemperature: 0.25,
        heatExchangeRate: 2.0,
        dt: 0.025,
        coreRadius: 0.5,
        dampedWall: true,
      });
      expect(state.electrons.count).toBe(4096);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setWorldParams({
          ...state.world,
          c,
          surroundingsTemperature: T,
          heatExchangeRate: 2.0,
          dt: 0.025,
          coreRadius: 0.5,
          dampedWall: true,
        });

        for (let step = 0; step < 600; step++) {
          gpu.runStages(['thermostat', 'finishStep']);
        }

        const snap = await gpu.readSnapshot();
        expect(snap.stepState.step).toBe(600);
        expect(snap.electrons.vx.length).toBe(4096);

        const me = state.world.electronMass;
        const invC2 = 1 / (c * c);
        let maxSpeed = 0;
        let sumVirial = 0;
        let sumKe = 0;
        for (let i = 0; i < snap.electrons.vx.length; i++) {
          const vx = snap.electrons.vx[i];
          const vy = snap.electrons.vy[i];
          const v2 = vx * vx + vy * vy;
          const speed = Math.sqrt(v2);
          if (speed > maxSpeed) maxSpeed = speed;
          expect(speed).toBeLessThan(c);
          const gamma = 1 / Math.sqrt(1 - v2 * invC2);
          sumVirial += 0.5 * gamma * me * v2;
          sumKe += (gamma * gamma * me * v2) / (gamma + 1);
        }

        expectPositiveNorm('Dunkel-Hanggi maxSpeed', maxSpeed);
        expect(maxSpeed).toBeLessThan(c);

        const meanVirial = sumVirial / snap.electrons.vx.length;
        const meanKe = sumKe / snap.electrons.vx.length;
        const expectedKe = T * (1 + T / (me * c * c + T)); // 35 / 6

        expect(Math.abs(meanVirial - T) / T).toBeLessThanOrEqual(0.03);
        expect(Math.abs(meanKe - expectedKe) / expectedKe).toBeLessThanOrEqual(0.03);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('ammeter probe reduction matches prescribed 5-slice Gaussian-weighted Eulerian jx/jy band integral', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(24, 24, 42);
      paintRect(scene, 4, 4, 20, 20, MaterialCode.Metal);
      const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
      const { nx, ny, dx } = state.grid;

      // Prescribed affine Jx(x) = 0.4 + 0.05 * (x - 12) and Jy(y) = -0.3 + 0.05 * (y - 12).
      // Symmetric 5-slice weights (0.1, 0.2, 0.4, 0.2, 0.1) around x0 = 12 and y0 = 12 average to 0.4 and -0.3.
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          const x = (i + 0.5) * dx;
          state.grid.jx[j * nx + i] = 0.4 + 0.05 * (x - 12);
        }
      }
      for (let j = 0; j < ny; j++) {
        const y = (j + 0.5) * dx;
        for (let i = 0; i <= nx; i++) {
          state.grid.jy[j * (nx + 1) + i] = -0.3 + 0.05 * (y - 12);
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

      const expectedIV = +1 * 0.4 * (18 - 6); // 4.8
      const expectedIH = -1 * -0.3 * (18 - 6); // 3.6

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const diag = await evalGpuProbes(gpu, [ammeterV, ammeterH]);
        expectPositiveNorm('diag.probeResults[0]', diag.probeResults[0]);
        expectPositiveNorm('diag.probeResults[1]', diag.probeResults[1]);
        expect(diag.probeResults[0]).toBeCloseTo(expectedIV, 4);
        expect(diag.probeResults[1]).toBeCloseTo(expectedIH, 4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('ammeter at 0.0 V with ProbeManager EMA smoothing stays near 0.00 A under thermal noise', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(32, 20, 7);
      paintRect(scene, 4, 4, 28, 8, MaterialCode.Metal);
      paintRect(scene, 4, 4, 8, 16, MaterialCode.Metal);
      paintRect(scene, 24, 4, 28, 16, MaterialCode.Metal);
      paintRect(scene, 4, 12, 13, 16, MaterialCode.ContactMinus);
      paintRect(scene, 13, 12, 19, 16, MaterialCode.Insulator);
      paintRect(scene, 19, 12, 28, 16, MaterialCode.ContactPlus);
      scene.source = { voltage: 0.0, on: true };

      const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
      const gpu = await WebGPUEngine.create(device, state);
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
        const rawSamples: number[] = [];
        for (let f = 0; f < 30; f++) {
          gpu.step(4);
          const diag = await gpu.flushDiagnostics();
          rawSamples.push(diag.probeResults[0]);
          manager.sample([ammeter], (f + 1) * 4 * state.world.dt, state, diag);
        }
        expectPositiveNorm('raw thermal ammeter samples', rawSamples);
        const smoothed0V = manager.latestValues.get('a0') ?? 0;
        expect(Math.abs(smoothed0V)).toBeLessThan(0.05);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('workgroup 16u of reduceDiagnostics samples 32-point spatial (phi, eTangential) bandProfile matching prescribed linear phi', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(24, 16, 99);
      paintRect(scene, 2, 4, 22, 12, MaterialCode.Silicon);
      const state = buildSimState(scene, CANONICAL_LESSON_WORLD);

      const { nx, ny, dx } = state.grid;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          const y = j * dx;
          state.grid.phi[j * (nx + 1) + i] = -2.0 + 0.15 * x + 0.05 * y;
        }
      }
      state.grid.ex.fill(-0.15);
      state.grid.ey.fill(-0.05);

      const voltmeter = {
        id: 'v1',
        type: 'voltmeter' as const,
        label: 'V_1',
        ax: 4,
        ay: 8,
        bx: 20,
        by: 8,
      };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const diag = await evalGpuProbes(gpu, [voltmeter]);

        expect(diag.bandProfile).toBeDefined();
        expect(diag.bandProfile!.length).toBe(64);
        expectPositiveNorm('diag.bandProfile', diag.bandProfile!);

        for (let k = 0; k < 32; k++) {
          const t = k / 31;
          const x = voltmeter.ax + t * (voltmeter.bx - voltmeter.ax);
          const y = voltmeter.ay + t * (voltmeter.by - voltmeter.ay);
          const expectedPhi = -2.0 + 0.15 * x + 0.05 * y;
          const expectedETang = -0.15;

          expect(diag.bandProfile![2 * k]).toBeCloseTo(expectedPhi, 4);
          expect(diag.bandProfile![2 * k + 1]).toBeCloseTo(expectedETang, 4);
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('voltmeter probe reduction uses samplePhi(b) - samplePhi(a) when switchOpen == 0 and -int E · dl when switchOpen == 1', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(24, 16, 77);
      paintRect(scene, 2, 4, 8, 12, MaterialCode.ContactMinus);
      paintRect(scene, 8, 4, 16, 12, MaterialCode.Metal);
      paintRect(scene, 16, 4, 22, 12, MaterialCode.ContactPlus);
      scene.source = { voltage: 4.0, on: true };
      scene.switchOpen = false;

      const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
      state.grid.ex.fill(-1.5);

      const voltmeter = {
        id: 'v1',
        type: 'voltmeter' as const,
        label: 'V_1',
        ax: 6,
        ay: 8,
        bx: 18,
        by: 8,
      };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([voltmeter]);

        // 1. Closed switch (switchOpen == 0): GPU reduceDiagnostics returns samplePhi(b) - samplePhi(a)
        gpu.runDiagnostics();
        const diagClosed = await gpu.flushDiagnostics();
        expectPositiveNorm('diagClosed.probeResults[0]', diagClosed.probeResults[0]);
        expect(Math.abs(diagClosed.probeResults[0])).toBeLessThanOrEqual(4.0 * 1.15);

        const pinDiff = state.grid.electrodeVoltages[2] - state.grid.electrodeVoltages[1];
        expect(pinDiff).toBeGreaterThan(1);
        const closedPinBudget = 8 * EPS_F32 * 0.7 + 2 * EPS_F32 * 18 * (1.4 / 8);
        expect(Math.abs(diagClosed.probeResults[0] - pinDiff)).toBeLessThanOrEqual(closedPinBudget);

        // 2. Open switch (switchOpen == 1): GPU reduceDiagnostics captures -int E · dl = -(-1.5) * (18 - 6) = 18.0
        state.scene.switchOpen = true;
        gpu.setSwitchOpen(true);
        gpu.runDiagnostics();
        const diagOpen = await gpu.flushDiagnostics();
        expectPositiveNorm('diagOpen.probeResults[0]', diagOpen.probeResults[0]);
        expect(diagOpen.probeResults[0]).toBeCloseTo(18.0, 3);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('G3: open-switch voltmeter with source off and non-zero phi = 0.1x integrates -int E . dl on GPU', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(37, 23, 5);
      scene.source = { voltage: 0, on: false };
      scene.switchOpen = true;
      const state = buildSimState(scene, DEFAULT_WORLD);
      state.grid.ex.fill(0.4);
      state.grid.ey.fill(-0.3);

      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          state.grid.phi[j * stride + i] = 0.1 * (i * dx);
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

      const N = 206;
      const openTol = 8 * N * EPS_F32 * Math.abs(expectedV);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        gpu.setSwitchOpen(true);
        const diag = await evalGpuProbes(gpu, [probe]);
        expectPositiveNorm('G3 diag.probeResults[0]', diag.probeResults[0]);
        expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(openTol);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('G4: small-signal closed-branch reading V = 0.004 V on phi = 1e-3*x is preserved within 8*eps*0.037 without flushing to zero', async () => {
    await withValidationScope(device, async () => {
      const state = createVer5fSceneAndState();
      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          state.grid.phi[j * stride + i] = 1e-3 * (i * dx);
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

      const tol = 8 * EPS_F32 * 0.037;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        const diag = await evalGpuProbes(gpu, [probe]);
        expectPositiveNorm('G4 diag.probeResults[0]', diag.probeResults[0]);
        expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(tol);
      } finally {
        gpu.destroy();
      }
    });
  });
});
