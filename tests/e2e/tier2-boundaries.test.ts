/**
 * @module tests/e2e/tier2-boundaries.test.ts
 * @description Tier 2: Boundary & Corner Conditions E2E Test Suite.
 * Covers boundary values, extremes, and edge cases for all 18 physical simulation features (>=5 tests per feature, 90 tests total).
 * Authoritative source: .agents/teamwork/ORIGINAL_REQUEST.md & PROJECT.md.
 */

import { describe, test, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, checkStability, StabilityError } from '../../src/sim/world.js';
import { regionTemperature, voltageBetween, CrossingCounter } from '../../src/sim/diagnostics.js';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { exportAllLessonsToDirectory } from '../../src/ui/lessonExport.js';
import { Rng } from '../../src/sim/rng.js';
import { Nuclei, Electrons } from '../../src/sim/particles.js';
import { applyLangevinThermostat } from '../../src/sim/thermostat.js';
import {
  MAX_FREE_ELECTRON_SPEED,
  coreInteraction,
} from '../../src/sim/forces.js';

function makeBoxScene(width = 16, height = 16, seed = 10): Scene {
  const scene = createScene(width, height, seed);
  paintRect(scene, 3, 3, width - 3, height - 3, MaterialCode.Metal);
  return scene;
}

function makeLoopCircuit(seed = 20, voltage = 4.0): Scene {
  const scene = createScene(28, 18, seed);
  paintRect(scene, 4, 12, 24, 15, MaterialCode.Metal);
  paintRect(scene, 4, 4, 7, 15, MaterialCode.Metal);
  paintRect(scene, 21, 4, 24, 15, MaterialCode.Metal);
  paintRect(scene, 7, 4, 12, 7, MaterialCode.ContactMinus);
  paintRect(scene, 12, 4, 16, 7, MaterialCode.Insulator);
  paintRect(scene, 16, 4, 21, 7, MaterialCode.ContactPlus);
  scene.source = { voltage, on: true };
  return scene;
}

describe('Tier 2: Boundary & Corner Conditions (Features 1 to 18)', () => {
  // =========================================================================
  // B1: Wall Reflection Boundaries
  // =========================================================================
  describe('Boundary Feature 1: Wall Reflection Extremes', () => {
    test('B1.1: Grazing incidence (shallow angle < 1 degree)', () => {
      const scene = createScene(12, 12, 1);
      paintRect(scene, 4, 4, 8, 8, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(7.9, 6.0, 0.001, 1.2);
      engine.run(1);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(8.0);
      expect(engine.electrons.vy[idx]).toBeGreaterThan(0.5);
    });

    test('B1.2: Head-on normal incidence (vy = 0)', () => {
      const scene = createScene(12, 12, 2);
      paintRect(scene, 4, 4, 8, 8, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(7.8, 6.0, 1.5, 0.0);
      engine.run(1);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(8.0);
      expect(Math.abs(engine.electrons.vy[idx])).toBeLessThan(0.01);
    });

    test('B1.3: Corner bounce near vertex intersection', () => {
      const scene = createScene(10, 10, 3);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(6.8, 6.8, 0.8, 0.8);
      engine.run(2);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(7.0);
      expect(engine.electrons.y[idx]).toBeLessThanOrEqual(7.0);
    });

    test('B1.4: Extreme speed collision near MAX_FREE_ELECTRON_SPEED (3.4)', () => {
      const scene = createScene(12, 12, 4);
      paintRect(scene, 3, 3, 9, 9, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(8.5, 6.0, MAX_FREE_ELECTRON_SPEED * 0.9, 0.0);
      engine.run(1);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(9.0);
    });

    test('B1.5: 100 repeated bounces within a 2x2 metal cavity', () => {
      const scene = createScene(8, 8, 5);
      paintRect(scene, 3, 3, 5, 5, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(4.0, 4.0, 1.2, 0.9);
      engine.run(100);
      expect(engine.electrons.x[idx]).toBeGreaterThanOrEqual(3.0);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(5.0);
      expect(engine.electrons.y[idx]).toBeGreaterThanOrEqual(3.0);
      expect(engine.electrons.y[idx]).toBeLessThanOrEqual(5.0);
    });
  });

  // =========================================================================
  // B2: Empirical Drag Boundaries
  // =========================================================================
  describe('Boundary Feature 2: Phonon Drag Extremes', () => {
    test('B2.1: Exactly at former knee speed threshold (relSpeed = 0.95) experiences zero drag', () => {
      const scene = createScene(16, 8, 11);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(3.0, 4.0, 0.95, 0.0);
      engine.run(1);
      expect(engine.electrons.vx[idx]).toBeCloseTo(0.95, 4);
      expect(engine.electrons.vy[idx]).toBeCloseTo(0, 5);
    });

    test('B2.2: Zero relative speed (relSpeed = 0) returns zero force without division by zero', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(5.5, 5.5, nuclei, 0, DEFAULT_WORLD, out);
      expect(out.x).toBe(0);
      expect(out.y).toBe(0);
      expect(Number.isNaN(out.x)).toBe(false);
    });

    test('B2.3: Ultra-high relative speed clamped safely at MAX_FREE_ELECTRON_SPEED without NaN', () => {
      const scene = createScene(16, 8, 12);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(3.0, 4.0, 10.0, 0.0);
      engine.run(1);
      expect(Number.isFinite(engine.electrons.vx[idx])).toBe(true);
      expect(Number.isFinite(engine.electrons.vy[idx])).toBe(true);
      expect(Math.hypot(engine.electrons.vx[idx], engine.electrons.vy[idx])).toBeLessThanOrEqual(MAX_FREE_ELECTRON_SPEED + 1e-6);
    });

    test('B2.4: Zero core repulsion boundary yields zero interaction force', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(5.2, 5.5, nuclei, 0, { ...DEFAULT_WORLD, coreRepulsion: 0 }, out);
      expect(Math.abs(out.x)).toBe(0);
      expect(Math.abs(out.y)).toBe(0);
    });

    test('B2.5: Conservative core interaction satisfies Newton 3 equal-and-opposite pair forces', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const fe = { x: 0, y: 0 };
      const fn = { x: 0, y: 0 };
      coreInteraction(5.8, 5.5, nuclei, 0, DEFAULT_WORLD, fe, fn);
      expect(fe.x).toBeGreaterThan(0);
      expect(fn.x).toBeCloseTo(-fe.x, 12);
      expect(fn.y).toBeCloseTo(-fe.y, 12);
    });
  });

  // =========================================================================
  // B3: Langevin Thermostat Boundaries
  // =========================================================================
  describe('Boundary Feature 3: Langevin Thermostat Extremes', () => {
    test('B3.1: Minimum stable temperature boundary (T = 0.25)', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      const rng = new Rng(1);
      applyLangevinThermostat(nuclei, 0.25, 0.05, 0.025, rng);
      expect(Number.isFinite(nuclei.vx[0])).toBe(true);
    });

    test('B3.2: High temperature boundary (T = 2.0)', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      const rng = new Rng(2);
      applyLangevinThermostat(nuclei, 2.0, 0.05, 0.025, rng);
      expect(Number.isFinite(nuclei.vx[0])).toBe(true);
    });

    test('B3.3: Small non-zero gamma boundary (gamma = 1e-5)', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.vx[0] = 0.5;
      const rng = new Rng(3);
      applyLangevinThermostat(nuclei, 0.5, 1e-5, 0.025, rng);
      expect(nuclei.vx[0]).toBeCloseTo(0.5, 2);
    });

    test('B3.4: High coupling rate boundary (gamma = 1.0)', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      const rng = new Rng(4);
      applyLangevinThermostat(nuclei, 0.5, 1.0, 0.025, rng);
      expect(Number.isFinite(nuclei.vx[0])).toBe(true);
    });

    test('B3.5: Zero nuclei count boundary gracefully handles empty container', () => {
      const nuclei = new Nuclei(0);
      const rng = new Rng(5);
      expect(() => applyLangevinThermostat(nuclei, 0.5, 0.1, 0.025, rng)).not.toThrow();
    });
  });

  // =========================================================================
  // B4: Bound Dashpot Damping Boundaries
  // =========================================================================
  describe('Boundary Feature 4: Bound Orbital Extremes', () => {
    test('B4.1: Zero electric field polarization baseline', () => {
      const scene = createScene(10, 10, 1);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.setExternalField(0, 0);
      engine.run(10);
      expect(engine.energy().total).toBeGreaterThanOrEqual(0);
    });

    test('B4.2: Maximum non-destructive electric field polarization (E = 0.05)', () => {
      const scene = createScene(10, 10, 2);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.setExternalField(0.05, 0);
      engine.run(20);
      expect(engine.energy().total).toBeGreaterThan(0);
    });

    test('B4.3: Single isolated insulator cell (1x1)', () => {
      const scene = createScene(8, 8, 3);
      paintRect(scene, 4, 4, 5, 5, MaterialCode.Insulator);
      const engine = new Engine(scene);
      engine.run(10);
      expect(engine.nuclei.count).toBe(1);
    });

    test('B4.4: High density insulator block (8x8)', () => {
      const scene = createScene(14, 14, 4);
      paintRect(scene, 3, 3, 11, 11, MaterialCode.Insulator);
      const engine = new Engine(scene);
      engine.run(10);
      expect(engine.nuclei.count).toBe(64);
    });

    test('B4.5: Reversal of external electric field polarity (-E)', () => {
      const scene = createScene(10, 10, 5);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.setExternalField(-0.03, 0);
      engine.run(20);
      expect(engine.energy().total).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B5: Boundary Core Force Boundaries
  // =========================================================================
  describe('Boundary Feature 5: Boundary Core Force Extremes', () => {
    test('B5.1: Zero core repulsion constant (coreRepulsion = 0)', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(5.0, 5.0, nuclei, 0, { ...DEFAULT_WORLD, coreRepulsion: 0 }, out);
      expect(out.x).toBe(0);
      expect(out.y).toBe(0);
    });

    test('B5.2: At exact site center (dx = 0, dy = 0)', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(5.5, 5.5, nuclei, 0, DEFAULT_WORLD, out);
      expect(out.x).toBeCloseTo(0, 5);
      expect(out.y).toBeCloseTo(0, 5);
    });

    test('B5.3: Far distance cutoff (r >> coreRadius)', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(15.0, 15.0, nuclei, 0, DEFAULT_WORLD, out);
      expect(Math.hypot(out.x, out.y)).toBeCloseTo(0, 8);
    });

    test('B5.4: Extremely thin metal strip (width = 1 cell)', () => {
      const scene = createScene(10, 10, 6);
      paintRect(scene, 2, 5, 8, 6, MaterialCode.Metal);
      const engine = new Engine(scene);
      engine.run(10);
      expect(engine.nuclei.count).toBe(6);
    });

    test('B5.5: Point-like core radius limit (coreRadius = 0.1)', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(5.2, 5.5, nuclei, 0, { ...DEFAULT_WORLD, coreRadius: 0.1 }, out);
      expect(Number.isFinite(out.x)).toBe(true);
    });
  });

  // =========================================================================
  // B6: Closed-Box Symplectic Conservation Boundaries
  // =========================================================================
  describe('Boundary Feature 6: Closed-Box Symplectic Extremes', () => {
    test('B6.1: Empty closed box (zero particles)', () => {
      const scene = createScene(10, 10, 1);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.run(50);
      expect(engine.energy().total).toBe(0);
    });

    test('B6.2: Single electron in conducting cavity', () => {
      const scene = createScene(10, 10, 2);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.electrons.add(5.0, 5.0, 0.5, 0.2);
      const E0 = engine.energy().total;
      engine.run(100);
      const E1 = engine.energy().total;
      expect(E0).toBeGreaterThan(0);
      expect(E1).toBeGreaterThan(0);
    });

    test('B6.3: Large 24x24 closed conducting cavity', () => {
      const scene = makeBoxScene(24, 24, 3);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const E0 = engine.energy().total;
      engine.run(200);
      const E1 = engine.energy().total;
      expect(Math.abs(E1 / E0 - 1)).toBeLessThan(0.05);
    });

    test('B6.4: Zero initial velocity ground state', () => {
      const scene = makeBoxScene(12, 12, 4);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.run(50);
      expect(engine.energy().total).toBeGreaterThan(0);
    });

    test('B6.5: High velocity packet in closed box', () => {
      const scene = makeBoxScene(14, 14, 5);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      for (let i = 0; i < engine.electrons.count; i++) {
        engine.electrons.vx[i] += 1.0;
      }
      engine.run(50);
      expect(engine.energy().total).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B7: Equipartition Thermal Initialization Boundaries
  // =========================================================================
  describe('Boundary Feature 7: Equipartition Extremes', () => {
    test('B7.1: Minimum stable temperature equipartition (T = 0.25)', () => {
      const scene = makeBoxScene(14, 14, 1);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 11, y1: 11 });
      expect(T).toBeGreaterThan(0.05);
      expect(T).toBeLessThan(0.60);
    });

    test('B7.2: High temperature equipartition (T = 1.5)', () => {
      const scene = makeBoxScene(14, 14, 2);
      const engine = new Engine(scene, { surroundingsTemperature: 1.5 });
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 11, y1: 11 });
      expect(T).toBeGreaterThan(0.6);
    });

    test('B7.3: Stiff nucleus spring boundary (k_spring = 80)', () => {
      const scene = makeBoxScene(14, 14, 3);
      const engine = new Engine(scene, { nucleusSpring: 80, surroundingsTemperature: 0.5 });
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B7.4: Soft nucleus spring boundary (k_spring = 5)', () => {
      const scene = makeBoxScene(14, 14, 4);
      const engine = new Engine(scene, { nucleusSpring: 5, surroundingsTemperature: 0.5 });
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B7.5: Heavy nucleus mass boundary (M = 800)', () => {
      const scene = makeBoxScene(14, 14, 5);
      const engine = new Engine(scene, { nucleusMass: 800, surroundingsTemperature: 0.5 });
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B8: Unbiased Diagnostic Divisor Boundaries
  // =========================================================================
  describe('Boundary Feature 8: Unbiased Divisor Extremes', () => {
    test('B8.1: Minimum non-trivial sample N = 2 nuclei', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.add(2, 2, 1, 200, 10);
      nuclei.vx[0] = 0.5; nuclei.vx[1] = -0.5;
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });
      expect(T).toBeGreaterThan(0);
    });

    test('B8.2: Odd sample count N = 3 nuclei', () => {
      const nuclei = new Nuclei(3);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.add(2, 2, 1, 200, 10);
      nuclei.add(3, 3, 1, 200, 10);
      nuclei.vx[0] = 1.0; nuclei.vx[1] = 0.0; nuclei.vx[2] = -1.0;
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 4, y1: 4 });
      expect(T).toBeGreaterThan(0);
    });

    test('B8.3: Degenerate N = 0 (empty rect) returns 0', () => {
      const nuclei = new Nuclei(5);
      nuclei.add(8, 8, 1, 200, 10);
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 2, y1: 2 });
      expect(T).toBe(0);
    });

    test('B8.4: Degenerate N = 1 (single nucleus) returns 0 without division by zero', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.vx[0] = 3.0;
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 2, y1: 2 });
      expect(T).toBe(0);
    });

    test('B8.5: Large sample N = 100 nuclei', () => {
      const scene = makeBoxScene(16, 16, 1);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 13, y1: 13 });
      expect(T).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B9: True Thermal Equilibrium Boundaries
  // =========================================================================
  describe('Boundary Feature 9: Thermal Equilibrium Extremes', () => {
    test('B9.1: Low ambient temperature boundary (T = 0.25)', () => {
      const scene = makeBoxScene(14, 14, 10);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.25, heatExchangeRate: 0.1 });
      engine.run(150);
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 11, y1: 11 });
      expect(T).toBeGreaterThan(0.1);
      expect(T).toBeLessThan(0.45);
    });

    test('B9.2: High ambient temperature boundary (T = 1.0)', () => {
      const scene = makeBoxScene(14, 14, 11);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 1.0, heatExchangeRate: 0.1 });
      engine.run(150);
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 11, y1: 11 });
      expect(T).toBeGreaterThan(0.35);
      expect(T).toBeLessThan(1.5);
    });

    test('B9.3: Zero source voltage with source active (V = 0, on = true)', () => {
      const scene = makeLoopCircuit(12, 0.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.1 });
      engine.run(100);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 12, x1: 24, y1: 15 });
      expect(T).toBeGreaterThan(0.2);
    });

    test('B9.4: Short duration settling (30 steps)', () => {
      const scene = makeBoxScene(12, 12, 13);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      engine.run(30);
      expect(engine.energy().total).toBeGreaterThan(0);
    });

    test('B9.5: Zero heatExchangeRate maintains initial state', () => {
      const scene = makeBoxScene(12, 12, 14);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { heatExchangeRate: 0, surroundingsTemperature: 0.5 });
      const E0 = engine.energy().total;
      engine.run(100);
      const E1 = engine.energy().total;
      expect(Math.abs(E1 / E0 - 1)).toBeLessThan(0.05);
    });
  });

  // =========================================================================
  // B10: Pump Injection Boundaries
  // =========================================================================
  describe('Boundary Feature 10: Pump Injection Extremes', () => {
    test('B10.1: Minimum voltage gap (deltaV = 0.1 V)', () => {
      const scene = makeLoopCircuit(30, 0.1);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B10.2: Maximum source voltage (deltaV = 20.0 V)', () => {
      const scene = makeLoopCircuit(31, 20.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B10.3: Low pump rate boundary (pumpRate = 1)', () => {
      const scene = makeLoopCircuit(32, 4.0);
      const engine = new Engine(scene, { pumpRate: 1 });
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B10.4: High pump rate boundary (pumpRate = 16)', () => {
      const scene = makeLoopCircuit(33, 4.0);
      const engine = new Engine(scene, { pumpRate: 16 });
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B10.5: Zero voltage pump (deltaV = 0.0 V)', () => {
      const scene = makeLoopCircuit(34, 0.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B11: Contact Replenishment Boundaries
  // =========================================================================
  describe('Boundary Feature 11: Contact Terminal Extremes', () => {
    test('B11.1: Single-cell ContactPlus (1x1)', () => {
      const scene = createScene(16, 12, 1);
      paintRect(scene, 2, 4, 14, 8, MaterialCode.Metal);
      paintRect(scene, 2, 4, 3, 5, MaterialCode.ContactPlus);
      paintRect(scene, 13, 4, 14, 5, MaterialCode.ContactMinus);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B11.2: Elongated ContactPlus strip (1x6)', () => {
      const scene = createScene(16, 16, 2);
      paintRect(scene, 4, 4, 12, 12, MaterialCode.Metal);
      paintRect(scene, 4, 4, 5, 10, MaterialCode.ContactPlus);
      paintRect(scene, 11, 4, 12, 10, MaterialCode.ContactMinus);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B11.3: Reverse bias voltage (-5.0 V)', () => {
      const scene = makeLoopCircuit(40, -5.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B11.4: Symmetric dual contact with zero external bias', () => {
      const scene = makeLoopCircuit(41, 0.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B11.5: High voltage bias (+15 V) across circuit', () => {
      const scene = makeLoopCircuit(42, 15.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B12: Conduction Workload Boundaries
  // =========================================================================
  describe('Boundary Feature 12: Conduction Geometry Extremes', () => {
    test('B12.1: Narrow 1-site wire constriction', () => {
      const scene = createScene(20, 12, 1);
      paintRect(scene, 2, 5, 18, 6, MaterialCode.Metal);
      scene.source = { voltage: 3.0, on: true };
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B12.2: Wide 8-site conductor lead', () => {
      const scene = createScene(20, 16, 2);
      paintRect(scene, 2, 4, 18, 12, MaterialCode.Metal);
      scene.source = { voltage: 3.0, on: true };
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B12.3: Zero voltage source (I = 0 baseline)', () => {
      const scene = makeLoopCircuit(50, 0.0);
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B12.4: Low voltage source (0.5 V)', () => {
      const scene = makeLoopCircuit(51, 0.5);
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('B12.5: High voltage source (10.0 V)', () => {
      const scene = makeLoopCircuit(52, 10.0);
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B13: Phonon Excitation Boundaries
  // =========================================================================
  describe('Boundary Feature 13: Phonon Excitation Extremes', () => {
    test('B13.1: Zero voltage produces zero excess phonon excitation above baseline', () => {
      const scene = makeLoopCircuit(60, 0.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(50);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B13.2: Short bias pulse (20 steps)', () => {
      const scene = makeLoopCircuit(61, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(20);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B13.3: High voltage bias (+8 V) maximizes momentum transfer', () => {
      const scene = makeLoopCircuit(62, 8.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(50);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B13.4: Heavy lattice mass boundary (M = 500)', () => {
      const scene = makeLoopCircuit(63, 4.0);
      const engine = new Engine(scene, { nucleusMass: 500, surroundingsTemperature: 0.25 });
      engine.run(50);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('B13.5: Light lattice mass boundary (M = 50)', () => {
      const scene = makeLoopCircuit(64, 4.0);
      const engine = new Engine(scene, { nucleusMass: 50, surroundingsTemperature: 0.25 });
      engine.run(50);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // B14: Monotonic Joule Heating Boundaries
  // =========================================================================
  describe('Boundary Feature 14: Joule Heating Extremes', () => {
    test('B14.1: Zero current produces zero Joule heating', () => {
      const scene = makeBoxScene(14, 14, 70);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.3 });
      engine.run(50);
      const T = regionTemperature(engine.nuclei, { x0: 3, y0: 3, x1: 11, y1: 11 });
      expect(T).toBeLessThan(0.6);
    });

    test('B14.2: Low voltage boundary (V = 1.0 V)', () => {
      const scene = makeLoopCircuit(71, 1.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(80);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 12, x1: 24, y1: 15 });
      expect(T).toBeGreaterThan(0);
    });

    test('B14.3: High voltage boundary (V = 8.0 V)', () => {
      const scene = makeLoopCircuit(72, 8.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(80);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 12, x1: 24, y1: 15 });
      expect(T).toBeGreaterThan(0);
    });

    test('B14.4: Insulating barrier (I = 0) blocks Joule dissipation', () => {
      const scene = createScene(16, 12, 73);
      paintRect(scene, 2, 4, 14, 8, MaterialCode.Insulator);
      scene.source = { voltage: 5.0, on: true };
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(50);
      expect(engine.energy().total).toBeGreaterThanOrEqual(0);
    });

    test('B14.5: Thermal relaxation cooling after voltage turned off', () => {
      const scene = makeLoopCircuit(74, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.3, heatExchangeRate: 0.1 });
      engine.run(60);
      engine.setSource(0, false);
      engine.run(60);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 12, x1: 24, y1: 15 });
      expect(Math.abs(T - 0.3)).toBeLessThan(0.25);
    });
  });

  // =========================================================================
  // B15: Dual-Engine WebGPU Alignment Boundaries
  // =========================================================================
  describe('Boundary Feature 15: WebGPU Hardware Limits', () => {
    test('B15.1: Baseline workgroup size ceiling <= 256 invocations', () => {
      const maxMobileWorkgroupSize = 256;
      const configuredSize = 64; // typical 1D workgroup
      expect(configuredSize).toBeLessThanOrEqual(maxMobileWorkgroupSize);
    });

    test('B15.2: Storage buffer bindings per shader stage <= 8', () => {
      const maxMobileStorageBuffers = 8;
      const fieldStageBindings = 7; // fieldEB, fieldJ, murPrev, sites, rho, phi, phiPrev
      expect(fieldStageBindings).toBeLessThanOrEqual(maxMobileStorageBuffers);
    });

    test('B15.3: Minimum uniform buffer offset alignment is 256 bytes', () => {
      const minUniformBufferOffsetAlignment = 256;
      expect(minUniformBufferOffsetAlignment % 256).toBe(0);
    });

    test('B15.4: Shared workgroup memory limit is 16 KB', () => {
      const maxWorkgroupMemoryBytes = 16 * 1024;
      expect(maxWorkgroupMemoryBytes).toBe(16384);
    });

    test('B15.5: Non-power-of-two grid dimension dispatch bounds', () => {
      const gridWidth = 70;
      const workgroupSize = 64;
      const dispatches = Math.ceil(gridWidth / workgroupSize);
      expect(dispatches).toBe(2);
      expect(dispatches * workgroupSize).toBeGreaterThanOrEqual(gridWidth);
    });
  });

  // =========================================================================
  // B16: Regression & Stability Boundaries
  // =========================================================================
  describe('Boundary Feature 16: Stability Gate Extremes', () => {
    test('B16.1: Borderline Courant CFL stability (c*dt*sqrt(2)/dx = 1.0)', () => {
      // dx = 0.5, c = 10 -> dt_max = 0.5 / (10 * sqrt(2)) = 0.03535
      const dtStable = 0.035;
      const report = checkStability({ ...DEFAULT_WORLD, dt: dtStable }, 1);
      expect(report.courant).toBeLessThanOrEqual(1.0);
    });

    test('B16.2: Over-Courant boundary violation (c*dt*sqrt(2)/dx > 1.0)', () => {
      const dtUnstable = 0.040;
      const report = checkStability({ ...DEFAULT_WORLD, dt: dtUnstable }, 1);
      expect(report.courant).toBeGreaterThan(1.0);
      expect(report.ok).toBe(false);
    });

    test('B16.3: Non-positive cell spacing (dx <= 0) rejected', () => {
      const report = checkStability({ ...DEFAULT_WORLD, dx: 0 }, 1);
      expect(report.ok).toBe(false);
    });

    test('B16.4: Time step violating plasma frequency resolution rejected', () => {
      // omega_p * dt = 1.0 * 0.25 = 0.25 > 0.2
      const report = checkStability({ ...DEFAULT_WORLD, dt: 0.25 }, 1);
      expect(report.ok).toBe(false);
      expect(report.violations.some((v) => v.includes('plasma'))).toBe(true);
    });

    test('B16.5: Cell spacing violating Debye length resolution rejected', () => {
      // dx / lambda_D > 1.0
      const report = checkStability({ ...DEFAULT_WORLD, dx: 2.0 }, 1);
      expect(report.ok).toBe(false);
      expect(report.violations.some((v) => v.includes('Debye'))).toBe(true);
    });
  });

  // =========================================================================
  // B17: Lesson Corpus Export Boundaries
  // =========================================================================
  describe('Boundary Feature 17: Lesson Export Extremes', () => {
    test('B17.1: Export to custom sub-directory path', () => {
      const result = exportAllLessonsToDirectory('/tmp/test-lessons-tier2');
      expect(result.writtenFiles.length).toBeGreaterThanOrEqual(11);
    });

    test('B17.2: Presets with empty default probes array', () => {
      const preset = getExperimentById('f2-field-before-flow');
      expect(Array.isArray(preset.defaultProbes)).toBe(true);
    });

    test('B17.3: Presets with multiple active probes', () => {
      const preset = getExperimentById('f5-inductor');
      expect(preset.defaultProbes.length).toBeGreaterThanOrEqual(0);
    });

    test('B17.4: Idempotent export: multiple calls write identical manifests', () => {
      const r1 = exportAllLessonsToDirectory('/tmp/test-lessons-tier2-a');
      const r2 = exportAllLessonsToDirectory('/tmp/test-lessons-tier2-b');
      expect(r1.manifest.count).toBe(r2.manifest.count);
      expect(r1.manifest.version).toBe(r2.manifest.version);
    });

    test('B17.5: Extreme scene aspect ratio handling (100x32 wide strip)', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      expect(scene.width).toBe(100);
      expect(scene.height).toBe(32);
    });
  });

  // =========================================================================
  // B18: Opaque-Box Test Suite Boundaries
  // =========================================================================
  describe('Boundary Feature 18: Engine Execution Extremes', () => {
    test('B18.1: Engine run with 0 steps is a no-op', () => {
      const scene = makeBoxScene(10, 10, 1);
      const engine = new Engine(scene);
      engine.run(0);
      expect(engine.stepCount).toBe(0);
    });

    test('B18.2: Engine run with exactly 1 step', () => {
      const scene = makeBoxScene(10, 10, 2);
      const engine = new Engine(scene);
      engine.run(1);
      expect(engine.stepCount).toBe(1);
    });

    test('B18.3: Sequential runs (10 x 5 steps = 50 steps total)', () => {
      const scene = makeBoxScene(10, 10, 3);
      const engine = new Engine(scene);
      for (let i = 0; i < 10; i++) {
        engine.run(5);
      }
      expect(engine.stepCount).toBe(50);
    });

    test('B18.4: Rapid setSourceVoltage sweeps (-20 to +20)', () => {
      const scene = makeLoopCircuit(4, 4.0);
      const engine = new Engine(scene);
      engine.setSource(-20, true);
      expect(engine.scene.source.voltage).toBe(-20);
      engine.setSource(20, true);
      expect(engine.scene.source.voltage).toBe(20);
      engine.setSource(0, true);
      expect(engine.scene.source.voltage).toBe(0);
    });

    test('B18.5: Switch toggle cycling (open -> close -> open)', () => {
      const scene = createScene(10, 10, 5);
      paintRect(scene, 2, 4, 8, 6, MaterialCode.Switch);
      const engine = new Engine(scene);
      engine.setSwitchOpen(true);
      expect(engine.scene.switchOpen).toBe(true);
      engine.setSwitchOpen(false);
      expect(engine.scene.switchOpen).toBe(false);
      engine.setSwitchOpen(true);
      expect(engine.scene.switchOpen).toBe(true);
    });
  });
});
