/**
 * @module src/ui/app.ts — Coordinates the browser application shell, dual-engine animation loop, pointer/touch gestures, progressive disclosure, and oscilloscope rendering.
 * @scope Owns `SimulationSession`, `flipBatteryPolarity`, and `mountApp` DOM controller bindings.
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks (`readSnapshot`) inside the `requestAnimationFrame` loop; must never import the Node-only `webgpu` npm package; must never allow probe handle touch radii below 24 CSS pixels (`48x48` px target).
 * @invariants
 * - WHEN the animation frame loop steps while `session.running === true`, THE ui/app module SHALL run `gpuEngine.step(session.stepsPerFrame)` and `gpuEngine.pollDiagnostics()` without calling `cpuEngine.step()` when `gpuEngine` is active, advancing `cpuEngine.time` and `cpuEngine.stepCount` to maintain UI and AC phase synchronization at zero CPU physics cost; IF `gpuEngine` is not active, IT SHALL fall back to stepping `cpuEngine.step()` across frame sub-steps.
 * - WHEN a user paints material strokes on the canvas that change scene materials (excluding live Switch and PSU electrode taps, and when `session.allowBrushes().length > 0`), THE ui/app module SHALL pause the simulation (`running = false`), mark `dirtyScene = true`, and rebuild the engines upon the next Run or Reset; strokes that produce no material change SHALL NOT pause the simulation.
 * - WHILE the user drags or hovers over probe handles on `#sim-canvas`, THE ui/app module SHALL enforce a minimum hit-test radius of `max(1.8, 24 / camera.pixelsPerSite())` world sites (`>= 48x48` CSS px).
 * - WHEN `rebuildEngines` rebuilds CPU and WebGPU simulation engines, THE ui/app module SHALL reset probe ring buffers (`probeRings.clear()`) and reset simulation time (`simTime = 0`).
 * - THE ui/app module SHALL track `SimulationSession.sceneVersion` and increment it whenever the scene is loaded, reset, cleared, or mutated by paint strokes or polarity flips.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import { Engine } from '../sim/engine.js';
import { DEFAULT_WORLD, DEFAULT_RELAX_COUPLING, checkStability, type WorldSettings, type StabilityReport } from '../sim/world.js';
import {
  MaterialCode,
  siteMaterial,
  type Scene,
  type ElectrodeConfig,
} from '../sim/scene.js';
import { discoverElectrodes, syncElectrodesFromSourceVoltage } from '../sim/psu.js';
import { relaxDirichletPhi } from '../sim/poisson.js';
import { WebGPUEngine } from '../webgpu/engine.js';
import { requestSimDevice, WebGpuUnavailableError } from '../webgpu/device.js';
import { CanvasRenderer } from '../webgpu/renderer.js';
import { packSimParams, type DecodedDiagnostics } from '../webgpu/layout.js';
import { ViewportCamera, wheelZoomFactor } from './camera.js';
import {
  paintStroke,
  paintCell,
  paintBox,
  type PaintOptions,
  hitTestSwitch,
  hitTestElectrode,
  type BrushTool,
  STAGE1_BRUSHES,
  ALL_BRUSHES,
} from './painter.js';
import {
  type LayerVisibility,
  DEFAULT_LAYERS,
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
  renderOscilloscope,
  hitTestProbeHandle,
  moveProbeHandle,
} from './probes.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
  type ExperimentUIProfile,
  type ExperimentDefinition,
  type PredictionQuestion,
} from './experiments.js';
import {
  encodeExperimentHash,
  decodeExperimentHash,
  serializeScene,
  deserializeScene,
  type SerializedExperimentState,
  saveStorageState,
  loadStorageState,
} from './share.js';
import { UI_STRINGS } from './strings.js';
import { renderCanvasOverlay, resolveCanvasCursor } from './overlay.js';
import { SceneHistoryStack, type CanvasSnapshot } from './history.js';
import { initHoverTooltips } from './tooltips.js';

export { UI_STRINGS };

/**
 * Zoom-aware probe handle hit testing radius in grid site units.
 * Guarantees at least a 48px touch target diameter (24px radius) at any zoom level (AGENTS.md §3).
 */
export function getProbeHitRadiusSites(pixelsPerSite: number): number {
  return Math.max(1.8, 24 / Math.max(1, pixelsPerSite));
}

/**
 * Computes the instantaneous effective PSU voltage across discovered electrodes.
 * If multiple electrodes exist (DC or AC mode), returns the potential difference V+ - V-.
 */
export function computeEffectivePSUVoltage(
  engine: Engine,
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

/**
 * Resolves the initial oscilloscope averaging window from the DOM `<select id="scope-avg-select">`
 * element value, falling back to 128 if absent, NaN, or non-positive.
 */
export function getInitialScopeAveragingWindow(
  doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
): number {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const select = targetDoc?.getElementById('scope-avg-select') as HTMLSelectElement | null;
  const parsed = select?.value ? parseInt(select.value, 10) : 128;
  return !isNaN(parsed) && parsed > 0 ? parsed : 128;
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
  paintMode: 'pen' | 'box' = 'pen';
  layers: LayerVisibility;
  probes: Probe[];
  predictionChoice: number | null;
  predictionRevealed: boolean;
  unlockAllControls: boolean;
  sceneDirtyForRebuild: boolean;
  sceneVersion: number = 0;
  voltageKernelRadius: number = 3;
  voltageMapMode: 'potential' | 'rho' = 'potential';
  activeElectrodeId: number | null = null;
  engine: Engine;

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
    this.activeElectrodeId = null;
    this.engine = this.buildEngine();
  }

  loadPreset(presetId: string): void {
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
    this.probes = this.preset.defaultProbes.map((p) => ({ ...p }));
    this.sceneVersion++;
    this.buildEngine();

    if (!this.unlockAllControls && this.preset.uiProfile.visibleBrushes.length > 0) {
      if (!this.preset.uiProfile.visibleBrushes.includes(this.selectedBrush)) {
        this.selectedBrush = this.preset.uiProfile.visibleBrushes[0];
      }
    }
  }

  reset(): void {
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
    this.probes = this.preset.defaultProbes.map((p) => ({ ...p }));
    this.sceneVersion++;
    this.buildEngine();
  }

  clearScene(): void {
    this.history.pushCurrent(this.scene);
    this.scene.materials.fill(MaterialCode.Vacuum);
    this.scene.electrodes = [];
    this.sceneDirtyForRebuild = true;
    this.sceneVersion++;
  }

  beginStroke(): void {
    if (!this.strokeSnapshot) {
      this.strokeSnapshot = this.history.createSnapshot(this.scene);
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

  canUndo(): boolean {
    return this.history.canUndo();
  }

  canRedo(): boolean {
    return this.history.canRedo();
  }

  undo(): boolean {
    const ok = this.history.undo(this.scene);
    if (ok) {
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
      discoverElectrodes(this.scene);
    }
    return ok;
  }

  redo(): boolean {
    const ok = this.history.redo(this.scene);
    if (ok) {
      this.running = false;
      this.sceneDirtyForRebuild = true;
      this.sceneVersion++;
      discoverElectrodes(this.scene);
    }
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
    this.engine.setSource(this.scene.source.voltage, this.scene.source.on);
    this.sceneVersion++;
  }

  setGateVoltage(volts: number): void {
    this.lastGateVoltage = volts;
    this.engine.setGateVoltage(volts);
  }

  getGateVoltage(): number {
    return this.engine.getGateVoltage();
  }

  hasInsulatedGate(): boolean {
    return this.engine.hasInsulatedGate();
  }

  setSwitchOpen(open: boolean): void {
    this.scene.switchOpen = open;
    this.engine.setSwitchOpen(open);
  }

  /**
   * Pause-to-edit rule (Spec §5.1 / Review Focus 3):
   * Clicking an existing PSU electrode when not eraser opens its configuration popover without pausing.
   * Tapping a switch site while running toggles switchOpen without pausing or marking scene dirty.
   * Otherwise delegates to paint stroke, which pauses and marks scene dirty if modified.
   */
  onSiteInteract(siteI: number, siteJ: number): 'switch-toggled' | 'electrode-selected' | 'painted' | 'noop' {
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

    // Tapping a switch site while running toggles switchOpen without pausing or marking scene dirty
    if (this.running && hitTestSwitch(this.scene, siteI, siteJ)) {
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
        if (!this.engine?.pump?.electrodes.find((e) => e.config.id === cfg.id)?.isInsulatedGate) {
          cfg.dcVoltage = Object.is(-cfg.dcVoltage, -0) ? 0 : -cfg.dcVoltage;
          if (cfg.mode === 'ac') {
            cfg.phase = ((cfg.phase ?? 0) + Math.PI) % (2 * Math.PI);
          }
        }
      }
      this.engine.refreshElectrodes();
      this.history.pushSnapshot(snap);
      this.sceneVersion++;
    }
    return swapped;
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
    return changed;
  }

  paintBox(i0: number, j0: number, i1: number, j1: number): boolean {
    return this.onPaintBox(i0, j0, i1, j1);
  }

  buildEngine(): Engine {
    this.engine = new Engine(this.scene, this.world);
    const gateVoltage =
      this.lastGateVoltage !== undefined ? this.lastGateVoltage : this.preset.defaultGateVoltage;
    if (gateVoltage !== undefined) {
      this.engine.setGateVoltage(gateVoltage);
    }
    return this.engine;
  }

  toSerializedState(): SerializedExperimentState {
    const state: SerializedExperimentState = {
      v: 1,
      presetId: this.preset.id,
      scene: serializeScene(this.scene),
      layers: packLayerFlags(this.layers),
      probes: this.probes.map((p) => ({ ...p })),
      unlockAll: this.unlockAllControls,
    };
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
        ...(p.allowProbes !== undefined ? { showProbes: p.allowProbes } : {}),
        ...(p.visibleBrushes !== undefined ? { allowedBrushes: p.visibleBrushes } : {}),
        ...(p.visibleLayers !== undefined ? { allowedLayers: p.visibleLayers } : {}),
      };
    }
    if (this.worldOverrides !== undefined) {
      state.worldOverrides = { ...this.worldOverrides };
    }
    if (this.lastGateVoltage !== undefined) {
      state.defaultGateVoltage = this.lastGateVoltage;
    }
    return state;
  }

  toShareHash(): string {
    return encodeExperimentHash(this.toSerializedState());
  }

  static fromSerializedState(state: SerializedExperimentState): SimulationSession {
    const session = new SimulationSession(state.presetId);
    session.scene = deserializeScene(state.scene);
    session.sceneVersion++;
    session.layers = unpackLayerFlags(state.layers);
    session.probes = state.probes.map((p) => ({ ...p }));
    session.unlockAllControls = state.unlockAll ?? false;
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
        ...(p.showProbes !== undefined ? { allowProbes: p.showProbes } : {}),
        ...(p.allowedBrushes !== undefined
          ? { visibleBrushes: p.allowedBrushes as BrushTool[] }
          : {}),
        ...(p.allowedLayers !== undefined
          ? { visibleLayers: p.allowedLayers as Array<keyof LayerVisibility> }
          : {}),
      };
    }
    if (state.worldOverrides !== undefined) {
      session.world = { ...session.world, ...state.worldOverrides };
      session.worldOverrides = { ...state.worldOverrides };
      if (
        session.world.coreRadius > 0.3001 &&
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
    session.buildEngine();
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

export const SETTING_KEY_TO_ID: Record<string, string> = {
  c: 'setting-c',
  heatExchangeRate: 'setting-heat',
  fermiPressure: 'setting-fermi',
  dx: 'setting-dx',
  dt: 'setting-dt',
  coreRepulsion: 'setting-repulsion',
  relaxCoupling: 'setting-coupling',
};

export const CANONICAL_WORLD_SETTINGS_DEFAULTS = {
  c: 10,
  heatExchangeRate: 0.01,
  fermiPressure: 0,
  dx: 0.5,
  dt: 0.025,
  coreRepulsion: 0.45,
  relaxCoupling: DEFAULT_RELAX_COUPLING,
} as const;

/**
 * Applies a partial configuration patch to an electrode, synchronizes CPU/GPU potential,
 * recalculates effective PSU voltage across terminals, updates UI controls, and saves state.
 */
export function applyElectrodeConfigPatch(
  session: SimulationSession,
  cpuEngine: Engine,
  gpuEngine: WebGPUEngine | undefined,
  id: number,
  patch: Partial<ElectrodeConfig>,
  domRefs?: {
    voltageVal?: HTMLElement | { textContent: string | null } | null;
    voltageSlider?: HTMLInputElement | { value: string } | null;
    updateUI?: () => void;
  },
): number {
  session.updateElectrodeConfig(id, patch);
  cpuEngine.pump.syncFromScene(session.scene);
  const voltages = cpuEngine.pump.computeVoltages(
    cpuEngine.time,
    session.scene.source.on,
  );
  cpuEngine.grid.setElectrodes(
    cpuEngine.pump.electrodeIdOfSite,
    voltages,
  );
  relaxDirichletPhi(cpuEngine.grid, 16, true, cpuEngine.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);
  gpuEngine?.uploadPhi(cpuEngine.grid.phi);

  const effectiveV = computeEffectivePSUVoltage(
    cpuEngine,
    session.scene.source.voltage,
  );
  session.scene.source.voltage = effectiveV;
  if (domRefs?.voltageVal) {
    domRefs.voltageVal.textContent = `${effectiveV.toFixed(1)} V`;
  }
  if (domRefs?.voltageSlider) {
    domRefs.voltageSlider.value = effectiveV.toString();
  }

  gpuEngine?.setSource(effectiveV, session.scene.source.on);
  gpuEngine?.updatePumpContacts?.(cpuEngine.pump);

  saveStorageState(session.toSerializedState());
  domRefs?.updateUI?.();
  return effectiveV;
}

/**
 * Application controller managing browser DOM bindings, UI profile progressive disclosure,
 * and dual CPU/GPU simulation engine synchronization.
 */
export class BrowserApp {
  session: SimulationSession;
  gpuEngine?: WebGPUEngine;
  rebuildEnginesFn?: (fitCamera?: boolean) => Promise<void>;
  syncWorldParamsFn?: (world: WorldSettings) => void;
  updateUIFn?: () => void;

  constructor(
    session: SimulationSession,
    gpuEngine?: WebGPUEngine,
    rebuildEnginesFn?: (fitCamera?: boolean) => Promise<void>,
    syncWorldParamsFn?: (world: WorldSettings) => void,
    updateUIFn?: () => void,
  ) {
    this.session = session;
    this.gpuEngine = gpuEngine;
    this.rebuildEnginesFn = rebuildEnginesFn;
    this.syncWorldParamsFn = syncWorldParamsFn;
    this.updateUIFn = updateUIFn;
  }

  async undo(): Promise<boolean> {
    const ok = this.session.undo();
    if (ok) {
      await this.rebuildEngines(false);
      this.updateUI();
    }
    return ok;
  }

  async redo(): Promise<boolean> {
    const ok = this.session.redo();
    if (ok) {
      await this.rebuildEngines(false);
      this.updateUI();
    }
    return ok;
  }

  updateUI(doc?: Document | { getElementById(id: string): unknown } | null): void {
    if (this.updateUIFn) {
      this.updateUIFn();
    }
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const btnUndo = targetDoc.getElementById('btn-undo') as HTMLButtonElement | null;
    const btnRedo = targetDoc.getElementById('btn-redo') as HTMLButtonElement | null;
    if (btnUndo) {
      btnUndo.disabled = !this.session.canUndo();
    }
    if (btnRedo) {
      btnRedo.disabled = !this.session.canRedo();
    }
  }

  syncWorldParams(world: WorldSettings): void {
    if (this.syncWorldParamsFn) {
      this.syncWorldParamsFn(world);
    } else {
      this.session.engine.syncWorldParams(world);
      this.gpuEngine?.setWorldParams(world);
    }
  }

  async rebuildEngines(fitCamera: boolean = false): Promise<void> {
    if (this.rebuildEnginesFn) {
      await this.rebuildEnginesFn(fitCamera);
    }
  }

  async syncCpuEngine(): Promise<void> {
    if (this.gpuEngine) {
      await this.gpuEngine.syncTo(this.session.engine);
    }
  }

  applyElectrodeConfigPatch(
    id: number,
    patch: Partial<ElectrodeConfig>,
    domRefs?: {
      voltageVal?: HTMLElement | { textContent: string | null } | null;
      voltageSlider?: HTMLInputElement | { value: string } | null;
    },
  ): number {
    return applyElectrodeConfigPatch(
      this.session,
      this.session.engine,
      this.gpuEngine,
      id,
      patch,
      {
        voltageVal: domRefs?.voltageVal,
        voltageSlider: domRefs?.voltageSlider,
        updateUI: () => this.updateUI(),
      },
    );
  }

  get unlockAllControls(): boolean {
    return this.session.unlockAllControls;
  }

  set unlockAllControls(unlock: boolean) {
    this.session.unlockAllControls = unlock;
  }

  applyUIProfile(
    profile: ExperimentUIProfile = this.session.getEffectiveUIProfile(),
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc =
      doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const showGate =
      Boolean(profile.showGateVoltageSlider) ||
      (this.unlockAllControls && this.session.hasInsulatedGate());
    const groupGate = targetDoc.getElementById('group-gate-voltage');
    if (groupGate) {
      groupGate.style.display = showGate ? 'block' : 'none';
      groupGate.hidden = !showGate;
    }
    const sliderGate = targetDoc.getElementById('slider-gate-voltage') as HTMLInputElement | null;
    const valGate = targetDoc.getElementById('val-gate-voltage');
    const vG = this.session.getGateVoltage();
    if (sliderGate) {
      sliderGate.value = vG.toString();
    }
    if (valGate) {
      valGate.textContent = `${vG.toFixed(1)} V`;
    }

    const groupVoltage = targetDoc.getElementById('group-voltage');
    if (groupVoltage) {
      const show = this.unlockAllControls || profile.showVoltageSlider;
      groupVoltage.style.display = show ? 'block' : 'none';
    }

    const groupTemp = targetDoc.getElementById('group-temp');
    if (groupTemp) {
      const show = this.unlockAllControls || profile.showTemperatureSlider;
      groupTemp.style.display = show ? 'block' : 'none';
    }

    const groupSwitch = targetDoc.getElementById('group-switch');
    if (groupSwitch) {
      const show = this.unlockAllControls || profile.showSwitchToggle;
      groupSwitch.style.display = show ? 'block' : 'none';
    }

    const cardProbes = targetDoc.getElementById('card-probes');
    if (cardProbes) {
      const show = this.unlockAllControls || profile.allowProbes;
      cardProbes.style.display = show ? 'block' : 'none';
    }

    const btnEditLesson = targetDoc.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
    if (btnEditLesson) {
      btnEditLesson.hidden = !this.unlockAllControls;
    }

    this.syncPaintModeUI(targetDoc);
  }

  setPaintMode(
    mode: 'pen' | 'box',
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    this.session.paintMode = mode;
    this.syncPaintModeUI(doc);
  }

  syncPaintModeUI(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const btnPen = targetDoc.getElementById('btn-paint-pen') as HTMLButtonElement | null;
    const btnBox = targetDoc.getElementById('btn-paint-box') as HTMLButtonElement | null;
    if (btnPen) {
      btnPen.classList.toggle('active', this.session.paintMode === 'pen');
      btnPen.setAttribute('aria-pressed', this.session.paintMode === 'pen' ? 'true' : 'false');
    }
    if (btnBox) {
      btnBox.classList.toggle('active', this.session.paintMode === 'box');
      btnBox.setAttribute('aria-pressed', this.session.paintMode === 'box' ? 'true' : 'false');
    }
  }

  populateAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;

    const titleInput = targetDoc.getElementById('author-title') as HTMLInputElement | null;
    if (titleInput) {
      titleInput.value = this.session.getEffectiveTitle();
    }

    const guidanceInput = targetDoc.getElementById('author-guidance') as HTMLTextAreaElement | null;
    if (guidanceInput) {
      guidanceInput.value = this.session.getEffectiveGuidance();
    }

    const pred = this.session.getEffectivePrediction();
    const predEnabledInput = targetDoc.getElementById('author-prediction-enabled') as HTMLInputElement | null;
    if (predEnabledInput) {
      predEnabledInput.checked = Boolean(pred);
    }

    const predPromptInput = targetDoc.getElementById('author-prediction-prompt') as HTMLInputElement | null;
    if (predPromptInput) {
      predPromptInput.value = pred ? pred.prompt : '';
    }

    const opt0Input = targetDoc.getElementById('author-opt-0') as HTMLInputElement | null;
    if (opt0Input) {
      opt0Input.value = pred?.options[0] ?? '';
    }

    const opt1Input = targetDoc.getElementById('author-opt-1') as HTMLInputElement | null;
    if (opt1Input) {
      opt1Input.value = pred?.options[1] ?? '';
    }

    const opt2Input = targetDoc.getElementById('author-opt-2') as HTMLInputElement | null;
    if (opt2Input) {
      opt2Input.value = pred?.options[2] ?? '';
    }

    const correctIdxSelect = targetDoc.getElementById('author-correct-idx') as HTMLSelectElement | null;
    if (correctIdxSelect) {
      correctIdxSelect.value = pred ? String(pred.correctIndex) : '0';
    }

    const explanationInput = targetDoc.getElementById('author-prediction-explanation') as HTMLTextAreaElement | null;
    if (explanationInput) {
      explanationInput.value = pred ? pred.explanation : '';
    }

    const profile = this.session.getEffectiveUIProfile();
    const showVoltageInput = targetDoc.getElementById('author-show-voltage') as HTMLInputElement | null;
    if (showVoltageInput) {
      showVoltageInput.checked = Boolean(profile.showVoltageSlider);
    }

    const showGateVoltageInput = targetDoc.getElementById('author-show-gate-voltage') as HTMLInputElement | null;
    if (showGateVoltageInput) {
      showGateVoltageInput.checked = Boolean(profile.showGateVoltageSlider);
    }

    const showTempInput = targetDoc.getElementById('author-show-temp') as HTMLInputElement | null;
    if (showTempInput) {
      showTempInput.checked = Boolean(profile.showTemperatureSlider);
    }

    const showSwitchInput = targetDoc.getElementById('author-show-switch') as HTMLInputElement | null;
    if (showSwitchInput) {
      showSwitchInput.checked = Boolean(profile.showSwitchToggle);
    }

    const showProbesInput = targetDoc.getElementById('author-show-probes') as HTMLInputElement | null;
    if (showProbesInput) {
      showProbesInput.checked = Boolean(profile.allowProbes);
    }

    const dialog = targetDoc.getElementById('dialog-author-lesson') as HTMLDialogElement | null;
    if (dialog) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
        dialog.style.display = 'block';
      }
    }
  }

  applyAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;

    const titleInput = targetDoc.getElementById('author-title') as HTMLInputElement | null;
    const guidanceInput = targetDoc.getElementById('author-guidance') as HTMLTextAreaElement | null;
    const predEnabledInput = targetDoc.getElementById('author-prediction-enabled') as HTMLInputElement | null;
    const predPromptInput = targetDoc.getElementById('author-prediction-prompt') as HTMLInputElement | null;
    const opt0Input = targetDoc.getElementById('author-opt-0') as HTMLInputElement | null;
    const opt1Input = targetDoc.getElementById('author-opt-1') as HTMLInputElement | null;
    const opt2Input = targetDoc.getElementById('author-opt-2') as HTMLInputElement | null;
    const correctIdxSelect = targetDoc.getElementById('author-correct-idx') as HTMLSelectElement | null;
    const explanationInput = targetDoc.getElementById('author-prediction-explanation') as HTMLTextAreaElement | null;

    const showVoltageInput = targetDoc.getElementById('author-show-voltage') as HTMLInputElement | null;
    const showGateVoltageInput = targetDoc.getElementById('author-show-gate-voltage') as HTMLInputElement | null;
    const showTempInput = targetDoc.getElementById('author-show-temp') as HTMLInputElement | null;
    const showSwitchInput = targetDoc.getElementById('author-show-switch') as HTMLInputElement | null;
    const showProbesInput = targetDoc.getElementById('author-show-probes') as HTMLInputElement | null;

    const title = titleInput ? titleInput.value.trim() : undefined;
    const guidance = guidanceInput ? guidanceInput.value.trim() : undefined;

    let prediction: PredictionQuestion | null | undefined = undefined;
    if (predEnabledInput) {
      if (predEnabledInput.checked) {
        const prompt = predPromptInput?.value.trim() || 'What do you predict will happen?';
        const opt0 = opt0Input?.value.trim() || 'Option 1';
        const opt1 = opt1Input?.value.trim() || 'Option 2';
        const opt2 = opt2Input?.value.trim() || '';
        const options = opt2 ? [opt0, opt1, opt2] : [opt0, opt1];
        const rawIdx = correctIdxSelect ? parseInt(correctIdxSelect.value, 10) : 0;
        const correctIndex =
          Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < options.length ? rawIdx : 0;
        const explanation = explanationInput?.value.trim() || '';
        prediction = { prompt, options, correctIndex, explanation };
      } else {
        prediction = null;
      }
    }

    const uiProfile: Partial<ExperimentUIProfile> = {
      ...this.session.customUIProfile,
      ...(showVoltageInput ? { showVoltageSlider: showVoltageInput.checked } : {}),
      ...(showGateVoltageInput ? { showGateVoltageSlider: showGateVoltageInput.checked } : {}),
      ...(showTempInput ? { showTemperatureSlider: showTempInput.checked } : {}),
      ...(showSwitchInput ? { showSwitchToggle: showSwitchInput.checked } : {}),
      ...(showProbesInput ? { allowProbes: showProbesInput.checked } : {}),
    };

    this.session.setCustomLessonMetadata({
      title,
      guidance,
      prediction,
      uiProfile,
    });

    this.closeAuthoringModal(targetDoc);
    this.applyUIProfile(undefined, targetDoc);

    const guidanceText = targetDoc.getElementById('guidance-text');
    if (guidanceText) {
      guidanceText.textContent = this.session.getEffectiveGuidance();
    }
  }

  closeAuthoringModal(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const dialog = targetDoc.getElementById('dialog-author-lesson') as HTMLDialogElement | null;
    if (dialog) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
        dialog.style.display = 'none';
      }
    }
  }

  resetWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
    settingKey?: keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;

    if (settingKey) {
      const inputId = SETTING_KEY_TO_ID[settingKey];
      if (inputId) {
        const input = targetDoc.getElementById(inputId) as HTMLInputElement | null;
        if (input) {
          input.value = CANONICAL_WORLD_SETTINGS_DEFAULTS[settingKey].toString();
        }
      }
    } else {
      for (const [key, id] of Object.entries(SETTING_KEY_TO_ID)) {
        const input = targetDoc.getElementById(id) as HTMLInputElement | null;
        if (input) {
          const val = CANONICAL_WORLD_SETTINGS_DEFAULTS[key as keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS];
          input.value = val.toString();
        }
      }
    }

    this.updateWorldSettingsLiveStatus(targetDoc);
  }

  populateWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;

    const settingC = targetDoc.getElementById('setting-c') as HTMLInputElement | null;
    if (settingC) {
      settingC.value = this.session.world.c.toString();
    }
    const settingHeat = targetDoc.getElementById('setting-heat') as HTMLInputElement | null;
    if (settingHeat) {
      settingHeat.value = this.session.world.heatExchangeRate.toString();
    }
    const settingFermi = targetDoc.getElementById('setting-fermi') as HTMLInputElement | null;
    if (settingFermi) {
      settingFermi.value = (this.session.world.fermiPressure ?? 0).toString();
    }
    const settingDx = targetDoc.getElementById('setting-dx') as HTMLInputElement | null;
    if (settingDx) {
      settingDx.value = this.session.world.dx.toString();
    }
    const settingDt = targetDoc.getElementById('setting-dt') as HTMLInputElement | null;
    if (settingDt) {
      settingDt.value = this.session.world.dt.toString();
    }
    const settingRepulsion = targetDoc.getElementById('setting-repulsion') as HTMLInputElement | null;
    if (settingRepulsion) {
      settingRepulsion.value = this.session.world.coreRepulsion.toString();
    }
    const settingCoupling = targetDoc.getElementById('setting-coupling') as HTMLInputElement | null;
    if (settingCoupling) {
      settingCoupling.value = (this.session.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING).toString();
    }

    const dialog = targetDoc.getElementById('dialog-world-settings') as HTMLDialogElement | null;
    if (dialog) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
        dialog.style.display = 'block';
      }
    }
    this.updateWorldSettingsLiveStatus(targetDoc);
  }

  updateWorldSettingsLiveStatus(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): StabilityReport {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);

    let settingC: HTMLInputElement | { value: string } | null = null;
    let settingHeat: HTMLInputElement | { value: string } | null = null;
    let settingFermi: HTMLInputElement | { value: string } | null = null;
    let settingDx: HTMLInputElement | { value: string } | null = null;
    let settingDt: HTMLInputElement | { value: string } | null = null;
    let settingRepulsion: HTMLInputElement | { value: string } | null = null;
    let settingCoupling: HTMLInputElement | { value: string } | null = null;

    if (targetDoc) {
      settingC = targetDoc.getElementById('setting-c') as (HTMLInputElement | { value: string }) | null;
      settingHeat = targetDoc.getElementById('setting-heat') as (HTMLInputElement | { value: string }) | null;
      settingFermi = targetDoc.getElementById('setting-fermi') as (HTMLInputElement | { value: string }) | null;
      settingDx = targetDoc.getElementById('setting-dx') as (HTMLInputElement | { value: string }) | null;
      settingDt = targetDoc.getElementById('setting-dt') as (HTMLInputElement | { value: string }) | null;
      settingRepulsion = targetDoc.getElementById('setting-repulsion') as (HTMLInputElement | { value: string }) | null;
      settingCoupling = targetDoc.getElementById('setting-coupling') as (HTMLInputElement | { value: string }) | null;
    }

    const parsedC = settingC && settingC.value && settingC.value.trim() !== '' ? parseFloat(settingC.value) : this.session.world.c;
    const parsedHeat = settingHeat && settingHeat.value && settingHeat.value.trim() !== '' ? parseFloat(settingHeat.value) : this.session.world.heatExchangeRate;
    const parsedFermi = settingFermi && settingFermi.value && settingFermi.value.trim() !== '' ? parseFloat(settingFermi.value) : (this.session.world.fermiPressure ?? 0);
    const parsedDx = settingDx && settingDx.value && settingDx.value.trim() !== '' ? parseFloat(settingDx.value) : this.session.world.dx;
    const parsedDt = settingDt && settingDt.value && settingDt.value.trim() !== '' ? parseFloat(settingDt.value) : this.session.world.dt;
    const parsedRepulsion = settingRepulsion && settingRepulsion.value && settingRepulsion.value.trim() !== '' ? parseFloat(settingRepulsion.value) : this.session.world.coreRepulsion;
    const parsedCoupling = settingCoupling && settingCoupling.value && settingCoupling.value.trim() !== '' ? parseFloat(settingCoupling.value) : (this.session.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);

    const testWorld: WorldSettings = {
      ...this.session.world,
      c: Number.isFinite(parsedC) ? parsedC : this.session.world.c,
      heatExchangeRate: Number.isFinite(parsedHeat) ? parsedHeat : this.session.world.heatExchangeRate,
      fermiPressure: Number.isFinite(parsedFermi) ? parsedFermi : (this.session.world.fermiPressure ?? 0),
      dx: Number.isFinite(parsedDx) ? parsedDx : this.session.world.dx,
      dt: Number.isFinite(parsedDt) ? parsedDt : this.session.world.dt,
      coreRepulsion: Number.isFinite(parsedRepulsion) ? parsedRepulsion : this.session.world.coreRepulsion,
      relaxCoupling: Number.isFinite(parsedCoupling) ? parsedCoupling : (this.session.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING),
    };

    const baseReport = checkStability(testWorld, 1.0);
    const warnings = [...baseReport.warnings];
    if (testWorld.relaxCoupling !== undefined && testWorld.relaxCoupling > 0.05) {
      warnings.push('Faraday induction warning: relaxCoupling > 0.05 attenuates inductive back-EMF');
    }

    const report: StabilityReport = {
      ...baseReport,
      warnings,
    };

    if (targetDoc) {
      const metricCourant = targetDoc.getElementById('metric-courant') as HTMLElement | { textContent: string } | null;
      if (metricCourant) {
        metricCourant.textContent = report.courant.toFixed(3);
      }
      const metricDebye = targetDoc.getElementById('metric-debye') as HTMLElement | { textContent: string } | null;
      if (metricDebye) {
        metricDebye.textContent = Number.isFinite(report.debyeRatio) ? report.debyeRatio.toFixed(3) : '∞';
      }
      const metricPlasma = targetDoc.getElementById('metric-plasma') as HTMLElement | { textContent: string } | null;
      if (metricPlasma) {
        metricPlasma.textContent = report.plasma.toFixed(3);
      }
      const metricCfl = targetDoc.getElementById('metric-cfl') as HTMLElement | { textContent: string } | null;
      if (metricCfl) {
        metricCfl.textContent = report.particleCfl.toFixed(3);
      }

      const statusBanner = targetDoc.getElementById('world-settings-live-status') as
        | (HTMLElement & { className?: string; textContent?: string })
        | ({ className?: string; textContent?: string })
        | null;

      if (statusBanner) {
        const bannerClass = !report.ok
          ? 'status-violation'
          : report.warnings.length > 0
            ? 'status-warning'
            : 'status-stable';

        if ('classList' in statusBanner && statusBanner.classList && typeof statusBanner.classList.add === 'function') {
          statusBanner.classList.remove('status-stable', 'status-warning', 'status-violation');
          statusBanner.classList.add(bannerClass);
        } else {
          statusBanner.className = bannerClass;
        }

        const statusMessage = !report.ok
          ? `Numerical stability violation: ${report.violations.join('; ')}`
          : report.warnings.length > 0
            ? `Stability warning: ${report.warnings.join('; ')}`
            : '● Numerical Stability: Nominal';

        const docWithQuery = targetDoc as { querySelector?: (sel: string) => unknown };
        const indicator = typeof docWithQuery.querySelector === 'function'
          ? (docWithQuery.querySelector('#world-settings-live-status .status-indicator') as HTMLElement | null)
          : null;

        if (indicator) {
          indicator.textContent = statusMessage;
        } else {
          statusBanner.textContent = statusMessage;
        }
      }
    }

    return report;
  }

  closeWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const dialog = targetDoc.getElementById('dialog-world-settings') as HTMLDialogElement | null;
    if (dialog) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
        dialog.style.display = 'none';
      }
    }
  }

  async applyWorldSettingsModal(
    doc?: Document | { getElementById(id: string): unknown } | null,
  ): Promise<boolean> {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return false;

    const settingC = targetDoc.getElementById('setting-c') as HTMLInputElement | null;
    const settingHeat = targetDoc.getElementById('setting-heat') as HTMLInputElement | null;
    const settingFermi = targetDoc.getElementById('setting-fermi') as HTMLInputElement | null;
    const settingDx = targetDoc.getElementById('setting-dx') as HTMLInputElement | null;
    const settingDt = targetDoc.getElementById('setting-dt') as HTMLInputElement | null;
    const settingRepulsion = targetDoc.getElementById('setting-repulsion') as HTMLInputElement | null;
    const settingCoupling = targetDoc.getElementById('setting-coupling') as HTMLInputElement | null;

    const parsedC = settingC && settingC.value.trim() !== '' ? parseFloat(settingC.value) : this.session.world.c;
    const parsedHeat = settingHeat && settingHeat.value.trim() !== '' ? parseFloat(settingHeat.value) : this.session.world.heatExchangeRate;
    const parsedFermi = settingFermi && settingFermi.value.trim() !== '' ? parseFloat(settingFermi.value) : (this.session.world.fermiPressure ?? 0);
    const parsedDx = settingDx && settingDx.value.trim() !== '' ? parseFloat(settingDx.value) : this.session.world.dx;
    const parsedDt = settingDt && settingDt.value.trim() !== '' ? parseFloat(settingDt.value) : this.session.world.dt;
    const parsedRepulsion = settingRepulsion && settingRepulsion.value.trim() !== '' ? parseFloat(settingRepulsion.value) : this.session.world.coreRepulsion;
    const parsedCoupling = settingCoupling && settingCoupling.value.trim() !== '' ? parseFloat(settingCoupling.value) : (this.session.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);

    const testWorld: WorldSettings = {
      ...this.session.world,
      c: Number.isFinite(parsedC) ? parsedC : this.session.world.c,
      heatExchangeRate: Number.isFinite(parsedHeat) ? parsedHeat : this.session.world.heatExchangeRate,
      fermiPressure: Number.isFinite(parsedFermi) ? parsedFermi : (this.session.world.fermiPressure ?? 0),
      dx: Number.isFinite(parsedDx) ? parsedDx : this.session.world.dx,
      dt: Number.isFinite(parsedDt) ? parsedDt : this.session.world.dt,
      coreRepulsion: Number.isFinite(parsedRepulsion) ? parsedRepulsion : this.session.world.coreRepulsion,
      relaxCoupling: Number.isFinite(parsedCoupling) ? parsedCoupling : (this.session.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING),
    };

    const report = checkStability(testWorld, 1.0);
    if (!report.ok) {
      const msg = 'Numerical stability violated:\n' + report.violations.join('\n');
      const alertFn =
        typeof alert === 'function'
          ? alert
          : typeof window !== 'undefined' && typeof window.alert === 'function'
            ? window.alert
            : undefined;
      if (alertFn) {
        alertFn(msg);
      }
      return false;
    }

    const dxChanged = testWorld.dx !== this.session.world.dx;

    this.session.world.c = testWorld.c;
    this.session.world.heatExchangeRate = testWorld.heatExchangeRate;
    this.session.world.fermiPressure = testWorld.fermiPressure;
    this.session.world.dx = testWorld.dx;
    this.session.world.dt = testWorld.dt;
    this.session.world.coreRepulsion = testWorld.coreRepulsion;
    this.session.world.relaxCoupling = testWorld.relaxCoupling;
    this.session.worldOverrides = {
      ...(this.session.worldOverrides ?? {}),
      c: testWorld.c,
      heatExchangeRate: testWorld.heatExchangeRate,
      fermiPressure: testWorld.fermiPressure,
      dx: testWorld.dx,
      dt: testWorld.dt,
      coreRepulsion: testWorld.coreRepulsion,
      relaxCoupling: testWorld.relaxCoupling,
    };

    if (dxChanged) {
      await this.rebuildEngines(false);
    } else {
      this.syncWorldParams(testWorld);
    }
    this.closeWorldSettingsModal(targetDoc);
    return true;
  }
}

/**
 * Initializes the browser DOM UI, binds WebGPU canvas, oscilloscope, pointer events, and modals.
 */
export async function initApp(): Promise<void> {
  initHoverTooltips(document);
  const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement | null;
  const overlayCanvas = document.getElementById('overlay-canvas') as HTMLCanvasElement | null;
  const scopeCanvas = document.getElementById('scope-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    return;
  }
  const overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;

  // Check URL hash for shared experiment or load from localStorage
  let session: SimulationSession;
  const urlHash = window.location.hash;
  if (urlHash.includes('#e=')) {
    try {
      session = SimulationSession.fromShareHash(urlHash);
    } catch {
      session = new SimulationSession('f2-field-before-flow');
    }
  } else {
    const saved = loadStorageState();
    if (saved) {
      try {
        session = SimulationSession.fromSerializedState(saved);
      } catch {
        session = new SimulationSession('f2-field-before-flow');
      }
    } else {
      session = new SimulationSession('f2-field-before-flow');
    }
  }

  // WebGPU availability check
  const fallbackEl = document.getElementById('webgpu-fallback');
  const renderWebGpuDiagnostic = (detailText: string) => {
    if (!fallbackEl) return;
    fallbackEl.style.display = 'flex';
    const msgEl = fallbackEl.querySelector('.fallback-msg');
    if (msgEl) msgEl.textContent = UI_STRINGS.webgpuUnavailable;
    const boxEl = fallbackEl.querySelector('.fallback-box');
    if (boxEl && !boxEl.querySelector('.fallback-diagnostic')) {
      const diagEl = document.createElement('div');
      diagEl.className = 'fallback-diagnostic';
      diagEl.style.marginTop = '16px';
      diagEl.style.paddingTop = '14px';
      diagEl.style.borderTop = '1px solid rgba(255,255,255,0.12)';
      diagEl.style.fontSize = '0.88rem';
      diagEl.style.color = '#E2E8F0';
      diagEl.style.textAlign = 'left';

      const p = document.createElement('p');
      p.style.marginBottom = '12px';
      p.textContent = detailText;
      diagEl.appendChild(p);

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        const portNum = parseInt(window.location.port || '8124', 10);
        const httpsPort = isNaN(portNum) ? 8125 : portNum + 1;
        const suffix = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        const localhostUrl = `http://localhost:${isNaN(portNum) ? 8124 : portNum}${suffix}`;
        const httpsUrl = `https://${window.location.hostname}:${httpsPort}${suffix}`;

        const btnRow = document.createElement('div');
        btnRow.style.display = 'flex';
        btnRow.style.flexWrap = 'wrap';
        btnRow.style.gap = '10px';
        btnRow.style.marginTop = '8px';

        const btnLocal = document.createElement('a');
        btnLocal.href = localhostUrl;
        btnLocal.textContent = `Open ${localhostUrl}`;
        btnLocal.style.display = 'inline-flex';
        btnLocal.style.alignItems = 'center';
        btnLocal.style.justifyContent = 'center';
        btnLocal.style.minHeight = '48px';
        btnLocal.style.padding = '0 16px';
        btnLocal.style.borderRadius = '8px';
        btnLocal.style.background = '#0284C7';
        btnLocal.style.color = '#FFFFFF';
        btnLocal.style.fontWeight = '600';
        btnLocal.style.textDecoration = 'none';

        const btnHttps = document.createElement('a');
        btnHttps.href = httpsUrl;
        btnHttps.textContent = `Open Secure LAN (${httpsUrl})`;
        btnHttps.style.display = 'inline-flex';
        btnHttps.style.alignItems = 'center';
        btnHttps.style.justifyContent = 'center';
        btnHttps.style.minHeight = '48px';
        btnHttps.style.padding = '0 16px';
        btnHttps.style.borderRadius = '8px';
        btnHttps.style.background = '#1C2640';
        btnHttps.style.border = '1px solid #38BDF8';
        btnHttps.style.color = '#38BDF8';
        btnHttps.style.fontWeight = '600';
        btnHttps.style.textDecoration = 'none';

        btnRow.appendChild(btnLocal);
        btnRow.appendChild(btnHttps);
        diagEl.appendChild(btnRow);
      }

      boxEl.appendChild(diagEl);
    }
  };

  if (!navigator.gpu) {
    const insecureHint =
      typeof window !== 'undefined' && window.isSecureContext === false
        ? `Insecure HTTP origin detected (${window.location.origin}). Chrome disables navigator.gpu on non-localhost HTTP IP addresses because WebGPU requires a Secure Context (HTTPS or localhost). Use one of the links below, or add ${window.location.origin} to chrome://flags/#unsafely-treat-insecure-origin-as-secure.`
        : 'navigator.gpu is undefined in this browser context. On Linux Chrome, check chrome://gpu and enable chrome://flags/#enable-unsafe-webgpu.';
    renderWebGpuDiagnostic(insecureHint);
    return;
  }

  let device: GPUDevice;
  try {
    device = await requestSimDevice(navigator.gpu);
  } catch (err) {
    renderWebGpuDiagnostic(
      `WebGPU adapter initialization failed (${err instanceof Error ? err.message : String(err)}). Check chrome://gpu to verify WebGPU hardware acceleration is active.`,
    );
    console.error(err);
    return;
  }

  // WebGPU canvas context setup
  const context = canvas.getContext('webgpu');
  if (!context) {
    if (fallbackEl) fallbackEl.style.display = 'flex';
    return;
  }
  const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format: canvasFormat,
    alphaMode: 'opaque',
  });

  // Setup ViewportCamera
  const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  const camera = new ViewportCamera(
    session.scene.width,
    session.scene.height,
    canvas.clientWidth || 800,
    canvas.clientHeight || 600,
    dpr,
  );

  function resizeCanvas() {
    const curDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const rect = canvas!.getBoundingClientRect();
    const w = Math.floor(rect.width || 800);
    const h = Math.floor(rect.height || 600);
    canvas!.width = Math.floor(w * curDpr);
    canvas!.height = Math.floor(h * curDpr);
    camera.setViewport(w, h, curDpr);

    if (overlayCanvas) {
      overlayCanvas.width = Math.floor(w * curDpr);
      overlayCanvas.height = Math.floor(h * curDpr);
    }

    if (scopeCanvas) {
      const scopeRect = scopeCanvas.getBoundingClientRect();
      scopeCanvas.width = Math.max(1, Math.floor((scopeRect.width || 800) * curDpr));
      scopeCanvas.height = Math.max(1, Math.floor((scopeRect.height || 110) * curDpr));
    }
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Create CPU Engine, WebGPUEngine, and CanvasRenderer
  let cpuEngine = session.buildEngine();
  let gpuEngine = await WebGPUEngine.create(device, cpuEngine);
  const renderer = await CanvasRenderer.create(gpuEngine.state, canvasFormat);

  // Oscilloscope state & controls: sync with DOM default
  const scopeAvgSelect = document.getElementById('scope-avg-select') as HTMLSelectElement | null;
  const scopeTimeDivSelect = document.getElementById('scope-timediv-select') as HTMLSelectElement | null;
  const btnToggleScope = document.getElementById('btn-toggle-scope') as HTMLButtonElement | null;
  const scopeDock = document.getElementById('scope-dock') as HTMLElement | null;
  const scopeHeader = document.getElementById('scope-header') as HTMLElement | null;

  let scopeAveragingWindow = scopeAvgSelect?.value ? parseInt(scopeAvgSelect.value, 10) : 128;
  if (isNaN(scopeAveragingWindow) || scopeAveragingWindow <= 0) {
    scopeAveragingWindow = 128;
  }
  let scopeTimePerDiv = 1.0;

  // Oscilloscope ring buffers per probe
  const probeManager = new ProbeManager(scopeAveragingWindow);
  const probeRings = probeManager.rings;
  const latestProbeValues = probeManager.latestValues;
  const probeColors = ['#38BDF8', '#F43F5E', '#10B981', '#F59E0B', '#A855F7', '#EC4899'];
  let simTime = 0;

  function syncGpuProbes() {
    if (gpuEngine) {
      gpuEngine.updateProbes(session.probes);
    }
  }

  function getProbeRing(probeId: string): TimeSeriesRing {
    return probeManager.getRing(probeId);
  }

  function refreshProbeValues(diag?: DecodedDiagnostics | null) {
    const d = diag ?? (gpuEngine ? gpuEngine.pollDiagnostics() : null);
    probeManager.refresh(session.probes, cpuEngine, d);
  }
  refreshProbeValues();

  async function rebuildEngines(fitCamera: boolean = false) {
    if (gpuEngine) {
      gpuEngine.destroy();
    }
    probeRings.clear();
    probeManager.clear();
    simTime = 0;
    cpuEngine = session.buildEngine();
    gpuEngine = await WebGPUEngine.create(device, cpuEngine);
    renderer.rebindState(gpuEngine.state);
    syncGpuProbes();
    if (fitCamera) {
      camera.fitToScene(session.scene.width, session.scene.height);
    }
    browserApp.gpuEngine = gpuEngine;
    browserApp.session = session;
    session.sceneDirtyForRebuild = false;
    refreshProbeValues();
    updateUI();
  }

  // Synchronize GPU uniforms and CPU engine for live controls without rebuilding
  function syncGpuParams() {
    gpuEngine.setSource(session.scene.source.voltage, session.scene.source.on);
    gpuEngine.setSwitchOpen(session.scene.switchOpen);
    gpuEngine.setSurroundingsTemperature(session.world.surroundingsTemperature);

    cpuEngine.setSource(session.scene.source.voltage, session.scene.source.on);
    cpuEngine.setSwitchOpen(session.scene.switchOpen);
    cpuEngine.setSurroundingsTemperature(session.world.surroundingsTemperature);
    gpuEngine.uploadPhi(cpuEngine.grid.phi);
    gpuEngine.updatePumpContacts(cpuEngine.pump);
  }

  function syncWorldParams(world: WorldSettings) {
    cpuEngine.syncWorldParams(world);
    if (gpuEngine) {
      gpuEngine.setWorldParams(world);
    }
  }

  // DOM element references
  const browserApp = new BrowserApp(session, gpuEngine, rebuildEngines, syncWorldParams);
  const playBtn = document.getElementById('btn-play') as HTMLButtonElement | null;
  const stepBtn = document.getElementById('btn-step') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('btn-reset') as HTMLButtonElement | null;
  const speedSelect = document.getElementById('speed-select') as HTMLSelectElement | null;
  const experimentSelect = document.getElementById('experiment-select') as HTMLSelectElement | null;
  const teacherToggleBtn = document.getElementById('btn-teacher-toggle') as HTMLButtonElement | null;
  const whyWorldBtn = document.getElementById('btn-why-world') as HTMLButtonElement | null;
  const shareBtn = document.getElementById('btn-share') as HTMLButtonElement | null;
  const saveJsonBtn = document.getElementById('btn-save-json') as HTMLButtonElement | null;
  const loadJsonBtn = document.getElementById('btn-load-json') as HTMLButtonElement | null;
  const fileLoadInput = document.getElementById('file-load-json') as HTMLInputElement | null;
  const fitCameraBtn = document.getElementById('btn-fit-camera') as HTMLButtonElement | null;

  // Sliders and parameter inputs
  const voltageSlider = document.getElementById('slider-voltage') as HTMLInputElement | null;
  const voltageVal = document.getElementById('val-voltage');
  const gateVoltageSlider = document.getElementById('slider-gate-voltage') as HTMLInputElement | null;
  const gateVoltageVal = document.getElementById('val-gate-voltage');
  const tempSlider = document.getElementById('slider-temp') as HTMLInputElement | null;
  const tempVal = document.getElementById('val-temp');
  const switchBtn = document.getElementById('btn-switch') as HTMLButtonElement | null;
  const switchToggle = document.getElementById('toggle-switch') as HTMLInputElement | null;
  const sourceToggle = document.getElementById('toggle-source') as HTMLInputElement | null;

  // Containers for progressive disclosure
  const voltageGroup = document.getElementById('group-voltage');
  const tempGroup = document.getElementById('group-temp');
  const switchGroup = document.getElementById('group-switch');
  const worldSettingsGroup = document.getElementById('group-world-settings');
  const probesCard = document.getElementById('card-probes');
  const brushesCard = document.getElementById('card-brushes');

  // Prediction & Guidance elements
  const guidanceBanner = document.getElementById('guidance-banner');
  const btnToggleGuidance = document.getElementById('btn-toggle-guidance') as HTMLButtonElement | null;
  const guidanceToggleIcon = document.getElementById('guidance-toggle-icon');
  const predictionCard = document.getElementById('prediction-card');
  const predictionPrompt = document.getElementById('prediction-prompt');
  const predictionOptions = document.getElementById('prediction-options');
  const predictionExplanation = document.getElementById('prediction-explanation');
  const predictionText = document.getElementById('prediction-explanation-text');
  const guidanceText = document.getElementById('guidance-text');

  // Popover elements
  const popoverEl = document.getElementById('psu-electrode-popover');
  const popoverTitle = document.getElementById('popover-title');
  const popoverMode = document.getElementById('popover-mode') as HTMLSelectElement | null;
  const sliderPopoverDc = document.getElementById('slider-popover-dc') as HTMLInputElement | null;
  const valPopoverDc = document.getElementById('val-popover-dc');
  const sliderPopoverAcAmp = document.getElementById('slider-popover-ac-amp') as HTMLInputElement | null;
  const valPopoverAcAmp = document.getElementById('val-popover-ac-amp');
  const sliderPopoverAcFreq = document.getElementById('slider-popover-ac-freq') as HTMLInputElement | null;
  const valPopoverAcFreq = document.getElementById('val-popover-ac-freq');
  const sliderPopoverAcPhase = document.getElementById('slider-popover-ac-phase') as HTMLInputElement | null;
  const valPopoverAcPhase = document.getElementById('val-popover-ac-phase');
  const sliderPopoverWorkFunc = document.getElementById('slider-popover-workfunc') as HTMLInputElement | null;
  const valPopoverWorkFunc = document.getElementById('val-popover-workfunc');
  const btnClosePopover = document.getElementById('btn-close-popover') as HTMLButtonElement | null;

  // Voltage Map Mode & Blur controls
  const selectVoltageMode = document.getElementById('select-voltage-mode') as HTMLSelectElement | null;
  const sliderVoltageBlur = document.getElementById('slider-voltage-blur') as HTMLInputElement | null;
  const valVoltageBlur = document.getElementById('val-voltage-blur');

  // Dopant density & auto-insulate controls
  const dopantStrideSelect = document.getElementById('select-dopant-stride') as HTMLSelectElement | null;
  const chkAutoInsulate = document.getElementById('chk-auto-insulate') as HTMLInputElement | null;
  const btnPaintPen = document.getElementById('btn-paint-pen') as HTMLButtonElement | null;
  const btnPaintBox = document.getElementById('btn-paint-box') as HTMLButtonElement | null;

  function applyElectrodeConfigPatch(id: number, patch: Partial<ElectrodeConfig>) {
    session.updateElectrodeConfig(id, patch);
    cpuEngine.pump.syncFromScene(session.scene);
    const voltages = cpuEngine.pump.computeVoltages(cpuEngine.time, session.scene.source.on);
    cpuEngine.grid.setElectrodes(
      cpuEngine.pump.electrodeIdOfSite,
      voltages,
    );
    relaxDirichletPhi(cpuEngine.grid, 16, true, cpuEngine.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);
    gpuEngine.uploadPhi(cpuEngine.grid.phi);

    const effectiveV = computeEffectivePSUVoltage(cpuEngine, session.scene.source.voltage);
    session.scene.source.voltage = effectiveV;
    if (voltageVal) voltageVal.textContent = `${effectiveV.toFixed(1)} V`;
    if (voltageSlider) voltageSlider.value = effectiveV.toString();

    gpuEngine.setSource(effectiveV, session.scene.source.on);
    gpuEngine.updatePumpContacts(cpuEngine.pump);

    saveStorageState(session.toSerializedState());
    updateUI();
  }

  function syncPopoverToActiveElectrode() {
    if (!popoverEl) return;
    if (session.activeElectrodeId === null) {
      popoverEl.style.display = 'none';
      return;
    }
    const cfg = session.getElectrodeConfig(session.activeElectrodeId);
    if (!cfg) {
      popoverEl.style.display = 'none';
      return;
    }
    popoverEl.style.display = 'flex';
    if (popoverTitle) popoverTitle.textContent = `⚡ ${cfg.label}`;
    if (popoverMode) popoverMode.value = cfg.mode;
    if (sliderPopoverDc) {
      sliderPopoverDc.value = cfg.dcVoltage.toString();
      if (valPopoverDc) {
        valPopoverDc.textContent = `${cfg.dcVoltage >= 0 ? '+' : ''}${cfg.dcVoltage.toFixed(1)} V`;
      }
    }
    if (sliderPopoverAcAmp) {
      sliderPopoverAcAmp.value = cfg.acAmplitude.toString();
      if (valPopoverAcAmp) {
        valPopoverAcAmp.textContent = `${cfg.acAmplitude.toFixed(1)} V`;
      }
    }
    if (sliderPopoverAcFreq) {
      sliderPopoverAcFreq.value = cfg.frequency.toString();
      if (valPopoverAcFreq) {
        valPopoverAcFreq.textContent = `${cfg.frequency.toFixed(2)} Hz`;
      }
    }
    if (sliderPopoverAcPhase) {
      const deg = Math.round((cfg.phase * 180) / Math.PI);
      sliderPopoverAcPhase.value = deg.toString();
      if (valPopoverAcPhase) {
        valPopoverAcPhase.textContent = `${deg}°`;
      }
    }
    if (sliderPopoverWorkFunc) {
      sliderPopoverWorkFunc.value = cfg.workFunction.toString();
      if (valPopoverWorkFunc) {
        valPopoverWorkFunc.textContent = `${cfg.workFunction.toFixed(2)}`;
      }
    }

    const groupAcAmp = document.getElementById('group-popover-ac-amp');
    const groupAcFreq = document.getElementById('group-popover-ac-freq');
    const groupAcPhase = document.getElementById('group-popover-ac-phase');
    if (groupAcAmp) groupAcAmp.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
    if (groupAcFreq) groupAcFreq.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
    if (groupAcPhase) groupAcPhase.style.display = cfg.mode === 'ac' ? 'flex' : 'none';
  }

  // Modals
  const dialogWhyWorld = document.getElementById('dialog-why-world') as HTMLDialogElement | null;
  const dialogWorldSettings = document.getElementById('dialog-world-settings') as HTMLDialogElement | null;

  // Render "Why this world different" modal content
  const libertiesList = document.getElementById('liberties-list');
  if (libertiesList) {
    libertiesList.innerHTML = UI_STRINGS.liberties
      .map(
        (l) => `
        <div class="liberty-card">
          <h4>${l.title}</h4>
          <p class="liberty-summary"><strong>${l.summary}</strong></p>
          <p class="liberty-detail">${l.detail}</p>
        </div>
      `,
      )
      .join('');
  }

  // Populate experiment presets dropdown
  if (experimentSelect) {
    experimentSelect.innerHTML = STAGE1_EXPERIMENTS.map(
      (e) => `<option value="${e.id}">${e.title}</option>`,
    ).join('');
    experimentSelect.value = session.preset.id;
    experimentSelect.addEventListener('change', async () => {
      session.loadPreset(experimentSelect.value);
      if (popoverEl) popoverEl.style.display = 'none';
      saveStorageState(session.toSerializedState());
      await rebuildEngines(true);
    });
  }

  // Update full UI according to session and progressive disclosure state
  function updateUI() {
    refreshProbeValues();
    if (playBtn) {
      playBtn.textContent = session.running ? UI_STRINGS.controls.pause : UI_STRINGS.controls.run;
      playBtn.setAttribute('aria-pressed', session.running ? 'true' : 'false');
    }
    if (experimentSelect) {
      experimentSelect.value = session.preset.id;
    }
    if (teacherToggleBtn) {
      teacherToggleBtn.textContent = session.unlockAllControls
        ? UI_STRINGS.controls.teacherLock
        : UI_STRINGS.controls.teacherUnlock;
    }

    // Edit lesson button visibility (shown in Teacher Unlock, hidden in Student Mode)
    const btnEditLesson = document.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
    if (btnEditLesson) {
      btnEditLesson.hidden = !session.unlockAllControls;
    }

    // Guidance text
    if (guidanceText) {
      guidanceText.textContent = session.getEffectiveGuidance();
    }

    // Prediction question
    const effectivePrediction = session.getEffectivePrediction();
    if (predictionCard) {
      if (effectivePrediction) {
        predictionCard.style.display = 'block';
        if (predictionPrompt) predictionPrompt.textContent = effectivePrediction.prompt;
        if (predictionOptions) {
          predictionOptions.innerHTML = effectivePrediction.options
            .map(
              (opt, idx) => `
              <label class="prediction-opt ${session.predictionChoice === idx ? 'selected' : ''}">
                <input type="radio" name="prediction" value="${idx}" ${session.predictionChoice === idx ? 'checked' : ''} />
                <span>${opt}</span>
              </label>
            `,
            )
            .join('');
          predictionOptions.querySelectorAll('input').forEach((radio) => {
            radio.addEventListener('change', () => {
              session.selectPrediction(Number(radio.value));
              updateUI();
            });
          });
        }

        if (predictionExplanation && predictionText) {
          if (session.predictionRevealed) {
            predictionExplanation.style.display = 'block';
            const isCorrect = session.predictionChoice === effectivePrediction.correctIndex;
            predictionText.innerHTML = `
              <p class="status ${isCorrect ? 'correct' : 'incorrect'}">
                <strong>${isCorrect ? UI_STRINGS.predictions.correct : UI_STRINGS.predictions.incorrect}</strong>
              </p>
              <p>${effectivePrediction.explanation}</p>
            `;
          } else {
            predictionExplanation.style.display = 'none';
          }
        }
      } else {
        predictionCard.style.display = 'none';
      }
    }

    // Sliders visibility & values
    if (voltageGroup) voltageGroup.style.display = session.showVoltageSlider() ? 'block' : 'none';
    if (voltageSlider) {
      voltageSlider.value = session.scene.source.voltage.toString();
      if (voltageVal) voltageVal.textContent = `${session.scene.source.voltage.toFixed(1)} V`;
    }
    browserApp.applyUIProfile();

    if (tempGroup) tempGroup.style.display = session.showTemperatureSlider() ? 'block' : 'none';
    if (tempSlider) {
      tempSlider.value = session.world.surroundingsTemperature.toString();
      if (tempVal) tempVal.textContent = `${session.world.surroundingsTemperature.toFixed(2)}`;
    }

    if (switchGroup) switchGroup.style.display = session.showSwitchToggle() ? 'block' : 'none';
    if (switchToggle) {
      switchToggle.checked = !session.scene.switchOpen;
    }
    if (switchBtn) {
      switchBtn.textContent = session.scene.switchOpen ? 'Switch: OPEN' : 'Switch: CLOSED';
      switchBtn.setAttribute('aria-pressed', session.scene.switchOpen ? 'false' : 'true');
    }

    if (sourceToggle) {
      sourceToggle.checked = session.scene.source.on;
    }

    if (worldSettingsGroup) {
      worldSettingsGroup.style.display = session.showWorldSettings() ? 'block' : 'none';
    }

    if (probesCard) {
      probesCard.style.display = session.allowProbes() ? 'block' : 'none';
    }

    // Brushes visibility
    if (brushesCard) {
      const brushButtons = brushesCard.querySelectorAll<HTMLButtonElement>('[data-brush]');
      brushButtons.forEach((btn) => {
        const tool = btn.getAttribute('data-brush') as BrushTool;
        const visible = session.isBrushVisible(tool);
        btn.style.display = visible ? 'inline-flex' : 'none';
        btn.classList.toggle('active', session.selectedBrush === tool);
      });
    }

    // Layers visibility & toggles
    document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((cb) => {
      const layerKey = cb.getAttribute('data-layer') as keyof LayerVisibility;
      const visibleInUi = session.isLayerVisible(layerKey);
      const parentRow = cb.closest('.layer-row') as HTMLElement | null;
      if (parentRow) {
        parentRow.style.display = visibleInUi ? 'flex' : 'none';
      }
      cb.checked = session.layers[layerKey];
    });

    const groupVoltageMapSettings = document.getElementById('group-voltage-map-settings');
    if (groupVoltageMapSettings) {
      groupVoltageMapSettings.style.display = session.isLayerVisible('voltageMap') ? '' : 'none';
    }

    if (speedSelect) {
      speedSelect.value = session.stepsPerFrame.toString();
    }
    if (selectVoltageMode) {
      selectVoltageMode.value = session.voltageMapMode;
    }
    if (sliderVoltageBlur) {
      sliderVoltageBlur.value = session.voltageKernelRadius.toString();
      if (valVoltageBlur) valVoltageBlur.textContent = `${session.voltageKernelRadius} cells`;
    }
    if (dopantStrideSelect) {
      dopantStrideSelect.value = session.dopantStride.toString();
    }
    if (chkAutoInsulate) {
      chkAutoInsulate.checked = session.autoInsulate;
    }
    if (btnPaintPen) {
      btnPaintPen.classList.toggle('active', session.paintMode === 'pen');
      btnPaintPen.setAttribute('aria-pressed', session.paintMode === 'pen' ? 'true' : 'false');
    }
    if (btnPaintBox) {
      btnPaintBox.classList.toggle('active', session.paintMode === 'box');
      btnPaintBox.setAttribute('aria-pressed', session.paintMode === 'box' ? 'true' : 'false');
    }

    const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
    const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement | null;
    if (btnUndo) {
      btnUndo.disabled = !session.canUndo();
    }
    if (btnRedo) {
      btnRedo.disabled = !session.canRedo();
    }

    syncPopoverToActiveElectrode();
    updateCanvasCursor();
  }
  browserApp.updateUIFn = updateUI;

  // Bind controls
  if (playBtn) {
    playBtn.addEventListener('click', async () => {
      if (session.running) {
        session.pause();
      } else {
        if (session.sceneDirtyForRebuild) {
          await rebuildEngines(false);
        }
        session.play();
      }
      updateUI();
    });
  }

  if (stepBtn) {
    stepBtn.addEventListener('click', async () => {
      if (session.sceneDirtyForRebuild) {
        await rebuildEngines(false);
      }
      session.step();
      if (gpuEngine) {
        const effectiveV = computeEffectivePSUVoltage(
          cpuEngine,
          session.scene.source.voltage,
        );
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(cpuEngine.grid.phi);
        gpuEngine.step(1);
        cpuEngine.time += cpuEngine.world.dt;
        cpuEngine.stepCount += 1;
        cpuEngine.refreshElectrodes();
        await gpuEngine.flushDiagnostics();
        const diag = gpuEngine.pollDiagnostics();
        refreshProbeValues(diag);
      } else {
        cpuEngine.step();
        refreshProbeValues();
      }
      updateUI();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      session.reset();
      if (popoverEl) popoverEl.style.display = 'none';
      await rebuildEngines(false);
      refreshProbeValues();
    });
  }

  if (speedSelect) {
    speedSelect.addEventListener('change', () => {
      session.stepsPerFrame = Number(speedSelect.value) || 4;
    });
  }

  if (teacherToggleBtn) {
    teacherToggleBtn.addEventListener('click', () => {
      session.setTeacherUnlock(!session.unlockAllControls);
      updateUI();
    });
  }

  const btnEditLesson = document.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
  if (btnEditLesson) {
    btnEditLesson.addEventListener('click', () => {
      browserApp.populateAuthoringModal();
    });
  }

  const btnAuthorApply = document.getElementById('btn-author-apply') as HTMLButtonElement | null;
  if (btnAuthorApply) {
    btnAuthorApply.addEventListener('click', () => {
      browserApp.applyAuthoringModal();
      saveStorageState(session.toSerializedState());
      updateUI();
    });
  }

  const btnAuthorClose = document.getElementById('btn-author-close') as HTMLButtonElement | null;
  if (btnAuthorClose) {
    btnAuthorClose.addEventListener('click', () => {
      browserApp.closeAuthoringModal();
    });
  }

  if (whyWorldBtn && dialogWhyWorld) {
    whyWorldBtn.addEventListener('click', () => {
      dialogWhyWorld.showModal();
    });
  }

  // Guidance & Prediction card collapse/expand toggle
  if (btnToggleGuidance && guidanceBanner) {
    btnToggleGuidance.addEventListener('click', (e) => {
      e.stopPropagation();
      const isMinimized = guidanceBanner.classList.toggle('minimized');
      btnToggleGuidance.setAttribute('aria-expanded', isMinimized ? 'false' : 'true');
      btnToggleGuidance.setAttribute(
        'aria-label',
        isMinimized ? 'Expand question and guidance' : 'Minimize question and guidance',
      );
      if (guidanceToggleIcon) {
        guidanceToggleIcon.textContent = isMinimized ? '+' : '−';
      }
    });

    const guidanceHeader = document.getElementById('guidance-header');
    if (guidanceHeader) {
      guidanceHeader.addEventListener('click', () => {
        btnToggleGuidance.click();
      });
    }
  }

  const btnOpenWorldSettings = document.getElementById('btn-open-world-settings');
  const btnApplyWorldSettings = document.getElementById('btn-apply-world-settings');

  if (btnOpenWorldSettings) {
    btnOpenWorldSettings.addEventListener('click', () => {
      browserApp.populateWorldSettingsModal();
    });
  }

  if (btnApplyWorldSettings) {
    btnApplyWorldSettings.addEventListener('click', async () => {
      await browserApp.applyWorldSettingsModal();
    });
  }

  const btnResetAllSettings = document.getElementById('btn-reset-world-settings');
  if (btnResetAllSettings) {
    btnResetAllSettings.addEventListener('click', () => {
      browserApp.resetWorldSettingsModal();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.btn-reset-setting').forEach((btn) => {
    const key = btn.getAttribute('data-setting');
    if (key && key in CANONICAL_WORLD_SETTINGS_DEFAULTS) {
      btn.addEventListener('click', () => {
        browserApp.resetWorldSettingsModal(undefined, key as keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS);
      });
    }
  });

  const worldSettingInputIds = [
    'setting-c',
    'setting-heat',
    'setting-fermi',
    'setting-dx',
    'setting-dt',
    'setting-repulsion',
    'setting-coupling',
  ];
  for (const id of worldSettingInputIds) {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener('input', () => {
        browserApp.updateWorldSettingsLiveStatus();
      });
    }
  }

  // Modal close buttons
  document.querySelectorAll<HTMLButtonElement>('.btn-close-dialog').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg) dlg.close();
    });
  });

  // Share button
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (gpuEngine) {
        await gpuEngine.syncTo(cpuEngine);
      }
      const hash = session.toShareHash();
      const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        alert(UI_STRINGS.controls.copied);
      } catch {
        prompt('Copy experiment link:', shareUrl);
      }
    });
  }

  // Save JSON
  if (saveJsonBtn) {
    saveJsonBtn.addEventListener('click', async () => {
      if (gpuEngine) {
        await gpuEngine.syncTo(cpuEngine);
      }
      const state = session.toSerializedState();
      const json = JSON.stringify(state, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `electron-canvas-${session.preset.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // Load JSON
  if (loadJsonBtn && fileLoadInput) {
    loadJsonBtn.addEventListener('click', () => {
      fileLoadInput.click();
    });
    fileLoadInput.addEventListener('change', () => {
      const file = fileLoadInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(reader.result as string);
          session = SimulationSession.fromSerializedState(parsed);
          saveStorageState(session.toSerializedState());
          await rebuildEngines(true);
        } catch (e) {
          alert('Failed to load experiment JSON.');
          console.error(e);
        }
      };
      reader.readAsText(file);
      fileLoadInput.value = '';
    });
  }

  // Fit camera
  if (fitCameraBtn) {
    fitCameraBtn.addEventListener('click', () => {
      camera.fitToScene(session.scene.width, session.scene.height);
    });
  }

  // Brush palette buttons
  document.querySelectorAll<HTMLButtonElement>('[data-brush]').forEach((btn) => {
    btn.addEventListener('click', () => {
      session.selectedBrush = btn.getAttribute('data-brush') as BrushTool;
      updateUI();
    });
  });

  // Brush size select
  const brushSizeSelect = document.getElementById('brush-size-select') as HTMLSelectElement | null;
  if (brushSizeSelect) {
    brushSizeSelect.addEventListener('change', () => {
      session.brushSize = Number(brushSizeSelect.value) || 2;
    });
  }

  // Dopant stride select
  if (dopantStrideSelect) {
    dopantStrideSelect.value = String(session.dopantStride);
    dopantStrideSelect.addEventListener('change', () => {
      const val = Number(dopantStrideSelect.value);
      if (val === 1 || val === 2 || val === 3) {
        session.setDopantStride(val);
      }
    });
  }

  // Auto-insulate wire checkbox
  if (chkAutoInsulate) {
    chkAutoInsulate.checked = session.autoInsulate;
    chkAutoInsulate.addEventListener('change', () => {
      session.setAutoInsulate(chkAutoInsulate.checked);
    });
  }

  // Paint mode buttons (Pen vs Box)
  if (btnPaintPen) {
    btnPaintPen.addEventListener('click', () => {
      session.paintMode = 'pen';
      boxStart = null;
      boxPreview = null;
      updateUI();
    });
  }
  if (btnPaintBox) {
    btnPaintBox.addEventListener('click', () => {
      session.paintMode = 'box';
      boxStart = null;
      boxPreview = null;
      updateUI();
    });
  }

  // Undo / Redo history buttons
  const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
  const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement | null;
  if (btnUndo) {
    btnUndo.addEventListener('click', async () => {
      await browserApp.undo();
    });
  }
  if (btnRedo) {
    btnRedo.addEventListener('click', async () => {
      await browserApp.redo();
    });
  }

  const btnClearCanvas = document.getElementById('btn-clear-canvas') as HTMLButtonElement | null;
  if (btnClearCanvas) {
    btnClearCanvas.addEventListener('click', async () => {
      session.clearScene();
      await rebuildEngines(false);
      updateUI();
    });
  }

  // Sliders input events
  if (voltageSlider) {
    voltageSlider.addEventListener('input', () => {
      const val = parseFloat(voltageSlider.value);
      session.setSourceVoltage(val);
      if (voltageVal) voltageVal.textContent = `${session.scene.source.voltage.toFixed(1)} V`;
      syncGpuParams();
    });
  }

  if (gateVoltageSlider) {
    gateVoltageSlider.addEventListener('input', () => {
      const val = parseFloat(gateVoltageSlider.value);
      session.setGateVoltage(val);
      if (cpuEngine !== session.engine) {
        cpuEngine.setGateVoltage(val);
      }
      if (gateVoltageVal) gateVoltageVal.textContent = `${val.toFixed(1)} V`;
      gpuEngine?.uploadPhi(cpuEngine.grid.phi);
      refreshProbeValues();
    });
  }

  const flipPolarityBtn = document.getElementById('btn-flip-polarity') as HTMLButtonElement | null;
  if (flipPolarityBtn) {
    flipPolarityBtn.addEventListener('click', () => {
      if (session.flipPolarity()) {
        if (cpuEngine !== session.engine) {
          cpuEngine.refreshElectrodes();
        }
        gpuEngine.updateSiteMaterials(session.scene.materials);
        const effectiveV = computeEffectivePSUVoltage(
          cpuEngine,
          session.scene.source.voltage,
        );
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(cpuEngine.grid.phi);
        gpuEngine.updatePumpContacts(cpuEngine.pump);
        saveStorageState(session.toSerializedState());
        updateUI();
      }
    });
  }

  if (tempSlider) {
    tempSlider.addEventListener('input', () => {
      const val = parseFloat(tempSlider.value);
      session.world.surroundingsTemperature = val;
      if (tempVal) tempVal.textContent = `${val.toFixed(2)}`;
      syncGpuParams();
    });
  }

  if (switchBtn) {
    switchBtn.addEventListener('click', () => {
      session.setSwitchOpen(!session.scene.switchOpen);
      syncGpuParams();
      updateUI();
    });
  }

  if (switchToggle) {
    switchToggle.addEventListener('change', () => {
      session.setSwitchOpen(!switchToggle.checked);
      syncGpuParams();
      updateUI();
    });
  }

  if (sourceToggle) {
    sourceToggle.addEventListener('change', () => {
      session.scene.source.on = sourceToggle.checked;
      syncGpuParams();
    });
  }

  // Layers checkboxes
  document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const layerKey = cb.getAttribute('data-layer') as keyof LayerVisibility;
      session.layers[layerKey] = cb.checked;
      saveStorageState(session.toSerializedState());
    });
  });

  // Voltage Map Mode & Blur controls wiring
  if (selectVoltageMode) {
    selectVoltageMode.addEventListener('change', () => {
      session.voltageMapMode = selectVoltageMode.value === 'rho' ? 'rho' : 'potential';
      if (!session.layers.voltageMap && session.isLayerVisible('voltageMap')) {
        session.layers.voltageMap = true;
        updateUI();
      }
    });
  }

  if (sliderVoltageBlur) {
    sliderVoltageBlur.addEventListener('input', () => {
      const val = parseInt(sliderVoltageBlur.value, 10);
      session.voltageKernelRadius = Number.isFinite(val) ? val : 3;
      if (valVoltageBlur) valVoltageBlur.textContent = `${session.voltageKernelRadius} cells`;
      if (!session.layers.voltageMap && session.isLayerVisible('voltageMap')) {
        session.layers.voltageMap = true;
        updateUI();
      }
    });
  }

  // Popover controls wiring
  if (popoverMode) {
    popoverMode.addEventListener('change', () => {
      if (session.activeElectrodeId !== null) {
        const mode = popoverMode.value as 'dc' | 'ac';
        applyElectrodeConfigPatch(session.activeElectrodeId, { mode });
      }
    });
  }

  if (sliderPopoverDc) {
    sliderPopoverDc.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverDc.value);
        if (valPopoverDc) valPopoverDc.textContent = `${val >= 0 ? '+' : ''}${val.toFixed(1)} V`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { dcVoltage: val });
      }
    });
  }

  if (sliderPopoverAcAmp) {
    sliderPopoverAcAmp.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverAcAmp.value);
        if (valPopoverAcAmp) valPopoverAcAmp.textContent = `${val.toFixed(1)} V`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { acAmplitude: val });
      }
    });
  }

  if (sliderPopoverAcFreq) {
    sliderPopoverAcFreq.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverAcFreq.value);
        if (valPopoverAcFreq) valPopoverAcFreq.textContent = `${val.toFixed(2)} Hz`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { frequency: val });
      }
    });
  }

  if (sliderPopoverAcPhase) {
    sliderPopoverAcPhase.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const deg = parseFloat(sliderPopoverAcPhase.value);
        if (valPopoverAcPhase) valPopoverAcPhase.textContent = `${deg}°`;
        const rad = (deg * Math.PI) / 180;
        applyElectrodeConfigPatch(session.activeElectrodeId, { phase: rad });
      }
    });
  }

  if (sliderPopoverWorkFunc) {
    sliderPopoverWorkFunc.addEventListener('input', () => {
      if (session.activeElectrodeId !== null) {
        const val = parseFloat(sliderPopoverWorkFunc.value);
        if (valPopoverWorkFunc) valPopoverWorkFunc.textContent = `${val.toFixed(2)}`;
        applyElectrodeConfigPatch(session.activeElectrodeId, { workFunction: val });
      }
    });
  }

  if (btnClosePopover) {
    btnClosePopover.addEventListener('click', () => {
      session.activeElectrodeId = null;
      if (popoverEl) popoverEl.style.display = 'none';
      updateUI();
    });
  }

  // Add probe buttons
  const btnAddVoltmeter = document.getElementById('btn-add-voltmeter');
  if (btnAddVoltmeter) {
    btnAddVoltmeter.addEventListener('click', () => {
      const id = `v_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      session.probes.push({
        id,
        type: 'voltmeter',
        label: `V${session.probes.length + 1}`,
        ax: midX - 5,
        ay: midY,
        bx: midX + 5,
        by: midY,
      });
      syncGpuProbes();
      refreshProbeValues();
      saveStorageState(session.toSerializedState());
      updateUI();
    });
  }

  const btnAddAmmeter = document.getElementById('btn-add-ammeter');
  if (btnAddAmmeter) {
    btnAddAmmeter.addEventListener('click', () => {
      const id = `a_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      session.probes.push({
        id,
        type: 'ammeter',
        label: `I${session.probes.length + 1}`,
        x0: midX,
        y0: midY - 3,
        x1: midX,
        y1: midY + 3,
      });
      syncGpuProbes();
      refreshProbeValues();
      saveStorageState(session.toSerializedState());
      updateUI();
    });
  }

  const btnAddThermometer = document.getElementById('btn-add-thermometer');
  if (btnAddThermometer) {
    btnAddThermometer.addEventListener('click', () => {
      const id = `t_${Date.now()}`;
      const midX = session.scene.width * 0.5;
      const midY = session.scene.height * 0.5;
      session.probes.push({
        id,
        type: 'thermometer',
        label: `T${session.probes.length + 1}`,
        x: midX,
        y: midY,
        radius: 2,
      });
      syncGpuProbes();
      refreshProbeValues();
      saveStorageState(session.toSerializedState());
      updateUI();
    });
  }

  const btnClearProbes = document.getElementById('btn-clear-probes');
  if (btnClearProbes) {
    btnClearProbes.addEventListener('click', () => {
      session.probes = [];
      probeManager.clear();
      syncGpuProbes();
      saveStorageState(session.toSerializedState());
      updateUI();
    });
  }

  // Oscilloscope controls wiring
  if (scopeAvgSelect) {
    scopeAvgSelect.addEventListener('change', () => {
      const parsed = parseInt(scopeAvgSelect.value, 10);
      scopeAveragingWindow = !isNaN(parsed) && parsed > 0 ? parsed : 128;
      probeManager.averagingWindow = scopeAveragingWindow;
      refreshProbeValues();
    });
  }

  if (scopeTimeDivSelect) {
    scopeTimeDivSelect.addEventListener('change', () => {
      scopeTimePerDiv = Math.max(0.1, Number(scopeTimeDivSelect.value) || 1.0);
    });
  }

  if (btnToggleScope && scopeDock) {
    btnToggleScope.addEventListener('click', (e) => {
      e.stopPropagation();
      const isCollapsed = scopeDock.classList.toggle('collapsed');
      btnToggleScope.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      btnToggleScope.setAttribute(
        'aria-label',
        isCollapsed ? 'Expand oscilloscope' : 'Minimize oscilloscope',
      );
      btnToggleScope.textContent = isCollapsed ? '+' : '−';
      resizeCanvas();
    });
  }
  if (scopeHeader && btnToggleScope) {
    scopeHeader.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('select, button, label')) return;
      btnToggleScope.click();
    });
  }

  // Collapsible panel cards wiring
  document.querySelectorAll<HTMLButtonElement>('button[data-collapse-target]').forEach((btn) => {
    const targetId = btn.getAttribute('data-collapse-target');
    if (!targetId) return;
    const targetEl = document.getElementById(targetId);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!targetEl) return;
      const isCollapsed = targetEl.classList.toggle('collapsed');
      btn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      btn.setAttribute(
        'aria-label',
        isCollapsed ? 'Expand section' : 'Collapse section',
      );
      btn.textContent = isCollapsed ? '+' : '−';
    });
    const header = btn.closest('.panel-card-header');
    if (header) {
      header.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('button, input, select')) return;
        btn.click();
      });
    }
  });

  // Sidebar toggle buttons wiring
  const btnToggleLeftSidebar = document.getElementById('btn-toggle-left-sidebar') as HTMLButtonElement | null;
  const btnToggleRightSidebar = document.getElementById('btn-toggle-right-sidebar') as HTMLButtonElement | null;
  const appMain = document.querySelector('.app-main') as HTMLElement | null;

  if (btnToggleLeftSidebar && appMain) {
    btnToggleLeftSidebar.addEventListener('click', () => {
      const isCollapsed = appMain.classList.toggle('left-collapsed');
      btnToggleLeftSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      resizeCanvas();
    });
  }

  if (btnToggleRightSidebar && appMain) {
    btnToggleRightSidebar.addEventListener('click', () => {
      const isCollapsed = appMain.classList.toggle('right-collapsed');
      btnToggleRightSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      resizeCanvas();
    });
  }

  // Pointer interaction state
  let isPointerDown = false;
  let activePointerId = -1;
  let activeProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null = null;
  let lastWorldPos: { x: number; y: number } | null = null;
  let isPanning = false;
  let lastScreenPos = { x: 0, y: 0 };
  let boxStart: { x: number; y: number } | null = null;
  let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;

  // Zoom-aware probe hit testing (minimum 48px touch diameter / 24px radius, AGENTS.md §3)
  const getProbeHitRadiusSites = () => Math.max(1.8, 24 / Math.max(1, camera.pixelsPerSite()));
  let hoverWorldPos: { x: number; y: number } | null = null;
  let hoveredProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null = null;

  function updateCanvasCursor() {
    if (!canvas) return;
    const isElectrodeHover = Boolean(
      hoverWorldPos &&
        session.selectedBrush !== 'eraser' &&
        hitTestElectrode(session.scene, hoverWorldPos.x, hoverWorldPos.y) > 0,
    );
    const cursor = resolveCanvasCursor({
      isPanning,
      activeHandle: activeProbeHandle !== null,
      hoveredHandle: hoveredProbeHandle !== null,
      isSwitchHoverWhileRunning: Boolean(
        session.running &&
          hoverWorldPos &&
          hitTestSwitch(session.scene, hoverWorldPos.x, hoverWorldPos.y),
      ),
      canPaint: session.allowBrushes().length > 0,
      isElectrodeHover,
    });
    canvas.style.cursor = cursor;
  }

  // Pinch-to-zoom multi-touch tracking
  const activeTouches = new Map<number, { x: number; y: number }>();
  let initialPinchDist = 0;
  let initialPinchZoom = camera.state.zoom;

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouches.size === 2) {
      const points = Array.from(activeTouches.values());
      initialPinchDist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      initialPinchZoom = camera.state.zoom;
      return;
    }

    if (e.button === 1 || e.shiftKey || e.altKey) {
      isPanning = true;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const world = camera.screenToWorld(e.clientX, e.clientY, rect);

    // Probe handle hit-test
    const probeHit = session.allowProbes()
      ? hitTestProbeHandle(session.probes, world.x, world.y, getProbeHitRadiusSites())
      : null;
    if (probeHit) {
      isPointerDown = true;
      activePointerId = e.pointerId;
      lastWorldPos = world;
      activeProbeHandle = probeHit;
      updateCanvasCursor();
      return;
    }

    // When no brushes are allowed, guard against accidental painting and allow smooth panning/navigation
    if (session.allowBrushes().length === 0) {
      const action = session.onSiteInteract(world.x, world.y);
      if (action === 'switch-toggled') {
        syncGpuParams();
        updateUI();
        updateCanvasCursor();
        return;
      } else if (action === 'electrode-selected') {
        syncPopoverToActiveElectrode();
        updateUI();
        updateCanvasCursor();
        return;
      }
      isPanning = true;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    isPointerDown = true;
    activePointerId = e.pointerId;
    lastWorldPos = world;

    if (session.paintMode === 'box') {
      const ci = Math.round(world.x);
      const cj = Math.round(world.y);
      const centerMat = siteMaterial(session.scene, ci, cj);
      if (
        session.selectedBrush !== 'eraser' &&
        (centerMat === MaterialCode.ContactPlus || centerMat === MaterialCode.ContactMinus)
      ) {
        const electrodeId = hitTestElectrode(session.scene, world.x, world.y);
        if (electrodeId > 0) {
          session.activeElectrodeId = electrodeId;
          syncPopoverToActiveElectrode();
          updateUI();
          updateCanvasCursor();
          return;
        }
      }

      if (session.running && hitTestSwitch(session.scene, world.x, world.y)) {
        session.setSwitchOpen(!session.scene.switchOpen);
        syncGpuParams();
        updateUI();
        updateCanvasCursor();
        return;
      }

      if (session.selectedBrush !== 'eraser') {
        const electrodeId = hitTestElectrode(session.scene, world.x, world.y);
        if (electrodeId > 0) {
          session.activeElectrodeId = electrodeId;
          syncPopoverToActiveElectrode();
          updateUI();
          updateCanvasCursor();
          return;
        }
      }

      boxStart = world;
      boxPreview = { x0: world.x, y0: world.y, x1: world.x, y1: world.y };
      updateCanvasCursor();
      return;
    }

    session.beginStroke();

    // Site interaction / switch toggle, electrode popover, or paint stroke
    const action = session.onSiteInteract(world.x, world.y);
    if (action === 'switch-toggled') {
      syncGpuParams();
      updateUI();
    } else if (action === 'electrode-selected') {
      session.endStroke();
      syncPopoverToActiveElectrode();
      updateUI();
      return;
    } else if (action === 'painted') {
      gpuEngine.updateSiteMaterials(session.scene.materials);
      updateUI();
    }
    updateCanvasCursor();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch-to-zoom
    if (activeTouches.size === 2) {
      const points = Array.from(activeTouches.values());
      const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (initialPinchDist > 0 && dist > 0) {
        const factor = dist / initialPinchDist;
        const midX = (points[0].x + points[1].x) * 0.5;
        const midY = (points[0].y + points[1].y) * 0.5;
        const rect = canvas!.getBoundingClientRect();
        camera.zoomAtScreenPoint(
          factor,
          midX,
          midY,
          session.scene.width,
          session.scene.height,
          rect,
        );
        initialPinchDist = dist;
      }
      return;
    }

    if (isPanning) {
      const dx = e.clientX - lastScreenPos.x;
      const dy = e.clientY - lastScreenPos.y;
      camera.panByScreenDelta(dx, dy, session.scene.width, session.scene.height);
      lastScreenPos = { x: e.clientX, y: e.clientY };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const world = camera.screenToWorld(e.clientX, e.clientY, rect);
    hoverWorldPos = world;

    if (!isPointerDown) {
      if (session.allowProbes()) {
        hoveredProbeHandle = hitTestProbeHandle(
          session.probes,
          world.x,
          world.y,
          getProbeHitRadiusSites(),
        );
      } else {
        hoveredProbeHandle = null;
      }
      updateCanvasCursor();
      return;
    }

    if (activeProbeHandle) {
      const probe = session.probes.find((p) => p.id === activeProbeHandle!.probeId);
      if (probe) {
        moveProbeHandle(
          probe,
          activeProbeHandle.handle,
          world.x,
          world.y,
          session.scene.width,
          session.scene.height,
        );
        syncGpuProbes();
        refreshProbeValues();
      }
      updateCanvasCursor();
      return;
    }

    if (session.allowBrushes().length === 0) {
      lastWorldPos = world;
      updateCanvasCursor();
      return;
    }

    if (lastWorldPos) {
      if (session.paintMode === 'box') {
        if (boxPreview) {
          boxPreview.x1 = world.x;
          boxPreview.y1 = world.y;
        }
      } else {
        const changed = session.onPaintStroke(
          lastWorldPos.x,
          lastWorldPos.y,
          world.x,
          world.y,
        );
        if (changed) {
          gpuEngine.updateSiteMaterials(session.scene.materials);
          updateUI();
        }
      }
    }
    lastWorldPos = world;
    updateCanvasCursor();
  });

  const onPointerUpOrCancel = async (e: PointerEvent) => {
    activeTouches.delete(e.pointerId);
    if (e.pointerId === activePointerId) {
      session.endStroke();
      const wasDraggingProbe = activeProbeHandle !== null;
      isPointerDown = false;
      activePointerId = -1;
      activeProbeHandle = null;
      lastWorldPos = null;

      if (session.paintMode === 'box' && boxStart) {
        const rect = canvas.getBoundingClientRect();
        const world = camera.screenToWorld(e.clientX, e.clientY, rect);
        const changed = session.onPaintBox(
          boxStart.x,
          boxStart.y,
          world.x,
          world.y,
        );
        if (changed) {
          gpuEngine.updateSiteMaterials(session.scene.materials);
        }
        boxStart = null;
        boxPreview = null;
        updateUI();
      }

      updateCanvasCursor();
      if (wasDraggingProbe) {
        saveStorageState(session.toSerializedState());
      }
      if (session.sceneDirtyForRebuild) {
        await rebuildEngines(false);
      }
    }
    if (activeTouches.size === 0) {
      isPanning = false;
      initialPinchDist = 0;
      updateCanvasCursor();
    } else if (activeTouches.size < 2) {
      initialPinchDist = 0;
    }
  };

  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);

  canvas.addEventListener('pointerleave', () => {
    hoverWorldPos = null;
    hoveredProbeHandle = null;
    updateCanvasCursor();
  });

  // Wheel zoom
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas!.getBoundingClientRect();
      const factor = wheelZoomFactor(e.deltaY, e.deltaMode, e.ctrlKey);
      camera.zoomAtScreenPoint(
        factor,
        e.clientX,
        e.clientY,
        session.scene.width,
        session.scene.height,
        rect,
      );
    },
    { passive: false },
  );

  // Oscilloscope 2D context
  const scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

  // Main animation / render loop
  function frame() {
    if (session.running) {
      if (gpuEngine) {
        const prevLowId = cpuEngine.pump.activeLowId;
        const prevHighId = cpuEngine.pump.activeHighId;

        // Advance simulation time and CPU counters so UI displays and AC electrode phase stay synchronized
        simTime += session.stepsPerFrame * cpuEngine.world.dt;
        cpuEngine.time += session.stepsPerFrame * cpuEngine.world.dt;
        cpuEngine.stepCount += session.stepsPerFrame;
        cpuEngine.refreshElectrodes();

        if (
          cpuEngine.pump.activeLowId !== prevLowId ||
          cpuEngine.pump.activeHighId !== prevHighId
        ) {
          gpuEngine.updatePumpContacts(cpuEngine.pump);
        }
        const effectiveV = computeEffectivePSUVoltage(
          cpuEngine,
          session.scene.source.voltage,
        );
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(cpuEngine.grid.phi);
        gpuEngine.step(session.stepsPerFrame);
        const diag = gpuEngine.pollDiagnostics();

        // Feed ProbeManager from cached GPU diagnostic results
        probeManager.sample(session.probes, simTime, cpuEngine, diag);
      } else {
        for (let s = 0; s < session.stepsPerFrame; s++) {
          cpuEngine.step();
          simTime += cpuEngine.world.dt;

          // Push probe measurements to oscilloscope ring buffer
          for (let i = 0; i < session.probes.length; i++) {
            const probe = session.probes[i];
            const val = evaluateProbe(probe, cpuEngine);
            const ring = getProbeRing(probe.id);
            ring.push(simTime, val);
          }
        }
        for (const probe of session.probes) {
          const ring = getProbeRing(probe.id);
          latestProbeValues.set(
            probe.id,
            computeLatestAveragedValue(ring, scopeAveragingWindow),
          );
        }
      }
    }

    // Render WebGPU scene view
    const view = context!.getCurrentTexture().createView();
    renderer.renderToView(view, camera, session.layers, {
      time: simTime,
      voltageKernelRadius: session.voltageKernelRadius,
      voltageMapMode: session.voltageMapMode,
    });

    // Render Canvas 2D overlay (probes HUD, handles, badges, brush footprint)
    if (overlayCtx && overlayCanvas) {
      renderCanvasOverlay(
        overlayCtx,
        overlayCanvas.width,
        overlayCanvas.height,
        camera,
        {
          scene: session.scene,
          sceneVersion: session.sceneVersion,
          running: session.running,
          allowProbes: session.allowProbes(),
          probes: session.probes,
          probeValues: latestProbeValues,
          probeColors,
          hoveredHandle: hoveredProbeHandle,
          activeHandle: activeProbeHandle,
          hoverWorld: hoverWorldPos,
          selectedBrush: session.selectedBrush,
          brushSize: session.brushSize,
          brushVisible: session.allowBrushes().length > 0,
          boxPreview:
            session.paintMode === 'box' && boxPreview
              ? { ...boxPreview, brush: session.selectedBrush }
              : null,
        },
      );
    }

    // Render Oscilloscope (skip when collapsed)
    if (scopeCtx && scopeCanvas && !scopeDock?.classList.contains('collapsed')) {
      const series = session.probes.map((p, idx) => ({
        label: p.label,
        color: probeColors[idx % probeColors.length],
        unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
        ring: getProbeRing(p.id),
      }));
      renderOscilloscope(scopeCtx, scopeCanvas.width, scopeCanvas.height, series, {
        averagingWindow: scopeAveragingWindow,
        timePerDiv: scopeTimePerDiv,
      });
    }

    requestAnimationFrame(frame);
  }

  // Global keyboard shortcuts (Undo / Redo, Space play/pause, R reset, S step, 1-8 brushes)
  window.addEventListener('keydown', async (e: KeyboardEvent) => {
    const activeEl = document.activeElement;
    if (activeEl) {
      const tag = activeEl.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (activeEl as HTMLElement).isContentEditable
      ) {
        return;
      }
    }

    // Do not trigger canvas shortcuts while a modal dialog is open
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      return;
    }

    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    if (isCtrlOrMeta && !e.altKey) {
      if (e.key === 'z' || e.key === 'Z') {
        if (e.shiftKey) {
          e.preventDefault();
          await browserApp.redo();
          return;
        } else {
          e.preventDefault();
          await browserApp.undo();
          return;
        }
      }
      if (e.key === 'y' || e.key === 'Y') {
        e.preventDefault();
        await browserApp.redo();
        return;
      }
    }

    // Space -> toggle Play/Pause
    if (e.code === 'Space') {
      e.preventDefault();
      if (session.running) {
        session.pause();
      } else {
        if (session.sceneDirtyForRebuild) {
          await rebuildEngines(false);
        }
        session.play();
      }
      updateUI();
      return;
    }

    // KeyR -> Reset simulation
    if (e.code === 'KeyR' && !isCtrlOrMeta) {
      e.preventDefault();
      session.reset();
      if (popoverEl) popoverEl.style.display = 'none';
      await rebuildEngines(false);
      refreshProbeValues();
      updateUI();
      return;
    }

    // KeyS -> Single step
    if (e.code === 'KeyS' && !isCtrlOrMeta) {
      e.preventDefault();
      if (session.sceneDirtyForRebuild) {
        await rebuildEngines(false);
      }
      session.step();
      if (gpuEngine) {
        const effectiveV = computeEffectivePSUVoltage(
          cpuEngine,
          session.scene.source.voltage,
        );
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(cpuEngine.grid.phi);
        gpuEngine.step(1);
        cpuEngine.time += cpuEngine.world.dt;
        cpuEngine.stepCount += 1;
        cpuEngine.refreshElectrodes();
        await gpuEngine.flushDiagnostics();
        const diag = gpuEngine.pollDiagnostics();
        refreshProbeValues(diag);
      } else {
        cpuEngine.step();
        refreshProbeValues();
      }
      updateUI();
      return;
    }

    // Digits 1 to 8: Fast Brush Selection
    const digitBrushMap: Record<string, BrushTool> = {
      Digit1: 'metal',
      Digit2: 'insulator',
      Digit3: 'psu',
      Digit4: 'switch',
      Digit5: 'eraser',
      Digit6: 'silicon',
      Digit7: 'donor',
      Digit8: 'acceptor',
    };
    if (digitBrushMap[e.code] && !isCtrlOrMeta) {
      const brush = digitBrushMap[e.code];
      if (session.unlockAllControls || session.isBrushVisible(brush)) {
        e.preventDefault();
        session.selectedBrush = brush;
        updateUI();
        return;
      }
    }
  });

  updateUI();
  requestAnimationFrame(frame);
}

// Auto-invoke in browser environment
if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  document.getElementById('sim-canvas') !== null
) {
  initApp();
}
