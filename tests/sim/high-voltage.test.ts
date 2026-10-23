import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { getExperimentById } from '../../src/ui/experiments.js';

describe('Numerical PIC Stability & Drift at 20 V (Task 4.1)', () => {
  it('maintains zero NaN/inf particle positions and fields at 20 V over 200 steps on f1-thick-thin', () => {
    const preset = getExperimentById('f1-thick-thin');
    const scene20 = preset.buildScene();
    scene20.source = { voltage: 20.0, on: true };
    const engine20 = new Engine(scene20, preset.worldOverrides);

    for (let step = 0; step < 200; step++) {
      engine20.step();
    }

    // Verify electron positions and velocities are non-NaN and finite
    expect(engine20.electrons.count).toBeGreaterThan(0);
    for (let i = 0; i < engine20.electrons.count; i++) {
      expect(Number.isFinite(engine20.electrons.x[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.y[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.vx[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.vy[i])).toBe(true);
    }

    // Verify nuclei positions and velocities are non-NaN and finite
    for (let i = 0; i < engine20.nuclei.count; i++) {
      expect(Number.isFinite(engine20.nuclei.x[i])).toBe(true);
      expect(Number.isFinite(engine20.nuclei.y[i])).toBe(true);
      expect(Number.isFinite(engine20.nuclei.vx[i])).toBe(true);
      expect(Number.isFinite(engine20.nuclei.vy[i])).toBe(true);
    }

    // Verify field grids are non-NaN and finite across their respective dimensions
    for (let i = 0; i < engine20.grid.ex.length; i++) {
      expect(Number.isFinite(engine20.grid.ex[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.ey.length; i++) {
      expect(Number.isFinite(engine20.grid.ey[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.bz.length; i++) {
      expect(Number.isFinite(engine20.grid.bz[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.phi.length; i++) {
      expect(Number.isFinite(engine20.grid.phi[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.rho.length; i++) {
      expect(Number.isFinite(engine20.grid.rho[i])).toBe(true);
    }
  });

  it('maintains higher drift current at 20 V than at 5 V over 200 steps on f1-thick-thin', () => {
    const preset = getExperimentById('f1-thick-thin');

    const scene20 = preset.buildScene();
    scene20.source = { voltage: 20.0, on: true };
    const engine20 = new Engine(scene20, preset.worldOverrides);

    const scene5 = preset.buildScene();
    scene5.source = { voltage: 5.0, on: true };
    const engine5 = new Engine(scene5, preset.worldOverrides);

    for (let step = 0; step < 200; step++) {
      engine20.step();
      engine5.step();
    }

    const transfers20 = engine20.pump.transfers;
    const transfers5 = engine5.pump.transfers;

    expect(transfers20).toBeGreaterThan(transfers5);
  });

  it('maintains zero NaN/inf and higher forward drift current at 20 V than at 5 V on f8-pn-diode', () => {
    const preset = getExperimentById('f8-pn-diode');

    const scene20 = preset.buildScene();
    scene20.source = { voltage: 20.0, on: true };
    const engine20 = new Engine(scene20, preset.worldOverrides);

    const scene5 = preset.buildScene();
    scene5.source = { voltage: 5.0, on: true };
    const engine5 = new Engine(scene5, preset.worldOverrides);

    for (let step = 0; step < 200; step++) {
      engine20.step();
      engine5.step();
    }

    // Zero NaN check
    expect(engine20.electrons.count).toBeGreaterThan(0);
    for (let i = 0; i < engine20.electrons.count; i++) {
      expect(Number.isFinite(engine20.electrons.x[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.y[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.vx[i])).toBe(true);
      expect(Number.isFinite(engine20.electrons.vy[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.ex.length; i++) {
      expect(Number.isFinite(engine20.grid.ex[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.ey.length; i++) {
      expect(Number.isFinite(engine20.grid.ey[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.bz.length; i++) {
      expect(Number.isFinite(engine20.grid.bz[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.phi.length; i++) {
      expect(Number.isFinite(engine20.grid.phi[i])).toBe(true);
    }
    for (let i = 0; i < engine20.grid.rho.length; i++) {
      expect(Number.isFinite(engine20.grid.rho[i])).toBe(true);
    }

    // Compare forward current (transfers)
    const transfers20 = engine20.pump.transfers;
    const transfers5 = engine5.pump.transfers;
    expect(transfers20).toBeGreaterThan(transfers5);
  });
});
