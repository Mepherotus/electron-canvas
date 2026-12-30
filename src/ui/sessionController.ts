// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/sessionController.ts — Headless simulation session coordinator, state machine, step-aware divergence detector, GPU engine lifecycle, and undo/redo history manager.
 * @scope
 * - `SimulationSession`: headless simulation state machine, scene configuration, preset loading, material paint delegates, runtime Debye stability-floor temperature guard (`getMinStableTemperature`, `temperatureClampNotice`, `syncTemperatureToStabilityFloor`), electrode management, undo/redo history stack, and URL hash / JSON serialization.
 * - `SimulationController`: GPU simulation execution coordinator, engine rebuild lifecycle (`rebuildEngines`), source voltage, gate voltage, switch state, polarity flipping, world settings synchronization, and frame stepping (`stepFrame`, `stepFrameSettled`).
 * - `getCanvasDivergence`, `hasInvertedBaselineContacts`, `persistSession`, `computeEffectivePSUVoltage`, `getInitialScopeAveragingWindow`, `applyElectrodeConfigPatch`, `flipBatteryPolarity`, `buildGpuWarmupHooks`, `GpuWarmupHookContext`, and `resizeSceneNonDestructive`.
 * @anti-scope
 * - Must never query or bind to DOM elements directly (`document.getElementById`, `document.querySelector`, `window`, `HTMLElement`);
 * - Must never import the Node-only `webgpu` npm package;
 * - Must never perform blocking GPU readbacks (`mapAsync`) inside the frame step loop;
 * - Must never import from `src/ui/app.ts` or `src/ui/workspaceEvents.ts`;
 * - Must never reside in `src/sim/` (preserves `src/sim/` layer purity).
 * @invariants
 * - WHEN the simulation frame advances while `session.running === true` and `gpuEngine` is active, THE sessionController module SHALL advance `gpuEngine.step(session.stepsPerFrame)`, poll diagnostics, and advance `advanceClock(state, session.stepsPerFrame)` for clock and AC phase synchronization; WHEN `gpuEngine` is inactive, `stepFrame`, `stepFrameSettled`, and `singleStep` SHALL return without stepping or advancing `simTime`.
 * - WHILE `gpuEngine` is active, THE sessionController module SHALL only push electrode target potentials to the GPU (`refreshElectrodes(state, false)` then `gpuEngine.uploadPhi(phi, true)` writing `electrodeState[0..16)`, after `setSource` and before `updatePumpContacts`), SHALL call `updatePumpContacts` from `applyLessonStep` electrode overrides and `refreshGpuElectrodes` whenever `hasActiveAcElectrode` differs from `params.hasAcElectrode` as well as pin/terminal changes, and SHALL NEVER overwrite the GPU's live interior `phi` with the host grid potential (whose `rho` is frozen).
 * - WHEN `rebuildEngines` is invoked, THE sessionController module SHALL await any active `pendingLessonPreparation`, dispose any active `gpuEngine`, rebuild `SimState` via `buildEngine()` and instantiate `WebGPUEngine`, synchronize electrode potentials, clear probe ring buffers, and reset `simTime = 0`.
 * - WHEN `flipPolarity` or `flipBatteryPolarity` is executed, THE sessionController module SHALL swap `ContactPlus` and `ContactMinus` material cells in-place, invert electrode DC voltages, advance AC phase by Math.PI, and refresh engine electrode boundaries without pausing or resetting the simulation.
 * - WHEN a material stroke, box, wire, loop, or stamp mutates cell materials, THE sessionController module SHALL set `sceneDirtyForRebuild = true`, increment `sceneVersion`, record undo snapshots, and pause simulation playback (`running = false`).
 * - WHEN `resizeSceneNonDestructive` or `resizeGrid` resizes the simulation grid, THE sessionController module SHALL clamp dimensions to `MAX_SCENE_WIDTH` (140) x `MAX_SCENE_HEIGHT` (80), shift `materials`, `electrodes`, and `probes` by even `y`-up offsets (`di = 0, dj = 2 * Math.trunc((newH - oldH) / 2)` for `'top-left'`; `di = 2 * Math.trunc((newW - oldW) / 4), dj = 2 * Math.trunc((newH - oldH) / 4)` for `'center'`) so `1:4` sublattice dopant parity is preserved, and record a reversible undo snapshot.
 * - WHEN `getEffectiveSteps` or `recordStepFromView` builds plain-text callout HTML, THE sessionController module SHALL wrap `getEffectiveGuidance()` in `escapeHtmlText` and sanitize copied `prevCallout.bodyHtml` with `sanitizeInlineHtml`.
 * - WHEN scalar material parameters (`bindingEnergy`, `bondStiffness`, `energyOffset`) are updated via `updateMaterialParameters`, THE sessionController module SHALL mutate `MATERIALS[code]` and `state.bonds` (`spotFreeingEnergy`, `spotStiffness`) in-place without rebuilding or resetting the simulation; ONLY integer structural changes (`valenceElectrons`, `bondSlots`) SHALL trigger `buildEngine()`.
 * - WHEN `SimulationSession` is constructed, `loadPreset` or `reset` is invoked, THE sessionController module SHALL call `resetMaterialsToDefault()` and reset `voltageMapMode = 'potential'`, `scopeAvgSteps = 512`, and `scopeTimePerDiv = 1.0` before `buildEngine()` so modified runtime material parameters, Charge rho rendering, and RC oscilloscope scope settings never leak across presets, resets, or steps.
 * - WHEN `applyLessonStep` transitions to a storyboard step, THE sessionController module SHALL set `voltageMapMode = step.voltageMapMode ?? 'potential'` and `scopeAvgSteps = step.scopeAvgSteps ?? 512` / `scopeTimePerDiv = step.scopeTimePerDiv ?? 1.0` after applying `step.layers` (so omitted fields reset to defaults), capture `scopeAvgSteps`/`scopeTimePerDiv` alongside `scopeMode`/`voltageMapMode` in `updateActiveStepFromView`/`recordStepFromView`, synchronize every `MaterialCode` to `DEFAULT_MATERIALS` plus that step's `materialOverrides` via `updateMaterialParameters` before `morphSceneCells`, restore electrode configs to the preset's before `setSourceVoltage` when `step.electrodeOverrides` is present, set `sceneDirtyForRebuild = true` while skipping subsequent `gpuEngine` calls (including warmup) when any material patch is structural or when `gpuEngine.syncMorphedState(state)` returns `true` (`needsRebuild`), and when `gpuEngine` and `gpuWarmupFrame` are provided on a warmup step, invoke `gpuWarmupStart` once and step `warmupSteps` in `stepsPerFrame` chunks via `gpuWarmupFrame` so GPU electrode pins, pump contacts, and clocks stay synchronized (skipping warmup when `gpuEngine` is absent).
 * - WHEN `SimulationController` is constructed, applies a lesson step, or rebuilds engines (`doRebuildEngines`), THE sessionController module SHALL sync `scopeAveragingWindow` and `probeManager.averagingWindow` to `session.scopeAvgSteps` (reset to `512` by `loadPreset`/`reset`/omitted-step defaults) before refreshing probe values.
 * - WHEN `SimulationController.applyLessonStep` transitions to a storyboard step with `cellPatches` while `gpuEngine` is active, THE sessionController module SHALL pull the live GPU state into `session.state` via `prepareLessonStep` (`gpuEngine.syncTo(this.state)`) before `morphSceneCells`, reject concurrent `applyLessonStep` calls and skip `stepFrame`, `stepFrameSettled`, and `singleStep` while `pendingLessonPreparation` is active, and leave the step unapplied if preparation rejects or if `session.state` or `gpuEngine` is replaced while awaiting.
 * - WHEN `getCanvasDivergence(session)` is called, THE sessionController module SHALL compare the session against the cached step-aware baseline at `session.appliedStepIndex` and return `{ structural, stale }` where `stale` is `false` whenever `structural` is empty.
 * - WHEN `applyLessonStep` transitions onto a step whose baseline contact pads are inverted, THE sessionController module SHALL restore canonical `ContactPlus`/`ContactMinus` pads and non-gate electrode polarities only when every baseline contact pad is swapped and no non-baseline cell holds a contact, increment `sceneVersion`, refresh electrodes, update site materials when the change is non-structural, and push the effective signed source voltage and pinned electrode potentials to an active `gpuEngine`.
 * - WHEN `isContactPolarityFlipped`, `getSignedSourceVoltage`, or `getEffectiveVoltageRange` is queried, THE sessionController module SHALL report polarity from baseline contact inversion (with `-0` normalized to `0`), map `#slider-voltage` feedback through the preset-canonical signed source voltage, and bound the range to the effective `uiProfile.voltageRange` clamped within `[-20, 20]` except full `[-20, 20]` in Teacher Unlock.
 * - WHEN `flipPolarity` has swapped the contact cells, THE sessionController module SHALL count only cells that differ from the baseline with its contacts swapped and SHALL compare AC phase modulo a half turn, so Flip Polarity alone stays pristine.
 * - WHEN `persistSession(session)` is called, THE sessionController module SHALL return immediately when `session.snapshotDetached` is `true`, and otherwise write `session.toSerializedState()` (`v: 2`, calling `discoverElectrodes(this.scene)` first when `sceneDirtyForRebuild` is `true`, and including `surroundingsTemperature`, `activeDockTab`, `scopeMode`, `voltageMapMode`, `scopeAvgSteps`, `scopeTimePerDiv`, and `spotlightRect`) to storage only when `structural` is non-empty or `stale` is truthy, calling `clearStorageState()` otherwise while always saving `session.preset.id` under `LAST_PRESET_KEY`; and WHEN `SimulationSession.fromSerializedState(state)` restores a session, IT SHALL sanitize any `world.dx` outside `[0.1, 0.125, 0.2, 0.25, 0.5]` before `buildEngine()` (recording a one-line `startupNotice`), clamp `world.surroundingsTemperature` (and `worldOverrides.surroundingsTemperature` when lower) up to `getMinStableTemperature()` appending a floor notice to `startupNotice` before `buildEngine()`, restore `voltageMapMode` from `state.voltageMapMode` or `fallbackStep?.voltageMapMode` and `scopeAvgSteps`/`scopeTimePerDiv` from `state` or `fallbackStep` (captured alongside `scopeMode`/`voltageMapMode` by `recordStepFromView`/`updateActiveStepFromView`), preserve saved per-electrode configurations across `buildEngine()`, and call `refreshElectrodes(session.state)`.
 * - WHEN `SimulationSession.buildEngine()` constructs `SimState`, THE sessionController module SHALL call `buildSimState(this.scene, this.world)` directly with no sub-floor temperature bypass (so forcing `world.surroundingsTemperature` below the Debye floor throws `StabilityError`), and call `setGateVoltage(this.state, gateVoltage)` when a gate voltage is configured.
 * - WHEN `SimulationSession.getMinStableTemperature()` or `syncTemperatureToStabilityFloor(reason?)` runs, THE sessionController module SHALL compute the Debye floor with `computeMinStableTemperature(this.world, computeMaxFreeDensity(this.scene))`, raise `world.surroundingsTemperature` to that floor when lower (leaving `worldOverrides.surroundingsTemperature` untouched for runtime edits), and set `temperatureClampNotice`; the session SHALL invoke the clamp on `fromSerializedState`, `applyLessonStep` (explicit `step.temperature` clamp and omitted-temperature live-morph steps), every material/history mutation (`paintCell`, `onPaintStroke`, `onPaintBox`, `onPaintWire`, `onPaintLoop`, `onPaintStamp`, `undo`, `redo`, `cancelStroke`, `updateMaterialParameters`, `resetMaterialParameters`, `resizeGrid`), and before `buildEngine()` in `SimulationController.doRebuildEngines` and `initApp`'s `rebuildEngines`.
 * - WHEN `hasSwitchCells()` or `formatCellTelemetry(i, j, gpuActive)` is queried, THE sessionController module SHALL inspect `scene.materials` and `state.grid` (`samplePhi(ci + 0.5, cj + 0.5)` and `sampleE(ci + 0.5, cj + 0.5)`, or `φ = — V · |E| = — V/cell` when `gpuActive` is `true`) in O(1) allocation-free scratch buffers without mutating simulation state.
 * - THE sessionController module SHALL maintain zero direct DOM dependencies, allowing full headless instantiation in tests and background workers.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import {
  type SimState,
  buildSimState,
  computeMaxFreeDensity,
  refreshElectrodes,
  setSource,
  setSwitchOpen,
  hasInsulatedGate,
  getGateVoltage,
  setGateVoltage,
  setSurroundingsTemperature,
  syncWorldParams,
  advanceClock,
} from '../sim/simState.js';
import {
  DEFAULT_WORLD,
  DEFAULT_FERMI_PRESSURE,
  checkStability,
  computeMinStableTemperature,
  resolveWorldSettings,
  type WorldSettings,
} from '../sim/world.js';
import {
  MaterialCode,
  MATERIALS,
  siteMaterial,
  type Scene,
  type ElectrodeConfig,
} from '../sim/scene.js';
import {
  DEFAULT_MATERIALS,
  updateMaterialSpec,
  resetMaterialsToDefault,
  type Material,
  type MaterialPatch,
} from '../sim/materials.js';
import { discoverElectrodes, syncElectrodesFromSourceVoltage } from '../sim/psu.js';
import { relaxDirichletPhi } from '../sim/poisson.js';
import { WebGPUEngine } from '../webgpu/engine.js';
import { hasActiveAcElectrode, type DecodedDiagnostics } from '../webgpu/layout.js';
import {
  paintStroke,
  paintCell,
  paintBox,
  paintWire,
  paintLoop,
  paintStamp,
  hitTestSwitch,
  hitTestElectrode,
  type BrushTool,
  type PaintMode,
  type StampId,
  ALL_BRUSHES,
} from './painter.js';

export { type PaintMode, type StampId } from './painter.js';
import {
  type LayerVisibility,
  packLayerFlags,
  unpackLayerFlags,
} from './layers.js';
import {
  type Probe,
  TimeSeriesRing,
  DEFAULT_SCOPE_RING_CAPACITY,
  computeLatestAveragedValue,
  evaluateProbe,
  ProbeManager,
} from './probes.js';
import {
  getExperimentById,
  type ExperimentPreset,
  type ExperimentUIProfile,
  type PredictionQuestion,
  type LessonStep,
  type LessonCallout,
} from './experiments.js';
import {
  encodeExperimentHash,
  decodeExperimentHash,
  serializeScene,
  deserializeScene,
  type SerializedExperimentState,
  saveStorageState,
  clearStorageState,
  saveLastPresetId,
  computePresetHash,
  sortKeysDeep,
  MAX_SCENE_WIDTH,
  MAX_SCENE_HEIGHT,
} from './share.js';
import { escapeHtmlText, sanitizeInlineHtml } from './sanitizeHtml.js';
import { SceneHistoryStack, type CanvasSnapshot } from './history.js';
import { morphSceneCells, applyPatchMaterials } from '../sim/morph.js';
import type { ViewportCamera, ScreenRect, GridRect } from './camera.js';

export { morphSceneCells, applyPatchMaterials } from '../sim/morph.js';

export const SETTING_KEY_TO_ID: Record<string, string> = {
  c: 'setting-c',
  heatExchangeRate: 'setting-heat',
  fermiPressure: 'setting-fermi',
  dx: 'setting-dx',
  dt: 'setting-dt',
  coreRepulsion: 'setting-repulsion',
};

export const CANONICAL_WORLD_SETTINGS_DEFAULTS = {
  c: 5,
  heatExchangeRate: 0.1,
  fermiPressure: DEFAULT_FERMI_PRESSURE,
  dx: 0.5,
  dt: 0.025,
  coreRepulsion: 0.45,
} as const;

/**
 * Zoom-aware probe handle hit testing radius in grid site units.
 * Exact 24px screen-space radius (48px touch diameter) at all zoom levels (Spec §5.2 Rule 5).
 */
export function getProbeHitRadiusSites(pixelsPerSite: number): number {
  return 24 / Math.max(1, pixelsPerSite);
}

export type GridAnchor = 'center' | 'top-left';

export interface NonDestructiveResizeResult {
  scene: Scene;
  di: number;
  dj: number;
  probes: Probe[];
  steps: LessonStep[];
}

/**
 * Resizes a `Scene` non-destructively to `(newW, newH)` using even `y`-up offsets
 * so `1:4` sublattice dopant parity `(i % 2 === 0 && j % 2 === 0)` is strictly preserved (Spec §2.2.2).
 */
export function resizeSceneNonDestructive(
  scene: Scene,
  newW: number,
  newH: number,
  anchor: GridAnchor = 'center',
  probes: Probe[] = [],
  steps: LessonStep[] = [],
): NonDestructiveResizeResult {
  const w = Math.max(16, Math.min(MAX_SCENE_WIDTH, Math.round(newW)));
  const h = Math.max(12, Math.min(MAX_SCENE_HEIGHT, Math.round(newH)));
  const oldW = scene.width;
  const oldH = scene.height;

  let di = 0;
  let dj = 0;
  if (anchor === 'top-left') {
    di = 0;
    dj = 2 * Math.trunc((h - oldH) / 2);
  } else {
    di = 2 * Math.trunc((w - oldW) / 4);
    dj = 2 * Math.trunc((h - oldH) / 4);
  }

  const nextMaterials = new Uint8Array(w * h);
  for (let j = 0; j < oldH; j++) {
    const nj = j + dj;
    if (nj < 0 || nj >= h) continue;
    const oldRow = j * oldW;
    const newRow = nj * w;
    for (let i = 0; i < oldW; i++) {
      const ni = i + di;
      if (ni < 0 || ni >= w) continue;
      nextMaterials[newRow + ni] = scene.materials[oldRow + i];
    }
  }

  const nextScene: Scene = {
    width: w,
    height: h,
    seed: scene.seed,
    materials: nextMaterials,
    source: { ...scene.source },
    switchOpen: scene.switchOpen,
    fieldBoundary: scene.fieldBoundary,
    electrodes: scene.electrodes ? scene.electrodes.map((e) => ({ ...e })) : undefined,
  };

  const clampX = (x: number): number => Math.max(0, Math.min(w, x));
  const clampY = (y: number): number => Math.max(0, Math.min(h, y));
  const clampCellX = (x: number): number => Math.max(0, Math.min(w - 1, Math.round(x)));
  const clampCellY = (y: number): number => Math.max(0, Math.min(h - 1, Math.round(y)));
  const shiftCellRect = <T extends { x0: number; y0: number; x1: number; y1: number }>(
    r: T,
  ): T => ({
    ...r,
    x0: clampCellX(r.x0 + di),
    y0: clampCellY(r.y0 + dj),
    x1: clampCellX(r.x1 + di),
    y1: clampCellY(r.y1 + dj),
  });

  const nextProbes: Probe[] = probes.map((p) => {
    if (p.type === 'voltmeter') {
      return {
        ...p,
        ax: clampX(p.ax + di),
        ay: clampY(p.ay + dj),
        bx: clampX(p.bx + di),
        by: clampY(p.by + dj),
      };
    }
    if (p.type === 'ammeter') {
      return {
        ...p,
        x0: clampX(p.x0 + di),
        y0: clampY(p.y0 + dj),
        x1: clampX(p.x1 + di),
        y1: clampY(p.y1 + dj),
      };
    }
    return {
      ...p,
      x: clampX(p.x + di),
      y: clampY(p.y + dj),
    };
  });

  const nextSteps: LessonStep[] = steps.map((step) => ({
    ...step,
    cameraRect: step.cameraRect ? shiftCellRect(step.cameraRect) : undefined,
    spotlightRect:
      step.spotlightRect === null
        ? null
        : step.spotlightRect
          ? shiftCellRect(step.spotlightRect)
          : undefined,
    protectRects: step.protectRects
      ? step.protectRects.map((pr) => shiftCellRect(pr))
      : undefined,
    cellPatches: step.cellPatches
      ? step.cellPatches.map((cp) => shiftCellRect(cp))
      : undefined,
    callouts: step.callouts.map((c) => ({
      ...c,
      targetCell: c.targetCell
        ? {
            x: clampCellX(c.targetCell.x + di),
            y: clampCellY(c.targetCell.y + dj),
          }
        : undefined,
    })),
  }));

  return {
    scene: nextScene,
    di,
    dj,
    probes: nextProbes,
    steps: nextSteps,
  };
}

/**
 * Computes the instantaneous effective PSU voltage across discovered electrodes.
 * If multiple electrodes exist (DC or AC mode), returns the potential difference V+ - V-.
 */
export function computeEffectivePSUVoltage(
  engine: SimState,
  fallbackVoltage: number,
): number {
  if (!engine.pump?.electrodes || engine.pump.electrodes.length === 0) {
    return fallbackVoltage;
  }
  const conduction = engine.pump.electrodes.filter((e) => !e.isInsulatedGate);
  if (conduction.length === 0) {
    return fallbackVoltage;
  }
  if (conduction.length === 2) {
    const e1 = conduction[0];
    const e2 = conduction[1];
    const v1 = engine.grid.electrodeVoltages[e1.config.id] ?? 0;
    const v2 = engine.grid.electrodeVoltages[e2.config.id] ?? 0;
    if (e1.isPlusSeed !== e2.isPlusSeed) {
      return e1.isPlusSeed ? v1 - v2 : v2 - v1;
    }
    return v1 - v2;
  }
  if (conduction.length > 2) {
    let maxV = -Infinity;
    let minV = Infinity;
    for (const e of conduction) {
      const v = engine.grid.electrodeVoltages[e.config.id] ?? 0;
      if (v > maxV) maxV = v;
      if (v < minV) minV = v;
    }
    return maxV - minV;
  }
  const v = engine.grid.electrodeVoltages[conduction[0].config.id] ?? 0;
  return conduction[0].isPlusSeed ? v * 2 : -v * 2;
}

export interface ElementValueContainer {
  value?: string;
}

export interface ElementQueryable {
  getElementById(id: string): ElementValueContainer | null;
}

/**
 * Resolves the initial oscilloscope averaging window from an element queryable container
 * element value, falling back to 512 if absent, NaN, or non-positive.
 */
export function getInitialScopeAveragingWindow(
  container?: ElementQueryable | null,
): number {
  const select = container?.getElementById('scope-avg-select');
  const parsed = select?.value ? parseInt(select.value, 10) : 512;
  return !isNaN(parsed) && parsed > 0 ? parsed : 512;
}

export interface GpuWarmupHookContext {
  getCpuEngine: () => SimState;
  getGpuEngine: () => WebGPUEngine | null | undefined;
  syncGpuParams: () => void;
  refreshGpuElectrodes: () => void;
  advanceSimTime: (deltaTime: number) => void;
}

/**
 * Builds the `gpuWarmupStart` and `gpuWarmupFrame` hooks shared between
 * `SimulationController.applyLessonStep` and `BrowserApp.applyLessonStepFn`.
 */
export function buildGpuWarmupHooks(ctx: GpuWarmupHookContext): {
  gpuWarmupStart: () => void;
  gpuWarmupFrame: (steps: number) => void;
} {
  return {
    gpuWarmupStart: () => {
      ctx.syncGpuParams();
    },
    gpuWarmupFrame: (steps: number) => {
      const gpu = ctx.getGpuEngine();
      if (!gpu) return;
      const cpu = ctx.getCpuEngine();
      ctx.refreshGpuElectrodes();
      gpu.step(steps);
      const dt = steps * cpu.world.dt;
      ctx.advanceSimTime(dt);
      advanceClock(cpu, steps);
    },
  };
}

export interface ElectrodeConfigUIFeedback {
  voltageVal?: { textContent: string | null } | null;
  voltageSlider?: { value: string } | null;
  updateUI?: () => void;
}

/**
 * Applies a partial configuration patch to an electrode, synchronizes GPU electrode drive state,
 * recalculates effective PSU voltage across terminals, updates UI controls, and saves state.
 */
export function applyElectrodeConfigPatch(
  session: SimulationSession,
  state: SimState,
  gpuEngine: WebGPUEngine | undefined,
  id: number,
  patch: Partial<ElectrodeConfig>,
  feedback?: ElectrodeConfigUIFeedback,
): number {
  session.updateElectrodeConfig(id, patch);
  state.pump.syncFromScene(session.scene);
  const voltages = state.pump.computeVoltages(
    state.time,
    session.scene.source.on,
  );
  state.grid.setElectrodes(
    state.pump.electrodeIdOfSite,
    voltages,
  );
  relaxDirichletPhi(state.grid, 16, true);

  const effectiveV = computeEffectivePSUVoltage(
    state,
    session.scene.source.voltage,
  );
  session.scene.source.voltage = effectiveV;
  const displayV = session.getSignedSourceVoltage();
  if (feedback?.voltageVal) {
    feedback.voltageVal.textContent = `${displayV.toFixed(1)} V`;
  }
  if (feedback?.voltageSlider) {
    feedback.voltageSlider.value = displayV.toString();
  }

  // Order matters: setSource clears the pinned flag, uploadPhi(…, true) re-arms
  // it with electrode pin targets only (live GPU interior phi is preserved),
  // and updatePumpContacts then packs the active pinned terminals.
  gpuEngine?.setSource(effectiveV, session.scene.source.on);
  gpuEngine?.uploadPhi(state.grid.phi, true);
  gpuEngine?.updatePumpContacts?.(state.pump);

  persistSession(session);
  feedback?.updateUI?.();
  return effectiveV;
}

export interface CanvasDivergenceResult {
  structural: string[];
  stale: boolean | 'unknown';
}

export type CanvasDivergence = CanvasDivergenceResult;

interface StepBaseline {
  scene: Scene;
  materialsTable: Record<MaterialCode, Material>;
  probes: Probe[];
  stepsJson: string;
  predictionJson: string;
  uiProfileJson: string;
  presetHash: string;
}

const baselineCache = new WeakMap<ExperimentPreset, Map<number | null, StepBaseline>>();

function applyEnergyOffsetCoUpdate(
  target: Material,
  ov: { energyOffset?: number } | undefined,
): void {
  if (ov?.energyOffset !== undefined || target.bondSlots <= 0) return;
  if (target.bindingEnergy >= 3.5) {
    target.energyOffset = DEFAULT_FERMI_PRESSURE + 0.5 * target.bindingEnergy;
  } else if (target.valenceElectrons > target.bondSlots) {
    target.energyOffset = 0.05;
  } else if (target.valenceElectrons < target.bondSlots) {
    target.energyOffset = Math.max(0.05, target.bindingEnergy - 0.05);
  } else {
    target.energyOffset = 0.5 * target.bindingEnergy;
  }
}

function getStepBaseline(preset: ExperimentPreset, stepIndex: number | null): StepBaseline {
  let stepMap = baselineCache.get(preset);
  if (!stepMap) {
    stepMap = new Map<number | null, StepBaseline>();
    baselineCache.set(preset, stepMap);
  }
  const existing = stepMap.get(stepIndex);
  if (existing) {
    return existing;
  }

  const scene = preset.buildScene();
  let discovered = discoverElectrodes(scene);
  const presetSteps = preset.steps ?? [];
  const step =
    stepIndex !== null && stepIndex >= 0 && stepIndex < presetSteps.length
      ? presetSteps[stepIndex]
      : null;

  if (step?.cellPatches && step.cellPatches.length > 0) {
    applyPatchMaterials(scene, step.cellPatches);
    discovered = discoverElectrodes(scene);
  }

  if (step?.electrodeOverrides && step.electrodeOverrides.length > 0) {
    for (const ov of step.electrodeOverrides) {
      let targetId: number | undefined;
      if (ov.electrodeIndex !== undefined) {
        targetId = discovered.electrodes[ov.electrodeIndex]?.config.id;
      } else if (ov.role) {
        const el = discovered.electrodes.find((e) => {
          if (ov.role === 'gate') return e.isInsulatedGate;
          if (ov.role === 'plus') return !e.isInsulatedGate && e.isPlusSeed;
          return !e.isInsulatedGate && !e.isPlusSeed;
        });
        targetId = el?.config.id;
      }
      if (targetId !== undefined) {
        const cfg = scene.electrodes?.find((c) => c.id === targetId);
        if (cfg) {
          Object.assign(cfg, {
            ...(ov.mode !== undefined ? { mode: ov.mode } : {}),
            ...(ov.dcOffset !== undefined ? { dcVoltage: ov.dcOffset } : {}),
            ...(ov.acAmp !== undefined ? { acAmplitude: ov.acAmp } : {}),
            ...(ov.acFreq !== undefined ? { frequency: ov.acFreq } : {}),
            ...(ov.acPhaseDeg !== undefined ? { phase: (ov.acPhaseDeg * Math.PI) / 180 } : {}),
            ...(ov.workFunction !== undefined ? { workFunction: ov.workFunction } : {}),
          });
        }
      }
    }
  }

  const materialsTable = {} as Record<MaterialCode, Material>;
  for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
    const def = DEFAULT_MATERIALS[c];
    const ov = step?.materialOverrides?.[c];
    const target: Material = { ...def, ...ov };
    if (ov?.bindingEnergy !== undefined) {
      target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy));
      applyEnergyOffsetCoUpdate(target, ov);
    }
    materialsTable[c] = target;
  }

  const probes = (step?.probes ?? preset.defaultProbes).map((p) => ({ ...p }));
  const stepsJson = JSON.stringify(sortKeysDeep(presetSteps));
  const predictionJson = JSON.stringify(sortKeysDeep(preset.prediction ?? null));
  const uiProfileJson = JSON.stringify(sortKeysDeep(preset.uiProfile));
  const bareBaseline = stepIndex !== null ? stepMap.get(null) : undefined;
  const presetHash = bareBaseline ? bareBaseline.presetHash : computePresetHash(preset);

  const built: StepBaseline = {
    scene,
    materialsTable,
    probes,
    stepsJson,
    predictionJson,
    uiProfileJson,
    presetHash,
  };
  stepMap.set(stepIndex, built);
  return built;
}

function probesMatch(a: Probe, b: Probe): boolean {
  if (a.id !== b.id || a.type !== b.type || a.label !== b.label) return false;
  if (a.type === 'voltmeter' && b.type === 'voltmeter') {
    return a.ax === b.ax && a.ay === b.ay && a.bx === b.bx && a.by === b.by;
  }
  if (a.type === 'ammeter' && b.type === 'ammeter') {
    return a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
  }
  if (a.type === 'thermometer' && b.type === 'thermometer') {
    return (
      a.x === b.x &&
      a.y === b.y &&
      (a.radius ?? undefined) === (b.radius ?? undefined) &&
      (a.rx ?? undefined) === (b.rx ?? undefined) &&
      (a.ry ?? undefined) === (b.ry ?? undefined)
    );
  }
  return false;
}

/**
 * Compares electrode phases modulo a half turn. Each `flipPolarity` advances AC phase by
 * half a turn, and a step can restore the preset phase between two flips, so the phase
 * and the contact cells can disagree after runtime use alone.
 */
function phasesMatch(a: number, b: number): boolean {
  const offset = (((a - b) % Math.PI) + Math.PI) % Math.PI;
  return offset < 1e-9 || Math.PI - offset < 1e-9;
}

/**
 * Pure step-aware divergence detector comparing `session` against the shipped lesson
 * at `session.appliedStepIndex`. Flip Polarity is a runtime control, so cells are also
 * compared against the baseline with its contacts swapped and the lower count wins.
 */
export function getCanvasDivergence(session: SimulationSession): CanvasDivergenceResult {
  const baseline = getStepBaseline(session.preset, session.appliedStepIndex);
  const structural: string[] = [];

  // 1. Grid size changed
  const gridSizeMatches =
    session.scene.width === baseline.scene.width &&
    session.scene.height === baseline.scene.height;
  if (!gridSizeMatches) {
    structural.push('Grid size changed');
  }

  // 2. Materials: N cell(s) changed (a full contact swap from Flip Polarity counts as zero)
  if (gridSizeMatches) {
    const curMats = session.scene.materials;
    const baseMats = baseline.scene.materials;
    let diffCells = 0;
    let flippedDiffCells = 0;
    for (let i = 0; i < curMats.length; i++) {
      const cur = curMats[i];
      const base = baseMats[i];
      if (cur !== base) {
        diffCells++;
      }
      const flippedBase =
        base === MaterialCode.ContactPlus
          ? MaterialCode.ContactMinus
          : base === MaterialCode.ContactMinus
            ? MaterialCode.ContactPlus
            : base;
      if (cur !== flippedBase) {
        flippedDiffCells++;
      }
    }
    const changedCells = Math.min(diffCells, flippedDiffCells);
    if (changedCells > 0) {
      structural.push(`Materials: ${changedCells} ${changedCells === 1 ? 'cell' : 'cells'} changed`);
    }
  }

  // 3. Material settings changed
  let matSettingsChanged = false;
  for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
    const cur = MATERIALS[c];
    const base = baseline.materialsTable[c];
    if (
      cur.hasNucleus !== base.hasNucleus ||
      cur.coreCharge !== base.coreCharge ||
      cur.valence !== base.valence ||
      cur.valenceElectrons !== base.valenceElectrons ||
      cur.bondSlots !== base.bondSlots ||
      cur.bondStiffness !== base.bondStiffness ||
      cur.freeingEnergy !== base.freeingEnergy ||
      cur.bindingEnergy !== base.bindingEnergy ||
      cur.energyOffset !== base.energyOffset
    ) {
      matSettingsChanged = true;
      break;
    }
  }
  if (matSettingsChanged) {
    structural.push('Material settings changed');
  }

  // 4. Electrodes changed (every config field except dcVoltage)
  const curElectrodes = session.scene.electrodes ?? [];
  const baseElectrodes = baseline.scene.electrodes ?? [];
  let electrodesChanged = curElectrodes.length !== baseElectrodes.length;
  if (!electrodesChanged) {
    for (let i = 0; i < curElectrodes.length; i++) {
      const a = curElectrodes[i];
      const b = baseElectrodes[i];
      if (
        a.id !== b.id ||
        a.label !== b.label ||
        a.mode !== b.mode ||
        a.acAmplitude !== b.acAmplitude ||
        a.frequency !== b.frequency ||
        !phasesMatch(a.phase, b.phase) ||
        a.workFunction !== b.workFunction
      ) {
        electrodesChanged = true;
        break;
      }
    }
  }
  if (electrodesChanged) {
    structural.push('Electrodes changed');
  }

  // 5. Probes: +N, Probes: -N or Probes edited
  const curProbes = session.probes;
  const baseProbes = baseline.probes;
  if (curProbes.length > baseProbes.length) {
    structural.push(`Probes: +${curProbes.length - baseProbes.length}`);
  } else if (curProbes.length < baseProbes.length) {
    structural.push(`Probes: -${baseProbes.length - curProbes.length}`);
  } else {
    let probesEdited = false;
    for (let i = 0; i < curProbes.length; i++) {
      if (!probesMatch(curProbes[i], baseProbes[i])) {
        probesEdited = true;
        break;
      }
    }
    if (probesEdited) {
      structural.push('Probes edited');
    }
  }

  // 6. Storyboard edited
  if (JSON.stringify(sortKeysDeep(session.steps)) !== baseline.stepsJson) {
    structural.push('Storyboard edited');
  }

  // 7. Title edited
  if (
    session.getEffectiveTitle() !== session.preset.title ||
    session.getEffectiveSubtitle() !== session.preset.subtitle
  ) {
    structural.push('Title edited');
  }

  // 8. Guidance edited
  if (session.getEffectiveGuidance() !== session.preset.guidance) {
    structural.push('Guidance edited');
  }

  // 9. Prediction edited
  const effPred = session.getEffectivePrediction() ?? null;
  if (JSON.stringify(sortKeysDeep(effPred)) !== baseline.predictionJson) {
    structural.push('Prediction edited');
  }

  // 10. UI profile edited
  const effProf = session.getEffectiveUIProfile();
  if (JSON.stringify(sortKeysDeep(effProf)) !== baseline.uiProfileJson) {
    structural.push('UI profile edited');
  }

  // 11. World settings changed (every key of DEFAULT_WORLD except surroundingsTemperature)
  const worldKeys = new Set<keyof WorldSettings>([
    ...(Object.keys(DEFAULT_WORLD) as Array<keyof WorldSettings>),
    ...(Object.keys(session.worldOverrides ?? {}) as Array<keyof WorldSettings>),
    ...(Object.keys(session.preset.worldOverrides ?? {}) as Array<keyof WorldSettings>),
  ]);
  let worldChanged = false;
  for (const k of worldKeys) {
    if (k === 'surroundingsTemperature') continue;
    const defaultVal = DEFAULT_WORLD[k];
    const effVal = session.worldOverrides?.[k] ?? defaultVal;
    const baseVal = session.preset.worldOverrides?.[k] ?? defaultVal;
    if (effVal !== baseVal) {
      worldChanged = true;
      break;
    }
  }
  if (worldChanged) {
    structural.push('World settings changed');
  }

  let stale: boolean | 'unknown' = false;
  if (structural.length > 0) {
    if (session.loadedPresetHash === undefined) {
      stale = false;
    } else if (session.loadedPresetHash === null) {
      stale = 'unknown';
    } else {
      stale = session.loadedPresetHash !== baseline.presetHash;
    }
  }

  return { structural, stale };
}

/**
 * Returns true iff every baseline `ContactPlus`/`ContactMinus` site holds the opposite
 * contact material, baseline has at least one contact pad, and no non-baseline cell holds
 * a contact material.
 */
export function hasInvertedBaselineContacts(
  curMats: Uint8Array,
  baseMats: Uint8Array,
): boolean {
  if (curMats.length !== baseMats.length) return false;
  let baseContactCount = 0;
  for (let i = 0; i < baseMats.length; i++) {
    const base = baseMats[i];
    const cur = curMats[i];
    if (base === MaterialCode.ContactPlus) {
      baseContactCount++;
      if (cur !== MaterialCode.ContactMinus) return false;
    } else if (base === MaterialCode.ContactMinus) {
      baseContactCount++;
      if (cur !== MaterialCode.ContactPlus) return false;
    } else if (
      cur === MaterialCode.ContactPlus ||
      cur === MaterialCode.ContactMinus
    ) {
      return false;
    }
  }
  return baseContactCount > 0;
}

/**
 * Persists `session` to localStorage only when `structural` is non-empty or `stale` is truthy,
 * clearing `STORAGE_KEY` otherwise, while always recording `session.preset.id` under `LAST_PRESET_KEY`.
 */
export function persistSession(
  session: SimulationSession,
  storage?: Pick<Storage, 'setItem'> & { removeItem?: (key: string) => void },
): void {
  if (session.snapshotDetached) {
    return;
  }
  saveLastPresetId(session.preset.id, storage);
  const { structural, stale } = getCanvasDivergence(session);
  if (structural.length > 0 || Boolean(stale)) {
    saveStorageState(session.toSerializedState(), storage);
  } else {
    clearStorageState(storage);
  }
}

/**
 * Pure state and controller class managing simulation preset, scene, parameters,
 * progressive disclosure profiles, and pause-to-edit rules. Testable in Node without DOM/WebGPU.
 */
export class SimulationSession {
  preset: ExperimentPreset;
  scene: Scene;
  world: WorldSettings;
  running: boolean;
  stepsPerFrame: number;
  selectedBrush: BrushTool;
  brushSize: number;
  dopantStride: 1 | 2 | 3 = 2;
  autoInsulate: boolean = false;
  paintMode: PaintMode = 'pen';
  selectedStamp: StampId = 'pn-diode';
  wireElbow: 'x' | 'y' = 'x';
  gridAnchor: GridAnchor = 'center';
  layers: LayerVisibility;
  probes: Probe[];
  predictionChoice: number | null;
  predictionRevealed: boolean;
  unlockAllControls: boolean;
  materialEditorOpen: boolean = false;
  teacherDrawerOpen: boolean = false;
  activeTeacherTab: 'material' | 'lesson' | 'steps' = 'steps';
  private lastEditableMaterial: MaterialCode = MaterialCode.Metal;
  private readonly hoverScratchE = { x: 0, y: 0 };
  private readonly hoverScratchTelemetry = {
    i: 0,
    j: 0,
    materialCode: MaterialCode.Vacuum as MaterialCode,
    materialName: 'Vacuum',
    phi: 0,
    eMag: 0,
  };
  sceneDirtyForRebuild: boolean;
  sceneVersion: number = 0;
  voltageKernelRadius: number = 3;
  voltageMapMode: 'potential' | 'rho' = 'potential';
  activeElectrodeId: number | null = null;
  activeDockTab: 'scope' | 'band' = 'scope';
  scopeMode: 'yt' | 'xy' = 'yt';
  scopeAvgSteps: number = 512;
  scopeTimePerDiv: number = 1.0;
  ghostSeries: Array<{
    label: string;
    color: string;
    unit: string;
    times: Float64Array;
    values: Float64Array;
  }> | null = null;
  steps: LessonStep[] = [];
  activeStepIndex: number = 0;
  appliedStepIndex: number | null = null;
  loadedPresetHash?: string | null = undefined;
  snapshotDetached: boolean = false;
  startupNotice: string | null = null;
  temperatureClampNotice: string | null = null;
  activeSpotlightRect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  visitedSteps: Set<number> = new Set([0]);
  stepPage: number = 0;
  state: SimState;
  pendingLessonPreparation: Promise<void> | null = null;

  readonly history: SceneHistoryStack = new SceneHistoryStack(32);
  private strokeSnapshot: CanvasSnapshot | null = null;
  private strokeChanged: boolean = false;

  customTitle?: string;
  customSubtitle?: string;
  customGuidance?: string;
  customPrediction?: PredictionQuestion | null;
  customUIProfile?: Partial<ExperimentUIProfile>;
  worldOverrides?: Partial<WorldSettings>;
  lastGateVoltage?: number;

  get currentExperiment(): ExperimentPreset {
    return this.preset;
  }

  getEffectiveTitle(): string {
    return this.customTitle ?? this.currentExperiment.title;
  }

  getEffectiveSubtitle(): string {
    return this.customSubtitle ?? this.currentExperiment.subtitle;
  }

  getEffectiveGuidance(): string {
    return this.customGuidance ?? this.currentExperiment.guidance;
  }

  getEffectivePrediction(): PredictionQuestion | undefined {
    return this.customPrediction === null
      ? undefined
      : (this.customPrediction ?? this.currentExperiment.prediction);
  }

  getEffectiveUIProfile(): ExperimentUIProfile {
    const base = this.currentExperiment.uiProfile;
    if (!this.customUIProfile) {
      return base;
    }
    return {
      visibleBrushes: this.customUIProfile.visibleBrushes ?? base.visibleBrushes,
      showVoltageSlider: this.customUIProfile.showVoltageSlider ?? base.showVoltageSlider,
      showTemperatureSlider:
        this.customUIProfile.showTemperatureSlider ?? base.showTemperatureSlider,
      showSwitchToggle: this.customUIProfile.showSwitchToggle ?? base.showSwitchToggle,
      showWorldSettings: this.customUIProfile.showWorldSettings ?? base.showWorldSettings,
      visibleLayers: this.customUIProfile.visibleLayers ?? base.visibleLayers,
      allowProbes: this.customUIProfile.allowProbes ?? base.allowProbes,
      showGateVoltageSlider:
        this.customUIProfile.showGateVoltageSlider !== undefined
          ? this.customUIProfile.showGateVoltageSlider
          : base.showGateVoltageSlider,
      voltageRange:
        this.customUIProfile.voltageRange !== undefined
          ? this.customUIProfile.voltageRange
          : base.voltageRange,
    };
  }

  setCustomLessonMetadata(metadata: {
    title?: string;
    subtitle?: string;
    guidance?: string;
    prediction?: PredictionQuestion | null;
    uiProfile?: Partial<ExperimentUIProfile>;
  }): void {
    if (metadata.title !== undefined) {
      this.customTitle = metadata.title;
    }
    if (metadata.subtitle !== undefined) {
      this.customSubtitle = metadata.subtitle;
    }
    if (metadata.guidance !== undefined) {
      this.customGuidance = metadata.guidance;
    }
    if (metadata.prediction !== undefined) {
      this.customPrediction = metadata.prediction;
      this.predictionChoice = null;
      this.predictionRevealed = false;
    }
    if (metadata.uiProfile !== undefined) {
      this.customUIProfile = metadata.uiProfile;
    }
  }

  selectExperiment(id: string): void {
    this.customTitle = undefined;
    this.customSubtitle = undefined;
    this.customGuidance = undefined;
    this.customPrediction = undefined;
    this.customUIProfile = undefined;
    this.loadPreset(id);
  }

  constructor(presetId: string = 'f2-field-before-flow') {
    resetMaterialsToDefault();
    this.preset = getExperimentById(presetId);
    this.scene = this.preset.buildScene();
    this.world = { ...DEFAULT_WORLD, ...this.preset.worldOverrides };
    if (this.preset.worldOverrides) {
      this.worldOverrides = { ...this.preset.worldOverrides };
    }
    if (this.preset.defaultGateVoltage !== undefined) {
      this.lastGateVoltage = this.preset.defaultGateVoltage;
    }
    this.running = false;
    this.stepsPerFrame = 4;
    this.selectedBrush = this.preset.uiProfile.visibleBrushes[0] ?? 'metal';
    this.brushSize = 2;
    this.dopantStride = 2;
    this.autoInsulate = false;
    this.paintMode = 'pen';
    this.layers = { ...this.preset.defaultLayers };
    this.probes = this.preset.defaultProbes.map((p) => ({ ...p }));
    this.predictionChoice = null;
    this.predictionRevealed = false;
    this.unlockAllControls = false;
    this.sceneDirtyForRebuild = false;
    this.voltageKernelRadius = 3;
    this.voltageMapMode = 'potential';
    this.scopeAvgSteps = 512;
    this.scopeTimePerDiv = 1.0;
    this.activeElectrodeId = null;
    this.steps = this.preset.steps ? structuredClone(this.preset.steps) : [];
    this.activeStepIndex = 0;
    this.appliedStepIndex = null;
    this.loadedPresetHash = undefined;
    this.visitedSteps = new Set([0]);
    this.stepPage = 0;
    this.activeSpotlightRect = this.steps[0]?.spotlightRect
      ? { ...this.steps[0].spotlightRect }
      : null;
    this.state = this.buildEngine();
  }

  loadPreset(presetId: string): void {
    resetMaterialsToDefault();
    this.history.clear();
    this.customTitle = undefined;
    this.customSubtitle = undefined;
    this.customGuidance = undefined;
    this.customPrediction = undefined;
    this.customUIProfile = undefined;
    this.preset = getExperimentById(presetId);
    this.scene = this.preset.buildScene();
    this.world = { ...DEFAULT_WORLD, ...this.preset.worldOverrides };
    this.worldOverrides = this.preset.worldOverrides ? { ...this.preset.worldOverrides } : undefined;
    this.lastGateVoltage = this.preset.defaultGateVoltage;
    this.running = false;
    this.paintMode = 'pen';
    this.predictionChoice = null;
    this.predictionRevealed = false;
    this.sceneDirtyForRebuild = false;
    this.activeElectrodeId = null;
    this.layers = { ...this.preset.defaultLayers };
    this.voltageMapMode = 'potential';
    this.scopeAvgSteps = 512;
    this.scopeTimePerDiv = 1.0;
    this.probes = this.preset.defaultProbes.map((p) => ({ ...p }));
    this.steps = this.preset.steps ? structuredClone(this.preset.steps) : [];
    this.activeStepIndex = 0;
    this.appliedStepIndex = null;
    this.loadedPresetHash = undefined;
    this.visitedSteps = new Set([0]);
    this.stepPage = 0;
    this.activeSpotlightRect = this.steps[0]?.spotlightRect
      ? { ...this.steps[0].spotlightRect }
      : null;
    this.sceneVersion++;
    this.buildEngine();

    if (!this.unlockAllControls && this.preset.uiProfile.visibleBrushes.length > 0) {
      if (!this.preset.uiProfile.visibleBrushes.includes(this.selectedBrush)) {
        this.selectedBrush = this.preset.uiProfile.visibleBrushes[0];
      }
    }
  }

  reset(): void {
    resetMaterialsToDefault();
    this.history.pushCurrent(this.scene);
    this.scene = this.preset.buildScene();
    this.world = { ...DEFAULT_WORLD, ...this.preset.worldOverrides };
    this.worldOverrides = this.preset.worldOverrides ? { ...this.preset.worldOverrides } : undefined;
    this.lastGateVoltage = this.preset.defaultGateVoltage;
    this.running = false;
    this.paintMode = 'pen';
    this.predictionChoice = null;
    this.predictionRevealed = false;
    this.sceneDirtyForRebuild = false;
    this.activeElectrodeId = null;
    this.layers = { ...this.preset.defaultLayers };
    this.voltageMapMode = 'potential';
    this.scopeAvgSteps = 512;
    this.scopeTimePerDiv = 1.0;
    this.probes = this.preset.defaultProbes.map((p) => ({ ...p }));
    this.steps = this.preset.steps ? structuredClone(this.preset.steps) : [];
    this.activeStepIndex = 0;
    this.appliedStepIndex = null;
    this.visitedSteps = new Set([0]);
    this.stepPage = 0;
    this.activeSpotlightRect = this.steps[0]?.spotlightRect
      ? { ...this.steps[0].spotlightRect }
      : null;
    this.sceneVersion++;
    this.buildEngine();
  }

  clearScene(): void {
    this.history.pushCurrent(this.scene, this.probes);
    this.scene.materials.fill(MaterialCode.Vacuum);
    this.scene.electrodes = [];
    this.sceneDirtyForRebuild = true;
    this.sceneVersion++;
  }

  beginStroke(): void {
    if (!this.strokeSnapshot) {
      this.strokeSnapshot = this.history.createSnapshot(this.scene, this.probes);
      this.strokeChanged = false;
    }
  }

  endStroke(): void {
    if (this.strokeSnapshot) {
      if (this.strokeChanged) {
        this.history.pushSnapshot(this.strokeSnapshot);
      }
      this.strokeSnapshot = null;
      this.strokeChanged = false;
    }
  }

  cancelStroke(): boolean {
    if (!this.strokeSnapshot) return false;
    const restoredChange = this.strokeChanged;
    this.history.restoreSnapshot(this.scene, this.strokeSnapshot);
    if (this.strokeSnapshot.probes) {
      this.probes = this.strokeSnapshot.probes.map((p) => ({ ...p }));
    }
    this.strokeSnapshot = null;
    this.strokeChanged = false;
    if (restoredChange) {
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
      discoverElectrodes(this.scene);
    }
    this.syncTemperatureToStabilityFloor('stroke cancel');
    return restoredChange;
  }

  canUndo(): boolean {
    return this.history.canUndo();
  }

  canRedo(): boolean {
    return this.history.canRedo();
  }

  undo(): boolean {
    const ok = this.history.undo(this.scene, this.probes);
    if (ok) {
      const snap = this.history.lastAppliedSnapshot;
      if (snap?.probes) {
        this.probes = snap.probes.map((p) => ({ ...p }));
      }
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
      discoverElectrodes(this.scene);
    }
    this.syncTemperatureToStabilityFloor('undo');
    return ok;
  }

  redo(): boolean {
    const ok = this.history.redo(this.scene, this.probes);
    if (ok) {
      const snap = this.history.lastAppliedSnapshot;
      if (snap?.probes) {
        this.probes = snap.probes.map((p) => ({ ...p }));
      }
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
      discoverElectrodes(this.scene);
    }
    this.syncTemperatureToStabilityFloor('redo');
    return ok;
  }

  play(): void {
    this.running = true;
    if (this.getEffectivePrediction()) {
      this.predictionRevealed = true;
    }
    this.sceneDirtyForRebuild = false;
  }

  pause(): void {
    this.running = false;
  }

  step(): void {
    this.running = false;
    if (this.getEffectivePrediction()) {
      this.predictionRevealed = true;
    }
    this.sceneDirtyForRebuild = false;
  }

  selectPrediction(index: number): void {
    this.predictionChoice = index;
  }

  setTeacherUnlock(unlock: boolean): void {
    this.unlockAllControls = unlock;
    if (unlock) {
      this.teacherDrawerOpen = true;
      if (!this.materialEditorOpen) {
        this.activeTeacherTab = 'steps';
      }
    } else {
      this.materialEditorOpen = false;
      this.teacherDrawerOpen = false;
      this.activeTeacherTab = 'steps';
    }
  }

  toggleMaterialEditor(force?: boolean): boolean {
    if (!this.unlockAllControls) {
      this.materialEditorOpen = false;
      return false;
    }
    this.materialEditorOpen =
      force !== undefined ? Boolean(force) : !this.materialEditorOpen;
    if (this.materialEditorOpen) {
      this.teacherDrawerOpen = true;
      this.activeTeacherTab = 'material';
    } else if (this.activeTeacherTab === 'material') {
      this.activeTeacherTab = 'steps';
    }
    return this.materialEditorOpen;
  }

  setTeacherTab(tab: 'material' | 'lesson' | 'steps'): boolean {
    if (!this.unlockAllControls) {
      this.materialEditorOpen = false;
      this.teacherDrawerOpen = false;
      return false;
    }
    this.teacherDrawerOpen = true;
    this.activeTeacherTab = tab;
    this.materialEditorOpen = tab === 'material';
    return true;
  }

  setDockTab(tab: 'scope' | 'band'): void {
    this.activeDockTab = tab === 'band' ? 'band' : 'scope';
  }

  setScopeMode(mode: 'yt' | 'xy'): void {
    this.scopeMode = mode === 'xy' ? 'xy' : 'yt';
  }

  snapshotGhostTrace(
    series?: ReadonlyArray<{
      label: string;
      color: string;
      unit: string;
      times: Float64Array;
      values: Float64Array;
    }> | null,
  ): boolean {
    if (series === null) {
      this.ghostSeries = null;
      return false;
    }
    if (series && series.length > 0) {
      this.ghostSeries = series.map((s) => ({
        label: s.label,
        color: s.color,
        unit: s.unit,
        times: new Float64Array(s.times),
        values: new Float64Array(s.values),
      }));
      return true;
    }
    return this.ghostSeries !== null;
  }

  setTeacherDrawerOpen(open: boolean): void {
    this.teacherDrawerOpen = this.unlockAllControls && Boolean(open);
    if (!this.teacherDrawerOpen) {
      this.materialEditorOpen = false;
    }
  }

  isMaterialEditorVisible(): boolean {
    return this.unlockAllControls && this.materialEditorOpen;
  }

  setEditableMaterialCode(code: MaterialCode): void {
    if (
      code === MaterialCode.Metal ||
      code === MaterialCode.Insulator ||
      code === MaterialCode.Silicon ||
      code === MaterialCode.Donor ||
      code === MaterialCode.Acceptor
    ) {
      this.lastEditableMaterial = code;
    }
  }

  getEditableMaterialCode(brush: BrushTool = this.selectedBrush): MaterialCode {
    switch (brush) {
      case 'metal':
        this.lastEditableMaterial = MaterialCode.Metal;
        break;
      case 'insulator':
        this.lastEditableMaterial = MaterialCode.Insulator;
        break;
      case 'silicon':
        this.lastEditableMaterial = MaterialCode.Silicon;
        break;
      case 'donor':
        this.lastEditableMaterial = MaterialCode.Donor;
        break;
      case 'acceptor':
        this.lastEditableMaterial = MaterialCode.Acceptor;
        break;
      default:
        break;
    }
    return this.lastEditableMaterial;
  }

  updateMaterialParameters(
    code: MaterialCode,
    patch: MaterialPatch,
  ): { structuralChange: boolean } {
    const prev = MATERIALS[code];
    const structuralChange =
      (patch.valenceElectrons !== undefined &&
        Math.round(patch.valenceElectrons) !== prev.valenceElectrons) ||
      (patch.bondSlots !== undefined &&
        Math.round(patch.bondSlots) !== prev.bondSlots);

    updateMaterialSpec(code, patch);

    if (structuralChange) {
      this.sceneVersion++;
      this.syncTemperatureToStabilityFloor('material parameter update');
      this.buildEngine();
    } else if (
      patch.bindingEnergy !== undefined ||
      patch.bondStiffness !== undefined
    ) {
      const bonds = this.state.bonds;
      const nuclei = this.state.nuclei;
      const width = this.scene.width;
      const newMat = MATERIALS[code];
      for (let s = 0; s < bonds.spotCount; s++) {
        const nA = bonds.spotA[s];
        if (nA < 0) continue;
        const siteIdx = nuclei.site[nA];
        const si = siteIdx % width;
        const sj = Math.floor(siteIdx / width);
        if (siteMaterial(this.scene, si, sj) === code) {
          if (
            bonds.spotDir[s] === 4 &&
            bonds.spotFreeingEnergy[s] >= 3.5 &&
            newMat.valenceElectrons !== newMat.bondSlots
          ) {
            continue;
          }
          bonds.spotFreeingEnergy[s] = newMat.bindingEnergy;
          bonds.spotStiffness[s] = newMat.bondStiffness;
        }
      }
    }

    return { structuralChange };
  }

  hasSwitchCells(): boolean {
    const mats = this.scene.materials;
    for (let idx = 0; idx < mats.length; idx++) {
      if (mats[idx] === MaterialCode.Switch) {
        return true;
      }
    }
    return false;
  }

  getCellTelemetry(
    i: number,
    j: number,
  ): {
    i: number;
    j: number;
    materialCode: MaterialCode;
    materialName: string;
    phi: number;
    eMag: number;
  } {
    const nx = this.scene.width;
    const ny = this.scene.height;
    const ci = Math.max(0, Math.min(nx - 1, Math.floor(i)));
    const cj = Math.max(0, Math.min(ny - 1, Math.floor(j)));
    const matCode = siteMaterial(this.scene, ci, cj);
    const matNames: Record<number, string> = {
      [MaterialCode.Vacuum]: 'Vacuum',
      [MaterialCode.Metal]: 'Metal',
      [MaterialCode.Insulator]: 'Insulator',
      [MaterialCode.Silicon]: 'Silicon',
      [MaterialCode.Donor]: 'N-Dopant',
      [MaterialCode.Acceptor]: 'P-Dopant',
      [MaterialCode.ContactPlus]: '+ Contact',
      [MaterialCode.ContactMinus]: '− Contact',
      [MaterialCode.Switch]: 'Switch',
    };
    const grid = this.state.grid;
    const phi = grid.samplePhi(ci + 0.5, cj + 0.5);
    grid.sampleE(ci + 0.5, cj + 0.5, this.hoverScratchE);
    const eMag = Math.hypot(this.hoverScratchE.x, this.hoverScratchE.y);
    this.hoverScratchTelemetry.i = ci;
    this.hoverScratchTelemetry.j = cj;
    this.hoverScratchTelemetry.materialCode = matCode;
    this.hoverScratchTelemetry.materialName = matNames[matCode] ?? 'Vacuum';
    this.hoverScratchTelemetry.phi = phi;
    this.hoverScratchTelemetry.eMag = eMag;
    return this.hoverScratchTelemetry;
  }

  formatCellTelemetry(
    i?: number | null,
    j?: number | null,
    gpuActive: boolean = false,
  ): string {
    const nx = this.scene.width;
    const ny = this.scene.height;
    if (
      i === undefined ||
      i === null ||
      j === undefined ||
      j === null ||
      !Number.isFinite(i) ||
      !Number.isFinite(j) ||
      i < 0 ||
      j < 0 ||
      i >= nx ||
      j >= ny
    ) {
      return `Grid ${nx}×${ny} · Cell (—, —) · — · φ = — V · |E| = — V/cell`;
    }
    const t = this.getCellTelemetry(i, j);
    if (gpuActive) {
      return `Grid ${nx}×${ny} · Cell (${t.i}, ${t.j}) · ${t.materialName} · φ = — V · |E| = — V/cell`;
    }
    const phiSign = t.phi >= 0 ? '+' : '';
    return `Grid ${nx}×${ny} · Cell (${t.i}, ${t.j}) · ${t.materialName} · φ = ${phiSign}${t.phi.toFixed(2)} V · |E| = ${t.eMag.toFixed(2)} V/cell`;
  }

  resetMaterialParameters(code?: MaterialCode): void {
    resetMaterialsToDefault(code);
    this.sceneVersion++;
    this.syncTemperatureToStabilityFloor('material parameter reset');
    this.buildEngine();
  }

  getElectrodeConfig(id: number): ElectrodeConfig | undefined {
    if (!this.scene.electrodes) {
      discoverElectrodes(this.scene);
    }
    return this.scene.electrodes?.find((e) => e.id === id);
  }

  updateElectrodeConfig(id: number, patch: Partial<ElectrodeConfig>): void {
    if (!this.scene.electrodes) {
      discoverElectrodes(this.scene);
    }
    const cfg = this.scene.electrodes?.find((e) => e.id === id);
    if (cfg) {
      Object.assign(cfg, patch);
      this.sceneVersion++;
    }
  }

  isBrushVisible(brush: BrushTool): boolean {
    if (this.unlockAllControls) return true;
    const profile = this.getEffectiveUIProfile();
    if (brush === 'psu') {
      return (
        profile.visibleBrushes.includes('psu') ||
        profile.visibleBrushes.includes('contactPlus') ||
        profile.visibleBrushes.includes('contactMinus')
      );
    }
    return profile.visibleBrushes.includes(brush);
  }

  allowBrushes(): ReadonlyArray<BrushTool> {
    if (this.unlockAllControls) return ALL_BRUSHES;
    const profile = this.getEffectiveUIProfile();
    const list = [...profile.visibleBrushes];
    if (
      (list.includes('contactPlus') || list.includes('contactMinus')) &&
      !list.includes('psu')
    ) {
      list.push('psu');
    }
    return list;
  }

  isLayerVisible(layer: keyof LayerVisibility): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().visibleLayers.includes(layer);
  }

  allowProbes(): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().allowProbes;
  }

  showVoltageSlider(): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().showVoltageSlider;
  }

  showTemperatureSlider(): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().showTemperatureSlider;
  }

  getMinStableTemperature(): number {
    return computeMinStableTemperature(this.world, computeMaxFreeDensity(this.scene));
  }

  syncTemperatureToStabilityFloor(reason = 'scene edit'): boolean {
    const minStableT = this.getMinStableTemperature();
    if (this.world.surroundingsTemperature < minStableT) {
      const rawT = this.world.surroundingsTemperature;
      this.world.surroundingsTemperature = minStableT;
      this.temperatureClampNotice = `Raised temperature (${rawT.toFixed(2)} eV) to stability floor ${minStableT.toFixed(2)} eV after ${reason}.`;
      return true;
    }
    return false;
  }

  showSwitchToggle(): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().showSwitchToggle;
  }

  showWorldSettings(): boolean {
    if (this.unlockAllControls) return true;
    return this.getEffectiveUIProfile().showWorldSettings;
  }

  showGateVoltageSlider(): boolean {
    const profile = this.getEffectiveUIProfile();
    return (
      Boolean(profile.showGateVoltageSlider) ||
      (this.unlockAllControls && this.hasInsulatedGate())
    );
  }

  setSourceVoltage(volts: number): void {
    if (Number.isNaN(volts)) {
      this.scene.source.voltage = 0;
    } else {
      const clamped = Math.max(-20, Math.min(20, volts));
      this.scene.source.voltage = Object.is(clamped, -0) ? 0 : clamped;
    }
    setSource(this.state, this.scene.source.voltage, this.scene.source.on);
    this.sceneVersion++;
  }

  setGateVoltage(volts: number): void {
    this.lastGateVoltage = volts;
    setGateVoltage(this.state, volts);
  }

  getGateVoltage(): number {
    return getGateVoltage(this.state);
  }

  hasInsulatedGate(): boolean {
    return hasInsulatedGate(this.state);
  }

  setSwitchOpen(open: boolean): void {
    this.scene.switchOpen = open;
    setSwitchOpen(this.state, open);
  }

  /**
   * Pause-to-edit rule (Spec §5.1 / Review Focus 3):
   * Clicking an existing PSU electrode when not eraser opens its configuration popover without pausing.
   * Tapping a switch site while running toggles switchOpen without pausing or marking scene dirty.
   * Otherwise delegates to paint stroke, which pauses and marks scene dirty if modified.
   */
  onSiteInteract(
    siteI: number,
    siteJ: number,
    allowPaint = true,
  ): 'switch-toggled' | 'electrode-selected' | 'painted' | 'noop' {
    const ci = Math.round(siteI);
    const cj = Math.round(siteJ);
    const centerMat = siteMaterial(this.scene, ci, cj);

    // If directly clicking an electrode (when not eraser), select it
    if (
      this.selectedBrush !== 'eraser' &&
      (centerMat === MaterialCode.ContactPlus || centerMat === MaterialCode.ContactMinus)
    ) {
      const electrodeId = hitTestElectrode(this.scene, siteI, siteJ);
      if (electrodeId > 0) {
        this.activeElectrodeId = electrodeId;
        return 'electrode-selected';
      }
    }

    // Tapping a switch site when not using eraser toggles switchOpen without pausing or marking scene dirty
    if (
      (this.running || this.selectedBrush !== 'eraser') &&
      hitTestSwitch(this.scene, siteI, siteJ) &&
      this.selectedBrush !== 'eraser'
    ) {
      this.setSwitchOpen(!this.scene.switchOpen);
      return 'switch-toggled';
    }

    // Clicking an existing PSU electrode neighbor when not eraser opens its configuration popover without pausing
    if (this.selectedBrush !== 'eraser') {
      const electrodeId = hitTestElectrode(this.scene, siteI, siteJ);
      if (electrodeId > 0) {
        this.activeElectrodeId = electrodeId;
        return 'electrode-selected';
      }
    }

    if (!allowPaint || (this.allowBrushes().length === 0 && this.selectedBrush !== 'eraser')) {
      return 'noop';
    }

    const changed = this.onPaintStroke(siteI, siteJ, siteI, siteJ);
    return changed ? 'painted' : 'noop';
  }

  /**
   * Live battery polarity flip: swaps ContactPlus and ContactMinus cells across this.scene.materials
   * in-place without pausing the simulation or marking scene dirty for rebuild.
   */
  flipPolarity(): boolean {
    if (!this.scene.electrodes || this.scene.electrodes.length === 0) {
      syncElectrodesFromSourceVoltage(this.scene);
    }
    const snap = this.history.createSnapshot(this.scene);
    let swapped = false;
    const mats = this.scene.materials;
    for (let i = 0; i < mats.length; i++) {
      if (mats[i] === MaterialCode.ContactPlus) {
        mats[i] = MaterialCode.ContactMinus;
        swapped = true;
      } else if (mats[i] === MaterialCode.ContactMinus) {
        mats[i] = MaterialCode.ContactPlus;
        swapped = true;
      }
    }
    if (swapped) {
      for (const cfg of this.scene.electrodes ?? []) {
        if (!this.state.pump.electrodes.find((e) => e.config.id === cfg.id)?.isInsulatedGate) {
          cfg.dcVoltage = Object.is(-cfg.dcVoltage, -0) ? 0 : -cfg.dcVoltage;
          if (cfg.mode === 'ac') {
            cfg.phase = ((cfg.phase ?? 0) + Math.PI) % (2 * Math.PI);
          }
        }
      }
      refreshElectrodes(this.state);
      this.history.pushSnapshot(snap);
      this.sceneVersion++;
    }
    return swapped;
  }

  isContactPolarityFlipped(stepIndex: number | null = this.appliedStepIndex): boolean {
    return hasInvertedBaselineContacts(
      this.scene.materials,
      getStepBaseline(this.preset, stepIndex).scene.materials,
    );
  }

  getEffectiveVoltageRange(): { min: number; max: number } {
    if (this.unlockAllControls) {
      return { min: -20, max: 20 };
    }
    const vr = this.getEffectiveUIProfile().voltageRange;
    if (!vr) {
      return { min: -20, max: 20 };
    }
    const min = Math.max(-20, Math.min(20, vr.min));
    const max = Math.max(min, Math.min(20, vr.max));
    return { min, max };
  }

  getSignedSourceVoltage(): number {
    const signed = this.isContactPolarityFlipped()
      ? -this.scene.source.voltage
      : this.scene.source.voltage;
    return Object.is(signed, -0) ? 0 : signed;
  }

  private restoreCanonicalContactPolarity(
    stepIdx: number,
    opts?: { gpuEngine?: WebGPUEngine | null; structuralMaterialChange?: boolean },
  ): boolean {
    if (
      !hasInvertedBaselineContacts(
        this.scene.materials,
        getStepBaseline(this.preset, stepIdx).scene.materials,
      )
    ) {
      return false;
    }
    const mats = this.scene.materials;
    for (let i = 0; i < mats.length; i++) {
      if (mats[i] === MaterialCode.ContactPlus) {
        mats[i] = MaterialCode.ContactMinus;
      } else if (mats[i] === MaterialCode.ContactMinus) {
        mats[i] = MaterialCode.ContactPlus;
      }
    }
    for (const cfg of this.scene.electrodes ?? []) {
      if (!this.state.pump.electrodes.find((e) => e.config.id === cfg.id)?.isInsulatedGate) {
        cfg.dcVoltage = Object.is(-cfg.dcVoltage, -0) ? 0 : -cfg.dcVoltage;
        if (cfg.mode === 'ac') {
          cfg.phase = ((cfg.phase ?? 0) + Math.PI) % (2 * Math.PI);
        }
      }
    }
    this.sceneVersion++;
    refreshElectrodes(this.state, false);
    if (!opts?.structuralMaterialChange) {
      opts?.gpuEngine?.updateSiteMaterials?.(this.scene.materials);
    }
    return true;
  }

  setDopantStride(stride: 1 | 2 | 3): void {
    if (stride === 1 || stride === 2 || stride === 3) {
      this.dopantStride = stride;
    }
  }

  setAutoInsulate(enabled: boolean): void {
    this.autoInsulate = Boolean(enabled);
  }

  paintCell(i: number, j: number): boolean {
    const inStroke = this.strokeSnapshot !== null;
    const snap = inStroke ? null : this.history.createSnapshot(this.scene);
    const changed = paintCell(
      this.scene,
      i,
      j,
      this.selectedBrush,
      this.brushSize,
      { dopantStride: this.dopantStride, autoInsulate: this.autoInsulate },
    );
    if (changed) {
      if (inStroke) {
        this.strokeChanged = true;
      } else if (snap) {
        this.history.pushSnapshot(snap);
      }
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('cell paint');
    return changed;
  }

  paintStroke(i0: number, j0: number, i1: number, j1: number): boolean {
    return this.onPaintStroke(i0, j0, i1, j1);
  }

  /**
   * Painting pauses the simulation and marks scene dirty for rebuild only if any site changed.
   */
  onPaintStroke(i0: number, j0: number, i1: number, j1: number): boolean {
    const inStroke = this.strokeSnapshot !== null;
    const snap = inStroke ? null : this.history.createSnapshot(this.scene);
    const changed = paintStroke(
      this.scene,
      i0,
      j0,
      i1,
      j1,
      this.selectedBrush,
      this.brushSize,
      { dopantStride: this.dopantStride, autoInsulate: this.autoInsulate },
    );
    if (changed) {
      if (inStroke) {
        this.strokeChanged = true;
      } else if (snap) {
        this.history.pushSnapshot(snap);
      }
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('stroke paint');
    return changed;
  }

  /**
   * Box painting fills a rectangular bounding box between (i0, j0) and (i1, j1),
   * pausing the simulation and marking scene dirty for rebuild only if any site changed.
   */
  onPaintBox(i0: number, j0: number, i1: number, j1: number): boolean {
    const snap = this.history.createSnapshot(this.scene);
    const changed = paintBox(
      this.scene,
      i0,
      j0,
      i1,
      j1,
      this.selectedBrush,
      { dopantStride: this.dopantStride, autoInsulate: this.autoInsulate },
    );
    if (changed) {
      this.history.pushSnapshot(snap);
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('box paint');
    return changed;
  }

  paintBox(i0: number, j0: number, i1: number, j1: number): boolean {
    return this.onPaintBox(i0, j0, i1, j1);
  }

  /**
   * Manhattan L-wire painting from `(i0, j0)` to `(i1, j1)`.
   */
  onPaintWire(
    i0: number,
    j0: number,
    i1: number,
    j1: number,
    elbowFirst: 'x' | 'y' = this.wireElbow,
  ): boolean {
    const snap = this.history.createSnapshot(this.scene, this.probes);
    const changed = paintWire(
      this.scene,
      i0,
      j0,
      i1,
      j1,
      this.selectedBrush,
      this.brushSize,
      elbowFirst,
      { dopantStride: this.dopantStride, autoInsulate: this.autoInsulate },
    );
    if (changed) {
      this.history.pushSnapshot(snap);
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('wire paint');
    return changed;
  }

  /**
   * Hollow coil/loop painting from `(i0, j0)` to `(i1, j1)`.
   */
  onPaintLoop(i0: number, j0: number, i1: number, j1: number): boolean {
    const snap = this.history.createSnapshot(this.scene, this.probes);
    const changed = paintLoop(
      this.scene,
      i0,
      j0,
      i1,
      j1,
      this.selectedBrush,
      this.brushSize,
      { dopantStride: this.dopantStride, autoInsulate: this.autoInsulate },
    );
    if (changed) {
      this.history.pushSnapshot(snap);
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('loop paint');
    return changed;
  }

  /**
   * Stamps a component prefab centered at `(i, j)`.
   */
  onPaintStamp(i: number, j: number, stampId: StampId = this.selectedStamp): boolean {
    const snap = this.history.createSnapshot(this.scene, this.probes);
    const changed = paintStamp(this.scene, i, j, stampId, {
      dopantStride: this.dopantStride,
      autoInsulate: this.autoInsulate,
    });
    if (changed) {
      this.history.pushSnapshot(snap);
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
    }
    this.syncTemperatureToStabilityFloor('stamp paint');
    return changed;
  }

  /**
   * Non-destructively resizes the simulation grid to `(newW, newH)` using even `y`-up offsets
   * and pushes an undo snapshot with probes so Undo/Redo restores the prior grid dimensions.
   */
  resizeGrid(
    newW: number,
    newH: number,
    anchor: GridAnchor = this.gridAnchor,
  ): { changed: boolean; di: number; dj: number } {
    const w = Math.max(16, Math.min(MAX_SCENE_WIDTH, Math.round(newW)));
    const h = Math.max(12, Math.min(MAX_SCENE_HEIGHT, Math.round(newH)));
    this.gridAnchor = anchor;
    if (w === this.scene.width && h === this.scene.height) {
      return { changed: false, di: 0, dj: 0 };
    }
    this.history.pushCurrent(this.scene, this.probes);
    const res = resizeSceneNonDestructive(
      this.scene,
      w,
      h,
      anchor,
      this.probes,
      this.steps,
    );
    this.scene.width = res.scene.width;
    this.scene.height = res.scene.height;
    this.scene.materials = res.scene.materials;
    this.scene.electrodes = res.scene.electrodes;
    this.probes = res.probes;
    this.steps = res.steps;
    if (this.activeSpotlightRect) {
      const clampX = (x: number) => Math.max(0, Math.min(w - 1, Math.round(x)));
      const clampY = (y: number) => Math.max(0, Math.min(h - 1, Math.round(y)));
      this.activeSpotlightRect = {
        x0: clampX(this.activeSpotlightRect.x0 + res.di),
        y0: clampY(this.activeSpotlightRect.y0 + res.dj),
        x1: clampX(this.activeSpotlightRect.x1 + res.di),
        y1: clampY(this.activeSpotlightRect.y1 + res.dj),
      };
    }
    this.running = false;
    this.sceneDirtyForRebuild = true;
    this.sceneVersion++;
    this.syncTemperatureToStabilityFloor('grid resize');
    this.buildEngine();
    return { changed: true, di: res.di, dj: res.dj };
  }

  getEffectiveSteps(): LessonStep[] {
    if (this.steps.length > 0) {
      return this.steps;
    }
    return [
      {
        id: 'step-1',
        label: '1. Explore',
        callouts: [
          {
            id: 'callout-0',
            title: this.getEffectiveTitle(),
            bodyHtml: escapeHtmlText(this.getEffectiveGuidance()),
          },
        ],
        showPrediction: Boolean(this.getEffectivePrediction()),
      },
    ];
  }

  ensureEditableSteps(): LessonStep[] {
    if (this.steps.length === 0) {
      this.steps = this.getEffectiveSteps().map((s) => structuredClone(s));
    }
    return this.steps;
  }

  lessonStepNeedsLiveState(
    stepIndex: number,
    gpuEngine?: WebGPUEngine | null,
  ): boolean {
    if (!gpuEngine) return false;
    const list = this.getEffectiveSteps();
    if (list.length === 0) return false;
    const idx = Math.max(0, Math.min(list.length - 1, Math.floor(stepIndex)));
    const step = list[idx];
    return Boolean(step?.cellPatches && step.cellPatches.length > 0);
  }

  async prepareLessonStep(
    stepIndex: number,
    gpuEngine?: WebGPUEngine | null,
  ): Promise<void> {
    if (!this.lessonStepNeedsLiveState(stepIndex, gpuEngine) || !gpuEngine) {
      return;
    }
    const p = gpuEngine.syncTo(this.state);
    this.pendingLessonPreparation = p;
    try {
      await p;
    } finally {
      if (this.pendingLessonPreparation === p) {
        this.pendingLessonPreparation = null;
      }
    }
  }

  applyLessonStep(
    stepIndex: number,
    options?: {
      gpuEngine?: WebGPUEngine | null;
      gpuWarmupStart?: () => void;
      gpuWarmupFrame?: (steps: number) => void;
      probeRings?: Map<string, TimeSeriesRing>;
      camera?: ViewportCamera | null;
      safeRect?: ScreenRect | null;
      skipWarmup?: boolean;
    },
  ): LessonStep | null {
    const list = this.getEffectiveSteps();
    if (list.length === 0) return null;
    this.temperatureClampNotice = null;
    const idx = Math.max(0, Math.min(list.length - 1, Math.floor(stepIndex)));
    const step = list[idx];
    this.activeStepIndex = idx;
    this.appliedStepIndex = idx;
    this.visitedSteps.add(idx);

    // 1. Snapshot current oscilloscope trace into ghostSeries before applying the new step
    const rings = options?.probeRings;
    if (rings && rings.size > 0) {
      const snapped: Array<{
        label: string;
        color: string;
        unit: string;
        times: Float64Array;
        values: Float64Array;
      }> = [];
      for (const p of this.probes) {
        const r = rings.get(p.id);
        if (r) {
          const ordered = r.values();
          if (ordered.times.length > 0) {
            snapped.push({
              label: `${p.label} (prev)`,
              color:
                p.type === 'voltmeter'
                  ? '#38bdf8'
                  : p.type === 'ammeter'
                    ? '#fb7185'
                    : '#fbbf24',
              unit:
                p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : 'eV',
              times: ordered.times,
              values: ordered.values,
            });
          }
        }
      }
      if (snapped.length > 0) {
        this.ghostSeries = snapped;
      }
    } else if (this.probes.length > 0 && !this.ghostSeries) {
      this.ghostSeries = this.probes.map((p) => ({
        label: `${p.label} (prev)`,
        color:
          p.type === 'voltmeter'
            ? '#38bdf8'
            : p.type === 'ammeter'
              ? '#fb7185'
              : '#fbbf24',
        unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : 'eV',
        times: new Float64Array([this.state.time]),
        values: new Float64Array([evaluateProbe(p, this.state)]),
      }));
    }

    // 2. Material overrides (absolute step semantics: DEFAULT_MATERIALS + step.materialOverrides, before cell morphing)
    let structuralMaterialChange = false;
    for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
      const def = DEFAULT_MATERIALS[c];
      const ov = step.materialOverrides?.[c];
      const target = { ...def, ...ov };
      if (ov?.bindingEnergy !== undefined) {
        target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy));
        applyEnergyOffsetCoUpdate(target, ov);
      }
      const current = MATERIALS[c];
      const patch: MaterialPatch = {};
      let changed = false;
      if (target.hasNucleus !== current.hasNucleus) {
        patch.hasNucleus = target.hasNucleus;
        changed = true;
      }
      if (target.coreCharge !== current.coreCharge) {
        patch.coreCharge = target.coreCharge;
        changed = true;
      }
      if (target.valence !== current.valence) {
        patch.valence = target.valence;
        changed = true;
      }
      if (target.valenceElectrons !== current.valenceElectrons) {
        patch.valenceElectrons = target.valenceElectrons;
        changed = true;
      }
      if (target.bondSlots !== current.bondSlots) {
        patch.bondSlots = target.bondSlots;
        changed = true;
      }
      if (target.bondStiffness !== current.bondStiffness) {
        patch.bondStiffness = target.bondStiffness;
        changed = true;
      }
      if (target.freeingEnergy !== current.freeingEnergy) {
        patch.freeingEnergy = target.freeingEnergy;
        changed = true;
      }
      if (target.bindingEnergy !== current.bindingEnergy) {
        patch.bindingEnergy = target.bindingEnergy;
        changed = true;
      }
      if (target.energyOffset !== current.energyOffset) {
        patch.energyOffset = target.energyOffset;
        changed = true;
      }
      if (changed) {
        const res = this.updateMaterialParameters(c, patch);
        if (res.structuralChange) {
          structuralMaterialChange = true;
        }
      }
    }
    if (structuralMaterialChange) {
      this.sceneDirtyForRebuild = true;
    } else {
      options?.gpuEngine?.updateMaterialTable();
    }

    // 3. Surgical cell morphing
    if (step.cellPatches && step.cellPatches.length > 0) {
      morphSceneCells(this.state, step.cellPatches);
      this.sceneVersion++;
      if (!structuralMaterialChange) {
        if (options?.gpuEngine?.syncMorphedState(this.state)) {
          structuralMaterialChange = true;
          this.sceneDirtyForRebuild = true;
        }
      }
    }

    const restoredPolarity = this.restoreCanonicalContactPolarity(idx, {
      gpuEngine: options?.gpuEngine,
      structuralMaterialChange,
    });

    // Restore preset electrode configs before setSourceVoltage when step defines electrodeOverrides
    if (step.electrodeOverrides && step.electrodeOverrides.length > 0) {
      const bareBaseline = getStepBaseline(this.preset, null);
      if (!this.scene.electrodes) {
        discoverElectrodes(this.scene);
      }
      const baseElectrodes = bareBaseline.scene.electrodes ?? [];
      for (const cfg of this.scene.electrodes ?? []) {
        const baseCfg = baseElectrodes.find((b) => b.id === cfg.id);
        if (baseCfg) {
          Object.assign(cfg, { ...baseCfg });
        } else {
          cfg.mode = 'dc';
          cfg.dcVoltage = 0;
          cfg.acAmplitude = 0;
          cfg.frequency = 0.15;
          cfg.phase = 0;
          cfg.workFunction = 0.08;
        }
      }
      refreshElectrodes(this.state, false);
    }

    // 4. Source voltage, gate voltage, temperature, switchClosed
    if (typeof step.sourceVoltage === 'number') {
      this.setSourceVoltage(step.sourceVoltage);
    }
    if (typeof step.gateVoltage === 'number') {
      this.setGateVoltage(step.gateVoltage);
    }
    if (typeof step.temperature === 'number') {
      const minStableT = this.getMinStableTemperature();
      const effectiveT = Math.max(step.temperature, minStableT);
      this.world.surroundingsTemperature = effectiveT;
      setSurroundingsTemperature(this.state, effectiveT);
      if (!structuralMaterialChange) {
        options?.gpuEngine?.setSurroundingsTemperature(effectiveT);
      }
      if (effectiveT > step.temperature) {
        this.temperatureClampNotice = `Raised step temperature (${step.temperature.toFixed(2)} eV) to stability floor ${minStableT.toFixed(2)} eV.`;
      }
    } else if (this.syncTemperatureToStabilityFloor('lesson step')) {
      setSurroundingsTemperature(this.state, this.world.surroundingsTemperature);
      if (!structuralMaterialChange) {
        options?.gpuEngine?.setSurroundingsTemperature(this.world.surroundingsTemperature);
      }
    }
    if (typeof step.switchClosed === 'boolean') {
      this.setSwitchOpen(!step.switchClosed);
      if (!structuralMaterialChange) {
        options?.gpuEngine?.setSwitchOpen(!step.switchClosed);
      }
    }

    // 5. Electrode overrides
    if (step.electrodeOverrides && step.electrodeOverrides.length > 0) {
      for (const ov of step.electrodeOverrides) {
        let targetId: number | undefined;
        if (ov.electrodeIndex !== undefined) {
          const el = this.state.pump.electrodes[ov.electrodeIndex];
          targetId = el?.config.id;
        } else if (ov.role) {
          const el = this.state.pump.electrodes.find((e) => {
            if (ov.role === 'gate') return e.isInsulatedGate;
            if (ov.role === 'plus') return !e.isInsulatedGate && e.isPlusSeed;
            return !e.isInsulatedGate && !e.isPlusSeed;
          });
          targetId = el?.config.id;
        }
        if (targetId !== undefined) {
          this.updateElectrodeConfig(targetId, {
            ...(ov.mode !== undefined ? { mode: ov.mode } : {}),
            ...(ov.dcOffset !== undefined ? { dcVoltage: ov.dcOffset } : {}),
            ...(ov.acAmp !== undefined ? { acAmplitude: ov.acAmp } : {}),
            ...(ov.acFreq !== undefined ? { frequency: ov.acFreq } : {}),
            ...(ov.acPhaseDeg !== undefined
              ? { phase: (ov.acPhaseDeg * Math.PI) / 180 }
              : {}),
            ...(ov.workFunction !== undefined
              ? { workFunction: ov.workFunction }
              : {}),
          });
        }
      }
      refreshElectrodes(this.state, false);
      if (!structuralMaterialChange) {
        options?.gpuEngine?.updatePumpContacts?.(this.state.pump);
      }
    }

    if (restoredPolarity && !structuralMaterialChange && options?.gpuEngine) {
      const effectiveV = computeEffectivePSUVoltage(
        this.state,
        this.scene.source.voltage,
      );
      options.gpuEngine.setSource?.(effectiveV, this.scene.source.on);
      options.gpuEngine.uploadPhi?.(this.state.grid.phi, true);
      options.gpuEngine.updatePumpContacts?.(this.state.pump);
    }

    // 6. Probes & Layers & Dock / Scope mode & Spotlight
    if (step.probes) {
      this.probes = step.probes.map((p) => ({ ...p }));
      if (!structuralMaterialChange) {
        options?.gpuEngine?.updateProbes(this.probes);
      }
    }
    if (step.layers) {
      this.layers = { ...this.layers, ...step.layers };
    }
    this.voltageMapMode = step.voltageMapMode ?? 'potential';
    this.scopeAvgSteps = step.scopeAvgSteps ?? 512;
    this.scopeTimePerDiv = step.scopeTimePerDiv ?? 1.0;
    if (step.activeDockTab) {
      this.activeDockTab = step.activeDockTab;
    }
    if (step.scopeMode) {
      this.scopeMode = step.scopeMode;
    }
    if (step.spotlightRect !== undefined) {
      this.activeSpotlightRect = step.spotlightRect
        ? { ...step.spotlightRect }
        : null;
    }

    // 7. Warmup steps
    if (
      !structuralMaterialChange &&
      step.warmupSteps &&
      step.warmupSteps > 0 &&
      !options?.skipWarmup &&
      options?.gpuEngine
    ) {
      if (options.gpuWarmupFrame) {
        options.gpuWarmupStart?.();
        let remaining = step.warmupSteps;
        const spf = Math.max(1, this.stepsPerFrame);
        while (remaining > 0) {
          const chunk = Math.min(spf, remaining);
          options.gpuWarmupFrame(chunk);
          remaining -= chunk;
        }
      } else {
        options.gpuEngine.step(step.warmupSteps);
      }
    }

    // 8. Camera transition
    if (options?.camera) {
      const targetRect: GridRect = step.cameraRect ?? {
        x0: 0,
        y0: 0,
        x1: this.scene.width,
        y1: this.scene.height,
      };
      options.camera.animateToRect(
        targetRect,
        options.safeRect ?? undefined,
        380,
      );
    }

    return step;
  }

  updateActiveStepFromView(visibleRect: GridRect): LessonStep {
    const list = this.ensureEditableSteps();
    const idx = Math.max(0, Math.min(list.length - 1, this.activeStepIndex));
    const step = list[idx];
    const clampX = (x: number) =>
      Math.max(0, Math.min(this.scene.width, Math.round(x)));
    const clampY = (y: number) =>
      Math.max(0, Math.min(this.scene.height, Math.round(y)));
    step.cameraRect = {
      x0: clampX(Math.min(visibleRect.x0, visibleRect.x1)),
      y0: clampY(Math.min(visibleRect.y0, visibleRect.y1)),
      x1: clampX(Math.max(visibleRect.x0, visibleRect.x1)),
      y1: clampY(Math.max(visibleRect.y0, visibleRect.y1)),
    };
    step.sourceVoltage = this.getSignedSourceVoltage();
    if (this.lastGateVoltage !== undefined) {
      step.gateVoltage = this.lastGateVoltage;
    }
    step.temperature = this.world.surroundingsTemperature;
    step.switchClosed = !this.scene.switchOpen;
    step.layers = { ...this.layers };
    step.activeDockTab = this.activeDockTab;
    step.scopeMode = this.scopeMode;
    step.voltageMapMode = this.voltageMapMode;
    step.scopeAvgSteps = this.scopeAvgSteps;
    step.scopeTimePerDiv = this.scopeTimePerDiv;
    return step;
  }

  recordStepFromView(visibleRect: GridRect): LessonStep {
    const list = this.ensureEditableSteps();
    const clampX = (x: number) =>
      Math.max(0, Math.min(this.scene.width, Math.round(x)));
    const clampY = (y: number) =>
      Math.max(0, Math.min(this.scene.height, Math.round(y)));
    const newIndex = list.length;
    const prevStep = list[Math.max(0, Math.min(list.length - 1, this.activeStepIndex))];
    const prevCallout = prevStep?.callouts?.[0];
    const newStep: LessonStep = {
      id: `step-${newIndex + 1}`,
      label: `${newIndex + 1}. Step ${newIndex + 1}`,
      cameraRect: {
        x0: clampX(Math.min(visibleRect.x0, visibleRect.x1)),
        y0: clampY(Math.min(visibleRect.y0, visibleRect.y1)),
        x1: clampX(Math.max(visibleRect.x0, visibleRect.x1)),
        y1: clampY(Math.max(visibleRect.y0, visibleRect.y1)),
      },
      spotlightRect: this.activeSpotlightRect
        ? { ...this.activeSpotlightRect }
        : null,
      sourceVoltage: this.getSignedSourceVoltage(),
      ...(this.lastGateVoltage !== undefined
        ? { gateVoltage: this.lastGateVoltage }
        : {}),
      temperature: this.world.surroundingsTemperature,
      switchClosed: !this.scene.switchOpen,
      layers: { ...this.layers },
      activeDockTab: this.activeDockTab,
      scopeMode: this.scopeMode,
      voltageMapMode: this.voltageMapMode,
      scopeAvgSteps: this.scopeAvgSteps,
      scopeTimePerDiv: this.scopeTimePerDiv,
      callouts: [
        {
          id: `callout-${newIndex + 1}-0`,
          title: `${newIndex + 1}. Step ${newIndex + 1}`,
          bodyHtml:
            prevCallout?.bodyHtml != null
              ? sanitizeInlineHtml(prevCallout.bodyHtml)
              : escapeHtmlText(this.getEffectiveGuidance()),
          targetCell: prevCallout?.targetCell
            ? { ...prevCallout.targetCell }
            : {
                x: Math.floor(this.scene.width * 0.5),
                y: Math.floor(this.scene.height * 0.5),
              },
        },
      ],
    };
    list.push(newStep);
    this.activeStepIndex = newIndex;
    this.visitedSteps.add(newIndex);
    return newStep;
  }

  setSpotlightFromView(visibleRect: GridRect | null): GridRect | null {
    const list = this.ensureEditableSteps();
    const idx = Math.max(0, Math.min(list.length - 1, this.activeStepIndex));
    const step = list[idx];
    if (!visibleRect) {
      step.spotlightRect = null;
      this.activeSpotlightRect = null;
      return null;
    }
    const clampX = (x: number) =>
      Math.max(0, Math.min(this.scene.width - 1, Math.round(x)));
    const clampY = (y: number) =>
      Math.max(0, Math.min(this.scene.height - 1, Math.round(y)));
    const rect: GridRect = {
      x0: clampX(Math.min(visibleRect.x0, visibleRect.x1)),
      y0: clampY(Math.min(visibleRect.y0, visibleRect.y1)),
      x1: clampX(Math.max(visibleRect.x0, visibleRect.x1)),
      y1: clampY(Math.max(visibleRect.y0, visibleRect.y1)),
    };
    step.spotlightRect = rect;
    this.activeSpotlightRect = { ...rect };
    return rect;
  }

  addCalloutToActiveStep(targetCell?: { x: number; y: number }): LessonCallout {
    const list = this.ensureEditableSteps();
    const idx = Math.max(0, Math.min(list.length - 1, this.activeStepIndex));
    const step = list[idx];
    const cIdx = step.callouts.length;
    const callout: LessonCallout = {
      id: `callout-${idx + 1}-${cIdx + 1}`,
      title: `Callout ${cIdx + 1}`,
      bodyHtml: 'Inspect this region of the circuit.',
      targetCell: targetCell ?? {
        x: Math.floor(this.scene.width * 0.5),
        y: Math.floor(this.scene.height * 0.5),
      },
    };
    step.callouts.push(callout);
    return callout;
  }

  deleteActiveStep(): boolean {
    const list = this.ensureEditableSteps();
    if (list.length <= 1) return false;
    list.splice(this.activeStepIndex, 1);
    this.activeStepIndex = Math.max(
      0,
      Math.min(list.length - 1, this.activeStepIndex),
    );
    return true;
  }

  reorderStep(index: number, delta: -1 | 1): boolean {
    const list = this.ensureEditableSteps();
    const target = index + delta;
    if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
      return false;
    }
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    this.activeStepIndex = target;
    return true;
  }

  buildEngine(): SimState {
    this.state = buildSimState(this.scene, this.world);
    const gateVoltage =
      this.lastGateVoltage !== undefined ? this.lastGateVoltage : this.preset.defaultGateVoltage;
    if (gateVoltage !== undefined) {
      setGateVoltage(this.state, gateVoltage);
    }
    return this.state;
  }

  toSerializedState(): SerializedExperimentState {
    if (this.sceneDirtyForRebuild) {
      discoverElectrodes(this.scene);
    }
    const state: SerializedExperimentState = {
      v: 2,
      presetId: this.preset.id,
      scene: serializeScene(this.scene),
      layers: packLayerFlags(this.layers),
      probes: this.probes.map((p) => ({ ...p })),
      unlockAll: this.unlockAllControls,
      stepIndex: this.appliedStepIndex,
      surroundingsTemperature: this.world.surroundingsTemperature,
      activeDockTab: this.activeDockTab,
      scopeMode: this.scopeMode,
      voltageMapMode: this.voltageMapMode,
      scopeAvgSteps: this.scopeAvgSteps,
      scopeTimePerDiv: this.scopeTimePerDiv,
      spotlightRect: this.activeSpotlightRect ? { ...this.activeSpotlightRect } : null,
    };
    if (this.loadedPresetHash !== null) {
      state.presetHash =
        typeof this.loadedPresetHash === 'string'
          ? this.loadedPresetHash
          : getStepBaseline(this.preset, null).presetHash;
    }
    const matOverrides: Partial<Record<MaterialCode, MaterialPatch>> = {};
    for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
      const def = DEFAULT_MATERIALS[c];
      const cur = MATERIALS[c];
      const patch: MaterialPatch = {};
      let hasDiff = false;
      if (cur.hasNucleus !== def.hasNucleus) {
        patch.hasNucleus = cur.hasNucleus;
        hasDiff = true;
      }
      if (cur.coreCharge !== def.coreCharge) {
        patch.coreCharge = cur.coreCharge;
        hasDiff = true;
      }
      if (cur.valence !== def.valence) {
        patch.valence = cur.valence;
        hasDiff = true;
      }
      if (cur.valenceElectrons !== def.valenceElectrons) {
        patch.valenceElectrons = cur.valenceElectrons;
        hasDiff = true;
      }
      if (cur.bondSlots !== def.bondSlots) {
        patch.bondSlots = cur.bondSlots;
        hasDiff = true;
      }
      if (cur.bondStiffness !== def.bondStiffness) {
        patch.bondStiffness = cur.bondStiffness;
        hasDiff = true;
      }
      if (cur.freeingEnergy !== def.freeingEnergy) {
        patch.freeingEnergy = cur.freeingEnergy;
        hasDiff = true;
      }
      if (cur.bindingEnergy !== def.bindingEnergy) {
        patch.bindingEnergy = cur.bindingEnergy;
        hasDiff = true;
      }
      if (cur.energyOffset !== def.energyOffset) {
        patch.energyOffset = cur.energyOffset;
        hasDiff = true;
      }
      if (hasDiff) {
        matOverrides[c] = patch;
      }
    }
    state.materialOverrides = matOverrides;
    if (this.customTitle !== undefined) {
      state.title = this.customTitle;
    }
    if (this.customSubtitle !== undefined) {
      state.subtitle = this.customSubtitle;
    }
    if (this.customGuidance !== undefined) {
      state.guidance = this.customGuidance;
    }
    if (this.customPrediction !== undefined) {
      if (this.customPrediction === null) {
        state.prediction = null;
      } else {
        state.prediction = {
          prompt: this.customPrediction.prompt,
          options: [...this.customPrediction.options],
          correctIndex: this.customPrediction.correctIndex,
          explanation: this.customPrediction.explanation,
        };
      }
    }
    if (this.customUIProfile) {
      const p = this.customUIProfile;
      state.uiProfile = {
        ...(p.showVoltageSlider !== undefined ? { showVoltageSlider: p.showVoltageSlider } : {}),
        ...(p.showGateVoltageSlider !== undefined
          ? { showGateVoltageSlider: p.showGateVoltageSlider }
          : {}),
        ...(p.showTemperatureSlider !== undefined ? { showTempSlider: p.showTemperatureSlider } : {}),
        ...(p.showSwitchToggle !== undefined ? { showSwitchToggle: p.showSwitchToggle } : {}),
        ...(p.showWorldSettings !== undefined ? { showWorldSettings: p.showWorldSettings } : {}),
        ...(p.allowProbes !== undefined ? { showProbes: p.allowProbes } : {}),
        ...(p.visibleBrushes !== undefined ? { allowedBrushes: p.visibleBrushes } : {}),
        ...(p.visibleLayers !== undefined ? { allowedLayers: p.visibleLayers } : {}),
        ...(p.voltageRange !== undefined
          ? {
              voltageRange: {
                min: p.voltageRange.min,
                max: p.voltageRange.max,
              },
            }
          : {}),
      };
    }
    if (this.worldOverrides !== undefined) {
      state.worldOverrides = { ...this.worldOverrides };
    }
    if (this.lastGateVoltage !== undefined) {
      state.defaultGateVoltage = this.lastGateVoltage;
    }
    if (this.steps.length > 0) {
      state.steps = structuredClone(this.steps);
    }
    return state;
  }

  toShareHash(): string {
    return encodeExperimentHash(this.toSerializedState());
  }

  static fromSerializedState(state: SerializedExperimentState): SimulationSession {
    const session = new SimulationSession(state.presetId);
    session.loadedPresetHash =
      typeof state.presetHash === 'string' ? state.presetHash : null;
    session.scene = deserializeScene(state.scene);
    session.sceneVersion++;
    session.layers = unpackLayerFlags(state.layers);
    session.probes = state.probes.map((p) => ({ ...p }));
    session.setTeacherUnlock(state.unlockAll ?? false);
    if (state.title !== undefined) {
      session.customTitle = state.title;
    }
    if (state.subtitle !== undefined) {
      session.customSubtitle = state.subtitle;
    }
    if (state.guidance !== undefined) {
      session.customGuidance = state.guidance;
    }
    if (state.prediction !== undefined) {
      if (state.prediction === null) {
        session.customPrediction = null;
      } else {
        session.customPrediction = {
          prompt: state.prediction.prompt,
          options: [...state.prediction.options],
          correctIndex: state.prediction.correctIndex,
          explanation: state.prediction.explanation,
        };
      }
    }
    if (state.uiProfile !== undefined) {
      const p = state.uiProfile;
      session.customUIProfile = {
        ...(p.showVoltageSlider !== undefined ? { showVoltageSlider: p.showVoltageSlider } : {}),
        ...(p.showGateVoltageSlider !== undefined
          ? { showGateVoltageSlider: p.showGateVoltageSlider }
          : {}),
        ...(p.showTempSlider !== undefined ? { showTemperatureSlider: p.showTempSlider } : {}),
        ...(p.showSwitchToggle !== undefined ? { showSwitchToggle: p.showSwitchToggle } : {}),
        ...(p.showWorldSettings !== undefined ? { showWorldSettings: p.showWorldSettings } : {}),
        ...(p.showProbes !== undefined ? { allowProbes: p.showProbes } : {}),
        ...(p.allowedBrushes !== undefined
          ? { visibleBrushes: p.allowedBrushes as BrushTool[] }
          : {}),
        ...(p.allowedLayers !== undefined
          ? { visibleLayers: p.allowedLayers as Array<keyof LayerVisibility> }
          : {}),
        ...(p.voltageRange !== undefined
          ? {
              voltageRange: {
                min: p.voltageRange.min,
                max: p.voltageRange.max,
              },
            }
          : {}),
      };
    }
    if (state.worldOverrides !== undefined) {
      session.world = { ...session.world, ...state.worldOverrides };
      session.worldOverrides = { ...state.worldOverrides };
      if (
        state.worldOverrides?.coreRepulsion === 2.0 &&
        session.preset.worldOverrides?.coreRepulsion !== undefined &&
        session.preset.worldOverrides.coreRepulsion < 1.0
      ) {
        session.world.coreRepulsion = session.preset.worldOverrides.coreRepulsion;
        session.worldOverrides.coreRepulsion = session.preset.worldOverrides.coreRepulsion;
      }
    }
    if (state.defaultGateVoltage !== undefined) {
      session.lastGateVoltage = state.defaultGateVoltage;
    }
    if (state.steps !== undefined) {
      session.steps = structuredClone(state.steps);
    }
    const rawStepIdx =
      state.stepIndex !== undefined
        ? state.stepIndex
        : session.steps.length > 0
          ? 0
          : null;
    const clampedStepIdx =
      rawStepIdx !== null && session.steps.length > 0
        ? Math.max(0, Math.min(session.steps.length - 1, rawStepIdx))
        : rawStepIdx;
    session.appliedStepIndex = clampedStepIdx;
    session.activeStepIndex = state.stepIndex ?? 0;
    if (session.steps.length > 0) {
      session.activeStepIndex = Math.max(
        0,
        Math.min(session.steps.length - 1, session.activeStepIndex),
      );
    }
    session.visitedSteps = new Set([session.activeStepIndex]);

    const fallbackStep =
      typeof state.stepIndex === 'number' && session.appliedStepIndex !== null
        ? session.steps[session.appliedStepIndex]
        : undefined;
    if (state.surroundingsTemperature !== undefined) {
      session.world.surroundingsTemperature = state.surroundingsTemperature;
    } else if (fallbackStep?.temperature !== undefined) {
      session.world.surroundingsTemperature = fallbackStep.temperature;
    }
    if (state.activeDockTab !== undefined) {
      session.activeDockTab = state.activeDockTab;
    } else if (fallbackStep?.activeDockTab !== undefined) {
      session.activeDockTab = fallbackStep.activeDockTab;
    }
    if (state.scopeMode !== undefined) {
      session.scopeMode = state.scopeMode;
    } else if (fallbackStep?.scopeMode !== undefined) {
      session.scopeMode = fallbackStep.scopeMode;
    }
    if (state.voltageMapMode !== undefined) {
      session.voltageMapMode = state.voltageMapMode;
    } else if (fallbackStep?.voltageMapMode !== undefined) {
      session.voltageMapMode = fallbackStep.voltageMapMode;
    }
    if (state.scopeAvgSteps !== undefined) {
      session.scopeAvgSteps = state.scopeAvgSteps;
    } else if (fallbackStep?.scopeAvgSteps !== undefined) {
      session.scopeAvgSteps = fallbackStep.scopeAvgSteps;
    }
    if (state.scopeTimePerDiv !== undefined) {
      session.scopeTimePerDiv = state.scopeTimePerDiv;
    } else if (fallbackStep?.scopeTimePerDiv !== undefined) {
      session.scopeTimePerDiv = fallbackStep.scopeTimePerDiv;
    }
    if (state.spotlightRect !== undefined) {
      session.activeSpotlightRect = state.spotlightRect
        ? { ...state.spotlightRect }
        : null;
    } else if (fallbackStep?.spotlightRect !== undefined) {
      session.activeSpotlightRect = fallbackStep.spotlightRect
        ? { ...fallbackStep.spotlightRect }
        : null;
    }

    const matOverrides =
      state.materialOverrides !== undefined
        ? state.materialOverrides
        : session.appliedStepIndex !== null
          ? session.steps[session.appliedStepIndex]?.materialOverrides
          : undefined;
    if (matOverrides) {
      for (const [codeStr, patch] of Object.entries(matOverrides)) {
        const code = Number(codeStr) as MaterialCode;
        if (patch) {
          updateMaterialSpec(code, patch);
        }
      }
    }

    const ALLOWED_DX = [0.1, 0.125, 0.2, 0.25, 0.5] as const;
    const rawDx = session.world.dx;
    if (!ALLOWED_DX.some((v) => Math.abs(rawDx - v) <= 1e-12)) {
      const requestedT = session.world.surroundingsTemperature;
      let nextDx = DEFAULT_WORLD.dx;
      if (Number.isFinite(rawDx) && rawDx > 0) {
        const clampedK = Math.min(10, Math.max(2, Math.round(1 / rawDx)));
        const d = 1 / clampedK;
        const maxDensity = computeMaxFreeDensity(session.scene);
        for (const cand of ALLOWED_DX) {
          if (cand + 1e-12 < d) continue;
          const candT = Math.max(
            requestedT,
            computeMinStableTemperature({ dx: cand, epsilon0: session.world.epsilon0 }, maxDensity),
          );
          const candWorld = resolveWorldSettings({
            ...session.world,
            dx: cand,
            surroundingsTemperature: candT,
          });
          if (checkStability(candWorld, maxDensity).ok) {
            nextDx = cand;
            break;
          }
        }
      }
      session.world.dx = nextDx;
      if (session.worldOverrides) {
        session.worldOverrides.dx = nextDx;
      }
      const rawLabel = Number.isFinite(rawDx) ? String(rawDx) : 'invalid';
      session.startupNotice = `Adjusted saved grid spacing dx (${rawLabel}) to ${nextDx} for grid commensurability.`;
    }

    const minStableT = session.getMinStableTemperature();
    if (session.world.surroundingsTemperature < minStableT) {
      const rawT = session.world.surroundingsTemperature;
      session.world.surroundingsTemperature = minStableT;
      if (
        session.worldOverrides?.surroundingsTemperature !== undefined &&
        session.worldOverrides.surroundingsTemperature < minStableT
      ) {
        session.worldOverrides.surroundingsTemperature = minStableT;
      }
      const tNotice = `Raised saved temperature (${rawT.toFixed(2)} eV) to stability floor ${minStableT.toFixed(2)} eV.`;
      session.startupNotice = session.startupNotice
        ? `${session.startupNotice} ${tNotice}`
        : tNotice;
    }

    const savedElectrodes = session.scene.electrodes?.map((e) => ({ ...e })) ?? [];
    session.buildEngine();
    let restoredAnyElectrode = false;
    for (const saved of savedElectrodes) {
      const target = session.scene.electrodes?.find((e) => e.id === saved.id);
      if (!target) continue;
      Object.assign(target, saved);
      const isInsulatedGate =
        session.state.pump.electrodes.find((el) => el.config.id === saved.id)?.isInsulatedGate ===
        true;
      if (state.defaultGateVoltage !== undefined && isInsulatedGate) {
        target.dcVoltage = state.defaultGateVoltage;
      }
      restoredAnyElectrode = true;
    }
    if (restoredAnyElectrode) {
      refreshElectrodes(session.state);
    }
    return session;
  }

  static fromShareHash(hash: string): SimulationSession {
    const state = decodeExperimentHash(hash);
    if (!state) {
      throw new Error('Failed to decode experiment state from hash');
    }
    return SimulationSession.fromSerializedState(state);
  }
}

export interface SimulationControllerOptions {
  session?: SimulationSession;
  presetId?: string;
  device?: GPUDevice | null;
  createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine;
}

/**
 * Headless simulation coordinator managing GPU simulation engine lifecycles,
 * frame stepping, uniform synchronization, and undo/redo snapshot restoration without DOM bindings.
 */
export class SimulationController {
  session: SimulationSession;
  gpuEngine: WebGPUEngine | null = null;
  probeManager: ProbeManager;
  probeRings: Map<string, TimeSeriesRing>;
  simTime: number = 0;
  device: GPUDevice | null = null;
  createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine;
  scopeAveragingWindow: number = 512;
  readonly latestProbeValues: Map<string, number>;

  get state(): SimState {
    return this.session.state;
  }

  constructor(options?: SimulationControllerOptions | SimulationSession | string) {
    if (options instanceof SimulationSession) {
      this.session = options;
    } else if (typeof options === 'string') {
      this.session = new SimulationSession(options);
    } else {
      this.session =
        options?.session ??
        new SimulationSession(options?.presetId ?? 'f2-field-before-flow');
      this.device = options?.device ?? null;
      this.createGpuEngine = options?.createGpuEngine;
    }
    this.session.buildEngine();
    this.scopeAveragingWindow = this.session.scopeAvgSteps;
    this.probeManager = new ProbeManager(this.scopeAveragingWindow);
    this.probeRings = this.probeManager.rings;
    this.latestProbeValues = this.probeManager.latestValues;
    this.syncScopeWindowFromSession();
  }

  private syncScopeWindowFromSession(): void {
    this.scopeAveragingWindow = this.session.scopeAvgSteps;
    this.probeManager.averagingWindow = this.session.scopeAvgSteps;
  }

  async applyLessonStep(
    stepIndex: number,
    camera?: ViewportCamera | null,
    safeRect?: ScreenRect | null,
    skipWarmup = false,
  ): Promise<LessonStep | null> {
    if (this.session.pendingLessonPreparation) {
      return null;
    }
    if (this.session.lessonStepNeedsLiveState(stepIndex, this.gpuEngine)) {
      const stateBefore = this.session.state;
      const gpuBefore = this.gpuEngine;
      try {
        await this.session.prepareLessonStep(stepIndex, gpuBefore);
      } catch (err) {
        console.error(err);
        return null;
      }
      if (this.session.state !== stateBefore || this.gpuEngine !== gpuBefore) {
        return null;
      }
    }
    const warmupHooks = buildGpuWarmupHooks({
      getCpuEngine: () => this.state,
      getGpuEngine: () => this.gpuEngine,
      syncGpuParams: () => {
        this.syncGpuParams();
      },
      refreshGpuElectrodes: () => {
        this.refreshGpuElectrodes();
      },
      advanceSimTime: (dt) => {
        this.simTime += dt;
      },
    });
    const step = this.session.applyLessonStep(stepIndex, {
      gpuEngine: this.gpuEngine,
      gpuWarmupStart: warmupHooks.gpuWarmupStart,
      gpuWarmupFrame: warmupHooks.gpuWarmupFrame,
      probeRings: this.probeRings,
      camera,
      safeRect,
      skipWarmup,
    });
    this.syncScopeWindowFromSession();
    if (this.session.sceneDirtyForRebuild) {
      void this.rebuildEngines(this.device);
    } else {
      this.syncGpuParams();
      this.syncGpuProbes();
      this.refreshProbeValues();
    }
    return step;
  }

  getProbeRing(id: string): TimeSeriesRing {
    return this.probeManager.getRing(id);
  }

  refreshProbeValues(diag?: DecodedDiagnostics | null): void {
    const d = diag ?? (this.gpuEngine ? this.gpuEngine.pollDiagnostics() : null);
    this.probeManager.refresh(this.session.probes, this.state, d);
  }

  private pendingRebuild: Promise<void> | null = null;

  async rebuildEngines(device?: GPUDevice | null): Promise<void> {
    if (this.pendingRebuild) {
      await this.pendingRebuild.catch(() => {});
    }
    const run = this.doRebuildEngines(device);
    this.pendingRebuild = run;
    try {
      await run;
    } finally {
      if (this.pendingRebuild === run) {
        this.pendingRebuild = null;
      }
    }
  }

  private async doRebuildEngines(device?: GPUDevice | null): Promise<void> {
    if (device !== undefined) {
      this.device = device;
    }
    if (this.session.pendingLessonPreparation) {
      await this.session.pendingLessonPreparation.catch(() => {});
    }
    this.session.syncTemperatureToStabilityFloor('rebuild');
    if (this.gpuEngine) {
      this.gpuEngine.destroy();
      this.gpuEngine = null;
    }
    this.probeRings.clear();
    this.probeManager.clear();
    this.simTime = 0;
    this.session.buildEngine();
    this.syncScopeWindowFromSession();
    if (this.createGpuEngine) {
      this.gpuEngine = await this.createGpuEngine(this.state);
      this.syncGpuProbes();
    } else if (this.device) {
      this.gpuEngine = await WebGPUEngine.create(this.device, this.state);
      this.syncGpuProbes();
    }
    this.session.sceneDirtyForRebuild = false;
    this.refreshProbeValues();
  }

  syncGpuProbes(): void {
    if (this.gpuEngine) {
      this.gpuEngine.updateProbes(this.session.probes);
    }
  }

  syncGpuParams(): void {
    setSource(this.state, this.session.scene.source.voltage, this.session.scene.source.on);
    setSwitchOpen(this.state, this.session.scene.switchOpen);
    setSurroundingsTemperature(this.state, this.session.world.surroundingsTemperature);

    this.gpuEngine?.setSwitchOpen(this.session.scene.switchOpen);
    this.gpuEngine?.setSurroundingsTemperature(this.session.world.surroundingsTemperature);
    this.pushGpuElectrodeState(true);
  }

  /**
   * Pushes the host-evaluated electrode drive targets to the GPU without touching
   * the GPU's live read-only diagnostic potential: `setSource` (clears the
   * pinned flag) → `uploadPhi(phi, true)` (writes `electrodeState[0..16)`
   * Dirichlet targets only, re-arms the flag) → optional `updatePumpContacts`
   * (packs active contact pads and terminal metadata for the continuous
   * Thevenin boundary closure).
   */
  private pushGpuElectrodeState(updateContacts: boolean): void {
    if (!this.gpuEngine) return;
    const effectiveV = computeEffectivePSUVoltage(
      this.state,
      this.session.scene.source.voltage,
    );
    this.gpuEngine.setSource(effectiveV, this.session.scene.source.on);
    this.gpuEngine.uploadPhi(this.state.grid.phi, true);
    if (updateContacts) {
      this.gpuEngine.updatePumpContacts(this.state.pump);
    }
  }

  /**
   * Re-evaluates electrode drive targets at the current simulation clock
   * (updating only electrode target values in the host `SimState` mirror) and
   * pushes them to the GPU, repacking contact pads when active low/high
   * electrodes or AC status changed.
   */
  private refreshGpuElectrodes(): void {
    const wasPinned = this.gpuEngine?.state.params.usePinnedPhi === 1;
    const prevLowId = this.state.pump.activeLowId;
    const prevHighId = this.state.pump.activeHighId;
    refreshElectrodes(this.state, false);
    const contactsChanged =
      !wasPinned ||
      this.state.pump.activeLowId !== prevLowId ||
      this.state.pump.activeHighId !== prevHighId ||
      hasActiveAcElectrode(this.state.pump.electrodes) !==
        Boolean(this.gpuEngine?.state.params.hasAcElectrode);
    this.pushGpuElectrodeState(contactsChanged);
  }

  syncWorldParams(world: WorldSettings): void {
    this.session.world = world;
    syncWorldParams(this.state, world);
    if (this.gpuEngine) {
      this.gpuEngine.setWorldParams(world);
    }
  }

  setSource(voltage: number, on: boolean = true): void {
    this.session.setSourceVoltage(voltage);
    this.session.scene.source.on = on;
    this.syncGpuParams();
  }

  setGateVoltage(volts: number): void {
    this.session.setGateVoltage(volts);
    setGateVoltage(this.state, volts);
    this.pushGpuElectrodeState(true);
  }

  getGateVoltage(): number {
    return this.session.getGateVoltage();
  }

  hasInsulatedGate(): boolean {
    return this.session.hasInsulatedGate();
  }

  setSwitchOpen(open: boolean): void {
    this.session.setSwitchOpen(open);
    setSwitchOpen(this.state, open);
    this.gpuEngine?.setSwitchOpen(open);
    // Switch state changes contact boundary edges and active terminal masks.
    this.pushGpuElectrodeState(true);
  }

  flipPolarity(): boolean {
    const swapped = this.session.flipPolarity();
    if (swapped) {
      this.gpuEngine?.updateSiteMaterials(this.session.scene.materials);
      this.pushGpuElectrodeState(true);
    }
    return swapped;
  }

  private advanceGpuFrame(): void {
    if (!this.gpuEngine) return;
    // The host SimState holds no particle/field solver; it evaluates only the
    // electrode drive targets (DC ramp / AC / gate / polarity) at the frame's
    // first sub-step time while the GPU advances all fields and particles.
    this.refreshGpuElectrodes();
    this.gpuEngine.step(this.session.stepsPerFrame);

    this.simTime += this.session.stepsPerFrame * this.state.world.dt;
    advanceClock(this.state, this.session.stepsPerFrame);
  }

  stepFrame(): void {
    if (this.session.pendingLessonPreparation || !this.session.running || !this.gpuEngine) return;

    this.advanceGpuFrame();
    const diag = this.gpuEngine.pollDiagnostics();
    this.probeManager.sample(this.session.probes, this.simTime, this.state, diag);
  }

  async stepFrameSettled(): Promise<DecodedDiagnostics | null> {
    if (this.session.pendingLessonPreparation || !this.session.running || !this.gpuEngine) return null;

    this.advanceGpuFrame();
    const diag = await this.gpuEngine.flushDiagnostics();
    this.probeManager.sample(this.session.probes, this.simTime, this.state, diag);
    return diag;
  }

  async singleStep(): Promise<void> {
    if (this.session.pendingLessonPreparation || !this.gpuEngine) return;
    this.refreshGpuElectrodes();
    this.gpuEngine.step(1);
    advanceClock(this.state, 1);
    await this.gpuEngine.flushDiagnostics();
    const diag = this.gpuEngine.pollDiagnostics();
    this.refreshProbeValues(diag);
  }

  async undo(): Promise<boolean> {
    const ok = this.session.undo();
    if (ok) {
      await this.rebuildEngines(this.device);
    }
    return ok;
  }

  async redo(): Promise<boolean> {
    const ok = this.session.redo();
    if (ok) {
      await this.rebuildEngines(this.device);
    }
    return ok;
  }

  play(): void {
    this.session.play();
  }

  pause(): void {
    this.session.pause();
  }

  step(): void {
    this.session.step();
  }

  async selectExperiment(id: string): Promise<void> {
    this.session.selectExperiment(id);
    await this.rebuildEngines(this.device);
  }

  async loadPreset(presetId: string): Promise<void> {
    this.session.loadPreset(presetId);
    await this.rebuildEngines(this.device);
  }

  async reset(): Promise<void> {
    this.session.reset();
    await this.rebuildEngines(this.device);
  }

  async clearScene(): Promise<void> {
    this.session.clearScene();
    await this.rebuildEngines(this.device);
  }

  async resizeGrid(
    newW: number,
    newH: number,
    anchor: GridAnchor = this.session.gridAnchor,
  ): Promise<{ changed: boolean; di: number; dj: number }> {
    const res = this.session.resizeGrid(newW, newH, anchor);
    if (res.changed) {
      await this.rebuildEngines(this.device);
    }
    return res;
  }

  async updateMaterialParameters(
    code: MaterialCode,
    patch: MaterialPatch,
  ): Promise<void> {
    const { structuralChange } = this.session.updateMaterialParameters(code, patch);
    if (structuralChange) {
      await this.rebuildEngines(this.device);
    } else {
      this.gpuEngine?.updateMaterialTable();
    }
  }

  async resetMaterialParameters(code?: MaterialCode): Promise<void> {
    this.session.resetMaterialParameters(code);
    await this.rebuildEngines(this.device);
  }

  destroy(): void {
    if (this.gpuEngine) {
      this.gpuEngine.destroy();
      this.gpuEngine = null;
    }
  }
}

/**
 * Flips battery polarity on the given session (and optionally coordinates with a controller).
 * Swaps ContactPlus and ContactMinus cells in-place without pausing or marking scene dirty.
 */
export function flipBatteryPolarity(
  session: SimulationSession,
  controller?: SimulationController,
): boolean {
  if (controller) {
    return controller.flipPolarity();
  }
  return session.flipPolarity();
}
