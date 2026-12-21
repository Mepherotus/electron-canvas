/**
 * @module tests/gpu/tier1-relations.test.ts — Fast Dawn Tier 1 relational smoke checks retained from `F3`: vacuum dual-Yee Poynting `O(dt^2)` conservation and the 1-seed `resistiveLoop` Poynting-vs-Joule/bath balance (`balanceError <= 0.32`, `subBoxBridgeShare < 0.05`); full 3-seed `F1`/`F2`/`F3` relational contracts live in `tests/long/lesson-contracts.test.ts`.
 * @scope Verifies 1-seed `resistiveLoop` `F3` balance (`intPoynting > 0.5`, `intBath > 0.5`, `balanceError <= 0.32`, positive companion norms), vacuum dual-Yee Poynting `O(dt^2)` conservation (`< 5e-4` at `dt = 0.025`, `>= 3.5x` reduction at `dt = 0.0125`), and the `kBlock = 25` sliding-endpoint vacuum-halo box.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU `feasibility/` runners; must never store coupled simulation output snapshots; full 3-seed relational scaling/arrival contracts live in `tests/long/lesson-contracts.test.ts`.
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
import { vacuumBox, resistiveLoop } from './helpers/microScenes.js';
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
    const chunk = Math.min(100, totalSteps - done);
    gpu.step(chunk);
    done += chunk;
    await gpu.state.device.queue.onSubmittedWorkDone();
  }
}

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
    await stepDrained(gpu, warmSteps);
    const sampleCount = Math.round(windowSteps / every);
    const u: number[] = [];
    const phi: number[] = [];
    const bath: number[] = [];
    for (let k = 0; k <= sampleCount; k++) {
      if (k > 0) await stepDrained(gpu, every);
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
    'resistiveLoop 1-seed F3 smoke: inward Poynting influx matches EM/matter/bath energy change within 32%',
    async () => {
      await withValidationScope(device, async () => {
        const box: YeeSubBox = { i0: 24, i1: 56, j0: 31, j1: 39 };
        const seedProbe = resistiveLoop(1, 6.0);
        const probeState = buildSimState(seedProbe, CANONICAL_LESSON_WORLD);
        const share = subBoxBridgeShare(seedProbe, probeState.world, box);
        expect(share).toBeLessThan(0.05);

        const seed = 1;
        const scene = resistiveLoop(seed, 6.0);
        const balance = await measureSubBoxBalance(scene, box, 600, 1200, 4, 25);
        expectPositiveNorm(`intPoynting (seed=${seed})`, balance.intPoynting);
        expectPositiveNorm(`intBath (seed=${seed})`, balance.intBath);
        expect(balance.intPoynting).toBeGreaterThan(0.5);
        expect(balance.intBath).toBeGreaterThan(0.5);
        expect(balance.balanceError).toBeLessThanOrEqual(0.32);
      });
    },
    300_000,
  );
});
