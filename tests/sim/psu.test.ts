import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode, type ElectrodeConfig } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { buildSimState, advanceClock, refreshElectrodes } from '../../src/sim/simState.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  syncElectrodesFromSourceVoltage,
} from '../../src/sim/psu.js';

describe('Power Supply Unit (PSU) & Dirichlet Boundaries', () => {
  it('discovers contiguous electrodes with flood-fill, boundaries, centroids and configs', () => {
    const scene = createScene(20, 20, 42);
    // Block 1: ContactPlus at [2..6) x [2..6)
    paintRect(scene, 2, 2, 6, 6, MaterialCode.ContactPlus);
    // Block 2: ContactMinus at [10..14) x [2..6)
    paintRect(scene, 10, 2, 14, 6, MaterialCode.ContactMinus);
    // Metal bridge between [6..10) x [3..5)
    paintRect(scene, 6, 3, 10, 5, MaterialCode.Metal);

    scene.source = { voltage: 4.0, on: true };

    const result = discoverElectrodes(scene);
    expect(result.electrodes).toHaveLength(2);

    const [e1, e2] = result.electrodes;
    expect(e1.config.id).toBe(1);
    expect(e1.config.label).toBe('PSU #1');
    expect(e1.config.mode).toBe('dc');
    expect(e1.config.dcVoltage).toBe(2.0); // +0.5 * 4.0
    expect(e1.isPlusSeed).toBe(true);
    expect(e1.sites).toHaveLength(16);
    expect(e1.centroid.x).toBeCloseTo(4.0, 4);
    expect(e1.centroid.y).toBeCloseTo(4.0, 4);

    expect(e2.config.id).toBe(2);
    expect(e2.config.label).toBe('PSU #2');
    expect(e2.config.mode).toBe('dc');
    expect(e2.config.dcVoltage).toBe(-2.0); // -0.5 * 4.0
    expect(e2.isPlusSeed).toBe(false);
    expect(e2.sites).toHaveLength(16);
    expect(e2.centroid.x).toBeCloseTo(12.0, 4);
    expect(e2.centroid.y).toBeCloseTo(4.0, 4);

    // Boundary edges for e1 should detect Metal neighbor at i=6, j=3 and j=4
    const metalEdgesE1 = e1.boundaryEdges.filter(
      (b) => b.nbrI === 6 && (b.nbrJ === 3 || b.nbrJ === 4),
    );
    expect(metalEdgesE1.length).toBe(2);
    expect(metalEdgesE1[0].nx).toBe(1);
    expect(metalEdgesE1[0].ny).toBe(0);

    // Boundary edges for e2 should detect Metal neighbor at i=9, j=3 and j=4
    const metalEdgesE2 = e2.boundaryEdges.filter(
      (b) => b.nbrI === 9 && (b.nbrJ === 3 || b.nbrJ === 4),
    );
    expect(metalEdgesE2.length).toBe(2);
    expect(metalEdgesE2[0].nx).toBe(-1);
    expect(metalEdgesE2[0].ny).toBe(0);

    // Verify electrodeIdOfSite
    expect(result.electrodeIdOfSite[2 * scene.width + 2]).toBe(1);
    expect(result.electrodeIdOfSite[2 * scene.width + 10]).toBe(2);
    expect(result.electrodeIdOfSite[3 * scene.width + 7]).toBe(0); // Metal
    expect(result.electrodeIdOfSite[0]).toBe(0); // Vacuum

    // Test syncElectrodesFromSourceVoltage
    scene.source.voltage = 6.0;
    syncElectrodesFromSourceVoltage(scene);
    expect(scene.electrodes?.[0].dcVoltage).toBe(3.0);
    expect(scene.electrodes?.[1].dcVoltage).toBe(-3.0);
  });

  it('discovers electrodes painted with unified Contact/psu material and assigns complementary DC voltages', () => {
    const scene = createScene(20, 20, 42);
    // Two separate electrode pads painted with universal MaterialCode.Contact (6)
    paintRect(scene, 2, 2, 6, 6, MaterialCode.Contact);
    paintRect(scene, 10, 2, 14, 6, MaterialCode.Contact);
    paintRect(scene, 6, 3, 10, 5, MaterialCode.Metal);
    scene.source = { voltage: 8.0, on: true };

    const result = discoverElectrodes(scene);
    expect(result.electrodes).toHaveLength(2);

    const [e1, e2] = result.electrodes;
    expect(e1.config.id).toBe(1);
    expect(e2.config.id).toBe(2);
    // Automatically paired with complementary DC voltages
    expect(e1.config.dcVoltage).toBeCloseTo(+4.0, 4);
    expect(e2.config.dcVoltage).toBeCloseTo(-4.0, 4);

    // Syncing from source voltage preserves complementary pairing
    scene.source.voltage = 10.0;
    syncElectrodesFromSourceVoltage(scene);
    expect(scene.electrodes?.[0].dcVoltage).toBeCloseTo(+5.0, 4);
    expect(scene.electrodes?.[1].dcVoltage).toBeCloseTo(-5.0, 4);
  });

  it('evaluates AC and DC waveforms and pins Dirichlet potential on grid.phi with zero internal Maxwell fields', () => {
    const scene = createScene(24, 16, 42);
    paintRect(scene, 4, 4, 8, 8, MaterialCode.ContactPlus);
    paintRect(scene, 16, 4, 20, 8, MaterialCode.ContactMinus);
    paintRect(scene, 8, 5, 16, 7, MaterialCode.Metal);

    scene.source = { voltage: 4.0, on: true };

    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5, // dampedWall = true -> activates PSU Dirichlet solver
      c: 5.0,
      dt: 0.02,
    };

    const state = buildSimState(scene, world);

    // Initial Dirichlet potential should be solved on grid.phi
    const phiCenterPlus = state.grid.samplePhi(5.5, 5.5);
    const phiCenterMinus = state.grid.samplePhi(17.5, 5.5);
    expect(phiCenterPlus).toBeGreaterThan(0.5);
    expect(phiCenterMinus).toBeLessThan(-0.5);

    // Configure PSU #1 with AC waveform
    const psu1 = state.scene.electrodes?.find((e) => e.id === 1);
    expect(psu1).toBeDefined();
    if (psu1) {
      psu1.mode = 'ac';
      psu1.acAmplitude = 4.0;
      psu1.frequency = 0.25; // period = 4.0s
      psu1.phase = 0.0;
    }

    // Advance clock and refresh electrodes to verify oscillation of potential at PSU #1
    let foundPositive = false;
    let foundNegative = false;

    for (let step = 0; step < 250; step++) {
      advanceClock(state, 1);
      refreshElectrodes(state);
      const phi1 = state.grid.samplePhi(5.5, 5.5);
      if (phi1 > 1.0) foundPositive = true;
      if (phi1 < -1.0) foundNegative = true;

      // Interior of PSU #1 electrode cells: check that Ex and Ey remain 0
      const cellI = Math.floor(5.5 / state.grid.dx);
      const cellJ = Math.floor(5.5 / state.grid.dx);

      // Ex inside interior edge of electrode: between cell (cellI, cellJ - 1) and cell (cellI, cellJ) -> both in electrode
      const exInterior = Math.abs(state.grid.ex[state.grid.indexEx(cellI, cellJ)]);
      expect(exInterior).toBe(0);

      // Ey inside interior edge of electrode: between cell (cellI - 1, cellJ) and cell (cellI, cellJ) -> both in electrode
      const eyInterior = Math.abs(state.grid.ey[state.grid.indexEy(cellI, cellJ)]);
      expect(eyInterior).toBe(0);
    }

    expect(foundPositive).toBe(true);
    expect(foundNegative).toBe(true);
  });

  it('evaluates insulated gate AC and DC voltages with 1.0 ramp without startup dampening', () => {
    const dcCfg: ElectrodeConfig = {
      id: 1,
      label: 'Gate #1',
      mode: 'dc',
      dcVoltage: 3.5,
      acAmplitude: 0,
      frequency: 1,
      phase: 0,
      workFunction: 0.08,
    };
    // At time=0, standard electrode gets 0.35 * 3.5 = 1.225 V; insulated gate gets 3.5 V
    expect(evaluateElectrodeVoltage(dcCfg, 0, true, false)).toBeCloseTo(1.225, 4);
    expect(evaluateElectrodeVoltage(dcCfg, 0, true, true)).toBeCloseTo(3.5, 4);

    const acCfg: ElectrodeConfig = {
      id: 2,
      label: 'Gate #2',
      mode: 'ac',
      dcVoltage: 1.0,
      acAmplitude: 2.0,
      frequency: 0.5,
      phase: 0.5 * Math.PI,
      workFunction: 0.08,
    };
    // At time=0, sin(pi/2) = 1 -> vBase = 1.0 + 2.0 = 3.0 V
    // Standard electrode gets 0.35 * 3.0 = 1.05 V; insulated gate gets 1.0 * 3.0 = 3.0 V
    expect(evaluateElectrodeVoltage(acCfg, 0, true, false)).toBeCloseTo(1.05, 4);
    expect(evaluateElectrodeVoltage(acCfg, 0, true, true)).toBeCloseTo(3.0, 4);

    // Source off always returns 0
    expect(evaluateElectrodeVoltage(acCfg, 0, false, true)).toBe(0);
  });
});
