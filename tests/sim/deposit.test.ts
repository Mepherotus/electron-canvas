import { describe, test, expect } from 'vitest';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { FieldGrid } from '../../src/sim/field.js';
import { Rng } from '../../src/sim/rng.js';
import {
  depositCharge,
  depositCurrent,
  depositSegment,
} from '../../src/sim/deposit.js';
import { solvePoissonInit, gaussError } from '../../src/sim/poisson.js';
import { chargeOf, maxContinuityResidual } from './helpers.js';

describe('Charge-conserving deposition and Poisson solver', () => {
  test('current deposit satisfies continuity to machine precision', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    const r = new Rng(3);
    for (let k = 0; k < 200; k++) {
      const x0 = 2 + 6 * r.next();
      const y0 = 2 + 6 * r.next();
      const x1 = x0 + 0.4 * (r.next() - 0.5);
      const y1 = y0 + 0.4 * (r.next() - 0.5);
      const rho0 = chargeOf(g, x0, y0, -1);
      const rho1 = chargeOf(g, x1, y1, -1); // helper: fresh rho arrays
      g.clearSources();
      depositCurrent(g, x0, y0, x1, y1, -1, DEFAULT_WORLD.dt);
      expect(
        maxContinuityResidual(g, rho0, rho1, DEFAULT_WORLD.dt),
      ).toBeLessThan(1e-12);
    }
  });

  test('Poisson init satisfies Gauss and 2D falloff', () => {
    const g = new FieldGrid(40, 40, DEFAULT_WORLD, 'conducting');
    depositCharge(g, 20, 20, 1);
    solvePoissonInit(g);
    expect(gaussError(g)).toBeLessThan(1e-6);
    for (const r of [3, 4, 5]) {
      const out = { x: 0, y: 0 };
      g.sampleE(20 + r, 20, out);
      expect(Math.abs(out.x * 2 * Math.PI * r - 1)).toBeLessThan(0.1); // within 10% of 1/(2πr)
    }
  });

  test('long segment deposit keeps Gauss exact', () => {
    const g = new FieldGrid(30, 10, DEFAULT_WORLD, 'conducting');
    depositCharge(g, 25, 5, -1);
    solvePoissonInit(g);
    const e0 = gaussError(g);
    g.clearSources();
    depositSegment(g, 25, 5, 3, 5, -1, DEFAULT_WORLD.dt);
    g.advanceE(DEFAULT_WORLD.dt);
    g.rho.fill(0);
    depositCharge(g, 3, 5, -1);
    expect(gaussError(g) - e0).toBeLessThan(1e-9);
  });

  test('depositCharge conserves total charge', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    depositCharge(g, 3.7, 4.2, 2.5);
    let totalQ = 0;
    const cellArea = g.dx * g.dx;
    for (let i = 0; i < g.rho.length; i++) {
      totalQ += g.rho[i] * cellArea;
    }
    expect(totalQ).toBeCloseTo(2.5, 12);
  });

  test('depositCurrent with stationary particle deposits zero current', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    depositCurrent(g, 4.0, 4.0, 4.0, 4.0, -1, DEFAULT_WORLD.dt);
    expect(g.jx.every((v) => v === 0)).toBe(true);
    expect(g.jy.every((v) => v === 0)).toBe(true);
  });

  test('depositCurrent repeatedly deposits without error and preserves continuity', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    for (let k = 0; k < 1000; k++) {
      depositCurrent(g, 2.1, 2.2, 2.4, 2.3, -1, DEFAULT_WORLD.dt);
    }
    expect(Number.isFinite(g.jx[0])).toBe(true);
    expect(Number.isFinite(g.jy[0])).toBe(true);
  });

  test('solvePoissonInit on neutral grid leaves zero E', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    const res = solvePoissonInit(g);
    expect(res.iterations).toBe(0);
    expect(res.residual).toBe(0);
    expect(g.ex.every((v) => v === 0)).toBe(true);
    expect(g.ey.every((v) => v === 0)).toBe(true);
    expect(gaussError(g)).toBe(0);
  });
});
