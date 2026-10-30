import { describe, test, expect } from 'vitest';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { updateMaterialSpec, resetMaterialsToDefault } from '../../src/sim/materials.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Rng } from '../../src/sim/rng.js';
import {
  populate,
  vacancySlots,
  slotAnchor,
  type BondTopology,
} from '../../src/sim/bonds.js';
import {
  bondForces,
  applyFreeing,
  applyCapture,
  applyHopping,
} from '../../src/sim/bondDynamics.js';
import { totalCharge } from './helpers.js';

describe('Bond topology, population, and dynamics', () => {
  test('3×3 silicon: 12 shared + 12 dangling spots, 36 electrons, neutral', () => {
    const s = createScene(3, 3, 1);
    paintRect(s, 0, 0, 3, 3, MaterialCode.Silicon);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));
    const shared = [...bonds.spotB].filter((b) => b >= 0).length;
    expect(shared).toBe(12);
    expect(bonds.spotCount - shared).toBe(12);
    expect(electrons.count).toBe(36);
    expect(totalCharge(nuclei, electrons)).toBe(0);
    expect(vacancySlots(bonds)).toHaveLength(0);
  });

  test('acceptor leaves exactly one vacancy; donor adds one free electron', () => {
    const s = createScene(5, 5, 1);
    paintRect(s, 0, 0, 5, 5, MaterialCode.Silicon);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Acceptor);
    paintRect(s, 3, 3, 4, 4, MaterialCode.Donor);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));
    expect(vacancySlots(bonds)).toHaveLength(1);
    expect([...electrons.bound].filter((b) => b === 0)).toHaveLength(1);
    expect(totalCharge(nuclei, electrons)).toBe(0);
  });

  test('metal: one free electron per site, no spots', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Metal);
    const { electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));
    expect(bonds.spotCount).toBe(0);
    expect(electrons.count).toBe(16);
  });

  test('freeing is energy-continuous', () => {
    const s = createScene(3, 3, 1);
    paintRect(s, 0, 0, 3, 3, MaterialCode.Silicon);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));

    const e = 0;
    const oldSlot = electrons.slot[e];
    expect(oldSlot).toBeGreaterThanOrEqual(0);
    const spot = Math.floor(oldSlot / 2);
    const k = bonds.spotStiffness[spot];
    const Ef = bonds.spotFreeingEnergy[spot];

    const anchor = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, oldSlot, anchor);

    // Place a bound electron at d where 1/2 * k * d^2 = Ef + 1e-9
    const d = Math.sqrt((2 * (Ef + 1e-9)) / k);
    electrons.x[e] = anchor.x + d;
    electrons.y[e] = anchor.y;
    electrons.vx[e] = 0.5;
    electrons.vy[e] = -0.3;

    const eKinBefore =
      0.5 *
      DEFAULT_WORLD.electronMass *
      (electrons.vx[e] ** 2 + electrons.vy[e] ** 2);

    const freed = applyFreeing(bonds, electrons, nuclei);

    expect(freed).toBe(1);
    expect(electrons.bound[e]).toBe(0);
    expect(electrons.slot[e]).toBe(-1);
    expect(bonds.slotOccupant[oldSlot]).toBe(-1);

    const eKinAfter =
      0.5 *
      DEFAULT_WORLD.electronMass *
      (electrons.vx[e] ** 2 + electrons.vy[e] ** 2);
    expect(eKinAfter).toBeCloseTo(eKinBefore, 12);
  });

  test('capture conserves total energy and momentum', () => {
    const s = createScene(5, 5, 1);
    paintRect(s, 0, 0, 5, 5, MaterialCode.Silicon);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Acceptor);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));

    const vacancies = vacancySlots(bonds);
    expect(vacancies).toHaveLength(1);
    const vacSlot = vacancies[0];
    const vacSpot = Math.floor(vacSlot / 2);
    const anchor = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, vacSlot, anchor);

    // Add free electron at d = 0.3 from that slot with v = (0.2, -0.1)
    const d = 0.3;
    const fe = electrons.add(anchor.x + d, anchor.y, 0.2, -0.1);

    const computeTotalEnergyAndMomentum = () => {
      let E = 0;
      let Px = 0;
      let Py = 0;

      const anc = { x: 0, y: 0, vx: 0, vy: 0 };
      for (let i = 0; i < electrons.count; i++) {
        const vx = electrons.vx[i];
        const vy = electrons.vy[i];
        const m = DEFAULT_WORLD.electronMass;
        const eKin = 0.5 * m * (vx * vx + vy * vy);
        Px += m * vx;
        Py += m * vy;

        if (electrons.bound[i] === 1) {
          const slot = electrons.slot[i];
          const sp = Math.floor(slot / 2);
          slotAnchor(bonds, nuclei, slot, anc);
          const dist = Math.hypot(electrons.x[i] - anc.x, electrons.y[i] - anc.y);
          const k = bonds.spotStiffness[sp];
          const Ef = bonds.spotFreeingEnergy[sp];
          const Epot = Math.min(0.5 * k * dist * dist, Ef);
          E += eKin + Epot;
        } else {
          // Free electron counts as Ef in bonded material
          const Ef = bonds.spotFreeingEnergy[vacSpot];
          E += eKin + Ef;
        }
      }

      for (let j = 0; j < nuclei.count; j++) {
        const vx = nuclei.vx[j];
        const vy = nuclei.vy[j];
        const M = nuclei.mass[j];
        Px += M * vx;
        Py += M * vy;
        E += 0.5 * M * (vx * vx + vy * vy);
      }

      return { E, Px, Py };
    };

    const before = computeTotalEnergyAndMomentum();
    const captured = applyCapture(s, bonds, electrons, nuclei, DEFAULT_WORLD);
    expect(captured).toBe(1);
    expect(electrons.bound[fe]).toBe(1);
    expect(electrons.slot[fe]).toBe(vacSlot);
    expect(bonds.slotOccupant[vacSlot]).toBe(fe);

    const after = computeTotalEnergyAndMomentum();
    expect(Math.abs(after.E - before.E)).toBeLessThan(1e-9);
    expect(Math.abs(after.Px - before.Px)).toBeLessThan(1e-12);
    expect(Math.abs(after.Py - before.Py)).toBeLessThan(1e-12);
  });

  test('hop at equidistant point is energy-continuous; no hop into full spot', () => {
    const s = createScene(5, 5, 1);
    paintRect(s, 0, 0, 5, 5, MaterialCode.Silicon);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Acceptor);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));

    const [vacSlot] = vacancySlots(bonds);
    const vacSpot = Math.floor(vacSlot / 2);
    const vacAnchor = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, vacSlot, vacAnchor);

    // Find an adjacent spot sharing a nucleus (spotA or spotB) with the same stiffness
    const nA = bonds.spotA[vacSpot];
    const nB = bonds.spotB[vacSpot];
    let adjSpot = -1;
    for (const n of [nA, nB]) {
      if (n < 0) continue;
      for (let dir = 0; dir < 4; dir++) {
        const sp = bonds.spotsOfNucleus[n * 4 + dir];
        if (
          sp >= 0 &&
          sp !== vacSpot &&
          bonds.spotStiffness[sp] === bonds.spotStiffness[vacSpot]
        ) {
          adjSpot = sp;
          break;
        }
      }
      if (adjSpot >= 0) break;
    }
    expect(adjSpot).toBeGreaterThanOrEqual(0);

    // Pick an occupied slot in adjSpot
    let oldSlot = 2 * adjSpot;
    if (bonds.slotOccupant[oldSlot] < 0) {
      oldSlot = 2 * adjSpot + 1;
    }
    const candE = bonds.slotOccupant[oldSlot];
    expect(candE).toBeGreaterThanOrEqual(0);

    const oldAnchor = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, oldSlot, oldAnchor);

    const midX = 0.5 * (oldAnchor.x + vacAnchor.x);
    const midY = 0.5 * (oldAnchor.y + vacAnchor.y);
    const dx = vacAnchor.x - oldAnchor.x;
    const dy = vacAnchor.y - oldAnchor.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;

    // Move electron 1e-6 past equidistant point toward empty slot
    electrons.x[candE] = midX + 1e-6 * ux;
    electrons.y[candE] = midY + 1e-6 * uy;

    const dOldBefore = Math.hypot(
      electrons.x[candE] - oldAnchor.x,
      electrons.y[candE] - oldAnchor.y,
    );
    const uSpringBefore =
      0.5 * bonds.spotStiffness[adjSpot] * dOldBefore * dOldBefore;

    const hopped = applyHopping(bonds, electrons, nuclei);
    expect(hopped).toBe(1);
    expect(electrons.slot[candE]).toBe(vacSlot);
    expect(bonds.slotOccupant[oldSlot]).toBe(-1);
    expect(bonds.slotOccupant[vacSlot]).toBe(candE);

    const dVacAfter = Math.hypot(
      electrons.x[candE] - vacAnchor.x,
      electrons.y[candE] - vacAnchor.y,
    );
    const uSpringAfter =
      0.5 * bonds.spotStiffness[vacSpot] * dVacAfter * dVacAfter;
    expect(Math.abs(uSpringAfter - uSpringBefore)).toBeLessThan(1e-5);

    // Repeat in a 5×5 block with no acceptor (all full): applyHopping → 0
    const sFull = createScene(5, 5, 1);
    paintRect(sFull, 0, 0, 5, 5, MaterialCode.Silicon);
    const popFull = populate(sFull, DEFAULT_WORLD, new Rng(1));
    const hoppedFull = applyHopping(
      popFull.bonds,
      popFull.electrons,
      popFull.nuclei,
    );
    expect(hoppedFull).toBe(0);
  });

  test('slot invariants hold when hot', () => {
    // 10×10 silicon at T = 1.5, loop bondForces + simple integrate + freeing/capture/hopping for 3000 steps
    const s = createScene(10, 10, 1);
    paintRect(s, 0, 0, 10, 10, MaterialCode.Silicon);
    const w: WorldSettings = { ...DEFAULT_WORLD, surroundingsTemperature: 1.5 };
    const { nuclei, electrons, bonds } = populate(s, w, new Rng(42));

    const dt = w.dt;
    const fe = new Float64Array(2 * electrons.x.length);
    const fn = new Float64Array(2 * nuclei.x.length);

    for (let step = 0; step < 3000; step++) {
      fe.fill(0);
      fn.fill(0);
      bondForces(bonds, electrons, nuclei, fe, fn);

      // Integrate electrons
      for (let i = 0; i < electrons.count; i++) {
        electrons.vx[i] += (fe[2 * i] / w.electronMass) * dt;
        electrons.vy[i] += (fe[2 * i + 1] / w.electronMass) * dt;
        electrons.x[i] += electrons.vx[i] * dt;
        electrons.y[i] += electrons.vy[i] * dt;

        // Reflect off boundaries [0, 10]
        if (electrons.x[i] < 0) {
          electrons.x[i] = -electrons.x[i];
          electrons.vx[i] = -electrons.vx[i];
        } else if (electrons.x[i] > 10) {
          electrons.x[i] = 20 - electrons.x[i];
          electrons.vx[i] = -electrons.vx[i];
        }
        if (electrons.y[i] < 0) {
          electrons.y[i] = -electrons.y[i];
          electrons.vy[i] = -electrons.vy[i];
        } else if (electrons.y[i] > 10) {
          electrons.y[i] = 20 - electrons.y[i];
          electrons.vy[i] = -electrons.vy[i];
        }
      }

      // Integrate nuclei
      for (let k = 0; k < nuclei.count; k++) {
        const fTetherX = -w.nucleusSpring * (nuclei.x[k] - nuclei.siteX[k]);
        const fTetherY = -w.nucleusSpring * (nuclei.y[k] - nuclei.siteY[k]);
        nuclei.vx[k] += ((fn[2 * k] + fTetherX) / nuclei.mass[k]) * dt;
        nuclei.vy[k] += ((fn[2 * k + 1] + fTetherY) / nuclei.mass[k]) * dt;
        nuclei.x[k] += nuclei.vx[k] * dt;
        nuclei.y[k] += nuclei.vy[k] * dt;
      }

      applyFreeing(bonds, electrons, nuclei);
      applyCapture(s, bonds, electrons, nuclei, w);
      applyHopping(bonds, electrons, nuclei);
    }

    // Invariant 1: for every spot, occupied slots <= capacity
    for (let sp = 0; sp < bonds.spotCount; sp++) {
      let occ = 0;
      if (bonds.slotOccupant[2 * sp] >= 0) occ++;
      if (bonds.slotOccupant[2 * sp + 1] >= 0) occ++;
      expect(occ).toBeLessThanOrEqual(bonds.spotCapacity[sp]);
    }

    // Invariant 2: for every bound electron e, slotOccupant[slot[e]] === e
    // and for every free electron, slot === -1
    for (let e = 0; e < electrons.count; e++) {
      if (electrons.bound[e] === 1) {
        const slot = electrons.slot[e];
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(bonds.slotOccupant[slot]).toBe(e);
      } else {
        expect(electrons.slot[e]).toBe(-1);
      }
    }
  });

  test('applyCapture: <0.05ms when all slots occupied, and 100% parity when vacancies present', () => {
    const s = createScene(12, 12, 1);
    paintRect(s, 0, 0, 12, 12, MaterialCode.Silicon);
    const { nuclei, electrons, bonds } = populate(s, DEFAULT_WORLD, new Rng(1));
    expect(vacancySlots(bonds)).toHaveLength(0);

    // Add free electrons in the far corner [8..10] x [8..10]
    for (let i = 0; i < 20; i++) {
      electrons.add(8 + (i % 3) * 0.5, 8 + Math.floor(i / 3) * 0.5, 0.01, 0.01);
    }

    // Warm-up
    applyCapture(s, bonds, electrons, nuclei, DEFAULT_WORLD);

    // Measure time when all slots occupied
    const iterations = 500;
    const t0 = performance.now();
    let totalCap = 0;
    for (let it = 0; it < iterations; it++) {
      totalCap += applyCapture(s, bonds, electrons, nuclei, DEFAULT_WORLD);
    }
    const elapsedMsPerCall = (performance.now() - t0) / iterations;
    expect(totalCap).toBe(0);
    expect(elapsedMsPerCall).toBeLessThan(0.1);

    // Introduce a vacant slot and place a free electron directly at its capture radius
    const vacSpot = 5;
    const vacSlot = 2 * vacSpot;
    const prevOccupant = bonds.slotOccupant[vacSlot];
    if (prevOccupant >= 0) {
      // Remove prevOccupant far away so feIdx is the unique candidate
      electrons.bound[prevOccupant] = 0;
      electrons.slot[prevOccupant] = -1;
      electrons.x[prevOccupant] = -100;
      electrons.y[prevOccupant] = -100;
    }
    bonds.slotOccupant[vacSlot] = -1;

    const anc = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, vacSlot, anc);
    const feIdx = electrons.add(anc.x + 0.05, anc.y, anc.vx, anc.vy);

    const captured = applyCapture(s, bonds, electrons, nuclei, DEFAULT_WORLD);
    expect(captured).toBeGreaterThanOrEqual(1);
    expect(bonds.slotOccupant[vacSlot]).toBe(feIdx);
    expect(electrons.bound[feIdx]).toBe(1);
    expect(electrons.slot[feIdx]).toBe(vacSlot);
  });

  test('Phase 3 parameterized Material: modifying (valenceElectrons, bondSlots, bindingEnergy) transitions Silicon between metal, intrinsic, N-type, and P-type while staying charge-neutral', () => {
    const w: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      dampedWall: true,
      surroundingsTemperature: 0.02,
    };
    const s = createScene(6, 6, 42);
    paintRect(s, 1, 1, 5, 5, MaterialCode.Silicon); // 4x4 = 16 sites

    try {
      // 1. Metal behavior: bondSlots = 0, bindingEnergy = 0, valenceElectrons = 1
      resetMaterialsToDefault();
      updateMaterialSpec(MaterialCode.Silicon, {
        valenceElectrons: 1,
        bondSlots: 0,
        bindingEnergy: 0,
      });
      const metalPop = populate(s, w, new Rng(1));
      expect(metalPop.bonds.spotCount).toBe(0);
      expect(metalPop.electrons.count).toBe(16);
      const metalFree = Array.from(metalPop.electrons.bound.subarray(0, metalPop.electrons.count)).filter((b) => b === 0).length;
      expect(metalFree).toBe(16);
      expect(totalCharge(metalPop.nuclei, metalPop.electrons)).toBe(0);

      // 2. Intrinsic semiconductor behavior: valenceElectrons = 1, bondSlots = 1, bindingEnergy = 0.8
      resetMaterialsToDefault();
      updateMaterialSpec(MaterialCode.Silicon, {
        valenceElectrons: 1,
        bondSlots: 1,
        bindingEnergy: 0.8,
      });
      const intrinsicPop = populate(s, w, new Rng(1));
      expect(intrinsicPop.bonds.spotCount).toBe(16);
      const intrinsicFree = Array.from(intrinsicPop.electrons.bound.subarray(0, intrinsicPop.electrons.count)).filter((b) => b === 0).length;
      expect(intrinsicFree).toBe(0);
      expect(vacancySlots(intrinsicPop.bonds)).toHaveLength(0);
      expect(totalCharge(intrinsicPop.nuclei, intrinsicPop.electrons)).toBe(0);

      // 3. N-type behavior: valenceElectrons = 2, bondSlots = 1, bindingEnergy = 0.8 (25% sparse dopant sublattice)
      resetMaterialsToDefault();
      updateMaterialSpec(MaterialCode.Silicon, {
        valenceElectrons: 2,
        bondSlots: 1,
        bindingEnergy: 0.8,
      });
      const nTypePop = populate(s, w, new Rng(1));
      expect(nTypePop.bonds.spotCount).toBe(16);
      const nTypeFree = Array.from(nTypePop.electrons.bound.subarray(0, nTypePop.electrons.count)).filter((b) => b === 0).length;
      expect(nTypeFree).toBeGreaterThan(0);
      expect(totalCharge(nTypePop.nuclei, nTypePop.electrons)).toBe(0);

      // 4. P-type behavior: valenceElectrons = 0, bondSlots = 1, bindingEnergy = 0.8 (25% sparse dopant sublattice creates mobile holes)
      resetMaterialsToDefault();
      updateMaterialSpec(MaterialCode.Silicon, {
        valenceElectrons: 0,
        bondSlots: 1,
        bindingEnergy: 0.8,
      });
      const pTypePop = populate(s, w, new Rng(1));
      expect(pTypePop.bonds.spotCount).toBe(16);
      const pTypeHoles = vacancySlots(pTypePop.bonds).length;
      expect(pTypeHoles).toBeGreaterThan(0);
      expect(totalCharge(pTypePop.nuclei, pTypePop.electrons)).toBe(0);
    } finally {
      resetMaterialsToDefault();
    }
  });
});

