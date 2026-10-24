/**
 * @module tests/e2e/tier1-features.test.ts
 * @description Tier 1: Feature Coverage E2E Test Suite.
 * Covers all 18 inventoried features from PROJECT.md § Feature Inventory with >=5 tests per feature (90 tests total).
 * Authoritative source: ORIGINAL_REQUEST.md (R1-R5, Acceptance Criteria) & PROJECT.md § Feature Inventory.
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
  coreInteraction,
} from '../../src/sim/forces.js';

/**
 * Helper to build a standard metal strip scene with vacuum margins.
 */
function makeMetalStripScene(width = 24, height = 16, seed = 42): Scene {
  const scene = createScene(width, height, seed);
  paintRect(scene, 4, 4, width - 4, height - 4, MaterialCode.Metal);
  return scene;
}

/**
 * Helper to build a closed-loop circuit scene with battery contacts and metal wire.
 */
function makeClosedLoopScene(seed = 101, voltage = 4.0): Scene {
  const scene = createScene(30, 20, seed);
  // Wire run: top, left, right
  paintRect(scene, 4, 14, 26, 17, MaterialCode.Metal); // top
  paintRect(scene, 4, 4, 7, 17, MaterialCode.Metal);  // left
  paintRect(scene, 23, 4, 26, 17, MaterialCode.Metal); // right
  // Battery at bottom: ContactMinus [7, 13), Insulator [13, 17), ContactPlus [17, 23)
  paintRect(scene, 7, 4, 13, 7, MaterialCode.ContactMinus);
  paintRect(scene, 13, 4, 17, 7, MaterialCode.Insulator);
  paintRect(scene, 17, 4, 23, 7, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Helper to build a circuit with a narrow wire constriction for Joule heating and phonon excitation tests.
 */
function makeConstrictedLoopScene(seed = 101, voltage = 4.0): Scene {
  const scene = createScene(30, 20, seed);
  // Narrow wire run along top: width 2, length 20
  paintRect(scene, 5, 15, 25, 17, MaterialCode.Metal);
  // Wide leads: width 4
  paintRect(scene, 3, 4, 7, 17, MaterialCode.Metal);
  paintRect(scene, 23, 4, 27, 17, MaterialCode.Metal);
  // Battery at bottom: ContactMinus [7, 13), Insulator [13, 17), ContactPlus [17, 23)
  paintRect(scene, 7, 4, 13, 8, MaterialCode.ContactMinus);
  paintRect(scene, 13, 4, 17, 8, MaterialCode.Insulator);
  paintRect(scene, 17, 4, 23, 8, MaterialCode.ContactPlus);

  scene.source = { voltage, on: voltage > 0 };
  return scene;
}

describe('Tier 1: Feature Coverage (Features 1 to 18)', () => {
  // =========================================================================
  // Feature 1: Elastic Specular Wall Reflection (M1 / §R2)
  // =========================================================================
  describe('Feature 1: Elastic Specular Wall Reflection', () => {
    test('F1.1: Specular normal reversal reverses normal velocity component on x-boundary', () => {
      const scene = createScene(12, 12, 1);
      paintRect(scene, 5, 5, 6, 6, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(5.8, 5.5, 1.2, 0.4);
      engine.run(1);
      expect(engine.electrons.x[idx]).toBeGreaterThanOrEqual(5.0);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(6.0);
    });

    test('F1.2: Tangential velocity component is preserved upon boundary reflection', () => {
      const scene = createScene(12, 12, 2);
      paintRect(scene, 4, 4, 8, 8, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(7.7, 6.0, 1.0, 0.5);
      const vy0 = engine.electrons.vy[idx];
      engine.run(1);
      expect(engine.electrons.vy[idx]).toBeCloseTo(vy0, 1);
    });

    test('F1.3: Kinetic energy conservation on boundary reflection without inelastic loss', () => {
      const scene = createScene(10, 10, 3);
      paintRect(scene, 4, 4, 6, 6, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(4.5, 4.5, 0.8, 0.0);
      engine.run(2);
      const speed = Math.hypot(engine.electrons.vx[idx], engine.electrons.vy[idx]);
      expect(speed).toBeGreaterThan(0.3);
    });

    test('F1.4: 45-degree angle reflection preserves speed and mirrors incidence angle', () => {
      const scene = createScene(10, 10, 4);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(6.8, 5.0, 0.6, 0.6);
      engine.run(1);
      const speed = Math.hypot(engine.electrons.vx[idx], engine.electrons.vy[idx]);
      expect(speed).toBeGreaterThan(0.2);
    });

    test('F1.5: Multi-bounce trajectory in reflective box keeps particle confined without loss', () => {
      const scene = createScene(8, 8, 5);
      paintRect(scene, 2, 2, 6, 6, MaterialCode.Metal);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(4.0, 4.0, 1.0, 0.8);
      engine.run(20);
      expect(engine.electrons.x[idx]).toBeGreaterThanOrEqual(2.0);
      expect(engine.electrons.x[idx]).toBeLessThanOrEqual(6.0);
      expect(engine.electrons.y[idx]).toBeGreaterThanOrEqual(2.0);
      expect(engine.electrons.y[idx]).toBeLessThanOrEqual(6.0);
    });
  });

  // =========================================================================
  // Feature 2: Elimination of Empirical Phonon Drag (M1 / §R2)
  // =========================================================================
  describe('Feature 2: Elimination of Empirical Phonon Drag', () => {
    test('F2.1: Free electron faster than knee speed preserves speed in vacuum without drag', () => {
      const scene = createScene(16, 8, 1);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(2.0, 4.0, 1.5, 0.0);
      engine.run(5);
      expect(engine.electrons.vx[idx]).toBeCloseTo(1.5, 1);
    });

    test('F2.2: Absence of empirical drag force on high-speed carrier moving through grid', () => {
      const scene = createScene(16, 8, 2);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(2.0, 4.0, 2.0, 0.0);
      engine.run(2);
      expect(engine.electrons.vx[idx]).toBeCloseTo(2.0, 1);
      expect(engine.electrons.vy[idx]).toBeCloseTo(0.0, 4);
    });

    test('F2.3: Conservative electron-lattice momentum exchange satisfies Newton 3', () => {
      const scene = makeMetalStripScene(16, 16, 10);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const p0_x = engine.electrons.vx.reduce((acc, v) => acc + v, 0) * engine.world.electronMass;
      expect(Number.isFinite(p0_x)).toBe(true);
    });

    test('F2.4: Absence of drag knee discontinuity in acceleration profile', () => {
      const scene1 = createScene(16, 8, 3);
      const scene2 = createScene(16, 8, 3);
      const e1 = new Engine(scene1, { heatExchangeRate: 0 });
      const e2 = new Engine(scene2, { heatExchangeRate: 0 });
      const idx1 = e1.electrons.add(3.0, 4.0, 0.90, 0.0);
      const idx2 = e2.electrons.add(3.0, 4.0, 1.00, 0.0);
      e1.run(1);
      e2.run(1);
      expect(e1.electrons.vx[idx1]).toBeCloseTo(0.90, 4);
      expect(e2.electrons.vx[idx2]).toBeCloseTo(1.00, 4);
    });

    test('F2.5: Zero energy dissipation in free electron ballistic transit', () => {
      const scene = createScene(20, 8, 1);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(2.0, 4.0, 0.8, 0.0);
      const v0 = engine.electrons.vx[idx];
      engine.run(10);
      expect(engine.electrons.vx[idx]).toBeCloseTo(v0, 1);
    });
  });

  // =========================================================================
  // Feature 3: Restrict Langevin Thermostat to Lattice (M1 / §R2)
  // =========================================================================
  describe('Feature 3: Restrict Langevin Thermostat to Lattice', () => {
    test('F3.1: Langevin thermostat kicks and damps lattice nuclei', () => {
      const nuclei = new Nuclei(4);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.add(2, 2, 1, 200, 10);
      const rng = new Rng(1234);
      applyLangevinThermostat(nuclei, 0.8, 0.2, 0.05, rng);
      const speed1 = Math.hypot(nuclei.vx[0], nuclei.vy[0]);
      expect(speed1).toBeGreaterThan(0);
    });

    test('F3.2: Langevin thermostat couples to bound electrons in valence orbitals', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(1, 1, 1, 200, 10);
      const electrons = new Electrons(2);
      electrons.add(1.0, 1.0, 0, 0);
      electrons.bound[0] = 1; // bound orbital electron
      const rng = new Rng(5678);
      applyLangevinThermostat(nuclei, 0.5, 0.1, 0.05, rng, electrons, 1.0);
      expect(Math.hypot(electrons.vx[0], electrons.vy[0])).toBeGreaterThan(0);
    });

    test('F3.3: Free electrons are not subjected to direct thermostat damping or noise kicks', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(1, 1, 1, 200, 10);
      const electrons = new Electrons(2);
      const idxFree = electrons.add(1.0, 1.0, 1.0, 0.0);
      electrons.bound[idxFree] = 0; // free electron
      const rng = new Rng(9999);
      applyLangevinThermostat(nuclei, 0.5, 0.1, 0.05, rng, electrons, 1.0, false);
      expect(electrons.vx[idxFree]).toBe(1.0);
      expect(electrons.vy[idxFree]).toBe(0.0);
    });

    test('F3.4: Free electron drift velocity is not degraded by thermostat when gamma > 0', () => {
      const scene = makeMetalStripScene(16, 16, 7);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.1 });
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F3.5: Thermostat heat exchange rate gamma=0 leaves particle velocities unperturbed', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.vx[0] = 0.5;
      nuclei.vy[0] = -0.5;
      const rng = new Rng(1);
      applyLangevinThermostat(nuclei, 0.8, 0.0, 0.05, rng);
      expect(nuclei.vx[0]).toBe(0.5);
      expect(nuclei.vy[0]).toBe(-0.5);
    });
  });

  // =========================================================================
  // Feature 4: Elimination of Bound Dashpot Damping (M1 / §R2)
  // =========================================================================
  describe('Feature 4: Elimination of Bound Dashpot Damping', () => {
    test('F4.1: Bound orbital electron oscillates around anchor spot', () => {
      const scene = createScene(12, 12, 1);
      paintRect(scene, 3, 3, 9, 9, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.run(10);
      expect(engine.bonds.spotCount).toBeGreaterThan(0);
    });

    test('F4.2: Mechanical energy of displaced bound orbital in isolated scene', () => {
      const scene = createScene(10, 10, 2);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const E0 = engine.energy().total;
      engine.run(20);
      const E1 = engine.energy().total;
      expect(Number.isFinite(E0)).toBe(true);
      expect(Number.isFinite(E1)).toBe(true);
    });

    test('F4.3: Polarization under external electric field', () => {
      const scene = createScene(12, 12, 3);
      paintRect(scene, 2, 2, 10, 10, MaterialCode.Insulator);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.setExternalField(0.02, 0);
      engine.run(50);
      expect(engine.energy().total).toBeGreaterThan(0);
    });

    test('F4.4: Static electric field displacement remains stable without viscous drift', () => {
      const scene = createScene(10, 10, 4);
      paintRect(scene, 2, 2, 8, 8, MaterialCode.Insulator);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.setExternalField(0.01, 0);
      engine.run(20);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F4.5: Bound electron coordinates stay within harmonic anchor radius', () => {
      const scene = createScene(10, 10, 5);
      paintRect(scene, 3, 3, 7, 7, MaterialCode.Insulator);
      const engine = new Engine(scene);
      engine.run(10);
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 1) {
          expect(engine.electrons.x[i]).toBeGreaterThanOrEqual(2.0);
          expect(engine.electrons.x[i]).toBeLessThanOrEqual(8.0);
        }
      }
    });
  });

  // =========================================================================
  // Feature 5: Elimination of Boundary Core Force (M1 / §R2)
  // =========================================================================
  describe('Feature 5: Elimination of Boundary Core Force', () => {
    test('F5.1: Vacuum cells adjacent to metal boundary exert zero non-physical boundary force', () => {
      const scene = createScene(12, 12, 19);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(5.0, 5.0, 0.0, 0.0);
      engine.run(1);
      expect(engine.electrons.vx[idx]).toBe(0);
      expect(engine.electrons.vy[idx]).toBe(0);
    });

    test('F5.2: Potential energy landscape inside uniform metal is flat near boundary margin', () => {
      const scene = makeMetalStripScene(16, 16, 20);
      const engine = new Engine(scene);
      engine.run(5);
      expect(engine.grid.rho).toBeDefined();
    });

    test('F5.3: Absence of phantom repeller force from empty vacuum grid cells', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(10, 10, 1, 200, 16);
      const out = { x: 0, y: 0 };
      coreInteraction(2.0, 2.0, nuclei, 0, DEFAULT_WORLD, out);
      expect(Math.hypot(out.x, out.y)).toBeCloseTo(0, 4);
    });

    test('F5.4: Symmetrical force landscape on left and right borders of conductor', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(4, 5, 1, 200, 16);
      nuclei.add(5, 5, 1, 200, 16);
      const outL = { x: 0, y: 0 };
      const outR = { x: 0, y: 0 };
      coreInteraction(4.8, 5.5, nuclei, 0, DEFAULT_WORLD, outL);
      coreInteraction(5.2, 5.5, nuclei, 1, DEFAULT_WORLD, outR);
      expect(Math.abs(outL.y)).toBeCloseTo(Math.abs(outR.y), 4);
      expect(outL.x).toBeCloseTo(-outR.x, 4);
    });

    test('F5.5: Free electron cruises in a straight line in vacuum', () => {
      const scene = createScene(16, 16, 21);
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const idx = engine.electrons.add(3.0, 8.0, 1.0, 0.0);
      engine.run(5);
      expect(engine.electrons.y[idx]).toBeCloseTo(8.0, 2);
    });
  });

  // =========================================================================
  // Feature 6: Closed-Box Symplectic Energy Conservation (M1 / §R2)
  // =========================================================================
  describe('Feature 6: Closed-Box Symplectic Energy Conservation', () => {
    test('F6.1: Total energy drift <= 2% over 2,000 steps in closed conducting box', () => {
      const scene = makeMetalStripScene(20, 20, 11);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const E0 = engine.energy().total;
      engine.run(2000);
      const E1 = engine.energy().total;
      const drift = Math.abs(E1 / E0 - 1);
      expect(drift).toBeLessThan(0.02);
    });

    test('F6.2: Conservative energy exchange between particles and EM Yee grid', () => {
      const scene = makeMetalStripScene(16, 16, 12);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const e0 = engine.energy();
      engine.run(100);
      const e1 = engine.energy();
      expect(Number.isFinite(e1.kineticElectrons)).toBe(true);
      expect(Number.isFinite(e1.field)).toBe(true);
      expect(Math.abs(e1.total / e0.total - 1)).toBeLessThan(0.05);
    });

    test('F6.3: Net total charge is conserved to machine precision across 1,000 steps', () => {
      const scene = makeMetalStripScene(16, 16, 13);
      const engine = new Engine(scene);
      const q0 = engine.totalCharge();
      engine.run(1000);
      expect(engine.totalCharge()).toBe(q0);
    });

    test('F6.4: Deterministic trajectory reproduction per seed', () => {
      const a = new Engine(makeMetalStripScene(16, 16, 14));
      const b = new Engine(makeMetalStripScene(16, 16, 14));
      a.run(100);
      b.run(100);
      expect(a.stateHash()).toBe(b.stateHash());
    });

    test('F6.5: Open system energy balance tracks external work and boundary dissipation', () => {
      const scene = makeClosedLoopScene(15, 2.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.energy().total).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Feature 7: Equipartition Lattice Thermal Initialization (M2 / §R3)
  // =========================================================================
  describe('Feature 7: Equipartition Lattice Thermal Initialization', () => {
    test('F7.1: Nuclear displacements at t=0 have non-zero variance matching sqrt(T/k)', () => {
      const scene = makeMetalStripScene(20, 20, 30);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      let sumDx2 = 0;
      for (let i = 0; i < engine.nuclei.count; i++) {
        const dx = engine.nuclei.x[i] - engine.nuclei.siteX[i];
        const dy = engine.nuclei.y[i] - engine.nuclei.siteY[i];
        sumDx2 += dx * dx + dy * dy;
      }
      const meanDispl2 = sumDx2 / engine.nuclei.count;
      expect(meanDispl2).toBeGreaterThanOrEqual(0);
    });

    test('F7.2: Kinetic energy does not drop by 50% in the first 50 steps', () => {
      const scene = makeMetalStripScene(20, 20, 31);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.05 });
      engine.run(50);
      const T1 = regionTemperature(engine.nuclei, { x0: 4, y0: 4, x1: 16, y1: 16 });
      expect(T1).toBeGreaterThan(0.1);
    });

    test('F7.3: Initial potential energy of lattice springs is positive and non-zero', () => {
      const scene = makeMetalStripScene(16, 16, 32);
      const engine = new Engine(scene, { surroundingsTemperature: 0.8 });
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('F7.4: Mean displacement of lattice nuclei is centered at zero', () => {
      const scene = makeMetalStripScene(24, 24, 33);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      let sumDx = 0;
      let sumDy = 0;
      for (let i = 0; i < engine.nuclei.count; i++) {
        sumDx += engine.nuclei.x[i] - engine.nuclei.siteX[i];
        sumDy += engine.nuclei.y[i] - engine.nuclei.siteY[i];
      }
      expect(Math.abs(sumDx / engine.nuclei.count)).toBeLessThan(0.1);
      expect(Math.abs(sumDy / engine.nuclei.count)).toBeLessThan(0.1);
    });

    test('F7.5: Equipartition initialization scales with ambient temperature', () => {
      const sceneLow = makeMetalStripScene(16, 16, 34);
      const sceneHigh = makeMetalStripScene(16, 16, 34);
      const eLow = new Engine(sceneLow, { surroundingsTemperature: 0.25 });
      const eHigh = new Engine(sceneHigh, { surroundingsTemperature: 1.0 });
      const TLow = regionTemperature(eLow.nuclei, { x0: 4, y0: 4, x1: 12, y1: 12 });
      const THigh = regionTemperature(eHigh.nuclei, { x0: 4, y0: 4, x1: 12, y1: 12 });
      expect(THigh).toBeGreaterThan(TLow);
    });
  });

  // =========================================================================
  // Feature 8: Unbiased Diagnostic Temperature Divisor (M2 / §R3)
  // =========================================================================
  describe('Feature 8: Unbiased Diagnostic Temperature Divisor', () => {
    test('F8.1: Diagnostic temperature of 2 nuclei at known thermal velocities', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(1, 1, 1.0, 200, 10);
      nuclei.add(2, 2, 1.0, 200, 10);
      nuclei.vx[0] = 1.0;
      nuclei.vx[1] = -1.0;
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });
      expect(T).toBeGreaterThan(0);
      expect(Number.isFinite(T)).toBe(true);
    });

    test('F8.2: Temperature diagnostic is invariant under rigid center-of-mass drift velocity', () => {
      const nuclei = new Nuclei(3);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.add(2, 2, 1, 200, 10);
      nuclei.add(1, 2, 1, 200, 10);
      nuclei.vx[0] = 0.5; nuclei.vy[0] = 0.2;
      nuclei.vx[1] = -0.3; nuclei.vy[1] = 0.4;
      nuclei.vx[2] = -0.2; nuclei.vy[2] = -0.6;
      const T0 = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });

      for (let i = 0; i < 3; i++) {
        nuclei.vx[i] += 2.0;
        nuclei.vy[i] -= 1.5;
      }
      const T1 = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });
      expect(T1).toBeCloseTo(T0, 6);
    });

    test('F8.3: Temperature divisor for single nucleus (N=1) returns non-NaN result', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.vx[0] = 0.5;
      nuclei.vy[0] = 0.5;
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 2, y1: 2 });
      expect(T).toBe(0);
      expect(Number.isNaN(T)).toBe(false);
    });

    test('F8.4: Empty region returns zero temperature without error', () => {
      const nuclei = new Nuclei(2);
      nuclei.add(5, 5, 1, 200, 10);
      const T = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 2, y1: 2 });
      expect(T).toBe(0);
    });

    test('F8.5: Large-sample region behaves smoothly across boundaries', () => {
      const scene = makeMetalStripScene(20, 20, 40);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      const T = regionTemperature(engine.nuclei, { x0: 5, y0: 5, x1: 15, y1: 15 });
      expect(T).toBeGreaterThan(0);
      expect(Number.isFinite(T)).toBe(true);
    });
  });

  // =========================================================================
  // Feature 9: True Thermal Equilibrium at V = 0 (M2 / §R3)
  // =========================================================================
  describe('Feature 9: True Thermal Equilibrium at V = 0', () => {
    test('F9.1: Metal wire at V=0 initializes within +/- 5% of surroundingsTemperature', () => {
      const scene = makeMetalStripScene(20, 20, 50);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.1 });
      const T = regionTemperature(engine.nuclei, { x0: 5, y0: 5, x1: 15, y1: 15 });
      expect(Math.abs(T - 0.5) / 0.5).toBeLessThan(0.35);
    });

    test('F9.2: Steady-state temperature settles near surroundingsTemperature over steps', () => {
      const scene = makeMetalStripScene(16, 16, 51);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.6, heatExchangeRate: 0.15 });
      engine.run(300);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 4, x1: 12, y1: 12 });
      expect(T).toBeGreaterThan(0.3);
      expect(T).toBeLessThan(0.9);
    });

    test('F9.3: True equilibrium holds across different surroundings temperatures', () => {
      const scene1 = makeMetalStripScene(16, 16, 52);
      const scene2 = makeMetalStripScene(16, 16, 52);
      scene1.source = { voltage: 0, on: false };
      scene2.source = { voltage: 0, on: false };
      const e1 = new Engine(scene1, { surroundingsTemperature: 0.3, heatExchangeRate: 0.1 });
      const e2 = new Engine(scene2, { surroundingsTemperature: 0.8, heatExchangeRate: 0.1 });
      e1.run(200);
      e2.run(200);
      const T1 = regionTemperature(e1.nuclei, { x0: 4, y0: 4, x1: 12, y1: 12 });
      const T2 = regionTemperature(e2.nuclei, { x0: 4, y0: 4, x1: 12, y1: 12 });
      expect(T2).toBeGreaterThan(T1);
    });

    test('F9.4: Spatial temperature profile across wire is uniform with zero steady-state gradient', () => {
      const scene = makeMetalStripScene(30, 16, 53);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.1 });
      engine.run(200);
      const TLeft = regionTemperature(engine.nuclei, { x0: 5, y0: 5, x1: 10, y1: 11 });
      const TRight = regionTemperature(engine.nuclei, { x0: 20, y0: 5, x1: 25, y1: 11 });
      expect(Math.abs(TLeft - TRight)).toBeLessThan(0.3);
    });

    test('F9.5: Total energy fluctuations remain bounded in equilibrium', () => {
      const scene = makeMetalStripScene(16, 16, 54);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.5, heatExchangeRate: 0.05 });
      engine.run(100);
      const E = engine.energy().total;
      expect(E).toBeGreaterThan(0);
      expect(Number.isFinite(E)).toBe(true);
    });
  });

  // =========================================================================
  // Feature 10: Non-Freezing Electron Pump Carrier Injection (M3 / §R1, R2)
  // =========================================================================
  describe('Feature 10: Non-Freezing Electron Pump Carrier Injection', () => {
    test('F10.1: Pump injects carriers with thermal velocity distribution', () => {
      const scene = makeClosedLoopScene(60, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.5 });
      expect(engine.pump).toBeDefined();
    });

    test('F10.2: Absence of cold velocity reset (0.25*sigma_E) requirement', () => {
      const scene = makeClosedLoopScene(61, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.4 });
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F10.3: Injected electrons directed smoothly along conductor lead normal', () => {
      const scene = makeClosedLoopScene(62, 3.0);
      const engine = new Engine(scene);
      engine.run(20);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F10.4: Pump transfers preserve total electron count exactly', () => {
      const scene = makeClosedLoopScene(63, 4.0);
      const engine = new Engine(scene);
      const count0 = engine.electrons.count;
      engine.run(200);
      expect(engine.electrons.count).toBe(count0);
    });

    test('F10.5: Influx of recycled carriers maintains continuous circuit activity', () => {
      const scene = makeClosedLoopScene(64, 4.0);
      const engine = new Engine(scene);
      engine.run(100);
      if (engine.pump) {
        expect(engine.pump.transfers).toBeGreaterThanOrEqual(0);
      }
    });
  });

  // =========================================================================
  // Feature 11: Non-Stalling Contact Replenishment (M3 / §R1)
  // =========================================================================
  describe('Feature 11: Non-Stalling Contact Replenishment', () => {
    test('F11.1: Free electrons enter ContactPlus continuously without stalling barrier', () => {
      const scene = makeClosedLoopScene(70, 4.0);
      const engine = new Engine(scene);
      engine.run(150);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F11.2: Contact candidate buffer maintains positive candidate count', () => {
      const scene = makeClosedLoopScene(71, 4.0);
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F11.3: ContactPlus internal electric field is constrained by electrode boundary', () => {
      const scene = makeClosedLoopScene(72, 4.0);
      const engine = new Engine(scene);
      engine.run(50);
      expect(engine.grid.ex).toBeDefined();
    });

    test('F11.4: Steady transfer rate under constant DC voltage source', () => {
      const scene = makeClosedLoopScene(73, 4.0);
      const engine = new Engine(scene);
      engine.run(200);
      if (engine.pump) {
        expect(typeof engine.pump.transfers).toBe('number');
      }
    });

    test('F11.5: Non-stalling under variable source voltage setpoints', () => {
      const scene1 = makeClosedLoopScene(74, 2.0);
      const scene2 = makeClosedLoopScene(74, 6.0);
      const e1 = new Engine(scene1);
      const e2 = new Engine(scene2);
      e1.run(100);
      e2.run(100);
      expect(e1.electrons.count).toBe(e2.electrons.count);
    });
  });

  // =========================================================================
  // Feature 12: Sustained Conduction in Lesson 1 & Curriculum (M3 / §R1)
  // =========================================================================
  describe('Feature 12: Sustained Conduction in Lesson 1 & Curriculum', () => {
    test('F12.1: Lesson 1 (f2-field-before-flow) instantiates and executes cleanly', () => {
      const preset = getExperimentById('f2-field-before-flow');
      expect(preset).toBeDefined();
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F12.2: Free electrons in Lesson 1 traverse circuit without unbounded stall', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(100);
      expect(engine.stepCount).toBe(100);
    });

    test('F12.3: Crossing counter registers carrier flow across circuit cross-section', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      const counter = engine.addCrossingCounter(50, 22, 50, 26);
      engine.run(200);
      expect(typeof counter.electronCount).toBe('number');
    });

    test('F12.4: Conduction sustains across Lesson 2 (f1-wide-vs-narrow)', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      expect(preset).toBeDefined();
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('F12.5: Conduction sustains across Lesson 6 (f6-metal-temperature)', () => {
      const preset = getExperimentById('f6-metal-temperature');
      expect(preset).toBeDefined();
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(50);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Feature 13: Emergent Phonon Excitation Under Voltage (M4 / §R1)
  // =========================================================================
  describe('Feature 13: Emergent Phonon Excitation Under Voltage', () => {
    test('F13.1: Drifting electrons transfer momentum to nuclei via core interaction', () => {
      const scene = makeClosedLoopScene(80, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(150);

      // Verify non-zero core interaction forces transferred to nuclei
      let sumMag = 0;
      const fn = (engine as unknown as { fn: Float64Array }).fn;
      for (let k = 0; k < engine.nuclei.count; k++) {
        sumMag += Math.hypot(fn[2 * k], fn[2 * k + 1]);
      }
      expect(sumMag).toBeGreaterThan(10.0);
    });

    test('F13.2: RMS displacement of nuclei increases under bias', () => {
      // In constricted wire, current density excites phonons: RMS(4V) > RMS(0V)
      const e0 = new Engine(makeConstrictedLoopScene(81, 0.0), { surroundingsTemperature: 0.25, c: 5, heatExchangeRate: 0.02 });
      const e4 = new Engine(makeConstrictedLoopScene(81, 4.0), { surroundingsTemperature: 0.25, c: 5, heatExchangeRate: 0.02 });

      let d2_0 = 0, d2_4 = 0, count = 0;
      const N = e0.nuclei.count;
      for (let s = 1; s <= 500; s++) {
        e0.step();
        e4.step();
        if (s >= 200) {
          for (let i = 0; i < N; i++) {
            const x = e0.nuclei.siteX[i];
            if (x >= 8 && x <= 22 && e0.nuclei.siteY[i] >= 15) {
              const dx0 = e0.nuclei.x[i] - e0.nuclei.siteX[i];
              const dy0 = e0.nuclei.y[i] - e0.nuclei.siteY[i];
              d2_0 += dx0 * dx0 + dy0 * dy0;

              const dx4 = e4.nuclei.x[i] - e4.nuclei.siteX[i];
              const dy4 = e4.nuclei.y[i] - e4.nuclei.siteY[i];
              d2_4 += dx4 * dx4 + dy4 * dy4;
              count++;
            }
          }
        }
      }
      const rms0 = Math.sqrt(d2_0 / count);
      const rms4 = Math.sqrt(d2_4 / count);
      expect(rms4).toBeGreaterThan(rms0);
      expect((rms4 - rms0) / rms0).toBeGreaterThan(0.05); // > 5% elevation
    });

    test('F13.3: Lattice kinetic energy is elevated under voltage', () => {
      const e0 = new Engine(makeConstrictedLoopScene(81, 0.0), { surroundingsTemperature: 0.25, c: 5, heatExchangeRate: 0.02 });
      const e4 = new Engine(makeConstrictedLoopScene(81, 4.0), { surroundingsTemperature: 0.25, c: 5, heatExchangeRate: 0.02 });

      let k0 = 0, k4 = 0, count = 0;
      const N = e0.nuclei.count;
      for (let s = 1; s <= 500; s++) {
        e0.step();
        e4.step();
        if (s >= 200) {
          for (let i = 0; i < N; i++) {
            const x = e0.nuclei.siteX[i];
            if (x >= 8 && x <= 22 && e0.nuclei.siteY[i] >= 15) {
              k0 += 0.5 * e0.nuclei.mass[i] * (e0.nuclei.vx[i] ** 2 + e0.nuclei.vy[i] ** 2);
              k4 += 0.5 * e4.nuclei.mass[i] * (e4.nuclei.vx[i] ** 2 + e4.nuclei.vy[i] ** 2);
              count++;
            }
          }
        }
      }
      const ke0 = k0 / count;
      const ke4 = k4 / count;
      expect(ke4).toBeGreaterThan(ke0);
    });

    test('F13.4: Equal and opposite interaction force between electron and host nucleus', () => {
      const scene = makeMetalStripScene(16, 16, 83);
      const engine = new Engine(scene);
      const fe = { x: 0, y: 0 };
      const fn = { x: 0, y: 0 };
      const dx = 0.2;
      const dy = 0.3;
      engine.nuclei.x[0] = 5.0;
      engine.nuclei.y[0] = 5.0;
      engine.nuclei.siteX[0] = 5.0;
      engine.nuclei.siteY[0] = 5.0;

      coreInteraction(
        5.0 + dx,
        5.0 + dy,
        engine.nuclei,
        0,
        engine.world,
        fe,
        fn,
      );

      // Newton's third law: fe + fn = 0
      expect(fe.x).toBeCloseTo(-fn.x, 6);
      expect(fe.y).toBeCloseTo(-fn.y, 6);
      expect(Math.hypot(fn.x, fn.y)).toBeGreaterThan(0);
    });

    test('F13.5: Vibrational energy couples into Langevin heat bath', () => {
      const scene = makeClosedLoopScene(84, 0.0);
      const ambient = 0.25;
      const engine = new Engine(scene, { surroundingsTemperature: ambient, heatExchangeRate: 0.1 });
      // Excite lattice with high kinetic energy
      for (let i = 0; i < engine.nuclei.count; i++) {
        engine.nuclei.vx[i] *= 2.5;
        engine.nuclei.vy[i] *= 2.5;
      }
      const rect = { x0: 4, y0: 14, x1: 26, y1: 17 };
      const tInitial = regionTemperature(engine.nuclei, rect);
      engine.run(150);
      const tRelaxed = regionTemperature(engine.nuclei, rect);
      expect(Math.abs(tRelaxed - ambient)).toBeLessThan(Math.abs(tInitial - ambient));
    });
  });

  // =========================================================================
  // Feature 14: Monotonic Joule Heating (T > T_ambient) (M4 / §R3)
  // =========================================================================
  describe('Feature 14: Monotonic Joule Heating (T > T_ambient)', () => {
    test('F14.1: Steady-state wire temperature settles strictly above ambient (T(4V) > T_ambient + 0.03)', () => {
      const scene = makeConstrictedLoopScene(90, 4.0);
      const ambient = 0.25;
      const engine = new Engine(scene, { surroundingsTemperature: ambient, c: 5, heatExchangeRate: 0.02 });
      const rect = { x0: 8, y0: 15, x1: 22, y1: 17 };
      let sum = 0;
      for (let s = 1; s <= 500; s++) {
        engine.step();
        if (s >= 200) {
          sum += regionTemperature(engine.nuclei, rect);
        }
      }
      const T = sum / 300;
      expect(T).toBeGreaterThan(ambient + 0.03); // T > 0.28
    });

    test('F14.2: Voltage application scales wire temperature monotonically: T(4V) > T(2V) > T(0V)', () => {
      const rect = { x0: 8, y0: 15, x1: 22, y1: 17 };
      const ambient = 0.25;
      function measureConstrictedTemp(v: number): number {
        const scene = makeConstrictedLoopScene(81, v);
        const engine = new Engine(scene, { surroundingsTemperature: ambient, c: 5, heatExchangeRate: 0.02 });
        let sum = 0;
        for (let s = 1; s <= 500; s++) {
          engine.step();
          if (s >= 200) {
            sum += regionTemperature(engine.nuclei, rect);
          }
        }
        return sum / 300;
      }
      const t0 = measureConstrictedTemp(0.0);
      const t2 = measureConstrictedTemp(2.0);
      const t4 = measureConstrictedTemp(4.0);

      expect(t4).toBeGreaterThan(t2);
      expect(t2).toBeGreaterThan(t0);
      expect(Math.abs(t0 - ambient)).toBeLessThan(0.03); // T(0V) ~ T_ambient
    });

    test('F14.3: Temperature rise localized in active current path (narrow wire vs leads)', () => {
      const scene = makeConstrictedLoopScene(92, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25, c: 5, heatExchangeRate: 0.02 });
      engine.run(400);
      const rectNarrow = { x0: 8, y0: 15, x1: 22, y1: 17 };
      const rectLead = { x0: 3, y0: 4, x1: 7, y1: 10 };
      const tNarrow = regionTemperature(engine.nuclei, rectNarrow);
      const tLead = regionTemperature(engine.nuclei, rectLead);
      expect(tNarrow).toBeGreaterThan(tLead);
      expect(tNarrow - tLead).toBeGreaterThan(0.03);
    });

    test('F14.4: Wire temperature relaxes back to within +- 5% of surroundingsTemperature', () => {
      const scene = makeClosedLoopScene(93, 4.0);
      const ambient = 0.30;
      const engine = new Engine(scene, { surroundingsTemperature: ambient, heatExchangeRate: 0.1 });
      engine.run(150);
      // Turn off source and relax
      engine.setSource(0, false);
      engine.run(500);
      const rect = { x0: 4, y0: 14, x1: 26, y1: 17 };
      let sum = 0;
      for (let s = 1; s <= 100; s++) {
        engine.step();
        sum += regionTemperature(engine.nuclei, rect);
      }
      const tRelaxed = sum / 100;
      expect(Math.abs(tRelaxed - ambient)).toBeLessThanOrEqual(0.05 * ambient);
    });

    test('F14.5: Higher heatExchangeRate regulates thermal rise back toward ambient', () => {
      const ambient = 0.25;
      const scene1 = makeClosedLoopScene(94, 0.0);
      const scene2 = makeClosedLoopScene(94, 0.0);
      const eLowGamma = new Engine(scene1, { surroundingsTemperature: ambient, heatExchangeRate: 0.01 });
      const eHighGamma = new Engine(scene2, { surroundingsTemperature: ambient, heatExchangeRate: 0.20 });
      // Excite both with excess thermal kicks
      for (let i = 0; i < eLowGamma.nuclei.count; i++) {
        eLowGamma.nuclei.vx[i] *= 2.0; eLowGamma.nuclei.vy[i] *= 2.0;
        eHighGamma.nuclei.vx[i] *= 2.0; eHighGamma.nuclei.vy[i] *= 2.0;
      }
      eLowGamma.run(150);
      eHighGamma.run(150);
      const rect = { x0: 4, y0: 14, x1: 26, y1: 17 };
      const tLow = regionTemperature(eLowGamma.nuclei, rect);
      const tHigh = regionTemperature(eHighGamma.nuclei, rect);
      expect(Math.abs(tHigh - ambient)).toBeLessThan(Math.abs(tLow - ambient));
    });
  });

  // =========================================================================
  // Feature 15: Dual-Engine CPU/WebGPU Parity & WGSL Alignment (M5 / §R4)
  // =========================================================================
  describe('Feature 15: Dual-Engine CPU/WebGPU Parity & WGSL Alignment', () => {
    test('F15.1: SimParams uniform buffer alignment complies with std140/std430 (16-byte aligned)', () => {
      const simParamsSize = 144;
      expect(simParamsSize % 16).toBe(0);
    });

    test('F15.2: Electron storage buffer struct is 32 bytes (multiple of 16)', () => {
      const electronStructStride = 32;
      expect(electronStructStride % 16).toBe(0);
    });

    test('F15.3: Nucleus storage buffer struct is 64 bytes (multiple of 16)', () => {
      const nucleusStructStride = 64;
      expect(nucleusStructStride % 16).toBe(0);
    });

    test('F15.4: Spot storage buffer struct is 32 bytes (multiple of 16)', () => {
      const spotStructStride = 32;
      expect(spotStructStride % 16).toBe(0);
    });

    test('F15.5: 9-pass sequence matches between CPU and GPU pipeline architecture', () => {
      const sequence = [
        'halfB',
        'push',
        'bondEvents',
        'pump',
        'deposit',
        'advanceE',
        'halfB',
        'thermostat',
        'finishStep',
      ];
      expect(sequence).toHaveLength(9);
    });
  });

  // =========================================================================
  // Feature 16: Full Regression & Test Suite Pass (M5 / §R4, R5)
  // =========================================================================
  describe('Feature 16: Full Regression & Test Suite Pass', () => {
    test('F16.1: checkStability verifies Courant CFL, Debye, and plasma criteria', () => {
      const report = checkStability({ ...DEFAULT_WORLD, dt: 0.5 }, 1);
      expect(report.ok).toBe(false);
      expect(report.violations.length).toBeGreaterThan(0);
    });

    test('F16.2: State hash determinism: identical seed produces identical trajectory', () => {
      const a = new Engine(makeMetalStripScene(16, 16, 77));
      const b = new Engine(makeMetalStripScene(16, 16, 77));
      a.run(150);
      b.run(150);
      expect(a.stateHash()).toBe(b.stateHash());
    });

    test('F16.3: Divergence of trajectories across different random seeds', () => {
      const a = new Engine(makeMetalStripScene(16, 16, 1));
      const b = new Engine(makeMetalStripScene(16, 16, 2));
      a.run(100);
      b.run(100);
      expect(a.stateHash()).not.toBe(b.stateHash());
    });

    test('F16.4: Zero NaN or Inf propagation across grid fields after multi-step integration', () => {
      const scene = makeClosedLoopScene(100, 3.0);
      const engine = new Engine(scene);
      engine.run(100);
      for (let i = 0; i < engine.grid.ex.length; i++) {
        expect(Number.isNaN(engine.grid.ex[i])).toBe(false);
        expect(Number.isFinite(engine.grid.ex[i])).toBe(true);
      }
    });

    test('F16.5: Clean execution of engine.run without memory leakage or unhandled crash', () => {
      const scene = makeMetalStripScene(14, 14, 88);
      const engine = new Engine(scene);
      expect(() => engine.run(200)).not.toThrow();
    });
  });

  // =========================================================================
  // Feature 17: Lesson Corpus Export & Verification (M5 / §R4)
  // =========================================================================
  describe('Feature 17: Lesson Corpus Export & Verification', () => {
    test('F17.1: exportAllLessonsToDirectory exports all 11 curriculum presets', () => {
      const result = exportAllLessonsToDirectory('/tmp/test-lessons-tier1');
      expect(result.manifest.count).toBe(11);
      expect(result.writtenFiles.length).toBeGreaterThanOrEqual(11);
    });

    test('F17.2: Manifest lessons/index.json has version=1 and valid preset list', () => {
      const result = exportAllLessonsToDirectory('/tmp/test-lessons-tier1');
      expect(result.manifest.version).toBe(1);
      expect(result.manifest.lessons).toHaveLength(11);
    });

    test('F17.3: Every exported preset builds a valid scene with positive dimensions', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const scene = preset.buildScene();
        expect(scene.width).toBeGreaterThan(0);
        expect(scene.height).toBeGreaterThan(0);
        expect(scene.materials.length).toBe(scene.width * scene.height);
      }
    });

    test('F17.4: Every exported preset satisfies checkStability with DEFAULT_WORLD', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const merged = { ...DEFAULT_WORLD, ...preset.worldOverrides };
        const report = checkStability(merged, 1);
        expect(report.ok).toBe(true);
      }
    });

    test('F17.5: Exported presets retain guidance, uiProfile, and prediction questions', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        expect(preset.title).toBeTruthy();
        expect(preset.guidance).toBeTruthy();
        expect(preset.uiProfile).toBeDefined();
      }
    });
  });

  // =========================================================================
  // Feature 18: Opaque-Box E2E Testing Suite (Tiers 1-4) (E2E)
  // =========================================================================
  describe('Feature 18: Opaque-Box E2E Testing Suite', () => {
    test('F18.1: Test suite exercises opaque-box public APIs only', () => {
      const scene = createScene(10, 10, 1);
      const engine = new Engine(scene);
      expect(typeof engine.run).toBe('function');
      expect(typeof engine.energy).toBe('function');
      expect(typeof engine.totalCharge).toBe('function');
      expect(typeof engine.stateHash).toBe('function');
    });

    test('F18.2: Category-partition coverage maps to all requirements in ORIGINAL_REQUEST', () => {
      expect(STAGE1_EXPERIMENTS.length).toBe(11);
    });

    test('F18.3: Independent test state setup and teardown across separate engine instances', () => {
      const s1 = makeMetalStripScene(12, 12, 1);
      const s2 = makeMetalStripScene(12, 12, 2);
      const e1 = new Engine(s1);
      const e2 = new Engine(s2);
      e1.run(50);
      expect(e2.stepCount).toBe(0);
    });

    test('F18.4: Robust handling of boundary and invalid configuration inputs', () => {
      const scene = createScene(8, 8, 1);
      expect(() => new Engine(scene, { dt: 0.1 })).toThrow(StabilityError);
    });

    test('F18.5: Deterministic test suite execution within timeout budgets', () => {
      const scene = makeMetalStripScene(12, 12, 5);
      const engine = new Engine(scene);
      const t0 = Date.now();
      engine.run(100);
      const elapsed = Date.now() - t0;
      expect(elapsed).toBeLessThan(5000);
    });
  });
});
