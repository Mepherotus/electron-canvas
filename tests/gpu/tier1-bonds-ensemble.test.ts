/**
 * @module tests/gpu/tier1-bonds-ensemble.test.ts — ADR-0021 Tier 1 ensemble oracles for the Conservative Valence-Bond Hamiltonian: 3-seed 2,000-step closed-box Silicon/Insulator energy, momentum and charge conservation; `F4` capacitor permittivity; and `F7` 2D mass-action Arrhenius thermal ionization.
 * @scope Verifies 3-seed 2,000-step closed-box `Metal|Si`, `MADM`, `NP` and `Si|Ins` energy/momentum/charge conservation at `dt = 0.01`, `T = 0.25` plus a `MADM` zero-bias current smoke, the `F4` parallel-plate capacitor left-assembly charge ratio (`>= 1.30x` versus Vacuum), the `F7` intrinsic-Silicon free-carrier ensemble (`ln(<N>) sqrt(T)` vs `1/T` slope in `[-1.85, -1.15]`, `R^2 >= 0.96`, `n_i(0.25) < 0.02`), and the zero `params.surroundingsT` source contract in `WGSL_BONDS`.
 * @anti-scope Must never store coupled multi-step run output as a reference; must never import lesson presets, `Engine`, or CPU solver routines; heterogeneous `energyOffset` accounting belongs to `PHYS-2B`; no file in this suite belongs to `test:gpu:ci` (it is discovered by `scripts/test-gpu.sh`).
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN the 2,000-step closed-box heterojunction geometries run, THE coupled push+bondEvents+deposit cycle SHALL sample total energy at `step <= 50 || step % 25 === 0`, conserve `snapshotEnergy.total` with `max |E(t) - E_0| / |E_0| <= 0.02`, conserve relativistic `snapshotMomentum` across every `bondEvents` pass within `1e-4`, keep `|snapshotTotalCharge| < 1e-4`, and keep `Si|Ins` free electrons out of the oxide.
 * - WHEN the `F4` 56x38 parallel-plate capacitor runs across seeds `1..3`, THE Insulator-gap left-assembly charge SHALL be at least `1.30x` the Vacuum-gap charge.
 * - WHEN the `F7` intrinsic-Silicon ensemble samples `T = [0.42, 0.50, 0.62, 0.78, 1.00] eV`, THE mass-action log-slope SHALL lie in `[-1.85, -1.15]` with `R^2 >= 0.96`, carrier growth SHALL be strictly positive, `n_i(0.25) < 0.02`, and `WGSL_BONDS` SHALL never read `params.surroundingsT`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { slotAnchor } from '../../src/sim/bonds.js';
import { CrossingCounter } from '../../src/sim/diagnostics.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { WGSL_BONDS } from '../../src/webgpu/stages/bonds.js';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotMomentum,
  snapshotTotalCharge,
} from '../../src/webgpu/evaluators.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import type { WorldSettings } from '../../src/sim/world.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const ENSEMBLE_WORLD: Partial<WorldSettings> = {
  c: 5,
  dx: 0.5,
  dt: 0.025,
  coreRadius: 0.5,
  dampedWall: true,
  mirrorBoundaryCore: false,
  latticeScattering: 'full',
  heatExchangeRate: 0,
  fermiPressure: 0.6,
  coreRepulsion: 0.45,
  surroundingsTemperature: 0.25,
  pumpRate: 0,
};

function anchorOf(state: SimState, slot: number): { x: number; y: number } {
  const a = { x: 0, y: 0, vx: 0, vy: 0 };
  slotAnchor(state.bonds, state.nuclei, slot, a);
  return a;
}

function boundAt(state: SimState, i: number, j: number): number {
  for (let k = 0; k < state.electrons.count; k++) {
    if (state.electrons.bound[k] !== 1) continue;
    const anc = anchorOf(state, state.electrons.slot[k]);
    if (Math.floor(anc.x) === i && Math.floor(anc.y) === j) return k;
  }
  throw new Error(`no bound electron at (${i}, ${j})`);
}

/**
 * Homogeneous 16x16 conducting closed-box block: four charge-neutral interior
 * vacancies (bound electron removed and host nucleus charge decremented), three
 * super-barrier bound electrons (`vx = 4.38`) and four statically displaced
 * neighbours so freeing, capture and hop events are all exercised.
 */
function closedBoxState(material: MaterialCode, T: number, seed: number): SimState {
  const scene = createScene(16, 16, seed);
  scene.fieldBoundary = 'conducting';
  paintRect(scene, 2, 2, 14, 14, material);
  const state = buildSimState(scene, { ...ENSEMBLE_WORLD, surroundingsTemperature: T });
  for (const [i, j] of [
    [5, 5],
    [8, 8],
    [10, 6],
    [6, 11],
  ]) {
    const electron = boundAt(state, i, j);
    const slot = state.electrons.slot[electron];
    state.bonds.slotOccupant[slot] = -1;
    state.electrons.bound[electron] = 2;
    state.nuclei.charge[state.bonds.spotA[slot >> 1]] -= 1;
  }
  const superBarrier = [9, 10, 11];
  const displaced = [20, 21, 22, 23];
  for (const k of superBarrier) {
    state.electrons.vx[k] = 4.38;
    state.electrons.vy[k] = 0;
  }
  for (const k of displaced) {
    state.electrons.x[k] += 0.3;
  }
  return state;
}

function momentumOf(snap: GpuSnapshot, state: SimState): { px: number; py: number } {
  const p = snapshotMomentum(snap, evaluatorContext(state));
  return { px: p.pxElectrons + p.pxNuclei, py: p.pyElectrons + p.pyNuclei };
}

function countFree(snap: GpuSnapshot): number {
  let free = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] === 0) free++;
  }
  return free;
}

describe('Tier 1 bond ensemble conservation', () => {
  it('V14: 2,000-step closed-box heterojunction geometries conserve energy, momentum and charge across seeds 1..3', async () => {
    type Geometry = 'Metal|Si' | 'MADM' | 'NP' | 'Si|Ins';
    const makeScene = (kind: Geometry, seed: number): Scene => {
      const scene = createScene(16, 8, seed);
      scene.fieldBoundary = 'conducting';
      paintRect(scene, 2, 1, 14, 7, MaterialCode.Vacuum);
      if (kind === 'Metal|Si') {
        paintRect(scene, 2, 1, 8, 7, MaterialCode.Metal);
        paintRect(scene, 8, 1, 14, 7, MaterialCode.Silicon);
      } else if (kind === 'MADM') {
        paintRect(scene, 2, 1, 5, 7, MaterialCode.Metal);
        paintRect(scene, 5, 1, 8, 7, MaterialCode.Acceptor);
        paintRect(scene, 8, 1, 11, 7, MaterialCode.Donor);
        paintRect(scene, 11, 1, 14, 7, MaterialCode.Metal);
      } else if (kind === 'NP') {
        paintRect(scene, 2, 1, 8, 7, MaterialCode.Donor);
        paintRect(scene, 8, 1, 14, 7, MaterialCode.Acceptor);
      } else {
        paintRect(scene, 2, 1, 8, 7, MaterialCode.Silicon);
        paintRect(scene, 8, 1, 14, 7, MaterialCode.Insulator);
      }
      return scene;
    };
    const world: Partial<WorldSettings> = {
      ...ENSEMBLE_WORLD,
      dt: 0.01,
      surroundingsTemperature: 0.25,
      heatExchangeRate: 0,
    };

    await withValidationScope(device, async () => {
      for (const kind of ['Metal|Si', 'MADM', 'NP', 'Si|Ins'] as const) {
        for (const seed of [1, 2, 3]) {
          const state = buildSimState(makeScene(kind, seed), world);
          state.grid.ex.fill(0);
          state.grid.ey.fill(0);
          state.grid.bz.fill(0);
          const gpu = await WebGPUEngine.create(device, state);
          try {
            const initial = await gpu.readSnapshot();
            const energy0 = snapshotEnergy(initial, evaluatorContext(state)).total;
            let maxDrift = 0;
            let maxMomentumDrift = 0;
            let maxCharge = 0;
            for (let step = 1; step <= 2000; step++) {
              gpu.runStages(['push']);
              const before = await gpu.readSnapshot();
              const pBefore = momentumOf(before, state);
              gpu.runStages(['bondEvents']);
              const after = await gpu.readSnapshot();
              gpu.runStages(['deposit']);
              const pAfter = momentumOf(after, state);
              maxMomentumDrift = Math.max(
                maxMomentumDrift,
                Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py),
              );
              if (step <= 50 || step % 25 === 0) {
                const total = snapshotEnergy(after, evaluatorContext(state)).total;
                maxDrift = Math.max(maxDrift, Math.abs(total - energy0) / Math.abs(energy0));
                maxCharge = Math.max(maxCharge, Math.abs(snapshotTotalCharge(after)));
              }
              if (kind === 'Si|Ins' && step === 2000) {
                for (let p = 0; p < after.electrons.bound.length; p++) {
                  if (after.electrons.bound[p] !== 0) continue;
                  const px = after.electrons.x[p]!;
                  const py = after.electrons.y[p]!;
                  expect(
                    px >= 8 && px < 14 && py >= 1 && py < 7,
                    'Si|Ins free electron in the oxide',
                  ).toBe(false);
                }
              }
            }
            expectPositiveNorm(`${kind} seed ${seed} energy`, energy0);
            expect(maxDrift).toBeLessThanOrEqual(0.02);
            expect(maxMomentumDrift).toBeLessThan(1e-4);
            expect(maxCharge).toBeLessThan(1e-4);
          } finally {
            gpu.destroy();
          }
        }
      }

      // 1-seed 2,000-step FULL_STEP zero-bias smoke on MADM: |<I>| < 0.02 A.
      const state = buildSimState(makeScene('MADM', 1), world);
      state.crossingCounters.push(new CrossingCounter(8, 1, 8, 7));
      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let step = 0; step < 2000; step++) gpu.step(1);
        const snap = await gpu.readSnapshot();
        const meanI = Math.abs(snap.counters[0] ?? 0) / (2000 * world.dt!);
        expect(meanI).toBeLessThan(0.02);
      } finally {
        gpu.destroy();
      }
    });
  }, 900_000);

  it('F4: parallel-plate capacitor with Insulator gap stores at least 1.30x the Vacuum-gap left-assembly charge on seeds 1..3', async () => {
    const capacitorScene = (gapMaterial: MaterialCode, seed: number): Scene => {
      const scene = createScene(56, 38, seed);
      scene.fieldBoundary = 'absorbing';
      scene.source = { voltage: 8.0, on: true };
      scene.switchOpen = false;
      paintRect(scene, 4, 11, 12, 27, MaterialCode.ContactMinus);
      paintRect(scene, 12, 4, 18, 34, MaterialCode.Metal);
      paintRect(scene, 18, 4, 28, 34, gapMaterial);
      paintRect(scene, 28, 4, 34, 34, MaterialCode.Metal);
      paintRect(scene, 34, 11, 42, 27, MaterialCode.ContactPlus);
      return scene;
    };

    const leftAssemblyCharge = (snap: GpuSnapshot, dx: number): number => {
      let q = 0;
      for (let k = 0; k < snap.nuclei.x.length; k++) {
        if (snap.nuclei.x[k]! < 18) q += snap.nuclei.charge[k]!;
      }
      for (let i = 0; i < snap.electrons.x.length; i++) {
        if (snap.electrons.bound[i] !== 2 && snap.electrons.x[i]! < 18) q -= 1;
      }
      if (snap.rhoPad) {
        const sideNodes = Math.round(18 / dx) + 1;
        const stride = Math.round(56 / dx) + 1;
        for (let g = 0; g < snap.rhoPad.length; g++) {
          if (g % stride < sideNodes) q += snap.rhoPad[g]! * dx * dx;
        }
      }
      return q;
    };

    const meanAbsLeftCharge = async (gapMaterial: MaterialCode, seed: number): Promise<number> => {
      const state = buildSimState(capacitorScene(gapMaterial, seed), ENSEMBLE_WORLD);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const samples: number[] = [];
        for (let step = 1; step <= 1600; step++) {
          gpu.step(1);
          if (step >= 800 && (step - 800) % 50 === 0) {
            samples.push(leftAssemblyCharge(await gpu.readSnapshot(), 0.5));
          }
        }
        const meanAbs = samples.reduce((a, b) => a + Math.abs(b), 0) / samples.length;
        expectPositiveNorm(`gap ${gapMaterial} seed ${seed} left charge`, meanAbs);
        return meanAbs;
      } finally {
        gpu.destroy();
      }
    };

    await withValidationScope(device, async () => {
      for (const seed of [1, 2, 3]) {
        const insulator = await meanAbsLeftCharge(MaterialCode.Insulator, seed);
        const vacuum = await meanAbsLeftCharge(MaterialCode.Vacuum, seed);
        expect(insulator / vacuum).toBeGreaterThanOrEqual(1.3);
      }
    });
  }, 900_000);

  it('F7: intrinsic Silicon 2D mass-action Arrhenius ionization slope in [-1.85, -1.15] with R^2 >= 0.96 and n_i(0.25) < 0.02', async () => {
    const temperatures = [0.42, 0.5, 0.62, 0.78, 1.0];
    const meanFree: number[] = [];
    const meanFreeAt = async (T: number): Promise<number> => {
      const scene = createScene(20, 20, 42);
      scene.fieldBoundary = 'absorbing';
      paintRect(scene, 3, 3, 17, 17, MaterialCode.Silicon);
      const state = buildSimState(scene, {
        ...ENSEMBLE_WORLD,
        surroundingsTemperature: T,
        heatExchangeRate: 0.1,
      });
      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let step = 0; step < 800; step++) gpu.step(1);
        let sum = 0;
        for (let frame = 0; frame < 10; frame++) {
          for (let step = 0; step < 80; step++) gpu.step(1);
          sum += countFree(await gpu.readSnapshot());
        }
        return sum / 10;
      } finally {
        gpu.destroy();
      }
    };
    await withValidationScope(device, async () => {
      for (const T of temperatures) meanFree.push(await meanFreeAt(T));
    });

    for (const n of meanFree) expectPositiveNorm('F7 mean free carriers', n);
    expect(meanFree[4]!).toBeGreaterThan(meanFree[0]!);

    const xs = temperatures.map((T) => 1 / T);
    const ys = meanFree.map((n, i) => Math.log(n * Math.sqrt(temperatures[i]!)));
    const n = xs.length;
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < n; i++) {
      sxx += (xs[i]! - meanX) ** 2;
      sxy += (xs[i]! - meanX) * (ys[i]! - meanY);
      syy += (ys[i]! - meanY) ** 2;
    }
    const slope = sxy / sxx;
    const rSquared = (sxy * sxy) / (sxx * syy);
    expect(slope).toBeGreaterThanOrEqual(-1.85);
    expect(slope).toBeLessThanOrEqual(-1.15);
    expect(rSquared).toBeGreaterThanOrEqual(0.96);

    const cold = await withValidationScope(device, async () => meanFreeAt(0.25));
    expect(cold / (14 * 14)).toBeLessThan(0.02);
    expect(WGSL_BONDS.includes('params.surroundingsT')).toBe(false);
  }, 900_000);
});
