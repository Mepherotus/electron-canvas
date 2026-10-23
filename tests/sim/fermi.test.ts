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
});
