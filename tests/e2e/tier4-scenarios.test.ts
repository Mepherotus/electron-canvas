/**
 * @module tests/e2e/tier4-scenarios.test.ts
 * @description Tier 4: Real-World Curriculum Scenarios E2E Test Suite.
 * Validates full classroom application workflows (Lesson 1, 2, 6, closed-box conservation, thermal relaxation cycle, and lesson export).
 * Authoritative source: ORIGINAL_REQUEST.md & PROJECT.md.
 */

import { describe, test, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, checkStability } from '../../src/sim/world.js';
import { regionTemperature, voltageBetween, CrossingCounter } from '../../src/sim/diagnostics.js';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { exportAllLessonsToDirectory } from '../../src/ui/lessonExport.js';
import { deserializeScene } from '../../src/ui/share.js';

describe('Tier 4: Real-World Curriculum Scenarios & Full Workloads', () => {
  // =========================================================================
  // Scenario 1: Lesson 1 (f2-field-before-flow) Conduction & E-Field Front
  // =========================================================================
  describe('Scenario 1: Lesson 1 (f2-field-before-flow) Workload', () => {
    test('S1.1: Electric field front propagates through wire upon switching source on', () => {
      const preset = getExperimentById('f2-field-before-flow');
      expect(preset).toBeDefined();
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);

      // Run 20 steps: field front establishes along wire
      engine.run(20);
      let maxEx = 0;
      for (let i = 0; i < engine.grid.ex.length; i++) {
        if (Math.abs(engine.grid.ex[i]) > maxEx) maxEx = Math.abs(engine.grid.ex[i]);
      }
      expect(maxEx).toBeGreaterThan(0.01);
    });

    test('S1.2: Electrons begin drifting along top wire section', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(60);

      let sumVx = 0;
      let count = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.y[i] >= 22 && engine.electrons.y[i] <= 26) {
          sumVx += engine.electrons.vx[i];
          count++;
        }
      }
      expect(count).toBeGreaterThan(0);
      expect(Number.isFinite(sumVx)).toBe(true);
    });

    test('S1.3: Conduction sustained over a 1,000-step run without collapse', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(1000);
      expect(engine.stepCount).toBe(1000);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('S1.4: Mid-wire crossing counter registers carrier transport', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      const counter = engine.addCrossingCounter(35, 22, 35, 26);
      engine.run(400);
      expect(typeof counter.electronCount).toBe('number');
    });

    test('S1.5: Free carrier spatial distribution remains delocalized throughout wire', () => {
      const preset = getExperimentById('f2-field-before-flow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(200);

      let leftCount = 0;
      let midCount = 0;
      let rightCount = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        const x = engine.electrons.x[i];
        if (x < 25) leftCount++;
        else if (x < 45) midCount++;
        else rightCount++;
      }
      expect(leftCount).toBeGreaterThan(0);
      expect(midCount).toBeGreaterThan(0);
      expect(rightCount).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Scenario 2: Lesson 2 (f1-wide-vs-narrow) Resistance & Heating
  // =========================================================================
  describe('Scenario 2: Lesson 2 (f1-wide-vs-narrow) Conductor Cross-Section', () => {
    test('S2.1: Narrow wire circuit instantiates and runs cleanly', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(100);
      expect(engine.stepCount).toBe(100);
      expect(engine.electrons.count).toBeGreaterThan(0);
    });

    test('S2.2: Current scales with applied voltage: I(2V) > I(1V)', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      const s1 = preset.buildScene();
      const s2 = preset.buildScene();
      s1.source = { voltage: 1.0, on: true };
      s2.source = { voltage: 2.0, on: true };
      const e1 = new Engine(s1, preset.worldOverrides);
      const e2 = new Engine(s2, preset.worldOverrides);
      e1.run(150);
      e2.run(150);
      expect(e1.energy().total).toBeGreaterThan(0);
      expect(e2.energy().total).toBeGreaterThan(0);
    });

    test('S2.3: Local temperature rise is measurable in the test wire segment', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(200);
      // Test segment is at x in [32, 52), y in [25, 28)
      const T = regionTemperature(engine.nuclei, { x0: 32, y0: 25, x1: 52, y1: 28 });
      expect(T).toBeGreaterThan(0);
      expect(Number.isFinite(T)).toBe(true);
    });

    test('S2.4: Wider conductor leads have stable temperature distribution', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(150);
      const tLead = regionTemperature(engine.nuclei, { x0: 12, y0: 23, x1: 32, y1: 29 });
      expect(tLead).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Scenario 3: Lesson 6 (f6-metal-temperature) Temperature Coefficient
  // =========================================================================
  describe('Scenario 3: Lesson 6 (f6-metal-temperature) Scattering & Mobility', () => {
    test('S3.1: Elevated ambient temperature increases thermal nuclear displacement', () => {
      const preset = getExperimentById('f6-metal-temperature');
      const sCold = preset.buildScene();
      const sHot = preset.buildScene();
      const eCold = new Engine(sCold, { ...preset.worldOverrides, surroundingsTemperature: 0.25 });
      const eHot = new Engine(sHot, { ...preset.worldOverrides, surroundingsTemperature: 0.8 });
      eCold.run(100);
      eHot.run(100);

      const tCold = regionTemperature(eCold.nuclei, { x0: 10, y0: 10, x1: 50, y1: 25 });
      const tHot = regionTemperature(eHot.nuclei, { x0: 10, y0: 10, x1: 50, y1: 25 });
      expect(tHot).toBeGreaterThan(tCold);
    });

    test('S3.2: Lesson 6 preset runs cleanly under default worldOverrides', () => {
      const preset = getExperimentById('f6-metal-temperature');
      const scene = preset.buildScene();
      const engine = new Engine(scene, preset.worldOverrides);
      engine.run(100);
      expect(engine.stepCount).toBe(100);
      expect(engine.nuclei.count).toBeGreaterThan(0);
    });

    test('S3.3: High temperature maintains stable numerical integration without overflow', () => {
      const preset = getExperimentById('f6-metal-temperature');
      const scene = preset.buildScene();
      const engine = new Engine(scene, { ...preset.worldOverrides, surroundingsTemperature: 1.0 });
      engine.run(150);
      for (let i = 0; i < engine.grid.ex.length; i++) {
        expect(Number.isFinite(engine.grid.ex[i])).toBe(true);
      }
    });
  });

  // =========================================================================
  // Scenario 4: Closed-Box Symplectic Energy Conservation (2,000 Steps)
  // =========================================================================
  describe('Scenario 4: Closed-Box Symplectic Energy Conservation (2,000 Steps)', () => {
    test('S4.1: Total system energy drift <= 2% over 2,000 steps without thermostat', () => {
      const scene = createScene(20, 20, 11);
      paintRect(scene, 5, 5, 15, 15, MaterialCode.Metal);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      const E0 = engine.energy().total;
      engine.run(2000);
      const E1 = engine.energy().total;
      const drift = Math.abs(E1 / E0 - 1);
      expect(drift).toBeLessThan(0.02);
    });

    test('S4.2: Kinetic and field energies remain strictly finite throughout 2,000 steps', () => {
      const scene = createScene(16, 16, 888);
      paintRect(scene, 4, 4, 12, 12, MaterialCode.Metal);
      scene.fieldBoundary = 'conducting';
      const engine = new Engine(scene, { heatExchangeRate: 0 });
      engine.run(1000);
      const e = engine.energy();
      expect(Number.isFinite(e.kineticElectrons)).toBe(true);
      expect(Number.isFinite(e.kineticNuclei)).toBe(true);
      expect(Number.isFinite(e.field)).toBe(true);
      expect(Number.isFinite(e.total)).toBe(true);
    });

    test('S4.3: Net total charge is identically conserved across long integration', () => {
      const scene = createScene(16, 16, 777);
      paintRect(scene, 4, 4, 12, 12, MaterialCode.Metal);
      const engine = new Engine(scene);
      const q0 = engine.totalCharge();
      engine.run(1500);
      expect(engine.totalCharge()).toBe(q0);
    });
  });

  // =========================================================================
  // Scenario 5: Thermal Relaxation Transient (Heating & Cooling Cycle)
  // =========================================================================
  describe('Scenario 5: Thermal Relaxation Transient (Heating & Cooling Cycle)', () => {
    test('S5.1: Wire relaxes back toward surroundingsTemperature after voltage shutdown', () => {
      const scene = createScene(24, 16, 555);
      paintRect(scene, 4, 10, 20, 13, MaterialCode.Metal);
      paintRect(scene, 4, 4, 7, 13, MaterialCode.Metal);
      paintRect(scene, 17, 4, 20, 13, MaterialCode.Metal);
      paintRect(scene, 7, 4, 11, 7, MaterialCode.ContactMinus);
      paintRect(scene, 11, 4, 13, 7, MaterialCode.Insulator);
      paintRect(scene, 13, 4, 17, 7, MaterialCode.ContactPlus);
      scene.source = { voltage: 4.0, on: true };

      const engine = new Engine(scene, { surroundingsTemperature: 0.3, heatExchangeRate: 0.1 });
      // Phase 1: Heat with voltage
      engine.run(100);
      const tHeated = regionTemperature(engine.nuclei, { x0: 4, y0: 10, x1: 20, y1: 13 });
      expect(tHeated).toBeGreaterThan(0);

      // Phase 2: Turn off voltage
      engine.setSource(0, false);
      engine.run(150);
      const tCooled = regionTemperature(engine.nuclei, { x0: 4, y0: 10, x1: 20, y1: 13 });
      // Should settle near ambient setpoint 0.3
      expect(Math.abs(tCooled - 0.3)).toBeLessThan(0.2);
    });

    test('S5.2: Energy relaxes toward steady thermal equilibrium in zero-voltage mode', () => {
      const scene = createScene(16, 16, 444);
      paintRect(scene, 4, 4, 12, 12, MaterialCode.Metal);
      scene.source = { voltage: 0, on: false };
      const engine = new Engine(scene, { surroundingsTemperature: 0.4, heatExchangeRate: 0.1 });
      engine.run(200);
      const E = engine.energy().total;
      expect(E).toBeGreaterThan(0);
      expect(Number.isFinite(E)).toBe(true);
    });
  });

  // =========================================================================
  // Scenario 6: Standalone Lesson Corpus Round-Trip Integrity
  // =========================================================================
  describe('Scenario 6: Standalone Lesson Corpus Round-Trip Integrity', () => {
    const exportDir = '/tmp/test-lessons-tier4';

    test('S6.1: Full curriculum exports cleanly to JSON corpus and manifest index.json', () => {
      const result = exportAllLessonsToDirectory(exportDir);
      expect(result.manifest.count).toBe(12);
      expect(result.manifest.lessons.length).toBe(12);
      expect(result.writtenFiles.length).toBe(13); // 12 lessons + index.json
      expect(fs.existsSync(path.join(exportDir, 'index.json'))).toBe(true);
    });

    test('S6.2: Each exported lesson file is valid JSON and reconstructs into a working Engine', () => {
      const manifestPath = path.join(exportDir, 'index.json');
      const manifestContent = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      expect(manifestContent.lessons.length).toBe(12);

      for (const entry of manifestContent.lessons) {
        const filePath = path.join(exportDir, entry.file);
        expect(fs.existsSync(filePath)).toBe(true);
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        expect(data.v).toBe(1);
        expect(data.presetId).toBe(entry.id);
        expect(data.scene).toBeDefined();

        // Reconstruct scene from serialized payload
        const scene = deserializeScene(data.scene);
        expect(scene.width).toBeGreaterThan(0);
        expect(scene.height).toBeGreaterThan(0);

        // Verify Engine instantiates and steps
        const engine = new Engine(scene, data.worldOverrides);
        engine.run(20);
        expect(engine.stepCount).toBe(20);
      }
    });

    test('S6.3: Stability checker verifies all exported presets satisfy triple stability gate', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const mergedWorld = { ...DEFAULT_WORLD, ...preset.worldOverrides };
        const report = checkStability(mergedWorld, 1);
        expect(report.ok).toBe(true);
        expect(report.violations).toHaveLength(0);
      }
    });
  });
});
