/**
 * @module tests/gpu/tier1-relations.test.ts — ADR-0021 Tier 1 relational GPU physics verification (`F1` current scaling, `F2` signal arrival before charge drift, and `F3` discrete Yee Poynting energy balance) on `uniformStrip`, `vacuumBox`, and `resistiveLoop`.
 * @scope Verifies isothermal bath-coupled (`heatExchangeRate: 0.5`, 3000-step window) 3-seed `F1` voltage scaling (`mean I(4 V) / mean I(2 V)` in `[1.6, 2.4]`) and `F1` width scaling (`mean I(H=6) / mean I(H=3)` in `[1.6, 2.4]`), 3-seed `F2` signal arrival before charge drift (`tFar <= 5 L / c` over an 80-snapshot $t = 10.0$ scan after 200 warmup + 60 baseline snapshots, with collective net near-contact charge drift `|mean(x - x0)| <= 1` site at `tFar` and positive 400-step forward drift), vacuum dual-Yee Poynting `O(dt^2)` conservation, and 3-seed `resistiveLoop` Poynting-vs-Joule/bath `F3` balance (`balanceError <= 0.32`, `subBoxBridgeShare < 0.05`) with zero stored golden reference numbers.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU `feasibility/` runners; must never store coupled simulation output snapshots.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY relational assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * - EVERY `F3` sub-box SHALL sit in a vacuum halo outside the electrode pads (`subBoxBridgeShare < 0.05`) and average over `kBlock = 25` sliding endpoint pairs.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { uniformStrip, uniformStripCounter, vacuumBox, resistiveLoop } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { CANONICAL_LESSON_WORLD, type WorldSettings } from '../../src/sim/world.js';
import type { Scene } from '../../src/sim/scene.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import {
  evaluatorContext,
  yeeSubBoxInwardPoyntingPower,
  yeeSubBoxEmEnergy,
  subBoxEnergyAndBathPower,
  type YeeSubBox,
} from '../../src/webgpu/evaluators.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

async function stepDrained(gpu: WebGPUEngine, totalSteps: number): Promise<void> {
  let done = 0;
  while (done < totalSteps) {
    const chunk = Math.min(200, totalSteps - done);
    gpu.step(chunk);
    done += chunk;
    await gpu.state.device.queue.onSubmittedWorkDone();
  }
}

async function measureStripCurrent(L: number, H: number, V: number, seed = 1): Promise<number> {
  const scene = uniformStrip(L, H, V, seed);
  const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD, heatExchangeRate: 0.5 });
  state.crossingCounters.push(uniformStripCounter(L, H));

  const gpu = await WebGPUEngine.create(device, state);
  try {
    await stepDrained(gpu, 500);
    const snap0 = await gpu.readSnapshot();
    const c0 = snap0.counters[0];

    await stepDrained(gpu, 3000);
    const snap1 = await gpu.readSnapshot();
    const c1 = snap1.counters[0];

    return Math.abs(c1 - c0) / 3000;
  } finally {
    gpu.destroy();
  }
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

const baseStripCurrentCache = new Map<number, Promise<number>>();
function getBaseStripCurrent(seed: number): Promise<number> {
  let pending = baseStripCurrentCache.get(seed);
  if (!pending) {
    pending = measureStripCurrent(20, 3, 2, seed);
    baseStripCurrentCache.set(seed, pending);
  }
  return pending;
}

function meanFarVx(bound: Uint32Array, x: Float32Array, vx: Float32Array): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < bound.length; i++) {
    if (bound[i] === 0 && x[i] >= 36 && x[i] < 46) {
      sum += vx[i];
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

describe('Tier 1 Relational Oracles on uniformStrip (F1, F2)', () => {
  it(
    'F1 isothermal bath-coupled voltage scaling: doubling strip voltage (4 V vs 2 V at H = 3, heatExchangeRate = 0.5) scales 3-seed mean current by [1.6, 2.4]',
    async () => {
      await withValidationScope(device, async () => {
        const i2V: number[] = [];
        const i4V: number[] = [];
        for (const seed of [1, 2, 3]) {
          i2V.push(await getBaseStripCurrent(seed));
          i4V.push(await measureStripCurrent(20, 3, 4, seed));
        }
        expectPositiveNorm('I(2 V) seed mean', mean(i2V));
        expectPositiveNorm('I(4 V) seed mean', mean(i4V));

        const ratio = mean(i4V) / mean(i2V);
        expect(ratio).toBeGreaterThanOrEqual(1.6);
        expect(ratio).toBeLessThanOrEqual(2.4);
      });
    },
    600_000,
  );

  it(
    'F1 isothermal bath-coupled width scaling: doubling strip width (H = 6 vs H = 3 at 2 V, heatExchangeRate = 0.5) scales 3-seed mean current by [1.6, 2.4]',
    async () => {
      await withValidationScope(device, async () => {
        const iH3: number[] = [];
        const iH6: number[] = [];
        for (const seed of [1, 2, 3]) {
          iH3.push(await getBaseStripCurrent(seed));
          iH6.push(await measureStripCurrent(20, 6, 2, seed));
        }
        expectPositiveNorm('I(H = 3) seed mean', mean(iH3));
        expectPositiveNorm('I(H = 6) seed mean', mean(iH6));

        const ratio = mean(iH6) / mean(iH3);
        expect(ratio).toBeGreaterThanOrEqual(1.6);
        expect(ratio).toBeLessThanOrEqual(2.4);
      });
    },
    600_000,
  );

  it(
    'F2 signal arrival before charge drift: far-window drift velocity exceeds 5 SD before near-contact electrons drift 1 site across 3 seeds',
    async () => {
      await withValidationScope(device, async () => {
        const L = 40;
        const H = 8;
        const V = 8;

        for (const seed of [1, 2, 3]) {
          const scene = uniformStrip(L, H, V, seed);
          scene.source = { voltage: V, on: false };
          const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
          const dt = state.world.dt;
          const maxTFar = (5 * L) / state.world.c;

          const gpu = await WebGPUEngine.create(device, state);
          try {
            gpu.step(200);
            let lastPreSnap = await gpu.readSnapshot();

            const preSamples: number[] = [];
            for (let s = 0; s < 60; s++) {
              gpu.step(5);
              lastPreSnap = await gpu.readSnapshot();
              preSamples.push(
                meanFarVx(
                  lastPreSnap.electrons.bound,
                  lastPreSnap.electrons.x,
                  lastPreSnap.electrons.vx,
                ),
              );
            }

            let noiseMean = 0;
            for (const v of preSamples) noiseMean += v;
            noiseMean /= preSamples.length;

            let noiseVar = 0;
            for (const v of preSamples) noiseVar += (v - noiseMean) ** 2;
            const noiseSd = Math.sqrt(noiseVar / (preSamples.length - 1));
            expectPositiveNorm(`F2 pre-switch noiseSd (seed=${seed})`, noiseSd);

            const nearIndices: number[] = [];
            for (let i = 0; i < lastPreSnap.electrons.bound.length; i++) {
              if (
                lastPreSnap.electrons.bound[i] === 0 &&
                lastPreSnap.electrons.x[i] >= 6 &&
                lastPreSnap.electrons.x[i] < 14
              ) {
                nearIndices.push(i);
              }
            }
            expect(nearIndices.length).toBeGreaterThan(0);

            const nearX0 = nearIndices.map((idx) => lastPreSnap.electrons.x[idx]);

            gpu.setSource(V, true);

            const threshold = noiseMean + 5 * noiseSd;
            let tFar: number | null = null;
            let dispAtTFar = Number.POSITIVE_INFINITY;
            let endMeanDrift = 0;
            let peakFarVx = 0;

            for (let s = 1; s <= 80; s++) {
              gpu.step(5);
              const snap = await gpu.readSnapshot();
              const farVx = meanFarVx(snap.electrons.bound, snap.electrons.x, snap.electrons.vx);
              if (Math.abs(farVx) > peakFarVx) peakFarVx = Math.abs(farVx);

              if (tFar === null && farVx > threshold) {
                tFar = s * 5 * dt;
                let sumSignedDisp = 0;
                for (let k = 0; k < nearIndices.length; k++) {
                  sumSignedDisp += snap.electrons.x[nearIndices[k]] - nearX0[k];
                }
                dispAtTFar = Math.abs(sumSignedDisp / nearIndices.length);
              }

              if (s === 80) {
                let sumEndDisp = 0;
                for (let k = 0; k < nearIndices.length; k++) {
                  sumEndDisp += snap.electrons.x[nearIndices[k]] - nearX0[k];
                }
                endMeanDrift = sumEndDisp / nearIndices.length;
              }
            }

            expectPositiveNorm(`F2 peak farVx (seed=${seed})`, peakFarVx);
            expectPositiveNorm(`F2 400-step near-contact net drift (seed=${seed})`, endMeanDrift);
            expect(endMeanDrift).toBeGreaterThan(0);
            expect(tFar).not.toBeNull();
            expect(tFar!).toBeLessThanOrEqual(maxTFar);
            expect(dispAtTFar).toBeLessThanOrEqual(1.0);
          } finally {
            gpu.destroy();
          }
        }
      });
    },
    240_000,
  );
});

function subBoxBridgeShare(scene: Scene, world: WorldSettings, box: YeeSubBox): number {
  const drive = buildElectrodeDriveData(scene, world);
  const dx = world.dx;
  const nx = Math.round(scene.width / dx);
  const ny = Math.round(scene.height / dx);
  const strideEy = nx + 1;
  const nEx = nx * (ny + 1);
  let total = 0;
  let onBox = 0;
  for (const branch of drive.branches) {
    for (const edge of branch.edges) {
      const g2 = edge.gVal * edge.gVal;
      total += g2;
      let onFace = false;
      if (edge.edgeIdx < nEx) {
        const i = edge.edgeIdx % nx;
        const j = Math.floor(edge.edgeIdx / nx);
        onFace = (j === box.j0 || j === box.j1) && i >= box.i0 && i < box.i1;
      } else {
        const k = edge.edgeIdx - nEx;
        const i = k % strideEy;
        const j = Math.floor(k / strideEy);
        onFace = (i === box.i0 || i === box.i1) && j >= box.j0 && j < box.j1;
      }
      if (onFace) onBox += g2;
    }
  }
  return total > 0 ? onBox / total : 0;
}

interface SubBoxBalance {
  intPoynting: number;
  intBath: number;
  dU: number;
  balanceError: number;
}

async function measureSubBoxBalance(
  scene: Scene,
  box: YeeSubBox,
  warmSteps: number,
  windowSteps: number,
  every: number,
  kBlock: number,
): Promise<SubBoxBalance> {
  const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
  const gpu = await WebGPUEngine.create(device, state);
  try {
    const ctx = evaluatorContext(state);
    gpu.step(warmSteps);
    const sampleCount = Math.round(windowSteps / every);
    const u: number[] = [];
    const phi: number[] = [];
    const bath: number[] = [];
    for (let k = 0; k <= sampleCount; k++) {
      if (k > 0) gpu.step(every);
      const snap = await gpu.readSnapshot();
      const energy = subBoxEnergyAndBathPower(snap, ctx, box);
      u.push(energy.total);
      phi.push(yeeSubBoxInwardPoyntingPower(snap, ctx, box));
      bath.push(energy.bathPower);
    }
    const dtSpan = every * state.world.dt;
    let dUSum = 0;
    let phiSum = 0;
    let bathSum = 0;
    for (let tau = 0; tau < kBlock; tau++) {
      const end = sampleCount - kBlock + 1 + tau;
      dUSum += u[end]! - u[tau]!;
      let intPhi = 0.5 * (phi[tau]! + phi[end]!);
      let intBath = 0.5 * (bath[tau]! + bath[end]!);
      for (let k = tau + 1; k < end; k++) {
        intPhi += phi[k]!;
        intBath += bath[k]!;
      }
      phiSum += intPhi * dtSpan;
      bathSum += intBath * dtSpan;
    }
    const dU = dUSum / kBlock;
    const intPoynting = phiSum / kBlock;
    const intBath = bathSum / kBlock;
    const denom = Math.max(Math.abs(intPoynting), Math.abs(dU + intBath));
    return {
      dU,
      intPoynting,
      intBath,
      balanceError:
        denom > 0 ? Math.abs(intPoynting - (dU + intBath)) / denom : Number.POSITIVE_INFINITY,
    };
  } finally {
    gpu.destroy();
  }
}

function trapezoidFieldState(a: GpuSnapshot, b: GpuSnapshot): GpuSnapshot {
  const average = (x: Float32Array, y: Float32Array): Float32Array => {
    const out = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = 0.5 * (x[i]! + y[i]!);
    return out;
  };
  return {
    ...b,
    ex: average(a.ex, b.ex),
    ey: average(a.ey, b.ey),
    bz: average(a.bz, b.bz),
  };
}

async function vacuumYeeResidual(dt: number): Promise<{
  residual: number;
  deltaU: number;
  intPhi: number;
}> {
  const scene = vacuumBox(24, 24, 'conducting', 1);
  const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD, dt });
  const { nx, ny, dx } = state.grid;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * dx;
      const y = (j + 0.5) * dx;
      state.grid.bz[j * nx + i] = 2.0 * Math.exp(-(((x - 12.0) ** 2 + (y - 12.0) ** 2) / 4.0));
    }
  }
  const gpu = await WebGPUEngine.create(device, state);
  try {
    const ctx = evaluatorContext(state);
    const box: YeeSubBox = { i0: 14, i1: 34, j0: 14, j1: 34 };
    const snaps: GpuSnapshot[] = [await gpu.readSnapshot()];
    const steps = Math.round(1.0 / dt);
    for (let k = 0; k < steps; k++) {
      gpu.step(1);
      snaps.push(await gpu.readSnapshot());
    }
    const u0 = yeeSubBoxEmEnergy(snaps[0]!, ctx, box);
    const uM = yeeSubBoxEmEnergy(snaps[steps]!, ctx, box);
    let intPhi = 0;
    for (let k = 0; k < steps; k++) {
      intPhi += yeeSubBoxInwardPoyntingPower(trapezoidFieldState(snaps[k]!, snaps[k + 1]!), ctx, box);
    }
    intPhi *= dt;
    const deltaU = uM - u0;
    return {
      residual: Math.abs(deltaU - intPhi) / Math.abs(deltaU),
      deltaU,
      intPhi,
    };
  } finally {
    gpu.destroy();
  }
}

describe('Tier 1 F3 discrete Yee Poynting theorem', () => {
  it(
    'vacuum radial pulse: dual-face Yee Poynting residual < 5e-4 at dt = 0.025 and >= 3.5x reduction at dt = 0.0125',
    async () => {
      await withValidationScope(device, async () => {
        const coarse = await vacuumYeeResidual(0.025);
        const fine = await vacuumYeeResidual(0.0125);
        expectPositiveNorm('coarse |dU|', Math.abs(coarse.deltaU));
        expectPositiveNorm('coarse intPhi', Math.abs(coarse.intPhi));
        expect(Math.abs(coarse.deltaU)).toBeGreaterThan(1.0);
        expect(coarse.residual).toBeLessThan(5e-4);
        expectPositiveNorm('fine residual', fine.residual);
        expect(coarse.residual / fine.residual).toBeGreaterThanOrEqual(3.5);
      });
    },
    240_000,
  );

  it(
    'resistiveLoop 3-seed F3 balance: inward Poynting influx matches EM/matter/bath energy change within 32%',
    async () => {
      await withValidationScope(device, async () => {
        const box: YeeSubBox = { i0: 24, i1: 56, j0: 31, j1: 39 };
        const seedProbe = resistiveLoop(1, 6.0);
        const probeState = buildSimState(seedProbe, CANONICAL_LESSON_WORLD);
        const share = subBoxBridgeShare(seedProbe, probeState.world, box);
        expect(share).toBeLessThan(0.05);

        for (const seed of [1, 2, 3]) {
          const scene = resistiveLoop(seed, 6.0);
          const balance = await measureSubBoxBalance(scene, box, 600, 1200, 4, 25);
          expectPositiveNorm(`intPoynting (seed=${seed})`, balance.intPoynting);
          expectPositiveNorm(`intBath (seed=${seed})`, balance.intBath);
          expect(balance.intPoynting).toBeGreaterThan(0.5);
          expect(balance.intBath).toBeGreaterThan(0.5);
          expect(balance.balanceError).toBeLessThanOrEqual(0.32);
        }
      });
    },
    600_000,
  );
});
