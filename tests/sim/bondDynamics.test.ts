import { describe, test, expect } from 'vitest';
import {
  createScene,
  paintRect,
  MaterialCode,
  effectiveOffset,
} from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Electrons, Nuclei } from '../../src/sim/particles.js';
import { buildBondTopology, slotAnchor } from '../../src/sim/bonds.js';
import { applyFreeing } from '../../src/sim/bondDynamics.js';

describe('First-principles semiconductor-conductor interface kinetic release', () => {
  test('dampedWall interface release: coordinate continuity, band-offset kinetic energy, and reaction impulse', () => {
    const w: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5, // triggers dampedWall (coreRadius > 0.3001)
      electronMass: 1.0,
      nucleusMass: 100.0,
    };
    const scene = createScene(4, 4, 1);
    paintRect(scene, 1, 1, 2, 2, MaterialCode.Silicon);
    paintRect(scene, 2, 1, 3, 2, MaterialCode.Metal);

    const nuclei = new Nuclei(1);
    nuclei.add(1, 1, 1, w.nucleusMass, 4);
    nuclei.vx[0] = 0;
    nuclei.vy[0] = 0;

    const bonds = buildBondTopology(scene, nuclei, w);
    const electrons = new Electrons(1);
    const anc = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, 0, anc);

    // Displace electron towards metal at (2, 1) along +x by 0.1 (dx = 0.1 > 0.08)
    const initialX = anc.x + 0.1;
    const initialY = anc.y;
    electrons.add(initialX, initialY, 0.0, 0.0);
    electrons.bound[0] = 1;
    electrons.slot[0] = 0;
    bonds.slotOccupant[0] = 0;

    const deltaPhi =
      effectiveOffset(scene, MaterialCode.Silicon) -
      effectiveOffset(scene, MaterialCode.Metal);
    expect(deltaPhi).toBe(1.0);

    const freed = applyFreeing(bonds, electrons, nuclei, scene, w);
    expect(freed).toBe(1);
    expect(electrons.bound[0]).toBe(0);
    expect(electrons.slot[0]).toBe(-1);
    expect(bonds.slotOccupant[0]).toBe(-1);

    // 1. Exact coordinate continuity: no snapping
    expect(electrons.x[0]).toBe(initialX);
    expect(electrons.y[0]).toBe(initialY);

    // 2. Electron kinetic energy gain corresponds to band-offset potential energy: Delta E_kin ≈ Delta Phi
    const eKinGain =
      0.5 * w.electronMass * (electrons.vx[0] ** 2 + electrons.vy[0] ** 2);
    expect(eKinGain).toBeCloseTo(deltaPhi, 6);

    // 3. Reaction impulse on host nucleus: Delta p_nuc = -m_e * Delta v_e
    const deltaPeX = w.electronMass * electrons.vx[0];
    const deltaPeY = w.electronMass * electrons.vy[0];
    const deltaPnucX = nuclei.mass[0] * nuclei.vx[0];
    const deltaPnucY = nuclei.mass[0] * nuclei.vy[0];

    expect(deltaPnucX + deltaPeX).toBeCloseTo(0, 10);
    expect(deltaPnucY + deltaPeY).toBeCloseTo(0, 10);
  });

  test('legacy non-dampedWall interface release: coordinate continuity and band-offset impulse (no snapping to condI + 0.5)', () => {
    const w: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.3, // non-dampedWall
      electronMass: 1.0,
      nucleusMass: 80.0,
    };
    const scene = createScene(4, 4, 1);
    paintRect(scene, 1, 1, 2, 2, MaterialCode.Acceptor);
    paintRect(scene, 2, 1, 3, 2, MaterialCode.Metal);

    const nuclei = new Nuclei(1);
    nuclei.add(1, 1, 1, w.nucleusMass, 4);
    nuclei.vx[0] = 0;
    nuclei.vy[0] = 0;

    const bonds = buildBondTopology(scene, nuclei, w);
    const electrons = new Electrons(1);
    const anc = { x: 0, y: 0, vx: 0, vy: 0 };
    slotAnchor(bonds, nuclei, 0, anc);

    // Spot anchor for dir 0 (+x).
    // Displace electron towards metal at (2, 1) along +x by 0.15 (dx = 0.15 > 0.12)
    const initialX = anc.x + 0.15;
    const initialY = anc.y;
    electrons.add(initialX, initialY, 0.0, 0.0);
    electrons.bound[0] = 1;
    electrons.slot[0] = 0;
    bonds.slotOccupant[0] = 0;

    const deltaPhi =
      effectiveOffset(scene, MaterialCode.Acceptor) -
      effectiveOffset(scene, MaterialCode.Metal);
    expect(deltaPhi).toBe(1.0);

    const freed = applyFreeing(bonds, electrons, nuclei, scene, w);
    expect(freed).toBe(1);
    expect(electrons.bound[0]).toBe(0);
    expect(electrons.slot[0]).toBe(-1);
    expect(bonds.slotOccupant[0]).toBe(-1);

    // 1. Exact coordinate continuity: no snapping to condI + 0.5 = 2.5
    expect(electrons.x[0]).toBe(initialX);
    expect(electrons.y[0]).toBe(initialY);

    // 2. Kinetic energy corresponds to band offset
    const eKinGain =
      0.5 * w.electronMass * (electrons.vx[0] ** 2 + electrons.vy[0] ** 2);
    expect(eKinGain).toBeCloseTo(deltaPhi, 6);

    // 3. Reaction impulse on host nucleus
    const deltaPeX = w.electronMass * electrons.vx[0];
    const deltaPeY = w.electronMass * electrons.vy[0];
    const deltaPnucX = nuclei.mass[0] * nuclei.vx[0];
    const deltaPnucY = nuclei.mass[0] * nuclei.vy[0];

    expect(deltaPnucX + deltaPeX).toBeCloseTo(0, 10);
    expect(deltaPnucY + deltaPeY).toBeCloseTo(0, 10);
  });
});
