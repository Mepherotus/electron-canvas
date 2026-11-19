/**
 * @module tests/gpu/tier1-bonds-ensemble.test.ts — ADR-0021 Tier 1 ensemble oracles for the Conservative Valence-Bond Hamiltonian: 3-seed 2,000-step closed-box Silicon/Insulator energy, momentum and charge conservation; `F4` capacitor permittivity; and `F7` 2D mass-action Arrhenius thermal ionization.
 * @scope Verifies long-horizon `BondStage` + `PushStage` conservation on homogeneous dampedWall blocks (Silicon at `T = 0.65 eV`, Insulator at `T = 0.45 eV`, 4 charge-neutral vacancies plus super-barrier carriers), the `F4` parallel-plate capacitor left-assembly charge ratio (`>= 1.30x` versus Vacuum), the `F7` intrinsic-Silicon free-carrier ensemble (`ln(<N>) sqrt(T)` vs `1/T` slope in `[-0.75, -0.35]`, `R^2 >= 0.96`), and the zero `params.surroundingsT` source contract in `WGSL_BONDS`.
 * @anti-scope Must never store coupled multi-step run output as a reference; must never import lesson presets, `Engine`, or CPU solver routines; heterogeneous `energyOffset` accounting belongs to `PHYS-2B`; no file in this suite belongs to `test:gpu:ci` (it is discovered by `scripts/test-gpu.sh`).
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN the 2,000-step closed-box Silicon/Insulator block runs, THE coupled push+bondEvents+deposit cycle SHALL conserve `snapshotEnergy.total` with `max |E(t) - E_0| / |E_0| <= 0.02`, conserve relativistic `snapshotMomentum` across every `bondEvents` pass within `1e-4`, keep `|snapshotTotalCharge| < 1e-4`, and produce `freeChanges > 0` and `slotChanges > 0`.
 * - WHEN the `F4` 56x38 parallel-plate capacitor runs across seeds `1..3`, THE Insulator-gap left-assembly charge SHALL be at least `1.30x` the Vacuum-gap charge.
 * - WHEN the `F7` intrinsic-Silicon ensemble samples `T = [0.25, 0.32, 0.42, 0.55, 0.70] eV`, THE mass-action log-slope SHALL lie in `[-0.75, -0.35]` with `R^2 >= 0.96`, carrier growth SHALL be strictly positive, and `WGSL_BONDS` SHALL never read `params.surroundingsT`.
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
  it('V14: 2,000-step closed-box Silicon and Insulator conserve energy, per-bondEvents momentum and charge across seeds 1..3', async () => {
    await withValidationScope(device, async () => {
      for (const [material, T] of [
        [MaterialCode.Silicon, 0.65],
        [MaterialCode.Insulator, 0.45],
      ] as const) {
        for (const seed of [1, 2, 3]) {
          const state = closedBoxState(material, T, seed);
          const gpu = await WebGPUEngine.create(device, state);
          try {
            let energy0 = 0;
            let maxDrift = 0;
            let maxMomentumDrift = 0;
            let maxCharge = 0;
            let freeChanges = 0;
            let slotChanges = 0;
            let prevBound: Uint32Array | null = null;
            let prevSlot: Int32Array | null = null;
            for (let step = 1; step <= 2000; step++) {
              gpu.runStages(['push']);
              const before = await gpu.readSnapshot();
              const pBefore = momentumOf(before, state);
              gpu.runStages(['bondEvents']);
              const after = await gpu.readSnapshot();
              gpu.runStages(['deposit']);

              const total = snapshotEnergy(after, evaluatorContext(state)).total;
              if (step === 1) energy0 = total;
              maxDrift = Math.max(maxDrift, Math.abs(total - energy0) / Math.abs(energy0));
              const pAfter = momentumOf(after, state);
              maxMomentumDrift = Math.max(
                maxMomentumDrift,
                Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py),
              );
              maxCharge = Math.max(maxCharge, Math.abs(snapshotTotalCharge(after)));

              if (prevBound && prevSlot) {
                for (let k = 0; k < after.electrons.bound.length; k++) {
                  if (prevBound[k] === 1 && after.electrons.bound[k] === 0) freeChanges++;
                  if (prevSlot[k] !== after.electrons.slot[k]) slotChanges++;
                }
              }
              prevBound = new Uint32Array(after.electrons.bound);
              prevSlot = new Int32Array(after.electrons.slot);
            }
            expectPositiveNorm(`material ${material} seed ${seed} energy`, energy0);
            expect(maxDrift).toBeLessThanOrEqual(0.02);
            expect(maxMomentumDrift).toBeLessThan(1e-4);
            expect(maxCharge).toBeLessThan(1e-4);
            expect(freeChanges).toBeGreaterThan(0);
            expect(slotChanges).toBeGreaterThan(0);
          } finally {
            gpu.destroy();
          }
        }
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

  it('F7: intrinsic Silicon 2D mass-action Arrhenius ionization slope in [-0.75, -0.35] with R^2 >= 0.96 and zero params.surroundingsT reads', async () => {
    const temperatures = [0.25, 0.32, 0.42, 0.55, 0.7];
    const meanFree: number[] = [];
    await withValidationScope(device, async () => {
      for (const T of temperatures) {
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
          meanFree.push(sum / 10);
        } finally {
          gpu.destroy();
        }
      }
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
    expect(slope).toBeGreaterThanOrEqual(-0.75);
    expect(slope).toBeLessThanOrEqual(-0.35);
    expect(rSquared).toBeGreaterThanOrEqual(0.96);
    expect(WGSL_BONDS.includes('params.surroundingsT')).toBe(false);
  }, 900_000);
});
