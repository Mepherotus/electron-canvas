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


