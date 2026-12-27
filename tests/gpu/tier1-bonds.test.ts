/**
 * @module tests/gpu/tier1-bonds.test.ts — ADR-0021 Tier 1 first-principles oracles for the conservative valence-bond Hamiltonian: stage-isolated push reaction, single-event freeing/capture/hop energy and relativistic momentum conservation, concurrent `atomicMin` claim arbitration, and `T = 0` closed-form saddle-point dielectric breakdown.
 * @scope Verifies `PushStage` host-orbital reaction (`V2`), `BondStage` `freeingChoose`/`freeingApply` (`V7`, `V9`, `V11`), `captureChoose`/`captureApply` (`V8`, `V12`), `hopChoose`/`hopApply` (`V13`), simultaneous 2-electron freeing contention (`V10`), the `E_crit = sqrt(k * Eb / e)` Gaussian orbital saddle-point breakdown (`V1`) on homogeneous single-material dampedWall Silicon blocks, the `T = 0.25 eV` discrete integer-`siteX` `±0.50` P-type vacancy-drift micro-oracle, and the PHYS-5 `1D-C` band-collar plateau crossings, code-9 / Insulator zero-bleed, Metal | Donor | Silicon T-junction, and Donor-collar freeing/capture oracles.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU solver routines; must never store coupled multi-step run output as a reference; heterogeneous `energyOffset` potential accounting belongs to `PHYS-2B` and `PHYS-5` (continuous `1D-C` band collar oracles).
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation, zero-target, or count assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * - WHEN a single bond event runs on a homogeneous single-material block with `0` `energyOffset` steps and `mirrorBoundaryCore: false`, THE bond stage SHALL conserve `snapshotEnergy.total` with `|Delta E| < 1e-5` eV and relativistic `snapshotMomentum` with `|Delta P| < 1e-5`.
 * - WHEN PHYS-5 `1D-C` band-collar micro-oracles run, THE tier1-bonds tests SHALL assert plateau-to-plateau homojunction energy conservation, code 9 / Insulator zero collar bleed, Metal | Donor | Silicon T-junction conservation, and single-event Donor-collar freeing/capture conservation while keeping M1–M5 kill coverage.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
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

  it('V1: T = 0 dampedWall Gaussian saddle-point breakdown boundary at 0.92x / 1.08x E_crit', async () => {
    resetMaterialsToDefault();
    try {
      updateMaterialSpec(MaterialCode.Silicon, {
        bondStiffness: 2.0,
        bindingEnergy: 3.2,
        freeingEnergy: 3.2,
        energyOffset: 1.6,
      });
      const E_CRIT = Math.sqrt((2.0 * 3.2) / Math.E); // 1.53439 V/site
      const R_STAR = Math.SQRT2;

      const runRamp = async (fieldScale: number) => {
        const scene = createScene(80, 25, 31);
        scene.fieldBoundary = 'absorbing';
        paintRect(scene, 10, 10, 70, 15, MaterialCode.Silicon);
        const state = buildSimState(scene, {
          c: 5,
          dx: 0.5,
          dt: 0.025,
          coreRadius: 0.5,
          dampedWall: true,
          mirrorBoundaryCore: false,
          latticeScattering: 'full',
          heatExchangeRate: 0,
          fermiPressure: 0,
          coreRepulsion: 0,
          surroundingsTemperature: 0,
        });
        zeroMotion(state);
        const target = boundAt(state, 40, 12);
        for (let k = 0; k < state.electrons.count; k++) {
          if (k !== target) {
            state.electrons.bound[k] = ElectronBoundState.Inactive;
            state.electrons.slot[k] = -1;
          }
        }
        const slot = state.electrons.slot[target];
        const anc = anchorOf(state, slot);

        const gpu = await WebGPUEngine.create(device, state);
        try {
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
        expect(sub.dx).toBeGreaterThan(0.0);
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

describe('Tier 1 PHYS-2B heterojunction micro-oracles', () => {
  function isolateElectrons(state: SimState, keep: number[]): void {
    for (let k = 0; k < state.electrons.count; k++) {
      if (keep.includes(k)) continue;
      state.electrons.bound[k] = ElectronBoundState.Inactive;
      state.electrons.slot[k] = -1;
    }
  }

  function freeAt(
    state: SimState,
    idx: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
  ): void {
    state.electrons.bound[idx] = ElectronBoundState.Free;
    state.electrons.slot[idx] = -1;
    state.electrons.x[idx] = x;
    state.electrons.y[idx] = y;
    state.electrons.vx[idx] = vx;
    state.electrons.vy[idx] = vy;
  }

  it('P3: blocks direct interband freeing from an Acceptor host into an adjacent Donor cell', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(8, 8, 21, 'conducting', 1, 1, 7, 7);
      scene.materials[3 * 8 + 3] = MaterialCode.Acceptor;
      scene.materials[3 * 8 + 4] = MaterialCode.Donor;
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);
      const b = boundAt(state, 3, 3);
      const anc = anchorOf(state, state.electrons.slot[b]);
      state.electrons.x[b] = anc.x + 1.05;
      state.electrons.y[b] = anc.y;
      state.electrons.vx[b] = 4.5;
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        expect(after.electrons.bound[b]).toBe(ElectronBoundState.Bound);
        expect(after.electrons.slot[b]).toBe(state.electrons.slot[b]);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('P5: receding hops are blocked by the Wigner gate while approaching hops conserve energy', async () => {
    const run = async (approaching: boolean) => {
      const scene = createScene(12, 8, 22);
      paintRect(scene, 2, 2, 10, 6, MaterialCode.Silicon);
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);
      const h = boundAt(state, 3, 3);
      const donorBound = boundAt(state, 4, 3);
      const vacancy = state.electrons.slot[donorBound];
      state.bonds.slotOccupant[vacancy] = -1;
      state.electrons.bound[donorBound] = ElectronBoundState.Inactive;
      state.electrons.slot[donorBound] = -1;
      isolateElectrons(state, [h]);
      const slotH = state.electrons.slot[h];
      const ancH = anchorOf(state, slotH);
      const ancV = anchorOf(state, vacancy);
      state.electrons.x[h] = ancH.x + 0.75 * (ancV.x - ancH.x);
      state.electrons.y[h] = ancH.y + 0.75 * (ancV.y - ancH.y);
      const axisX = ancV.x - ancH.x;
      const axisY = ancV.y - ancH.y;
      const axisLen = Math.hypot(axisX, axisY) || 1;
      const sign = approaching ? 1 : -1;
      state.electrons.vx[h] = sign * 0.5 * (axisX / axisLen);
      state.electrons.vy[h] = sign * 0.5 * (axisY / axisLen);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        return { h, slotH, vacancy, after, dE: Math.abs(e1 - e0) };
      } finally {
        gpu.destroy();
      }
    };
    await withValidationScope(device, async () => {
      const receding = await run(false);
      expect(receding.after.electrons.slot[receding.h]!).toBe(receding.slotH);
      expect(receding.after.slotOccupant[receding.vacancy]!).toBe(-1);
      const approaching = await run(true);
      expect(approaching.after.slotOccupant[approaching.vacancy]!).toBe(approaching.h);
      expectPositiveNorm('P5 |dE|', approaching.dE);
      expect(approaching.dE).toBeLessThan(1e-5);
    });
  });

  it('P9: a post-reflection Conductor -> P-Acceptor capture bypasses the receding-velocity gate', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(10, 8, 23, 'conducting', 2, 2, 8, 6);
      scene.materials[3 * 10 + 3] = MaterialCode.Acceptor;
      scene.materials[3 * 10 + 2] = MaterialCode.Metal;
      const state = buildSimState(scene, BOND_WORLD);
      zeroMotion(state);
      const vacancyOwner = boundAt(state, 3, 3);
      const vacancy = state.electrons.slot[vacancyOwner];
      state.bonds.slotOccupant[vacancy] = -1;
      state.electrons.bound[vacancyOwner] = ElectronBoundState.Inactive;
      state.electrons.slot[vacancyOwner] = -1;
      const idx = 0;
      isolateElectrons(state, [idx]);
      freeAt(state, idx, 2.5, 3.5, -3.0, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        expect(after.electrons.bound[idx]).toBe(ElectronBoundState.Bound);
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('P13: sub-saddle Metal -> Acceptor crossings reflect while super-saddle crossings transmit', async () => {
    const run = async (vx: number) => {
      const scene = createScene(14, 8, 24);
      scene.materials.fill(MaterialCode.Vacuum);
      paintRect(scene, 2, 2, 6, 6, MaterialCode.Metal);
      paintRect(scene, 6, 2, 10, 6, MaterialCode.Acceptor);
      const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0, coreRepulsion: 0 });
      zeroMotion(state);
      isolateElectrons(state, [0]);
      freeAt(state, 0, 5.99, 3.5, vx, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);
        return (await gpu.readSnapshot()).electrons.vx[0]!;
      } finally {
        gpu.destroy();
      }
    };
    await withValidationScope(device, async () => {
      expect(await run(2.5)).toBeLessThan(0);
      expect(await run(4.5)).toBeGreaterThan(0);
    });
  });

  it('P4: a bound Silicon orbital reflects specularly at a Si | Insulator face instead of entering the oxide', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 8, 25);
      paintRect(scene, 2, 2, 5, 6, MaterialCode.Silicon);
      paintRect(scene, 5, 2, 9, 6, MaterialCode.Insulator);
      const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0 });
      zeroMotion(state);
      const b = boundAt(state, 4, 3);
      state.electrons.x[b] = 4.99;
      state.electrons.y[b] = 3.5;
      state.electrons.vx[b] = 4.5;
      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let s = 0; s < 3; s++) gpu.runStages(['push']);
        const after = await gpu.readSnapshot();
        expect(Math.floor(after.electrons.x[b]!)).toBe(4);
        expect(after.electrons.vx[b]!).toBeLessThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('P1: overlapping 3x3 capture neighborhoods allow exactly one concurrent capture and conserve energy', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 7, 30);
      scene.materials.fill(MaterialCode.Vacuum);
      paintRect(scene, 2, 2, 6, 5, MaterialCode.Metal);
      scene.materials[3 * 12 + 3] = MaterialCode.Acceptor;
      scene.materials[3 * 12 + 5] = MaterialCode.Acceptor;
      scene.materials[4 * 12 + 5] = MaterialCode.Vacuum;
      scene.materials[2 * 12 + 5] = MaterialCode.Metal;
      scene.materials[4 * 12 + 5] = MaterialCode.Metal;
      const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0.6, coreRepulsion: 0, heatExchangeRate: 0 });
      zeroMotion(state);
      const freeIndices: number[] = [];
      for (let k = 0; k < state.electrons.count && freeIndices.length < 2; k++) {
        if (state.electrons.bound[k] === ElectronBoundState.Free) freeIndices.push(k);
      }
      expect(freeIndices).toHaveLength(2);
      const [i0, i1] = freeIndices;
      isolateElectrons(state, [i0!, i1!]);
      freeAt(state, i0!, 3.5, 3.5, 0, 0);
      freeAt(state, i1!, 4.7, 3.5, 2.0, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        const p0 = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const captured = [i0!, i1!].filter(
          (k) => after.electrons.bound[k] === ElectronBoundState.Bound,
        );
        expect(captured).toHaveLength(1);
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        const p1 = totalMomentum(after, state);
        expectPositiveNorm('P1 |dE|', Math.abs(e1 - e0));
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
        expect(Math.hypot(p1.px - p0.px, p1.py - p0.py)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('P2: zero-separation freeing conserves energy in latticeMode 0 and 1', async () => {
    const run = async (latticeScattering: 'full' | 'displacementOnly') => {
      const scene = siliconBlock(8, 8, 26, 'conducting', 1, 1, 7, 7);
      const state = buildSimState(scene, {
        ...BOND_WORLD,
        latticeScattering,
        fermiPressure: 0,
        heatExchangeRate: 0,
        surroundingsTemperature: 0,
      });
      zeroMotion(state);
      const b = boundAt(state, 3, 3);
      const sp = state.bonds.spotA[state.electrons.slot[b] >> 1];
      state.electrons.x[b] = state.nuclei.x[sp]!;
      state.electrons.y[b] = state.nuclei.y[sp]!;
      state.electrons.vx[b] = 2.2;
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        const freed = after.electrons.bound[b] === ElectronBoundState.Free;
        if (freed) expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
        return freed;
      } finally {
        gpu.destroy();
      }
    };
    await withValidationScope(device, async () => {
      expect(await run('full')).toBe(false);
      expect(await run('displacementOnly')).toBe(true);
    });
  });

  it('P10: a free electron crossing Metal | Silicon conserves total energy with the Fermi deficit force', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 8, 27);
      paintRect(scene, 2, 2, 6, 6, MaterialCode.Metal);
      paintRect(scene, 6, 2, 10, 6, MaterialCode.Silicon);
      const state = buildSimState(scene, {
        ...BOND_WORLD,
        dt: 0.005,
        fermiPressure: 0.6,
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      zeroMotion(state);
      isolateElectrons(state, [0]);
      freeAt(state, 0, 4.0, 3.5, 2.0, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        for (let s = 0; s < 275; s++) {
          gpu.refreshFreeDensity();
          gpu.runStages(['push']);
        }
        const after = await gpu.readSnapshot();
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        expect(Math.floor(after.electrons.x[0]!)).toBeGreaterThanOrEqual(6);
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('P11: the 3.5 eV semiconductor cutoff keeps a 4.5 eV insulator out of the Fermi walkable set', async () => {
    resetMaterialsToDefault();
    try {
      const run = async (eb: number) => {
        updateMaterialSpec(MaterialCode.Insulator, { bindingEnergy: eb, energyOffset: 14 });
        const scene = createScene(12, 8, 28);
        paintRect(scene, 2, 2, 6, 6, MaterialCode.Silicon);
        paintRect(scene, 6, 2, 10, 6, MaterialCode.Insulator);
        const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0.6 });
        zeroMotion(state);
        isolateElectrons(state, [0]);
        freeAt(state, 0, 6.0, 3.5, 0, 0);
        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.runStages(['push']);
          const after = await gpu.readSnapshot();
          return { vx: after.electrons.vx[0]!, vy: after.electrons.vy[0]! };
        } finally {
          gpu.destroy();
        }
      };
      const low = await run(4.5);
      const high = await run(22.0);
      expect(Math.abs(low.vx - high.vx)).toBeLessThan(1e-6);
      expect(Math.abs(low.vy - high.vy)).toBeLessThan(1e-6);
    } finally {
      resetMaterialsToDefault();
    }
  });

  it('P17: the dampedWall 3x3 capture radius blocks a farther vacancy across one Insulator cell', async () => {
    resetMaterialsToDefault();
    try {
      updateMaterialSpec(MaterialCode.Insulator, { energyOffset: 2.65 });
      const scene = createScene(12, 7, 32);
      scene.materials.fill(MaterialCode.Vacuum);
      paintRect(scene, 2, 2, 4, 5, MaterialCode.Metal);
      scene.materials[3 * 12 + 4] = MaterialCode.Insulator;
      scene.materials[3 * 12 + 5] = MaterialCode.Metal;
      scene.materials[3 * 12 + 6] = MaterialCode.Acceptor;
      scene.materials[3 * 12 + 7] = MaterialCode.Metal;
      scene.materials[2 * 12 + 6] = MaterialCode.Metal;
      scene.materials[4 * 12 + 6] = MaterialCode.Metal;
      const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0, coreRepulsion: 0, heatExchangeRate: 0 });
      zeroMotion(state);
      let acceptorNucleus = -1;
      for (let k = 0; k < state.nuclei.count; k++) {
        if (state.nuclei.site[k] === 3 * 12 + 6) acceptorNucleus = k;
      }
      expect(acceptorNucleus).toBeGreaterThanOrEqual(0);
      // The acceptor anchor is displaced to x = 4.9, within the 1.05 cell Ohmic
      // radius of the Metal electron at x = 3.96 while its site is three cells
      // away, so only the mutant capture radius reaches it.
      state.nuclei.x[acceptorNucleus] = 4.9;
      const idx = 0;
      isolateElectrons(state, [idx]);
      freeAt(state, idx, 3.96, 3.5, 3.0, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        expect(after.electrons.bound[idx]).toBe(ElectronBoundState.Free);
        expect(after.electrons.slot[idx]).toBe(-1);
      } finally {
        gpu.destroy();
      }
    } finally {
      resetMaterialsToDefault();
    }
  });

  it('P18: an Acceptor -> vacant Donor hop books the heterogeneous band offset conservatively', async () => {
    await withValidationScope(device, async () => {
      const scene = siliconBlock(8, 8, 29, 'conducting', 1, 1, 7, 7);
      scene.materials[3 * 8 + 3] = MaterialCode.Acceptor;
      scene.materials[3 * 8 + 4] = MaterialCode.Donor;
      const state = buildSimState(scene, { ...BOND_WORLD, fermiPressure: 0 });
      zeroMotion(state);
      const h = boundAt(state, 3, 3);
      const donorBound = boundAt(state, 4, 3);
      const vacancy = state.electrons.slot[donorBound];
      state.bonds.slotOccupant[vacancy] = -1;
      state.electrons.bound[donorBound] = ElectronBoundState.Inactive;
      state.electrons.slot[donorBound] = -1;
      isolateElectrons(state, [h]);
      const ancH = anchorOf(state, state.electrons.slot[h]);
      const ancV = anchorOf(state, vacancy);
      state.electrons.x[h] = ancH.x + 0.75 * (ancV.x - ancH.x);
      state.electrons.y[h] = ancH.y + 0.75 * (ancV.y - ancH.y);
      const axisX = ancV.x - ancH.x;
      const axisY = ancV.y - ancH.y;
      const axisLen = Math.hypot(axisX, axisY) || 1;
      state.electrons.vx[h] = 0.5 * (axisX / axisLen);
      state.electrons.vy[h] = 0.5 * (axisY / axisLen);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = snapshotEnergy(before, evaluatorContext(state)).total;
        const p0 = totalMomentum(before, state);
        gpu.runStages(['bondEvents']);
        const after = await gpu.readSnapshot();
        expect(after.electrons.slot[h]).toBe(vacancy);
        const e1 = snapshotEnergy(after, evaluatorContext(state)).total;
        const p1 = totalMomentum(after, state);
        expectPositiveNorm('P18 |dE|', Math.abs(e1 - e0));
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
        expect(Math.hypot(p1.px - p0.px, p1.py - p0.py)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });
});

describe('Tier 1 PHYS-3 F8 discrete-siteX P-type vacancy drift', () => {
  interface F8DriftMetrics {
    vacCount0: number;
    vacCount1: number;
    freeCount1: number;
    dxVac: number;
    hoppedSlots: number;
    chargeDrift: number;
  }

  async function runF8Drift(seed: number, ex: number): Promise<F8DriftMetrics> {
    resetMaterialsToDefault();
    const scene = createScene(36, 12, seed);
    scene.fieldBoundary = 'absorbing';
    paintRect(scene, 2, 1, 34, 11, MaterialCode.Silicon);
    paintRect(scene, 12, 2, 24, 10, MaterialCode.Acceptor);
    const state = buildSimState(scene, {
      surroundingsTemperature: 0.25,
      heatExchangeRate: 0.1,
    });
    const hostSiteX = new Int32Array(state.bonds.spotCount);
    for (let sp = 0; sp < state.bonds.spotCount; sp++) {
      hostSiteX[sp] = Math.floor(state.nuclei.x[state.bonds.spotA[sp]!]!);
    }
    const validSlots: number[] = [];
    for (let sp = 0; sp < state.bonds.spotCount; sp++) {
      const capacity = state.bonds.spotCapacity[sp] ?? 0;
      for (let sub = 0; sub < capacity; sub++) validSlots.push(2 * sp + sub);
    }
    const initialVacant = new Uint8Array(2 * state.bonds.spotCount);
    let vacCount0 = 0;
    let meanSiteX0 = 0;
    for (const slot of validSlots) {
      if (state.bonds.slotOccupant[slot]! !== -1) continue;
      initialVacant[slot] = 1;
      vacCount0++;
      meanSiteX0 += hostSiteX[slot >> 1]!;
    }
    meanSiteX0 /= Math.max(1, vacCount0);

    let q0 = 0;
    for (let i = 0; i < state.electrons.bound.length; i++) {
      if (state.electrons.bound[i] !== ElectronBoundState.Inactive) q0 -= 1;
    }

    const gpu = await WebGPUEngine.create(device, state);
    try {
      gpu.setExternalField(ex, 0);
      for (let done = 0; done < 400; done += 100) {
        gpu.step(100);
        await gpu.state.device.queue.onSubmittedWorkDone();
      }
      const snap = await gpu.state.readSnapshot();
      let vacCount1 = 0;
      let meanSiteX1 = 0;
      let hoppedSlots = 0;
      for (const slot of validSlots) {
        if (snap.slotOccupant[slot]! === -1) {
          vacCount1++;
          meanSiteX1 += hostSiteX[slot >> 1]!;
        } else if (initialVacant[slot] === 1) {
          hoppedSlots++;
        }
      }
      meanSiteX1 /= Math.max(1, vacCount1);
      let freeCount1 = 0;
      let q1 = 0;
      for (let i = 0; i < snap.electrons.bound.length; i++) {
        const boundState = snap.electrons.bound[i]!;
        if (boundState === ElectronBoundState.Inactive) continue;
        q1 -= 1;
        if (boundState === ElectronBoundState.Free) freeCount1++;
      }
      return {
        vacCount0,
        vacCount1,
        freeCount1,
        dxVac: meanSiteX1 - meanSiteX0,
        hoppedSlots,
        chargeDrift: Math.abs(q1 - q0),
      };
    } finally {
      gpu.destroy();
      resetMaterialsToDefault();
    }
  }

  it(
    'F8: T = 0.25 eV ±0.50 V external field drifts P-type vacancies by siteX mean > +0.15 / < -0.15 with 24 conserved vacancies',
    async () => {
      await withValidationScope(device, async () => {
        const plus: F8DriftMetrics[] = [];
        const minus: F8DriftMetrics[] = [];
        for (const seed of [1, 2, 3]) {
          const p = await runF8Drift(seed, 0.5);
          expect(p.vacCount0).toBe(24);
          expect(p.chargeDrift).toBeLessThan(1e-6);
          expect(p.vacCount1 - p.freeCount1).toBe(24);
          expect(p.freeCount1).toBeLessThanOrEqual(2);
          expectPositiveNorm(`F8 seed=${seed} hoppedSlots`, p.hoppedSlots);
          expect(p.dxVac).toBeGreaterThan(0);
          plus.push(p);

          const m = await runF8Drift(seed, -0.5);
          expect(m.vacCount0).toBe(24);
          expect(m.chargeDrift).toBeLessThan(1e-6);
          expect(m.vacCount1 - m.freeCount1).toBe(24);
          expect(m.freeCount1).toBeLessThanOrEqual(2);
          expectPositiveNorm(`F8 seed=${seed} hoppedSlots`, m.hoppedSlots);
          expect(m.dxVac).toBeLessThan(0);
          minus.push(m);
        }
        const meanPlus = plus.reduce((sum, p) => sum + p.dxVac, 0) / plus.length;
        const meanMinus = minus.reduce((sum, m) => sum + m.dxVac, 0) / minus.length;
        expect(meanPlus).toBeGreaterThan(0.15);
        expect(meanMinus).toBeLessThan(-0.15);
      });
    },
    120_000,
  );
});

describe('Tier 1 PHYS-5 1D-C band-collar micro-oracles', () => {
  const crossingWorld: Partial<WorldSettings> = {
    ...BOND_WORLD,
    dt: 0.004,
    fermiPressure: 0,
    coreRepulsion: 0,
    heatExchangeRate: 0,
  };

  function isolateElectrons(state: SimState, keep: number[]): void {
    for (let k = 0; k < state.electrons.count; k++) {
      if (keep.includes(k)) continue;
      state.electrons.bound[k] = ElectronBoundState.Inactive;
      state.electrons.slot[k] = -1;
    }
  }

  function freeAt(
    state: SimState,
    idx: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
  ): void {
    state.electrons.bound[idx] = ElectronBoundState.Free;
    state.electrons.slot[idx] = -1;
    state.electrons.x[idx] = x;
    state.electrons.y[idx] = y;
    state.electrons.vx[idx] = vx;
    state.electrons.vy[idx] = vy;
  }

  it('M1/M2: plateau-to-plateau Donor | Silicon and Donor | Acceptor crossings conserve energy', async () => {
    await withValidationScope(device, async () => {
      const runCrossing = async (
        right: MaterialCode,
        vx: number,
        seed: number,
        tolerance: number,
      ): Promise<void> => {
        const scene = createScene(12, 8, seed);
        paintRect(scene, 2, 2, 6, 6, MaterialCode.Donor);
        paintRect(scene, 6, 2, 10, 6, right);
        const state = buildSimState(scene, crossingWorld);
        zeroMotion(state);
        isolateElectrons(state, [0]);
        freeAt(state, 0, 4.5, 4.5, vx, 0);
        const gpu = await WebGPUEngine.create(device, state);
        try {
          const before = await gpu.readSnapshot();
          const e0 = energyOf(before, state);
          for (let s = 1; s <= 300; s++) {
            gpu.runStages(['push']);
            if (s % 100 === 0) await device.queue.onSubmittedWorkDone();
          }
          const after = await gpu.readSnapshot();
          const e1 = energyOf(after, state);
          expect(after.electrons.x[0]!).toBeGreaterThan(6.3);
          expect(Math.abs(e1 - e0)).toBeLessThan(tolerance);
        } finally {
          gpu.destroy();
        }
      };
      await runCrossing(MaterialCode.Silicon, 1.9, 41, 1e-3);
      await runCrossing(MaterialCode.Acceptor, 2.6, 42, 2e-3);
    });
  });

  it('M3: Acceptor | code 9 | Donor and Silicon | Insulator faces keep zero collar force', async () => {
    await withValidationScope(device, async () => {
      const runZeroBleed = async (
        paint: (scene: Scene) => void,
        x: number,
        seed: number,
      ): Promise<{ vx: number; vy: number }> => {
        const scene = createScene(12, 8, seed);
        paint(scene);
        const state = buildSimState(scene, {
          ...BOND_WORLD,
          fermiPressure: 0,
          coreRepulsion: 0,
          heatExchangeRate: 0,
        });
        zeroMotion(state);
        isolateElectrons(state, [0]);
        freeAt(state, 0, x, 4.5, 0, 0);
        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.runStages(['push']);
          const after = await gpu.readSnapshot();
          return { vx: after.electrons.vx[0]!, vy: after.electrons.vy[0]! };
        } finally {
          gpu.destroy();
        }
      };

      const code9 = await runZeroBleed(
        (scene) => {
          paintRect(scene, 1, 1, 11, 7, MaterialCode.Silicon);
          for (const j of [2, 4, 6]) scene.materials[j * 12 + 4] = MaterialCode.Acceptor;
          for (const j of [2, 4, 6]) scene.materials[j * 12 + 6] = MaterialCode.Donor;
        },
        6.08,
        43,
      );
      expect(Math.abs(code9.vx)).toBeLessThan(1e-7);
      expect(Math.abs(code9.vy)).toBeLessThan(1e-7);

      const siIns = await runZeroBleed(
        (scene) => {
          paintRect(scene, 2, 2, 6, 6, MaterialCode.Silicon);
          paintRect(scene, 6, 2, 10, 6, MaterialCode.Insulator);
        },
        5.92,
        44,
      );
      expect(Math.abs(siIns.vx)).toBeLessThan(1e-7);
      expect(Math.abs(siIns.vy)).toBeLessThan(1e-7);
    });
  });

  it('M4: Metal | Donor | Silicon T-junction crossing conserves energy across the clamped face jump', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 10, 45);
      paintRect(scene, 2, 2, 5, 8, MaterialCode.Metal);
      paintRect(scene, 5, 2, 9, 5, MaterialCode.Donor);
      paintRect(scene, 5, 5, 9, 8, MaterialCode.Silicon);
      const state = buildSimState(scene, crossingWorld);
      zeroMotion(state);
      isolateElectrons(state, [0]);
      freeAt(state, 0, 4.2, 4.9, 2.0, 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const before = await gpu.readSnapshot();
        const e0 = energyOf(before, state);
        for (let s = 1; s <= 200; s++) {
          gpu.runStages(['push']);
          if (s % 100 === 0) await device.queue.onSubmittedWorkDone();
        }
        const after = await gpu.readSnapshot();
        const e1 = energyOf(after, state);
        expect(after.electrons.x[0]!).toBeGreaterThan(5.3);
        expect(Math.abs(e1 - e0)).toBeLessThan(5e-3);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('M5: single-event Donor-collar freeing and capture conserve energy', async () => {
    await withValidationScope(device, async () => {
      const world: Partial<WorldSettings> = {
        ...BOND_WORLD,
        fermiPressure: 0.6,
        coreRepulsion: 0.45,
        heatExchangeRate: 0,
      };
      const makeState = (): SimState => {
        const scene = createScene(12, 8, 46);
        paintRect(scene, 2, 2, 9, 6, MaterialCode.Silicon);
        // Sparse Donor ion at (3,4) makes the host cell (4,4) resolve to code 4
        // (Donor, 0.05 eV) while the neighboring cell (5,4) stays Silicon (1.35 eV),
        // giving a Donor-collared host orbital at (4,4) with k = 2.2, Ef = 2.7.
        scene.materials[4 * 12 + 3] = MaterialCode.Donor;
        const state = buildSimState(scene, world);
        zeroMotion(state);
        return state;
      };

      const freeingState = makeState();
      const bFree = boundAt(freeingState, 4, 4);
      isolateElectrons(freeingState, [bFree]);
      freeingState.electrons.x[bFree] = 4.86;
      freeingState.electrons.y[bFree] = 4.5;
      freeingState.electrons.vx[bFree] = 2.6;
      freeingState.electrons.vy[bFree] = 0;
      const gpuFree = await WebGPUEngine.create(device, freeingState);
      try {
        gpuFree.refreshFreeDensity();
        const before = await gpuFree.readSnapshot();
        const e0 = energyOf(before, freeingState);
        gpuFree.runStages(['bondEvents']);
        const after = await gpuFree.readSnapshot();
        const e1 = energyOf(after, freeingState);
        expect(after.electrons.bound[bFree]).toBe(ElectronBoundState.Free);
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
      } finally {
        gpuFree.destroy();
      }

      const captureState = makeState();
      const bCap = boundAt(captureState, 4, 4);
      const vacancy = detachToFree(captureState, bCap);
      isolateElectrons(captureState, [bCap]);
      captureState.electrons.x[bCap] = 4.84;
      captureState.electrons.y[bCap] = 4.5;
      captureState.electrons.vx[bCap] = -0.35;
      captureState.electrons.vy[bCap] = 0;
      const gpuCap = await WebGPUEngine.create(device, captureState);
      try {
        gpuCap.refreshFreeDensity();
        const before = await gpuCap.readSnapshot();
        const e0 = energyOf(before, captureState);
        gpuCap.runStages(['bondEvents']);
        const after = await gpuCap.readSnapshot();
        const e1 = energyOf(after, captureState);
        expect(after.electrons.bound[bCap]).toBe(ElectronBoundState.Bound);
        expect(after.electrons.slot[bCap]).toBe(vacancy);
        expect(Math.abs(e1 - e0)).toBeLessThan(1e-5);
      } finally {
        gpuCap.destroy();
      }
    });
  });
});
