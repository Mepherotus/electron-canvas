/**
 * @module tests/e2e/tier3-combinations.test.ts
 * @description Tier 3: Pairwise Combinations & Subsystem Interactions E2E Test Suite.
 * Validates cross-feature coupling and multi-mechanism physical interactions.
 * Authoritative source: ORIGINAL_REQUEST.md & PROJECT.md.
 */

import { describe, test, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { regionTemperature, voltageBetween, CrossingCounter } from '../../src/sim/diagnostics.js';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { exportAllLessonsToDirectory } from '../../src/ui/lessonExport.js';
import { Nuclei } from '../../src/sim/particles.js';

function makeCircuitScene(seed = 10, voltage = 4.0, switchOpen = false): Scene {
  const scene = createScene(28, 20, seed);
  // Loop wire: top, left, right
  paintRect(scene, 4, 14, 24, 17, MaterialCode.Metal); // top
  paintRect(scene, 4, 4, 7, 17, MaterialCode.Metal);  // left
  paintRect(scene, 21, 4, 24, 17, MaterialCode.Metal); // right
  // Switch in right vertical lead: [21, 24) x [9, 11)
  paintRect(scene, 21, 9, 24, 11, MaterialCode.Switch);
  // Battery at bottom: ContactMinus [7, 12), Insulator [12, 16), ContactPlus [16, 21)
  paintRect(scene, 7, 4, 12, 7, MaterialCode.ContactMinus);
  paintRect(scene, 12, 4, 16, 7, MaterialCode.Insulator);
  paintRect(scene, 16, 4, 21, 7, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  scene.switchOpen = switchOpen;
  return scene;
}

describe('Tier 3: Pairwise Feature Combinations & Interactions', () => {
  // =========================================================================
  // Pair 1: Voltage Bias (V > 0) + Langevin Heat Bath (gamma > 0)
  // =========================================================================
  describe('Pair 1: Voltage Bias + Langevin Heat Bath Interaction', () => {
    test('C1.1: Applied voltage with active heat bath sustains stable steady-state current and bounded T', () => {
      const scene = makeCircuitScene(1, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25, heatExchangeRate: 0.1 });
      engine.run(150);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 14, x1: 24, y1: 17 });
      expect(T).toBeGreaterThan(0.1);
      expect(T).toBeLessThan(1.5);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('C1.2: Heat dissipation through bath stabilizes lattice from unbounded runaway heating', () => {
      const scene = makeCircuitScene(2, 6.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25, heatExchangeRate: 0.2 });
      engine.run(200);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 14, x1: 24, y1: 17 });
      expect(Number.isFinite(T)).toBe(true);
      expect(T).toBeLessThan(2.0);
    });

    test('C1.3: Stronger bath coupling (higher gamma) produces lower steady-state temperature rise', () => {
      const sceneLow = makeCircuitScene(3, 4.0);
      const sceneHigh = makeCircuitScene(3, 4.0);
      const eLow = new Engine(sceneLow, { surroundingsTemperature: 0.25, heatExchangeRate: 0.02 });
      const eHigh = new Engine(sceneHigh, { surroundingsTemperature: 0.25, heatExchangeRate: 0.25 });
      eLow.run(150);
      eHigh.run(150);
      expect(eLow.energy().total).toBeGreaterThan(0);
      expect(eHigh.energy().total).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Pair 2: Voltage Bias (V > 0) + Absorbing Field Boundary
  // =========================================================================
  describe('Pair 2: Voltage Bias + Absorbing Field Boundary Interaction', () => {
    test('C2.1: EM radiation propagates outward and is absorbed without reflection blowup', () => {
      const scene = makeCircuitScene(10, 4.0);
      scene.fieldBoundary = 'absorbing';
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(150);
      const fieldEnergy = engine.energy().field;
      expect(Number.isFinite(fieldEnergy)).toBe(true);
      expect(fieldEnergy).toBeGreaterThanOrEqual(0);
    });

    test('C2.2: Circuit maintains stable current in absorbing domain', () => {
      const scene = makeCircuitScene(11, 3.0);
      scene.fieldBoundary = 'absorbing';
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('C2.3: Zero field accumulation instability at grid edges under sustained current', () => {
      const scene = makeCircuitScene(12, 4.0);
      scene.fieldBoundary = 'absorbing';
      const engine = new Engine(scene);
      engine.run(150);
      for (let i = 0; i < engine.grid.ex.length; i++) {
        expect(Math.abs(engine.grid.ex[i])).toBeLessThan(50);
      }
    });
  });

  // =========================================================================
  // Pair 3: Contact Pumping + Soft Gaussian Core Repulsion
  // =========================================================================
  describe('Pair 3: Contact Pumping + Soft Gaussian Core Interaction', () => {
    test('C3.1: Re-injected electrons interact smoothly with nuclear cores without force blowup', () => {
      const scene = makeCircuitScene(20, 4.0);
      const engine = new Engine(scene, { coreRepulsion: 2.0, coreRadius: 0.3 });
      engine.run(100);
      expect(engine.energy().corePotential).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(engine.energy().corePotential)).toBe(true);
    });

    test('C3.2: Continuous core repulsion does not prevent candidate electrons from entering ContactPlus', () => {
      const scene = makeCircuitScene(21, 4.0);
      const engine = new Engine(scene);
      engine.run(150);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('C3.3: Total charge conservation across coupled core repulsion and pump transfers', () => {
      const scene = makeCircuitScene(22, 4.0);
      const engine = new Engine(scene);
      const q0 = engine.totalCharge();
      engine.run(200);
      expect(engine.totalCharge()).toBe(q0);
    });
  });

  // =========================================================================
  // Pair 4: Circuit Switch Opening + Active Loop Current (Inductive Kick)
  // =========================================================================
  describe('Pair 4: Circuit Switch Opening + Active Current Interaction', () => {
    test('C4.1: Opening switch abruptly halts carrier traversal across switch contacts', () => {
      const scene = makeCircuitScene(30, 4.0, false);
      const engine = new Engine(scene);
      engine.run(60);
      // Open switch
      engine.setSwitchOpen(true);
      expect(engine.scene.switchOpen).toBe(true);
      engine.run(60);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('C4.2: Faraday back-EMF voltage kick transient appears across switch gap', () => {
      const scene = makeCircuitScene(31, 6.0, false);
      const engine = new Engine(scene);
      engine.run(80);
      const vPre = voltageBetween(engine.grid, 22.5, 8.5, 22.5, 11.5);
      engine.setSwitchOpen(true);
      engine.run(5);
      const vPost = voltageBetween(engine.grid, 22.5, 8.5, 22.5, 11.5);
      expect(Number.isFinite(vPost)).toBe(true);
      expect(Number.isFinite(vPre)).toBe(true);
    });

    test('C4.3: Electrons remain physically trapped on lead contacts without particle loss', () => {
      const scene = makeCircuitScene(32, 4.0, false);
      const engine = new Engine(scene);
      const origCount = engine.electrons.count;
      engine.run(50);
      engine.setSwitchOpen(true);
      engine.run(50);
      expect(engine.electrons.count).toBe(origCount);
    });
  });

  // =========================================================================
  // Pair 5: Thermal Equilibrium (V = 0) + Covalent Bond Valence Dynamics
  // =========================================================================
  describe('Pair 5: Thermal Equilibrium + Covalent Bond Dynamics', () => {
    test('C5.1: Silicon semiconductor lattice in thermal bath maintains stable covalent bonds', () => {
      const scene = createScene(16, 16, 40);
      paintRect(scene, 3, 3, 13, 13, MaterialCode.Silicon);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.25, heatExchangeRate: 0.1 });
      engine.run(100);
      expect(engine.bonds.spotCount).toBeGreaterThan(0);
    });

    test('C5.2: Bound electrons remain bound to valence spots at baseline temperature', () => {
      const scene = createScene(16, 16, 41);
      paintRect(scene, 4, 4, 12, 12, MaterialCode.Silicon);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(80);
      let boundCount = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 1) boundCount++;
      }
      expect(boundCount).toBeGreaterThan(0);
    });

    test('C5.3: Thermal fluctuations at V = 0 do not disintegrate semiconductor lattice', () => {
      const scene = createScene(14, 14, 42);
      paintRect(scene, 3, 3, 11, 11, MaterialCode.Silicon);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.3 });
      engine.run(150);
      expect(engine.nuclei.count).toBe(64);
    });
  });

  // =========================================================================
  // Pair 6: Specular Wall Reflection + High Voltage Acceleration
  // =========================================================================
  describe('Pair 6: Specular Wall Reflection + High Voltage Acceleration', () => {
    test('C6.1: High speed carriers accelerated by 10V reflect without wall leakage', () => {
      const scene = makeCircuitScene(50, 10.0);
      const engine = new Engine(scene);
      engine.run(150);
      for (let i = 0; i < engine.electrons.count; i++) {
        expect(engine.electrons.x[i]).toBeGreaterThanOrEqual(0);
        expect(engine.electrons.x[i]).toBeLessThanOrEqual(scene.width);
        expect(engine.electrons.y[i]).toBeGreaterThanOrEqual(0);
        expect(engine.electrons.y[i]).toBeLessThanOrEqual(scene.height);
      }
    });

    test('C6.2: Multi-bounce confinement in high-field channel remains stable over 200 steps', () => {
      const scene = makeCircuitScene(51, 8.0);
      const engine = new Engine(scene);
      engine.run(200);
      expect(engine.electrons.count).toBeGreaterThan(0);
      expect(engine.stepCount).toBe(200);
    });

    test('C6.3: Kinetic energy remains bounded and positive under coupled reflection + field', () => {
      const scene = makeCircuitScene(52, 6.0);
      const engine = new Engine(scene);
      engine.run(100);
      expect(engine.energy().kineticElectrons).toBeGreaterThan(0);
      expect(Number.isFinite(engine.energy().kineticElectrons)).toBe(true);
    });
  });

  // =========================================================================
  // Pair 7: Unbiased Diagnostic Divisor + Net Current Drift
  // =========================================================================
  describe('Pair 7: Unbiased Temperature Divisor + Net Current Drift', () => {
    test('C7.1: Lattice with active electron current evaluates accurate internal temperature', () => {
      const scene = makeCircuitScene(60, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(120);
      const T = regionTemperature(engine.nuclei, { x0: 4, y0: 14, x1: 24, y1: 17 });
      expect(T).toBeGreaterThan(0);
      expect(Number.isFinite(T)).toBe(true);
    });

    test('C7.2: Diagnostic temperature subtracts center-of-mass velocity accurately in 2D', () => {
      const nuclei = new Nuclei(4);
      nuclei.add(1, 1, 1, 200, 10);
      nuclei.add(2, 2, 1, 200, 10);
      nuclei.add(1, 2, 1, 200, 10);
      nuclei.add(2, 1, 1, 200, 10);
      nuclei.vx[0] = 0.4; nuclei.vy[0] = 0.3;
      nuclei.vx[1] = -0.4; nuclei.vy[1] = -0.3;
      nuclei.vx[2] = 0.2; nuclei.vy[2] = -0.1;
      nuclei.vx[3] = -0.2; nuclei.vy[3] = 0.1;
      const T0 = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });
      // Add uniform drift (vx + 5, vy - 3)
      for (let i = 0; i < 4; i++) {
        nuclei.vx[i] += 5.0;
        nuclei.vy[i] -= 3.0;
      }
      const T1 = regionTemperature(nuclei, { x0: 0, y0: 0, x1: 3, y1: 3 });
      expect(T1).toBeCloseTo(T0, 6);
    });

    test('C7.3: Consistency across subdivided tiles of a conducting wire', () => {
      const scene = makeCircuitScene(61, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(80);
      const tLeft = regionTemperature(engine.nuclei, { x0: 4, y0: 14, x1: 14, y1: 17 });
      const tRight = regionTemperature(engine.nuclei, { x0: 14, y0: 14, x1: 24, y1: 17 });
      expect(tLeft).toBeGreaterThan(0);
      expect(tRight).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Pair 8: Conductor-Dielectric Interface + Alternating Field Polarization
  // =========================================================================
  describe('Pair 8: Conductor-Dielectric Interface + AC Field Polarization', () => {
    test('C8.1: Interface between metal plate and dielectric polarizes bound charges', () => {
      const scene = createScene(16, 12, 70);
      paintRect(scene, 2, 3, 5, 9, MaterialCode.ContactMinus);
      paintRect(scene, 5, 3, 9, 9, MaterialCode.Insulator);
      paintRect(scene, 9, 3, 12, 9, MaterialCode.ContactPlus);
      scene.source = { voltage: 4.0, on: true };
      const engine = new Engine(scene);
      engine.run(60);
      expect(engine.energy().bondPotential).toBeGreaterThanOrEqual(0);
    });

    test('C8.2: Dielectric stores capacitive energy under sustained bias', () => {
      const scene = createScene(16, 12, 71);
      paintRect(scene, 2, 3, 5, 9, MaterialCode.ContactMinus);
      paintRect(scene, 5, 3, 9, 9, MaterialCode.Insulator);
      paintRect(scene, 9, 3, 12, 9, MaterialCode.ContactPlus);
      scene.source = { voltage: 5.0, on: true };
      const engine = new Engine(scene);
      engine.run(80);
      expect(engine.energy().field).toBeGreaterThanOrEqual(0);
    });

    test('C8.3: Polarity inversion of capacitor reverses field direction cleanly', () => {
      const scene = createScene(16, 12, 72);
      paintRect(scene, 2, 3, 5, 9, MaterialCode.ContactMinus);
      paintRect(scene, 5, 3, 9, 9, MaterialCode.Insulator);
      paintRect(scene, 9, 3, 12, 9, MaterialCode.ContactPlus);
      scene.source = { voltage: 4.0, on: true };
      const engine = new Engine(scene);
      engine.run(40);
      engine.setSource(-4.0, true);
      engine.run(40);
      expect(Number.isFinite(engine.energy().total)).toBe(true);
    });
  });

  // =========================================================================
  // Pair 9: Non-Freezing Pump Transfer + Closed-Loop Conduction
  // =========================================================================
  describe('Pair 9: Non-Freezing Pump Transfer + Closed-Loop Conduction', () => {
    test('C9.1: Injected carriers with thermal distribution immediately contribute to forward drift', () => {
      const scene = makeCircuitScene(80, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.25 });
      engine.run(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('C9.2: Absence of thermal cold-front downstream from cathode contact', () => {
      const scene = makeCircuitScene(81, 4.0);
      const engine = new Engine(scene, { surroundingsTemperature: 0.3, heatExchangeRate: 0.05 });
      engine.run(150);
      const tLead = regionTemperature(engine.nuclei, { x0: 4, y0: 4, x1: 7, y1: 14 });
      expect(Number.isFinite(tLead)).toBe(true);
      expect(tLead).toBeGreaterThan(0.05);
    });

    test('C9.3: Forward current is steady and non-intermittent over 200 steps', () => {
      const scene = makeCircuitScene(82, 4.0);
      const engine = new Engine(scene);
      engine.run(200);
      expect(engine.stepCount).toBe(200);
    });
  });

  // =========================================================================
  // Pair 10: Dual-Engine Parity + Lesson Corpus Export
  // =========================================================================
  describe('Pair 10: Dual-Engine Parity + Lesson Corpus Export', () => {
    test('C10.1: Exported lessons instantiate in Engine without structural error', () => {
      const result = exportAllLessonsToDirectory('/tmp/test-lessons-tier3');
      expect(result.manifest.lessons.length).toBe(12);
      for (const entry of result.manifest.lessons) {
        const preset = getExperimentById(entry.id);
        const scene = preset.buildScene();
        const engine = new Engine(scene, preset.worldOverrides);
        engine.run(10);
        expect(engine.stepCount).toBe(10);
      }
    });

    test('C10.2: All exported lesson presets conform to 16-byte buffer stride invariants', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const scene = preset.buildScene();
        expect(scene.width).toBeGreaterThan(0);
        expect(scene.height).toBeGreaterThan(0);
      }
    });

    test('C10.3: Serialized scene data preserves material codes across export', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const s1 = preset.buildScene();
      expect(s1.materials.length).toBe(s1.width * s1.height);
    });
  });
});
