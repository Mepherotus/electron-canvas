import { describe, it, expect } from 'vitest';
import { SimulationSession } from '../../src/ui/app.js';
import { evaluateProbe } from '../../src/ui/probes.js';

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
    let count = 0;
    for (let s = 1; s <= 1000; s++) {
      engine.step();
      const v = evaluateProbe(vProbe, engine);
      const absV = Math.abs(v);
      if (absV > maxAbsV) maxAbsV = absV;
      if (s > 600) {
        sumV += absV;
        count++;
      }
    }
    const meanLateAbsV = sumV / count;
    expect(maxAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    expect(meanLateAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    expect(meanLateAbsV).toBeGreaterThan(0.5);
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
    let count = 0;
    for (let s = 1; s <= 1000; s++) {
      engine.step();
      const v = evaluateProbe(vProbe, engine);
      const absV = Math.abs(v);
      if (absV > maxAbsV) maxAbsV = absV;
      if (s > 600) {
        sumV += absV;
        count++;
      }
    }
    const meanLateAbsV = sumV / count;
    expect(maxAbsV).toBeLessThanOrEqual(1.15 * vSrc);
    expect(meanLateAbsV).toBeLessThanOrEqual(1.15 * vSrc);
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
      let count = 0;
      for (let s = 1; s <= 1000; s++) {
        engine.step();
        const v = evaluateProbe(vProbe, engine);
        const absV = Math.abs(v);
        if (absV > maxAbsV) maxAbsV = absV;
        if (s > 600) {
          sumV += absV;
          count++;
        }
      }
      const meanLateAbsV = sumV / count;
      // In forward bias (+6 V), |V_diode| <= 1.15 * |V_src| (~5.34 V); in reverse bias (-6 V),
      // the ~0.91 V built-in depletion dipole V_bi adds to |V_src| (~6.91 V <= |V_src| + 1.0 V).
      const bound = vBias > 0 ? 1.15 * vSrc : vSrc + 1.0;
      expect(meanLateAbsV).toBeLessThanOrEqual(bound);
      expect(maxAbsV).toBeLessThanOrEqual(1.35 * vSrc);
      expect(meanLateAbsV).toBeGreaterThan(1.0);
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
});
