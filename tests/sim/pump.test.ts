import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { buildSimState, refreshElectrodes } from '../../src/sim/simState.js';
import { ElectronPump } from '../../src/sim/pump.js';

describe('ElectronPump Unit & Multi-Terminal Partitioning', () => {
  it('excludes insulated gate ContactPlus from active pump sites and centroids', () => {
    const scene = createScene(32, 20, 42);

    // Conduction Source ContactMinus at [4..6) x [8..12) touching Donor
    paintRect(scene, 4, 8, 6, 12, MaterialCode.ContactMinus);
    paintRect(scene, 6, 8, 10, 12, MaterialCode.Donor);

    // Conduction Drain ContactPlus at [22..24) x [8..12) touching Donor
    paintRect(scene, 18, 8, 22, 12, MaterialCode.Donor);
    paintRect(scene, 22, 8, 24, 12, MaterialCode.ContactPlus);

    // Insulated Gate ContactPlus at [12..16) x [4..6) touching Insulator at y=6..8
    paintRect(scene, 12, 4, 16, 6, MaterialCode.ContactPlus);
    paintRect(scene, 10, 6, 18, 8, MaterialCode.Insulator);

    const pump = new ElectronPump(scene);

    // Source ContactMinus: 2 * 4 = 8 sites
    expect(pump.minusSites).toHaveLength(8);
    expect(pump.minusSiteCount).toBe(8);

    // Drain ContactPlus: 2 * 4 = 8 sites (Gate ContactPlus has 4 * 2 = 8 sites and is excluded!)
    expect(pump.plusSites).toHaveLength(8);
    expect(pump.plusSiteCount).toBe(8);

    // Verify centroids
    expect(pump.minusCentroid.x).toBeCloseTo(5.0, 4);
    expect(pump.minusCentroid.y).toBeCloseTo(10.0, 4);

    expect(pump.plusCentroid.x).toBeCloseTo(23.0, 4);
    expect(pump.plusCentroid.y).toBeCloseTo(10.0, 4);

    // Gate sites must NOT be active pump sites
    for (let y = 4; y < 6; y++) {
      for (let x = 12; x < 16; x++) {
        const idx = y * scene.width + x;
        expect(pump.isActivePumpSite(idx)).toBe(false);
      }
    }

    // Drain sites MUST be active pump sites
    for (let y = 8; y < 12; y++) {
      for (let x = 22; x < 24; x++) {
        const idx = y * scene.width + x;
        expect(pump.isActivePumpSite(idx)).toBe(true);
      }
    }

    // Source sites MUST be active pump sites
    for (let y = 8; y < 12; y++) {
      for (let x = 4; x < 6; x++) {
        const idx = y * scene.width + x;
        expect(pump.isActivePumpSite(idx)).toBe(true);
      }
    }
  });

  it('falls back to all contact sites when zero conduction-connected sites exist', () => {
    const scene = createScene(20, 20, 42);
    // Two floating contacts surrounded by Insulator
    paintRect(scene, 2, 2, 5, 5, MaterialCode.ContactMinus);
    paintRect(scene, 1, 1, 6, 6, MaterialCode.Insulator);
    paintRect(scene, 2, 2, 5, 5, MaterialCode.ContactMinus); // re-paint interior

    paintRect(scene, 12, 12, 15, 15, MaterialCode.ContactPlus);
    paintRect(scene, 11, 11, 16, 16, MaterialCode.Insulator);
    paintRect(scene, 12, 12, 15, 15, MaterialCode.ContactPlus); // re-paint interior

    const pump = new ElectronPump(scene);
    // When 0 conduction-connected sites exist, fallback populates all contact sites
    expect(pump.minusSites.length).toBe(9);
    expect(pump.plusSites.length).toBe(9);
  });

  it('evaluates instantaneous voltages without startup ramp on insulated gates', () => {
    const scene = createScene(24, 16, 42);
    paintRect(scene, 2, 4, 6, 8, MaterialCode.ContactMinus);
    paintRect(scene, 6, 4, 10, 8, MaterialCode.Metal);
    paintRect(scene, 18, 4, 22, 8, MaterialCode.ContactPlus);
    paintRect(scene, 14, 4, 18, 8, MaterialCode.Metal);

    // Gate above insulator
    paintRect(scene, 10, 2, 14, 4, MaterialCode.ContactPlus);
    paintRect(scene, 10, 4, 14, 6, MaterialCode.Insulator);

    scene.source = { voltage: 4.0, on: true };

    const pump = new ElectronPump(scene);
    expect(pump.electrodes).toHaveLength(3);

    const gate = pump.electrodes.find((e) => e.isInsulatedGate);
    expect(gate).toBeDefined();
    if (gate) {
      gate.config.dcVoltage = 5.0;
    }

    // At time = 0: normal PSU ramp is 0.35, but insulated gate has no ramp (1.0)
    const voltages = pump.computeVoltages(0.0, true);
    if (gate) {
      expect(voltages[gate.config.id]).toBe(5.0);

      // In AC mode, insulated gate evaluates full AC waveform with 1.0 ramp
      gate.config.mode = 'ac';
      gate.config.dcVoltage = 2.0;
      gate.config.acAmplitude = 3.0;
      gate.config.frequency = 1.0;
      gate.config.phase = 0.5 * Math.PI; // sin(pi/2) = 1.0 -> 2.0 + 3.0 * 1.0 = 5.0
      const acVoltages = pump.computeVoltages(0.0, true);
      expect(acVoltages[gate.config.id]).toBeCloseTo(5.0, 5);

      // At quarter period (time = 0.25): 2*pi*f*t + phase = pi/2 + pi/2 = pi -> sin(pi) = 0 -> 2.0
      const acVoltagesQuarter = pump.computeVoltages(0.25, true);
      expect(acVoltagesQuarter[gate.config.id]).toBeCloseTo(2.0, 5);
    }
  });

  it('insulated gate electrodes are strictly excluded from pump sink and source roles regardless of VG magnitude', () => {
    const scene = createScene(32, 20, 42);
    paintRect(scene, 4, 8, 6, 12, MaterialCode.ContactMinus);
    paintRect(scene, 6, 8, 10, 12, MaterialCode.Donor);
    paintRect(scene, 18, 8, 22, 12, MaterialCode.Donor);
    paintRect(scene, 22, 8, 24, 12, MaterialCode.ContactPlus);

    // Insulated Gate with massive potential (+20 V)
    paintRect(scene, 12, 4, 16, 6, MaterialCode.ContactPlus);
    paintRect(scene, 10, 6, 18, 8, MaterialCode.Insulator);

    scene.source = { voltage: 2.0, on: true };
    const world: WorldSettings = { ...DEFAULT_WORLD, coreRadius: 0.5, c: 5.0, pumpRate: 2 };
    const state = buildSimState(scene, world);

    state.lastGateVoltage = 20.0;
    refreshElectrodes(state);

    const gate = state.pump.electrodes.find((e) => e.isInsulatedGate)!;
    const source = state.pump.electrodes.find((e) => !e.isInsulatedGate && !e.isPlusSeed)!;
    const drain = state.pump.electrodes.find((e) => !e.isInsulatedGate && e.isPlusSeed)!;
    expect(gate.config.dcVoltage).toBe(20.0);

    // Verify active terminals remain the conduction source and drain, never the gate
    expect(state.pump.activeLowId).toBe(source.config.id);
    expect(state.pump.activeHighId).toBe(drain.config.id);
    expect(state.pump.activeLowSites).toBe(source.sites);
    expect(state.pump.activeHighSites).toBe(drain.sites);

    for (const s of gate.sites) {
      const idx = s.j * scene.width + s.i;
      expect(state.pump.isActivePumpSite(idx)).toBe(false);
    }
  });

  it('tracks activeLowSites and activeHighSites dynamically when electrode voltages invert', () => {
    const scene = createScene(32, 16, 42);
    // Left pad (id=1): ContactMinus, Right pad (id=2): ContactPlus
    paintRect(scene, 4, 6, 8, 10, MaterialCode.ContactMinus);
    paintRect(scene, 24, 6, 28, 10, MaterialCode.ContactPlus);
    paintRect(scene, 8, 6, 24, 10, MaterialCode.Metal);
    scene.source = { voltage: 4.0, on: true };

    const world: WorldSettings = { ...DEFAULT_WORLD, coreRadius: 0.5, c: 5.0, pumpRate: 2 };
    const state = buildSimState(scene, world);

    // Initially id=1 is -2V (low), id=2 is +2V (high)
    expect(state.pump.activeLowId).toBe(1);
    expect(state.pump.activeHighId).toBe(2);
    expect(state.pump.activeLowCentroid.x).toBeCloseTo(6.0, 2);
    expect(state.pump.activeHighCentroid.x).toBeCloseTo(26.0, 2);

    // Invert electrode voltages directly and refreshElectrodes
    scene.electrodes![0].dcVoltage = +6.0;
    scene.electrodes![1].dcVoltage = -6.0;
    refreshElectrodes(state);

    expect(state.pump.activeLowId).toBe(2);
    expect(state.pump.activeHighId).toBe(1);
    expect(state.pump.activeLowCentroid.x).toBeCloseTo(26.0, 2);
    expect(state.pump.activeHighCentroid.x).toBeCloseTo(6.0, 2);
  });

  it('syncContactShielded shields all electrode nuclei (excluding semiconductors) and zero wire sites outside the electrode', () => {
    const scene = createScene(20, 10, 42);
    paintRect(scene, 2, 3, 5, 6, MaterialCode.ContactMinus); // 3x3 = 9 sites
    paintRect(scene, 5, 3, 15, 6, MaterialCode.Metal);
    paintRect(scene, 15, 3, 18, 6, MaterialCode.ContactPlus); // 3x3 = 9 sites
    scene.source = { voltage: 4.0, on: true };

    const world: WorldSettings = { ...DEFAULT_WORLD, coreRadius: 0.5, c: 5.0, pumpRate: 2 };
    const state = buildSimState(scene, world);
    refreshElectrodes(state);

    for (let k = 0; k < state.nuclei.count; k++) {
      const si = Math.floor(state.nuclei.siteX[k]);
      const sj = Math.floor(state.nuclei.siteY[k]);
      const eId = state.pump.electrodeIdOfSite[sj * scene.width + si];
      if (eId > 0) {
        expect(state.nuclei.contactShielded[k]).toBe(1);
      } else {
        expect(state.nuclei.contactShielded[k]).toBe(0);
      }
    }
  });
});
