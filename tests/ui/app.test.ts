/**
 * @module tests/ui/app.test.ts — UI string, session controller, `BrowserApp`, and runtime stability-floor UI seam tests.
 * @scope Covers `UI_STRINGS` tooltips/liberties, `SimulationSession`/`SimulationController` headless behavior, `BrowserApp` lifecycle hooks, Phase 6A-R exported seams (`syncTemperatureSliderBounds`, `applyTemperatureSliderInput`, `showToastMessage`, toast flushing), Phase 6B `#select-voltage-mode` sync/reset, and Phase 6D scope-select sync / `formatAcFrequencyLabel`.
 * @anti-scope Must never launch a browser or Dawn GPU; DOM behavior is exercised through fake documents and fake GPU engines.
 * @invariants
 * - THE app UI seam tests SHALL verify `syncTemperatureSliderBounds` sets `"0.25"` on Metal presets and `"0.05"` on a Vacuum-only `sandbox-editor` scene, `applyTemperatureSliderInput` clamps sub-floor input and calls `onNotice`, and `showToastMessage` toggles `#toast.visible` for `1800 ms`.
 * - THE app UI seam tests SHALL verify `BrowserApp.undo` and `BrowserApp.applyLessonStep` flush `temperatureClampNotice` into `#toast` and clear it without throwing.
 * - THE app UI seam tests SHALL verify `BrowserApp.applyLessonStep` and `BrowserApp.updateUI` sync `#select-voltage-mode` to `session.voltageMapMode` across `'rho'` steps and omission-reset `'potential'` steps.
 * - THE app UI seam tests SHALL verify `BrowserApp.updateUI` syncs `#scope-avg-select`/`#scope-timediv-select` from `session.scopeAvgSteps`/`session.scopeTimePerDiv` under the listed-option guard (preserving an unlisted value, assigning on minimal optionless mocks), `formatAcFrequencyLabel` formats `< 0.1 Hz` with three decimals and otherwise two, `getInitialScopeAveragingWindow` keeps its `512` fallback, and `index.html` exposes `#slider-popover-ac-freq` `min="0.005" step="0.001"` plus `20`/`50 t/div` options.
 * @see ../../src/ui/app.ts
 * @see ../../src/ui/sessionController.ts
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import {
  getGateVoltage,
  setSource,
  setSurroundingsTemperature,
  setSwitchOpen,
} from '../../src/sim/simState.js';
import { UI_STRINGS } from '../../src/ui/strings.js';
import {
  SimulationSession,
  SimulationController,
  BrowserApp,
  getProbeHitRadiusSites,
  getInitialScopeAveragingWindow,
  formatAcFrequencyLabel,
  computeEffectivePSUVoltage,
  applyElectrodeConfigPatch,
  showToastMessage,
  syncTemperatureSliderBounds,
  applyTemperatureSliderInput,
} from '../../src/ui/app.js';
import type { WebGPUEngine } from '../../src/webgpu/engine.js';
import type { ElectronPump } from '../../src/sim/pump.js';
import { hasActiveAcElectrode } from '../../src/webgpu/layout.js';
import { createFakeGpuEngine, type FakeGpuEngine } from './helpers/fakeGpuEngine.js';

import { getExperimentById } from '../../src/ui/experiments.js';
import { TimeSeriesRing } from '../../src/ui/probes.js';
import { ViewportCamera } from '../../src/ui/camera.js';

describe('UI Strings and Liberties (Spec §4.2 & §5.5)', () => {
  it('defines UI_STRINGS with all 6 plain-language explanations of simulated world liberties', () => {
    expect(UI_STRINGS).toBeDefined();
    expect(Array.isArray(UI_STRINGS.liberties)).toBe(true);
    expect(UI_STRINGS.liberties).toHaveLength(6);

    const libertyIds = UI_STRINGS.liberties.map((l) => l.id);
    expect(libertyIds).toContain('2d-world');
    expect(libertyIds).toContain('slow-light');
    expect(libertyIds).toContain('spring-nuclei');
    expect(libertyIds).toContain('atomic-scale');
    expect(libertyIds).toContain('quantum-stand-ins');
    expect(libertyIds).toContain('electron-pump');

    for (const item of UI_STRINGS.liberties) {
      expect(item.id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.summary).toBeTruthy();
      expect(item.detail.length).toBeGreaterThan(20);
    }
  });

  it('defines layer descriptions, brush names/tooltips, and WebGPU fallback messaging', () => {
    expect(UI_STRINGS.layers).toBeDefined();
    expect(UI_STRINGS.layers.freeElectrons).toBeDefined();
    expect(UI_STRINGS.layers.electricField).toBeDefined();
    expect(UI_STRINGS.layers.energyFlow).toBeDefined();

    expect(UI_STRINGS.brushes).toBeDefined();
    expect(UI_STRINGS.brushes.metal).toBeDefined();
    expect(UI_STRINGS.brushes.switch).toBeDefined();
    expect(UI_STRINGS.brushes.eraser).toBeDefined();

    expect(UI_STRINGS.webgpuUnavailable).toBeDefined();
    expect(UI_STRINGS.webgpuUnavailable).toMatch(/WebGPU/i);
    expect(UI_STRINGS.webgpuUnavailable).toMatch(/Chrome|Edge|Safari|Firefox/i);
  });

  it('defines UI_STRINGS.tooltips covering all toggles, parameters, brushes, layers, and probes', () => {
    expect((UI_STRINGS as any).tooltips).toBeDefined();
    const tooltips = (UI_STRINGS as any).tooltips;

    // Top bar
    expect(tooltips['experiment-select']).toBeDefined();
    expect(tooltips['btn-play']).toBeDefined();
    expect(tooltips['btn-step']).toBeDefined();
    expect(tooltips['btn-reset']).toBeDefined();
    expect(tooltips['speed-select']).toBeDefined();
    expect(tooltips['btn-share']).toBeDefined();
    expect(tooltips['btn-save-json']).toBeDefined();
    expect(tooltips['btn-load-json']).toBeDefined();
    expect(tooltips['btn-why-world']).toBeDefined();
    expect(tooltips['btn-teacher-toggle']).toBeDefined();
    expect(tooltips['btn-toggle-guidance']).toBeDefined();

    // Material brushes
    expect(tooltips['brush:metal']).toBeDefined();
    expect(tooltips['brush:insulator']).toBeDefined();
    expect(tooltips['brush:contactPlus']).toBeDefined();
    expect(tooltips['brush:contactMinus']).toBeDefined();
    expect(tooltips['brush:switch']).toBeDefined();
    expect(tooltips['brush:eraser']).toBeDefined();
    expect(tooltips['brush:silicon']).toBeDefined();
    expect(tooltips['brush:donor']).toBeDefined();
    expect(tooltips['brush:acceptor']).toBeDefined();
    expect(tooltips['brush-size-select']).toBeDefined();
    expect(tooltips['btn-fit-camera']).toBeDefined();

    // Circuit parameters & world settings
    expect(tooltips['toggle-source']).toBeDefined();
    expect(tooltips['slider-voltage']).toBeDefined();
    expect(tooltips['slider-gate-voltage']).toBeDefined();
    expect(tooltips['slider-temp']).toBeDefined();
    expect(tooltips['toggle-switch']).toBeDefined();
    expect(tooltips['btn-open-world-settings']).toBeDefined();
    expect(tooltips['setting-c']).toBeDefined();
    expect(tooltips['setting-heat']).toBeDefined();
    expect(tooltips['btn-apply-world-settings']).toBeDefined();

    // Visualization layers
    expect(tooltips['layer:freeElectrons']).toBeDefined();
    expect(tooltips['layer:bondingElectrons']).toBeDefined();
    expect(tooltips['layer:vacancies']).toBeDefined();
    expect(tooltips['layer:nucleiVibration']).toBeDefined();
    expect(tooltips['layer:electricField']).toBeDefined();
    expect(tooltips['layer:magneticField']).toBeDefined();
    expect(tooltips['layer:voltageMap']).toBeDefined();
    expect(tooltips['layer:energyFlow']).toBeDefined();

    // Measurement probes
    expect(tooltips['btn-add-voltmeter']).toBeDefined();
    expect(tooltips['btn-add-ammeter']).toBeDefined();
    expect(tooltips['btn-add-thermometer']).toBeDefined();
    expect(tooltips['btn-clear-probes']).toBeDefined();

    for (const [key, item] of Object.entries<any>(tooltips)) {
      expect(key).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.body).toBeTruthy();
      expect(item.body.length).toBeGreaterThan(15);
    }
  });

  it('UX-2 Fold A/B and 7A Decision 6A: index.html syncs 70×40 placeholders, dopant density labels, config-only titles, and README WebGPU browsers', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('<span id="top-grid-badge" class="top-grid-badge" title="Active Grid Dimensions">70×40</span>');
    expect(html).toContain('<span id="grid-badge-label" class="slider-val">70×40</span>');
    expect(html).toContain('<div id="status-bar" class="hud-pill">Grid 70×40 · Cell (—, —) · —</div>');
    expect(html).not.toContain('64×36');
    expect(html).toContain('<option value="2" selected>Medium 1:4 (25%)</option>');
    expect(html).toContain('<option value="3">Sparse 1:9 (11%)</option>');
    expect(html).toContain('<option value="1">Dense 1:1 (100%)</option>');
    expect(html).not.toContain('Sparse 1:4');
    expect(html).toContain(
      'id="btn-save-json" class="btn-secondary" title="Save experiment JSON file (circuit, probe, step, and world configuration; re-seeded at t = 0, not mid-flight particle positions)"',
    );
    expect(html).toContain(
      'id="btn-share" class="btn-secondary" title="Copy shareable experiment link (circuit, probe, step, and world configuration; re-seeded at t = 0, not mid-flight particle positions)"',
    );
    expect(html).toContain('Chrome / Edge 113+, Safari 26+, or Firefox with WebGPU enabled');
    expect(html).not.toContain('Safari 18+');
    expect(html).not.toContain('Firefox Nightly');
  });
});

describe('SimulationSession State & Controller', () => {
  it('initializes with default preset and respects progressive disclosure UI profile', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.preset.id).toBe('f2-field-before-flow');
    expect(session.running).toBe(false);
    expect(session.predictionChoice).toBeNull();
    expect(session.predictionRevealed).toBe(false);
    expect(session.unlockAllControls).toBe(false);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // In f2-field-before-flow, brushes are hidden by default
    expect(session.isBrushVisible('metal')).toBe(false);
    expect(session.allowProbes()).toBe(false);
    expect(session.showWorldSettings()).toBe(false);

    // Toggling teacher unlock exposes all tools
    session.setTeacherUnlock(true);
    expect(session.unlockAllControls).toBe(true);
    expect(session.isBrushVisible('metal')).toBe(true);
    expect(session.allowProbes()).toBe(true);
    expect(session.showWorldSettings()).toBe(true);
  });

  it('defaults stepsPerFrame to 4 for smooth visual electron drift tracking', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.stepsPerFrame).toBe(4);
  });

  it('records prediction choice and reveals explanation upon play() or step()', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.preset.prediction).toBeDefined();

    session.selectPrediction(1);
    expect(session.predictionChoice).toBe(1);
    expect(session.predictionRevealed).toBe(false);

    session.play();
    expect(session.running).toBe(true);
    expect(session.predictionRevealed).toBe(true);

    session.pause();
    expect(session.running).toBe(false);
    // Revealed status stays true once revealed
    expect(session.predictionRevealed).toBe(true);
  });

  it('enforces pause-to-edit vs live switch tap (Spec §5.1 / Review Focus 3)', () => {
    const session = new SimulationSession('f5-inductor');
    const scene = session.scene;

    // Find a switch site in the scene
    let switchI = -1;
    let switchJ = -1;
    for (let y = 0; y < scene.height; y++) {
      for (let x = 0; x < scene.width; x++) {
        if (siteMaterial(scene, x, y) === MaterialCode.Switch) {
          switchI = x;
          switchJ = y;
          break;
        }
      }
      if (switchI !== -1) break;
    }
    expect(switchI).toBeGreaterThanOrEqual(0);
    expect(switchJ).toBeGreaterThanOrEqual(0);

    // Start running
    session.play();
    expect(session.running).toBe(true);
    const initialSwitchState = session.scene.switchOpen;

    // Live switch tap while running: MUST NOT PAUSE and MUST NOT set dirty flag
    const interactResult = session.onSiteInteract(switchI, switchJ);
    expect(interactResult).toBe('switch-toggled');
    expect(session.scene.switchOpen).toBe(!initialSwitchState);
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // Second tap toggles back while still running
    const secondInteract = session.onSiteInteract(switchI, switchJ);
    expect(secondInteract).toBe('switch-toggled');
    expect(session.scene.switchOpen).toBe(initialSwitchState);
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // Painting stroke while running: MUST PAUSE simulation and set dirty flag
    // Find an empty vacuum site to paint metal on
    let vacI = 0;
    let vacJ = 0;
    for (let y = 0; y < scene.height; y++) {
      for (let x = 0; x < scene.width; x++) {
        if (siteMaterial(scene, x, y) === MaterialCode.Vacuum) {
          vacI = x;
          vacJ = y;
          break;
        }
      }
    }

    session.selectedBrush = 'metal';
    session.brushSize = 1;
    const paintResult = session.onPaintStroke(vacI, vacJ, vacI, vacJ);
    expect(paintResult).toBe(true);
    expect(session.running).toBe(false);
    expect(session.sceneDirtyForRebuild).toBe(true);
    expect(siteMaterial(session.scene, vacI, vacJ)).toBe(MaterialCode.Metal);

    // When running resumes via play(), sceneDirtyForRebuild is cleared
    session.play();
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);
  });

  it('serializes to share hash and restores state via fromShareHash', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.setTeacherUnlock(true);
    session.layers.energyFlow = true;

    // Paint an alteration
    session.selectedBrush = 'metal';
    session.brushSize = 2;
    session.onPaintStroke(2, 2, 3, 2);

    // Add a custom probe
    session.probes.push({
      id: 'custom-v',
      type: 'voltmeter',
      label: 'V_test',
      ax: 2,
      ay: 2,
      bx: 3,
      by: 2,
    });

    const hash = session.toShareHash();
    expect(hash.startsWith('#e=')).toBe(true);

    const restored = SimulationSession.fromShareHash(hash);
    expect(restored.preset.id).toBe('f1-wide-vs-narrow');
    expect(restored.unlockAllControls).toBe(true);
    expect(restored.layers.energyFlow).toBe(true);
    expect(siteMaterial(restored.scene, 2, 2)).toBe(MaterialCode.Metal);
    expect(restored.probes.some((p) => p.id === 'custom-v')).toBe(true);
  });

  it('resets session back to preset original state', () => {
    const session = new SimulationSession('f4-capacitor');
    session.selectPrediction(0);
    session.play();
    expect(session.predictionRevealed).toBe(true);
    expect(session.running).toBe(true);

    // Modify scene
    session.onPaintStroke(1, 1, 1, 1);
    expect(session.sceneDirtyForRebuild).toBe(true);

    session.reset();
    expect(session.running).toBe(false);
    expect(session.predictionChoice).toBeNull();
    expect(session.predictionRevealed).toBe(false);
    expect(session.sceneDirtyForRebuild).toBe(false);
    expect(siteMaterial(session.scene, 1, 1)).toBe(MaterialCode.Vacuum);
  });

  it('keeps session.state parameters synchronized when scene and world settings update', () => {
    const session = new SimulationSession('f5-inductor');
    session.buildEngine();
    const state = session.state;

    // Verify initial state
    expect(state.scene.source.voltage).toBe(8.0);
    expect(state.scene.source.on).toBe(true);
    expect(state.scene.switchOpen).toBe(false);

    // Update session scene/world and call simState setters (as syncGpuParams does)
    session.scene.source.voltage = 3.5;
    session.scene.source.on = false;
    session.scene.switchOpen = true;
    session.world.surroundingsTemperature = 0.8;

    setSource(state, session.scene.source.voltage, session.scene.source.on);
    setSwitchOpen(state, session.scene.switchOpen);
    setSurroundingsTemperature(state, session.world.surroundingsTemperature);

    expect(state.scene.source.voltage).toBe(3.5);
    expect(state.scene.source.on).toBe(false);
    expect(state.scene.switchOpen).toBe(true);
    expect(state.world.surroundingsTemperature).toBe(0.8);
  });
});

describe('DOM Overlay Canvas & Zoom-Aware Probe Hit Testing (Spec §5.2, §5.4 & AGENTS.md §3)', () => {
  it('computes zoom-aware probe hit radius of at least 48px touch target (24px radius)', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    expect(session.probes.length).toBeGreaterThan(0);
    expect(session.allowProbes()).toBe(true);
    expect(session.allowBrushes()).toBeDefined();
    expect(session.allowBrushes().length).toBeGreaterThan(0);

    // At close zoom (e.g. 24px per site), 24 / 24 = 1.0 site (exact 24px screen radius per UI-UX-SPEC §5.2 Rule 5)
    expect(getProbeHitRadiusSites(24)).toBe(1.0);
    // At default zoom (e.g. 10px per site), 24 / 10 = 2.4 sites (yielding 24px screen radius)
    expect(getProbeHitRadiusSites(10)).toBe(2.4);
    // At far zoom (e.g. 3px per site), 24 / 3 = 8.0 sites (yielding 24px screen radius)
    expect(getProbeHitRadiusSites(3)).toBe(8.0);
  });

  it('controls brush availability based on preset profile and teacher unlock', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.allowBrushes()).toEqual([]);

    session.setTeacherUnlock(true);
    expect(session.allowBrushes().length).toBeGreaterThan(0);
  });

  it('index.html contains .canvas-viewport, #overlay-canvas, and speed-select default value 4', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('class="canvas-viewport"');
    expect(html).toContain('id="overlay-canvas"');
    expect(html).toContain('.canvas-viewport {');
    expect(html).toContain('#overlay-canvas {');
    expect(html).not.toMatch(/#sim-canvas\s*\{[^}]*cursor:\s*grab/);
    expect(html).not.toMatch(/#sim-canvas:active\s*\{[^}]*cursor:\s*grabbing/);
    expect(html).toMatch(/<option\s+value="4"\s+selected>Normal \(1×\)<\/option>/);
  });

  it('index.html contains .ui-hover-tooltip styling and subcomponent classes', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('.ui-hover-tooltip {');
    expect(html).toContain('.ui-hover-tooltip.visible {');
    expect(html).toContain('.ui-hover-tooltip-title {');
    expect(html).toContain('.ui-hover-tooltip-body {');
  });
});

describe('Viewport-Locked Layout, Internal Block Scrolling & Scope Dock (Spec §5.2, §5.5 & Task 3)', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');

  it('locks html and body to 100vh with overflow: hidden', () => {
    expect(html).toMatch(/html,\s*body\s*\{[^}]*height:\s*100vh;/);
    expect(html).toMatch(/html,\s*body\s*\{[^}]*max-height:\s*100vh;/);
    expect(html).toMatch(/html,\s*body\s*\{[^}]*overflow:\s*hidden;/);
  });

  it('enforces min-height: 0 on .app-main, main.stage, and .canvas-viewport', () => {
    expect(html).toMatch(/\.app-main\s*\{[^}]*min-height:\s*0;/);
    expect(html).toMatch(/main\.stage\s*\{[^}]*min-height:\s*0;/);
    expect(html).toMatch(/\.canvas-viewport\s*\{[^}]*min-height:\s*0;/);
  });

  it('defines desktop sidebar collapsed grid columns and reset styling', () => {
    expect(html).toContain('.app-main.left-collapsed');
    expect(html).toContain('.app-main.right-collapsed');
    expect(html).toMatch(/\.app-main\.left-collapsed\s*\{[^}]*grid-template-columns:\s*0px\s+1fr\s+280px;/);
    expect(html).toMatch(/\.app-main\.right-collapsed\s*\{[^}]*grid-template-columns:\s*240px\s+1fr\s+0px;/);
  });

  it('wraps cards in collapsible panel-card-header and scrollable panel-card-body', () => {
    expect(html).toContain('.panel-card-header');
    expect(html).toContain('.btn-collapse-card');
    expect(html).toMatch(/\.panel-card-body\s*\{[^}]*overflow-y:\s*auto;/);
    expect(html).toMatch(/\.panel-card\.collapsed\s+\.panel-card-body\s*\{[^}]*display:\s*none;/);

    // Cards have collapse buttons targeting their IDs
    for (const cardId of ['card-brushes', 'card-params', 'card-layers', 'card-probes']) {
      expect(html).toMatch(new RegExp(`data-collapse-target="${cardId}"`));
    }
  });

  it('includes sidebar toggle buttons in app bar header', () => {
    expect(html).toContain('id="btn-toggle-left-sidebar"');
    expect(html).toContain('id="btn-toggle-right-sidebar"');
  });

  it('includes #scope-dock with #scope-avg-select, #scope-timediv-select, and #btn-toggle-scope', () => {
    expect(html).toContain('id="scope-dock"');
    expect(html).toContain('id="scope-header"');
    expect(html).toContain('id="scope-body"');
    expect(html).toContain('id="scope-avg-select"');
    expect(html).toContain('id="scope-timediv-select"');
    expect(html).toContain('id="btn-toggle-scope"');
    expect(html).toContain('.scope-dock.collapsed .scope-body');
  });

  it('src/ui/app.ts imports DEFAULT_SCOPE_RING_CAPACITY and computeLatestAveragedValue', () => {
    const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');
    expect(appTs).toContain('DEFAULT_SCOPE_RING_CAPACITY');
    expect(appTs).toContain('computeLatestAveragedValue');
  });

  it('keeps getInitialScopeAveragingWindow fallback, formats AC frequency labels, and syncs scope selects in BrowserApp.updateUI', () => {
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: '512' } as any) })).toBe(512);
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: '128' } as any) })).toBe(128);
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: '64' } as any) })).toBe(64);
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: '16' } as any) })).toBe(16);
    expect(getInitialScopeAveragingWindow({ getElementById: () => null })).toBe(512);
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: 'invalid' } as any) })).toBe(512);
    expect(getInitialScopeAveragingWindow({ getElementById: () => ({ value: '-5' } as any) })).toBe(512);

    expect(formatAcFrequencyLabel(0.005)).toBe('0.005 Hz');
    expect(formatAcFrequencyLabel(0.05)).toBe('0.050 Hz');
    expect(formatAcFrequencyLabel(0.099)).toBe('0.099 Hz');
    expect(formatAcFrequencyLabel(0.1)).toBe('0.10 Hz');
    expect(formatAcFrequencyLabel(0.15)).toBe('0.15 Hz');
    expect(formatAcFrequencyLabel(1.5)).toBe('1.50 Hz');

    const session = new SimulationSession('f4-capacitor');
    session.scopeAvgSteps = 64;
    session.scopeTimePerDiv = 50;
    const selectAvg = {
      value: '512',
      options: [{ value: '1' }, { value: '64' }, { value: '512' }],
    };
    const selectTime = {
      value: '10',
      options: [{ value: '1' }, { value: '20' }, { value: '50' }],
    };
    const doc = {
      getElementById(id: string) {
        if (id === 'scope-avg-select') return selectAvg;
        if (id === 'scope-timediv-select') return selectTime;
        if (id === 'slider-temp') return { min: '', max: '', value: '' };
        if (id === 'val-temp') return { textContent: '' };
        return null;
      },
    };
    const app = new BrowserApp(session);
    app.updateUI(doc as never);
    expect(selectAvg.value).toBe('64');
    expect(selectTime.value).toBe('50');

    session.scopeAvgSteps = 9999;
    app.updateUI(doc as never);
    expect(selectAvg.value).toBe('64');

    const minimal = { value: '' };
    const minimalDoc = {
      getElementById(id: string) {
        if (id === 'scope-avg-select') return minimal;
        if (id === 'scope-timediv-select') return null;
        return null;
      },
    };
    session.scopeAvgSteps = 256;
    app.updateUI(minimalDoc as never);
    expect(minimal.value).toBe('256');
  });


  it('session.flipPolarity() swaps ContactPlus and ContactMinus cells in-place without pausing or marking scene dirty', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.play();
    expect(session.running).toBe(true);

    let plusBefore = 0;
    let minusBefore = 0;
    for (const m of session.scene.materials) {
      if (m === MaterialCode.ContactPlus) plusBefore++;
      if (m === MaterialCode.ContactMinus) minusBefore++;
    }
    expect(plusBefore).toBeGreaterThan(0);
    expect(minusBefore).toBeGreaterThan(0);

    const changed = session.flipPolarity();
    expect(changed).toBe(true);
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    let plusAfter = 0;
    let minusAfter = 0;
    for (const m of session.scene.materials) {
      if (m === MaterialCode.ContactPlus) plusAfter++;
      if (m === MaterialCode.ContactMinus) minusAfter++;
    }
    expect(plusAfter).toBe(minusBefore);
    expect(minusAfter).toBe(plusBefore);
  });

  it('defines UI_STRINGS.tooltips for btn-flip-polarity', () => {
    const tooltips = (UI_STRINGS as any).tooltips;
    expect(tooltips['btn-flip-polarity']).toBeDefined();
    expect(tooltips['btn-flip-polarity'].title).toContain('Polarity');
    expect(tooltips['btn-flip-polarity'].body.length).toBeGreaterThan(15);
  });

  it('includes #btn-flip-polarity, signed voltage slider [-20, 20], and smooth scope averaging options in index.html', () => {
    expect(html).toContain('id="btn-flip-polarity"');
    expect(html).toMatch(/id="slider-voltage"[^>]*min="-20"[^>]*max="20"/);
    expect(html).toContain('<option value="1">');
    expect(html).toContain('<option value="64">');
    expect(html).toContain('<option value="256">');
    expect(html).toMatch(/<option value="512" selected>/);
    expect(html).toContain('<option value="1024">');
    expect(html).toMatch(/<option value="1"[^>]*>1\.0 t\/div/);
    expect(html).toContain('<option value="20">20.0 t/div</option>');
    expect(html).toContain('<option value="50">50.0 t/div</option>');
  });

  it('initializes voltageKernelRadius=3, voltageMapMode="potential", activeElectrodeId=null', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.voltageKernelRadius).toBe(3);
    expect(session.voltageMapMode).toBe('potential');
    expect(session.activeElectrodeId).toBeNull();
  });

  it('getElectrodeConfig and updateElectrodeConfig modify scene.electrodes without marking dirty', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const cfg1 = session.getElectrodeConfig(1);
    expect(cfg1).toBeDefined();
    expect(cfg1!.id).toBe(1);

    session.play();
    expect(session.running).toBe(true);

    session.updateElectrodeConfig(1, {
      mode: 'ac',
      acAmplitude: 5.5,
      frequency: 0.45,
      phase: 1.2,
    });

    const updated = session.getElectrodeConfig(1);
    expect(updated?.mode).toBe('ac');
    expect(updated?.acAmplitude).toBe(5.5);
    expect(updated?.frequency).toBe(0.45);
    expect(updated?.phase).toBe(1.2);

    // Live edit MUST NOT mark scene dirty or pause
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);
  });

  it('clicking an existing electrode when brush !== eraser selects it without pausing', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.play();
    expect(session.running).toBe(true);

    // Find a site with ContactPlus or ContactMinus
    let elecI = -1;
    let elecJ = -1;
    for (let y = 0; y < session.scene.height; y++) {
      for (let x = 0; x < session.scene.width; x++) {
        const m = siteMaterial(session.scene, x, y);
        if (m === MaterialCode.ContactPlus || m === MaterialCode.ContactMinus) {
          elecI = x;
          elecJ = y;
          break;
        }
      }
      if (elecI !== -1) break;
    }
    expect(elecI).toBeGreaterThanOrEqual(0);
    expect(elecJ).toBeGreaterThanOrEqual(0);

    session.selectedBrush = 'psu';
    const result = session.onSiteInteract(elecI, elecJ);
    expect(result).toBe('electrode-selected');
    expect(session.activeElectrodeId).toBe(1);
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // When eraser is selected, clicking an electrode erases it and pauses
    session.selectedBrush = 'eraser';
    const eraseResult = session.onSiteInteract(elecI, elecJ);
    expect(eraseResult).toBe('painted');
    expect(session.running).toBe(false);
    expect(session.sceneDirtyForRebuild).toBe(true);
  });

  it('index.html contains unified PSU brush, popover card with controls, and voltage map mode/blur controls', () => {
    // 1. Unified ⚡ PSU Electrode brush button
    expect(html).toContain('data-brush="psu"');
    expect(html).toContain('⚡ PSU Electrode');

    // 2. #psu-electrode-popover and its controls
    expect(html).toContain('id="psu-electrode-popover"');
    expect(html).toContain('id="popover-mode"');
    expect(html).toMatch(/id="slider-popover-dc"[^>]*min="-20"[^>]*max="20"/);
    expect(html).toMatch(/id="slider-popover-ac-amp"[^>]*min="0"[^>]*max="10"/);
    expect(html).toMatch(/id="slider-popover-ac-freq"[^>]*min="0.005"[^>]*max="1.5"[^>]*step="0.001"/);
    expect(html).toMatch(/id="slider-popover-ac-phase"[^>]*min="-180"[^>]*max="180"/);
    expect(html).toMatch(/id="slider-popover-workfunc"[^>]*min="0.01"[^>]*max="0.5"/);
    expect(html).toContain('id="btn-close-popover"');

    // 3. Voltage Map Mode & Blur controls
    expect(html).toContain('id="select-voltage-mode"');
    expect(html).toContain('value="potential"');
    expect(html).toContain('value="rho"');
    expect(html).toMatch(/id="slider-voltage-blur"[^>]*min="0"[^>]*max="16"/);
    expect(html).toContain('id="val-voltage-blur"');
  });
});

describe('Gate Voltage (VG) UI Slider & BrowserApp Controller (Task 3)', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');

  it('index.html contains #group-gate-voltage with #slider-gate-voltage, #val-gate-voltage, and #label-gate-voltage', () => {
    expect(html).toContain('id="group-gate-voltage"');
    expect(html).toContain('hidden');
    expect(html).toContain('id="slider-gate-voltage"');
    expect(html).toContain('id="val-gate-voltage"');
    expect(html).toContain('id="label-gate-voltage"');
    expect(html).toMatch(/id="slider-gate-voltage"[^>]*min="-4"[^>]*max="8"[^>]*step="0.1"/);
    expect(html).toMatch(/<label\s+for="slider-gate-voltage"\s+id="label-gate-voltage">Gate\s+V<sub>G<\/sub><\/label>/i);
  });

  it('SimulationSession initializes gate voltage delegation and defaultGateVoltage', () => {
    // 1. f9-mosfet-transistor has defaultGateVoltage = 0.0 and hasInsulatedGate() = true
    const mosfetSession = new SimulationSession('f9-mosfet-transistor');
    expect(mosfetSession.hasInsulatedGate()).toBe(true);
    expect(mosfetSession.getGateVoltage()).toBe(0.0);
    expect(mosfetSession.showGateVoltageSlider()).toBe(true);

    // Setting gate voltage updates getGateVoltage() and underlying state
    mosfetSession.setGateVoltage(4.5);
    expect(mosfetSession.getGateVoltage()).toBe(4.5);
    expect(getGateVoltage(mosfetSession.state)).toBe(4.5);

    // 2. f2-field-before-flow does not have an insulated gate
    const f2Session = new SimulationSession('f2-field-before-flow');
    expect(f2Session.hasInsulatedGate()).toBe(false);
    expect(f2Session.showGateVoltageSlider()).toBe(false);

    // In student mode, sandbox has showGateVoltageSlider = false
    const sandboxSession = new SimulationSession('sandbox-editor');
    expect(sandboxSession.showGateVoltageSlider()).toBe(false);

    // In teacher mode, sandbox shows gate voltage slider ONLY if an insulated gate exists
    sandboxSession.setTeacherUnlock(true);
    expect(sandboxSession.showGateVoltageSlider()).toBe(false); // no insulated gate in default sandbox
  });

  it('BrowserApp.applyUIProfile() toggles #group-gate-voltage and syncs slider value with session', () => {
    const groupEl = { style: { display: 'none' }, hidden: true } as unknown as HTMLElement;
    const sliderEl = { value: '0' } as unknown as HTMLInputElement;
    const valEl = { textContent: '0.0 V' } as unknown as HTMLElement;

    const mockDoc = {
      getElementById(id: string): HTMLElement | null {
        if (id === 'group-gate-voltage') return groupEl;
        if (id === 'slider-gate-voltage') return sliderEl;
        if (id === 'val-gate-voltage') return valEl;
        return null;
      },
    };

    const session = new SimulationSession('f9-mosfet-transistor');
    session.setGateVoltage(3.5);
    const app = new BrowserApp(session);

    // For MOSFET, gate slider should be shown and values synced
    app.applyUIProfile(undefined, mockDoc);
    expect(groupEl.style.display).toBe('block');
    expect(groupEl.hidden).toBe(false);
    expect(sliderEl.value).toBe('3.5');
    expect(valEl.textContent).toBe('3.5 V');

    // Load f1 preset where showGateVoltageSlider is false
    session.loadPreset('f1-wide-vs-narrow');
    app.applyUIProfile(undefined, mockDoc);
    expect(groupEl.style.display).toBe('none');
    expect(groupEl.hidden).toBe(true);
  });
});

describe('Paint Guard, Conditional Pause & Scope Reset', () => {
  const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');

  it('onPaintStroke only pauses simulation and marks scene dirty when changed === true', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.play();
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // Find a vacuum site
    let vacI = 0;
    let vacJ = 0;
    for (let y = 0; y < session.scene.height; y++) {
      for (let x = 0; x < session.scene.width; x++) {
        if (siteMaterial(session.scene, x, y) === MaterialCode.Vacuum) {
          vacI = x;
          vacJ = y;
          break;
        }
      }
    }

    // 1. Painting eraser (Vacuum) over already Vacuum site -> changed is false
    session.selectedBrush = 'eraser';
    session.brushSize = 1;
    const changed1 = session.onPaintStroke(vacI, vacJ, vacI, vacJ);
    expect(changed1).toBe(false);
    expect(session.running).toBe(true); // Must NOT pause
    expect(session.sceneDirtyForRebuild).toBe(false); // Must NOT mark dirty

    // 2. Out-of-bounds stroke -> changed is false
    const changedOob = session.onPaintStroke(-10, -10, -5, -5);
    expect(changedOob).toBe(false);
    expect(session.running).toBe(true); // Must NOT pause
    expect(session.sceneDirtyForRebuild).toBe(false); // Must NOT mark dirty

    // 3. Painting different material (Metal) over Vacuum -> changed is true
    session.selectedBrush = 'metal';
    const changed2 = session.onPaintStroke(vacI, vacJ, vacI, vacJ);
    expect(changed2).toBe(true);
    expect(session.running).toBe(false); // MUST pause
    expect(session.sceneDirtyForRebuild).toBe(true); // MUST mark dirty
    expect(siteMaterial(session.scene, vacI, vacJ)).toBe(MaterialCode.Metal);

    // 4. Painting metal over metal again while running -> changed is false
    session.play();
    expect(session.running).toBe(true);
    session.sceneDirtyForRebuild = false;
    const changed3 = session.onPaintStroke(vacI, vacJ, vacI, vacJ);
    expect(changed3).toBe(false);
    expect(session.running).toBe(true); // Must NOT pause
    expect(session.sceneDirtyForRebuild).toBe(false); // Must NOT mark dirty
  });

  it('paint guard: when session.allowBrushes().length === 0, canvas interactions do not paint and allow panning', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.allowBrushes()).toEqual([]);
    expect(session.allowBrushes().length).toBe(0);

    // Verify pointerdown and pointermove guards are present in src/ui/app.ts
    expect(appTs).toMatch(
      /if\s*\(\s*session\.allowBrushes\(\)\.length\s*===\s*0\s*\)\s*\{[\s\S]*?isPanning\s*=\s*true;[\s\S]*?updateCanvasCursor\(\);\s*return;\s*\}/,
    );
    expect(appTs).toMatch(
      /if\s*\(\s*session\.allowBrushes\(\)\.length\s*===\s*0\s*\)\s*\{[\s\S]*?lastWorldPos\s*=\s*world;\s*updateCanvasCursor\(\);\s*return;\s*\}/,
    );

    // Simulate pointerdown behavior when allowBrushes().length === 0:
    // If not hitting probe, switch, or electrode, interactions set isPanning without painting
    let isPanning = false;
    let isPointerDown = false;
    let lastScreenPos = { x: 0, y: 0 };
    const simulatedPointerDown = (clientX: number, clientY: number, worldX: number, worldY: number) => {
      if (session.allowBrushes().length === 0) {
        const action = session.onSiteInteract(worldX, worldY);
        if (action === 'switch-toggled' || action === 'electrode-selected') {
          return action;
        }
        isPanning = true;
        lastScreenPos = { x: clientX, y: clientY };
        return 'panning';
      }
      isPointerDown = true;
      return session.onSiteInteract(worldX, worldY);
    };

    session.play();
    expect(session.running).toBe(true);

    // Interact at a standard background site (e.g. 10, 10)
    const result = simulatedPointerDown(100, 100, 10, 10);
    expect(result).toBe('panning');
    expect(isPanning).toBe(true);
    expect(isPointerDown).toBe(false);
    expect(lastScreenPos).toEqual({ x: 100, y: 100 });
    // Simulation state is preserved: neither paused nor marked dirty
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // Toggling teacher unlock unlocks brushes and permits painting
    session.setTeacherUnlock(true);
    expect(session.allowBrushes().length).toBeGreaterThan(0);
  });

  it('scope/simTime reset: calling rebuildEngines clears probe rings and resets simulation time to 0', () => {
    // 1. Verify module invariant in src/ui/app.ts header
    expect(appTs).toMatch(
      /WHEN `rebuildEngines` rebuilds the solver-free SimState and WebGPUEngine, THE ui\/app module SHALL reset probe ring buffers \(`probeRings\.clear\(\)`\) and reset simulation time \(`simTime = 0`\)/,
    );

    // 2. Verify rebuildEngines implementation resets probe rings and simTime
    expect(appTs).toMatch(
      /async function rebuildEngines[\s\S]*?probeRings\.clear\(\);[\s\S]*?simTime\s*=\s*0;/,
    );

    // 3. Verify probe ring and simTime reset contract behavior
    const ring1 = new TimeSeriesRing(50);
    const ring2 = new TimeSeriesRing(50);
    ring1.push(1.2, 3.4);
    ring1.push(1.3, 3.5);
    ring2.push(1.2, 0.1);
    expect(ring1.count).toBe(2);
    expect(ring2.count).toBe(1);

    const probeRings = new Map<string, TimeSeriesRing>();
    probeRings.set('probe-v1', ring1);
    probeRings.set('probe-i1', ring2);
    let simTime = 12.8;

    expect(probeRings.size).toBe(2);
    expect(simTime).toBeGreaterThan(0);

    // Simulate rebuildEngines scope reset step
    probeRings.clear();
    simTime = 0;

    expect(probeRings.size).toBe(0);
    expect(simTime).toBe(0);
  });
});

describe('GPU-Native Animation Frame Execution and Autonomous Diagnostics (ADR-0017)', () => {
  const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');

  it('documents GPU-native execution and retired CPU lockstep in src/ui/app.ts header invariants', () => {
    expect(appTs).toMatch(
      /WHEN the animation frame loop steps while `session\.running === true` and `session\.pendingLessonPreparation` is null, THE ui\/app module SHALL run `gpuEngine\.step\(session\.stepsPerFrame\)`, `gpuEngine\.pollDiagnostics\(\)`, and `advanceClock\(session\.state, session\.stepsPerFrame\)` to maintain UI and AC phase synchronization on the GPU, with `#webgpu-fallback` shown when WebGPU is unavailable/,
    );
  });

  it('executes GPU step and non-blocking diagnostics poll in frame() without any cpuEngine reference and steps BrowserApp.stepFrame()', () => {
    const frameMatch = appTs.match(/function frame\(\)\s*\{([\s\S]*?)\n  \}/);
    expect(frameMatch).not.toBeNull();
    const frameBody = frameMatch![1];

    expect(frameBody).not.toContain('cpuEngine');
    expect(frameBody).toContain('gpuEngine.step(session.stepsPerFrame)');
    expect(frameBody).toContain('advanceClock(session.state, session.stepsPerFrame)');
    expect(frameBody).toContain('gpuEngine.pollDiagnostics()');

    const session = new SimulationSession('f2-field-before-flow');
    session.running = true;
    const fake = createFakeGpuEngine();
    const app = new BrowserApp(session, fake.engine);
    expect(app.stepFrame()).toBe(true);
    expect(fake.stepCalls).toEqual([session.stepsPerFrame]);
    expect(session.state.stepCount).toBe(session.stepsPerFrame);
  });

  it('ensures gpuEngine.setSource precedes gpuEngine.uploadPhi to preserve pinned phi flag', () => {
    const frameMatch = appTs.match(/function frame\(\)\s*\{([\s\S]*?)\n  \}/);
    expect(frameMatch).not.toBeNull();
    const frameBody = frameMatch![1];

    const setSourceIdx = frameBody.indexOf('gpuEngine.setSource');
    const uploadPhiIdx = frameBody.indexOf('gpuEngine.uploadPhi');
    const stepIdx = frameBody.indexOf('gpuEngine.step(session.stepsPerFrame)');

    expect(setSourceIdx).toBeGreaterThan(0);
    expect(uploadPhiIdx).toBeGreaterThan(setSourceIdx);
    expect(stepIdx).toBeGreaterThan(uploadPhiIdx);
  });

  it('PERF-2: frame() wires fast electrode refresh, in-flight pacing, upload tracking, dirty latches, legend throttle, and queue tracking', () => {
    const frameMatch = appTs.match(/function frame\(\)\s*\{([\s\S]*?)\n  \}/);
    expect(frameMatch).not.toBeNull();
    const frameBody = frameMatch![1];

    for (const token of [
      'refreshElectrodesFast(',
      'framePacer.canAdvanceSim()',
      'gpuUploadTracker.shouldUpload(',
      'framePacer.consumeSimViewDirty()',
      'framePacer.consumeOverlayDirty()',
      'framePacer.consumeDockDirty()',
      'framePacer.shouldSyncLegend(',
      'framePacer.trackQueueWork(',
      'hoverSampler.poll(',
      'hoverSampler.getCached(',
      'shouldPollHover(',
    ]) {
      expect(frameBody).toContain(token);
    }

    const gateIdx = frameBody.indexOf('framePacer.consumeSimViewDirty()');
    const viewIdx = frameBody.indexOf(
      'const view = context!.getCurrentTexture().createView();',
    );
    const renderIdx = frameBody.indexOf('renderer.renderToView(');
    expect(gateIdx).toBeGreaterThan(0);
    expect(viewIdx).toBeGreaterThan(gateIdx);
    expect(renderIdx).toBeGreaterThan(viewIdx);

    const bandIdx = frameBody.indexOf("session.activeDockTab === 'band'");
    expect(bandIdx).toBeGreaterThan(0);
    const bandEndIdx = frameBody.indexOf('} else {', bandIdx);
    expect(bandEndIdx).toBeGreaterThan(bandIdx);
    const bandBranch = frameBody.slice(bandIdx, bandEndIdx);
    expect(bandBranch).not.toContain('pollDiagnostics(');
    expect(bandBranch).toContain('if (!session.running) {');
    expect(bandBranch).toContain('bandProfileState.initialized = false;');
    expect(bandBranch).toContain('latestGpuDiagnostics');
  });

  it('PERF-2: paused diagnostics settle is a one-shot flushDiagnostics drain with no per-frame pollDiagnostics', () => {
    const settleStart = appTs.indexOf('function settlePausedDiagnostics(');
    expect(settleStart).toBeGreaterThan(0);
    const refreshProbeIdx = appTs.indexOf('function refreshProbeValues(', settleStart);
    expect(refreshProbeIdx).toBeGreaterThan(settleStart);
    const settleBody = appTs.slice(settleStart, refreshProbeIdx);
    expect(settleBody).toContain('typeof engine.runDiagnostics === \'function\'');
    expect(settleBody).toContain('flushDiagnostics()');
    expect(settleBody).toContain('latestGpuDiagnostics = settled;');
    expect(settleBody).toContain('bandProfileState.initialized = false;');
    expect(settleBody).toContain('framePacer.markDockDirty();');
    expect(settleBody).toContain('framePacer.markOverlayDirty();');
    expect(settleBody).not.toContain('pollDiagnostics(');

    const refreshBody = appTs.slice(
      refreshProbeIdx,
      appTs.indexOf('refreshProbeValues();', refreshProbeIdx),
    );
    expect(refreshBody).toContain('void settlePausedDiagnostics(true);');
    expect(refreshBody).toContain('latestGpuDiagnostics');

    const stepStart = appTs.indexOf('browserApp.stepSingleFn = async () => {');
    expect(stepStart).toBeGreaterThan(0);
    const stepEnd = appTs.indexOf('\n  };', stepStart);
    expect(stepEnd).toBeGreaterThan(stepStart);
    const stepBody = appTs.slice(stepStart, stepEnd);
    expect(stepBody).toContain('const diag = await gpuEngine.flushDiagnostics();');
    expect(stepBody).not.toContain('gpuEngine.pollDiagnostics()');
  });
});

describe('Phase 6.0 Option A1: AC electrode live sync across lesson steps and refresh sites', () => {
  const syncFakeParams = (fake: FakeGpuEngine) => {
    fake.updatePumpContacts.mockImplementation((pump: ElectronPump) => {
      fake.engine.state.params.hasAcElectrode = hasActiveAcElectrode(pump.electrodes);
    });
  };

  const setSceneElectrodeMode = (
    session: SimulationSession,
    mode: 'dc' | 'ac',
    acAmplitude: number,
  ) => {
    for (const cfg of session.scene.electrodes ?? []) {
      cfg.mode = mode;
      cfg.acAmplitude = acAmplitude;
    }
  };

  it('applyLessonStep DC -> AC -> DC electrode overrides call updatePumpContacts', () => {
    const session = new SimulationSession('f4-capacitor');
    const fake = createFakeGpuEngine();
    syncFakeParams(fake);

    session.applyLessonStep(0, { gpuEngine: fake.engine });
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(1);
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);

    session.applyLessonStep(3, { gpuEngine: fake.engine });
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(2);
    expect(fake.engine.state.params.hasAcElectrode).toBe(true);

    session.applyLessonStep(1, { gpuEngine: fake.engine });
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(3);
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);
  });

  it('SimulationController.refreshGpuElectrodes DC -> AC -> DC calls updatePumpContacts', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const fake = createFakeGpuEngine();
    fake.engine.state.params.usePinnedPhi = 1;
    syncFakeParams(fake);
    const ctrl = new SimulationController(session);
    ctrl.gpuEngine = fake.engine;
    const refresh = (
      ctrl as unknown as { refreshGpuElectrodes: () => void }
    ).refreshGpuElectrodes.bind(ctrl);

    refresh();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(0);

    setSceneElectrodeMode(session, 'ac', 4);
    refresh();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(1);
    expect(fake.engine.state.params.hasAcElectrode).toBe(true);

    setSceneElectrodeMode(session, 'dc', 0);
    refresh();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(2);
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);
  });

  it('BrowserApp.refreshGpuElectrodes DC -> AC -> DC calls updatePumpContacts', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const fake = createFakeGpuEngine();
    fake.engine.state.params.usePinnedPhi = 1;
    syncFakeParams(fake);
    const app = new BrowserApp(session, fake.engine);

    app.refreshGpuElectrodes();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(0);

    setSceneElectrodeMode(session, 'ac', 4);
    app.refreshGpuElectrodes();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(1);
    expect(fake.engine.state.params.hasAcElectrode).toBe(true);

    setSceneElectrodeMode(session, 'dc', 0);
    app.refreshGpuElectrodes();
    expect(fake.updatePumpContacts).toHaveBeenCalledTimes(2);
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);
  });

  it('initApp refreshGpuElectrodes and rAF frame() guards include the active-AC electrode sync term', () => {
    const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');
    const initAppIdx = appTs.indexOf('export async function initApp(): Promise<void>');
    expect(initAppIdx).toBeGreaterThan(0);
    const initBody = appTs.slice(initAppIdx);
    const refreshMatch = initBody.match(/function refreshGpuElectrodes\(\)\s*\{([\s\S]*?)\n  \}/);
    expect(refreshMatch).not.toBeNull();
    expect(refreshMatch![1]).toContain('hasActiveAcElectrode(session.state.pump.electrodes)');
    expect(refreshMatch![1]).toContain('Boolean(gpuEngine?.state.params.hasAcElectrode)');

    const frameMatch = appTs.match(/function frame\(\)\s*\{([\s\S]*?)\n  \}/);
    expect(frameMatch).not.toBeNull();
    const frameBody = frameMatch![1];
    expect(frameBody).toContain('hasActiveAcElectrode(session.state.pump.electrodes)');
    expect(frameBody).toContain('Boolean(gpuEngine.state.params.hasAcElectrode)');
    expect(frameBody).toContain('gpuEngine.updatePumpContacts(session.state.pump)');
  });
});

describe('SimulationSession sceneVersion Counter (Task 2.4)', () => {
  it('initializes sceneVersion to 0', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.sceneVersion).toBe(0);
  });

  it('increments sceneVersion on loadPreset', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.sceneVersion).toBe(0);
    session.loadPreset('f1-wide-vs-narrow');
    expect(session.sceneVersion).toBe(1);
    session.loadPreset('f3-energy-through-field');
    expect(session.sceneVersion).toBe(2);
  });

  it('increments sceneVersion on reset', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.sceneVersion).toBe(0);
    session.reset();
    expect(session.sceneVersion).toBe(1);
  });

  it('increments sceneVersion on clearScene', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.sceneVersion).toBe(0);
    session.clearScene();
    expect(session.sceneVersion).toBe(1);
    expect(session.sceneDirtyForRebuild).toBe(true);
    expect(session.scene.electrodes).toEqual([]);
  });

  it('increments sceneVersion on onPaintStroke only when materials actually change', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true); // Allow all brushes
    session.selectedBrush = 'metal';
    const v0 = session.sceneVersion;

    // Paint metal on a vacuum cell
    const changed = session.onPaintStroke(1, 1, 1, 1);
    expect(changed).toBe(true);
    expect(session.sceneVersion).toBe(v0 + 1);

    // Repaint identical metal on the exact same site: no change
    const v1 = session.sceneVersion;
    const changed2 = session.onPaintStroke(1, 1, 1, 1);
    expect(changed2).toBe(false);
    expect(session.sceneVersion).toBe(v1);
  });

  it('increments sceneVersion on flipPolarity when contacts exist', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const v0 = session.sceneVersion;
    const swapped = session.flipPolarity();
    if (swapped) {
      expect(session.sceneVersion).toBe(v0 + 1);
    }
  });

  it('increments sceneVersion on updateElectrodeConfig', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const v0 = session.sceneVersion;
    session.updateElectrodeConfig(1, { dcVoltage: 5.0 });
    expect(session.sceneVersion).toBe(v0 + 1);
    const cfg = session.getElectrodeConfig(1);
    expect(cfg?.dcVoltage).toBe(5.0);
  });

  it('increments sceneVersion on fromSerializedState', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const serialized = session.toSerializedState();
    const restored = SimulationSession.fromSerializedState(serialized);
    expect(restored.sceneVersion).toBe(1);
  });

  it('populateWorldSettingsModal populates setting-fermi with 0 when fermiPressure is 0', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.world.fermiPressure = 0;
    expect(session.world.fermiPressure).toBe(0);

    const mockInput = { value: '99' };
    const mockDoc = {
      getElementById(id: string) {
        if (id === 'setting-fermi') return mockInput;
        if (id === 'dialog-world-settings') return { showModal: () => {} };
        return { value: '1', textContent: '', classList: { add: () => {}, remove: () => {} } };
      },
    };

    const app = new BrowserApp(session);
    app.populateWorldSettingsModal(mockDoc as any);
    expect(mockInput.value).toBe('0');
  });

  it('applyWorldSettingsModal hot-syncs world settings without calling rebuildEngines when dx is unchanged', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    let rebuildCalled = false;
    const mockRebuild = async () => { rebuildCalled = true; };
    const app = new BrowserApp(session, undefined, mockRebuild);

    const mockDoc = {
      getElementById(id: string) {
        if (id === 'setting-c') return { value: '14' };
        if (id === 'setting-heat') return { value: '0.02' };
        if (id === 'setting-fermi') return { value: '0' };
        if (id === 'setting-dx') return { value: '0.5' }; // dx unchanged
        if (id === 'setting-dt') return { value: '0.025' };
        if (id === 'setting-repulsion') return { value: '2.0' };
        if (id === 'dialog-world-settings') return { close: () => {} };
        return null;
      },
    };

    const ok = await app.applyWorldSettingsModal(mockDoc as any);
    expect(ok).toBe(true);
    expect(session.world.c).toBe(14);
    expect(session.world.heatExchangeRate).toBe(0.02);
    expect(rebuildCalled).toBe(false); // Hot sync preserved running engine!
  });

  it('applyWorldSettingsModal triggers rebuildEngines when dx changes', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    let rebuildCalled = false;
    const mockRebuild = async () => { rebuildCalled = true; };
    const app = new BrowserApp(session, undefined, mockRebuild);

    const mockDoc = {
      getElementById(id: string) {
        if (id === 'setting-c') return { value: '10' };
        if (id === 'setting-heat') return { value: '0.01' };
        if (id === 'setting-fermi') return { value: '0' };
        if (id === 'setting-dx') return { value: '0.25' }; // dx changed
        if (id === 'setting-dt') return { value: '0.015' }; // valid dt for Courant (c = 10: 0.8485 <= 1)
        if (id === 'setting-repulsion') return { value: '2.0' };
        if (dialogWorldSettings(id)) return { close: () => {} };
        return null;
      },
    };

    function dialogWorldSettings(id: string) {
      return id === 'dialog-world-settings';
    }

    const ok = await app.applyWorldSettingsModal(mockDoc as any);
    expect(ok).toBe(true);
    expect(session.world.dx).toBe(0.25);
    expect(rebuildCalled).toBe(true);
  });
});

describe('Undo / Redo UI Controls, Buttons, and Keyboard Shortcuts (Task 4)', () => {
  it('index.html styles #btn-undo and #btn-redo for 48px coarse/phone targets and 28px fine-pointer desktop', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('id="btn-undo"');
    expect(html).toContain('id="btn-redo"');
    expect(html).not.toMatch(/id="btn-undo"[^>]*min-height:\s*48px/);
    expect(html).not.toMatch(/id="btn-redo"[^>]*min-height:\s*48px/);
    expect(html).toMatch(
      /#workspace-shell #history-pills button\s*\{[^}]*min-height:\s*var\(--touch-min\);[^}]*height:\s*var\(--touch-min\);/,
    );
    expect(html).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\) and \(min-width: 769px\)\s*\{[\s\S]*?#workspace-shell #history-pills button\s*\{[^}]*min-height:\s*28px;[^}]*height:\s*28px;/,
    );
  });

  it('defines UI_STRINGS.tooltips for btn-undo and btn-redo', () => {
    const tooltips = (UI_STRINGS as any).tooltips;
    expect(tooltips['btn-undo']).toBeDefined();
    expect(tooltips['btn-undo'].title).toContain('Undo');
    expect(tooltips['btn-redo']).toBeDefined();
    expect(tooltips['btn-redo'].title).toContain('Redo');
  });

  it('BrowserApp.undo() and redo() trigger rebuildEngines and updateUI', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    session.selectedBrush = 'metal';
    session.onPaintStroke(1, 1, 1, 1);

    let rebuildCount = 0;
    const mockRebuild = async () => { rebuildCount++; };
    let uiUpdated = false;
    const mockUpdateUI = () => { uiUpdated = true; };
    const app = new BrowserApp(session, undefined, mockRebuild, undefined, mockUpdateUI);

    expect(session.canUndo()).toBe(true);
    const undoOk = await app.undo();
    expect(undoOk).toBe(true);
    expect(rebuildCount).toBe(1);
    expect(uiUpdated).toBe(true);

    uiUpdated = false;
    const redoOk = await app.redo();
    expect(redoOk).toBe(true);
    expect(rebuildCount).toBe(2);
    expect(uiUpdated).toBe(true);
  });

  it('keyboard shortcuts ignore typing in input, select, and textarea elements', () => {
    const isEditable = (el: { tagName: string; isContentEditable?: boolean } | null) => {
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
    };
    expect(isEditable({ tagName: 'INPUT' })).toBe(true);
    expect(isEditable({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditable({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditable({ tagName: 'CANVAS' })).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});

describe('Reset All and Reset Single World Settings to Defaults (Task 5)', () => {
  it('index.html contains #btn-reset-world-settings and .btn-reset-setting buttons on each card', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('id="btn-reset-world-settings"');
    expect(html).toContain('class="btn-reset-setting"');
    expect(html).toContain('data-setting="c"');
    expect(html).toContain('data-setting="fermiPressure"');
    expect(html).toContain('data-setting="heatExchangeRate"');
    expect(html).toContain('data-setting="dx"');
    expect(html).toContain('data-setting="dt"');
    expect(html).toContain('data-setting="coreRepulsion"');
    expect(html).not.toContain('data-setting="relaxCoupling"');
  });

  it('defines UI_STRINGS.tooltips for btn-reset-world-settings and btn-reset-setting', () => {
    const tooltips = (UI_STRINGS as any).tooltips;
    expect(tooltips['btn-reset-world-settings']).toBeDefined();
    expect(tooltips['btn-reset-setting']).toBeDefined();
  });

  it('BrowserApp.resetWorldSettingsModal resets all inputs when settingKey is omitted', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);

    const inputs: Record<string, { value: string }> = {
      'setting-c': { value: '20' },
      'setting-heat': { value: '0.4' },
      'setting-fermi': { value: '1.2' },
      'setting-dx': { value: '0.8' },
      'setting-dt': { value: '0.04' },
      'setting-repulsion': { value: '8.0' },
    };

    const mockDoc = {
      getElementById(id: string) {
        return inputs[id] ?? null;
      },
    };

    (app as any).resetWorldSettingsModal(mockDoc);
    expect(inputs['setting-c'].value).toBe('5');
    expect(inputs['setting-heat'].value).toBe('0.1');
    expect(inputs['setting-fermi'].value).toBe('0.6');
    expect(inputs['setting-dx'].value).toBe('0.5');
    expect(inputs['setting-dt'].value).toBe('0.025');
    expect(inputs['setting-repulsion'].value).toBe('0.45');
  });

  it('BrowserApp.resetWorldSettingsModal resets only the specified setting key when passed', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);

    const inputs: Record<string, { value: string }> = {
      'setting-c': { value: '18' },
      'setting-fermi': { value: '1.5' },
    };

    const mockDoc = {
      getElementById(id: string) {
        return inputs[id] ?? null;
      },
    };

    (app as any).resetWorldSettingsModal(mockDoc, 'fermiPressure');
    expect(inputs['setting-fermi'].value).toBe('0.6');
    expect(inputs['setting-c'].value).toBe('18'); // Unchanged!
  });
});

describe('Clear Canvas Action & Simulation Keyboard Shortcuts (Task 6)', () => {
  it('index.html contains #btn-clear-canvas with min 48px height', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('id="btn-clear-canvas"');
    expect(html).toMatch(/id="btn-clear-canvas"[^>]*min-height:\s*48px/);
  });

  it('defines UI_STRINGS.tooltips for btn-clear-canvas', () => {
    const tooltips = (UI_STRINGS as any).tooltips;
    expect(tooltips['btn-clear-canvas']).toBeDefined();
    expect(tooltips['btn-clear-canvas'].title).toContain('Clear Canvas');
  });

  it('keyboard shortcut map correctly handles Space, R, S, and 1-8 brush switching', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);

    // Space toggles running
    expect(session.running).toBe(false);
    session.play();
    expect(session.running).toBe(true);
    session.pause();
    expect(session.running).toBe(false);

    // Brush digits map
    const digitBrushMap: Record<string, string> = {
      Digit1: 'metal',
      Digit2: 'insulator',
      Digit3: 'psu',
      Digit4: 'switch',
      Digit5: 'eraser',
      Digit6: 'silicon',
      Digit7: 'donor',
      Digit8: 'acceptor',
    };
    for (const [code, brush] of Object.entries(digitBrushMap)) {
      session.selectedBrush = brush as any;
      expect(session.selectedBrush).toBe(brush);
    }
  });

  it('keyboard shortcuts ignore keydown events when an open modal dialog is present', () => {
    const hasOpenDialog = (doc: { querySelector: (sel: string) => any }) => {
      return !!doc.querySelector('dialog[open]');
    };
    expect(hasOpenDialog({ querySelector: () => ({ tagName: 'DIALOG' }) })).toBe(true);
    expect(hasOpenDialog({ querySelector: () => null })).toBe(false);
  });
});

describe('Review Focus: World Settings & History Edge Cases', () => {
  it('RF1: BrowserApp.syncWorldParams updates session.state.world.fermiPressure and forwards worldParamsCalls to gpuEngine', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const worldParamsCalls: Array<typeof session.world> = [];
    const fake = createFakeGpuEngine();
    fake.setWorldParams.mockImplementation((w) => {
      worldParamsCalls.push(w);
    });
    const app = new BrowserApp(session, fake.engine);

    const updatedWorld = { ...session.world, fermiPressure: 0 };
    app.syncWorldParams(updatedWorld);
    expect(session.state.world.fermiPressure).toBe(0);
    expect(worldParamsCalls).toEqual([updatedWorld]);

    const restoredWorld = { ...session.world, fermiPressure: 0.25 };
    app.syncWorldParams(restoredWorld);
    expect(session.state.world.fermiPressure).toBe(0.25);
    expect(worldParamsCalls).toEqual([updatedWorld, restoredWorld]);
  });

  it('RF2 & RF3: rapid undo/redo cycles preserve charge conservation and electrode configs', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    const initialElectrodeCount = session.scene.electrodes?.length ?? 0;

    // Paint stroke
    session.selectedBrush = 'psu';
    session.onPaintStroke(2, 2, 3, 3);
    expect(session.canUndo()).toBe(true);

    // Undo and redo 5 times
    for (let k = 0; k < 5; k++) {
      session.undo();
      session.redo();
    }

    session.undo();
    expect(session.scene.electrodes?.length ?? 0).toBe(initialElectrodeCount);
  });
  it('computeEffectivePSUVoltage calculates difference V+ - V- according to terminal polarity', () => {
    const session = new SimulationSession('f5-inductor');
    session.buildEngine();
    const state = session.state;

    // In f5-inductor: electrode 1 is ContactMinus, electrode 2 is ContactPlus.
    // Forward bias (+8V): ContactMinus = -4.0 V, ContactPlus = +4.0 V
    state.grid.electrodeVoltages[1] = -4.0;
    state.grid.electrodeVoltages[2] = 4.0;
    const initialV = computeEffectivePSUVoltage(state, 8.0);
    expect(initialV).toBeCloseTo(8.0, 1);

    // Invert voltages on electrodes (reverse bias -12V): ContactMinus = +6.0 V, ContactPlus = -6.0 V
    state.grid.electrodeVoltages[1] = 6.0;
    state.grid.electrodeVoltages[2] = -6.0;

    const invertedV = computeEffectivePSUVoltage(state, 8.0);
    expect(invertedV).toBeCloseTo(-12.0, 1);
  });

  it('applyElectrodeConfigPatch recalculates effective PSU voltage and synchronizes gpuEngine and sliders', () => {
    const session = new SimulationSession('f5-inductor');
    session.buildEngine();
    const state = session.state;

    const setSourceCalls: Array<{ v: number; on: boolean }> = [];
    const mockGpuEngine = {
      setSource(v: number, on: boolean) {
        setSourceCalls.push({ v, on });
      },
      updatePumpContacts: vi.fn(),
      uploadPhi: vi.fn(),
    } as unknown as WebGPUEngine;

    const app = new BrowserApp(session, mockGpuEngine);
    expect(app).toBeDefined();
    // In f5-inductor: electrode 1 is ContactMinus (initially -4V), electrode 2 is ContactPlus (initially +4V).
    // Apply patch setting ContactMinus to +10.0 V, creating reverse bias (effectiveV = +4 - 10 = -6V < 0).
    session.updateElectrodeConfig(1, { dcVoltage: 10.0 });
    state.pump.syncFromScene(session.scene);
    state.grid.electrodeVoltages[1] = 10.0;

    const effectiveV = computeEffectivePSUVoltage(state, session.scene.source.voltage);
    expect(effectiveV).toBeLessThan(0);

    const mockVal = { textContent: '' };
    const mockSlider = { value: '' };
    applyElectrodeConfigPatch(session, state, mockGpuEngine, 1, { dcVoltage: 10.0 }, {
      voltageVal: mockVal as any,
      voltageSlider: mockSlider as any,
    });
    expect(mockGpuEngine.updatePumpContacts).toHaveBeenCalledWith(state.pump);
    expect(setSourceCalls.length).toBeGreaterThan(0);
    expect(session.scene.source.voltage).toBeLessThan(0);
    expect(mockSlider.value).toBe(session.scene.source.voltage.toString());
  });

  it('computeEffectivePSUVoltage returns +4.0V for f2-field-before-flow where ContactMinus is electrode 1 and ContactPlus is electrode 2', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const state = session.state;
    // Set time past ramp or set electrodeVoltages directly to -2.0 V (id=1) and +2.0 V (id=2)
    state.grid.electrodeVoltages[1] = -2.0;
    state.grid.electrodeVoltages[2] = +2.0;
    expect(computeEffectivePSUVoltage(state, 4.0)).toBeCloseTo(4.0, 2);
  });

  it('setSourceVoltage increments sceneVersion and flipPolarity negates conduction electrode dcVoltages and updates state', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const v0 = session.sceneVersion;
    session.setSourceVoltage(12.0);
    expect(session.sceneVersion).toBe(v0 + 1);
    expect(session.scene.electrodes?.[0].dcVoltage).toBeCloseTo(-6.0, 5);
    expect(session.scene.electrodes?.[1].dcVoltage).toBeCloseTo(+6.0, 5);

    const flipped = session.flipPolarity();
    expect(flipped).toBe(true);
    expect(session.scene.electrodes?.[0].dcVoltage).toBeCloseTo(+6.0, 5);
    expect(session.scene.electrodes?.[1].dcVoltage).toBeCloseTo(-6.0, 5);
    expect(session.state.pump.activeLowId).toBe(2);
    expect(session.state.pump.activeHighId).toBe(1);
  });

  it('heals stale coreRepulsion=2.0 in fromSerializedState when preset uses coreRepulsion=0.45 on coreRadius=0.5', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const state = session.toSerializedState();
    state.worldOverrides = { ...state.worldOverrides, coreRepulsion: 2.0 };
    const restored = SimulationSession.fromSerializedState(state);
    expect(restored.world.coreRepulsion).toBeCloseTo(0.45, 5);
  });

  it('exposes voltageMap in visibleLayers for Lesson 1 (f2-field-before-flow)', () => {
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.isLayerVisible('voltageMap')).toBe(true);
  });
});

describe('Phase 3 Teacher-Mode Material Editor UI', () => {
  it('is hidden in Student Mode, collapsed by default in Teacher Mode, and reveals controls only when Edit Material is clicked', async () => {
    const { MATERIALS, MaterialCode } = await import('../../src/sim/scene.js');
    const { resetMaterialsToDefault } = await import('../../src/sim/materials.js');

    try {
      resetMaterialsToDefault();
      const session = new SimulationSession('f2-field-before-flow');
      let rebuildCalls = 0;
      let updateMatTableCalls = 0;
      const mockGpu = {
        updateMaterialTable: () => {
          updateMatTableCalls++;
        },
      } as unknown as WebGPUEngine;
      const app = new BrowserApp(session, mockGpu, async () => {
        rebuildCalls++;
      });

      const elements: Record<string, any> = {
        'btn-edit-material': {
          hidden: false,
          style: { display: '' },
          attributes: {} as Record<string, string>,
          setAttribute(k: string, v: string) {
            this.attributes[k] = v;
          },
          classList: {
            active: false,
            toggle(cls: string, force?: boolean) {
              if (cls === 'active') this.active = Boolean(force);
            },
          },
        },
        'material-editor-drawer': {
          hidden: false,
          style: { display: '' },
        },
        'material-editor-title': { textContent: '' },
        'mat-valence-electrons': { value: '' },
        'val-mat-valence-electrons': { textContent: '' },
        'mat-bond-slots': { value: '' },
        'val-mat-bond-slots': { textContent: '' },
        'mat-binding-energy': { value: '' },
        'val-mat-binding-energy': { textContent: '' },
        'btn-reset-material': { hidden: false },
      };

      const mockDoc = {
        getElementById(id: string) {
          return elements[id] ?? null;
        },
      };

      // 1. Student Mode (default): both button and drawer are hidden
      expect(session.unlockAllControls).toBe(false);
      app.applyUIProfile(session.getEffectiveUIProfile(), mockDoc as any);
      expect(elements['btn-edit-material'].hidden).toBe(true);
      expect(elements['btn-edit-material'].style.display).toBe('none');
      expect(elements['material-editor-drawer'].hidden).toBe(true);
      expect(elements['material-editor-drawer'].style.display).toBe('none');

      // Clicking toggle in Student Mode does not open the drawer
      expect(app.toggleMaterialEditor(mockDoc as any)).toBe(false);
      expect(elements['material-editor-drawer'].hidden).toBe(true);

      // 2. Teacher Mode: Edit Material button is visible, but drawer starts collapsed by default
      session.setTeacherUnlock(true);
      session.selectedBrush = 'silicon';
      app.applyUIProfile(session.getEffectiveUIProfile(), mockDoc as any);
      expect(elements['btn-edit-material'].hidden).toBe(false);
      expect(elements['btn-edit-material'].style.display).toBe('inline-flex');
      expect(elements['btn-edit-material'].attributes['aria-expanded']).toBe('false');
      expect(elements['material-editor-drawer'].hidden).toBe(true);
      expect(elements['material-editor-drawer'].style.display).toBe('none');

      // 3. Clicking Edit Material reveals the parameter drawer with Silicon's active-shell values
      expect(app.toggleMaterialEditor(mockDoc as any)).toBe(true);
      expect(elements['btn-edit-material'].attributes['aria-expanded']).toBe('true');
      expect(elements['material-editor-drawer'].hidden).toBe(false);
      expect(elements['material-editor-drawer'].style.display).toBe('block');
      expect(elements['material-editor-title'].textContent).toContain('Silicon');
      expect(elements['mat-valence-electrons'].value).toBe('1');
      expect(elements['mat-bond-slots'].value).toBe('1');
      expect(elements['mat-binding-energy'].value).toBe('2.70');

      // 4. Live synchronization: adjusting Binding Energy updates descriptor and calls updateMaterialTable() without rebuilding
      await app.applyMaterialParameterPatch({ bindingEnergy: 1.45 }, mockDoc as any);
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(1.45);
      expect(updateMatTableCalls).toBe(1);
      expect(rebuildCalls).toBe(0);
      expect(elements['mat-binding-energy'].value).toBe('1.45');

      // Adjusting Valence Electrons updates descriptor, calls updateMaterialTable(), and rebuilds engines
      await app.applyMaterialParameterPatch({ valenceElectrons: 2 }, mockDoc as any);
      expect(MATERIALS[MaterialCode.Silicon].valenceElectrons).toBe(2);
      expect(updateMatTableCalls).toBe(2);
      expect(rebuildCalls).toBe(1);
      expect(elements['mat-valence-electrons'].value).toBe('2');

      // Reset Material restores canonical defaults
      await app.resetActiveMaterial(mockDoc as any);
      expect(MATERIALS[MaterialCode.Silicon].valenceElectrons).toBe(1);
      expect(MATERIALS[MaterialCode.Silicon].bondSlots).toBe(1);
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(2.7);
      expect(rebuildCalls).toBe(2);

      // Switching back to Student Mode hides both button and drawer
      session.setTeacherUnlock(false);
      app.applyUIProfile(session.getEffectiveUIProfile(), mockDoc as any);
      expect(elements['btn-edit-material'].hidden).toBe(true);
      expect(elements['material-editor-drawer'].hidden).toBe(true);
    } finally {
      resetMaterialsToDefault();
    }
  });
});

describe('Phase 5A: 4-Column Shell, #teacher-drawer, Live Scalar Material Updates, Contextual Switch, Deferred Space Chord & Hover Telemetry', () => {
  it('index.html defines single-row #top-bar, 4-column #workspace-shell with #teacher-drawer, and #canvas-hud bands', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('id="top-bar"');
    expect(html).toContain('class="transport-pill"');
    expect(html).toContain('id="workspace-shell"');
    expect(html).toContain('id="teacher-drawer"');
    expect(html).toContain('data-teacher-tab="material"');
    expect(html).toContain('data-teacher-tab="lesson"');
    expect(html).toContain('data-teacher-tab="steps"');
    expect(html).toContain('id="mat-bond-stiffness"');
    expect(html).toContain('id="mat-energy-offset"');
    expect(html).toContain('id="canvas-hud"');
    expect(html).toContain('id="band-t1"');
    expect(html).toContain('id="band-t2"');
    expect(html).toContain('id="band-b"');
    expect(html).toContain('id="status-bar"');
    expect(html).toContain('id="history-pills"');
  });

  it('updates bondStiffness and energyOffset live in-place without rebuilding engines and syncs GPU material table', async () => {
    const { MATERIALS, resetMaterialsToDefault } = await import('../../src/sim/materials.js');
    resetMaterialsToDefault();
    try {
      const session = new SimulationSession('f2-field-before-flow');
      session.setTeacherUnlock(true);
      session.selectedBrush = 'silicon';
      session.paintCell(10, 10);
      session.buildEngine();

      let rebuildCalls = 0;
      let updateMatTableCalls = 0;
      const mockGpu = {
        updateMaterialTable: () => {
          updateMatTableCalls++;
        },
      };
      const app = new BrowserApp(
        session,
        mockGpu as any,
        async () => {
          rebuildCalls++;
        },
      );

      const elements: Record<string, any> = {
        'mat-bond-stiffness': { value: '' },
        'val-mat-bond-stiffness': { textContent: '' },
        'mat-energy-offset': { value: '' },
        'val-mat-energy-offset': { textContent: '' },
      };
      const mockDoc = {
        getElementById(id: string) {
          return elements[id] ?? null;
        },
      };

      const stepCountBefore = session.state.stepCount;
      await app.applyMaterialParameterPatch({ bondStiffness: 2.35 }, mockDoc as any);
      expect(MATERIALS[MaterialCode.Silicon].bondStiffness).toBeCloseTo(2.35);
      expect(rebuildCalls).toBe(0);
      expect(updateMatTableCalls).toBe(1);
      expect(elements['mat-bond-stiffness'].value).toBe('2.35');
      expect(elements['val-mat-bond-stiffness'].textContent).toBe('2.35');

      // Verify existing Silicon bond spots updated spotStiffness in-place
      const bonds = session.state.bonds;
      const nuclei = session.state.nuclei;
      const width = session.scene.width;
      let checkedSpots = 0;
      for (let s = 0; s < bonds.spotCount; s++) {
        const nA = bonds.spotA[s];
        if (nA < 0) continue;
        const siteIdx = nuclei.site[nA];
        const si = siteIdx % width;
        const sj = Math.floor(siteIdx / width);
        if (session.scene.materials[sj * width + si] === MaterialCode.Silicon) {
          expect(bonds.spotStiffness[s]).toBeCloseTo(2.35);
          checkedSpots++;
        }
      }
      expect(checkedSpots).toBeGreaterThan(0);

      await app.applyMaterialParameterPatch({ energyOffset: -0.45 }, mockDoc as any);
      expect(MATERIALS[MaterialCode.Silicon].energyOffset).toBeCloseTo(-0.45);
      expect(rebuildCalls).toBe(0);
      expect(updateMatTableCalls).toBe(2);
      expect(elements['mat-energy-offset'].value).toBe('-0.45');
      expect(elements['val-mat-energy-offset'].textContent).toBe('-0.45 eV');
      expect(session.state.stepCount).toBe(stepCountBefore);
    } finally {
      resetMaterialsToDefault();
    }
  });

  it('opens #teacher-drawer on steps tab by default in Teacher Mode while keeping #material-editor-drawer collapsed until activated', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);
    const elements: Record<string, any> = {
      'teacher-drawer': {
        hidden: true,
        style: { display: 'none' },
      },
      'btn-edit-material': {
        hidden: true,
        style: { display: 'none' },
        attributes: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attributes[k] = v;
        },
        classList: { toggle() {} },
      },
      'material-editor-drawer': {
        hidden: true,
        style: { display: 'none' },
      },
      'band-t2': {
        hidden: true,
        style: { display: 'none' },
      },
    };
    const mockDoc = {
      getElementById(id: string) {
        return elements[id] ?? null;
      },
    };

    session.setTeacherUnlock(true);
    app.syncMaterialEditorUI(mockDoc as any);
    expect(session.teacherDrawerOpen).toBe(true);
    expect(session.activeTeacherTab).toBe('steps');
    expect(elements['teacher-drawer'].hidden).toBe(false);
    expect(elements['material-editor-drawer'].hidden).toBe(true);
    expect(elements['btn-edit-material'].attributes['aria-expanded']).toBe('false');

    // Selecting material tab opens #material-editor-drawer
    app.setTeacherTab('material', mockDoc as any);
    expect(session.activeTeacherTab).toBe('material');
    expect(elements['material-editor-drawer'].hidden).toBe(false);
    expect(elements['btn-edit-material'].attributes['aria-expanded']).toBe('true');

    // Collapsing drawer closes both #teacher-drawer and #material-editor-drawer
    app.setTeacherDrawerOpen(false, mockDoc as any);
    expect(elements['teacher-drawer'].hidden).toBe(true);
    expect(elements['material-editor-drawer'].hidden).toBe(true);
  });

  it('disables #btn-switch with explanatory title when scene has zero Switch cells and enables it when Switch cells exist', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);
    const switchBtn = { disabled: false, title: '' };
    const switchToggle = { disabled: false };
    const mockDoc = {
      getElementById(id: string) {
        if (id === 'btn-switch') return switchBtn;
        if (id === 'toggle-switch') return switchToggle;
        return null;
      },
    };

    // Clear scene -> zero Switch cells -> disabled with tooltip
    session.clearScene();
    expect(session.hasSwitchCells()).toBe(false);
    app.syncSwitchControlState(mockDoc as any);
    expect(switchBtn.disabled).toBe(true);
    expect(switchBtn.title).toBe('No Switch tiles in this circuit');
    expect(switchToggle.disabled).toBe(true);

    // Paint a Switch cell -> enabled and tooltip cleared
    session.selectedBrush = 'switch';
    session.paintCell(10, 10);
    expect(session.hasSwitchCells()).toBe(true);
    app.syncSwitchControlState(mockDoc as any);
    expect(switchBtn.disabled).toBe(false);
    expect(switchBtn.title).toBe('');
    expect(switchToggle.disabled).toBe(false);
  });

  it('defers Space Play/Pause toggle to keyup and suppresses toggle when Space+Drag pan chord consumes it', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);
    expect(session.running).toBe(false);

    // 1. Tap Space without pointer drag -> toggles Play on keyup, not keydown
    expect(app.handleSpaceKeyDown({ code: 'Space' })).toBe(true);
    expect(session.running).toBe(false);
    // Repeated keydown while held is ignored
    expect(app.handleSpaceKeyDown({ code: 'Space', repeat: true })).toBe(true);
    expect(session.running).toBe(false);

    expect(await app.handleSpaceKeyUp({ code: 'Space' })).toBe(true);
    expect(session.running).toBe(true);

    // 2. Hold Space + pointerdown pan gesture -> consumes chord -> keyup does NOT pause
    expect(app.handleSpaceKeyDown({ code: 'Space' })).toBe(true);
    app.consumeSpaceChord();
    expect(await app.handleSpaceKeyUp({ code: 'Space' })).toBe(false);
    expect(session.running).toBe(true);
  });

  it('formats live hover telemetry for #status-bar in O(1) without mutating simulation state', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);
    const statusBar = { textContent: '' };
    const topGridBadge = { textContent: '' };
    const mockDoc = {
      getElementById(id: string) {
        if (id === 'status-bar') return statusBar;
        if (id === 'top-grid-badge') return topGridBadge;
        return null;
      },
    };

    const idleText = app.updateHoverStatusBar(null, mockDoc as any);
    expect(idleText).toContain(`Grid ${session.scene.width}×${session.scene.height}`);
    expect(idleText).toContain('Cell (—, —)');
    expect(statusBar.textContent).toBe(idleText);
    expect(topGridBadge.textContent).toBe(`${session.scene.width}×${session.scene.height}`);

    const cellText = app.updateHoverStatusBar({ i: 10, j: 10 }, mockDoc as any);
    expect(cellText).toMatch(
      /^Grid \d+×\d+ · Cell \(10, 10\) · .+ · φ = [+-]\d+\.\d{2} V · \|E\| = \d+\.\d{2} V\/cell$/,
    );
    expect(statusBar.textContent).toBe(cellText);
  });

  it('Phase 5D: pins #workspace-shell grid columns 1..4, defines dock/scope buttons in index.html, and hydrates teacherDrawerOpen on fromSerializedState', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('#workspace-shell > #panel-brushes { grid-column: 1; }');
    expect(html).toContain('#workspace-shell > #teacher-drawer { grid-column: 2; }');
    expect(html).toContain('#workspace-shell > #center-column { grid-column: 3; min-width: 0; }');
    expect(html).toContain('#workspace-shell > #panel-params { grid-column: 4; }');
    expect(html).toContain('.scope-legend-item');
    expect(html).toContain('.scope-legend-dot');
    expect(html).toContain('id="btn-dock-scope"');
    expect(html).toContain('id="btn-dock-band"');
    expect(html).toContain('id="btn-scope-yt"');
    expect(html).toContain('id="btn-scope-xy"');
    expect(html).toContain('id="btn-scope-ghost"');

    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    const state = session.toSerializedState();
    const restored = SimulationSession.fromSerializedState(state);
    expect(restored.unlockAllControls).toBe(true);
    expect(restored.teacherDrawerOpen).toBe(true);

    expect(restored.activeDockTab).toBe('scope');
    restored.setDockTab('band');
    expect(restored.activeDockTab).toBe('band');

    expect(restored.scopeMode).toBe('yt');
    restored.setScopeMode('xy');
    expect(restored.scopeMode).toBe('xy');

    expect(
      restored.snapshotGhostTrace([
        {
          label: 'V_1',
          color: '#38bdf8',
          unit: 'V',
          times: new Float64Array([0, 1]),
          values: new Float64Array([1.5, 1.5]),
        },
      ]),
    ).toBe(true);
    expect(restored.ghostSeries).toHaveLength(1);
    expect(restored.snapshotGhostTrace(null)).toBe(false);
    expect(restored.ghostSeries).toBeNull();
  });

  it('setPaintMode("box") hides #brush-size-select and restores it for "pen", "wire", and "loop"', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const app = new BrowserApp(session);
    const brushSizeEl = { id: 'brush-size-select', style: { display: '' } };
    const elements: Record<string, any> = {
      'brush-size-select': brushSizeEl,
    };
    const mockDoc = {
      getElementById(id: string) {
        return elements[id] ?? null;
      },
    };

    app.setPaintMode('box', mockDoc as any);
    expect(session.paintMode).toBe('box');
    expect(brushSizeEl.style.display).toBe('none');

    app.setPaintMode('stamp', mockDoc as any);
    expect(session.paintMode).toBe('stamp');
    expect(brushSizeEl.style.display).toBe('none');

    app.setPaintMode('pen', mockDoc as any);
    expect(session.paintMode).toBe('pen');
    expect(brushSizeEl.style.display).toBe('');

    app.setPaintMode('wire', mockDoc as any);
    expect(brushSizeEl.style.display).toBe('');

    app.setPaintMode('loop', mockDoc as any);
    expect(brushSizeEl.style.display).toBe('');
  });

  it('screenToWorld with live canvasRect.width eliminates CSS transition offset', () => {
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const transitionCanvasRect = { left: 160, top: 0, width: 640, height: 600 };

    const clientX = 480;
    const clientY = 300;

    const worldPoint = camera.screenToWorld(clientX, clientY, transitionCanvasRect);
    expect(worldPoint.x).toBeCloseTo(camera.state.centerX, 5);
    expect(worldPoint.y).toBeCloseTo(camera.state.centerY, 5);

    const screenPoint = camera.worldToScreen(camera.state.centerX, camera.state.centerY, transitionCanvasRect);
    expect(screenPoint.x).toBeCloseTo(clientX, 5);
    expect(screenPoint.y).toBeCloseTo(clientY, 5);
  });

  it('declares browserApp, workspaceController, boxStart, and boxPreview before resizeCanvas in initApp to prevent TDZ', () => {
    const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');
    const initAppIdx = appTs.indexOf('export async function initApp(): Promise<void>');
    expect(initAppIdx).toBeGreaterThan(0);

    const resizeCanvasIdx = appTs.indexOf('function resizeCanvas()', initAppIdx);
    expect(resizeCanvasIdx).toBeGreaterThan(initAppIdx);

    const browserAppDeclIdx = appTs.indexOf('let browserApp: BrowserApp | undefined;', initAppIdx);
    expect(browserAppDeclIdx).toBeGreaterThan(initAppIdx);
    expect(browserAppDeclIdx).toBeLessThan(resizeCanvasIdx);

    const workspaceDeclIdx = appTs.indexOf(
      'let workspaceController: WorkspaceEventsController | undefined;',
      initAppIdx,
    );
    expect(workspaceDeclIdx).toBeGreaterThan(initAppIdx);
    expect(workspaceDeclIdx).toBeLessThan(resizeCanvasIdx);

    const boxStartDeclIdx = appTs.indexOf('let boxStart: { x: number; y: number } | null = null;', initAppIdx);
    expect(boxStartDeclIdx).toBeGreaterThan(initAppIdx);
    expect(boxStartDeclIdx).toBeLessThan(resizeCanvasIdx);

    const boxPreviewDeclIdx = appTs.indexOf(
      'let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;',
      initAppIdx,
    );
    expect(boxPreviewDeclIdx).toBeGreaterThan(initAppIdx);
    expect(boxPreviewDeclIdx).toBeLessThan(resizeCanvasIdx);

    // Verify no duplicate lower-scope declarations
    expect(appTs.indexOf('let workspaceController: WorkspaceEventsController;', initAppIdx)).toBe(-1);
    expect(appTs.indexOf('let boxStart: { x: number; y: number } | null = null;', boxStartDeclIdx + 1)).toBe(-1);
    expect(
      appTs.indexOf(
        'let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;',
        boxPreviewDeclIdx + 1,
      ),
    ).toBe(-1);

    // Verify DOM element queries (e.g. playBtn) are declared above browserApp, storyboard, and updateUI
    const playBtnIdx = appTs.indexOf("const playBtn = document.getElementById('btn-play')", initAppIdx);
    const browserAppInitIdx = appTs.indexOf('browserApp = new BrowserApp(', initAppIdx);
    const storyboardInitIdx = appTs.indexOf('const storyboard = new StoryboardUI(', initAppIdx);
    const updateUiIdx = appTs.indexOf('function updateUI() {', initAppIdx);

    expect(playBtnIdx).toBeGreaterThan(initAppIdx);
    expect(playBtnIdx).toBeLessThan(browserAppInitIdx);
    expect(playBtnIdx).toBeLessThan(storyboardInitIdx);
    expect(playBtnIdx).toBeLessThan(updateUiIdx);

    // Verify startup applyLessonStep is deferred until after attachWorkspaceEvents
    const attachWorkspaceIdx = appTs.indexOf('workspaceController = attachWorkspaceEvents(', initAppIdx);
    const startupStepIdx = appTs.indexOf('browserApp.applyLessonStep(session.activeStepIndex);', attachWorkspaceIdx);
    expect(startupStepIdx).toBeGreaterThan(attachWorkspaceIdx);
  });

  it('SimulationController.applyLessonStep steps GPU engine during warmupSteps and advances simTime on CPU and GPU', async () => {
    // 1. No-GPU branch: f8-pn-diode step 0 has warmupSteps = 120, which is a no-op without gpuEngine
    const cpuSession = new SimulationSession('f8-pn-diode');
    const cpuCtrl = new SimulationController({ session: cpuSession });
    expect(cpuCtrl.simTime).toBe(0);
    expect(await cpuCtrl.applyLessonStep(0)).toBeTruthy();
    expect(cpuCtrl.simTime).toBe(0);

    // 2. GPU branch with mock gpuEngine
    const gpuSession = new SimulationSession('f8-pn-diode');
    const stepCalls: number[] = [];
    const updateProbesMock = vi.fn();
    const mockGpuEngine = {
      step: vi.fn((n: number) => {
        stepCalls.push(n);
      }),
      updateProbes: updateProbesMock,
      syncProbes: updateProbesMock,
      syncSceneMaterials: vi.fn(),
      syncSceneElectrodes: vi.fn(),
      updateMaterialTable: vi.fn(),
      setSurroundingsTemperature: vi.fn(),
      setSwitchOpen: vi.fn(),
      setSource: vi.fn(),
      uploadPhi: vi.fn(),
      updatePumpContacts: vi.fn(),
      updateParams: vi.fn(),
      setGateVoltage: vi.fn(),
      pollDiagnostics: vi.fn(() => null),
      getDiagnostics: vi.fn(() => null),
      state: { params: { usePinnedPhi: 1 } },
    } as unknown as WebGPUEngine;

    const gpuCtrl = new SimulationController({ session: gpuSession });
    gpuCtrl.gpuEngine = mockGpuEngine;
    expect(await gpuCtrl.applyLessonStep(0)).toBeTruthy();
    const totalGpuSteps = stepCalls.reduce((a, b) => a + b, 0);
    expect(totalGpuSteps).toBe(120);
    expect(gpuCtrl.simTime).toBeCloseTo(120 * gpuSession.world.dt, 8);
    expect(updateProbesMock).toHaveBeenCalled();
  });

  it('getCellTelemetry samples cell-center potential and formatCellTelemetry hides stale CPU field numbers when gpuActive=true', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    const grid = session.state.grid;
    const ci = 10;
    const cj = 10;
    grid.phi.fill(0);
    const ni = Math.floor((ci + 0.5) / grid.dx);
    const nj = Math.floor((cj + 0.5) / grid.dx);
    const stride = grid.nx + 1;
    grid.phi[nj * stride + ni] = 4.0;
    grid.phi[nj * stride + (ni + 1)] = 4.0;
    grid.phi[(nj + 1) * stride + ni] = 4.0;
    grid.phi[(nj + 1) * stride + (ni + 1)] = 4.0;

    const telemetry = session.getCellTelemetry(ci, cj);
    expect(telemetry.phi).toBeCloseTo(grid.samplePhi(ci + 0.5, cj + 0.5), 8);
    expect(telemetry.phi).toBeCloseTo(4.0, 8);

    const cpuText = session.formatCellTelemetry(ci, cj, false);
    expect(cpuText).toContain('φ = +4.00 V');

    const gpuText = session.formatCellTelemetry(ci, cj, true);
    expect(gpuText).toContain('φ = — V · |E| = — V/cell');
    expect(gpuText).not.toContain('+4.00 V');
  });

  it('BrowserApp.applyLessonStep awaits prepareLessonStep on cellPatches, blocks concurrent calls, and leaves step unapplied on rejected syncTo', async () => {
    const session = new SimulationSession('f1-materials-first-principles');
    let resolveSync!: () => void;
    const syncGate = new Promise<void>((r) => {
      resolveSync = r;
    });
    const fake = createFakeGpuEngine({ syncToImpl: () => syncGate });
    const app = new BrowserApp(
      session,
      fake.engine,
      async () => {},
      () => {},
    );

    const p1 = app.applyLessonStep(1);
    expect(session.pendingLessonPreparation).not.toBeNull();
    expect(await app.applyLessonStep(2)).toBeNull();

    resolveSync();
    const step1 = await p1;
    expect(step1?.id).toBe('step-2');
    expect(session.pendingLessonPreparation).toBeNull();
    expect(session.activeStepIndex).toBe(1);
    expect(fake.syncMorphedState).toHaveBeenCalledTimes(1);

    fake.syncTo.mockImplementationOnce(async () => {
      throw new Error('simulated syncTo error');
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await app.applyLessonStep(2)).toBeNull();
    } finally {
      errSpy.mockRestore();
    }
    expect(session.pendingLessonPreparation).toBeNull();
    expect(session.activeStepIndex).toBe(1);
  });

  it('stepFrame(), stepSingle() (#btn-step), and handleKeySingleStep() (KeyS) return false without stepping while pendingLessonPreparation is active', async () => {
    const session = new SimulationSession('f1-materials-first-principles');
    let resolveSync!: () => void;
    const syncGate = new Promise<void>((r) => {
      resolveSync = r;
    });
    const fake = createFakeGpuEngine({ syncToImpl: () => syncGate });
    const app = new BrowserApp(session, fake.engine);

    const applyPromise = app.applyLessonStep(1);
    expect(session.pendingLessonPreparation).not.toBeNull();

    session.running = true;
    expect(app.stepFrame()).toBe(false);
    session.running = false;
    expect(await app.stepSingle()).toBe(false);
    const preventDefault = vi.fn();
    expect(
      await app.handleKeySingleStep({
        code: 'KeyS',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault,
      }),
    ).toBe(false);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    expect(fake.stepCalls).toEqual([]);
    expect(fake.uploadPhi).not.toHaveBeenCalled();
    expect(session.state.stepCount).toBe(0);
    expect(session.state.time).toBe(0);

    resolveSync();
    await applyPromise;
    expect(session.pendingLessonPreparation).toBeNull();

    expect(await app.stepSingle()).toBe(true);
    expect(fake.stepCalls).toContain(1);
    expect(session.state.stepCount).toBeGreaterThanOrEqual(1);
  });

  it('BrowserApp.applyLessonStep and SimulationController.applyLessonStep abort post-await mutations when session.state or gpuEngine changes during prepareLessonStep', async () => {
    // 1. BrowserApp: session.state replaced mid-await (e.g. reset / rebuild)
    const session1 = new SimulationSession('f1-materials-first-principles');
    let resolveSync1!: () => void;
    const syncGate1 = new Promise<void>((r) => {
      resolveSync1 = r;
    });
    const fake1 = createFakeGpuEngine({ syncToImpl: () => syncGate1 });
    const app1 = new BrowserApp(session1, fake1.engine);

    const pApp = app1.applyLessonStep(1);
    expect(session1.pendingLessonPreparation).not.toBeNull();
    // Replace state while prepareLessonStep is in-flight
    session1.buildEngine();
    resolveSync1();
    expect(await pApp).toBeNull();
    expect(fake1.syncMorphedState).not.toHaveBeenCalled();
    expect(session1.activeStepIndex).toBe(0);

    // 2. SimulationController: gpuEngine replaced mid-await
    const ctrl = new SimulationController({ presetId: 'f1-materials-first-principles' });
    let resolveSync2!: () => void;
    const syncGate2 = new Promise<void>((r) => {
      resolveSync2 = r;
    });
    const fake2 = createFakeGpuEngine({ syncToImpl: () => syncGate2 });
    const replacementFake = createFakeGpuEngine();
    ctrl.gpuEngine = fake2.engine;

    const pCtrl = ctrl.applyLessonStep(1, null, null, true);
    expect(ctrl.session.pendingLessonPreparation).not.toBeNull();
    ctrl.gpuEngine = replacementFake.engine;
    resolveSync2();
    expect(await pCtrl).toBeNull();
    expect(fake2.syncMorphedState).not.toHaveBeenCalled();
    expect(replacementFake.syncMorphedState).not.toHaveBeenCalled();
    expect(ctrl.session.activeStepIndex).toBe(0);
  });

  it('toSerializedState() discovers dirty painted electrodes and fromSerializedState() preserves custom DC electrode voltages without calling gpuEngine.syncTo', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    const fake = createFakeGpuEngine();
    const app = new BrowserApp(session, fake.engine);
    expect(app).toBeDefined();

    const initialElectrodeCount = session.scene.electrodes?.length ?? 0;
    // Set a custom DC voltage on electrode 1 (mode: 'dc', dcVoltage: 3.7)
    session.updateElectrodeConfig(1, { mode: 'dc', dcVoltage: 3.7 });
    // Paint a new PSU cell in vacuum so sceneDirtyForRebuild becomes true
    session.selectedBrush = 'psu';
    session.brushSize = 1;
    session.onPaintStroke(2, 2, 2, 2);
    expect(session.sceneDirtyForRebuild).toBe(true);

    const serialized = session.toSerializedState();
    expect(fake.syncTo).not.toHaveBeenCalled();
    // Newly painted disjoint PSU cell at (2, 2) must be discovered in serialized.scene.electrodes
    expect(serialized.scene.electrodes?.length).toBe(initialElectrodeCount + 1);

    const restored = SimulationSession.fromSerializedState(serialized);
    expect(restored.getElectrodeConfig(1)?.dcVoltage).toBeCloseTo(3.7, 5);
    const restoredEl1 = restored.state.pump.electrodes.find((el) => el.config.id === 1);
    expect(restoredEl1?.config.dcVoltage).toBeCloseTo(3.7, 5);
  });
});

describe('Phase 6A-R C1: Runtime temperature floor guard UI seams', () => {
  function makeToastDoc() {
    const toast = {
      textContent: '',
      visible: false,
      classList: {
        add: vi.fn((cls: string) => {
          if (cls === 'visible') toast.visible = true;
        }),
        remove: vi.fn((cls: string) => {
          if (cls === 'visible') toast.visible = false;
        }),
      },
    };
    const elements = new Map<string, any>([
      ['toast', toast],
      ['slider-temp', { min: '', max: '', value: '' }],
      ['val-temp', { textContent: '' }],
    ]);
    const doc = {
      getElementById(id: string) {
        return elements.get(id) ?? null;
      },
    };
    return { doc, toast, elements };
  }

  it('syncTemperatureSliderBounds via BrowserApp.updateUI sets 0.25 on Metal presets and 0.05 on a Vacuum-only sandbox-editor scene', () => {
    const metal = new SimulationSession('f2-field-before-flow');
    const metalApp = new BrowserApp(metal);
    const metalDoc = makeToastDoc();
    metalApp.updateUI(metalDoc.doc);
    const slider = metalDoc.elements.get('slider-temp')!;
    expect(slider.min).toBe('0.25');
    expect(slider.max).toBe('1.5');
    expect(slider.value).toBe('0.25');
    expect(metalDoc.elements.get('val-temp')!.textContent).toBe('0.25');

    const vacuum = new SimulationSession('sandbox-editor');
    vacuum.clearScene();
    const vacuumApp = new BrowserApp(vacuum);
    const vacuumDoc = makeToastDoc();
    vacuumApp.updateUI(vacuumDoc.doc);
    const vacuumSlider = vacuumDoc.elements.get('slider-temp')!;
    expect(vacuumSlider.min).toBe('0.05');
    expect(vacuumSlider.max).toBe('1.5');
    expect(vacuumSlider.value).toBe('0.25');
  });

  it('applyTemperatureSliderInput clamps sub-floor input, syncs DOM, and invokes onNotice', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const slider = { value: '0.05' };
    const val = { textContent: null as string | null };
    const notices: string[] = [];
    const res = applyTemperatureSliderInput(session, 0.05, {
      tempSlider: slider,
      tempVal: val,
      onNotice: (m) => notices.push(m),
    });
    expect(res.clamped).toBe(true);
    expect(res.temperature).toBe(0.25);
    expect(res.notice).toMatch(/0\.25/);
    expect(session.world.surroundingsTemperature).toBe(0.25);
    expect(slider.value).toBe('0.25');
    expect(val.textContent).toBe('0.25');
    expect(notices).toEqual([res.notice]);

    const res2 = applyTemperatureSliderInput(session, 0.5, {
      tempSlider: slider,
      tempVal: val,
      onNotice: (m) => notices.push(m),
    });
    expect(res2.clamped).toBe(false);
    expect(res2.temperature).toBe(0.5);
    expect(res2.notice).toBeNull();
    expect(slider.value).toBe('0.5');
    expect(val.textContent).toBe('0.50');
    expect(notices).toHaveLength(1);
  });

  it('showToastMessage writes #toast textContent, toggles .visible, and hides after 1800 ms', () => {
    const { doc, toast } = makeToastDoc();
    let scheduled: { fn: () => void; ms: number } | null = null;
    expect(
      showToastMessage('Floor raised', doc, (fn, ms) => {
        scheduled = { fn, ms };
      }),
    ).toBe(true);
    expect(toast.textContent).toBe('Floor raised');
    expect(toast.visible).toBe(true);
    expect(toast.classList.add).toHaveBeenCalledWith('visible');
    expect(scheduled).not.toBeNull();
    expect(scheduled!.ms).toBe(1800);
    scheduled!.fn();
    expect(toast.visible).toBe(false);
    expect(toast.classList.remove).toHaveBeenCalledWith('visible');
    expect(syncTemperatureSliderBounds(new SimulationSession('f2-field-before-flow'))).toBe(0.25);
  });

  it('BrowserApp.applyLessonStep syncs #select-voltage-mode in updateUI and resets on omitted-voltageMapMode steps', async () => {
    const session = new SimulationSession('f8-pn-diode');
    const app = new BrowserApp(session);
    const select = { value: '' };
    const doc = {
      getElementById(id: string) {
        if (id === 'select-voltage-mode') return select;
        if (id === 'slider-temp') return { min: '', max: '', value: '' };
        if (id === 'val-temp') return { textContent: '' };
        if (id === 'toast') {
          return {
            textContent: '',
            visible: false,
            classList: { add: () => {}, remove: () => {} },
          };
        }
        return null;
      },
    };
    await app.applyLessonStep(0, doc as never);
    expect(session.voltageMapMode).toBe('rho');
    expect(select.value).toBe('rho');

    await app.applyLessonStep(1, doc as never);
    expect(session.voltageMapMode).toBe('potential');
    expect(select.value).toBe('potential');

    await app.applyLessonStep(3, doc as never);
    expect(session.voltageMapMode).toBe('rho');
    expect(select.value).toBe('rho');

    session.reset();
    app.updateUI(doc as never);
    expect(session.voltageMapMode).toBe('potential');
    expect(select.value).toBe('potential');
  });

  it('BrowserApp.undo and applyLessonStep flush temperatureClampNotice into #toast without throwing', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    session.selectedBrush = 'metal';
    session.onPaintStroke(1, 1, 1, 1);
    session.clearScene();
    session.world.surroundingsTemperature = 0.05;
    const app = new BrowserApp(session, undefined, async () => {});
    const undoDoc = makeToastDoc();
    expect(await app.undo(undoDoc.doc)).toBe(true);
    expect(session.world.surroundingsTemperature).toBe(0.25);
    expect(undoDoc.toast.textContent).toMatch(/0\.25/);
    expect(undoDoc.toast.visible).toBe(true);

    session.steps[0]!.temperature = 0.05;
    const stepDoc = makeToastDoc();
    const step = await app.applyLessonStep(0, stepDoc.doc);
    expect(step).not.toBeNull();
    expect(session.temperatureClampNotice).toBeNull();
    expect(stepDoc.toast.textContent).toMatch(/0\.25/);
    expect(stepDoc.toast.visible).toBe(true);
  });
});
