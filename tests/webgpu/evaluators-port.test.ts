/**
 * @module tests/webgpu/evaluators-port.test.ts — Temporary static-state port check comparing `snapshotEnergy` and `snapshotTotalCharge` against `Engine.energy()` and `Engine.totalCharge()` (ADR-0021 Decision 9; deleted in GPU-ONLY-6).
 * @scope Verifies term-by-term agreement within `1e-6` relative `f32` packing tolerance on `mixedScene`, `metalBlockScene`, and `loopWithSwitchScene` without CPU stepping.
 * @anti-scope Temporary test only (deleted in `GPU-ONLY-6`); must never step the CPU solver or import `src/ui/experiments.ts`.
 * @invariants
 * - EVERY compared energy term on `mixedScene` SHALL have a strictly positive norm via `expectPositiveNorm` and match `Engine.energy()` within `1e-6` relative error.
 * - `snapshotTotalCharge` SHALL match `Engine.totalCharge()` on every static scene fixture.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import type { Scene } from '../../src/sim/scene.js';
import type { WorldSettings } from '../../src/sim/world.js';
import {
  packElectrons,
  unpackElectrons,
  packNuclei,
  unpackNuclei,
} from '../../src/webgpu/layout.js';
import {
  snapshotEnergy,
  snapshotTotalCharge,
  type EvaluatorContext,
  type SnapshotEnergy,
} from '../../src/webgpu/evaluators.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import { mixedScene } from '../gpu/helpers/scenes.js';
import { expectPositiveNorm } from '../gpu/helpers/guard.js';
import { loopWithSwitchScene, metalBlockScene } from '../sim/helpers.js';

function buildPerturbedStaticPair(
  scene: Scene,
  worldOverrides: Partial<WorldSettings> = {},
): { cpu: Engine; snap: GpuSnapshot; ctx: EvaluatorContext } {
  const cpu = new Engine(scene, worldOverrides);

  for (let i = 0; i < cpu.electrons.count; i++) {
    cpu.electrons.x[i] += 0.08 * (1 + 0.25 * Math.cos(i + 1));
    cpu.electrons.y[i] += 0.06 * (1 + 0.25 * Math.sin(i + 1));
    cpu.electrons.vx[i] += 0.25 * Math.sin(i + 2);
    cpu.electrons.vy[i] += 0.25 * Math.cos(i + 2);
  }
  // Mark one electron Inactive on scenes with > 4 electrons to exercise active/inactive filtering
  if (cpu.electrons.count > 4) {
    cpu.electrons.bound[cpu.electrons.count - 1] = ElectronBoundState.Inactive;
  }

  for (let k = 0; k < cpu.nuclei.count; k++) {
    cpu.nuclei.x[k] = cpu.nuclei.siteX[k] - 0.18 * (1 + 0.2 * Math.cos(k + 1));
    cpu.nuclei.y[k] = cpu.nuclei.siteY[k] - 0.15 * (1 + 0.2 * Math.sin(k + 1));
    cpu.nuclei.vx[k] = 0.05 * Math.sin(k + 3);
    cpu.nuclei.vy[k] = 0.05 * Math.cos(k + 3);
  }

  for (let m = 0; m < cpu.grid.ex.length; m++) {
    cpu.grid.ex[m] = 0.12 * Math.sin(m + 1);
  }
  for (let m = 0; m < cpu.grid.ey.length; m++) {
    cpu.grid.ey[m] = 0.11 * Math.cos(m + 2);
  }
  for (let m = 0; m < cpu.grid.bz.length; m++) {
    cpu.grid.bz[m] = 0.07 * Math.sin(m + 3);
  }

  const electrons = unpackElectrons(packElectrons(cpu.electrons), cpu.electrons.count);
  const nuclei = unpackNuclei(
    packNuclei(cpu.nuclei, cpu.bonds.spotsOfNucleus),
    cpu.nuclei.count,
  );

  const snap: GpuSnapshot = {
    electrons,
    nuclei,
    slotOccupant: new Int32Array(cpu.bonds.slotOccupant),
    ex: new Float32Array(cpu.grid.ex),
    ey: new Float32Array(cpu.grid.ey),
    bz: new Float32Array(cpu.grid.bz),
    jx: new Float32Array(cpu.grid.jx),
    jy: new Float32Array(cpu.grid.jy),
    rho: new Float32Array(cpu.grid.rho),
    stepState: {
      step: 0,
      transfers: 0,
      lastTransferStep: -1,
      hasSmoothed: 0,
      smoothedVoltage: 0,
      lastVMeas: 0,
    },
    counters: new Int32Array(4),
  };

  const ctx: EvaluatorContext = {
    world: cpu.world,
    width: cpu.scene.width,
    height: cpu.scene.height,
    bonds: {
      spotCount: cpu.bonds.spotCount,
      spotA: cpu.bonds.spotA,
      spotB: cpu.bonds.spotB,
      spotDir: cpu.bonds.spotDir,
      spotStiffness: cpu.bonds.spotStiffness,
      spotFreeingEnergy: cpu.bonds.spotFreeingEnergy,
    },
    siteToNucleus: cpu.siteToNucleus,
  };

  return { cpu, snap, ctx };
}

function expectRelativeMatch(label: string, actual: number, expected: number, relTol = 1e-6): void {
  expectPositiveNorm(label, expected);
  const relErr = Math.abs(actual - expected) / Math.abs(expected);
  expect(relErr, `${label}: actual=${actual}, expected=${expected}, relErr=${relErr}`).toBeLessThan(relTol);
}

describe('Temporary static-state evaluator port check (ADR-0021 Decision 9)', () => {
  const ENERGY_KEYS: (keyof SnapshotEnergy)[] = [
    'kineticElectrons',
    'kineticNuclei',
    'nucleusSprings',
    'bondPotential',
    'corePotential',
    'field',
    'total',
  ];

  it('matches all six energy terms and totalCharge on mixedScene in full scattering mode', () => {
    const { cpu, snap, ctx } = buildPerturbedStaticPair(mixedScene(3), {
      latticeScattering: 'full',
      mirrorBoundaryCore: true,
    });
    const cpuE = cpu.energy();
    const gpuE = snapshotEnergy(snap, ctx);

    for (const key of ENERGY_KEYS) {
      expectRelativeMatch(`mixedScene(full).${key}`, gpuE[key], cpuE[key]);
    }
    expect(snapshotTotalCharge(snap)).toBe(cpu.totalCharge());
  });

  it('matches all six energy terms and totalCharge on mixedScene in displacementOnly scattering mode', () => {
    const { cpu, snap, ctx } = buildPerturbedStaticPair(mixedScene(7), {
      latticeScattering: 'displacementOnly',
      mirrorBoundaryCore: false,
    });
    const cpuE = cpu.energy();
    const gpuE = snapshotEnergy(snap, ctx);

    for (const key of ENERGY_KEYS) {
      expectRelativeMatch(`mixedScene(displacementOnly).${key}`, gpuE[key], cpuE[key]);
    }
    expect(snapshotTotalCharge(snap)).toBe(cpu.totalCharge());
  });

  it('matches all six energy terms and totalCharge on loopWithSwitchScene and metalBlockScene', () => {
    const { cpu: cpuLoop, snap: snapLoop, ctx: ctxLoop } = buildPerturbedStaticPair(
      loopWithSwitchScene(4),
      {
        latticeScattering: 'full',
        mirrorBoundaryCore: true,
      },
    );
    const cpuELoop = cpuLoop.energy();
    const gpuELoop = snapshotEnergy(snapLoop, ctxLoop);
    for (const key of ENERGY_KEYS) {
      expectRelativeMatch(`loopWithSwitchScene.${key}`, gpuELoop[key], cpuELoop[key]);
    }
    expect(snapshotTotalCharge(snapLoop)).toBe(cpuLoop.totalCharge());

    // Paint one Silicon site in metalBlockScene so all six terms are non-zero on every scene
    const metalScene = metalBlockScene();
    metalScene.materials[0] = 4; // MaterialCode.Silicon
    const { cpu: cpuMetal, snap: snapMetal, ctx: ctxMetal } = buildPerturbedStaticPair(
      metalScene,
      {
        latticeScattering: 'full',
        mirrorBoundaryCore: true,
      },
    );
    const cpuEMetal = cpuMetal.energy();
    const gpuEMetal = snapshotEnergy(snapMetal, ctxMetal);
    for (const key of ENERGY_KEYS) {
      expectRelativeMatch(`metalBlockScene.${key}`, gpuEMetal[key], cpuEMetal[key]);
    }
    expect(snapshotTotalCharge(snapMetal)).toBe(cpuMetal.totalCharge());
  });
});
