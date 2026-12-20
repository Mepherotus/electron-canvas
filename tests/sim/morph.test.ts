/**
 * @module tests/sim/morph.test.ts — Unit tests for surgical charge-neutral cell morphing (`morphSceneCells`) and live-morph Gauss/curl/Bz reconciliation.
 * @scope Verifies exterior particle `(x, y, vx, vy)` preservation, sublattice dopant parity, net charge neutrality, no-op early return, and `solvePoissonDelta` Gauss continuity with invariant solenoidal `E_rot`, curl-free `E` increment, and `Bz`.
 * @anti-scope Must never run GPU stepping or depend on lesson presets.
 * @invariants
 * - WHEN `morphSceneCells` applies a patch THE morph test SHALL assert `gaussError(state.grid) < 1e-8`, `|deltaCurl| < 1e-12`, and zero `Bz` delta after displacing a Metal electron across the patch boundary and seeding nonzero solenoidal `E_rot`.
 * @see ../../src/sim/morph.ts
 * @see ../../src/sim/poisson.ts
 */
import { describe, it, expect } from 'vitest';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { morphSceneCells } from '../../src/sim/morph.js';
import { gaussError } from '../../src/sim/poisson.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { totalCharge } from './helpers.js';

function maxCurlMagnitude(
  ex: Float64Array,
  ey: Float64Array,
  nx: number,
  ny: number,
  dx: number,
): number {
  const strideEy = nx + 1;
  let maxCurl = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const dEyDx = (ey[j * strideEy + i + 1]! - ey[j * strideEy + i]!) / dx;
      const dExDy = (ex[(j + 1) * nx + i]! - ex[j * nx + i]!) / dx;
      const curl = dEyDx - dExDy;
      if (Math.abs(curl) > maxCurl) maxCurl = Math.abs(curl);
    }
  }
  return maxCurl;
}

describe('Phase 5E: Surgical Charge-Neutral Cell Morphing (morphSceneCells)', () => {
  it('preserves exterior particle positions/velocities and maintains charge neutrality (totalCharge === 0) when morphing Silicon -> Donor and Silicon -> Acceptor', () => {
    const scene = createScene(36, 20, 42);
    // Left metal lead, silicon bar in middle, right metal lead
    paintRect(scene, 2, 8, 8, 12, MaterialCode.Metal);
    paintRect(scene, 8, 8, 28, 12, MaterialCode.Silicon);
    paintRect(scene, 28, 8, 34, 12, MaterialCode.Metal);

    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });

    expect(totalCharge(state.nuclei, state.electrons)).toBe(0);

    // Record exterior electrons far outside the patch (e.g., x < 12)
    const exteriorBefore: Array<{ x: number; y: number; vx: number; vy: number; bound: number }> = [];
    for (let k = 0; k < state.electrons.count; k++) {
      const ex = state.electrons.x[k];
      const ey = state.electrons.y[k];
      if (ex < 11) {
        exteriorBefore.push({
          x: ex,
          y: ey,
          vx: state.electrons.vx[k],
          vy: state.electrons.vy[k],
          bound: state.electrons.bound[k],
        });
      }
    }
    expect(exteriorBefore.length).toBeGreaterThan(0);

    // Morph left half of silicon bar [14..20, 8..11] to Acceptor (stride 2)
    // and right half [21..26, 8..11] to Donor (stride 2)
    const res = morphSceneCells(state, [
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
        expect(siteMaterial(state.scene, i, j)).toBe(expected);
      }
      for (let i = 21; i <= 26; i++) {
        const expected =
          i % 2 === 0 && j % 2 === 0 ? MaterialCode.Donor : MaterialCode.Silicon;
        expect(siteMaterial(state.scene, i, j)).toBe(expected);
      }
    }

    // 2. Total charge neutrality preserved (local dampedWall rules produce net charge 0)
    expect(totalCharge(state.nuclei, state.electrons)).toBe(0);

    // 3. Integrated charge density across patchSites is strictly zero (and Donor sites start with rho = 0)
    let patchRhoSum = 0;
    for (const sIdx of res.patchSites) {
      patchRhoSum += state.grid.rho[sIdx];
      if (state.scene.materials[sIdx] === MaterialCode.Donor) {
        expect(Math.abs(state.grid.rho[sIdx])).toBeLessThan(1e-6);
      }
    }
    expect(Math.abs(patchRhoSum)).toBeLessThan(1e-6);

    // 4. Exterior electrons at x < 11 preserve exact continuous positions and velocities
    const exteriorAfter: Array<{ x: number; y: number; vx: number; vy: number; bound: number }> = [];
    for (let k = 0; k < state.electrons.count; k++) {
      const ex = state.electrons.x[k];
      const ey = state.electrons.y[k];
      if (ex < 11) {
        exteriorAfter.push({
          x: ex,
          y: ey,
          vx: state.electrons.vx[k],
          vy: state.electrons.vy[k],
          bound: state.electrons.bound[k],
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
    for (let k = 0; k < state.electrons.count; k++) {
      if (state.electrons.bound[k] === 1) {
        const slot = state.electrons.slot[k];
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(slot).toBeLessThan(state.bonds.slotOccupant.length);
        expect(state.bonds.slotOccupant[slot]).toBe(k);
      }
    }
  });

  it('reconciles live-morph Gauss error while preserving solenoidal E_rot, curl-free E increment, and Bz', () => {
    const scene = createScene(24, 16, 7);
    paintRect(scene, 2, 2, 22, 14, MaterialCode.Metal);
    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });
    const grid = state.grid;
    const nx = grid.nx;
    const ny = grid.ny;
    const dx = grid.dx;

    // Seed a nonzero divergence-free solenoidal E_rot perturbation and nonzero Bz.
    const a = 1 / 256;
    for (let j = 0; j <= ny; j++) {
      const f = a * (j - ny / 2);
      for (let i = 0; i < nx; i++) {
        grid.ex[grid.indexEx(i, j)] += f;
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i <= nx; i++) {
        grid.ey[grid.indexEy(i, j)] += -a * (i - nx / 2);
      }
    }
    for (let idx = 0; idx < grid.bz.length; idx++) {
      grid.bz[idx] += 0.375;
    }

    // Displace a Metal free electron from inside the patch to outside across the boundary.
    let displaced = false;
    for (let e = 0; e < state.electrons.count; e++) {
      if (state.electrons.bound[e] !== ElectronBoundState.Free) continue;
      const ex0 = state.electrons.x[e]!;
      const ey0 = state.electrons.y[e]!;
      const ci = Math.floor(ex0);
      const cj = Math.floor(ey0);
      if (ci >= 4 && ci <= 11 && cj >= 4 && cj <= 7) {
        state.electrons.x[e] = 16.5;
        state.electrons.y[e] = 6.5;
        displaced = true;
        break;
      }
    }
    expect(displaced).toBe(true);

    const gaussBefore = gaussError(grid);
    const curlBefore = maxCurlMagnitude(grid.ex, grid.ey, nx, ny, dx);
    const bzBefore = grid.bz.slice();
    expect(curlBefore).toBeGreaterThan(0);

    const res = morphSceneCells(state, [
      { x0: 4, y0: 4, x1: 11, y1: 7, material: 'insulator' },
    ]);
    expect(res.changedSites.size).toBeGreaterThan(0);

    expect(gaussError(grid)).toBeLessThan(1e-8);
    const curlAfter = maxCurlMagnitude(grid.ex, grid.ey, nx, ny, dx);
    expect(Math.abs(curlAfter - curlBefore)).toBeLessThan(1e-12);
    expect(Math.abs(gaussError(grid) - gaussBefore)).toBeLessThan(1e-8);
    for (let idx = 0; idx < grid.bz.length; idx++) {
      expect(grid.bz[idx] - bzBefore[idx]).toBe(0);
    }
  });

  it('returns immediately on no-op patches without modifying particles', () => {
    const scene = createScene(20, 12, 42);
    paintRect(scene, 4, 4, 12, 8, MaterialCode.Silicon);
    const state = buildSimState(scene, { ...DEFAULT_WORLD });
    const prevElectronCount = state.electrons.count;
    const prevX0 = state.electrons.x[0];

    const res = morphSceneCells(state, [
      { x0: 4, y0: 4, x1: 11, y1: 7, material: MaterialCode.Silicon },
    ]);
    expect(res.changedSites.size).toBe(0);
    expect(res.patchSites.size).toBe(0);
    expect(state.electrons.count).toBe(prevElectronCount);
    expect(state.electrons.x[0]).toBe(prevX0);
  });
});
