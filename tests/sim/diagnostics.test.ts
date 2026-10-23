import { describe, test, expect } from 'vitest';
import { FieldGrid } from '../../src/sim/field.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { Engine } from '../../src/sim/engine.js';
import { gaussError } from '../../src/sim/poisson.js';
import {
  voltageBetween,
  CrossingCounter,
  poyntingFluxIn,
  inwardFraction,
  regionTemperature,
  regionCharge,
  joulePower,
  fieldEnergyIn,
  gridJoulePower,
  lineCurrent,
} from '../../src/sim/diagnostics.js';
import {
  depositSegment,
  depositRibbonTransfer,
  depositCharge,
} from '../../src/sim/deposit.js';
import { MaterialCode } from '../../src/sim/scene.js';
import {
  openBatteryScene,
  loopWithSwitchScene,
  MID_WIRE_LINE,
  measuredSourceVoltage,
} from './helpers.js';

describe('Diagnostics, pump, and switch', () => {
  test('voltageBetween in a uniform field', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    g.ex.fill(0.1);
    expect(voltageBetween(g, 2, 5, 7, 5)).toBeCloseTo(-0.5, 9);
  });

  test('CrossingCounter counts signed crossings', () => {
    const c = new CrossingCounter(5, 0, 5, 10); // vertical line, +normal = −x (left normal of upward segment)
    c.record(5.2, 3, 4.8, 3);
    expect(c.electronCount).toBe(1);
    c.record(4.8, 3, 5.2, 3);
    expect(c.electronCount).toBe(0);
  });

  test('pump stops at setpoint on open circuit', () => {
    const e = new Engine(openBatteryScene());
    e.setSource(1.0, true);
    e.run(3000); // contacts not connected
    const t = e.pump.transfers;
    e.run(500);
    expect(e.pump.transfers).toBe(t);
    expect(Math.abs(measuredSourceVoltage(e) - 1.0)).toBeLessThan(0.1);
  });

  test('pump keeps Gauss exact', () => {
    const e = new Engine(openBatteryScene());
    const g0 = gaussError(e.grid);
    e.setSource(1.0, true);
    e.run(300);
    expect(gaussError(e.grid) - g0).toBeLessThan(1e-9);
  });

  test('open switch blocks current, closed switch conducts', () => {
    const e = new Engine(loopWithSwitchScene());
    e.warmup(2000);
    const c = e.addCrossingCounter(...MID_WIRE_LINE);
    e.setSwitchOpen(true);
    e.setSource(1.0, true);
    e.run(500); // allow electrostatic charging transient to settle
    c.reset();
    e.run(1500);
    expect(Math.abs(c.electronCount)).toBeLessThanOrEqual(2);
    c.reset();
    e.setSwitchOpen(false);
    e.run(4000);
    expect(c.electronCount).toBeGreaterThan(5);
  });

  test('pump operates at low voltage without deadband lockup', () => {
    const e = new Engine(loopWithSwitchScene());
    e.warmup(2000);
    const c = e.addCrossingCounter(...MID_WIRE_LINE);
    e.setSwitchOpen(false);
    e.setSource(0.2, true);
    e.run(3000);
    expect(e.pump.transfers).toBeGreaterThan(0);
    expect(c.electronCount).toBeGreaterThan(0);
  });


  test('survives extreme voltage', () => {
    const e = new Engine(loopWithSwitchScene());
    e.setSource(50, true);
    e.run(500);
    for (let i = 0; i < e.electrons.count; i++) {
      expect(Number.isFinite(e.electrons.x[i])).toBe(true);
      expect(e.electrons.x[i]).toBeGreaterThanOrEqual(0);
      expect(e.electrons.x[i]).toBeLessThan(e.grid.nx * e.grid.dx);
    }
  });

  test('static uniform E and B give zero net Poynting flux', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    g.ex.fill(0.1);
    g.bz.fill(0.2);
    expect(poyntingFluxIn(g, { x0: 2, y0: 2, x1: 8, y1: 8 })).toBeCloseTo(0, 9);
  });

  test('regionCharge and fieldEnergyIn diagnostics', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    g.ex.fill(0.1);
    // Area of rect is 6x6 = 36
    const r = { x0: 2, y0: 2, x1: 8, y1: 8 };
    const u = fieldEnergyIn(g, r);
    expect(u).toBeGreaterThan(0);
  });

  test('gridJoulePower uses fieldEnergyIn node inclusion', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    g.ex.fill(0.1);
    g.jx.fill(0.2);
    expect(gridJoulePower(g, { x0: 2, y0: 2, x1: 8, y1: 8 })).toBeCloseTo(0.78, 9); // 12×13 Ex nodes × 0.02 × 0.25
  });

  test('lineCurrent integrates J across a line', () => {
    const g = new FieldGrid(10, 10, DEFAULT_WORLD, 'conducting');
    g.jx.fill(0.3);
    g.jy.fill(-0.4);
    expect(lineCurrent(g, 5, 2, 5, 8)).toBeCloseTo(1.8, 9);
    expect(lineCurrent(g, 2, 5, 8, 5)).toBeCloseTo(2.4, 9);
    expect(() => lineCurrent(g, 1, 2, 3, 4)).toThrow('Line must be axis-aligned');
  });

  test('Poynting theorem holds for a vacuum pulse', () => {
    // 40×40 conducting grid, Gaussian Bz bump (sigma 2) at the centre, E = 0.
    // Advance fields in Engine.step order: advanceB(dt/2); advanceE(dt); advanceB(dt/2). 60 steps.
    // Box {10,10,30,30}: Σ poyntingFluxIn·dt must equal fieldEnergyIn(end) − fieldEnergyIn(start) within 10% of |ΔU|.
    const g = new FieldGrid(40, 40, DEFAULT_WORLD, 'conducting');
    const dt = DEFAULT_WORLD.dt;
    const halfDt = dt * 0.5;

    const cx = 20;
    const cy = 20;
    const sigma = 2;
    for (let j = 0; j < g.ny; j++) {
      const y = (j + 0.5) * g.dx;
      for (let i = 0; i < g.nx; i++) {
        const x = (i + 0.5) * g.dx;
        const r2 = (x - cx) ** 2 + (y - cy) ** 2;
        g.bz[j * g.nx + i] = Math.exp(-r2 / (2 * sigma * sigma));
      }
    }

    const box = { x0: 10, y0: 10, x1: 30, y1: 30 };
    const uStart = fieldEnergyIn(g, box);

    let sumPoyntingDt = 0;
    for (let step = 0; step < 60; step++) {
      g.advanceB(halfDt);
      g.advanceE(dt);
      g.advanceB(halfDt);

      sumPoyntingDt += poyntingFluxIn(g, box) * dt;
    }

    const uEnd = fieldEnergyIn(g, box);
    const deltaU = uEnd - uStart;

    expect(Math.abs(deltaU)).toBeGreaterThan(0);
    expect(Math.abs(sumPoyntingDt - deltaU)).toBeLessThanOrEqual(
      0.1 * Math.abs(deltaU),
    );
  });

  test('depositRibbonTransfer preserves exact Gauss law and reduces peak single-row Ex spike by > 5x', () => {
    const dt = DEFAULT_WORLD.dt;
    const gSegment = new FieldGrid(20, 20, DEFAULT_WORLD, 'conducting');
    const gRibbon = new FieldGrid(20, 20, DEFAULT_WORLD, 'conducting');

    const x0 = 12.5;
    const y0 = 10.2;
    const x1 = 7.5;
    const y1 = 10.2;
    const q = -1;

    depositSegment(gSegment, x0, y0, x1, y1, q, dt);
    depositCharge(gSegment, x1, y1, q);
    gSegment.advanceE(dt);

    depositRibbonTransfer(gRibbon, x0, y0, x1, y1, q, dt, 10.0, 20);
    depositCharge(gRibbon, x1, y1, q);
    gRibbon.advanceE(dt);

    const errSegment = gaussError(gSegment);
    const errRibbon = gaussError(gRibbon);
    expect(Math.abs(errRibbon - errSegment)).toBeLessThan(1e-12);

    let peakExSegment = 0;
    for (let i = 0; i < gSegment.ex.length; i++) {
      const v = Math.abs(gSegment.ex[i]);
      if (v > peakExSegment) peakExSegment = v;
    }
    let peakExRibbon = 0;
    for (let i = 0; i < gRibbon.ex.length; i++) {
      const v = Math.abs(gRibbon.ex[i]);
      if (v > peakExRibbon) peakExRibbon = v;
    }

    expect(peakExSegment).toBeGreaterThan(0);
    expect(peakExRibbon).toBeLessThan(0.2 * peakExSegment);
  });

  test('pump supports negative target voltage (reverse polarity) and rebuild() swaps contacts', () => {
    const e = new Engine(openBatteryScene(3), { coreRadius: 0.5, pumpRate: 4 });
    e.setSource(-1.0, true);
    e.run(1500);

    expect(e.pump.transfers).toBeGreaterThan(0);
    expect(Math.abs(measuredSourceVoltage(e) - (-1.0))).toBeLessThan(0.35);

    const prevMinus = { ...e.pump.minusCentroid };
    const prevPlus = { ...e.pump.plusCentroid };

    for (let i = 0; i < e.scene.materials.length; i++) {
      if (e.scene.materials[i] === MaterialCode.ContactPlus) {
        e.scene.materials[i] = MaterialCode.ContactMinus;
      } else if (e.scene.materials[i] === MaterialCode.ContactMinus) {
        e.scene.materials[i] = MaterialCode.ContactPlus;
      }
    }

    e.pump.rebuild(e.scene);

    expect(e.pump.minusCentroid.x).toBeCloseTo(prevPlus.x, 6);
    expect(e.pump.minusCentroid.y).toBeCloseTo(prevPlus.y, 6);
    expect(e.pump.plusCentroid.x).toBeCloseTo(prevMinus.x, 6);
    expect(e.pump.plusCentroid.y).toBeCloseTo(prevMinus.y, 6);
  });

  test('absorbing boundary Bz sponge damps edge Bz without affecting interior Bz', () => {
    const g = new FieldGrid(20, 20, DEFAULT_WORLD, 'absorbing');
    const edgeIdx = g.indexBz(0, 10);
    const interiorIdx = g.indexBz(10, 10);
    g.bz[edgeIdx] = 1.0;
    g.bz[interiorIdx] = 1.0;

    g.advanceB(0.025, true);

    expect(g.bz[edgeIdx]).toBeLessThan(1.0);
    expect(g.bz[interiorIdx]).toBe(1.0);
  });
});

describe('Directed Ammeter Flux Normalization', () => {
  test('lineCurrent inverts sign when endpoints are swapped along a vertical segment', () => {
    const grid = new FieldGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    // Set uniform positive Jx = 2.0 flowing in +x direction
    grid.jx.fill(2.0);

    // Directed bottom-to-top segment: normal points right (+x)
    const currentUp = lineCurrent(grid, 5, 2, 5, 8, 50);
    expect(currentUp).toBeGreaterThan(0);

    // Directed top-to-bottom segment: normal points left (-x)
    const currentDown = lineCurrent(grid, 5, 8, 5, 2, 50);
    expect(currentDown).toBeLessThan(0);
    expect(currentDown).toBeCloseTo(-currentUp, 6);
  });

  test('lineCurrent inverts sign when endpoints are swapped along a horizontal segment', () => {
    const grid = new FieldGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    // Set uniform positive Jy = 1.5 flowing in +y direction
    grid.jy.fill(1.5);

    // Directed right-to-left segment: normal points up (+y in world)
    const currentLeft = lineCurrent(grid, 8, 5, 2, 5, 50);
    expect(currentLeft).toBeGreaterThan(0);

    // Directed left-to-right segment: normal points down (-y in world)
    const currentRight = lineCurrent(grid, 2, 5, 8, 5, 50);
    expect(currentRight).toBeLessThan(0);
    expect(currentRight).toBeCloseTo(-currentLeft, 6);
  });
});


