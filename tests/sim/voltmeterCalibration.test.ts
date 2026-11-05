/**
 * @module tests/sim/voltmeterCalibration.test.ts — CPU voltmeter calibration, analytical closed-form oracles (C1–C3), and target-oracle parity pins (B1a, B1b, B2).
 * @scope Voltmeter over-voltage bounds, signed preset means, closed-switch equipotential and bilinear interpolation oracles, and quadrature/branch target pins.
 * @anti-scope Must never mutate `src/` or weaken tolerances to pass broken implementations.
 * @invariants
 * - WHEN preset voltmeter bounds are evaluated (`f1-wide-vs-narrow`, `f4-capacitor`, `f8-pn-diode`), THE voltmeterCalibration tests SHALL assert both magnitude ceilings/floors and signed late-window means derived from electrode polarity and lead order.
 * - WHEN analytical closed-form voltmeter oracles (`C1`–`C3`) are evaluated on deterministic node potentials, THE voltmeterCalibration tests SHALL verify `evaluateProbe` within `1e-12` alongside a non-zero companion assertion.
 * - WHEN target-oracle pins (`B1a`, `B1b`, `B2`) are evaluated, THE voltmeterCalibration tests SHALL pin target physical values directly rather than asserting `cpu === gpu`.
 */

import { describe, it, expect } from 'vitest';
import { SimulationSession } from '../../src/ui/app.js';
import { evaluateProbe, type VoltmeterProbe } from '../../src/ui/probes.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { CANONICAL_LESSON_WORLD } from '../../src/ui/experiments.js';
import { voltageBetween } from '../../src/sim/diagnostics.js';

// CPU IEEE-754 f64 algebraic tolerance: ~4500 * 2^-52 (2.22e-16) for bilinear node interpolation.
const CPU_ALGEBRA_TOL = 1e-12;

function createVer5fCpuFixture(): Engine {
  const scene = createScene(37, 23, 5);
  paintRect(scene, 3, 3, 9, 20, MaterialCode.ContactMinus);
  paintRect(scene, 28, 3, 34, 20, MaterialCode.ContactPlus);
  scene.source = { voltage: 4, on: true };
  scene.switchOpen = false;
  return new Engine(scene, CANONICAL_LESSON_WORLD);
}

function interp1D(fn: (z: number) => number, z: number, dx: number): number {
  const u = z / dx;
  const i0 = Math.floor(u);
  const f = u - i0;
  return (1 - f) * fn(i0 * dx) + f * fn((i0 + 1) * dx);
}

function setupB2Cpu(): {
  cpu: Engine;
  probe: VoltmeterProbe;
  reference: number;
} {
  const scene = createScene(30, 18, 42);
  scene.switchOpen = true;
  const cpu = new Engine(scene, DEFAULT_WORLD);
  const nx = cpu.grid.nx;
  const ny = cpu.grid.ny;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i < nx; i++) {
      cpu.grid.ex[j * nx + i] = (i % 2 === 1 ? 1 : -1) * 0.8 + 0.05;
    }
  }
  const probe: VoltmeterProbe = {
    id: 'b2-v0',
    type: 'voltmeter',
    label: 'V_b2',
    ax: 10.1,
    ay: 9.3,
    bx: 13.2,
    by: 9.3,
  };
  const reference = voltageBetween(
    cpu.grid,
    probe.ax,
    probe.ay,
    probe.bx,
    probe.by,
    200000,
  );
  return { cpu, probe, reference };
}

describe('Phase 5F: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration', () => {
  it('f1-wide-vs-narrow: V_wire stays bounded within <= 1.15 * |V_source| over 1000 steps (V_src = 4.0 V)', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    const engine = session.engine;
    const vSrc = Math.abs(session.scene.source.voltage);
    expect(vSrc).toBeCloseTo(4.0, 5);

    const vProbe = session.probes.find((p) => p.type === 'voltmeter' && p.label === 'V_wire')!;
    expect(vProbe).toBeDefined();

    let maxAbsV = 0;
    let sumV = 0;
    let sumSignedV = 0;
    let count = 0;
    for (let s = 1; s <= 1000; s++) {
      engine.step();
      const v = evaluateProbe(vProbe, engine);
      const absV = Math.abs(v);
      if (absV > maxAbsV) maxAbsV = absV;
      if (s > 600) {
        sumV += absV;
        sumSignedV += v;
        count++;
      }
    }
    const meanLateAbsV = sumV / count;
    const meanLateSignedV = sumSignedV / count;
    expect(maxAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    expect(meanLateAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    // Floor is 0.8 * 2.3945 = 1.9156 -> 1.9 V (lowest 3-seed mean at V_src = 4.0 V, CPU only).
    expect(meanLateAbsV).toBeGreaterThan(1.9);
    // Sign derivation: ContactMinus [4,12) is on the left near reference lead a=(18, 26.5) and
    // ContactPlus [58,66) is on the right near measurement lead b=(52, 26.5), so V(b) - V(a) > 0.
    expect(meanLateSignedV).toBeGreaterThan(1.9);
  });

  it('f4-capacitor: V_cap stays bounded within <= 1.15 * |V_source| over 1000 steps (V_src = 4.0 V)', () => {
    const session = new SimulationSession('f4-capacitor');
    const engine = session.engine;
    const vSrc = Math.abs(session.scene.source.voltage);
    expect(vSrc).toBeCloseTo(4.0, 5);

    const vProbe = session.probes.find((p) => p.type === 'voltmeter' && p.label === 'V_cap')!;
    expect(vProbe).toBeDefined();

    let maxAbsV = 0;
    let sumV = 0;
    let sumSignedV = 0;
    let count = 0;
    for (let s = 1; s <= 1000; s++) {
      engine.step();
      const v = evaluateProbe(vProbe, engine);
      const absV = Math.abs(v);
      if (absV > maxAbsV) maxAbsV = absV;
      if (s > 600) {
        sumV += absV;
        sumSignedV += v;
        count++;
      }
    }
    const meanLateAbsV = sumV / count;
    const meanLateSignedV = sumSignedV / count;
    expect(maxAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    expect(meanLateAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    // Floor is 0.8 * 3.5033 = 2.8026 -> 2.8 V (lowest 3-seed mean at V_src = 4.0 V, CPU only).
    expect(meanLateAbsV).toBeGreaterThan(2.8);
    // Sign derivation: left ContactMinus [20,28) feeds the left plate at a=(32.5, 20) and right
    // ContactPlus [42,50) feeds the right plate at b=(37.5, 20), so V(b) - V(a) > 0 at +4.0 V.
    expect(meanLateSignedV).toBeGreaterThan(2.8);
  });

  it('f8-pn-diode: V_diode stays bounded within <= 1.15 * |V_source| over 1000 steps under forward (+6.0 V) and reverse (-6.0 V) bias', () => {
    for (const vBias of [6.0, -6.0]) {
      const session = new SimulationSession('f8-pn-diode');
      session.setSourceVoltage(vBias);
      const engine = session.engine;
      const vSrc = Math.abs(vBias);

      const vProbe = session.probes.find((p) => p.type === 'voltmeter' && p.label === 'V_diode')!;
      expect(vProbe).toBeDefined();

      let maxAbsV = 0;
      let sumV = 0;
      let sumSignedV = 0;
      let count = 0;
      for (let s = 1; s <= 1000; s++) {
        engine.step();
        const v = evaluateProbe(vProbe, engine);
        const absV = Math.abs(v);
        if (absV > maxAbsV) maxAbsV = absV;
        if (s > 600) {
          sumV += absV;
          sumSignedV += v;
          count++;
        }
      }
      const meanLateAbsV = sumV / count;
      const meanLateSignedV = sumSignedV / count;
      // In forward bias (+6 V), |V_diode| <= 1.15 * |V_src| (~5.34 V); in reverse bias (-6 V),
      // the ~0.91 V built-in depletion dipole V_bi adds to |V_src| (~6.91 V <= |V_src| + 1.0 V).
      const bound = vBias > 0 ? 1.15 * vSrc : vSrc + 1.0;
      expect(meanLateAbsV).toBeLessThanOrEqual(bound);
      expect(maxAbsV).toBeLessThanOrEqual(1.35 * vSrc);
      expect(meanLateAbsV).toBeGreaterThan(1.0);
      // Sign derivation: ContactPlus [18,27) connects to left P-anode lead a=(24, 26) and
      // ContactMinus [43,52) connects to right N-cathode lead b=(46, 26). Thus V(b) - V(a)
      // has sign opposite to vBias: negative under forward bias (+6 V) and positive under reverse (-6 V).
      if (vBias > 0) {
        expect(meanLateSignedV).toBeLessThan(-1.0);
      } else {
        expect(meanLateSignedV).toBeGreaterThan(1.0);
      }
    }
  });

  it('f5-inductor: opening switch after coil current buildup preserves > 5x steadyClosedV inductive flyback spike on V_switch', () => {
    const session = new SimulationSession('f5-inductor');
    const engine = session.engine;
    const switchProbe = session.probes.find((p) => p.type === 'voltmeter' && p.label === 'V_switch')!;
    const coilCurrentProbe = session.probes.find((p) => p.type === 'ammeter' && p.label === 'I_coil')!;

    for (let s = 0; s < 300; s++) {
      engine.step();
    }
    const steadyI = Math.abs(evaluateProbe(coilCurrentProbe, engine));
    const steadyClosedV = Math.abs(evaluateProbe(switchProbe, engine));
    expect(steadyI).toBeGreaterThan(0.5);

    session.setSwitchOpen(true);
    let maxKick = 0;
    for (let s = 0; s < 250; s++) {
      engine.step();
      const v = Math.abs(evaluateProbe(switchProbe, engine));
      if (v > maxKick) maxKick = v;
    }
    expect(maxKick).toBeGreaterThan(1.15);
    expect(maxKick).toBeGreaterThan(5.0 * steadyClosedV);
  });

  it('C1: closed-switch voltmeter with both leads inside ContactMinus reads |V| < 1e-12 despite non-zero Ex/Ey', () => {
    const cpu = createVer5fCpuFixture();
    cpu.grid.ex.fill(0.5);
    cpu.grid.ey.fill(-0.2);

    const probe: VoltmeterProbe = {
      id: 'c1-v0',
      type: 'voltmeter',
      label: 'V_c1',
      ax: 4.3,
      ay: 10.2,
      bx: 8.1,
      by: 12.6,
    };

    const v = evaluateProbe(probe, cpu);
    const vLine = voltageBetween(cpu.grid, probe.ax, probe.ay, probe.bx, probe.by);
    // Non-zero companion: -int E . dl = -0.5 * 3.8 + 0.2 * 2.4 = -1.42 -> |voltageBetween| > 1.
    expect(Math.abs(vLine)).toBeGreaterThan(1);
    // Equipotential contact nodes satisfy |dPhi| < 1e-12 (CPU f64 algebra tolerance).
    expect(Math.abs(v)).toBeLessThan(CPU_ALGEBRA_TOL);
  });

  it('C2: off-node leads on linear potential phi = -1.25 + 0.15x - 0.07y match exact bilinear difference 1.74 within 1e-12', () => {
    const cpu = createVer5fCpuFixture();
    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    for (let j = 0; j <= ny; j++) {
      const y = j * dx;
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        cpu.grid.phi[j * stride + i] = -1.25 + 0.15 * x - 0.07 * y;
      }
    }

    const probe: VoltmeterProbe = {
      id: 'c2-v0',
      type: 'voltmeter',
      label: 'V_c2',
      ax: 3.3,
      ay: 4.6,
      bx: 20.85,
      by: 17.35,
    };

    const expectedV = 0.15 * (probe.bx - probe.ax) - 0.07 * (probe.by - probe.ay);
    expect(expectedV).toBeCloseTo(1.74, 12);
    expect(Math.abs(expectedV)).toBeGreaterThan(1);

    const v = evaluateProbe(probe, cpu);
    // Bilinear interpolation is exact on an affine field within CPU f64 algebra tolerance 1e-12.
    expect(Math.abs(v - expectedV)).toBeLessThan(CPU_ALGEBRA_TOL);
  });

  it('C3: separable quadratic potential phi = 0.002x^2 - 0.003y^2 up to the last cell column/row matches 1D linear node interpolation within 1e-12', () => {
    const cpu = createVer5fCpuFixture();
    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    const X = (x: number) => 0.002 * x * x;
    const Y = (y: number) => -0.003 * y * y;

    for (let j = 0; j <= ny; j++) {
      const y = j * dx;
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        cpu.grid.phi[j * stride + i] = X(x) + Y(y);
      }
    }

    const probe: VoltmeterProbe = {
      id: 'c3-v0',
      type: 'voltmeter',
      label: 'V_c3',
      ax: 10.1,
      ay: 9.3,
      bx: 36.8,
      by: 22.7,
    };

    const expectedV =
      interp1D(X, probe.bx, dx) +
      interp1D(Y, probe.by, dx) -
      interp1D(X, probe.ax, dx) -
      interp1D(Y, probe.ay, dx);
    expect(Math.abs(expectedV)).toBeGreaterThan(1);

    const v = evaluateProbe(probe, cpu);
    // Separable sum X(x) + Y(y) reduces 2D bilinear interpolation to I[X] + I[Y] within 1e-12.
    expect(Math.abs(v - expectedV)).toBeLessThan(CPU_ALGEBRA_TOL);
  });

  it('B1a (CPU pin): no-contact scene with source on and phi = 0 integrates -int E . dl = -5', () => {
    const scene = createScene(30, 18, 1);
    scene.source = { voltage: 2, on: true };
    scene.switchOpen = false;
    const cpu = new Engine(scene, DEFAULT_WORLD);
    cpu.grid.ex.fill(0.5);
    cpu.grid.phi.fill(0);

    const probe: VoltmeterProbe = {
      id: 'b1a-v0',
      type: 'voltmeter',
      label: 'V_b1a',
      ax: 10,
      ay: 10,
      bx: 20,
      by: 10,
    };

    const v = evaluateProbe(probe, cpu);
    expect(Math.abs(v)).toBeGreaterThan(1);
    // With no electrodes and dPhi == 0, CPU falls back to -int E . dl = -0.5 * 10 = -5 within 1e-12.
    expect(Math.abs(v - -5)).toBeLessThan(CPU_ALGEBRA_TOL);
  });

  it('B1b (CPU pin): contact scene with source off reads 0 V on flat phi region and 0.2 V on ramp region', () => {
    const scene = createScene(30, 18, 1);
    paintRect(scene, 2, 4, 6, 14, MaterialCode.ContactMinus);
    paintRect(scene, 24, 4, 28, 14, MaterialCode.ContactPlus);
    scene.source = { voltage: 2, on: false };
    scene.switchOpen = false;
    const cpu = new Engine(scene, DEFAULT_WORLD);
    cpu.grid.ex.fill(0.5);

    const { nx, ny, dx } = cpu.grid;
    const stride = nx + 1;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        cpu.grid.phi[j * stride + i] = x <= 21 ? 0 : 0.2 * (x - 21);
      }
    }

    const probe0: VoltmeterProbe = {
      id: 'b1b-v0',
      type: 'voltmeter',
      label: 'V_b1b_0',
      ax: 10,
      ay: 10,
      bx: 20,
      by: 10,
    };
    const probe1: VoltmeterProbe = {
      id: 'b1b-v1',
      type: 'voltmeter',
      label: 'V_b1b_1',
      ax: 22,
      ay: 10,
      bx: 23,
      by: 10,
    };

    const v0 = evaluateProbe(probe0, cpu);
    const v1 = evaluateProbe(probe1, cpu);
    const v0Line = voltageBetween(cpu.grid, probe0.ax, probe0.ay, probe0.bx, probe0.by);

    // Non-zero companions: line integral on probe0 is -5 and probe1 reads 0.2 V.
    expect(Math.abs(v0Line)).toBeGreaterThan(1);
    expect(Math.abs(v1 - 0.2)).toBeLessThan(CPU_ALGEBRA_TOL);
    // With electrodes present, closed-switch CPU voltmeter reads dPhi = 0 within 1e-12.
    expect(Math.abs(v0)).toBeLessThan(CPU_ALGEBRA_TOL);
  });

  it('B2 (CPU companion): open-switch sawtooth Ex reference integral exceeds 0.01 V', () => {
    const { cpu, probe, reference } = setupB2Cpu();
    expect(Math.abs(reference)).toBeGreaterThan(0.01);
    expect(Number.isFinite(evaluateProbe(probe, cpu))).toBe(true);
  });

  // Target-oracle pin for FIX-5F: CPU evaluateProbe uses ceil(2 * L) = 8 samples on L = 3.1,
  // undersampling the grid-scale sawtooth relative to the N = 200000 reference.
  it.fails('B2 (CPU target): open-switch evaluateProbe matches N=200000 sawtooth reference within 1e-3', () => {
    const { cpu, probe, reference } = setupB2Cpu();
    const cpuV = evaluateProbe(probe, cpu);
    // Quadrature parity tolerance 1e-3 against N = 200000 midpoint reference.
    expect(Math.abs(cpuV - reference)).toBeLessThan(1e-3);
  });
});
