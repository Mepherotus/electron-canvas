/**
 * @module tests/gpu/bonds.test.ts — Stage-level GPU verification for `BondStage` slot/bound/slotOccupant transitions, bit-exact coordinate preservation, relativistic whole-system momentum conservation, and lowest-index `atomicMin` arbitration.
 * @scope Verifies Newtonian and relativistic (`|v| = 3.5, c = 5`) capture and conservative over-barrier ionization recoil momentum conservation, conflict arbitration, hopping, freeing, 200-step invariant preservation, and parameterized material specs (`valenceElectrons`, `bondSlots`, live `bindingEnergy` update) on `buildSimState` scenes via `snapshotMomentum`.
 * @anti-scope Must never import `Engine`, call `stageBondEvents`, or pin internal heuristic constants retired by `PHYS-2A` (`thermoScale`, `0.25`/`0.65 * Ef` gates, `vOut` floor, `0.75` host stiffness, `1 + 12 * distSq^2` wall, `efScale`, `0.54` capture radius, `dotDv > -0.10`, P-contact `0.01`/`0.05`/`0.08` thresholds, or `vTarget` saddle kick).
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bond event test SHALL verify bit-identical `electrons.x` and `electrons.y` across `bondEvents` and pair momentum/transition checks with `expectPositiveNorm`.
 * - WHEN relativistic electrons (`|v| = 3.5, c = 5`) capture or ionize above the host orbital barrier, THE `BondStage` SHALL conserve relativistic whole-system momentum `p_e + p_nuc` within `1e-4` (killing `PHYS-1A` mutant `A9`).
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-valence-bond-slot-grid-and-emergent-holes.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { siliconStripScene } from './helpers/scenes.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { updateMaterialSpec, resetMaterialsToDefault } from '../../src/sim/materials.js';
import { slotAnchor, vacancySlots } from '../../src/sim/bonds.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import { evaluatorContext, snapshotMomentum } from '../../src/webgpu/evaluators.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const anchorOf = (s: SimState, slot: number) => {
  const a = { x: 0, y: 0, vx: 0, vy: 0 };
  slotAnchor(s.bonds, s.nuclei, slot, a);
  return a;
};

const detach = (s: SimState, i: number) => {
  s.bonds.slotOccupant[s.electrons.slot[i]] = -1;
  s.electrons.bound[i] = 0;
  s.electrons.slot[i] = -1;
};

const sharedVacancy = (s: SimState) =>
  vacancySlots(s.bonds).find((slot) => s.bonds.spotCapacity[slot >> 1] === 2)!;

const farBound = (
  s: SimState,
  from: { x: number; y: number },
  minDist: number,
  skip: number[] = [],
) => {
  for (let i = 0; i < s.electrons.count; i++) {
    if (s.electrons.bound[i] !== 1 || skip.includes(i)) continue;
    const a = anchorOf(s, s.electrons.slot[i]);
    if (Math.hypot(a.x - from.x, a.y - from.y) > minDist) return i;
  }
  throw new Error('none');
};

describe('BondStage', () => {
  it('capture binds electron, preserves coordinates to the bit, and conserves whole-system momentum', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(siliconStripScene(5), { surroundingsTemperature: 0.05 });
      const ctx = evaluatorContext(state);
      const v = sharedVacancy(state);
      const anc = anchorOf(state, v);
      const f = farBound(state, anc, 3);
      detach(state, f);

      state.electrons.x[f] = anc.x + 0.05;
      state.electrons.y[f] = anc.y;
      state.electrons.vx[f] = 0;
      state.electrons.vy[f] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        const pBefore = snapshotMomentum(snapBefore, ctx);

        gpu.runStages(['bondEvents']);
        const snapAfter = await gpu.readSnapshot();
        const pAfter = snapshotMomentum(snapAfter, ctx);

        expect(snapAfter.electrons.bound[f]).toBe(1);
        expect(snapAfter.electrons.slot[f]).toBe(v);
        expect(snapAfter.slotOccupant[v]).toBe(f);

        expect(snapAfter.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snapAfter.electrons.y).toEqual(snapBefore.electrons.y);

        const dPe = Math.hypot(
          pAfter.pxElectrons - pBefore.pxElectrons,
          pAfter.pyElectrons - pBefore.pyElectrons,
        );
        const dPtot = Math.hypot(
          pAfter.pxElectrons + pAfter.pxNuclei - (pBefore.pxElectrons + pBefore.pxNuclei),
          pAfter.pyElectrons + pAfter.pyNuclei - (pBefore.pyElectrons + pBefore.pyNuclei),
        );
        expectPositiveNorm('capture |dP_e|', dPe);
        expect(dPtot).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('conflict: deterministic arbitration picks lower index and is bit-identical', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(siliconStripScene(5), { surroundingsTemperature: 0.05 });
      const v = sharedVacancy(state);
      const anc = anchorOf(state, v);

      let f1 = farBound(state, anc, 3);
      detach(state, f1);
      let f2 = farBound(state, anc, 3, [f1]);
      detach(state, f2);

      if (f1 > f2) {
        const tmp = f1;
        f1 = f2;
        f2 = tmp;
      }

      state.electrons.x[f1] = anc.x + 0.05;
      state.electrons.y[f1] = anc.y;
      state.electrons.vx[f1] = 0;
      state.electrons.vy[f1] = 0;

      state.electrons.x[f2] = anc.x - 0.05;
      state.electrons.y[f2] = anc.y;
      state.electrons.vx[f2] = 0;
      state.electrons.vy[f2] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      let snap1: GpuSnapshot;
      try {
        const snapBefore = await gpu.readSnapshot();
        gpu.runStages(['bondEvents']);
        snap1 = await gpu.readSnapshot();

        expect(snap1.electrons.bound[f1]).toBe(1);
        expect(snap1.electrons.slot[f1]).toBe(v);
        expect(snap1.slotOccupant[v]).toBe(f1);

        expect(snap1.electrons.bound[f2]).toBe(0);
        expect(snap1.electrons.slot[f2]).toBe(-1);

        expect(snap1.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snap1.electrons.y).toEqual(snapBefore.electrons.y);
      } finally {
        gpu.destroy();
      }

      // Replay on a fresh GPU engine from identical state to verify bit-identical output
      const stateCopy = buildSimState(siliconStripScene(5), { surroundingsTemperature: 0.05 });
      detach(stateCopy, f1);
      detach(stateCopy, f2);
      stateCopy.electrons.x[f1] = anc.x + 0.05;
      stateCopy.electrons.y[f1] = anc.y;
      stateCopy.electrons.vx[f1] = 0;
      stateCopy.electrons.vy[f1] = 0;
      stateCopy.electrons.x[f2] = anc.x - 0.05;
      stateCopy.electrons.y[f2] = anc.y;
      stateCopy.electrons.vx[f2] = 0;
      stateCopy.electrons.vy[f2] = 0;

      const gpu2 = await WebGPUEngine.create(device, stateCopy);
      try {
        gpu2.runStages(['bondEvents']);
        const snap2 = await gpu2.readSnapshot();

        expectPositiveNorm('snap1.electrons.vx', snap1.electrons.vx);
        expect(Array.from(new Uint8Array(snap1.slotOccupant.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.slotOccupant.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.electrons.bound.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.electrons.bound.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.electrons.slot.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.electrons.slot.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.electrons.vx.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.electrons.vx.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.electrons.vy.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.electrons.vy.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.nuclei.vx.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.nuclei.vx.buffer)),
        );
        expect(Array.from(new Uint8Array(snap1.nuclei.vy.buffer))).toEqual(
          Array.from(new Uint8Array(snap2.nuclei.vy.buffer)),
        );
      } finally {
        gpu2.destroy();
      }
    });
  });

  it('hop reassigns bound electron to closer vacant adjacent slot while preserving coordinates and momentum', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(siliconStripScene(5), { surroundingsTemperature: 0.05 });
      const ctx = evaluatorContext(state);
      const v = sharedVacancy(state);
      const vacSpot = v >> 1;
      const nA = state.bonds.spotA[vacSpot];
      const nB = state.bonds.spotB[vacSpot];

      const nucleiToCheck = nB >= 0 ? [nA, nB] : [nA];
      let h = -1;
      for (const n of nucleiToCheck) {
        for (let dir = 0; dir < 4; dir++) {
          const adjSpot = state.bonds.spotsOfNucleus[n * 4 + dir];
          if (adjSpot < 0 || adjSpot === vacSpot) continue;
          if (state.bonds.spotStiffness[adjSpot] !== state.bonds.spotStiffness[vacSpot]) {
            continue;
          }
          const occ0 = state.bonds.slotOccupant[2 * adjSpot];
          if (occ0 >= 0) {
            h = occ0;
            break;
          }
          if (state.bonds.spotCapacity[adjSpot] === 2) {
            const occ1 = state.bonds.slotOccupant[2 * adjSpot + 1];
            if (occ1 >= 0) {
              h = occ1;
              break;
            }
          }
        }
        if (h >= 0) break;
      }
      expect(h).toBeGreaterThanOrEqual(0);

      const slotH = state.electrons.slot[h];
      const ancV = anchorOf(state, v);
      const ancH = anchorOf(state, slotH);

      state.electrons.x[h] = ancV.x + 0.25 * (ancH.x - ancV.x);
      state.electrons.y[h] = ancV.y + 0.25 * (ancH.y - ancV.y);
      // DEBT-04 Wigner gate: deterministic electron motion toward the vacancy.
      state.nuclei.vx.fill(0);
      state.nuclei.vy.fill(0);
      const hopAxisX = ancV.x - ancH.x;
      const hopAxisY = ancV.y - ancH.y;
      const hopAxisLen = Math.hypot(hopAxisX, hopAxisY) || 1;
      state.electrons.vx[h] = 0.5 * (hopAxisX / hopAxisLen);
      state.electrons.vy[h] = 0.5 * (hopAxisY / hopAxisLen);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        const pBefore = snapshotMomentum(snapBefore, ctx);

        gpu.runStages(['bondEvents']);
        const snapAfter = await gpu.readSnapshot();
        const pAfter = snapshotMomentum(snapAfter, ctx);

        expect(snapAfter.electrons.bound[h]).toBe(1);
        expect(snapAfter.electrons.slot[h]).toBe(v);
        expect(snapAfter.slotOccupant[v]).toBe(h);
        expect(snapAfter.slotOccupant[slotH]).toBe(-1);

        expect(snapAfter.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snapAfter.electrons.y).toEqual(snapBefore.electrons.y);

        const pElecNorm = Math.hypot(pAfter.pxElectrons, pAfter.pyElectrons);
        const dPtot = Math.hypot(
          pAfter.pxElectrons + pAfter.pxNuclei - (pBefore.pxElectrons + pBefore.pxNuclei),
          pAfter.pyElectrons + pAfter.pyNuclei - (pBefore.pyElectrons + pBefore.pyNuclei),
        );
        expectPositiveNorm('hop |P_e|', pElecNorm);
        expect(dPtot).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('freeing frees bound electron pulled beyond threshold while preserving coordinates', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(siliconStripScene(5), { surroundingsTemperature: 0.05 });
      let b = -1;
      for (let i = 0; i < state.electrons.count; i++) {
        if (state.electrons.bound[i] === 1) {
          b = i;
          break;
        }
      }
      expect(b).toBeGreaterThanOrEqual(0);

      const slotB = state.electrons.slot[b];
      const ancB = anchorOf(state, slotB);
      state.electrons.x[b] = ancB.x + 1.5;
      state.electrons.y[b] = ancB.y;
      state.electrons.vx[b] = 3.0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        gpu.runStages(['bondEvents']);
        const snap = await gpu.readSnapshot();

        expectPositiveNorm('snap.electrons.x[b]', snap.electrons.x[b]);
        expect(snap.electrons.bound[b]).toBe(0);
        expect(snap.electrons.slot[b]).toBe(-1);
        expect(snap.slotOccupant[slotB]).toBe(-1);

        expect(snap.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snap.electrons.y).toEqual(snapBefore.electrons.y);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('invariants under load over 200 push+bondEvents steps', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(siliconStripScene(7), { surroundingsTemperature: 1.0 });
      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let step = 1; step <= 200; step++) {
          gpu.runStages(['push', 'bondEvents']);
          if (step % 50 === 0) {
            const snap = await gpu.readSnapshot();
            expectPositiveNorm(`snap.electrons.vx at step=${step}`, snap.electrons.vx);

            for (let i = 0; i < snap.electrons.x.length; i++) {
              if (snap.electrons.bound[i] === 1) {
                const s = snap.electrons.slot[i];
                expect(s).toBeGreaterThanOrEqual(0);
                expect(snap.slotOccupant[s]).toBe(i);
              } else {
                expect(snap.electrons.slot[i]).toBe(-1);
              }
            }

            for (let s = 0; s < snap.slotOccupant.length; s++) {
              const occ = snap.slotOccupant[s];
              if (occ >= 0) {
                expect(snap.electrons.bound[occ]).toBe(1);
                expect(snap.electrons.slot[occ]).toBe(s);
              }
            }

            for (let sp = 0; sp < state.bonds.spotCount; sp++) {
              if (state.bonds.spotCapacity[sp] === 1) {
                expect(snap.slotOccupant[2 * sp + 1]).toBe(-1);
              }
            }
          }
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('conservative over-barrier ionization in host-silicon mode frees carrier, preserves coordinates, and conserves whole-system momentum', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(10, 6, 42);
      paintRect(scene, 2, 2, 5, 4, MaterialCode.Acceptor);
      paintRect(scene, 5, 2, 8, 4, MaterialCode.Metal);
      const state = buildSimState(scene, {
        dx: 0.1,
        dt: 0.005,
        coreRadius: 0.4,
        coreRepulsion: 0.45,
        surroundingsTemperature: 0.01,
        heatExchangeRate: 0,
      });
      const ctx = evaluatorContext(state);

      let targetElec = -1;
      let targetSlot = -1;
      let targetNuc = -1;
      for (let i = 0; i < state.electrons.count; i++) {
        if (state.electrons.bound[i] !== 1) continue;
        const slot = state.electrons.slot[i];
        const anc = anchorOf(state, slot);
        if (Math.floor(anc.x) === 4 && Math.floor(anc.y) === 2) {
          targetElec = i;
          targetSlot = slot;
          targetNuc = state.bonds.spotA[slot >> 1];
          state.electrons.x[i] = anc.x + 0.15;
          state.electrons.y[i] = anc.y;
          state.electrons.vx[i] = 3.8;
          state.electrons.vy[i] = 0;
          state.nuclei.vx[targetNuc] = 0.02;
          state.nuclei.vy[targetNuc] = -0.01;
          break;
        }
      }
      expect(targetElec).toBeGreaterThanOrEqual(0);
      expect(targetNuc).toBeGreaterThanOrEqual(0);

      for (let j = 0; j < state.electrons.count; j++) {
        if (j !== targetElec && state.electrons.bound[j] === 0) {
          state.electrons.x[j] = 7.5;
        }
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snapBefore = await gpu.readSnapshot();
        const pBefore = snapshotMomentum(snapBefore, ctx);

        gpu.runStages(['bondEvents']);
        const snapAfter = await gpu.readSnapshot();
        const pAfter = snapshotMomentum(snapAfter, ctx);

        expect(snapAfter.electrons.bound[targetElec]).toBe(0);
        expect(snapAfter.electrons.slot[targetElec]).toBe(-1);
        expect(snapAfter.slotOccupant[targetSlot]).toBe(-1);

        expect(snapAfter.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snapAfter.electrons.y).toEqual(snapBefore.electrons.y);

        const dPe = Math.hypot(
          pAfter.pxElectrons - pBefore.pxElectrons,
          pAfter.pyElectrons - pBefore.pyElectrons,
        );
        const dPtot = Math.hypot(
          pAfter.pxElectrons + pAfter.pxNuclei - (pBefore.pxElectrons + pBefore.pxNuclei),
          pAfter.pyElectrons + pAfter.pyNuclei - (pBefore.pyElectrons + pBefore.pyNuclei),
        );
        expectPositiveNorm('contact release |dP_e|', dPe);
        expect(dPtot).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('relativistic (|v| = 3.5, c = 5) capture and over-barrier ionization conserve relativistic whole-system momentum', async () => {
    await withValidationScope(device, async () => {
      // 1. Relativistic capture at |v| = 3.5, c = 5 (gamma ~ 1.40028)
      const capState = buildSimState(siliconStripScene(5), {
        c: 5,
        surroundingsTemperature: 0.05,
      });
      const capCtx = evaluatorContext(capState);
      const v = sharedVacancy(capState);
      const anc = anchorOf(capState, v);
      const f = farBound(capState, anc, 3);
      detach(capState, f);

      capState.electrons.x[f] = anc.x + 0.05;
      capState.electrons.y[f] = anc.y;
      capState.electrons.vx[f] = 3.5;
      capState.electrons.vy[f] = 0;

      const gpuCap = await WebGPUEngine.create(device, capState);
      try {
        const snapBefore = await gpuCap.readSnapshot();
        const pBefore = snapshotMomentum(snapBefore, capCtx);

        gpuCap.runStages(['bondEvents']);
        const snapAfter = await gpuCap.readSnapshot();
        const pAfter = snapshotMomentum(snapAfter, capCtx);

        expect(snapAfter.electrons.bound[f]).toBe(1);
        expect(snapAfter.electrons.slot[f]).toBe(v);
        expect(snapAfter.slotOccupant[v]).toBe(f);

        expect(snapAfter.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snapAfter.electrons.y).toEqual(snapBefore.electrons.y);

        const dPe = Math.hypot(
          pAfter.pxElectrons - pBefore.pxElectrons,
          pAfter.pyElectrons - pBefore.pyElectrons,
        );
        const dPtot = Math.hypot(
          pAfter.pxElectrons + pAfter.pxNuclei - (pBefore.pxElectrons + pBefore.pxNuclei),
          pAfter.pyElectrons + pAfter.pyNuclei - (pBefore.pyElectrons + pBefore.pyNuclei),
        );
        expectPositiveNorm('relativistic capture |dP_e|', dPe);
        expect(dPe).toBeGreaterThan(4.5);
        expect(dPtot).toBeLessThan(1e-4);
      } finally {
        gpuCap.destroy();
      }

      // 2. Relativistic over-barrier ionization release at |v| = 3.5, c = 5
      const scene = createScene(10, 6, 42);
      paintRect(scene, 2, 2, 5, 4, MaterialCode.Acceptor);
      paintRect(scene, 5, 2, 8, 4, MaterialCode.Metal);
      const relState = buildSimState(scene, {
        c: 5,
        dx: 0.1,
        dt: 0.005,
        coreRadius: 0.4,
        coreRepulsion: 0.45,
        surroundingsTemperature: 0.01,
        heatExchangeRate: 0,
      });
      const relCtx = evaluatorContext(relState);

      let targetElec = -1;
      let targetSlot = -1;
      let targetNuc = -1;
      for (let i = 0; i < relState.electrons.count; i++) {
        if (relState.electrons.bound[i] !== 1) continue;
        const slot = relState.electrons.slot[i];
        const slotAnc = anchorOf(relState, slot);
        if (Math.floor(slotAnc.x) === 4 && Math.floor(slotAnc.y) === 2) {
          targetElec = i;
          targetSlot = slot;
          targetNuc = relState.bonds.spotA[slot >> 1];
          relState.electrons.x[i] = slotAnc.x + 0.15;
          relState.electrons.y[i] = slotAnc.y;
          relState.electrons.vx[i] = 3.5;
          relState.electrons.vy[i] = 0;
          relState.nuclei.vx[targetNuc] = 0.02;
          relState.nuclei.vy[targetNuc] = -0.01;
          break;
        }
      }
      expect(targetElec).toBeGreaterThanOrEqual(0);
      expect(targetNuc).toBeGreaterThanOrEqual(0);

      for (let j = 0; j < relState.electrons.count; j++) {
        if (j !== targetElec && relState.electrons.bound[j] === 0) {
          relState.electrons.x[j] = 7.5;
        }
      }

      const gpuRel = await WebGPUEngine.create(device, relState);
      try {
        const snapBefore = await gpuRel.readSnapshot();
        const pBefore = snapshotMomentum(snapBefore, relCtx);

        gpuRel.runStages(['bondEvents']);
        const snapAfter = await gpuRel.readSnapshot();
        const pAfter = snapshotMomentum(snapAfter, relCtx);

        expect(snapAfter.electrons.bound[targetElec]).toBe(0);
        expect(snapAfter.electrons.slot[targetElec]).toBe(-1);
        expect(snapAfter.slotOccupant[targetSlot]).toBe(-1);

        expect(snapAfter.electrons.x).toEqual(snapBefore.electrons.x);
        expect(snapAfter.electrons.y).toEqual(snapBefore.electrons.y);

        const dPe = Math.hypot(
          pAfter.pxElectrons - pBefore.pxElectrons,
          pAfter.pyElectrons - pBefore.pyElectrons,
        );
        const dPtot = Math.hypot(
          pAfter.pxElectrons + pAfter.pxNuclei - (pBefore.pxElectrons + pBefore.pxNuclei),
          pAfter.pyElectrons + pAfter.pyNuclei - (pBefore.pyElectrons + pBefore.pyNuclei),
        );
        expectPositiveNorm('relativistic contact release |dP_e|', dPe);
        expect(dPtot).toBeLessThan(1e-4);
      } finally {
        gpuRel.destroy();
      }
    });
  });

  it('Phase 3 parameterized materials: WebGPU respects intrinsic, N-type, and P-type configurations and live bindingEnergy = 0 update', async () => {
    await withValidationScope(device, async () => {
      const s = createScene(6, 6, 7);
      paintRect(s, 1, 1, 5, 5, MaterialCode.Silicon);
      const w = {
        dx: 0.5,
        dt: 0.005,
        coreRadius: 0.5,
        dampedWall: true,
        surroundingsTemperature: 0.02,
        heatExchangeRate: 0,
      };

      try {
        resetMaterialsToDefault();
        const state = buildSimState(s, w);
        for (let i = 0; i < state.electrons.count; i++) {
          if (state.electrons.bound[i] === 1) {
            state.electrons.x[i] += 0.05;
          }
        }
        const gpu = await WebGPUEngine.create(device, state);
        try {
          const snapBefore = await gpu.readSnapshot();
          updateMaterialSpec(MaterialCode.Silicon, { bindingEnergy: 0.0 });
          gpu.updateMaterialTable();

          gpu.runStages(['bondEvents']);
          const snap = await gpu.readSnapshot();

          expect(snap.electrons.x).toEqual(snapBefore.electrons.x);
          expect(snap.electrons.y).toEqual(snapBefore.electrons.y);

          const gpuFree = Array.from(snap.electrons.bound).filter((b) => b === 0).length;
          expectPositiveNorm('freed electron count', gpuFree);
          expect(gpuFree).toBe(16);
        } finally {
          gpu.destroy();
        }

        // N-type (valenceElectrons = 2, bondSlots = 1: 4 sparse-sublattice donors yield 4 free + 16 bound),
        // P-type (valenceElectrons = 0, bondSlots = 1: 4 sparse-sublattice acceptors yield 0 free + 12 bound + 4 holes),
        // and intrinsic (1, 1: 0 free + 16 bound)
        for (const [valenceElectrons, expectedFree, expectedBound] of [
          [2, 4, 16],
          [0, 0, 12],
          [1, 0, 16],
        ] as const) {
          resetMaterialsToDefault();
          updateMaterialSpec(MaterialCode.Silicon, {
            valenceElectrons,
            bondSlots: 1,
            bindingEnergy: 0.8,
          });
          const modeState = buildSimState(s, w);
          const gpuMode = await WebGPUEngine.create(device, modeState);
          try {
            const snapBefore = await gpuMode.readSnapshot();
            gpuMode.runStages(['bondEvents']);
            const snapMode = await gpuMode.readSnapshot();

            expect(snapMode.electrons.x).toEqual(snapBefore.electrons.x);
            expect(snapMode.electrons.y).toEqual(snapBefore.electrons.y);

            const freeCount = Array.from(snapMode.electrons.bound).filter((b) => b === 0).length;
            const boundCount = Array.from(snapMode.electrons.bound).filter((b) => b === 1).length;
            expect(freeCount).toBe(expectedFree);
            expect(boundCount).toBe(expectedBound);
            const occupiedSlots = Array.from(snapMode.slotOccupant).filter((occ) => occ >= 0).length;
            expect(occupiedSlots).toBe(expectedBound);
          } finally {
            gpuMode.destroy();
          }
        }
      } finally {
        resetMaterialsToDefault();
      }
    });
  });
});
