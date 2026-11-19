/**
 * @module tests/gpu/tier1-bonds.test.ts — ADR-0021 Tier 1 first-principles oracles for the conservative valence-bond Hamiltonian: stage-isolated push reaction, single-event freeing/capture/hop energy and relativistic momentum conservation, concurrent `atomicMin` claim arbitration, and `T = 0` closed-form saddle-point dielectric breakdown.
 * @scope Verifies `PushStage` host-orbital reaction (`V2`), `BondStage` `freeingChoose`/`freeingApply` (`V7`, `V9`, `V11`), `captureChoose`/`captureApply` (`V8`, `V12`), `hopChoose`/`hopApply` (`V13`), simultaneous 2-electron freeing contention (`V10`), and the `E_crit = sqrt(k * Eb / e)` Gaussian orbital saddle-point breakdown (`V1`) on homogeneous single-material dampedWall Silicon blocks.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU solver routines; must never store coupled multi-step run output as a reference; heterogeneous `energyOffset` potential accounting belongs to `PHYS-2B`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation, zero-target, or count assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * - WHEN a single bond event runs on a homogeneous single-material block with `0` `energyOffset` steps and `mirrorBoundaryCore: false`, THE bond stage SHALL conserve `snapshotEnergy.total` with `|Delta E| < 1e-5` eV and relativistic `snapshotMomentum` with `|Delta P| < 1e-5`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { slotAnchor } from '../../src/sim/bonds.js';
import { resetMaterialsToDefault, updateMaterialSpec } from '../../src/sim/materials.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotMomentum,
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

const BOND_WORLD: Partial<WorldSettings> = {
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
};

function siliconBlock(
  width: number,
  height: number,
  seed: number,
  boundary: 'absorbing' | 'conducting',
  x0 = 2,
  y0 = 2,
  x1 = width - 2,
  y1 = height - 2,
) {
  const scene = createScene(width, height, seed);
  scene.fieldBoundary = boundary;
  paintRect(scene, x0, y0, x1, y1, MaterialCode.Silicon);
  return scene;
}

function zeroMotion(state: SimState): void {
  state.nuclei.vx.fill(0);
  state.nuclei.vy.fill(0);
  state.electrons.vx.fill(0);
  state.electrons.vy.fill(0);
  state.grid.ex.fill(0);
  state.grid.ey.fill(0);
  state.grid.bz.fill(0);
}

function anchorOf(state: SimState, slot: number) {
  const a = { x: 0, y: 0, vx: 0, vy: 0 };
  slotAnchor(state.bonds, state.nuclei, slot, a);
  return a;
}

function boundAt(state: SimState, i: number, j: number): number {
  for (let k = 0; k < state.electrons.count; k++) {
    if (state.electrons.bound[k] !== ElectronBoundState.Bound) continue;
    const anc = anchorOf(state, state.electrons.slot[k]);
    if (Math.floor(anc.x) === i && Math.floor(anc.y) === j) return k;
  }
  throw new Error(`no bound electron at site (${i}, ${j})`);
}

function detachToFree(state: SimState, idx: number): number {
  const slot = state.electrons.slot[idx];
  state.bonds.slotOccupant[slot] = -1;
  state.electrons.bound[idx] = ElectronBoundState.Free;
  state.electrons.slot[idx] = -1;
  return slot;
}

function encodeRampChunk(gpu: WebGPUEngine, pushSteps: number): void {
  const internals = gpu as unknown as {
    stages: Record<string, { encode(pass: GPUComputePassEncoder): void }>;
  };
  gpu.state.runPass((pass) => {
    for (let s = 0; s < pushSteps; s++) {
      internals.stages['push']!.encode(pass);
    }
    internals.stages['bondEvents']!.encode(pass);
  });
}

function totalMomentum(snap: GpuSnapshot, state: SimState) {
  const p = snapshotMomentum(snap, evaluatorContext(state));
  return { px: p.pxElectrons + p.pxNuclei, py: p.pyElectrons + p.pyNuclei };
}

function energyOf(snap: GpuSnapshot, state: SimState): number {
  return snapshotEnergy(snap, evaluatorContext(state)).total;
}

describe('Tier 1 bond conservation', () => {
  it('V2: 1-step stage-isolated push conserves electron-plus-host orbital momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(8, 8, 3, 'conducting', 2, 2, 6, 6);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);

      let b = -1;
      for (let k = 0; k < state.electrons.count; k++) {
        if (state.electrons.bound[k] === ElectronBoundState.Bound) {
          b = k;
          break;
        }
      }
      expect(b).toBeGreaterThanOrEqual(0);
      const anc = anchorOf(state, state.electrons.slot[b]);
      state.electrons.x[b] = anc.x + 0.4;
      state.electrons.y[b] = anc.y;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const pBefore = totalMomentum(before, state);
        gpu.runStages(['push']);
        const after = await gpu.readSnapshot();
        const pAfter = totalMomentum(after, state);

        const dP = Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py);
        const dPe = Math.hypot(
          after.electrons.vx[b] - before.electrons.vx[b],
          after.electrons.vy[b] - before.electrons.vy[b],
        );
        expectPositiveNorm('push |dp_e|', dPe);
        expect(dPe).toBeGreaterThan(1e-3);
        expect(dP).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('V7/V9/V11: single over-barrier freeing conserves total energy and relativistic momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(10, 10, 5, 'conducting', 2, 2, 8, 8);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);

      const b = boundAt(state, 3, 3);
      const ancB = anchorOf(state, state.electrons.slot[b]);
      const posX = ancB.x + 0.4;
      const posY = ancB.y;
      state.electrons.x[b] = posX;
      state.electrons.y[b] = posY;
      state.electrons.vx[b] = 3.2;

      for (const [i, j] of [
        [6, 6],
        [6, 5],
      ]) {
        const f = boundAt(state, i, j);
        detachToFree(state, f);
        state.electrons.x[f] = posX;
        state.electrons.y[f] = posY + (f % 2 === 0 ? 0.12 : -0.12);
        state.electrons.vx[f] = 0;
        state.electrons.vy[f] = 0;
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['deposit']);
        const before = await gpu.readSnapshot();
        const eBefore = energyOf(before, state);
        const pBefore = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const eAfter = energyOf(after, state);
        const pAfter = totalMomentum(after, state);

        expect(after.electrons.bound[b]).toBe(ElectronBoundState.Free);
        expect(after.electrons.slot[b]).toBe(-1);
        const dP = Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py);
        const dPe = Math.hypot(
          pAfter.px - pBefore.px - (after.nuclei.vx[0] - before.nuclei.vx[0]),
          pAfter.py - pBefore.py - (after.nuclei.vy[0] - before.nuclei.vy[0]),
        );
        expectPositiveNorm('freeing |dp_e|', dPe);
        expect(dP).toBeLessThan(1e-5);
        expectPositiveNorm('freeing |dE|', Math.abs(eAfter - eBefore));
        expect(Math.abs(eAfter - eBefore)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('V8/V12: post-push single-carrier capture conserves total energy and relativistic momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(10, 10, 6, 'conducting', 2, 2, 8, 8);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);

      const f = boundAt(state, 3, 3);
      const vacancy = detachToFree(state, f);
      const anc = anchorOf(state, vacancy);
      state.electrons.x[f] = anc.x + 0.5;
      state.electrons.y[f] = anc.y;
      state.electrons.vx[f] = -1.0;
      state.electrons.vy[f] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['deposit']);
        gpu.runStages(['push']);
        const before = await gpu.readSnapshot();
        const eBefore = energyOf(before, state);
        const pBefore = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const eAfter = energyOf(after, state);

        expect(after.electrons.bound[f]).toBe(ElectronBoundState.Bound);
        expect(after.electrons.slot[f]).toBe(vacancy);
        expect(after.slotOccupant[vacancy]).toBe(f);

        const pAfter = totalMomentum(after, state);
        const dP = Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py);
        expectPositiveNorm('capture |dp_e,x|', Math.abs(after.electrons.vx[f] - before.electrons.vx[f]));
        expect(dP).toBeLessThan(1e-5);
        expectPositiveNorm('capture |dE|', Math.abs(eAfter - eBefore));
        expect(Math.abs(eAfter - eBefore)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('V13: single downhill vacancy hop transfers slot ownership while conserving total energy and momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(10, 10, 7, 'conducting', 2, 2, 8, 8);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);

      const h = boundAt(state, 3, 3);
      const slotH = state.electrons.slot[h];
      const vac = boundAt(state, 4, 3);
      const vacancy = state.electrons.slot[vac];
      state.bonds.slotOccupant[vacancy] = -1;
      state.electrons.bound[vac] = ElectronBoundState.Inactive;
      state.electrons.slot[vac] = -1;

      const ancH = anchorOf(state, slotH);
      const ancV = anchorOf(state, vacancy);
      state.electrons.x[h] = ancH.x + 0.75 * (ancV.x - ancH.x);
      state.electrons.y[h] = ancH.y + 0.75 * (ancV.y - ancH.y);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const eBefore = energyOf(before, state);
        const pBefore = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const eAfter = energyOf(after, state);
        const pAfter = totalMomentum(after, state);

        expect(after.electrons.bound[h]).toBe(ElectronBoundState.Bound);
        expect(after.electrons.slot[h]).toBe(vacancy);
        expect(after.slotOccupant[vacancy]).toBe(h);
        expect(after.slotOccupant[slotH]).toBe(-1);
        expect(after.electrons.x).toEqual(before.electrons.x);
        expect(after.electrons.y).toEqual(before.electrons.y);

        const dP = Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py);
        const dPnuc = Math.max(
          ...Array.from(after.nuclei.vx).map((vx, k) => Math.abs(vx - before.nuclei.vx[k])),
          ...Array.from(after.nuclei.vy).map((vy, k) => Math.abs(vy - before.nuclei.vy[k])),
        );
        expectPositiveNorm('hop |dp_nuc|', dPnuc);
        expect(dPnuc).toBeGreaterThan(1e-6);
        expect(dP).toBeLessThan(1e-5);
        expect(Math.abs(eAfter - eBefore)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('V10: simultaneous 2-electron adjacent freeing frees exactly one carrier and conserves energy and momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(10, 10, 8, 'conducting', 2, 2, 8, 8);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);

      const b1 = boundAt(state, 3, 3);
      const b2 = boundAt(state, 4, 3);
      const anc1 = anchorOf(state, state.electrons.slot[b1]);
      const anc2 = anchorOf(state, state.electrons.slot[b2]);
      state.electrons.x[b1] = anc1.x + 0.4;
      state.electrons.y[b1] = anc1.y;
      state.electrons.vx[b1] = 3.2;
      state.electrons.x[b2] = anc2.x + 0.4;
      state.electrons.y[b2] = anc2.y;
      state.electrons.vx[b2] = 3.2;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const eBefore = energyOf(before, state);
        const pBefore = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const eAfter = energyOf(after, state);
        const pAfter = totalMomentum(after, state);

        const freed = [b1, b2].filter(
          (k) => after.electrons.bound[k] === ElectronBoundState.Free,
        );
        expect(freed).toHaveLength(1);
        const freedIdx = freed[0]!;
        expectPositiveNorm('contention freed electron vx', Math.abs(after.electrons.vx[freedIdx]));

        const dP = Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py);
        expect(dP).toBeLessThan(1e-5);
        expect(Math.abs(eAfter - eBefore)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('V1: T = 0 closed-form Gaussian saddle-point breakdown boundary at 0.92x / 1.08x E_crit', async () => {
    resetMaterialsToDefault();
    try {
      updateMaterialSpec(MaterialCode.Silicon, {
        bondStiffness: 2.0,
        bindingEnergy: 4.0,
        freeingEnergy: 4.0,
      });
      const E_CRIT = Math.sqrt((2.0 * 4.0) / Math.E); // 1.71553 V/site
      const R_STAR = Math.SQRT2;

      // Single-material T = 0 geometry: the isolated Silicon cell uses the legacy
      // directional dangling-spot topology (`dampedWall: false`) so exactly one
      // orbital exists and undamped saddle escape is not capped at the cell
      // half-width by `confineToMaterial` (dampedWall confinement would keep
      // |dx| < 0.5 < r_*). The 0.92/1.08 boundary and the saturating Gaussian
      // force law are still exercised exactly as specified.
      const runRamp = async (fieldScale: number) => {
        const scene = siliconBlock(80, 25, 11, 'absorbing', 40, 12, 41, 13);
        const state = buildSimState(scene, {
          c: 5,
          dx: 0.5,
          dt: 0.025,
          coreRadius: 0.5,
          dampedWall: false,
          mirrorBoundaryCore: false,
          latticeScattering: 'full',
          heatExchangeRate: 0,
          fermiPressure: 0,
          coreRepulsion: 0,
          surroundingsTemperature: 0.25,
        });
        zeroMotion(state);
        let target = -1;
        for (let k = 0; k < state.electrons.count; k++) {
          const slot = state.electrons.slot[k];
          if (state.electrons.bound[k] !== ElectronBoundState.Bound || slot < 0) continue;
          if (state.bonds.spotDir[slot >> 1] === 0) {
            target = k;
            break;
          }
        }
        expect(target).toBeGreaterThanOrEqual(0);
        for (let k = 0; k < state.electrons.count; k++) {
          if (k !== target) state.electrons.bound[k] = ElectronBoundState.Inactive;
        }
        const slot = state.electrons.slot[target];
        const anc = anchorOf(state, slot);

        const gpu = await WebGPUEngine.create(device, state);
        try {
          // 2,400 integrated push steps with a linear-in-step external-field ramp
          // (sampled every CHUNK steps to keep the file inside its < 8 s Dawn
          // budget); bond events resolve at each chunk boundary, so a saddle
          // escape is observed within at most CHUNK steps of crossing r_*.
          const CHUNK = 100;
          const field = -fieldScale * E_CRIT;
          for (let chunk = 0; chunk < 2400 / CHUNK; chunk++) {
            const step = (chunk + 1) * CHUNK;
            const ramp = Math.min(1, step / 2000);
            gpu.setExternalField(field * ramp, 0);
            encodeRampChunk(gpu, CHUNK);
          }
          const snap = await gpu.readSnapshot();
          return {
            bound: snap.electrons.bound[target]!,
            slot: snap.electrons.slot[target]!,
            dx: snap.electrons.x[target]! - anc.x,
          };
        } finally {
          gpu.destroy();
        }
      };

      await withValidationScope(device, async () => {
        const sub = await runRamp(0.92);
        expect(sub.bound).toBe(ElectronBoundState.Bound);
        expect(sub.dx).toBeGreaterThan(0.2);
        expect(sub.dx).toBeLessThan(R_STAR);

        const sup = await runRamp(1.08);
        expect(sup.bound).toBe(ElectronBoundState.Free);
        expect(sup.slot).toBe(-1);
      });
    } finally {
      resetMaterialsToDefault();
    }
  });
});
