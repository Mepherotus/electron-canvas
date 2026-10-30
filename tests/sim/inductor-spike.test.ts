import { describe, it, expect } from 'vitest';
import { getExperimentById, buildF5SpiralScene } from '../../src/ui/experiments.js';
import { SimulationSession } from '../../src/ui/app.js';
import { Engine } from '../../src/sim/engine.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { evaluateProbe } from '../../src/ui/probes.js';

// Deferred to Phase 4: inductor magnetic coupling and EMF visualization overhaul
describe.skip('Inductor Voltage Spike (Faraday back-EMF inductive kick)', () => {
  it('produces switch voltage spike > 1.15V and > 2.3x steadyClosedV when opening switch on f5-inductor preset', () => {
    const session = new SimulationSession('f5-inductor');
    const engine = session.engine;
    const scene = session.scene;

    const switchProbe = session.probes.find(
      (p) => p.type === 'voltmeter' && (p.label === 'V_switch' || p.id === 'v1'),
    );
    expect(switchProbe).toBeDefined();

    const coilCurrentProbe = session.probes.find(
      (p) => p.type === 'ammeter' && (p.label === 'I_coil' || p.id === 'a1'),
    );
    expect(coilCurrentProbe).toBeDefined();

    // 1. Warmup with switch closed
    const warmupSteps = 300;
    for (let s = 0; s < warmupSteps; s++) {
      engine.step();
    }

    // Steady-state closed coil current |I_coil| > 0.5
    const steadyI = Math.abs(evaluateProbe(coilCurrentProbe!, engine));
    expect(steadyI).toBeGreaterThan(0.5);

    // Non-zero magnetic flux |Bz| inside the hollow core (center at x = 32, y = 32)
    const coreBz = Math.abs(engine.grid.sampleB(32, 32));
    expect(coreBz).toBeGreaterThan(0.01);

    // Steady-state closed switch voltage drop should be minimal (< 0.25 * V_source)
    const steadyClosedV = Math.abs(evaluateProbe(switchProbe!, engine));
    expect(steadyClosedV).toBeLessThan(0.25 * Math.abs(scene.source.voltage));

    // 2. Toggle switch open using session.setSwitchOpen(true)
    session.setSwitchOpen(true);
    let maxKick = 0;
    let finalV = 0;
    for (let s = 0; s < 250; s++) {
      engine.step();
      const v = Math.abs(evaluateProbe(switchProbe!, engine));
      if (v > maxKick) maxKick = v;
      finalV = v;
    }

    // Inductive switch kick across the opening switch gap must spike cleanly (> 1.15 V and > 2.3x steady-state drop).
    // Note: The threshold reflects the physical 2D PIC spatial inductance, finite particle inertia,
    // and inter-turn displacement capacitance under slowed light-speed Maxwell-FDTD with contact shielding initialized at t = 0.
    expect(maxKick).toBeGreaterThan(1.15);
    expect(maxKick).toBeGreaterThan(2.3 * steadyClosedV);

    // Transient decays back toward open-circuit source voltage
    expect(finalV).toBeLessThanOrEqual(maxKick);
  });

  it('produces consistent inductive kick across multi-seed ensemble (seeds 1..4)', () => {
    const baseSession = new SimulationSession('f5-inductor');
    const switchProbe = baseSession.probes.find(
      (p) => p.type === 'voltmeter' && (p.label === 'V_switch' || p.id === 'v1'),
    )!;
    const coilCurrentProbe = baseSession.probes.find(
      (p) => p.type === 'ammeter' && (p.label === 'I_coil' || p.id === 'a1'),
    )!;

    const seeds = [1, 2, 3, 4];
    let sumKick = 0;
    let sumRatio = 0;

    for (const seed of seeds) {
      const scene = buildF5SpiralScene(seed, baseSession.scene.source.voltage);
      const engine = new Engine(scene, baseSession.world);

      for (let s = 0; s < 300; s++) {
        engine.step();
      }

      const steadyI = Math.abs(evaluateProbe(coilCurrentProbe, engine));
      expect(steadyI).toBeGreaterThan(0.5);

      const steadyClosedV = Math.abs(evaluateProbe(switchProbe, engine));
      engine.setSwitchOpen(true);

      let maxKick = 0;
      for (let s = 0; s < 250; s++) {
        engine.step();
        const v = Math.abs(evaluateProbe(switchProbe, engine));
        if (v > maxKick) maxKick = v;
      }

      expect(maxKick).toBeGreaterThan(0.65);
      sumKick += maxKick;
      sumRatio += maxKick / Math.max(1e-6, steadyClosedV);
    }

    expect(sumKick / seeds.length).toBeGreaterThan(1.0);
    expect(sumRatio / seeds.length).toBeGreaterThan(1.95);
  });

  it('cleanly toggles switch open and closed via session.setSwitchOpen()', () => {
    const session = new SimulationSession('f5-inductor');
    expect(session.scene.switchOpen).toBe(false);

    session.setSwitchOpen(true);
    expect(session.scene.switchOpen).toBe(true);
    expect(session.engine.scene.switchOpen).toBe(true);

    session.setSwitchOpen(false);
    expect(session.scene.switchOpen).toBe(false);
    expect(session.engine.scene.switchOpen).toBe(false);
  });
});
