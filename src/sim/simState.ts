// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/simState.ts — Constructs and maintains the solver-free TypeScript simulation setup state (`SimState`) for GPU upload, electrode refreshing, and cell morphing.
 * @scope Owns `SimState`, `initSimState`, `buildSimState`, `syncElectrodes`, `refreshElectrodes`, `ElectrodeFastCache`, `createElectrodeFastCache`, `refreshElectrodesFast`, `setSource`, `setSwitchOpen`, `hasInsulatedGate`, `getGateVoltage`, `setGateVoltage`, `setSurroundingsTemperature`, `syncWorldParams`, and `advanceClock`; re-exports `computeMaxFreeDensity` from `scene.ts`.
 * @anti-scope Must never import the CPU time-stepping solver (`Engine`, `FieldGrid`, `forces`, `bondDynamics`, `thermostat`), UI DOM modules, or WebGPU APIs.
 * @invariants
 * - WHEN `initSimState` or `buildSimState` constructs a `SimState`, THE simState module SHALL validate `checkStability` against `computeMaxFreeDensity(scene)`, populate lattice particles and bonds with `new Rng(scene.seed)`, initialize zero-filled `padRho` matching `grid.rho.length`, deposit initial charges, solve the initial Poisson potential (`solvePoissonInit`), and synchronize electrode pins and contact shielding (`syncElectrodes`).
 * - WHEN `refreshElectrodes(state, relaxInterior)` executes, THE simState module SHALL synchronize `pump` from `state.scene`, preserve `state.lastGateVoltage` on insulated gates when conduction electrodes exist, update `grid.electrodeId` / `nodeElectrodeId`, populate `nuclei.contactShielded` via `pump.syncContactShielded(state)`, and either pin electrode nodes only (`relaxInterior === false`) or, when conduction electrodes exist, run 40-sweep decoupled Dirichlet relaxation (`coupleE === false`) and copy `grid.phi` into `grid.phiPrev` without disturbing `grid.ex` / `grid.ey`.
 * - WHEN `setSource`, `setSwitchOpen`, or `setGateVoltage` mutates source, switch, or insulated-gate configuration on `state`, THE simState module SHALL update `state.scene` (and `state.lastGateVoltage` / `pump.electrodes` for gates) and invoke `syncElectrodes(state)`.
 * - WHEN `syncWorldParams(state, w)` or `setSurroundingsTemperature(state, T)` updates world settings on `state`, THE simState module SHALL resolve merged `WorldSettings` and synchronize `state.grid.c = state.world.c` (or update `state.world.surroundingsTemperature`).
 * - WHEN `advanceClock(state, steps)` executes, THE simState module SHALL advance `state.time` by `steps * state.world.dt` and `state.stepCount` by `steps`.
 * - WHEN `refreshElectrodesFast(sim, sceneVersion, cache)` runs with a valid topology cache (`scene`, `sceneVersion`, `switchOpen`, `Object.is(sourceVoltage)`, width, height, electrode count, node count), THE simState module SHALL copy scalar electrode configs from `scene.electrodes`, enforce `sim.lastGateVoltage` on insulated gates when conduction electrodes exist, recompute `grid.sourceOn` and `grid.electrodeVoltages` in-place via public `evaluateElectrodeVoltage`, call `sim.pump.updateActiveTerminals(ev)` and `sim.pump.syncContactShielded(sim)`, and scatter compact `< 400` pinned `grid.phi` node writes with `0 B` allocation; WHEN invalid it SHALL propagate direct `scene.source.voltage` changes via `syncElectrodesFromSourceVoltage`, call `refreshElectrodes(sim, false)`, and refresh the cached pins.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

import {
  type WorldSettings,
  resolveWorldSettings,
  checkStability,
  StabilityError,
  type StabilityReport,
} from './world.js';
import {
  type Scene,
  type ElectrodeConfig,
  computeMaxFreeDensity,
} from './scene.js';
import { SetupGrid } from './setupGrid.js';
import { type Electrons, type Nuclei, ElectronBoundState } from './particles.js';
import { type BondTopology, populate } from './bonds.js';
import { depositCharge } from './deposit.js';
import { solvePoissonInit, relaxDirichletPhi } from './poisson.js';
import { Rng } from './rng.js';
import { evaluateElectrodeVoltage, syncElectrodesFromSourceVoltage } from './psu.js';
import type { CrossingCounter } from './diagnostics.js';
import { ElectronPump } from './pump.js';

export { computeMaxFreeDensity };

export interface SimState<G extends SetupGrid = SetupGrid> {
  readonly scene: Scene;
  world: WorldSettings;
  readonly rng: Rng;
  readonly stability: StabilityReport;
  readonly grid: G;
  readonly padRho: Float32Array;
  readonly nuclei: Nuclei;
  readonly electrons: Electrons;
  bonds: BondTopology;
  readonly siteToNucleus: Int32Array;
  readonly pump: ElectronPump;
  readonly crossingCounters: CrossingCounter[];
  time: number;
  stepCount: number;
  lastGateVoltage: number;
}

export function initSimState<G extends SetupGrid>(
  scene: Scene,
  world: Partial<WorldSettings> | undefined,
  makeGrid: (w: WorldSettings) => G,
): SimState<G> {
  const resolvedWorld = resolveWorldSettings(world);
  const rng = new Rng(scene.seed);
  const totalSites = scene.width * scene.height;

  const maxDensity = computeMaxFreeDensity(scene);

  const stability = checkStability(resolvedWorld, maxDensity);
  if (!stability.ok) {
    throw new StabilityError(stability);
  }

  const grid = makeGrid(resolvedWorld);

  const pop = populate(scene, resolvedWorld, rng);

  const siteToNucleus = new Int32Array(totalSites).fill(-1);
  for (let k = 0; k < pop.nuclei.count; k++) {
    siteToNucleus[pop.nuclei.site[k]] = k;
  }

  grid.rho.fill(0);
  for (let k = 0; k < pop.nuclei.count; k++) {
    depositCharge(
      grid,
      pop.nuclei.x[k],
      pop.nuclei.y[k],
      pop.nuclei.charge[k],
    );
  }
  for (let i = 0; i < pop.electrons.count; i++) {
    if (pop.electrons.bound[i] === ElectronBoundState.Inactive) continue;
    depositCharge(grid, pop.electrons.x[i], pop.electrons.y[i], -1);
  }
  solvePoissonInit(grid);

  const pump = new ElectronPump(scene);
  const state: SimState<G> = {
    scene,
    world: resolvedWorld,
    rng,
    stability,
    grid,
    padRho: new Float32Array(grid.rho.length),
    nuclei: pop.nuclei,
    electrons: pop.electrons,
    bonds: pop.bonds,
    siteToNucleus,
    pump,
    crossingCounters: [],
    time: 0,
    stepCount: 0,
    lastGateVoltage: 0,
  };
  syncElectrodes(state);
  return state;
}

export function buildSimState(
  scene: Scene,
  world?: Partial<WorldSettings>,
): SimState<SetupGrid> {
  return initSimState(scene, world, (w) => new SetupGrid(scene.width, scene.height, w, scene.fieldBoundary));
}

export function syncElectrodes(state: SimState): void {
  syncElectrodesFromSourceVoltage(state.scene);
  refreshElectrodes(state);
}

export function refreshElectrodes(state: SimState, relaxInterior = true): void {
  const { scene, pump, grid } = state;
  pump.syncFromScene(scene);
  if (!scene.electrodes) {
    scene.electrodes = pump.electrodes.map((e) => e.config);
  }

  const hasConductionElectrodes = pump.electrodes.some((e) => !e.isInsulatedGate);
  if (hasConductionElectrodes) {
    for (const e of pump.electrodes) {
      if (e.isInsulatedGate) {
        e.config.dcVoltage = state.lastGateVoltage;
        e.config.mode = 'dc';
        const cfg = scene.electrodes.find((c) => c.id === e.config.id);
        if (cfg) {
          cfg.dcVoltage = state.lastGateVoltage;
          cfg.mode = 'dc';
        }
      }
    }
  }

  let maxAbsV = Math.abs(scene.source.voltage);
  for (const e of pump.electrodes) {
    const v = Math.abs(e.config.dcVoltage);
    if (v > maxAbsV) maxAbsV = v;
    if (e.config.mode === 'ac' && e.config.acAmplitude > maxAbsV) {
      maxAbsV = e.config.acAmplitude;
    }
  }

  grid.sourceOn = scene.source.on && maxAbsV > 0;

  const voltages = pump.computeVoltages(state.time, grid.sourceOn);
  grid.setElectrodes(pump.electrodeIdOfSite, voltages);
  pump.syncContactShielded(state);

  if (!relaxInterior) {
    const ids = grid.nodeElectrodeId;
    const ev = grid.electrodeVoltages;
    const phi = grid.phi;
    for (let idx = 0; idx < ids.length; idx++) {
      const eId = ids[idx];
      if (eId > 0) phi[idx] = ev[eId];
    }
    return;
  }

  if (hasConductionElectrodes) {
    const sweeps = Math.max(40, Math.round((40 * Math.max(scene.width, scene.height)) / 70));
    relaxDirichletPhi(grid, sweeps, false);
    grid.phiPrev.set(grid.phi);
  }
}

export interface ElectrodeFastCache {
  populated: boolean;
  scene: Scene | null;
  sceneVersion: number;
  switchOpen: boolean;
  sourceVoltage: number;
  width: number;
  height: number;
  electrodeCount: number;
  nodeCount: number;
  hasConductionElectrodes: boolean;
  pinnedCount: number;
  pinnedNodeIndices: Uint32Array;
  pinnedNodeIds: Uint8Array;
}

export function createElectrodeFastCache(): ElectrodeFastCache {
  return {
    populated: false,
    scene: null,
    sceneVersion: -1,
    switchOpen: false,
    sourceVoltage: Number.NaN,
    width: 0,
    height: 0,
    electrodeCount: -1,
    nodeCount: -1,
    hasConductionElectrodes: false,
    pinnedCount: 0,
    pinnedNodeIndices: new Uint32Array(0),
    pinnedNodeIds: new Uint8Array(0),
  };
}

export function refreshElectrodesFast(
  sim: SimState,
  sceneVersion: number,
  cache: ElectrodeFastCache,
): void {
  const { scene, grid } = sim;
  const topologyValid =
    cache.populated &&
    cache.scene === scene &&
    cache.sceneVersion === sceneVersion &&
    cache.switchOpen === scene.switchOpen && Object.is(cache.sourceVoltage, scene.source.voltage) &&
    cache.width === scene.width &&
    cache.height === scene.height &&
    scene.electrodes !== undefined &&
    scene.electrodes.length === cache.electrodeCount &&
    sim.pump.electrodes.length === cache.electrodeCount &&
    grid.nodeElectrodeId.length === cache.nodeCount;

  if (!topologyValid) {
    if (
      cache.populated &&
      cache.scene === scene &&
      cache.sceneVersion === sceneVersion &&
      !Object.is(cache.sourceVoltage, scene.source.voltage)
    ) {
      syncElectrodesFromSourceVoltage(scene);
    }
    refreshElectrodes(sim, false);
    const nodeIds = grid.nodeElectrodeId;
    let pinnedCount = 0;
    for (let idx = 0; idx < nodeIds.length; idx++) {
      const eId = nodeIds[idx];
      if (eId > 0) {
        if (pinnedCount >= cache.pinnedNodeIndices.length) {
          const nextCapacity = Math.max(64, cache.pinnedNodeIndices.length * 2);
          const nextIndices = new Uint32Array(nextCapacity);
          nextIndices.set(cache.pinnedNodeIndices);
          cache.pinnedNodeIndices = nextIndices;
          const nextIds = new Uint8Array(nextCapacity);
          nextIds.set(cache.pinnedNodeIds);
          cache.pinnedNodeIds = nextIds;
        }
        cache.pinnedNodeIndices[pinnedCount] = idx;
        cache.pinnedNodeIds[pinnedCount] = eId;
        pinnedCount++;
      }
    }
    cache.pinnedCount = pinnedCount;
    cache.populated = true;
    cache.scene = scene;
    cache.sceneVersion = sceneVersion;
    cache.switchOpen = scene.switchOpen;
    cache.sourceVoltage = scene.source.voltage;
    cache.width = scene.width;
    cache.height = scene.height;
    cache.electrodeCount = sim.pump.electrodes.length;
    cache.nodeCount = grid.nodeElectrodeId.length;
    cache.hasConductionElectrodes = sim.pump.electrodes.some((el) => !el.isInsulatedGate);
    return;
  }

  const sceneElectrodes = scene.electrodes!;
  for (let k = 0; k < sim.pump.electrodes.length; k++) {
    const e = sim.pump.electrodes[k];
    let cfg: ElectrodeConfig | undefined;
    for (let m = 0; m < sceneElectrodes.length; m++) {
      const candidate = sceneElectrodes[m];
      if (candidate.id === e.config.id) {
        cfg = candidate;
        break;
      }
    }
    if (cfg) {
      e.config.label = cfg.label;
      e.config.mode = cfg.mode;
      e.config.dcVoltage = cfg.dcVoltage;
      e.config.acAmplitude = cfg.acAmplitude;
      e.config.frequency = cfg.frequency;
      e.config.phase = cfg.phase;
      e.config.workFunction = cfg.workFunction;
    }
    if (cache.hasConductionElectrodes && e.isInsulatedGate) {
      e.config.dcVoltage = sim.lastGateVoltage;
      e.config.mode = 'dc';
      if (cfg) {
        cfg.dcVoltage = sim.lastGateVoltage;
        cfg.mode = 'dc';
      }
    }
  }

  let maxAbsV = Math.abs(scene.source.voltage);
  for (let k = 0; k < sim.pump.electrodes.length; k++) {
    const cfg = sim.pump.electrodes[k].config;
    const v = Math.abs(cfg.dcVoltage);
    if (v > maxAbsV) maxAbsV = v;
    if (cfg.mode === 'ac' && cfg.acAmplitude > maxAbsV) {
      maxAbsV = cfg.acAmplitude;
    }
  }
  grid.sourceOn = scene.source.on && maxAbsV > 0;

  const ev = grid.electrodeVoltages;
  ev.fill(0);
  for (let k = 0; k < sim.pump.electrodes.length; k++) {
    const e = sim.pump.electrodes[k];
    ev[e.config.id] = evaluateElectrodeVoltage(
      e.config,
      sim.time,
      grid.sourceOn,
      e.isInsulatedGate && cache.hasConductionElectrodes,
    );
  }
  sim.pump.updateActiveTerminals(ev);
  sim.pump.syncContactShielded(sim);
  const pinnedNodeIndices = cache.pinnedNodeIndices;
  const pinnedNodeIds = cache.pinnedNodeIds;
  const phi = grid.phi;
  for (let k = 0; k < cache.pinnedCount; k++) {
    phi[pinnedNodeIndices[k]] = ev[pinnedNodeIds[k]];
  }
}

export function advanceClock(
  state: Pick<SimState, 'time' | 'stepCount' | 'world'>,
  steps = 1,
): void {
  state.time += steps * state.world.dt;
  state.stepCount += steps;
}

export function setSurroundingsTemperature(state: SimState, T: number): void {
  state.world.surroundingsTemperature = T;
}

export function setSource(state: SimState, voltage: number, on: boolean): void {
  state.scene.source.voltage = voltage;
  state.scene.source.on = on;
  syncElectrodes(state);
}

export function setSwitchOpen(state: SimState, open: boolean): void {
  state.scene.switchOpen = open;
  syncElectrodes(state);
}

export function hasInsulatedGate(state: SimState): boolean {
  return state.pump.electrodes.some((e) => e.isInsulatedGate);
}

export function getGateVoltage(state: SimState): number {
  const gate = state.pump.electrodes.find((e) => e.isInsulatedGate);
  if (gate) {
    return gate.config.dcVoltage;
  }
  return state.lastGateVoltage;
}

export function setGateVoltage(state: SimState, volts: number): void {
  state.lastGateVoltage = volts;
  if (!state.scene.electrodes) {
    state.scene.electrodes = state.pump.electrodes.map((e) => e.config);
  }
  for (const e of state.pump.electrodes) {
    if (e.isInsulatedGate) {
      e.config.dcVoltage = volts;
      e.config.mode = 'dc';
      const scCfg = state.scene.electrodes.find((c) => c.id === e.config.id);
      if (scCfg) {
        scCfg.dcVoltage = volts;
        scCfg.mode = 'dc';
      } else {
        state.scene.electrodes.push({ ...e.config });
      }
    }
  }
  syncElectrodes(state);
}

export function syncWorldParams(state: SimState, w: Partial<WorldSettings>): void {
  state.world = resolveWorldSettings({ ...state.world, ...w });
  state.grid.c = state.world.c;
}
