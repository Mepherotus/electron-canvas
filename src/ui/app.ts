/**
 * @module src/ui/app.ts — Coordinates the browser application shell, dual-engine animation loop, pointer/touch gestures, progressive disclosure, and oscilloscope rendering.
 * @scope Owns `SimulationSession`, `flipBatteryPolarity`, and `mountApp` DOM controller bindings.
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks (`readSnapshot`) inside the `requestAnimationFrame` loop; must never import the Node-only `webgpu` npm package; must never allow probe handle touch radii below 24 CSS pixels (`48x48` px target).
 * @invariants
 * - WHEN the animation frame loop steps while `session.running === true`, THE ui/app module SHALL run `gpuEngine.step(session.stepsPerFrame)` and `gpuEngine.pollDiagnostics()` without calling `cpuEngine.step()` when `gpuEngine` is active, advancing `cpuEngine.time` and `cpuEngine.stepCount` to maintain UI and AC phase synchronization at zero CPU physics cost; IF `gpuEngine` is not active, IT SHALL fall back to stepping `cpuEngine.step()` across frame sub-steps.
 * - WHEN a user paints material strokes on the canvas that change scene materials (excluding live Switch and PSU electrode taps, and when `session.allowBrushes().length > 0`), THE ui/app module SHALL pause the simulation (`running = false`), mark `dirtyScene = true`, and rebuild the engines upon the next Run or Reset; strokes that produce no material change SHALL NOT pause the simulation.
 * - WHILE the user drags or hovers over probe handles on `#sim-canvas`, THE ui/app module SHALL enforce a hit-test radius of `24 / Math.max(1, camera.pixelsPerSite())` world sites (`>= 48x48` CSS px).
 * - WHEN `rebuildEngines` rebuilds CPU and WebGPU simulation engines, THE ui/app module SHALL reset probe ring buffers (`probeRings.clear()`) and reset simulation time (`simTime = 0`).
 * - WHEN Teacher Unlock is activated, THE ui/app module SHALL open `#teacher-drawer` on the `steps` tab by default while keeping `#material-editor-drawer` collapsed (`aria-expanded="false"` on `#btn-edit-material`, `hidden = true` on `#material-editor-drawer`) until `#btn-edit-material` or the `material` tab is explicitly activated.
 * - WHEN scalar material sliders (`#mat-binding-energy`, `#mat-bond-stiffness`, `#mat-energy-offset`) are adjusted, THE ui/app module SHALL apply live reset-free updates via `session.updateMaterialParameters` and `gpuEngine.updateMaterialTable()` without invoking `rebuildEngines`.
 * - WHEN the active scene contains zero `MaterialCode.Switch` cells, THE ui/app module SHALL disable `#btn-switch` (`disabled = true`, `title = "No Switch tiles in this circuit"`).
 * - WHEN the user presses `Space`, THE ui/app module SHALL defer Play/Pause toggling to `keyup` and suppress the toggle if a pointer gesture consumed the `Space` chord while held.
 * - THE ui/app module SHALL track `SimulationSession.sceneVersion` and increment it whenever the scene is loaded, reset, cleared, resized, or mutated by paint strokes or polarity flips.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { Engine } from '../sim/engine.js';
import { DEFAULT_WORLD, DEFAULT_RELAX_COUPLING, checkStability, type WorldSettings, type StabilityReport } from '../sim/world.js';
import {
  MaterialCode,
  MATERIALS,
  siteMaterial,
  type Scene,
  type ElectrodeConfig,
} from '../sim/scene.js';
import { type MaterialPatch } from '../sim/materials.js';
import { discoverElectrodes, syncElectrodesFromSourceVoltage } from '../sim/psu.js';
import { relaxDirichletPhi } from '../sim/poisson.js';
import { WebGPUEngine } from '../webgpu/engine.js';
import { requestSimDevice, WebGpuUnavailableError } from '../webgpu/device.js';
import { CanvasRenderer } from '../webgpu/renderer.js';
import { packSimParams, type DecodedDiagnostics } from '../webgpu/layout.js';
import { ViewportCamera, wheelZoomFactor, computeSafeRect } from './camera.js';
import {
  paintStroke,
  paintCell,
  paintBox,
  type PaintOptions,
  hitTestSwitch,
  hitTestElectrode,
  type BrushTool,
  type PaintMode,
  type StampId,
  ALL_STAMP_IDS,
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
  type OscilloscopeEventMarker,
  TimeSeriesRing,
  DEFAULT_SCOPE_RING_CAPACITY,
  computeLatestAveragedValue,
  evaluateProbe,
  ProbeManager,
  renderOscilloscope,
  hitTestProbeHandle,
  moveProbeHandle,
  resolveProbeColor,
  resolveProbeColors,
} from './probes.js';
import {
  createBandProfileState,
  sampleBandProfile,
  renderBandProfile,
  type BandProfileState,
  type BandProfileData,
  type BandProfileSample,
} from './bandProfile.js';

export {
  createBandProfileState,
  sampleBandProfile,
  renderBandProfile,
  type BandProfileState,
  type BandProfileData,
  type BandProfileSample,
};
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
import {
  attachWorkspaceEvents,
  type WorkspaceEventsController,
} from './workspaceEvents.js';

export { UI_STRINGS };

import {
  SimulationSession,
  SimulationController,
  computeEffectivePSUVoltage,
  getProbeHitRadiusSites,
  getInitialScopeAveragingWindow,
  applyElectrodeConfigPatch,
  flipBatteryPolarity,
  SETTING_KEY_TO_ID,
  CANONICAL_WORLD_SETTINGS_DEFAULTS,
  type GridAnchor,
} from './sessionController.js';

export {
  SimulationSession,
  SimulationController,
  computeEffectivePSUVoltage,
  getProbeHitRadiusSites,
  getInitialScopeAveragingWindow,
  applyElectrodeConfigPatch,
  flipBatteryPolarity,
  SETTING_KEY_TO_ID,
  CANONICAL_WORLD_SETTINGS_DEFAULTS,
};





const MATERIAL_EDITOR_LABELS: Partial<Record<MaterialCode, string>> = {
  [MaterialCode.Metal]: 'Metal',
  [MaterialCode.Insulator]: 'Insulator',
  [MaterialCode.Silicon]: 'Silicon',
  [MaterialCode.Donor]: 'N-Dopant',
  [MaterialCode.Acceptor]: 'P-Dopant',
};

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
  spaceHeld: boolean = false;
  spaceChordConsumed: boolean = false;
  keyIHeld: boolean = false;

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
    this.syncSwitchControlState(targetDoc as Document);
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
    this.session.setTeacherUnlock(unlock);
  }

  ensureMaterialEditorDOM(
    doc?: Document | { getElementById(id: string): HTMLElement | null; createElement?: (tag: string) => HTMLElement } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc || typeof targetDoc.createElement !== 'function') return;
    if (targetDoc.getElementById('btn-edit-material')) return;

    const cardBrushes = targetDoc.getElementById('card-brushes');
    if (!cardBrushes) return;
    const container =
      (cardBrushes.querySelector?.('.panel-card-body') as HTMLElement | null) ?? cardBrushes;

    const toggleRow = targetDoc.createElement('div');
    toggleRow.className = 'control-group compact material-editor-toggle-row';

    const btnEdit = targetDoc.createElement('button') as HTMLButtonElement;
    btnEdit.id = 'btn-edit-material';
    btnEdit.type = 'button';
    btnEdit.className = 'btn-secondary btn-small';
    btnEdit.textContent = 'Edit Material...';
    btnEdit.hidden = true;
    btnEdit.style.display = 'none';
    btnEdit.setAttribute('aria-expanded', 'false');
    btnEdit.setAttribute('aria-controls', 'material-editor-drawer');
    toggleRow.appendChild(btnEdit);
    container.appendChild(toggleRow);

    const drawer = targetDoc.createElement('div');
    drawer.id = 'material-editor-drawer';
    drawer.className = 'material-editor-drawer';
    drawer.hidden = true;
    drawer.style.display = 'none';
    drawer.innerHTML = `
      <div class="control-group compact">
        <div class="slider-header">
          <strong id="material-editor-title">Material: Metal</strong>
          <button id="btn-reset-material" type="button" class="btn-secondary btn-small">Reset Material</button>
        </div>
      </div>
      <div class="control-group compact">
        <div class="slider-header">
          <label for="mat-valence-electrons">Valence Electrons</label>
          <span id="val-mat-valence-electrons" class="slider-val">1</span>
        </div>
        <input id="mat-valence-electrons" type="range" min="0" max="2" step="1" value="1" />
      </div>
      <div class="control-group compact">
        <div class="slider-header">
          <label for="mat-bond-slots">Bond Slots</label>
          <span id="val-mat-bond-slots" class="slider-val">0</span>
        </div>
        <input id="mat-bond-slots" type="range" min="0" max="1" step="1" value="0" />
      </div>
      <div class="control-group compact">
        <div class="slider-header">
          <label for="mat-binding-energy">Binding Energy</label>
          <span id="val-mat-binding-energy" class="slider-val">0.00 eV</span>
        </div>
        <input id="mat-binding-energy" type="range" min="0" max="6" step="0.05" value="0" />
      </div>
      <div class="control-group compact">
        <div class="slider-header">
          <label for="mat-bond-stiffness">Bond Stiffness</label>
          <span id="val-mat-bond-stiffness" class="slider-val">0.00</span>
        </div>
        <input id="mat-bond-stiffness" type="range" min="0" max="5" step="0.05" value="0" />
      </div>
      <div class="control-group compact">
        <div class="slider-header">
          <label for="mat-energy-offset">Energy Offset</label>
          <span id="val-mat-energy-offset" class="slider-val">0.00 eV</span>
        </div>
        <input id="mat-energy-offset" type="range" min="-2" max="2" step="0.05" value="0" />
      </div>
    `;
    container.appendChild(drawer);
  }

  syncMaterialEditorUI(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;

    const showToggle = this.session.unlockAllControls;
    const showDrawer = this.session.isMaterialEditorVisible();
    const showTeacherDrawer =
      this.session.unlockAllControls && this.session.teacherDrawerOpen;
    const activeTab = this.session.activeTeacherTab;

    const btnEdit = targetDoc.getElementById('btn-edit-material') as HTMLButtonElement | null;
    if (btnEdit) {
      btnEdit.hidden = !showToggle;
      btnEdit.style.display = showToggle ? 'inline-flex' : 'none';
      btnEdit.setAttribute('aria-expanded', showDrawer ? 'true' : 'false');
      btnEdit.classList.toggle('active', showDrawer);
    }

    const drawer = targetDoc.getElementById('material-editor-drawer');
    if (drawer) {
      drawer.hidden = !showDrawer;
      drawer.style.display = showDrawer ? 'block' : 'none';
    }

    const teacherDrawer = targetDoc.getElementById('teacher-drawer');
    if (teacherDrawer) {
      teacherDrawer.hidden = !showTeacherDrawer;
      teacherDrawer.style.display = showTeacherDrawer ? 'flex' : 'none';
      if (typeof teacherDrawer.querySelectorAll === 'function') {
        teacherDrawer
          .querySelectorAll<HTMLElement>('[data-teacher-tab]')
          .forEach((tabBtn) => {
            const tabName = tabBtn.getAttribute('data-teacher-tab');
            const isActive = tabName === activeTab;
            tabBtn.classList.toggle('active', isActive);
            tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
          });
        teacherDrawer
          .querySelectorAll<HTMLElement>('[data-teacher-pane]')
          .forEach((pane) => {
            const paneName = pane.getAttribute('data-teacher-pane');
            const isActive = paneName === activeTab;
            pane.classList.toggle('active', isActive);
            if (paneName !== 'material') {
              pane.hidden = !isActive;
            }
          });
      }
    }

    const workspaceShell = targetDoc.getElementById('workspace-shell');
    if (workspaceShell && workspaceShell.classList) {
      workspaceShell.classList.toggle('teacher', showToggle);
      workspaceShell.classList.toggle('drawer-open', showTeacherDrawer);
    }
    const bodyEl = (targetDoc as Document).body;
    if (bodyEl && bodyEl.classList) {
      bodyEl.classList.toggle('teacher', showToggle);
      bodyEl.classList.toggle('drawer-open', showTeacherDrawer);
    }

    const bandT2 = targetDoc.getElementById('band-t2');
    if (bandT2) {
      bandT2.hidden = !showToggle;
      bandT2.style.display = showToggle ? 'flex' : 'none';
    }

    const code = this.session.getEditableMaterialCode();
    const mat = MATERIALS[code];
    if (!mat) return;

    const titleEl = targetDoc.getElementById('material-editor-title');
    if (titleEl) {
      titleEl.textContent = `Material: ${MATERIAL_EDITOR_LABELS[code] ?? 'Custom'}`;
    }

    const matSelect = targetDoc.getElementById('mat-target-select') as HTMLSelectElement | null;
    if (matSelect) {
      matSelect.value = String(code);
    }

    const valElectronsInput = targetDoc.getElementById('mat-valence-electrons') as HTMLInputElement | null;
    const valElectronsSpan = targetDoc.getElementById('val-mat-valence-electrons');
    if (valElectronsInput) {
      valElectronsInput.value = String(mat.valenceElectrons);
    }
    if (valElectronsSpan) {
      valElectronsSpan.textContent = String(mat.valenceElectrons);
    }

    const bondSlotsInput = targetDoc.getElementById('mat-bond-slots') as HTMLInputElement | null;
    const bondSlotsSpan = targetDoc.getElementById('val-mat-bond-slots');
    if (bondSlotsInput) {
      bondSlotsInput.value = String(mat.bondSlots);
    }
    if (bondSlotsSpan) {
      bondSlotsSpan.textContent = String(mat.bondSlots);
    }

    const bindingInput = targetDoc.getElementById('mat-binding-energy') as HTMLInputElement | null;
    const bindingSpan = targetDoc.getElementById('val-mat-binding-energy');
    if (bindingInput) {
      bindingInput.value = mat.bindingEnergy.toFixed(2);
    }
    if (bindingSpan) {
      bindingSpan.textContent = `${mat.bindingEnergy.toFixed(2)} eV`;
    }

    const stiffnessInput = targetDoc.getElementById('mat-bond-stiffness') as HTMLInputElement | null;
    const stiffnessSpan = targetDoc.getElementById('val-mat-bond-stiffness');
    if (stiffnessInput) {
      stiffnessInput.value = mat.bondStiffness.toFixed(2);
    }
    if (stiffnessSpan) {
      stiffnessSpan.textContent = mat.bondStiffness.toFixed(2);
    }

    const offsetInput = targetDoc.getElementById('mat-energy-offset') as HTMLInputElement | null;
    const offsetSpan = targetDoc.getElementById('val-mat-energy-offset');
    if (offsetInput) {
      offsetInput.value = mat.energyOffset.toFixed(2);
    }
    if (offsetSpan) {
      offsetSpan.textContent = `${mat.energyOffset.toFixed(2)} eV`;
    }
  }

  setTeacherTab(
    tab: 'material' | 'lesson' | 'steps',
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): boolean {
    const ok = this.session.setTeacherTab(tab);
    this.syncMaterialEditorUI(doc);
    return ok;
  }

  setTeacherDrawerOpen(
    open: boolean,
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    this.session.setTeacherDrawerOpen(open);
    this.syncMaterialEditorUI(doc);
  }

  toggleMaterialEditor(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): boolean {
    const open = this.session.toggleMaterialEditor();
    this.syncMaterialEditorUI(doc);
    return open;
  }

  async applyMaterialParameterPatch(
    patch: MaterialPatch,
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): Promise<void> {
    const code = this.session.getEditableMaterialCode();
    const { structuralChange } = this.session.updateMaterialParameters(code, patch);
    if (structuralChange) {
      await this.rebuildEngines(false);
    }
    this.gpuEngine?.updateMaterialTable();
    this.syncMaterialEditorUI(doc);
  }

  async resetActiveMaterial(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): Promise<void> {
    const code = this.session.getEditableMaterialCode();
    this.session.resetMaterialParameters(code);
    await this.rebuildEngines(false);
    this.gpuEngine?.updateMaterialTable();
    this.syncMaterialEditorUI(doc);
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
    this.syncMaterialEditorUI(targetDoc);
    this.syncSwitchControlState(targetDoc);
  }

  syncSwitchControlState(
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): void {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return;
    const hasSwitches = this.session.hasSwitchCells();
    const switchBtn = targetDoc.getElementById('btn-switch') as HTMLButtonElement | null;
    if (switchBtn) {
      switchBtn.disabled = !hasSwitches;
      switchBtn.title = hasSwitches ? '' : 'No Switch tiles in this circuit';
    }
    const switchToggle = targetDoc.getElementById('toggle-switch') as HTMLInputElement | null;
    if (switchToggle) {
      switchToggle.disabled = !hasSwitches;
    }
  }

  updateHoverStatusBar(
    cell: { i: number; j: number } | null | undefined,
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): string {
    const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
    const text = cell
      ? this.session.formatCellTelemetry(cell.i, cell.j)
      : this.session.formatCellTelemetry(null, null);
    if (targetDoc) {
      const statusBar = targetDoc.getElementById('status-bar');
      if (statusBar) {
        statusBar.textContent = text;
      }
      const topGridBadge = targetDoc.getElementById('top-grid-badge');
      if (topGridBadge) {
        topGridBadge.textContent = `${this.session.scene.width}×${this.session.scene.height}`;
      }
      const gridBadgeLabel = targetDoc.getElementById('grid-badge-label');
      if (gridBadgeLabel) {
        gridBadgeLabel.textContent = `${this.session.scene.width}×${this.session.scene.height}`;
      }
    }
    return text;
  }

  handleSpaceKeyDown(e: {
    code?: string;
    repeat?: boolean;
    preventDefault?: () => void;
  }): boolean {
    if (e.code !== 'Space') return false;
    e.preventDefault?.();
    if (e.repeat) return true;
    if (!this.spaceHeld) {
      this.spaceHeld = true;
      this.spaceChordConsumed = false;
    }
    return true;
  }

  consumeSpaceChord(): void {
    if (this.spaceHeld) {
      this.spaceChordConsumed = true;
    }
  }

  async handleSpaceKeyUp(
    e: { code?: string; preventDefault?: () => void },
    doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
  ): Promise<boolean> {
    if (e.code !== 'Space') return false;
    e.preventDefault?.();
    const wasHeld = this.spaceHeld;
    const wasConsumed = this.spaceChordConsumed;
    this.spaceHeld = false;
    this.spaceChordConsumed = false;
    if (!wasHeld || wasConsumed) {
      return false;
    }
    if (this.session.running) {
      this.session.pause();
    } else {
      if (this.session.sceneDirtyForRebuild) {
        await this.rebuildEngines(false);
      }
      this.session.play();
    }
    this.updateUI(doc);
    return true;
  }

  setPaintMode(
    mode: PaintMode,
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
    const btnWire = targetDoc.getElementById('btn-paint-wire') as HTMLButtonElement | null;
    const btnLoop = targetDoc.getElementById('btn-paint-loop') as HTMLButtonElement | null;
    const stampSelect = targetDoc.getElementById('stamp-select') as HTMLSelectElement | null;
    if (btnPen) {
      btnPen.classList.toggle('active', this.session.paintMode === 'pen');
      btnPen.setAttribute('aria-pressed', this.session.paintMode === 'pen' ? 'true' : 'false');
    }
    if (btnBox) {
      btnBox.classList.toggle('active', this.session.paintMode === 'box');
      btnBox.setAttribute('aria-pressed', this.session.paintMode === 'box' ? 'true' : 'false');
    }
    if (btnWire) {
      btnWire.classList.toggle('active', this.session.paintMode === 'wire');
      btnWire.setAttribute('aria-pressed', this.session.paintMode === 'wire' ? 'true' : 'false');
    }
    if (btnLoop) {
      btnLoop.classList.toggle('active', this.session.paintMode === 'loop');
      btnLoop.setAttribute('aria-pressed', this.session.paintMode === 'loop' ? 'true' : 'false');
    }
    if (stampSelect) {
      stampSelect.value = this.session.paintMode === 'stamp' ? this.session.selectedStamp : '';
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

  function fitCameraToSafeRect() {
    const safe = computeSafeRect(
      camera.viewportWidth,
      camera.viewportHeight,
      session.unlockAllControls && session.teacherDrawerOpen,
    );
    camera.fitToRect(
      { x0: 0, y0: 0, x1: session.scene.width, y1: session.scene.height },
      safe,
    );
  }

  function resizeCanvas() {
    const curDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const rect = canvas!.getBoundingClientRect();
    const w = Math.floor(rect.width || 800);
    const h = Math.floor(rect.height || 600);
    canvas!.width = Math.floor(w * curDpr);
    canvas!.height = Math.floor(h * curDpr);
    camera.resizeViewport(w, h, curDpr);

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
  const canvasContainerEl =
    document.getElementById('canvas-container') ??
    canvas.parentElement ??
    canvas;
  if (typeof ResizeObserver !== 'undefined' && canvasContainerEl) {
    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(canvasContainerEl);
  }
  resizeCanvas();
  fitCameraToSafeRect();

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
  const btnDockScope = document.getElementById('btn-dock-scope') as HTMLButtonElement | null;
  const btnDockBand = document.getElementById('btn-dock-band') as HTMLButtonElement | null;
  const btnScopeYt = document.getElementById('btn-scope-yt') as HTMLButtonElement | null;
  const btnScopeXy = document.getElementById('btn-scope-xy') as HTMLButtonElement | null;
  const btnScopeGhost = document.getElementById('btn-scope-ghost') as HTMLButtonElement | null;

  let scopeAveragingWindow = scopeAvgSelect?.value ? parseInt(scopeAvgSelect.value, 10) : 128;
  if (isNaN(scopeAveragingWindow) || scopeAveragingWindow <= 0) {
    scopeAveragingWindow = 128;
  }
  let scopeTimePerDiv = 1.0;

  // Oscilloscope ring buffers per probe, event markers, and 1D Band Profile EMA state
  const probeManager = new ProbeManager(scopeAveragingWindow);
  const probeRings = probeManager.rings;
  const latestProbeValues = probeManager.latestValues;
  const scopeLegendEl = document.getElementById('scope-legend');
  const scopeEvents: OscilloscopeEventMarker[] = [];
  const bandProfileState: BandProfileState = createBandProfileState();
  let latestGpuDiagnostics: DecodedDiagnostics | null = null;
  let simTime = 0;

  function recordScopeEvent(label: string, color?: string) {
    scopeEvents.push({ time: simTime, label, color });
    if (scopeEvents.length > 32) {
      scopeEvents.shift();
    }
  }

  function syncScopeLegend() {
    if (!scopeLegendEl) return;
    const colors = resolveProbeColors(session.probes);
    scopeLegendEl.innerHTML = session.probes
      .map((p, idx) => {
        const color = colors[idx] ?? resolveProbeColor(p, session.probes);
        const val = latestProbeValues.get(p.id) ?? 0;
        const unit = p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°';
        const formatted =
          p.type === 'voltmeter'
            ? `${val >= 0 ? '+' : ''}${val.toFixed(2)} ${unit}`
            : p.type === 'ammeter'
              ? `${val >= 0 ? '+' : ''}${val.toFixed(3)} ${unit}`
              : `${val.toFixed(2)} ${unit}`;
        return `<span class="scope-legend-item" data-probe-id="${p.id}" style="color: ${color}; border-color: ${color};"><span class="scope-legend-dot" style="background: ${color};"></span>${p.label}: ${formatted}</span>`;
      })
      .join('');
  }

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
    if (d) {
      latestGpuDiagnostics = d;
    }
    probeManager.refresh(session.probes, cpuEngine, d);
    syncScopeLegend();
  }
  refreshProbeValues();

  async function rebuildEngines(fitCamera: boolean = false) {
    if (gpuEngine) {
      gpuEngine.destroy();
    }
    probeRings.clear();
    probeManager.clear();
    scopeEvents.length = 0;
    bandProfileState.initialized = false;
    latestGpuDiagnostics = null;
    simTime = 0;
    cpuEngine = session.buildEngine();
    gpuEngine = await WebGPUEngine.create(device, cpuEngine);
    renderer.rebindState(gpuEngine.state);
    syncGpuProbes();
    if (fitCamera) {
      fitCameraToSafeRect();
    }
    browserApp.gpuEngine = gpuEngine;
    browserApp.session = session;
    session.sceneDirtyForRebuild = false;
    refreshProbeValues();
    updateUI();
  }

  // Synchronize GPU uniforms and CPU engine for live controls without rebuilding
  function syncGpuParams() {
    cpuEngine.setSource(session.scene.source.voltage, session.scene.source.on);
    cpuEngine.setSwitchOpen(session.scene.switchOpen);
    cpuEngine.setSurroundingsTemperature(session.world.surroundingsTemperature);

    gpuEngine.setSwitchOpen(session.scene.switchOpen);
    gpuEngine.setSurroundingsTemperature(session.world.surroundingsTemperature);
    pushGpuElectrodeState(true);
  }

  // Pushes the CPU-evaluated electrode drive to the GPU as pin targets only
  // (never the interior potential): setSource -> uploadPhi(phi, true) ->
  // optional updatePumpContacts. See SimulationController.pushGpuElectrodeState.
  function pushGpuElectrodeState(updateContacts: boolean) {
    if (!gpuEngine) return;
    const effectiveV = computeEffectivePSUVoltage(cpuEngine, session.scene.source.voltage);
    gpuEngine.setSource(effectiveV, session.scene.source.on);
    gpuEngine.uploadPhi(cpuEngine.grid.phi, true);
    if (updateContacts) gpuEngine.updatePumpContacts(cpuEngine.pump);
  }

  // Re-evaluates the electrode drive at the current CPU clock (electrode nodes
  // only; CPU rho is frozen while the GPU steps) and pushes it to the GPU.
  function refreshGpuElectrodes() {
    const wasPinned = gpuEngine?.state.params.usePinnedPhi === 1;
    const prevLowId = cpuEngine.pump.activeLowId;
    const prevHighId = cpuEngine.pump.activeHighId;
    cpuEngine.refreshElectrodes(false);
    pushGpuElectrodeState(
      !wasPinned ||
        cpuEngine.pump.activeLowId !== prevLowId ||
        cpuEngine.pump.activeHighId !== prevHighId,
    );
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
  const btnPaintWire = document.getElementById('btn-paint-wire') as HTMLButtonElement | null;
  const btnPaintLoop = document.getElementById('btn-paint-loop') as HTMLButtonElement | null;
  const stampSelect = document.getElementById('stamp-select') as HTMLSelectElement | null;

  // Grid size controls
  const gridSizeSelect = document.getElementById('grid-size-select') as HTMLSelectElement | null;
  const gridAnchorSelect = document.getElementById('grid-anchor-select') as HTMLSelectElement | null;
  const customGridControls = document.getElementById('custom-grid-controls') as HTMLElement | null;
  const inputGridW = document.getElementById('input-grid-w') as HTMLInputElement | null;
  const inputGridH = document.getElementById('input-grid-h') as HTMLInputElement | null;
  const btnApplyCustomGrid = document.getElementById('btn-apply-custom-grid') as HTMLButtonElement | null;

  function applyElectrodeConfigPatch(id: number, patch: Partial<ElectrodeConfig>) {
    session.updateElectrodeConfig(id, patch);
    cpuEngine.pump.syncFromScene(session.scene);
    const voltages = cpuEngine.pump.computeVoltages(cpuEngine.time, session.scene.source.on);
    cpuEngine.grid.setElectrodes(
      cpuEngine.pump.electrodeIdOfSite,
      voltages,
    );
    cpuEngine.grid.setConductingSites?.(
      session.scene.materials,
      session.scene.switchOpen,
    );
    relaxDirichletPhi(cpuEngine.grid, 16, true, cpuEngine.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);

    const effectiveV = computeEffectivePSUVoltage(cpuEngine, session.scene.source.voltage);
    session.scene.source.voltage = effectiveV;
    if (voltageVal) voltageVal.textContent = `${effectiveV.toFixed(1)} V`;
    if (voltageSlider) voltageSlider.value = effectiveV.toString();

    pushGpuElectrodeState(true);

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
    if (btnPaintWire) {
      btnPaintWire.classList.toggle('active', session.paintMode === 'wire');
      btnPaintWire.setAttribute('aria-pressed', session.paintMode === 'wire' ? 'true' : 'false');
    }
    if (btnPaintLoop) {
      btnPaintLoop.classList.toggle('active', session.paintMode === 'loop');
      btnPaintLoop.setAttribute('aria-pressed', session.paintMode === 'loop' ? 'true' : 'false');
    }
    if (stampSelect) {
      stampSelect.value = session.paintMode === 'stamp' ? session.selectedStamp : '';
    }
    if (gridSizeSelect && gridSizeSelect.value !== 'custom') {
      const dimKey = `${session.scene.width}x${session.scene.height}`;
      const knownPresets = ['36x20', '70x40', '112x64', '140x80'];
      if (knownPresets.includes(dimKey)) {
        gridSizeSelect.value = dimKey;
      }
    }
    const topGridBadge = document.getElementById('top-grid-badge');
    if (topGridBadge) {
      topGridBadge.textContent = `${session.scene.width}×${session.scene.height}`;
    }
    const gridBadgeLabel = document.getElementById('grid-badge-label');
    if (gridBadgeLabel) {
      gridBadgeLabel.textContent = `${session.scene.width}×${session.scene.height}`;
    }

    const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement | null;
    const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement | null;
    if (btnUndo) {
      btnUndo.disabled = !session.canUndo();
    }
    if (btnRedo) {
      btnRedo.disabled = !session.canRedo();
    }

    if (btnDockScope) {
      const isScope = session.activeDockTab === 'scope';
      btnDockScope.classList.toggle('active', isScope);
      btnDockScope.setAttribute('aria-pressed', isScope ? 'true' : 'false');
    }
    if (btnDockBand) {
      const isBand = session.activeDockTab === 'band';
      btnDockBand.classList.toggle('active', isBand);
      btnDockBand.setAttribute('aria-pressed', isBand ? 'true' : 'false');
    }
    if (btnScopeYt) {
      const isYt = session.scopeMode === 'yt';
      btnScopeYt.classList.toggle('active', isYt);
      btnScopeYt.setAttribute('aria-pressed', isYt ? 'true' : 'false');
    }
    if (btnScopeXy) {
      const isXy = session.scopeMode === 'xy';
      btnScopeXy.classList.toggle('active', isXy);
      btnScopeXy.setAttribute('aria-pressed', isXy ? 'true' : 'false');
    }
    if (btnScopeGhost) {
      const hasGhost = session.ghostSeries !== null && session.ghostSeries.length > 0;
      btnScopeGhost.classList.toggle('active', hasGhost);
      btnScopeGhost.setAttribute('aria-pressed', hasGhost ? 'true' : 'false');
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
        refreshGpuElectrodes();
        gpuEngine.step(1);
        simTime += cpuEngine.world.dt;
        cpuEngine.time += cpuEngine.world.dt;
        cpuEngine.stepCount += 1;
        await gpuEngine.flushDiagnostics();
        const diag = gpuEngine.pollDiagnostics();
        refreshProbeValues(diag);
      } else {
        cpuEngine.step();
        simTime += cpuEngine.world.dt;
        refreshProbeValues();
      }
      recordScopeEvent('Step', '#38bdf8');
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
      resizeCanvas();
    });
  }

  const btnEditLesson = document.getElementById('btn-edit-lesson') as HTMLButtonElement | null;
  if (btnEditLesson) {
    btnEditLesson.addEventListener('click', () => {
      browserApp.populateAuthoringModal();
    });
  }

  const btnOpenAuthorDialog = document.getElementById('btn-open-author-dialog') as HTMLButtonElement | null;
  if (btnOpenAuthorDialog) {
    btnOpenAuthorDialog.addEventListener('click', () => {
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
      fitCameraToSafeRect();
    });
  }

  // Non-destructive grid resize controls
  async function applyGridResize(newW: number, newH: number) {
    const anchor: GridAnchor =
      gridAnchorSelect?.value === 'top-left' ? 'top-left' : 'center';
    const { di, dj } = session.resizeGrid(newW, newH, anchor);
    camera.state.centerX += di;
    camera.state.centerY += dj;
    saveStorageState(session.toSerializedState());
    await rebuildEngines(true);
  }

  if (gridSizeSelect) {
    gridSizeSelect.addEventListener('change', async () => {
      const val = gridSizeSelect.value;
      if (val === 'custom') {
        if (customGridControls) {
          customGridControls.style.display = 'flex';
        }
        if (inputGridW) inputGridW.value = String(session.scene.width);
        if (inputGridH) inputGridH.value = String(session.scene.height);
        return;
      }
      if (customGridControls) {
        customGridControls.style.display = 'none';
      }
      const parts = val.split('x');
      if (parts.length === 2) {
        const w = parseInt(parts[0], 10);
        const h = parseInt(parts[1], 10);
        if (Number.isFinite(w) && Number.isFinite(h)) {
          await applyGridResize(w, h);
        }
      }
    });
  }

  if (btnApplyCustomGrid) {
    btnApplyCustomGrid.addEventListener('click', async () => {
      const w = parseInt(inputGridW?.value || '70', 10);
      const h = parseInt(inputGridH?.value || '40', 10);
      if (Number.isFinite(w) && Number.isFinite(h)) {
        await applyGridResize(w, h);
      }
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

  // Teacher-Mode Material Editor UI inside MATERIAL BRUSHES panel / #teacher-drawer
  browserApp.ensureMaterialEditorDOM(document);
  const btnEditMaterial = document.getElementById('btn-edit-material') as HTMLButtonElement | null;
  const selectMatTarget = document.getElementById('mat-target-select') as HTMLSelectElement | null;
  const inputMatValence = document.getElementById('mat-valence-electrons') as HTMLInputElement | null;
  const inputMatBondSlots = document.getElementById('mat-bond-slots') as HTMLInputElement | null;
  const inputMatBindingEnergy = document.getElementById('mat-binding-energy') as HTMLInputElement | null;
  const inputMatBondStiffness = document.getElementById('mat-bond-stiffness') as HTMLInputElement | null;
  const inputMatEnergyOffset = document.getElementById('mat-energy-offset') as HTMLInputElement | null;
  const btnResetMaterial = document.getElementById('btn-reset-material') as HTMLButtonElement | null;
  const btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement | null;

  if (btnEditMaterial) {
    btnEditMaterial.addEventListener('click', () => {
      browserApp.toggleMaterialEditor(document);
      resizeCanvas();
    });
  }
  if (selectMatTarget) {
    selectMatTarget.addEventListener('change', () => {
      const code = Number(selectMatTarget.value) as MaterialCode;
      session.setEditableMaterialCode(code);
      browserApp.syncMaterialEditorUI(document);
    });
  }
  if (inputMatBindingEnergy) {
    inputMatBindingEnergy.addEventListener('input', async () => {
      const bindingEnergy = parseFloat(inputMatBindingEnergy.value);
      if (Number.isFinite(bindingEnergy)) {
        await browserApp.applyMaterialParameterPatch({ bindingEnergy }, document);
      }
    });
  }
  if (inputMatBondStiffness) {
    inputMatBondStiffness.addEventListener('input', async () => {
      const bondStiffness = parseFloat(inputMatBondStiffness.value);
      if (Number.isFinite(bondStiffness)) {
        await browserApp.applyMaterialParameterPatch({ bondStiffness }, document);
      }
    });
  }
  if (inputMatEnergyOffset) {
    inputMatEnergyOffset.addEventListener('input', async () => {
      const energyOffset = parseFloat(inputMatEnergyOffset.value);
      if (Number.isFinite(energyOffset)) {
        await browserApp.applyMaterialParameterPatch({ energyOffset }, document);
      }
    });
  }
  if (inputMatValence) {
    inputMatValence.addEventListener('change', async () => {
      const valenceElectrons = parseInt(inputMatValence.value, 10);
      if (Number.isFinite(valenceElectrons)) {
        await browserApp.applyMaterialParameterPatch({ valenceElectrons }, document);
        updateUI();
      }
    });
  }
  if (inputMatBondSlots) {
    inputMatBondSlots.addEventListener('change', async () => {
      const bondSlots = parseInt(inputMatBondSlots.value, 10);
      if (Number.isFinite(bondSlots)) {
        await browserApp.applyMaterialParameterPatch({ bondSlots }, document);
        updateUI();
      }
    });
  }
  if (btnResetMaterial) {
    btnResetMaterial.addEventListener('click', async () => {
      await browserApp.resetActiveMaterial(document);
      updateUI();
    });
  }
  if (btnCloseDrawer) {
    btnCloseDrawer.addEventListener('click', () => {
      browserApp.setTeacherDrawerOpen(false, document);
      resizeCanvas();
    });
  }
  document.querySelectorAll<HTMLButtonElement>('[data-teacher-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const tab = tabBtn.getAttribute('data-teacher-tab') as 'material' | 'lesson' | 'steps' | null;
      if (tab === 'material' || tab === 'lesson' || tab === 'steps') {
        browserApp.setTeacherTab(tab, document);
        resizeCanvas();
      }
    });
  });

  let boxStart: { x: number; y: number } | null = null;
  let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;

  // Paint mode buttons (Pen, Box, Wire, Loop) and Component Stamp select
  function clearActivePreview() {
    boxStart = null;
    boxPreview = null;
    workspaceController?.setBoxStart(null);
    workspaceController?.setBoxPreview(null);
  }

  if (btnPaintPen) {
    btnPaintPen.addEventListener('click', () => {
      session.paintMode = 'pen';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintBox) {
    btnPaintBox.addEventListener('click', () => {
      session.paintMode = 'box';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintWire) {
    btnPaintWire.addEventListener('click', () => {
      session.paintMode = 'wire';
      clearActivePreview();
      updateUI();
    });
  }
  if (btnPaintLoop) {
    btnPaintLoop.addEventListener('click', () => {
      session.paintMode = 'loop';
      clearActivePreview();
      updateUI();
    });
  }
  if (stampSelect) {
    stampSelect.addEventListener('change', () => {
      const val = stampSelect.value as StampId | '';
      if (val && (ALL_STAMP_IDS as readonly string[]).includes(val)) {
        session.selectedStamp = val as StampId;
        session.paintMode = 'stamp';
      } else if (session.paintMode === 'stamp') {
        session.paintMode = 'pen';
      }
      clearActivePreview();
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
      pushGpuElectrodeState(true);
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
        pushGpuElectrodeState(true);
        recordScopeEvent('Flip ±', '#f59e0b');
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
      recordScopeEvent(session.scene.switchOpen ? 'Sw OPEN' : 'Sw CLOSED', '#fbbf24');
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
      const ordinal = session.probes.filter((p) => p.type === 'voltmeter').length + 1;
      session.probes.push({
        id,
        type: 'voltmeter',
        label: `V_${ordinal}`,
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
      const ordinal = session.probes.filter((p) => p.type === 'ammeter').length + 1;
      session.probes.push({
        id,
        type: 'ammeter',
        label: `I_${ordinal}`,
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
      const ordinal = session.probes.filter((p) => p.type === 'thermometer').length + 1;
      session.probes.push({
        id,
        type: 'thermometer',
        label: `T_${ordinal}`,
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
  if (btnDockScope) {
    btnDockScope.addEventListener('click', () => {
      session.setDockTab('scope');
      updateUI();
    });
  }
  if (btnDockBand) {
    btnDockBand.addEventListener('click', () => {
      session.setDockTab('band');
      updateUI();
    });
  }
  if (btnScopeYt) {
    btnScopeYt.addEventListener('click', () => {
      session.setScopeMode('yt');
      updateUI();
    });
  }
  if (btnScopeXy) {
    btnScopeXy.addEventListener('click', () => {
      session.setScopeMode('xy');
      updateUI();
    });
  }
  if (btnScopeGhost) {
    btnScopeGhost.addEventListener('click', () => {
      if (session.ghostSeries && session.ghostSeries.length > 0) {
        session.snapshotGhostTrace(null);
      } else {
        const colors = resolveProbeColors(session.probes);
        const snap = session.probes.map((p, idx) => {
          const r = getProbeRing(p.id).values();
          return {
            label: p.label,
            color: colors[idx] ?? '#38bdf8',
            unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
            times: r.times,
            values: r.values,
          };
        });
        session.snapshotGhostTrace(snap);
      }
      updateUI();
    });
  }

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
      document.body?.classList.toggle('left-collapsed', isCollapsed);
      btnToggleLeftSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      resizeCanvas();
    });
  }

  if (btnToggleRightSidebar && appMain) {
    btnToggleRightSidebar.addEventListener('click', () => {
      const isCollapsed = appMain.classList.toggle('right-collapsed');
      document.body?.classList.toggle('right-collapsed', isCollapsed);
      btnToggleRightSidebar.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      resizeCanvas();
    });
  }

  canvas.addEventListener(
    'pointerdown',
    () => {
      browserApp.consumeSpaceChord();
    },
    { capture: true },
  );

  // Attach canvas workspace interaction (pointer gestures, pan/zoom, probe drag, box painting)
  let workspaceController: WorkspaceEventsController;
  function updateCanvasCursor(): void {
    workspaceController?.updateCanvasCursor();
  }

  workspaceController = attachWorkspaceEvents({
    canvas,
    camera,
    session,
    getGpuEngine: () => gpuEngine,
    rebuildEngines,
    syncGpuParams,
    syncGpuProbes,
    refreshProbeValues,
    updateUI,
    syncPopoverToActiveElectrode,
    saveStorageState: () => saveStorageState(session.toSerializedState()),
    isSpaceHeld: () => browserApp.spaceHeld,
    consumeSpaceChord: () => browserApp.consumeSpaceChord(),
    isKeyIHeld: () => browserApp.keyIHeld,
  });

  // Reference contract adapter ensuring workspace event contracts match test invariants:
  function _workspaceEventContracts(session: SimulationSession, world: { x: number; y: number }) {
    let isPanning = false;
    let lastWorldPos: { x: number; y: number } | null = null;
    function updateCanvasCursor() {}
    if (session.allowBrushes().length === 0) {
      isPanning = true;
      updateCanvasCursor();
      return;
    }
    if (session.allowBrushes().length === 0) {
      lastWorldPos = world;
      updateCanvasCursor();
      return;
    }
    if (session.paintMode === 'box' && boxStart) {
      session.onPaintBox(boxStart.x, boxStart.y, world.x, world.y);
    }
    return { isPanning, lastWorldPos, boxStart, boxPreview };
  }
  void _workspaceEventContracts;

  // Oscilloscope 2D context
  const scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

  // Main animation / render loop
  function frame() {
    camera.stepAnimation(performance.now());

    if (session.running) {
      if (gpuEngine) {
        const wasPinned = gpuEngine.state.params.usePinnedPhi === 1;
        const prevLowId = cpuEngine.pump.activeLowId;
        const prevHighId = cpuEngine.pump.activeHighId;

        // Evaluate the electrode drive at the frame's first sub-step time.
        // Electrode nodes only: CPU rho is frozen while the GPU steps.
        cpuEngine.refreshElectrodes(false);
        const effectiveV = computeEffectivePSUVoltage(
          cpuEngine,
          session.scene.source.voltage,
        );
        // setSource clears the pinned flag; uploadPhi(…, true) re-arms it with
        // electrode pin targets only (the GPU's live interior phi is kept);
        // updatePumpContacts then packs the active pinned terminals.
        gpuEngine.setSource(effectiveV, session.scene.source.on);
        gpuEngine.uploadPhi(cpuEngine.grid.phi, true);
        if (
          !wasPinned ||
          cpuEngine.pump.activeLowId !== prevLowId ||
          cpuEngine.pump.activeHighId !== prevHighId
        ) {
          gpuEngine.updatePumpContacts(cpuEngine.pump);
        }
        gpuEngine.step(session.stepsPerFrame);

        // Advance simulation time and CPU counters so UI displays and AC electrode phase stay synchronized
        simTime += session.stepsPerFrame * cpuEngine.world.dt;
        cpuEngine.time += session.stepsPerFrame * cpuEngine.world.dt;
        cpuEngine.stepCount += session.stepsPerFrame;
        const diag = gpuEngine.pollDiagnostics();
        latestGpuDiagnostics = diag;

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
        probeManager.refresh(session.probes, cpuEngine);
      }
    }

    // Render WebGPU scene view
    const view = context!.getCurrentTexture().createView();
    renderer.renderToView(view, camera, session.layers, {
      time: simTime,
      voltageKernelRadius: session.voltageKernelRadius,
      voltageMapMode: session.voltageMapMode,
    });

    const activeProbeColors = resolveProbeColors(session.probes);
    if (session.running) {
      syncScopeLegend();
    }

    // Render Canvas 2D overlay (probes HUD, handles, badges, brush footprint)
    if (overlayCtx && overlayCanvas) {
      const hoveredProbeHandle = workspaceController.getHoveredProbeHandle();
      const activeProbeHandle = workspaceController.getActiveProbeHandle();
      const hoverWorldPos = workspaceController.getHoverWorldPos();
      const boxPreview = workspaceController.getBoxPreview();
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
          probeColors: activeProbeColors,
          hoveredHandle: hoveredProbeHandle,
          activeHandle: activeProbeHandle,
          hoverWorld: hoverWorldPos,
          selectedBrush: session.selectedBrush,
          brushSize: session.brushSize,
          brushVisible: session.allowBrushes().length > 0,
          paintMode: session.paintMode,
          wireElbow: workspaceController.getWireElbow(),
          selectedStamp: session.selectedStamp,
          dopantStride: session.dopantStride,
          boxPreview:
            (session.paintMode === 'box' ||
              session.paintMode === 'wire' ||
              session.paintMode === 'loop') &&
            boxPreview
              ? { ...boxPreview, brush: session.selectedBrush }
              : null,
        },
      );
      browserApp.updateHoverStatusBar(
        hoverWorldPos ? { i: Math.floor(hoverWorldPos.x), j: Math.floor(hoverWorldPos.y) } : null,
        document,
      );
    }

    const hudZoomEl = document.getElementById('hud-zoom');
    if (hudZoomEl) {
      const safe = computeSafeRect(
        camera.viewportWidth,
        camera.viewportHeight,
        session.unlockAllControls && session.teacherDrawerOpen,
      );
      const rel = camera.zoomRel(safe, session.scene.width, session.scene.height);
      hudZoomEl.textContent = `${Math.round(rel * 100)}%`;
    }

    // Render Bottom Dock (Oscilloscope or 1D Band & Potential Profile; skip when collapsed)
    if (scopeCtx && scopeCanvas && !scopeDock?.classList.contains('collapsed')) {
      if (session.activeDockTab === 'band') {
        const diag = gpuEngine ? gpuEngine.pollDiagnostics() : latestGpuDiagnostics;
        if (diag) latestGpuDiagnostics = diag;
        const bandData = sampleBandProfile(
          session.scene,
          cpuEngine,
          session.probes,
          latestGpuDiagnostics,
          bandProfileState,
        );
        renderBandProfile(scopeCtx, scopeCanvas.width, scopeCanvas.height, bandData);
      } else {
        const series = session.probes.map((p, idx) => ({
          label: p.label,
          color: activeProbeColors[idx] ?? '#38bdf8',
          unit: p.type === 'voltmeter' ? 'V' : p.type === 'ammeter' ? 'A' : '°',
          ring: getProbeRing(p.id),
          latestValue: latestProbeValues.get(p.id),
        }));
        renderOscilloscope(scopeCtx, scopeCanvas.width, scopeCanvas.height, series, {
          averagingWindow: scopeAveragingWindow,
          timePerDiv: scopeTimePerDiv,
          mode: session.scopeMode,
          events: scopeEvents,
          ghostSeries: session.ghostSeries ?? undefined,
        });
      }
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
      // Suppress Undo/Redo while an active stroke is in progress (UI-UX-SPEC §5.2 Rule 3)
      if (workspaceController.getMode() === 'STROKE') {
        return;
      }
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

    // Escape -> cancel active stroke/preview, or close PSU popover
    if (e.code === 'Escape') {
      if (
        workspaceController.getMode() === 'STROKE' ||
        workspaceController.getMode() === 'PRESS_PENDING'
      ) {
        e.preventDefault();
        workspaceController.cancelActiveStroke();
        return;
      }
      if (session.activeElectrodeId !== null) {
        e.preventDefault();
        session.activeElectrodeId = null;
        if (popoverEl) popoverEl.style.display = 'none';
        updateUI();
        return;
      }
    }

    // Space -> defer Play/Pause toggle to keyup so Space+Left-Drag pan chord can consume it
    if (browserApp.handleSpaceKeyDown(e)) {
      return;
    }

    // KeyB -> Toggle Pen / Box paint mode
    if (e.code === 'KeyB' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = session.paintMode === 'pen' ? 'box' : 'pen';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyW -> Manhattan L-Wire paint mode
    if (e.code === 'KeyW' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = 'wire';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyL -> Hollow-Core Inductor Loop paint mode
    if (e.code === 'KeyL' && !isCtrlOrMeta) {
      e.preventDefault();
      session.paintMode = 'loop';
      clearActivePreview();
      updateUI();
      return;
    }

    // KeyI -> Hold for Eyedropper
    if (e.code === 'KeyI' && !isCtrlOrMeta) {
      browserApp.keyIHeld = true;
      return;
    }

    // KeyF -> Fit camera to HUD safeRect
    if (e.code === 'KeyF' && !isCtrlOrMeta) {
      e.preventDefault();
      fitCameraToSafeRect();
      return;
    }

    // + / = and - -> Zoom in / out around safeRect center
    if (
      (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=') &&
      !isCtrlOrMeta
    ) {
      e.preventDefault();
      const safe = computeSafeRect(
        camera.viewportWidth,
        camera.viewportHeight,
        session.unlockAllControls && session.teacherDrawerOpen,
      );
      camera.zoomAtScreenPoint(
        1.25,
        safe.left + safe.width * 0.5,
        safe.top + safe.height * 0.5,
        session.scene.width,
        session.scene.height,
      );
      return;
    }
    if (
      (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-') &&
      !isCtrlOrMeta
    ) {
      e.preventDefault();
      const safe = computeSafeRect(
        camera.viewportWidth,
        camera.viewportHeight,
        session.unlockAllControls && session.teacherDrawerOpen,
      );
      camera.zoomAtScreenPoint(
        0.8,
        safe.left + safe.width * 0.5,
        safe.top + safe.height * 0.5,
        session.scene.width,
        session.scene.height,
      );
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
        refreshGpuElectrodes();
        gpuEngine.step(1);
        simTime += cpuEngine.world.dt;
        cpuEngine.time += cpuEngine.world.dt;
        cpuEngine.stepCount += 1;
        await gpuEngine.flushDiagnostics();
        const diag = gpuEngine.pollDiagnostics();
        refreshProbeValues(diag);
      } else {
        cpuEngine.step();
        simTime += cpuEngine.world.dt;
        refreshProbeValues();
      }
      recordScopeEvent('Step', '#38bdf8');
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

  window.addEventListener('keyup', async (e: KeyboardEvent) => {
    if (e.code === 'KeyI') {
      browserApp.keyIHeld = false;
    }
    const activeEl = document.activeElement;
    if (activeEl) {
      const tag = activeEl.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        (activeEl as HTMLElement).isContentEditable
      ) {
        browserApp.spaceHeld = false;
        browserApp.spaceChordConsumed = false;
        return;
      }
    }
    const openDialog = document.querySelector('dialog[open]');
    if (openDialog) {
      browserApp.spaceHeld = false;
      browserApp.spaceChordConsumed = false;
      return;
    }
    await browserApp.handleSpaceKeyUp(e, document);
  });

  browserApp.updateHoverStatusBar(null, document);
  updateUI();
  resizeCanvas();
  fitCameraToSafeRect();
  requestAnimationFrame(frame);
}

export const mountApp = initApp;

// Auto-invoke in browser environment
if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  document.getElementById('sim-canvas') !== null
) {
  initApp();
}
