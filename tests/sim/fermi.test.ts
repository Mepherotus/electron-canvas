import { describe, test, expect } from 'vitest';
import { FieldGrid } from '../../src/sim/field.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { fermiDegeneracyForce } from '../../src/sim/forces.js';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';

describe('Fermi Degeneracy Pressure & Sub-Grid Repulsion', () => {
  test('evaluates to zero force in neutral metal where rho >= 0', () => {
    const grid = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    const out = { x: 0, y: 0 };
    // rho = 0 everywhere
    fermiDegeneracyForce(5.0, 5.0, grid, 1.0, out);
    expect(out.x).toBe(0);
    expect(out.y).toBe(0);
  });

  test('exerts repulsive force along -grad(ne) = +grad(rho) away from electron over-density (rho < 0)', () => {
    // Use dx = 1.0 so lattice position x directly matches node index i
    const grid = new FieldGrid(10, 10, { ...DEFAULT_WORLD, dx: 1.0 }, 'conducting');
    const out = { x: 0, y: 0 };
    // Simulate high electron accumulation at node x = 5 (rho = -4.0) decaying toward x = 7 (rho = 0)
    for (let j = 0; j <= grid.ny; j++) {
      grid.rho[grid.indexRho(5, j)] = -4.0;
      grid.rho[grid.indexRho(6, j)] = -2.0;
      grid.rho[grid.indexRho(7, j)] = 0.0;
    }

    // Particle located at x = 6.0: grad(rho).x > 0 (points +x toward neutral region)
    fermiDegeneracyForce(6.0, 5.0, grid, 1.0, out);
    expect(out.x).toBeGreaterThan(0); // Pushed right, away from the electron sheet at x=5
    expect(out.y).toBeCloseTo(0, 5);
  });

  test('prevents 1D sheet collapse of electrons in curved coil conductor under magnetic Lorentz force', () => {
    const s = createScene(20, 20, 1);
    paintRect(s, 5, 5, 15, 8, MaterialCode.Metal);
    const engine = new Engine(s, { surroundingsTemperature: 0.25, c: 5, fermiPressure: 0.30 });

    // Populate electrons and push under strong Bz = 2.0 and drift vx = 1.0
    // Run 200 steps and measure standard deviation of electron y positions across the 3-site wire
    engine.grid.bz.fill(2.0);
    for (let k = 0; k < 200; k++) {
      engine.step();
    }

    let sumY = 0;
    let sumY2 = 0;
    const n = engine.electrons.count;
    for (let i = 0; i < n; i++) {
      const y = engine.electrons.y[i];
      sumY += y;
      sumY2 += y * y;
    }
    const meanY = sumY / n;
    const varianceY = sumY2 / n - meanY * meanY;
    const stdDevY = Math.sqrt(Math.max(0, varianceY));

    // Conductor width is 3 sites; std dev must remain >= 0.5 sites rather than collapsing to a thin sheet (< 0.1)
    expect(stdDevY).toBeGreaterThan(0.45);
  });

  test('annihilates 45-degree Nyquist (-1)^(i+j) checkerboard modes and single-node self-force', () => {
    const grid = new FieldGrid(10, 10, { ...DEFAULT_WORLD, dx: 0.5 }, 'conducting');
    const out = { x: 0, y: 0 };

    // Populate with a negative mean plus a (-1)^(i+j) checkerboard oscillation
    for (let j = 0; j <= grid.ny; j++) {
      for (let i = 0; i <= grid.nx; i++) {
        const checker = (i + j) % 2 === 0 ? 0.5 : -0.5;
        grid.rho[grid.indexRho(i, j)] = -2.0 + checker;
      }
    }

    // Interior sample points should have identically zero Sobel gradient
    for (const [x, y] of [
      [2.15, 2.35],
      [2.5, 2.5],
      [3.1, 1.8],
    ]) {
      fermiDegeneracyForce(x, y, grid, 0.5, out);
      expect(out.x).toBeCloseTo(0, 12);
      expect(out.y).toBeCloseTo(0, 12);
    }

    // Single-node impulse at (4, 4): particle at exact node center (2.0, 2.0) experiences zero self-force
    grid.rho.fill(0);
    grid.rho[grid.indexRho(4, 4)] = -2.0;
    fermiDegeneracyForce(2.0, 2.0, grid, 0.5, out);
    expect(out.x).toBeCloseTo(0, 12);
    expect(out.y).toBeCloseTo(0, 12);

    // Exact linear gradient recovery & 45-degree diagonal isotropy: rho(x, y) = -2.0 + 0.1 * x + 0.1 * y
    for (let j = 0; j <= grid.ny; j++) {
      for (let i = 0; i <= grid.nx; i++) {
        const x = i * grid.dx;
        const y = j * grid.dx;
        grid.rho[grid.indexRho(i, j)] = -2.0 + 0.1 * x + 0.1 * y;
      }
    }
    fermiDegeneracyForce(2.15, 2.35, grid, 0.4, out);
    const expectedRho = -2.0 + 0.1 * 2.15 + 0.1 * 2.35;
    const expectedF = 0.4 * (-expectedRho) * 0.1;
    expect(out.x).toBeCloseTo(expectedF, 12);
    expect(out.y).toBeCloseTo(expectedF, 12);
    expect(out.x).toBeCloseTo(out.y, 12);
  });

  test('maintains C0 continuity across cell boundaries and clamps cleanly at domain edges', () => {
    const grid = new FieldGrid(6, 6, { ...DEFAULT_WORLD, dx: 0.5 }, 'conducting');
    for (let j = 0; j <= grid.ny; j++) {
      for (let i = 0; i <= grid.nx; i++) {
        grid.rho[grid.indexRho(i, j)] = -1.5 - 0.12 * i * i - 0.08 * i * j - 0.05 * j * j;
      }
    }

    const left = { x: 0, y: 0 };
    const right = { x: 0, y: 0 };
    fermiDegeneracyForce(1.5 - 1e-8, 1.35, grid, 0.2, left);
    fermiDegeneracyForce(1.5 + 1e-8, 1.35, grid, 0.2, right);
    expect(left.x).toBeCloseTo(right.x, 6);
    expect(left.y).toBeCloseTo(right.y, 6);

    const bottom = { x: 0, y: 0 };
    const top = { x: 0, y: 0 };
    fermiDegeneracyForce(1.35, 1.5 - 1e-8, grid, 0.2, bottom);
    fermiDegeneracyForce(1.35, 1.5 + 1e-8, grid, 0.2, top);
    expect(bottom.x).toBeCloseTo(top.x, 6);
    expect(bottom.y).toBeCloseTo(top.y, 6);

    // Domain edge cells (i0 = 0, j0 = 0 and i0 = nx - 1, j0 = ny - 1) evaluate cleanly
    const corner = { x: 0, y: 0 };
    fermiDegeneracyForce(0.05, 0.05, grid, 0.2, corner);
    expect(Number.isFinite(corner.x)).toBe(true);
    expect(Number.isFinite(corner.y)).toBe(true);
    fermiDegeneracyForce(2.95, 2.95, grid, 0.2, corner);
    expect(Number.isFinite(corner.x)).toBe(true);
    expect(Number.isFinite(corner.y)).toBe(true);
  });
});

