import { describe, it, expect, vi } from 'vitest';
import { createScene, paintRect, MaterialCode, type ElectrodeConfig } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Engine } from '../../src/sim/engine.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  syncElectrodesFromSourceVoltage,
} from '../../src/sim/psu.js';
import * as poisson from '../../src/sim/poisson.js';
import { getExperimentById } from '../../src/ui/experiments.js';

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

    const engine = new Engine(scene, world);

    // Initial Dirichlet potential should be solved on grid.phi
    const phiCenterPlus = engine.grid.samplePhi(5.5, 5.5);
    const phiCenterMinus = engine.grid.samplePhi(17.5, 5.5);
    expect(phiCenterPlus).toBeGreaterThan(0.5);
    expect(phiCenterMinus).toBeLessThan(-0.5);

    // Configure PSU #1 with AC waveform
    const psu1 = engine.scene.electrodes?.find((e) => e.id === 1);
    expect(psu1).toBeDefined();
    if (psu1) {
      psu1.mode = 'ac';
      psu1.acAmplitude = 4.0;
      psu1.frequency = 0.25; // period = 4.0s
      psu1.phase = 0.0;
    }

    // Run engine and verify oscillation of potential at PSU #1
    let foundPositive = false;
    let foundNegative = false;

    for (let step = 0; step < 250; step++) {
      engine.step();
      const phi1 = engine.grid.samplePhi(5.5, 5.5);
      if (phi1 > 1.0) foundPositive = true;
      if (phi1 < -1.0) foundNegative = true;

      // Interior of PSU #1 electrode cells: check that Ex, Ey, and Bz remain 0
      const cellI = Math.floor(5.5 / engine.grid.dx);
      const cellJ = Math.floor(5.5 / engine.grid.dx);
      const bzInterior = Math.abs(engine.grid.bz[engine.grid.indexBz(cellI, cellJ)]);
      expect(bzInterior).toBe(0);

      // Ex inside interior edge of electrode: between cell (cellI, cellJ - 1) and cell (cellI, cellJ) -> both in electrode
      const exInterior = Math.abs(engine.grid.ex[engine.grid.indexEx(cellI, cellJ)]);
      expect(exInterior).toBe(0);

      // Ey inside interior edge of electrode: between cell (cellI - 1, cellJ) and cell (cellI, cellJ) -> both in electrode
      const eyInterior = Math.abs(engine.grid.ey[engine.grid.indexEy(cellI, cellJ)]);
      expect(eyInterior).toBe(0);
    }

    expect(foundPositive).toBe(true);
    expect(foundNegative).toBe(true);
  });

  it('performs self-regulating field emission without discrete magnetic shocks (|Bz| < 1.5)', () => {
    const scene = createScene(32, 16, 42);
    // Closed-loop circuit with PSU electrodes and metal
    paintRect(scene, 4, 6, 8, 10, MaterialCode.ContactPlus);
    paintRect(scene, 24, 6, 28, 10, MaterialCode.ContactMinus);
    paintRect(scene, 8, 6, 24, 10, MaterialCode.Metal);

    scene.source = { voltage: 2.0, on: true };

    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5, // dampedWall = true
      c: 5.0,
      pumpRate: 2,
      surroundingsTemperature: 0.25,
    };

    const engine = new Engine(scene, world);
    let maxBz = 0;

    for (let s = 0; s < 200; s++) {
      engine.step();
      for (let idx = 0; idx < engine.grid.bz.length; idx++) {
        const val = Math.abs(engine.grid.bz[idx]);
        if (val > maxBz) {
          maxBz = val;
        }
      }
    }

    // Transfers occur via self-regulating field emission
    expect(engine.pump.transfers).toBeGreaterThan(0);
    // Field emission with zero teleportation displacement produces low magnetic noise (|Bz| < 1.5)
    expect(maxBz).toBeLessThan(1.5);

    // When work function is raised above emission drive, emission halts completely
    const sceneHighWf = createScene(32, 16, 42);
    paintRect(sceneHighWf, 4, 6, 8, 10, MaterialCode.ContactPlus);
    paintRect(sceneHighWf, 24, 6, 28, 10, MaterialCode.ContactMinus);
    paintRect(sceneHighWf, 8, 6, 24, 10, MaterialCode.Metal);
    sceneHighWf.source = { voltage: 2.0, on: true };
    const disc = discoverElectrodes(sceneHighWf);
    for (const el of disc.electrodes) {
      el.config.workFunction = 50.0;
    }
    sceneHighWf.electrodes = disc.electrodes.map((e) => e.config);

    const engineHighWf = new Engine(sceneHighWf, world);
    for (let s = 0; s < 50; s++) {
      engineHighWf.step();
    }
    expect(engineHighWf.pump.transfers).toBe(0);
  });

  it('sustains non-stalling DC current and attracts free electrons into ContactPlus over 900 steps', () => {
    const exp = getExperimentById('f1-wide-vs-narrow')!;
    const scene = exp.buildScene();
    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      ...exp.worldOverrides,
      coreRadius: 0.5,
      c: 5.0,
    };
    const engine = new Engine(scene, world);

    for (let step = 0; step < 300; step++) {
      engine.step();
    }
    const transfers300 = engine.pump.transfers;
    expect(transfers300).toBeGreaterThan(10);

    for (let step = 300; step < 600; step++) {
      engine.step();
    }
    const transfers600 = engine.pump.transfers;
    expect(transfers600).toBeGreaterThanOrEqual(transfers300);

    const tempE = { x: 0, y: 0 };
    let sumEx = 0;
    let sampleSteps = 0;
    for (let step = 600; step < 900; step++) {
      engine.step();
      let stepEx = 0;
      let count = 0;
      for (let y = 6; y < 14; y += 0.5) {
        engine.grid.sampleE(45.5, y, tempE);
        stepEx += tempE.x;
        count++;
      }
      sumEx += stepEx / count;
      sampleSteps++;
    }
    const transfers900 = engine.pump.transfers;
    expect(transfers900).toBeGreaterThanOrEqual(transfers600);

    // Verify electric field outside ContactPlus points out of ContactPlus into the wire
    // In f1-wide-vs-narrow, ContactPlus is at x in [36, 45), y in [5, 15).
    // The adjacent wire is at x in [45, 65), y in [5, 15).
    // Time-averaged Ex outside ContactPlus across the lead cross-section (x = 45.5) should be positive
    // (pointing out of ContactPlus, attracting electrons into ContactPlus).
    const avgEx = sumEx / sampleSteps;
    expect(avgEx).toBeGreaterThan(0);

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

  it('updates electrode voltages and transfers electrons in stagePump without invoking relaxDirichletPhi', () => {
    const scene = createScene(24, 16, 42);
    paintRect(scene, 4, 4, 8, 8, MaterialCode.ContactPlus);
    paintRect(scene, 16, 4, 20, 8, MaterialCode.ContactMinus);
    paintRect(scene, 8, 5, 16, 7, MaterialCode.Metal);
    scene.source = { voltage: 4.0, on: true };

    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      c: 5.0,
      dt: 0.02,
    };

    const engine = new Engine(scene, world);
    engine.grid.electrodeVoltages.fill(0);

    const relaxSpy = vi.spyOn(poisson, 'relaxDirichletPhi');
    relaxSpy.mockClear();

    try {
      engine.stagePump();

      // Verify electrode voltages were evaluated and updated
      expect(engine.grid.electrodeVoltages[1]).toBeCloseTo(0.7, 2);
      expect(engine.grid.electrodeVoltages[2]).toBeCloseTo(-0.7, 2);

      // Verify relaxDirichletPhi was NOT called during stagePump
      expect(relaxSpy).not.toHaveBeenCalled();
    } finally {
      relaxSpy.mockRestore();
    }
  });

  it('sustains steady-state wire electric field, current, and contact populations (>= 60 of 99) on f2-field-before-flow at 20.0 V over 2000 steps with polarity flip', () => {
    const preset = getExperimentById('f2-field-before-flow');
    const scene = preset.buildScene();
    const world: WorldSettings = { ...DEFAULT_WORLD, ...preset.worldOverrides };
    scene.source = { voltage: 20.0, on: true };
    const engine = new Engine(scene, world);
    engine.setSource(20.0, true);

    // Flip polarity at start so PSU #1 = +10 V and PSU #2 = -10 V
    for (let i = 0; i < scene.materials.length; i++) {
      if (scene.materials[i] === MaterialCode.ContactPlus) {
        scene.materials[i] = MaterialCode.ContactMinus;
      } else if (scene.materials[i] === MaterialCode.ContactMinus) {
        scene.materials[i] = MaterialCode.ContactPlus;
      }
    }
    for (const cfg of scene.electrodes ?? []) {
      cfg.dcVoltage = -cfg.dcVoltage;
    }
    engine.refreshElectrodes();

    for (let s = 0; s < 1000; s++) {
      engine.step();
    }

    // Flip polarity at step 1000 and back at step 1200, then run to step 2000
    for (const cfg of scene.electrodes ?? []) {
      cfg.dcVoltage = -cfg.dcVoltage;
    }
    engine.refreshElectrodes();
    for (let s = 1000; s < 1200; s++) {
      engine.step();
    }
    for (const cfg of scene.electrodes ?? []) {
      cfg.dcVoltage = -cfg.dcVoltage;
    }
    engine.refreshElectrodes();
    for (let s = 1200; s < 1500; s++) {
      engine.step();
    }

    const xferAt1500 = engine.pump.getState().transfers;
    let sumExTop = 0;
    let sumExBotL = 0;
    let sampleCount = 0;
    const nx = engine.grid.nx;

    for (let s = 1500; s < 2000; s++) {
      engine.step();
      if ((s + 1) % 50 === 0) {
        let exTop = 0;
        let nTop = 0;
        for (let gj = 44; gj < 52; gj++) {
          for (let gi = 40; gi < 160; gi++) {
            exTop += engine.grid.ex[gj * nx + gi];
            nTop++;
          }
        }
        let exBotL = 0;
        let nBotL = 0;
        for (let gj = 10; gj < 28; gj++) {
          for (let gi = 28; gi < 72; gi++) {
            exBotL += engine.grid.ex[gj * nx + gi];
            nBotL++;
          }
        }
        sumExTop += exTop / nTop;
        sumExBotL += exBotL / nBotL;
        sampleCount++;
      }
    }

    const xferAt2000 = engine.pump.getState().transfers;
    expect(xferAt2000 - xferAt1500).toBeGreaterThan(20);
    expect(sumExTop / sampleCount).toBeGreaterThan(0.02);
    expect(sumExBotL / sampleCount).toBeLessThan(-0.02);

    let free1 = 0;
    let free2 = 0;
    const w = scene.width;
    const h = scene.height;
    const eIdMap = engine.pump.electrodeIdOfSite;
    for (let i = 0; i < engine.electrons.count; i++) {
      if (engine.electrons.bound[i] !== 0) continue;
      const si = Math.floor(engine.electrons.x[i]);
      const sj = Math.floor(engine.electrons.y[i]);
      if (si >= 0 && si < w && sj >= 0 && sj < h) {
        const eid = eIdMap[sj * w + si];
        if (eid === 1) free1++;
        else if (eid === 2) free2++;
      }
    }
    expect(free1).toBeGreaterThanOrEqual(60);
    expect(free2).toBeGreaterThanOrEqual(60);
  });
});

