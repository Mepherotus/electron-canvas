import { describe, test, expect } from 'vitest';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { SetupGrid } from '../../src/sim/setupGrid.js';
import { depositCharge } from '../../src/sim/deposit.js';
import { solvePoissonInit, gaussError } from '../../src/sim/poisson.js';

describe('Charge-conserving deposition and Poisson solver', () => {
  test('Poisson init satisfies Gauss and 2D falloff', () => {
    const g = new SetupGrid(40, 40, DEFAULT_WORLD, 'absorbing');
    depositCharge(g, 20, 20, 1);
    solvePoissonInit(g);
    expect(gaussError(g)).toBeLessThan(1e-6);
    for (const r of [3, 4, 5]) {
      const out = { x: 0, y: 0 };
      g.sampleE(20 + r, 20, out);
      expect(Math.abs(out.x * 2 * Math.PI * r - 1)).toBeLessThan(0.1); // within 10% of 1/(2πr)
    }
  });

  test('depositCharge conserves total charge', () => {
    const g = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    depositCharge(g, 3.7, 4.2, 2.5);
    let totalQ = 0;
    const cellArea = g.dx * g.dx;
    for (let i = 0; i < g.rho.length; i++) {
      totalQ += g.rho[i] * cellArea;
    }
    expect(totalQ).toBeCloseTo(2.5, 12);
  });

  test('solvePoissonInit on neutral grid leaves zero E', () => {
    const g = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    const res = solvePoissonInit(g);
    expect(res.iterations).toBe(0);
    expect(res.residual).toBe(0);
    expect(g.ex.every((v) => v === 0)).toBe(true);
    expect(g.ey.every((v) => v === 0)).toBe(true);
    expect(gaussError(g)).toBe(0);
  });
});
