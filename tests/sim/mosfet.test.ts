import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Engine } from '../../src/sim/engine.js';
import { discoverElectrodes } from '../../src/sim/psu.js';

function buildMosfetScene(seed = 42): Scene {
  const scene = createScene(32, 20, seed);

  // Source terminal: ContactMinus at [4..6) x [9..13)
  paintRect(scene, 4, 9, 6, 13, MaterialCode.ContactMinus);
  // N+ Source well: Donor at [6..10) x [9..13)
  paintRect(scene, 6, 9, 10, 13, MaterialCode.Donor);

  // Silicon channel layer immediately under gate oxide: [10..22) x [9..11)
  paintRect(scene, 10, 9, 22, 11, MaterialCode.Silicon);
  // P-body substrate beneath channel: Acceptor at [10..22) x [11..14)
  paintRect(scene, 10, 11, 22, 14, MaterialCode.Acceptor);

  // N+ Drain well: Donor at [22..26) x [9..13)
  paintRect(scene, 22, 9, 26, 13, MaterialCode.Donor);
  // Drain terminal: ContactPlus at [26..28) x [9..13)
  paintRect(scene, 26, 9, 28, 13, MaterialCode.ContactPlus);

  // Gate Oxide (Insulator, SiO2): [9..23) x [7..9)
  paintRect(scene, 9, 7, 23, 9, MaterialCode.Insulator);

  // Capacitive Insulated Gate: ContactPlus at [11..21) x [5..7)
  // Touches only Insulator at y=7 and Vacuum on top/left/right
  paintRect(scene, 11, 5, 21, 7, MaterialCode.ContactPlus);

  scene.source = { voltage: 2.0, on: true };
  return scene;
}

// Skipped per user directive: MOSFET semiconductor physics will be reworked in the next iteration
// so as not to compromise pure curl-preserving metal conduction and Joule heating physics.
describe.skip('3-Terminal MOSFET Transistor Physics (Stage 3)', () => {
  it('discovers 3 electrodes where only the Gate electrode has isInsulatedGate === true', () => {
    const scene = buildMosfetScene();
    const result = discoverElectrodes(scene);

    expect(result.electrodes).toHaveLength(3);

    const sourceElectrode = result.electrodes.find((e) => !e.isPlusSeed);
    expect(sourceElectrode).toBeDefined();
    expect(sourceElectrode?.isInsulatedGate).toBe(false);

    const plusElectrodes = result.electrodes.filter((e) => e.isPlusSeed);
    expect(plusElectrodes).toHaveLength(2);

    const drainElectrode = plusElectrodes.find((e) => !e.isInsulatedGate);
    const gateElectrode = plusElectrodes.find((e) => e.isInsulatedGate);

    expect(drainElectrode).toBeDefined();
    expect(drainElectrode?.isInsulatedGate).toBe(false);
    expect(drainElectrode?.centroid.x).toBeCloseTo(27.0, 1);

    expect(gateElectrode).toBeDefined();
    expect(gateElectrode?.isInsulatedGate).toBe(true);
    expect(gateElectrode?.centroid.x).toBeCloseTo(16.0, 1);
    expect(gateElectrode?.centroid.y).toBeCloseTo(6.0, 1);

    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      c: 5.0,
    };
    const engine = new Engine(scene, world);
    expect(engine.hasInsulatedGate()).toBe(true);
  });

  it('excludes insulated Gate cells from pump.plusSites and exhibits zero gate leakage current (I_G = 0)', () => {
    const scene = buildMosfetScene();
    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      c: 5.0,
      pumpRate: 2,
      surroundingsTemperature: 0.25,
    };

    const engine = new Engine(scene, world);

    // Drain ContactPlus is [26..28) x [9..13) -> 2 * 4 = 8 sites
    // Gate ContactPlus is [11..21) x [5..7) -> 10 * 2 = 20 sites
    expect(engine.pump.plusSiteCount).toBe(8);
    expect(engine.pump.plusSites).toHaveLength(8);

    // Source ContactMinus is [4..6) x [9..13) -> 2 * 4 = 8 sites
    expect(engine.pump.minusSiteCount).toBe(8);
    expect(engine.pump.minusSites).toHaveLength(8);

    // Insulated Gate cells must not be active pump sites
    for (let y = 5; y < 7; y++) {
      for (let x = 11; x < 21; x++) {
        const idx = y * scene.width + x;
        expect(engine.pump.isActivePumpSite(idx)).toBe(false);
      }
    }

    // Drain and Source cells must be active pump sites
    for (let y = 9; y < 13; y++) {
      for (let x = 26; x < 28; x++) {
        expect(engine.pump.isActivePumpSite(y * scene.width + x)).toBe(true);
      }
      for (let x = 4; x < 6; x++) {
        expect(engine.pump.isActivePumpSite(y * scene.width + x)).toBe(true);
      }
    }

    const countGateElectrons = () => {
      let count = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        const ex = engine.electrons.x[i];
        const ey = engine.electrons.y[i];
        if (ex >= 11 && ex < 21 && ey >= 5 && ey < 7) {
          count++;
        }
      }
      return count;
    };

    const initialGateElectrons = countGateElectrons();
    expect(initialGateElectrons).toBe(20);

    // Run 100 simulation steps
    for (let step = 0; step < 100; step++) {
      engine.step();
      // Zero electrons pumped into or out of the Gate electrode over 100 steps (I_G = 0)
      expect(countGateElectrons()).toBe(initialGateElectrons);
    }
  });

  it('sets Gate electrode potential to +4.0 V, creates positive Ey across oxide, and attracts mobile electrons into channel', () => {
    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      c: 5.0,
      dt: 0.02,
      surroundingsTemperature: 0.25,
      heatExchangeRate: 0.02,
    };

    // 1. Engine with VG = +4.0 V
    const sceneOn = buildMosfetScene(100);
    const engineOn = new Engine(sceneOn, world);

    engineOn.setGateVoltage(4.0);
    expect(engineOn.getGateVoltage()).toBe(4.0);

    const gateElectrode = engineOn.electrodes.find((e) => e.isInsulatedGate);
    expect(gateElectrode).toBeDefined();
    const gateId = gateElectrode!.config.id;

    // Gate potential in electrodeVoltages must be exactly +4.0 V
    expect(engineOn.grid.electrodeVoltages[gateId]).toBeCloseTo(4.0, 4);

    // Sample vertical electric field Ey in the gate oxide beneath the gate (x = 16.0, y = 8.0)
    const tempE = { x: 0, y: 0 };
    engineOn.grid.sampleE(16.0, 8.0, tempE);
    // Ey must be positive (pointing downward from +4V Gate through oxide into channel)
    expect(tempE.y).toBeGreaterThan(0.05);

    // Run 100 steps with VG = +4.0 V and count mobile electrons in channel beneath oxide
    for (let step = 0; step < 100; step++) {
      engineOn.step();
    }

    let mobileElectronsOn = 0;
    for (let i = 0; i < engineOn.electrons.count; i++) {
      if (engineOn.electrons.bound[i] === 0) {
        const x = engineOn.electrons.x[i];
        const y = engineOn.electrons.y[i];
        // Channel layer immediately beneath the oxide: x in [10, 22), y in [9, 11)
        if (x >= 10 && x < 22 && y >= 9 && y < 11) {
          mobileElectronsOn++;
        }
      }
    }

    // 2. Engine with negative gate voltage VG = -2.0 V (repelling/depleting electrons)
    const sceneOff = buildMosfetScene(100);
    const engineOff = new Engine(sceneOff, world);

    engineOff.setGateVoltage(-2.0);
    expect(engineOff.getGateVoltage()).toBe(-2.0);
    expect(engineOff.grid.electrodeVoltages[gateId]).toBeCloseTo(-2.0, 4);

    for (let step = 0; step < 100; step++) {
      engineOff.step();
    }

    let mobileElectronsOff = 0;
    for (let i = 0; i < engineOff.electrons.count; i++) {
      if (engineOff.electrons.bound[i] === 0) {
        const x = engineOff.electrons.x[i];
        const y = engineOff.electrons.y[i];
        if (x >= 10 && x < 22 && y >= 9 && y < 11) {
          mobileElectronsOff++;
        }
      }
    }

    // VG = +4.0 V attracts significantly more mobile electrons into the channel than VG = -2.0 V
    expect(mobileElectronsOn).toBeGreaterThan(mobileElectronsOff);
  });
});
