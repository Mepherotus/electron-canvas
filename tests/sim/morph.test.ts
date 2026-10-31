import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { morphSceneCells } from '../../src/sim/morph.js';

describe('Phase 5E: Surgical Charge-Neutral Cell Morphing (morphSceneCells)', () => {
  it('preserves exterior particle positions/velocities and maintains charge neutrality (totalCharge === 0) when morphing Silicon -> Donor and Silicon -> Acceptor', () => {
    const scene = createScene(36, 20, 42);
    // Left metal lead, silicon bar in middle, right metal lead
    paintRect(scene, 2, 8, 8, 12, MaterialCode.Metal);
    paintRect(scene, 8, 8, 28, 12, MaterialCode.Silicon);
    paintRect(scene, 28, 8, 34, 12, MaterialCode.Metal);

    const engine = new Engine(scene, { ...DEFAULT_WORLD, dampedWall: true });
    // Step a few times so electrons acquire continuous positions and velocities
    for (let s = 0; s < 10; s++) {
      engine.step();
    }

    expect(engine.totalCharge()).toBe(0);

    // Record exterior electrons far outside the patch (e.g., x < 12)
    const exteriorBefore: Array<{ x: number; y: number; vx: number; vy: number; bound: number }> = [];
    for (let k = 0; k < engine.electrons.count; k++) {
      const ex = engine.electrons.x[k];
      const ey = engine.electrons.y[k];
      if (ex < 11) {
        exteriorBefore.push({
          x: ex,
          y: ey,
          vx: engine.electrons.vx[k],
          vy: engine.electrons.vy[k],
          bound: engine.electrons.bound[k],
        });
      }
    }
    expect(exteriorBefore.length).toBeGreaterThan(0);

    // Morph left half of silicon bar [14..20, 8..11] to Acceptor (stride 2)
    // and right half [21..26, 8..11] to Donor (stride 2)
    const res = morphSceneCells(engine, [
      { x0: 14, y0: 8, x1: 20, y1: 11, material: 'acceptor', stride: 2 },
      { x0: 21, y0: 8, x1: 26, y1: 11, material: 'donor', stride: 2 },
    ]);

    expect(res.changedSites.size).toBeGreaterThan(0);
    expect(res.patchSites.size).toBeGreaterThanOrEqual(res.changedSites.size);

    // 1. Sublattice parity check for stride 2
    for (let j = 8; j <= 11; j++) {
      for (let i = 14; i <= 20; i++) {
        const expected =
          i % 2 === 0 && j % 2 === 0 ? MaterialCode.Acceptor : MaterialCode.Silicon;
        expect(siteMaterial(engine.scene, i, j)).toBe(expected);
      }
      for (let i = 21; i <= 26; i++) {
        const expected =
          i % 2 === 0 && j % 2 === 0 ? MaterialCode.Donor : MaterialCode.Silicon;
        expect(siteMaterial(engine.scene, i, j)).toBe(expected);
      }
    }

    // 2. Total charge neutrality preserved (local dampedWall rules produce net charge 0)
    expect(engine.totalCharge()).toBe(0);

    // 3. Integrated charge density across patchSites is strictly zero (and Donor sites start with rho = 0)
    let patchRhoSum = 0;
    for (const sIdx of res.patchSites) {
      patchRhoSum += engine.grid.rho[sIdx];
      if (engine.scene.materials[sIdx] === MaterialCode.Donor) {
        expect(Math.abs(engine.grid.rho[sIdx])).toBeLessThan(1e-6);
      }
    }
    expect(Math.abs(patchRhoSum)).toBeLessThan(1e-6);

    // 4. Exterior electrons at x < 11 preserve exact continuous positions and velocities
    const exteriorAfter: Array<{ x: number; y: number; vx: number; vy: number; bound: number }> = [];
    for (let k = 0; k < engine.electrons.count; k++) {
      const ex = engine.electrons.x[k];
      const ey = engine.electrons.y[k];
      if (ex < 11) {
        exteriorAfter.push({
          x: ex,
          y: ey,
          vx: engine.electrons.vx[k],
          vy: engine.electrons.vy[k],
          bound: engine.electrons.bound[k],
        });
      }
    }
    expect(exteriorAfter.length).toBe(exteriorBefore.length);
    for (let i = 0; i < exteriorBefore.length; i++) {
      expect(exteriorAfter[i].x).toBe(exteriorBefore[i].x);
      expect(exteriorAfter[i].y).toBe(exteriorBefore[i].y);
      expect(exteriorAfter[i].vx).toBe(exteriorBefore[i].vx);
      expect(exteriorAfter[i].vy).toBe(exteriorBefore[i].vy);
      expect(exteriorAfter[i].bound).toBe(exteriorBefore[i].bound);
    }

    // 5. Bond slotOccupant bidirectional consistency holds across all electrons and slots
    for (let k = 0; k < engine.electrons.count; k++) {
      if (engine.electrons.bound[k] === 1) {
        const slot = engine.electrons.slot[k];
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(slot).toBeLessThan(engine.bonds.slotOccupant.length);
        expect(engine.bonds.slotOccupant[slot]).toBe(k);
      }
    }

    // 6. Stepping after morph runs cleanly without NaNs or charge drift
    for (let s = 0; s < 5; s++) {
      engine.step();
    }
    expect(engine.totalCharge()).toBe(0);
  });

  it('returns immediately on no-op patches without modifying particles', () => {
    const scene = createScene(20, 12, 42);
    paintRect(scene, 4, 4, 12, 8, MaterialCode.Silicon);
    const engine = new Engine(scene, { ...DEFAULT_WORLD });
    const prevElectronCount = engine.electrons.count;
    const prevX0 = engine.electrons.x[0];

    const res = morphSceneCells(engine, [
      { x0: 4, y0: 4, x1: 11, y1: 7, material: MaterialCode.Silicon },
    ]);
    expect(res.changedSites.size).toBe(0);
    expect(res.patchSites.size).toBe(0);
    expect(engine.electrons.count).toBe(prevElectronCount);
    expect(engine.electrons.x[0]).toBe(prevX0);
  });
});
