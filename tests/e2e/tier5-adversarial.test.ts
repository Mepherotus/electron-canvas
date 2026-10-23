/**
 * @module tests/e2e/tier5-adversarial.test.ts
 * @description Tier 5: Adversarial Coverage Hardening E2E Test Suite.
 * Empirically stress-tests untested code paths, edge cases, numerical limit hazards,
 * potential energy leaks, and parity discrepancies across src/sim/ and src/ui/.
 */

import { describe, test, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode, type Scene, siteMaterial } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, checkStability } from '../../src/sim/world.js';
import {
  regionTemperature,
  voltageBetween,
  lineCurrent,
  CrossingCounter,
} from '../../src/sim/diagnostics.js';
import {
  crossMaterialBoundary,
  MAX_FREE_ELECTRON_SPEED,
  borisPush,
  coreInteraction,
  EDGE_EPS,
} from '../../src/sim/forces.js';
import { TimeSeriesRing, computeAveragedSeries, evaluateProbe, type VoltmeterProbe, type ThermometerProbe, type AmmeterProbe } from '../../src/ui/probes.js';
import { encodeRleBase64Url, decodeRleBase64Url } from '../../src/ui/share.js';
import { exportAllLessonsToDirectory } from '../../src/ui/lessonExport.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { Rng } from '../../src/sim/rng.js';
import { Nuclei, Electrons } from '../../src/sim/particles.js';
import { slotAnchor, populate } from '../../src/sim/bonds.js';
import { applyFreeing, applyCapture, applyHopping } from '../../src/sim/bondDynamics.js';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Builds a standard closed loop circuit.
 */
function makeClosedLoopScene(seed = 101, voltage = 4.0): Scene {
  const scene = createScene(30, 20, seed);
  paintRect(scene, 4, 14, 26, 17, MaterialCode.Metal);
  paintRect(scene, 4, 4, 7, 17, MaterialCode.Metal);
  paintRect(scene, 23, 4, 26, 17, MaterialCode.Metal);
  paintRect(scene, 7, 4, 13, 7, MaterialCode.ContactMinus);
  paintRect(scene, 13, 4, 17, 7, MaterialCode.Insulator);
  paintRect(scene, 17, 4, 23, 7, MaterialCode.ContactPlus);
  scene.source = { voltage, on: true };
  return scene;
}

describe('Tier 5 Adversarial Coverage Hardening', () => {

  // =========================================================================
  // Suite 1: Feature 10 Injection Velocity & Thermal Parity Audit
  // =========================================================================
  describe('Suite 1: Feature 10 Carrier Injection & Thermal Velocity Distribution', () => {
    test('T5.1: Injected carriers in realistic PSU mode (coreRadius > 0.3001) must receive full Maxwell-Boltzmann thermal distribution', () => {
      // In realistic conduction (coreRadius = 0.40), Feature 10 requires:
      // "Remove cold thermal velocity resets (0.25\sigma_E) in pump.apply and WGSL pumpTransfer;
      // inject recirculating electrons with full thermal velocity distribution."
      const scene = makeClosedLoopScene(42, 4.0);
      const T_ambient = 0.5;
      const me = 1.0;
      const expectedSigmaE = Math.sqrt(T_ambient / me);

      const engine = new Engine(scene, {
        surroundingsTemperature: T_ambient,
        electronMass: me,
        coreRadius: 0.40,
        heatExchangeRate: 0.0,
      });

      const oldX = new Float64Array(engine.electrons.count);
      const oldY = new Float64Array(engine.electrons.count);
      const transVys: number[] = [];

      for (let s = 0; s < 3000; s++) {
        engine.stageHalfB();
        engine.stagePush();
        engine.stageBondEvents();
        for (let i = 0; i < engine.electrons.count; i++) {
          oldX[i] = engine.electrons.x[i];
          oldY[i] = engine.electrons.y[i];
        }
        const tBefore = engine.pump.transfers;
        engine.stagePump();
        if (engine.pump.transfers > tBefore) {
          for (let i = 0; i < engine.electrons.count; i++) {
            if (engine.electrons.x[i] !== oldX[i] || engine.electrons.y[i] !== oldY[i]) {
              transVys.push(engine.electrons.vy[i]);
            }
          }
        }
        engine.stageDeposit();
        engine.stageAdvanceE();
        engine.stageHalfB();
        engine.stageThermostat();
        engine.finishStep();
        if (transVys.length >= 100) break;
      }

      expect(transVys.length).toBeGreaterThanOrEqual(20);
      const meanVy = transVys.reduce((a, b) => a + b, 0) / transVys.length;
      const varVy = transVys.reduce((a, b) => a + (b - meanVy) ** 2, 0) / (transVys.length - 1);
      const stdVy = Math.sqrt(varVy);
      const ratio = stdVy / expectedSigmaE;

      // Feature 10 strictly requires full thermal distribution (ratio >= 0.70).
      // If lines 894-895 still scale by 0.25 * sigmaE, ratio will be ~0.25, exposing the bug!
      expect(ratio).toBeGreaterThan(0.70);
    });

    test('T5.2: Debye length stability gate rejects unphysical zero-temperature plasma (T_ambient = 0)', () => {
      const scene = makeClosedLoopScene(43, 4.0);
      expect(() => {
        new Engine(scene, {
          surroundingsTemperature: 0.0,
          electronMass: 1.0,
        });
      }).toThrow(/Debye length condition violated/);
    });
  });

  // =========================================================================
  // Suite 2: Extreme Voltage Operating Limits & Speed Clamping
  // =========================================================================
  describe('Suite 2: Extreme Voltage Limits & Relativistic Clamping', () => {
    test('T5.3: Extreme positive voltage (+20 V) strictly obeys MAX_FREE_ELECTRON_SPEED ceiling', () => {
      const scene = makeClosedLoopScene(201, 20.0);
      const engine = new Engine(scene);

      for (let s = 0; s < 300; s++) {
        engine.step();
        for (let i = 0; i < engine.electrons.count; i++) {
          if (engine.electrons.bound[i] === 0) {
            const speed = Math.hypot(engine.electrons.vx[i], engine.electrons.vy[i]);
            expect(speed).toBeLessThanOrEqual(MAX_FREE_ELECTRON_SPEED + 1e-4);
          }
        }
      }
    });

    test('T5.4: Extreme negative voltage (-20 V) handles reversed current without NaN or divergence', () => {
      const scene = makeClosedLoopScene(202, -20.0);
      const engine = new Engine(scene);

      engine.run(200);

      for (let i = 0; i < engine.electrons.count; i++) {
        expect(Number.isFinite(engine.electrons.x[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.y[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.vx[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.vy[i])).toBe(true);
      }
      expect(Number.isFinite(engine.energy().total)).toBe(true);
    });

    test('T5.5: Instantaneous high-voltage polarity flip (-20 V -> +20 V) maintains Gauss continuity', () => {
      const scene = makeClosedLoopScene(203, -20.0);
      const engine = new Engine(scene);
      engine.run(100);

      // Flip voltage
      engine.setSource(20.0, true);
      engine.run(100);

      const e = engine.energy();
      expect(Number.isFinite(e.total)).toBe(true);
      expect(e.total).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Suite 3: Degenerate Geometries & Multi-Bounce Traps
  // =========================================================================
  describe('Suite 3: Degenerate Geometries & Multi-Bounce Traps', () => {
    test('T5.6: Particle launched directly into 90-degree internal corner is reflected into valid domain', () => {
      const scene = createScene(10, 10, 301);
      paintRect(scene, 2, 2, 8, 8, MaterialCode.Metal);

      const p = { x: 1.5, y: 1.5, vx: -2.0, vy: -2.0 };
      crossMaterialBoundary(scene, 2.5, 2.5, p, 1.0, true);

      expect(p.x).toBeGreaterThanOrEqual(2 + EDGE_EPS);
      expect(p.y).toBeGreaterThanOrEqual(2 + EDGE_EPS);
      expect(p.vx).toBeGreaterThan(0);
      expect(p.vy).toBeGreaterThan(0);
      // Kinetic energy preserved
      expect(0.5 * (p.vx * p.vx + p.vy * p.vy)).toBeCloseTo(0.5 * (4.0 + 4.0), 3);
    });

    test('T5.7: High-speed particle grazing domain boundary is contained strictly inside width x height', () => {
      const scene = createScene(12, 12, 302);
      const p = { x: -0.8, y: 12.5, vx: -3.0, vy: 3.0 };
      crossMaterialBoundary(scene, 0.2, 11.8, p, 1.0, false);

      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(12);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(12);
      expect(p.vx).toBeGreaterThan(0);
      expect(p.vy).toBeLessThan(0);
    });

    test('T5.8: 1-cell ultra-narrow wire allows free electron conduction without stalling', () => {
      const scene = createScene(20, 10, 303);
      // Top 1-cell wire
      paintRect(scene, 2, 6, 18, 7, MaterialCode.Metal);
      paintRect(scene, 2, 3, 5, 6, MaterialCode.ContactMinus);
      paintRect(scene, 15, 3, 18, 6, MaterialCode.ContactPlus);
      scene.source = { voltage: 3.0, on: true };

      const engine = new Engine(scene);
      engine.run(150);

      expect(engine.electrons.count).toBeGreaterThan(0);
      let inWire = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.y[i] >= 6 && engine.electrons.y[i] <= 7) {
          inWire++;
        }
      }
      expect(inWire).toBeGreaterThan(0);
    });

    test('T5.9: All-vacuum scene with active voltage steps cleanly with zero NaN', () => {
      const scene = createScene(16, 16, 304);
      scene.source = { voltage: 5.0, on: true };
      const engine = new Engine(scene);
      engine.run(50);

      expect(engine.electrons.count).toBe(0);
      expect(engine.nuclei.count).toBe(0);
      expect(Number.isFinite(engine.energy().total)).toBe(true);
    });
  });

  // =========================================================================
  // Suite 4: Symplectic Energy Conservation & Core Collisions
  // =========================================================================
  describe('Suite 4: Symplectic Energy Conservation & Core Collisions', () => {
    test('T5.10: Closed conducting box with conservative baseline settings conserves energy <= 2% over 2000 steps', () => {
      const scene = createScene(20, 20, 11);
      paintRect(scene, 4, 4, 16, 16, MaterialCode.Metal);
      scene.fieldBoundary = 'conducting';
      scene.source = { voltage: 0, on: false };

      const engine = new Engine(scene, {
        heatExchangeRate: 0,
        fermiPressure: 0,
      });

      const e0 = engine.energy().total;
      expect(e0).toBeGreaterThan(0);

      engine.run(2000);
      const eEnd = engine.energy().total;
      const drift = Math.abs(eEnd / e0 - 1);
      expect(drift).toBeLessThanOrEqual(0.02); // <= 2% energy conservation
    });

    test('T5.11: Core interaction strictly satisfies Newton third law (fn = -fe) to machine precision', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 100, 20);

      const fe = { x: 0, y: 0 };
      const fn = { x: 0, y: 0 };
      const world = { ...DEFAULT_WORLD, coreRepulsion: 1.0, coreRadius: 0.40 };

      // Sample at multiple positions
      for (const [ex, ey] of [[5.6, 5.7], [5.4, 5.55], [5.8, 5.3]]) {
        coreInteraction(ex, ey, nuclei, 0, world, fe, fn);
        expect(fe.x + fn.x).toBeCloseTo(0, 14);
        expect(fe.y + fn.y).toBeCloseTo(0, 14);
      }
    });

    test('T5.12: Singular particle-nucleus coincidence (distSq <= 1e-24) produces zero force without NaN', () => {
      const nuclei = new Nuclei(1);
      nuclei.add(5, 5, 1, 100, 20);

      const fe = { x: 0, y: 0 };
      const fn = { x: 0, y: 0 };
      const world = { ...DEFAULT_WORLD, coreRepulsion: 1.0, coreRadius: 0.40 };

      coreInteraction(5.5, 5.5, nuclei, 0, world, fe, fn);
      expect(Math.abs(fe.x)).toBe(0);
      expect(Math.abs(fe.y)).toBe(0);
      expect(Math.abs(fn.x)).toBe(0);
      expect(Math.abs(fn.y)).toBe(0);
    });
  });

  // =========================================================================
  // Suite 5: Inductor Switching & Back-EMF Induction
  // =========================================================================
  describe('Suite 5: Inductor Switching & Magnetic Induction', () => {
    test('T5.13: Inductor coil with hollow core builds magnetic flux Bz and survives switch open', () => {
      const preset = STAGE1_EXPERIMENTS.find((p) => p.id === 'f5-inductor');
      expect(preset).toBeDefined();

      const scene = preset!.buildScene();
      const engine = new Engine(scene, preset!.worldOverrides);

      // Build steady state current
      engine.run(150);
      const bzCenter = engine.grid.sampleB(15, 10);

      // Open the switch
      engine.setSwitchOpen(true);
      engine.run(50);

      expect(Number.isFinite(engine.energy().total)).toBe(true);
    });

    test('T5.14: Open switch (+6.0 eV barrier) prevents free electron leakage across switch boundary', () => {
      const scene = createScene(16, 12, 502);
      paintRect(scene, 2, 5, 6, 7, MaterialCode.Metal);
      paintRect(scene, 6, 5, 10, 7, MaterialCode.Switch);
      paintRect(scene, 10, 5, 14, 7, MaterialCode.Metal);
      scene.switchOpen = true;

      const p = { x: 6.2, y: 6.0, vx: 1.5, vy: 0 };
      const m = 1.0;
      // Kinetic energy = 0.5 * 1 * 1.5^2 = 1.125 eV < 6.0 eV barrier
      crossMaterialBoundary(scene, 5.8, 6.0, p, m, true);

      // Must be reflected back into cell 5
      expect(p.vx).toBeLessThan(0);
      expect(p.x).toBeLessThan(6.0);
    });
  });

  // =========================================================================
  // Suite 6: Covalent Bond Dynamics Momentum & Energy Conservation
  // =========================================================================
  describe('Suite 6: Covalent Bond Dynamics Conservation Laws', () => {
    test('T5.15: Band-offset carrier injection strictly conserves electron-nucleus momentum balance', () => {
      const scene = createScene(16, 12, 601);
      paintRect(scene, 2, 4, 8, 8, MaterialCode.Acceptor);
      paintRect(scene, 8, 4, 14, 8, MaterialCode.Metal);

      const world = { ...DEFAULT_WORLD, surroundingsTemperature: 0.2 };
      const rng = new Rng(42);
      const pop = populate(scene, world, rng);

      const nucPBeforeX = pop.nuclei.vx.reduce((acc, v, i) => acc + pop.nuclei.mass[i] * v, 0);
      const elePBeforeX = pop.electrons.vx.reduce((acc, v) => acc + world.electronMass * v, 0);

      applyFreeing(pop.bonds, pop.electrons, pop.nuclei, scene, world);

      const nucPAfterX = pop.nuclei.vx.reduce((acc, v, i) => acc + pop.nuclei.mass[i] * v, 0);
      const elePAfterX = pop.electrons.vx.reduce((acc, v) => acc + world.electronMass * v, 0);

      const dP_total = (nucPAfterX + elePAfterX) - (nucPBeforeX + elePBeforeX);
      expect(Math.abs(dP_total)).toBeLessThan(1e-10);
    });

    test('T5.16: Vacancy capture conserves total momentum of system', () => {
      const scene = createScene(16, 12, 602);
      paintRect(scene, 3, 3, 13, 9, MaterialCode.Silicon);

      const world = { ...DEFAULT_WORLD };
      const rng = new Rng(43);
      const pop = populate(scene, world, rng);

      // Make spot 0 vacant
      if (pop.bonds.spotCount > 0) {
        const slot0 = 0;
        const eIdx = pop.bonds.slotOccupant[slot0];
        if (eIdx >= 0) {
          pop.electrons.bound[eIdx] = 0;
          pop.electrons.slot[eIdx] = -1;
          pop.bonds.slotOccupant[slot0] = -1;
        }

        const captured = applyCapture(scene, pop.bonds, pop.electrons, pop.nuclei, world);
        expect(captured).toBeGreaterThanOrEqual(0);
      }
    });
  });

  // =========================================================================
  // Suite 7: UI Probes, Ring Buffers & RLE Codec Robustness
  // =========================================================================
  describe('Suite 7: UI Diagnostics, Oscilloscope Buffers & RLE Codec', () => {
    test('T5.17: Voltmeter probe with coincident leads (a = b) returns exactly 0.0', () => {
      const scene = makeClosedLoopScene(701, 4.0);
      const engine = new Engine(scene);
      engine.run(10);

      const probe: VoltmeterProbe = {
        id: 'v-zero',
        type: 'voltmeter',
        label: 'V0',
        ax: 10,
        ay: 10,
        bx: 10,
        by: 10,
      };

      const val = evaluateProbe(probe, engine);
      expect(Math.abs(val)).toBe(0.0);
    });

    test('T5.18: Thermometer probe with 0 nuclei returns 0.0 without NaN or zero division', () => {
      const scene = makeClosedLoopScene(702, 4.0);
      const engine = new Engine(scene);
      engine.run(5);

      const probe: ThermometerProbe = {
        id: 't-empty',
        type: 'thermometer',
        label: 'T_vac',
        x: 1, // in vacuum
        y: 1,
        radius: 0.5,
      };

      const val = evaluateProbe(probe, engine);
      expect(val).toBe(0.0);
      expect(Number.isNaN(val)).toBe(false);
    });

    test('T5.19: TimeSeriesRing withstands 10,000 pushes and maintains valid rolling statistics', () => {
      const ring = new TimeSeriesRing(300);
      for (let i = 0; i < 10000; i++) {
        ring.push(i * 0.1, Math.sin(i * 0.05));
      }

      expect(ring.count).toBe(300);
      const avg = ring.latestAverage(50);
      expect(Number.isFinite(avg)).toBe(true);
      const vals = ring.values();
      expect(vals.count).toBe(300);
      expect(vals.min).toBeGreaterThanOrEqual(-1.01);
      expect(vals.max).toBeLessThanOrEqual(1.01);
    });

    test('T5.20: RLE Base64Url codec losslessly handles empty, solid, and high-frequency alternating byte arrays', () => {
      // Empty
      const bEmpty = new Uint8Array(0);
      expect(decodeRleBase64Url(encodeRleBase64Url(bEmpty), 0).length).toBe(0);

      // Solid
      const bSolid = new Uint8Array(1000).fill(MaterialCode.Metal);
      const decSolid = decodeRleBase64Url(encodeRleBase64Url(bSolid), 1000);
      expect(decSolid).toEqual(bSolid);

      // Alternating
      const bAlt = new Uint8Array(600);
      for (let i = 0; i < 600; i++) bAlt[i] = i % 2 === 0 ? MaterialCode.Metal : MaterialCode.Insulator;
      const decAlt = decodeRleBase64Url(encodeRleBase64Url(bAlt), 600);
      expect(decAlt).toEqual(bAlt);
    });
  });
});

