import { describe, test, expect } from 'vitest';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { FieldGrid } from '../../src/sim/field.js';
import {
  seedGaussianPulseTravellingPlusX,
  peakEyX,
  fillLinear,
} from './helpers.js';

describe('FieldGrid (Yee FDTD)', () => {
  const w = DEFAULT_WORLD;

  test('pulse travels at c', () => {
    const g = new FieldGrid(200, 20, w, 'absorbing');
    seedGaussianPulseTravellingPlusX(g, /*x0*/ 20, /*width*/ 2); // test helper: Ey and Bz = Ey/c, in phase
    const steps = 400;
    for (let n = 0; n < steps; n++) {
      g.advanceB(w.dt / 2);
      g.advanceE(w.dt);
      g.advanceB(w.dt / 2);
    }
    expect(Math.abs(peakEyX(g) - (20 + w.c * steps * w.dt))).toBeLessThan(1); // peak at 120 ± 1 lattice units
  });

  test('absorbing boundary reflects < 5% of energy', () => {
    const g = new FieldGrid(60, 20, w, 'absorbing');
    seedGaussianPulseTravellingPlusX(g, 30, 2);
    const e0 = g.energy();
    for (let n = 0; n < 600; n++) {
      g.advanceB(w.dt / 2);
      g.advanceE(w.dt);
      g.advanceB(w.dt / 2);
    }
    expect(g.energy() / e0).toBeLessThan(0.05);
  });

  test('conducting box conserves energy', () => {
    const g = new FieldGrid(20, 20, w, 'conducting');
    seedGaussianPulseTravellingPlusX(g, 10, 2);
    const e0 = g.energy();
    for (let n = 0; n < 500; n++) {
      g.advanceB(w.dt / 2);
      g.advanceE(w.dt);
      g.advanceB(w.dt / 2);
    }
    expect(Math.abs(g.energy() / e0 - 1)).toBeLessThan(1e-3);
  });

  test('sampleE is exact for a linear field', () => {
    const g = new FieldGrid(10, 10, w, 'conducting');
    fillLinear(g, (x, y) => 0.3 * x - 0.1 * y, (x, y) => 0.2 * y);
    const out = { x: 0, y: 0 };
    g.sampleE(3.3, 4.7, out);
    expect(out.x).toBeCloseTo(0.3 * 3.3 - 0.1 * 4.7, 12);
    expect(out.y).toBeCloseTo(0.2 * 4.7, 12);
  });

  test('sampleB is exact for a linear magnetic field', () => {
    const g = new FieldGrid(10, 10, w, 'conducting');
    for (let j = 0; j < g.ny; j++) {
      const y = (j + 0.5) * g.dx;
      for (let i = 0; i < g.nx; i++) {
        const x = (i + 0.5) * g.dx;
        g.bz[g.indexBz(i, j)] = 0.5 * x - 0.2 * y + 1.1;
      }
    }
    const b = g.sampleB(2.4, 3.8);
    expect(b).toBeCloseTo(0.5 * 2.4 - 0.2 * 3.8 + 1.1, 12);
  });

  test('clearSources zeroes out jx and jy', () => {
    const g = new FieldGrid(10, 10, w, 'conducting');
    g.jx.fill(1.5);
    g.jy.fill(-2.0);
    g.clearSources();
    expect(g.jx.every((v) => v === 0)).toBe(true);
    expect(g.jy.every((v) => v === 0)).toBe(true);
  });

  test('initial dimensions and array sizes match Yee staggering', () => {
    const g = new FieldGrid(20, 10, w, 'absorbing');
    expect(g.nx).toBe(40);
    expect(g.ny).toBe(20);
    expect(g.dx).toBe(0.5);
    expect(g.c).toBe(10);
    expect(g.eps0).toBe(1);
    expect(g.ex.length).toBe(40 * 21);
    expect(g.ey.length).toBe(41 * 20);
    expect(g.bz.length).toBe(40 * 20);
    expect(g.jx.length).toBe(40 * 21);
    expect(g.jy.length).toBe(41 * 20);
    expect(g.rho.length).toBe(41 * 21);
  });

  test('absorbing boundary reflects < 5% of energy for y-propagating pulse', () => {
    const g = new FieldGrid(20, 60, w, 'absorbing');
    // Seed pulse travelling in +y direction: Ex(y) and Bz = -Ex / c
    const y0 = 30;
    const width = 2;
    const invWidthSq = 1 / (width * width);
    const invC = 1 / g.c;
    for (let j = 0; j <= g.ny; j++) {
      const y = j * g.dx;
      const dy = y - y0;
      const val = Math.exp(-dy * dy * invWidthSq);
      const row = j * g.nx;
      for (let i = 0; i < g.nx; i++) {
        g.ex[row + i] = val;
      }
    }
    for (let j = 0; j < g.ny; j++) {
      const y = (j + 0.5) * g.dx;
      const dy = y - y0;
      const val = -invC * Math.exp(-dy * dy * invWidthSq);
      const row = j * g.nx;
      for (let i = 0; i < g.nx; i++) {
        g.bz[row + i] = val;
      }
    }

    const e0 = g.energy();
    for (let n = 0; n < 600; n++) {
      g.advanceB(w.dt / 2);
      g.advanceE(w.dt);
      g.advanceB(w.dt / 2);
    }
    expect(g.energy() / e0).toBeLessThan(0.05);
  });

  test('advanceE responds to current density J', () => {
    const g = new FieldGrid(10, 10, w, 'conducting');
    const midI = 5;
    const midJ = 5;
    g.jx[g.indexEx(midI, midJ)] = 4.0;
    g.jy[g.indexEy(midI, midJ)] = -2.0;

    g.advanceE(w.dt);

    // With zero initial B, dEx/dt = -Jx / eps0 => Ex = -dt * Jx / eps0
    const expectedEx = (-w.dt * 4.0) / g.eps0;
    const expectedEy = (-w.dt * -2.0) / g.eps0;
    expect(g.ex[g.indexEx(midI, midJ)]).toBeCloseTo(expectedEx, 12);
    expect(g.ey[g.indexEy(midI, midJ)]).toBeCloseTo(expectedEy, 12);
  });

  test('advanceB zeroes electrode Bz when sponge=true and preserves Bz when sponge=false or outside electrodes', () => {
    const g = new FieldGrid(10, 10, w, 'absorbing');
    const electrodes = new Int32Array(10 * 10);
    electrodes[5 * 10 + 5] = 1;
    g.setElectrodes(electrodes);

    const cellI = 10;
    const cellJ = 10;
    const idx = g.indexBz(cellI, cellJ);

    // When sponge=true, electrode interior Bz is zeroed
    g.bz[idx] = 2.5;
    g.advanceB(w.dt, true);
    expect(g.bz[idx]).toBe(0);

    // When sponge=false, electrode interior Bz is preserved
    g.bz[idx] = 2.5;
    g.advanceB(w.dt, false);
    expect(g.bz[idx]).toBe(2.5);

    // Outside electrodes (and outside sponge zone), Bz is preserved even with sponge=true
    const nonElecIdx = g.indexBz(14, 14);
    g.bz[nonElecIdx] = 1.8;
    g.advanceB(w.dt, true);
    expect(g.bz[nonElecIdx]).toBe(1.8);
  });
});

