import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { SetupGrid } from '../../src/sim/setupGrid.js';
import { depositCharge } from '../../src/sim/deposit.js';
import { populate } from '../../src/sim/bonds.js';
import { Rng } from '../../src/sim/rng.js';
import { gaussError } from '../../src/sim/poisson.js';
import { syncElectrodesFromSourceVoltage } from '../../src/sim/psu.js';
import {
  buildSimState,
  createElectrodeFastCache,
  refreshElectrodes,
  refreshElectrodesFast,
  advanceClock,
} from '../../src/sim/simState.js';
import { morphSceneCells } from '../../src/sim/morph.js';
import { expectPositiveNorm } from '../gpu/helpers/guard.js';

describe('SimState setup layer extraction', () => {
  it('S1: buildSimState seeds lattice population with new Rng(scene.seed)', () => {
    const scene = createScene(10, 8, 13);
    paintRect(scene, 2, 2, 8, 6, MaterialCode.Metal);
    const state = buildSimState(scene, DEFAULT_WORLD);
    const replayed = populate(scene, state.world, new Rng(scene.seed));

    expectPositiveNorm('state.electrons.x', state.electrons.x);
    expect(state.electrons.x).toEqual(replayed.electrons.x);
    expect(state.electrons.y).toEqual(replayed.electrons.y);
  });

  it('S2: buildSimState runs solvePoissonInit on undriven scenes to satisfy Gauss law', () => {
    const scene = createScene(10, 8, 19);
    paintRect(scene, 2, 2, 8, 6, MaterialCode.Metal);
    const state = buildSimState(scene, DEFAULT_WORLD);

    expectPositiveNorm('state.grid.rho', state.grid.rho);
    expectPositiveNorm('state.grid.phi', state.grid.phi);
    expectPositiveNorm('state.grid.ex', state.grid.ex);
    expect(gaussError(state.grid)).toBeLessThan(1e-9);
  });

  it('S3: neutral metal scene deposits negative electron charges so net integrated rho is zero', () => {
    const scene = createScene(10, 8, 17);
    paintRect(scene, 2, 2, 8, 6, MaterialCode.Metal);
    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });

    const nucGrid = new SetupGrid(scene.width, scene.height, state.world, scene.fieldBoundary);
    for (let k = 0; k < state.nuclei.count; k++) {
      depositCharge(nucGrid, state.nuclei.x[k], state.nuclei.y[k], state.nuclei.charge[k]);
    }
    expectPositiveNorm('companion nucleus-only deposit max |rho|', nucGrid.rho);

    const cellArea = state.world.dx * state.world.dx;
    let netCharge = 0;
    for (let i = 0; i < state.grid.rho.length; i++) {
      netCharge += state.grid.rho[i] * cellArea;
    }
    expect(Math.abs(netCharge)).toBeLessThan(1e-10);
  });

  it('S4: siteToNucleus maps every populated nucleus site to its index k', () => {
    const scene = createScene(10, 8, 23);
    paintRect(scene, 2, 2, 7, 6, MaterialCode.Metal);
    const state = buildSimState(scene, DEFAULT_WORLD);

    expect(state.nuclei.count).toBeGreaterThan(1);
    for (let k = 0; k < state.nuclei.count; k++) {
      expect(state.siteToNucleus[state.nuclei.site[k]]).toBe(k);
    }
  });

  it('S5: dampedWall scene shields contact nuclei and leaves wire nuclei unshielded at construction', () => {
    const scene = createScene(12, 8, 31);
    paintRect(scene, 2, 2, 4, 6, MaterialCode.ContactPlus);
    paintRect(scene, 4, 2, 8, 6, MaterialCode.Metal);
    paintRect(scene, 8, 2, 10, 6, MaterialCode.ContactMinus);
    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });

    let shieldedCount = 0;
    let wireUnshieldedCount = 0;
    for (let k = 0; k < state.nuclei.count; k++) {
      const mat = scene.materials[state.nuclei.site[k]];
      if (mat === MaterialCode.ContactPlus || mat === MaterialCode.ContactMinus) {
        if (state.nuclei.contactShielded[k] === 1) shieldedCount++;
      } else if (mat === MaterialCode.Metal) {
        expect(state.nuclei.contactShielded[k]).toBe(0);
        wireUnshieldedCount++;
      }
    }
    expect(shieldedCount).toBeGreaterThan(0);
    expect(wireUnshieldedCount).toBeGreaterThan(0);
  });

  it('S6: conduction-electrode scene snapshots phi into phiPrev after initial relaxation', () => {
    const scene = createScene(12, 8, 37);
    scene.source.voltage = 2.0;
    scene.source.on = true;
    paintRect(scene, 2, 2, 4, 6, MaterialCode.ContactPlus);
    paintRect(scene, 8, 2, 10, 6, MaterialCode.ContactMinus);
    const state = buildSimState(scene, {
      ...DEFAULT_WORLD,
      dampedWall: true,
    });

    state.grid.phi.fill(0);
    state.grid.phiPrev.fill(0);
    refreshElectrodes(state, true);

    expectPositiveNorm('driven electrode max |phi|', state.grid.phi);
    expect(state.grid.phiPrev).toEqual(state.grid.phi);
  });

  it('S7: refreshElectrodes preserves lastGateVoltage on insulated gate when conduction electrodes exist', () => {
    const scene = createScene(16, 12, 41);
    scene.source.voltage = 2.0;
    scene.source.on = true;
    // Conduction terminals touching metal
    paintRect(scene, 2, 2, 4, 5, MaterialCode.ContactPlus);
    paintRect(scene, 4, 2, 12, 5, MaterialCode.Metal);
    paintRect(scene, 12, 2, 14, 5, MaterialCode.ContactMinus);
    // Insulator layer and insulated gate contact above it
    paintRect(scene, 6, 6, 10, 8, MaterialCode.Insulator);
    paintRect(scene, 6, 8, 10, 10, MaterialCode.ContactPlus);

    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });
    state.lastGateVoltage = 3;
    refreshElectrodes(state);

    const gate = state.pump.electrodes.find((e) => e.isInsulatedGate);
    expect(gate).toBeDefined();
    expect(gate!.config.dcVoltage).toBe(3);
    const sceneGate = state.scene.electrodes?.find((c) => c.id === gate!.config.id);
    expect(sceneGate?.dcVoltage).toBe(3);
  });

  it('S8 & S9: advanceClock increments time by steps * dt and stepCount by steps', () => {
    const scene = createScene(8, 8, 43);
    const state = buildSimState(scene, DEFAULT_WORLD);
    advanceClock(state, 4);
    expect(state.time).toBeCloseTo(4 * state.world.dt, 12);
    expect(state.stepCount).toBe(4);
  });

  it('S10: buildSimState forwards scene.fieldBoundary to SetupGrid', () => {
    const scene = createScene(8, 8, 47);
    scene.fieldBoundary = 'conducting';
    const state = buildSimState(scene, DEFAULT_WORLD);
    expect(state.grid.boundary).toBe('conducting');
  });

  it('S12: morphSceneCells on a standalone SimState updates nodeElectrodeId for newly painted contact cells', () => {
    const scene = createScene(12, 8, 53);
    paintRect(scene, 4, 2, 8, 6, MaterialCode.Metal);
    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });

    let beforePinned = 0;
    for (let i = 0; i < state.grid.nodeElectrodeId.length; i++) {
      if (state.grid.nodeElectrodeId[i] > 0) beforePinned++;
    }
    expect(beforePinned).toBe(0);

    morphSceneCells(state, [
      { x0: 2, y0: 2, x1: 3, y1: 5, material: MaterialCode.ContactPlus },
    ]);

    let afterPinned = 0;
    for (let i = 0; i < state.grid.nodeElectrodeId.length; i++) {
      if (state.grid.nodeElectrodeId[i] > 0) afterPinned++;
    }
    expect(afterPinned).toBeGreaterThan(0);
  });

  it('B6: buildSimState with conduction electrodes decouples initial Dirichlet phi from E so t = 0 satisfies Gauss law', () => {
    const scene = createScene(16, 12, 53);
    paintRect(scene, 2, 3, 5, 9, MaterialCode.ContactPlus);
    paintRect(scene, 5, 4, 11, 8, MaterialCode.Metal);
    paintRect(scene, 11, 3, 14, 9, MaterialCode.ContactMinus);
    scene.source = { voltage: 6.0, on: true };

    const state = buildSimState(scene, {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      dampedWall: true,
    });
    expectPositiveNorm('state.grid.phi', state.grid.phi);
    expect(gaussError(state.grid)).toBeLessThan(1e-9);
  });
});

describe('PERF-2 D2: refreshElectrodesFast topology cache parity', () => {
  function buildTwins(
    configure: (scene: Scene) => void,
    seed = 101,
  ): { sim: ReturnType<typeof buildSimState>; ref: ReturnType<typeof buildSimState> } {
    const sceneA = createScene(14, 10, seed);
    const sceneB = createScene(14, 10, seed);
    configure(sceneA);
    configure(sceneB);
    const world = { ...DEFAULT_WORLD, dampedWall: true };
    return {
      sim: buildSimState(sceneA, world),
      ref: buildSimState(sceneB, world),
    };
  }

  function expectElectrodesMatch(
    sim: ReturnType<typeof buildSimState>,
    ref: ReturnType<typeof buildSimState>,
  ): void {
    expect(sim.grid.sourceOn).toBe(ref.grid.sourceOn);
    expect(sim.pump.activeLowId).toBe(ref.pump.activeLowId);
    expect(sim.pump.activeHighId).toBe(ref.pump.activeHighId);
    expect(Array.from(sim.grid.electrodeVoltages)).toEqual(
      Array.from(ref.grid.electrodeVoltages),
    );
    expect(sim.pump.electrodes.length).toBe(ref.pump.electrodes.length);
    for (let k = 0; k < sim.pump.electrodes.length; k++) {
      const a = sim.pump.electrodes[k];
      const b = ref.pump.electrodes[k];
      expect(a.isInsulatedGate).toBe(b.isInsulatedGate);
      expect(a.isPlusSeed).toBe(b.isPlusSeed);
      expect(a.config).toEqual(b.config);
      expect(a.sites.length).toBe(b.sites.length);
    }
    expect(Array.from(sim.grid.electrodeId)).toEqual(Array.from(ref.grid.electrodeId));
    expect(Array.from(sim.grid.nodeElectrodeId)).toEqual(
      Array.from(ref.grid.nodeElectrodeId),
    );
    for (let i = 0; i < sim.grid.nodeElectrodeId.length; i++) {
      if (sim.grid.nodeElectrodeId[i] > 0) {
        expect(sim.grid.phi[i]).toBe(ref.grid.phi[i]);
      }
    }
    expect(Array.from(sim.nuclei.contactShielded)).toEqual(
      Array.from(ref.nuclei.contactShielded),
    );
  }

  function configureConductionAndGate(sim: ReturnType<typeof buildSimState>, ref: ReturnType<typeof buildSimState>): void {
    const gateIds = sim.pump.electrodes
      .filter((e) => e.isInsulatedGate)
      .map((e) => e.config.id);
    for (const scene of [sim.scene, ref.scene]) {
      for (const cfg of scene.electrodes ?? []) {
        if (gateIds.includes(cfg.id)) {
          cfg.mode = 'dc';
          cfg.dcVoltage = 1;
        } else {
          cfg.mode = 'ac';
          cfg.dcVoltage = 0;
          cfg.acAmplitude = 4;
          cfg.frequency = 0.15;
          cfg.phase = 0;
        }
      }
    }
  }

  it('PF4a: matches refreshElectrodes across AC phase advance, lastGateVoltage change, and source.on toggle', () => {
    const { sim, ref } = buildTwins((scene) => {
      scene.source = { voltage: 2, on: true };
      paintRect(scene, 1, 2, 3, 8, MaterialCode.ContactPlus);
      paintRect(scene, 3, 3, 10, 7, MaterialCode.Metal);
      paintRect(scene, 10, 2, 12, 8, MaterialCode.ContactMinus);
      paintRect(scene, 5, 8, 8, 9, MaterialCode.Insulator);
      paintRect(scene, 5, 9, 8, 10, MaterialCode.ContactPlus);
    });
    configureConductionAndGate(sim, ref);
    refreshElectrodes(sim, false);
    refreshElectrodes(ref, false);
    expect(sim.pump.electrodes.some((e) => e.isInsulatedGate)).toBe(true);

    const cache = createElectrodeFastCache();
    const sceneVersion = 0;
    refreshElectrodesFast(sim, sceneVersion, cache);
    expectElectrodesMatch(sim, ref);

    sim.time += 0.03;
    ref.time += 0.03;
    refreshElectrodesFast(sim, sceneVersion, cache);
    refreshElectrodes(ref, false);
    expectElectrodesMatch(sim, ref);

    sim.lastGateVoltage = 3.5;
    ref.lastGateVoltage = 3.5;
    refreshElectrodesFast(sim, sceneVersion, cache);
    refreshElectrodes(ref, false);
    expectElectrodesMatch(sim, ref);
    const gate = sim.pump.electrodes.find((e) => e.isInsulatedGate);
    expect(gate?.config.dcVoltage).toBe(3.5);
    expect(gate?.config.mode).toBe('dc');

    sim.scene.source.on = false;
    ref.scene.source.on = false;
    refreshElectrodesFast(sim, sceneVersion, cache);
    refreshElectrodes(ref, false);
    expectElectrodesMatch(sim, ref);
    expect(sim.grid.sourceOn).toBe(false);
    expect(Array.from(sim.grid.electrodeVoltages).every((v) => v === 0)).toBe(true);
  });

  it('PF4b: propagates direct sim.scene.source.voltage mutation without sceneVersion bump via syncElectrodesFromSourceVoltage inside !topologyValid', () => {
    const { sim, ref } = buildTwins((scene) => {
      scene.source = { voltage: 2, on: true };
      paintRect(scene, 1, 1, 3, 4, MaterialCode.ContactPlus);
      paintRect(scene, 5, 1, 9, 4, MaterialCode.Metal);
      paintRect(scene, 9, 1, 11, 4, MaterialCode.ContactMinus);
    });
    const cache = createElectrodeFastCache();
    refreshElectrodesFast(sim, 0, cache);
    refreshElectrodes(ref, false);
    expectElectrodesMatch(sim, ref);

    sim.scene.source.voltage = 12;
    ref.scene.source.voltage = 12;
    refreshElectrodesFast(sim, 0, cache);
    syncElectrodesFromSourceVoltage(ref.scene);
    refreshElectrodes(ref, false);
    expectElectrodesMatch(sim, ref);
    expect(sim.scene.electrodes?.some((cfg) => cfg.dcVoltage === 6)).toBe(true);
  });

  it('PF4c: switchOpen toggle without sceneVersion bump reclassifies a Switch-adjacent ContactPlus pad from insulated gate to conduction and updates pump/phi pins', () => {
    const { sim, ref } = buildTwins((scene) => {
      scene.source = { voltage: 2, on: true };
      scene.switchOpen = true;
      paintRect(scene, 2, 2, 5, 5, MaterialCode.ContactPlus);
      paintRect(scene, 2, 5, 5, 6, MaterialCode.Insulator);
      paintRect(scene, 5, 2, 6, 5, MaterialCode.Switch);
      paintRect(scene, 9, 2, 12, 5, MaterialCode.ContactMinus);
      paintRect(scene, 12, 2, 14, 5, MaterialCode.Metal);
    });
    sim.lastGateVoltage = 3.5;
    ref.lastGateVoltage = 3.5;
    const cache = createElectrodeFastCache();
    refreshElectrodesFast(sim, 0, cache);
    refreshElectrodes(ref, false);
    const padBefore = sim.pump.electrodes.find((e) =>
      e.sites.some((site) => site.i === 2 && site.j === 2),
    );
    expect(padBefore).toBeDefined();
    expect(padBefore?.isInsulatedGate).toBe(true);
    expectElectrodesMatch(sim, ref);

    sim.scene.switchOpen = false;
    ref.scene.switchOpen = false;
    refreshElectrodesFast(sim, 0, cache);
    refreshElectrodes(ref, false);
    const padAfter = sim.pump.electrodes.find((e) =>
      e.sites.some((site) => site.i === 2 && site.j === 2),
    );
    expect(padAfter).toBeDefined();
    expect(padAfter?.isInsulatedGate).toBe(false);
    expectElectrodesMatch(sim, ref);
  });
});
