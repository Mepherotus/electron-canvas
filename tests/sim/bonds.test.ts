/**
 * @module tests/sim/bonds.test.ts — Unit verification of valence bond-slot topology, charge-neutral initial population, parameterized semiconductor/metal material specs, and 2D Maxwell-Jüttner thermal electron sampling.
 * @scope Verifies `populate` and `vacancySlots` across intrinsic Silicon, Acceptor/Donor sublattices, Metal free-electron lattices, live `MaterialSpec` transitions, and relativistic (`T = 5, c = 5`) subluminal Maxwell-Jüttner virial/kinetic equipartition.
 * @anti-scope Time-stepping bond dynamics live in `src/webgpu/stages/bonds.ts` and are verified in `tests/gpu/bonds.test.ts`.
 * @invariants
 * - WHEN `populate` initializes any neutral scene, THE total lattice + electron charge SHALL equal zero.
 * - WHEN `populate` samples thermal electrons at `T = 5, c = 5`, EVERY electron SHALL satisfy `|v| < c` and match 2D Maxwell-Jüttner virial `0.5 <p . v> == T` and `<K_e> == T (1 + T / (m_e c^2 + T))` within `5%` (killing `PHYS-1A` mutant `A11`).
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0005-valence-bond-slot-grid-and-emergent-holes.md
 */

import { describe, test, expect } from 'vitest';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { updateMaterialSpec, resetMaterialsToDefault } from '../../src/sim/materials.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Rng } from '../../src/sim/rng.js';
import {
  populate,
  vacancySlots,
} from '../../src/sim/bonds.js';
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

  test('64x64 Metal populate at T = 5, c = 5 samples subluminal 2D Maxwell-Jüttner equilibrium', () => {
    const s = createScene(64, 64, 42);
    paintRect(s, 0, 0, 64, 64, MaterialCode.Metal);
    const c = 5;
    const T = 5;
    const me = DEFAULT_WORLD.electronMass;
    const w: WorldSettings = {
      ...DEFAULT_WORLD,
      c,
      surroundingsTemperature: T,
    };

    const { nuclei, electrons } = populate(s, w, new Rng(12345));
    expect(electrons.count).toBe(4096);
    expect(totalCharge(nuclei, electrons)).toBe(0);

    const invC2 = 1 / (c * c);
    let maxSpeed = 0;
    let sumVirial = 0;
    let sumKe = 0;
    for (let i = 0; i < electrons.count; i++) {
      const vx = electrons.vx[i];
      const vy = electrons.vy[i];
      const v2 = vx * vx + vy * vy;
      const speed = Math.sqrt(v2);
      if (speed > maxSpeed) maxSpeed = speed;
      expect(speed).toBeLessThan(c);
      const gamma = 1 / Math.sqrt(1 - v2 * invC2);
      sumVirial += 0.5 * gamma * me * v2;
      sumKe += (gamma * gamma * me * v2) / (gamma + 1);
    }

    expect(maxSpeed).toBeGreaterThan(0);
    expect(maxSpeed).toBeLessThan(c);
    const meanVirial = sumVirial / electrons.count;
    const meanKe = sumKe / electrons.count;
    const expectedKe = T * (1 + T / (me * c * c + T)); // 35 / 6
    expect(Math.abs(meanVirial - T) / T).toBeLessThan(0.05);
    expect(Math.abs(meanKe - expectedKe) / expectedKe).toBeLessThan(0.05);
  });
});
