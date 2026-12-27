/**
 * @module tests/gpu/tier1-bonds-ensemble.test.ts — Fast Dawn smoke checks retained from the Tier 1 bond ensemble suite: 1-seed 200-step `V14` closed-box conservation, 1-seed `F4` permittivity ratio, and the zero `params.surroundingsT` source contract in `WGSL_BONDS`; the full 3-seed `V14`/`F4`/`F7` and `MADM` zero-bias contracts live in `tests/long/lesson-contracts.test.ts`.
 * @scope Verifies the retained `V14` 1-seed `Metal|Si` and `Si|Ins` closed-box energy/momentum/charge smoke and zero `Si|Ins` oxide free electrons, the PHYS-5 `1D-C` 200-step closed `16x8` `Donor | Silicon | Acceptor` trilayer energy/charge smoke, the retained `F4` 1-seed `56x38` capacitor Insulator/Vacuum left-assembly charge ratio `>= 1.30x`, and `WGSL_BONDS` never reading `params.surroundingsT`.
 * @anti-scope Must never store coupled multi-step run output as a reference; must never import lesson presets, `Engine`, or CPU solver routines; full 3-seed ensemble sweeps live in `tests/long/lesson-contracts.test.ts`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN the 200-step closed-box `Metal|Si`/`Si|Ins` smoke runs, THE coupled push+bondEvents+deposit cycle SHALL conserve `snapshotEnergy.total` with `max |E(t) - E_0| / |E_0| <= 0.02`, conserve relativistic `snapshotMomentum` across every `bondEvents` pass within `1e-4`, keep `|snapshotTotalCharge| < 1e-4`, and leave zero `Si|Ins` free electrons in the oxide.
 * - WHEN the PHYS-5 200-step closed `16x8` `Donor | Silicon | Acceptor` trilayer smoke runs, THE coupled push+bondEvents+deposit cycle SHALL conserve `snapshotEnergy.total` with `max |E(t) - E_0| / |E_0| <= 0.02` and keep `|snapshotTotalCharge| < 1e-4`.
 * - WHEN the 1-seed `F4` 56x38 parallel-plate capacitor runs, THE Insulator-gap left-assembly charge SHALL be at least `1.30x` the Vacuum-gap charge.
 * - THE `WGSL_BONDS` source SHALL never read `params.surroundingsT`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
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

function momentumOf(snap: GpuSnapshot, state: SimState): { px: number; py: number } {
  const p = snapshotMomentum(snap, evaluatorContext(state));
  return { px: p.pxElectrons + p.pxNuclei, py: p.pyElectrons + p.pyNuclei };
}

describe('Tier 1 bond ensemble conservation', () => {
  it('V14 smoke: 200-step Metal|Si and Si|Ins closed-box conserve energy, momentum and charge with zero oxide electrons', async () => {
    const makeScene = (kind: 'Metal|Si' | 'Si|Ins', seed: number): Scene => {
      const scene = createScene(16, 8, seed);
      scene.fieldBoundary = 'conducting';
      paintRect(scene, 2, 1, 14, 7, MaterialCode.Vacuum);
      if (kind === 'Metal|Si') {
        paintRect(scene, 2, 1, 8, 7, MaterialCode.Metal);
        paintRect(scene, 8, 1, 14, 7, MaterialCode.Silicon);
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
      for (const kind of ['Metal|Si', 'Si|Ins'] as const) {
        const seed = 1;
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
          for (let step = 1; step <= 200; step++) {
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
            if (kind === 'Si|Ins' && step === 200) {
              for (let p = 0; p < after.electrons.bound.length; p++) {
                if (after.electrons.bound[p] !== 0) continue;
                const px = after.electrons.x[p]!;
                const py = after.electrons.y[p]!;
                expect(px >= 8 && px < 14 && py >= 1 && py < 7).toBe(false);
              }
            }
          }
          expectPositiveNorm(`${kind} energy0`, energy0);
          expect(maxDrift).toBeLessThanOrEqual(0.02);
          expect(maxMomentumDrift).toBeLessThan(1e-4);
          expect(maxCharge).toBeLessThan(1e-4);
        } finally {
          gpu.destroy();
        }
      }
    });
  }, 300_000);

  it('PHYS-5 trilayer smoke: 200-step closed 16x8 Donor | Silicon | Acceptor conserves energy and charge', async () => {
    const world: Partial<WorldSettings> = {
      ...ENSEMBLE_WORLD,
      dt: 0.01,
      surroundingsTemperature: 0.25,
      heatExchangeRate: 0,
    };
    await withValidationScope(device, async () => {
      const scene = createScene(16, 8, 1);
      scene.fieldBoundary = 'conducting';
      paintRect(scene, 2, 1, 6, 7, MaterialCode.Donor);
      paintRect(scene, 6, 1, 10, 7, MaterialCode.Silicon);
      paintRect(scene, 10, 1, 14, 7, MaterialCode.Acceptor);
      const state = buildSimState(scene, world);
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);
      const ctx = evaluatorContext(state);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const initial = await gpu.readSnapshot();
        const energy0 = snapshotEnergy(initial, ctx).total;
        expectPositiveNorm('trilayer energy0', energy0);
        let maxDrift = 0;
        let maxCharge = 0;
        for (let step = 1; step <= 200; step++) {
          gpu.runStages(['push']);
          gpu.runStages(['bondEvents']);
          if (step <= 50 || step % 25 === 0) {
            const snap = await gpu.readSnapshot();
            const total = snapshotEnergy(snap, ctx).total;
            maxDrift = Math.max(maxDrift, Math.abs(total - energy0) / Math.abs(energy0));
            maxCharge = Math.max(maxCharge, Math.abs(snapshotTotalCharge(snap)));
          }
          gpu.runStages(['deposit']);
        }
        expect(maxDrift).toBeLessThanOrEqual(0.02);
        expect(maxCharge).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  }, 300_000);

  it('F4 smoke: 1-seed parallel-plate capacitor with Insulator gap stores at least 1.30x the Vacuum-gap left-assembly charge', async () => {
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
          if (step % 100 === 0) await gpu.state.device.queue.onSubmittedWorkDone();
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
      const insulator = await meanAbsLeftCharge(MaterialCode.Insulator, 1);
      const vacuum = await meanAbsLeftCharge(MaterialCode.Vacuum, 1);
      expect(insulator / vacuum).toBeGreaterThanOrEqual(1.3);
    });
  }, 300_000);

  it('WGSL_BONDS never reads params.surroundingsT', () => {
    expect(WGSL_BONDS.includes('params.surroundingsT')).toBe(false);
  });
});
