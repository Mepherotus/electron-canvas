import { describe, test, expect } from 'vitest';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { FieldGrid } from '../../src/sim/field.js';
import { relaxDirichletPhi } from '../../src/sim/poisson.js';

describe('poisson relaxation (unclamped rho)', () => {
  const w = DEFAULT_WORLD;

  test('relaxDirichletPhi responds linearly to large positive rho beyond +4.0', () => {
    const g1 = new FieldGrid(10, 10, w, 'conducting');
    const g2 = new FieldGrid(10, 10, w, 'conducting');

    const midI = 10;
    const midJ = 10;
    const idx = g1.indexRho(midI, midJ);

    g1.rho[idx] = 4.0;
    g2.rho[idx] = 12.0;

    relaxDirichletPhi(g1, 1, false);
    relaxDirichletPhi(g2, 1, false);

    expect(g1.phi[idx]).toBeGreaterThan(0);
    expect(g2.phi[idx]).toBeGreaterThan(g1.phi[idx]);
    expect(g2.phi[idx] / g1.phi[idx]).toBeCloseTo(3.0, 5);
  });

  test('relaxDirichletPhi responds linearly to large negative rho beyond -4.0', () => {
    const g1 = new FieldGrid(10, 10, w, 'conducting');
    const g2 = new FieldGrid(10, 10, w, 'conducting');

    const midI = 10;
    const midJ = 10;
    const idx = g1.indexRho(midI, midJ);

    g1.rho[idx] = -4.0;
    g2.rho[idx] = -12.0;

    relaxDirichletPhi(g1, 1, false);
    relaxDirichletPhi(g2, 1, false);

    expect(g1.phi[idx]).toBeLessThan(0);
    expect(g2.phi[idx]).toBeLessThan(g1.phi[idx]);
    expect(g2.phi[idx] / g1.phi[idx]).toBeCloseTo(3.0, 5);
  });
});

describe('curl-preserving potential coupling (phiPrev)', () => {
  const w = DEFAULT_WORLD;

  test('preserves > 95% solenoidal circulation when phi is at steady state', () => {
    const grid = new FieldGrid(20, 20, w, 'conducting');
    expect(grid.phiPrev).toBeDefined();
    grid.phi.fill(0);
    grid.phiPrev.fill(0);

    // Create a solenoidal (divergence-free, non-zero curl) loop at interior cell (10, 10)
    const ci = 10;
    const cj = 10;
    grid.ex[grid.indexEx(ci, cj)] = 1.0;
    grid.ey[grid.indexEy(ci + 1, cj)] = 1.0;
    grid.ex[grid.indexEx(ci, cj + 1)] = -1.0;
    grid.ey[grid.indexEy(ci, cj)] = -1.0;

    const initCirculation =
      (grid.ex[grid.indexEx(ci, cj)] +
        grid.ey[grid.indexEy(ci + 1, cj)] -
        grid.ex[grid.indexEx(ci, cj + 1)] -
        grid.ey[grid.indexEy(ci, cj)]) *
      grid.dx;
    expect(initCirculation).toBeCloseTo(4.0 * grid.dx, 10);

    // Call relaxDirichletPhi with coupleE = true
    relaxDirichletPhi(grid, 6, true);

    const postCirculation =
      (grid.ex[grid.indexEx(ci, cj)] +
        grid.ey[grid.indexEy(ci + 1, cj)] -
        grid.ex[grid.indexEx(ci, cj + 1)] -
        grid.ey[grid.indexEy(ci, cj)]) *
      grid.dx;

    // Solenoidal field must retain 100% of its circulation in the interior
    expect(postCirculation / initCirculation).toBeCloseTo(1.00, 4);
  });

  test('transfers 100% of incremental gradient -grad(phi - phiPrev) into Ex and Ey', () => {
    const grid = new FieldGrid(20, 20, w, 'conducting');
    const midI = 10;
    const midJ = 10;
    const idx = grid.indexRho(midI, midJ);
    grid.rho[idx] = 10.0;

    // Run relaxation with coupleE = true, relaxCoupling = 0.02
    relaxDirichletPhi(grid, 6, true, 0.02);

    const stride = grid.nx + 1;
    const rPhi = midJ * stride;
    const rEx = midJ * grid.nx;
    const expectedEx = -(grid.phi[rPhi + midI + 1] - grid.phi[rPhi + midI]) / grid.dx;

    expect(Math.abs(expectedEx)).toBeGreaterThan(0.01);
    // Since Ex and phiPrev were initially 0, Ex must receive 100% of the incremental gradient
    expect(grid.ex[rEx + midI]).toBeCloseTo(expectedEx, 6);

    const rEy = midJ * stride;
    const rPhiNext = (midJ + 1) * stride;
    const expectedEy = -(grid.phi[rPhiNext + midI] - grid.phi[rPhi + midI]) / grid.dx;
    expect(Math.abs(expectedEy)).toBeGreaterThan(0.01);
    expect(grid.ey[rEy + midI]).toBeCloseTo(expectedEy, 6);
  });
});

describe('4-color 9-point isotropic Mehrstellen stencil', () => {
  const w = DEFAULT_WORLD;

  test('couples axial (weight 4/20) and diagonal (weight 1/20) neighbors isotropically in 1 sweep', () => {
    const gAxial = new FieldGrid(10, 10, w, 'conducting');
    const gDiag = new FieldGrid(10, 10, w, 'conducting');

    // Pin an electrode node at (6, 6) -> color = 0 (updated after color 1 and 2)
    // Wait: node (5, 6) has color 1, node (5, 5) has color 3.
    // If we pin node (6, 6) as electrode 1 with V = 20.0:
    // Its axial neighbor (6, 5) has color = (6 & 1) | ((5 & 1) << 1) = 2.
    // Its diagonal neighbor (5, 5) has color = (5 & 1) | ((5 & 1) << 1) = 3.
    // Wait: in colorOrder [1, 2, 0, 3], color 2 updates before color 3, so when color 3 updates (5, 5), (6, 5) and (5, 6) already updated!
    // To test pure single-update weights before neighbor propagation, check color 1 node (5, 6) adjacent to pinned electrode!
    // Pinned electrode at (6, 6) (axial neighbor of (5, 6)) vs pinned electrode at (6, 7) (diagonal neighbor of (5, 6)):
    // Since color 1 runs FIRST in [1, 2, 0, 3], when (5, 6) updates in color 1, all other non-electrode neighbors are still 0!
    const pinAxialIdx = gAxial.indexRho(6, 6);
    gAxial.nodeElectrodeId[pinAxialIdx] = 1;
    gAxial.electrodeVoltages[1] = 20.0;

    const pinDiagIdx = gDiag.indexRho(6, 7);
    gDiag.nodeElectrodeId[pinDiagIdx] = 1;
    gDiag.electrodeVoltages[1] = 20.0;

    relaxDirichletPhi(gAxial, 1, false);
    relaxDirichletPhi(gDiag, 1, false);

    const targetIdx = gAxial.indexRho(5, 6); // color = 1 (first sub-pass)
    // Axial neighbor (6, 6) at 20.0 contributes 4 * 20.0 / 20.0 = 4.0
    expect(gAxial.phi[targetIdx]).toBeCloseTo(4.0, 10);
    // Diagonal neighbor (6, 7) at 20.0 contributes 1 * 20.0 / 20.0 = 1.0
    expect(gDiag.phi[targetIdx]).toBeCloseTo(1.0, 10);
    expect(gAxial.phi[targetIdx] / gDiag.phi[targetIdx]).toBeCloseTo(4.0, 10);
  });

  test('relaxes point charge density rho with 6 * dx^2 * rho / (20 * eps0) scaling on first sub-pass', () => {
    const g = new FieldGrid(10, 10, w, 'conducting');
    // Node (5, 6) has color = 1 (first sub-pass in [1, 2, 0, 3])
    const idx = g.indexRho(5, 6);
    g.rho[idx] = 10.0;

    relaxDirichletPhi(g, 1, false);

    const expected = (6.0 * g.dx * g.dx * 10.0) / (20.0 * g.eps0);
    expect(g.phi[idx]).toBeCloseTo(expected, 10);
  });

  test('pins electrode nodes on outer boundary while resetting non-electrode outer boundary nodes to 0', () => {
    const g = new FieldGrid(8, 8, w, 'conducting');
    const pinBoundaryIdx = g.indexRho(0, 4);
    const unpinnedBoundaryIdx = g.indexRho(0, 5);

    g.nodeElectrodeId[pinBoundaryIdx] = 1;
    g.electrodeVoltages[1] = 12.5;
    g.phi[unpinnedBoundaryIdx] = 9.0;

    relaxDirichletPhi(g, 1, false);

    expect(g.phi[pinBoundaryIdx]).toBeCloseTo(12.5, 10);
    expect(g.phi[unpinnedBoundaryIdx]).toBe(0);
  });
});



