/**
 * @module tests/ui/storyboard.test.ts — Storyboard player, callout placement, keyframe recorder, and `voltageMapMode`/scope-window serialization contracts.
 * @scope Covers callout placement, `resizeSceneNonDestructive` step shifting, `f8-pn-diode` step transitions, teacher keyframe record/update, Phase 6B `voltageMapMode` B1/B2 oracles, and Phase 6D `scopeAvgSteps`/`scopeTimePerDiv` D2/D3 oracles.
 * @anti-scope Must never launch a browser or Dawn GPU.
 * @invariants
 * - THE storyboard tests SHALL verify `f8-pn-diode` `applyLessonStep` sets `voltageMapMode = 'rho'` on steps `0` and `3` and resets to `'potential'` on steps `1` and `2` that omit it, and that `toSerializedState`/`fromSerializedState` round-trips or `fallbackStep`-restores `'rho'`.
 * - THE storyboard tests SHALL verify `recordStepFromView` and `updateActiveStepFromView` capture `voltageMapMode` and `loadPreset`/`reset` reset it to `'potential'`.
 * - THE storyboard tests SHALL verify `applyLessonStep` sets `scopeAvgSteps`/`scopeTimePerDiv` and resets omitted fields to `512`/`1.0`, serialization round-trips and `fallbackStep`-restores them, teacher keyframes capture them, and `SimulationSession`/`SimulationController` `loadPreset`/`reset` plus `SimulationController` apply/rebuild sync `scopeAveragingWindow` and `probeManager.averagingWindow`.
 * @see ../../src/ui/sessionController.ts
 * @see ../../src/ui/experiments.ts
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { ViewportCamera, computeSafeRect } from '../../src/ui/camera.js';
import { getExperimentById, type LessonStep } from '../../src/ui/experiments.js';
import { exportLessonPresetToJson } from '../../src/ui/lessonExport.js';
import { validateSerializedExperimentState, type SerializedExperimentState } from '../../src/ui/share.js';
import {
  SimulationSession,
  SimulationController,
  BrowserApp,
  scoreCalloutPlacement,
  buildCalloutKeepOutRects,
  clipGridRectToScene,
  computeDefaultProtectRects,
  gridRectToScreenRect,
} from '../../src/ui/app.js';
import { StoryboardUI, shouldShowPredictionCard } from '../../src/ui/storyboard.js';
import { resizeSceneNonDestructive } from '../../src/ui/sessionController.js';
import { TimeSeriesRing } from '../../src/ui/probes.js';

describe('Phase 5E: Storyboard Player, Callout Placement Scorer, Keyframe Recorder & f8-pn-diode 4-Step Lesson', () => {
  it('authors a complete 4-step storyboard on f8-pn-diode and preserves steps through JSON export and validation', () => {
    const preset = getExperimentById('f8-pn-diode');
    expect(preset.steps).toBeDefined();
    expect(preset.steps).toHaveLength(4);

    const [s1, s2, s3, s4] = preset.steps!;
    expect(s1.label).toContain('1. Diffusion & Depletion Dipole');
    expect(s1.cameraRect).toEqual({ x0: 20, y0: 19, x1: 50, y1: 34 });
    expect(s1.spotlightRect).toEqual({ x0: 25, y0: 23, x1: 45, y1: 30 });
    expect(s1.sourceVoltage).toBe(0.0);
    expect(s1.warmupSteps).toBe(120);
    expect(s1.activeDockTab).toBe('scope');
    expect(s1.callouts[0].targetCell).toEqual({ x: 35, y: 26 });

    expect(s2.label).toContain('2. Built-In Potential Hill');
    expect(s2.activeDockTab).toBe('band');
    expect(s2.callouts[0].targetCell).toEqual({ x: 35, y: 26 });

    expect(s3.label).toContain('3. Forward Bias (+13 V)');
    expect(s3.spotlightRect).toBeNull();
    expect(s3.sourceVoltage).toBe(13.0);
    expect(s3.activeDockTab).toBe('scope');
    expect(s3.scopeMode).toBe('yt');

    expect(s4.label).toContain('4. Reverse Bias (-6 V)');
    expect(s4.sourceVoltage).toBe(-6.0);
    expect(s4.scopeMode).toBe('xy');
    expect(s4.showPrediction).toBe(true);

    const exported = exportLessonPresetToJson(preset);
    expect(exported.steps).toHaveLength(4);
    const validated = validateSerializedExperimentState(exported);
    expect(validated).not.toBeNull();
    expect(validated!.steps).toHaveLength(4);
  });

  it('places callouts with zero overlap against protectRects across 36x20, 70x40, 112x64, and 140x80 scenes', () => {
    const dims: ReadonlyArray<readonly [number, number]> = [
      [36, 20],
      [70, 40],
      [112, 64],
      [140, 80],
    ];
    const safe = computeSafeRect(1376, 826, false);

    for (const [w, h] of dims) {
      const scene = createScene(w, h, 42);
      // Horizontal active circuit bar across middle of scene
      const midY = Math.floor(h * 0.5);
      paintRect(scene, 4, midY - 2, w - 4, midY + 2, MaterialCode.Silicon);

      const cam = new ViewportCamera(w, h, 1376, 826, 1.0);
      cam.fitToRect({ x0: 0, y0: 0, x1: w, y1: h }, safe);

      const step: LessonStep = {
        id: 'step-test',
        label: 'Test Step',
        callouts: [
          {
            id: 'c1',
            title: 'Junction',
            bodyHtml: '<p>Depletion region</p>',
            targetCell: { x: Math.floor(w * 0.5), y: midY },
          },
        ],
      };

      const { keepOutRects, protectScreenRects } = buildCalloutKeepOutRects(
        scene,
        step,
        cam,
        null,
      );
      expect(protectScreenRects.length).toBeGreaterThan(0);

      const targetScreen = cam.gridToScreen(w * 0.5 + 0.5, midY + 0.5);
      const placement = scoreCalloutPlacement({
        safeRect: safe,
        cardWidth: 300,
        cardHeight: 110,
        targetScreen,
        keepOutRects,
        protectScreenRects,
        placedCards: [],
      });

      expect(placement.x).toBeGreaterThanOrEqual(safe.left);
      expect(placement.y).toBeGreaterThanOrEqual(safe.top);
      expect(placement.x + placement.w).toBeLessThanOrEqual(safe.right);
      expect(placement.y + placement.h).toBeLessThanOrEqual(safe.bottom);
      expect(placement.overlapsProtectRect).toBe(false);
    }

    // Explicit cardPos over the center circuit triggers overlapsProtectRect = true
    const scene70 = createScene(70, 40, 42);
    paintRect(scene70, 10, 15, 60, 25, MaterialCode.Metal);
    const cam70 = new ViewportCamera(70, 40, 1376, 826, 1.0);
    cam70.fitToRect({ x0: 0, y0: 0, x1: 70, y1: 40 }, safe);
    const step70: LessonStep = {
      id: 's70',
      label: 'Overlap Step',
      callouts: [{ id: 'c0', title: 'Center', bodyHtml: 'Overlap', cardPos: { x: 0.5, y: 0.5 } }],
    };
    const { keepOutRects, protectScreenRects } = buildCalloutKeepOutRects(scene70, step70, cam70, null);
    const explicitPlacement = scoreCalloutPlacement({
      safeRect: safe,
      cardWidth: 300,
      cardHeight: 120,
      cardPos: { x: 0.5, y: 0.5 },
      targetScreen: null,
      keepOutRects,
      protectScreenRects,
      placedCards: [],
    });
    expect(explicitPlacement.slotIndex).toBe(-1);
    expect(explicitPlacement.overlapsProtectRect).toBe(true);
  });

  it('shifts steps geometry (cameraRect, spotlightRect, protectRects, cellPatches, targetCell) during resizeSceneNonDestructive', () => {
    const scene = createScene(70, 40, 42);
    const steps: LessonStep[] = [
      {
        id: 's1',
        label: 'Step 1',
        cameraRect: { x0: 20, y0: 19, x1: 50, y1: 34 },
        spotlightRect: { x0: 25, y0: 23, x1: 45, y1: 30 },
        protectRects: [{ x0: 10, y0: 10, x1: 60, y1: 30 }],
        cellPatches: [{ x0: 15, y0: 15, x1: 35, y1: 25, material: 'donor', stride: 2 }],
        callouts: [
          {
            id: 'c1',
            title: 'Target',
            bodyHtml: 'Body',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
    ];

    const res = resizeSceneNonDestructive(scene, 112, 64, 'center', [], steps);
    expect(res.di).toBe(20);
    expect(res.dj).toBe(12);
    expect(res.steps[0].cameraRect).toEqual({ x0: 40, y0: 31, x1: 70, y1: 46 });
    expect(res.steps[0].spotlightRect).toEqual({ x0: 45, y0: 35, x1: 65, y1: 42 });
    expect(res.steps[0].protectRects?.[0]).toEqual({ x0: 30, y0: 22, x1: 80, y1: 42 });
    expect(res.steps[0].cellPatches?.[0]).toMatchObject({ x0: 35, y0: 27, x1: 55, y1: 37 });
    expect(res.steps[0].callouts[0].targetCell).toEqual({ x: 55, y: 38 });

    // Clamping check when shrinking to 36x20
    const shrunk = clipGridRectToScene({ x0: -5, y0: -2, x1: 90, y1: 50 }, 36, 20);
    expect(shrunk).toEqual({ x0: 0, y0: 0, x1: 35, y1: 19 });
  });

  it('transitions steps via applyLessonStep, morphs cells live, snapshots ghost trace, navigates with [ / ], and cancels camera flight on pan/zoom (Checkpoint 5E-1)', () => {
    const session = new SimulationSession('f8-pn-diode');
    const camera = new ViewportCamera(session.scene.width, session.scene.height, 1376, 826, 1.0);
    const app = new BrowserApp(session, undefined, undefined, undefined, undefined, camera);

    expect(session.steps).toHaveLength(4);
    expect(session.activeStepIndex).toBe(0);
    expect(session.activeSpotlightRect).toEqual({ x0: 25, y0: 23, x1: 45, y1: 30 });

    // Populate a mock probe ring so transitioning snapshots ghostSeries
    const rings = new Map<string, TimeSeriesRing>();
    if (session.probes.length > 0) {
      const r = new TimeSeriesRing(16);
      r.push(0.1, 0.25);
      r.push(0.2, 0.5);
      rings.set(session.probes[0].id, r);
    }

    // Transition to Step 2 (index 1: Band diagram)
    session.applyLessonStep(1, {
      probeRings: rings,
      camera,
      safeRect: app.getSafeRect(),
      skipWarmup: true,
    });
    expect(session.activeStepIndex).toBe(1);
    expect(session.activeDockTab).toBe('band');
    expect(session.ghostSeries).not.toBeNull();
    expect(camera.isAnimating()).toBe(true);

    // Checkpoint 5E-1: manual pan or wheel zoom immediately cancels camera animation
    camera.panByScreenDelta(15, -10, session.scene.width, session.scene.height);
    expect(camera.isAnimating()).toBe(false);

    // Keyboard shortcut ']' advances to Step 3 (index 2: Forward Bias +13 V)
    expect(app.handleStepShortcut({ code: 'BracketRight', key: ']' })).toBe(true);
    expect(session.activeStepIndex).toBe(2);
    expect(session.scene.source.voltage).toBe(13.0);
    expect(session.activeSpotlightRect).toBeNull();
    expect(session.activeDockTab).toBe('scope');
    expect(session.scopeMode).toBe('yt');

    // Keyboard shortcut 'ArrowRight' advances to Step 4 (index 3: Reverse Bias -6 V + prediction)
    expect(app.handleStepShortcut({ code: 'ArrowRight', key: 'ArrowRight' })).toBe(true);
    expect(session.activeStepIndex).toBe(3);
    expect(session.scene.source.voltage).toBe(-6.0);
    expect(session.scopeMode).toBe('xy');
    expect(session.steps[3].showPrediction).toBe(true);

    // Add a cellPatch to Step 1 and verify applyLessonStep morphs the cells live
    session.steps[0].cellPatches = [
      { x0: 10, y0: 10, x1: 13, y1: 13, material: 'donor', stride: 2 },
    ];
    app.applyLessonStep(0);
    expect(siteMaterial(session.scene, 10, 10)).toBe(MaterialCode.Donor);
    expect(siteMaterial(session.scene, 11, 10)).toBe(MaterialCode.Silicon);
  });

  it('applies, resets, and round-trips voltageMapMode across storyboard steps and snapshots (B1/B2)', () => {
    const session = new SimulationSession('f8-pn-diode');
    session.applyLessonStep(0, { skipWarmup: true });
    expect(session.voltageMapMode).toBe('rho');
    session.applyLessonStep(1, { skipWarmup: true });
    expect(session.voltageMapMode).toBe('potential');
    session.applyLessonStep(3, { skipWarmup: true });
    expect(session.voltageMapMode).toBe('rho');
    session.applyLessonStep(2, { skipWarmup: true });
    expect(session.voltageMapMode).toBe('potential');

    session.applyLessonStep(0, { skipWarmup: true });
    const serialized = session.toSerializedState();
    expect(serialized.voltageMapMode).toBe('rho');
    const restored = SimulationSession.fromSerializedState(serialized);
    expect(restored.voltageMapMode).toBe('rho');

    const { voltageMapMode: _topLevelOmitted, ...withoutTopLevel } = serialized;
    const restoredFallback = SimulationSession.fromSerializedState(
      withoutTopLevel as SerializedExperimentState,
    );
    expect(restoredFallback.voltageMapMode).toBe('rho');

    const { steps: _stepsOmitted, ...withoutSteps } = withoutTopLevel;
    const restoredPresetFallback = SimulationSession.fromSerializedState(
      withoutSteps as SerializedExperimentState,
    );
    expect(restoredPresetFallback.voltageMapMode).toBe('rho');

    session.loadPreset('f8-pn-diode');
    expect(session.voltageMapMode).toBe('potential');
    session.applyLessonStep(3, { skipWarmup: true });
    expect(session.voltageMapMode).toBe('rho');
    session.reset();
    expect(session.voltageMapMode).toBe('potential');
  });

  it('captures voltageMapMode in teacher-recorded keyframes and view updates', () => {
    const session = new SimulationSession('sandbox-editor');
    const viewRect = { x0: 10, y0: 8, x1: 40, y1: 28 };
    session.voltageMapMode = 'rho';
    const recorded = session.recordStepFromView(viewRect);
    expect(recorded.voltageMapMode).toBe('rho');
    session.voltageMapMode = 'potential';
    const updated = session.updateActiveStepFromView(viewRect);
    expect(updated.voltageMapMode).toBe('potential');
    expect(session.steps[session.activeStepIndex].voltageMapMode).toBe('potential');
  });

  it('applies scopeAvgSteps/scopeTimePerDiv with omission reset, round-trips and fallback-restores them, and resets on loadPreset/reset (D2/D3)', () => {
    const scopeSteps = (): LessonStep[] => [
      {
        id: 'step-1',
        label: '1. Scope Step',
        scopeAvgSteps: 64,
        scopeTimePerDiv: 50,
        callouts: [],
      },
      { id: 'step-2', label: '2. Omitted Scope Step', callouts: [] },
    ];
    const session = new SimulationSession('f4-capacitor');
    session.steps = scopeSteps();
    expect(session.scopeAvgSteps).toBe(512);
    expect(session.scopeTimePerDiv).toBe(1.0);

    session.applyLessonStep(0, { skipWarmup: true });
    expect(session.scopeAvgSteps).toBe(64);
    expect(session.scopeTimePerDiv).toBe(50);

    const serialized = session.toSerializedState();
    expect(serialized.scopeAvgSteps).toBe(64);
    expect(serialized.scopeTimePerDiv).toBe(50);
    const restored = SimulationSession.fromSerializedState(serialized);
    expect(restored.scopeAvgSteps).toBe(64);
    expect(restored.scopeTimePerDiv).toBe(50);

    const {
      scopeAvgSteps: _topLevelAvgOmitted,
      scopeTimePerDiv: _topLevelTimeOmitted,
      ...withoutTopLevel
    } = serialized;
    const restoredFallback = SimulationSession.fromSerializedState(
      withoutTopLevel as SerializedExperimentState,
    );
    expect(restoredFallback.scopeAvgSteps).toBe(64);
    expect(restoredFallback.scopeTimePerDiv).toBe(50);

    session.applyLessonStep(1, { skipWarmup: true });
    expect(session.scopeAvgSteps).toBe(512);
    expect(session.scopeTimePerDiv).toBe(1.0);

    const l12 = new SimulationSession('f10-rc-lowpass');
    const l12Timebases = [20, 50, 5, 20];
    for (let k = 0; k < 4; k++) {
      l12.applyLessonStep(k, { skipWarmup: true });
      expect(l12.scopeAvgSteps).toBe(64);
      expect(l12.scopeTimePerDiv).toBe(l12Timebases[k]);
    }
    l12.applyLessonStep(1, { skipWarmup: true });
    const l12Serialized = l12.toSerializedState();
    expect(l12Serialized.scopeAvgSteps).toBe(64);
    expect(l12Serialized.scopeTimePerDiv).toBe(50);
    const l12Restored = SimulationSession.fromSerializedState(l12Serialized);
    expect(l12Restored.scopeAvgSteps).toBe(64);
    expect(l12Restored.scopeTimePerDiv).toBe(50);
    const {
      scopeAvgSteps: _l12AvgOmitted,
      scopeTimePerDiv: _l12TimeOmitted,
      ...l12WithoutTopLevel
    } = l12Serialized;
    const l12Fallback = SimulationSession.fromSerializedState(
      l12WithoutTopLevel as SerializedExperimentState,
    );
    expect(l12Fallback.scopeAvgSteps).toBe(64);
    expect(l12Fallback.scopeTimePerDiv).toBe(50);

    session.applyLessonStep(0, { skipWarmup: true });
    session.loadPreset('f4-capacitor');
    expect(session.scopeAvgSteps).toBe(512);
    expect(session.scopeTimePerDiv).toBe(1.0);

    session.steps = scopeSteps();
    session.applyLessonStep(0, { skipWarmup: true });
    expect(session.scopeAvgSteps).toBe(64);
    session.reset();
    expect(session.scopeAvgSteps).toBe(512);
    expect(session.scopeTimePerDiv).toBe(1.0);
  });

  it('syncs SimulationController scopeAveragingWindow and probeManager.averagingWindow on applyLessonStep, loadPreset, and reset', async () => {
    const controller = new SimulationController(new SimulationSession('f4-capacitor'));
    const scopeStep: LessonStep = {
      id: 'step-1',
      label: '1. Scope Controller Step',
      scopeAvgSteps: 64,
      scopeTimePerDiv: 50,
      callouts: [],
    };
    controller.session.steps = [scopeStep];
    expect(controller.scopeAveragingWindow).toBe(512);
    expect(controller.probeManager.averagingWindow).toBe(512);

    await controller.applyLessonStep(0, null, null, true);
    expect(controller.scopeAveragingWindow).toBe(64);
    expect(controller.probeManager.averagingWindow).toBe(64);

    await controller.loadPreset('f4-capacitor');
    expect(controller.scopeAveragingWindow).toBe(512);
    expect(controller.probeManager.averagingWindow).toBe(512);

    controller.session.steps = [scopeStep];
    await controller.applyLessonStep(0, null, null, true);
    expect(controller.scopeAveragingWindow).toBe(64);
    expect(controller.probeManager.averagingWindow).toBe(64);

    await controller.reset();
    expect(controller.scopeAveragingWindow).toBe(512);
    expect(controller.probeManager.averagingWindow).toBe(512);
  });

  it('captures scopeAvgSteps and scopeTimePerDiv in teacher-recorded keyframes and view updates', () => {
    const session = new SimulationSession('sandbox-editor');
    const viewRect = { x0: 10, y0: 8, x1: 40, y1: 28 };
    session.scopeAvgSteps = 64;
    session.scopeTimePerDiv = 50;
    const recorded = session.recordStepFromView(viewRect);
    expect(recorded.scopeAvgSteps).toBe(64);
    expect(recorded.scopeTimePerDiv).toBe(50);
    session.scopeAvgSteps = 256;
    session.scopeTimePerDiv = 5;
    const updated = session.updateActiveStepFromView(viewRect);
    expect(updated.scopeAvgSteps).toBe(256);
    expect(updated.scopeTimePerDiv).toBe(5);
    expect(session.steps[session.activeStepIndex].scopeAvgSteps).toBe(256);
    expect(session.steps[session.activeStepIndex].scopeTimePerDiv).toBe(5);
    const restored = SimulationSession.fromSerializedState(session.toSerializedState());
    expect(restored.scopeAvgSteps).toBe(256);
    expect(restored.scopeTimePerDiv).toBe(5);
  });

  it('supports Teacher Keyframe Recorder operations (record, update, spotlight, add callout, reorder, delete) and defines Phase 5E DOM contracts in index.html', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    expect(html).toContain('id="callout-layer"');
    expect(html).toContain('id="callout-leaders-svg"');
    expect(html).toContain('id="guidance-banner"');
    expect(html).toContain('id="step-scrubber-bar"');
    expect(html).toContain('id="teacher-keyframe-bar"');
    expect(html).toContain('id="btn-step-update"');
    expect(html).toContain('id="btn-step-record"');
    expect(html).toContain('id="btn-step-spotlight"');
    expect(html).toContain('id="btn-step-add-callout"');
    expect(html).toContain('id="btn-step-delete"');

    const session = new SimulationSession('sandbox-editor');
    const camera = new ViewportCamera(session.scene.width, session.scene.height, 1376, 826, 1.0);
    const safe = computeSafeRect(1376, 826, true);
    camera.fitToRect({ x0: 10, y0: 8, x1: 40, y1: 28 }, safe);
    const viewRect = camera.visibleGridRect(safe);

    // 1. Record new step from view
    const recStep = session.recordStepFromView(viewRect);
    expect(recStep.id).toBeTruthy();
    expect(session.steps).toHaveLength(2);
    expect(session.activeStepIndex).toBe(1);

    // 2. Toggle spotlight from view
    const spot = session.setSpotlightFromView(viewRect);
    expect(spot).not.toBeNull();
    expect(session.activeSpotlightRect).toEqual(spot);
    const clearedSpot = session.setSpotlightFromView(null);
    expect(clearedSpot).toBeNull();

    // 3. Add callout to active step
    const co = session.addCalloutToActiveStep({ x: 25, y: 18 });
    expect(co.targetCell).toEqual({ x: 25, y: 18 });
    expect(session.steps[1].callouts.length).toBeGreaterThanOrEqual(2);

    // 4. Update active step from view after changing voltage
    session.setSourceVoltage(9.5);
    const updated = session.updateActiveStepFromView(viewRect);
    expect(updated.sourceVoltage).toBe(9.5);

    // 5. Reorder step 1 up to index 0
    expect(session.reorderStep(1, -1)).toBe(true);
    expect(session.activeStepIndex).toBe(0);
    expect(session.steps[0].sourceVoltage).toBe(9.5);

    // 6. Delete active step (leaves 1 step) and prevent deleting the last remaining step
    expect(session.deleteActiveStep()).toBe(true);
    expect(session.steps).toHaveLength(1);
    expect(session.deleteActiveStep()).toBe(false);
  });

  it('unions default non-vacuum protectRects (including Insulator) with explicit step.protectRects for callout keep-out', () => {
    const scene = createScene(24, 12, 42);
    paintRect(scene, 2, 2, 5, 5, MaterialCode.Metal);
    paintRect(scene, 8, 2, 11, 5, MaterialCode.Insulator);
    const defaultProtect = computeDefaultProtectRects(scene);
    const insulatorRect = defaultProtect.find(
      (r) => r.x0 === 8 && r.y0 === 2 && r.x1 === 10 && r.y1 === 4,
    );
    expect(insulatorRect).toBeDefined();
    expect(defaultProtect.length).toBeGreaterThanOrEqual(2);

    const step: LessonStep = {
      id: 'union-step',
      label: 'Union Step',
      protectRects: [{ x0: 14, y0: 2, x1: 16, y1: 5 }],
      callouts: [],
    };
    const safe = computeSafeRect(800, 600, false);
    const camera = new ViewportCamera(24, 12, 800, 600, 1.0);
    camera.fitToRect({ x0: 0, y0: 0, x1: 24, y1: 12 }, safe);
    const { protectScreenRects, keepOutRects } = buildCalloutKeepOutRects(
      scene,
      step,
      camera,
      null,
    );
    const expectedRects = [...defaultProtect, ...step.protectRects!].map((r) =>
      gridRectToScreenRect(r, camera),
    );
    expect(protectScreenRects).toEqual(expectedRects);
    expect(keepOutRects.slice(0, protectScreenRects.length)).toEqual(protectScreenRects);
  });

  it('shouldShowPredictionCard enforces prediction presence, stepless lessons, explicit showPrediction, and guided Step-1 dismissal', () => {
    const session = new SimulationSession('f4-capacitor');
    expect(session.getEffectivePrediction()).toBeDefined();
    expect(session.steps).toHaveLength(4);
    expect(session.steps[0].showPrediction).not.toBe(true);
    expect(session.steps[3].showPrediction).toBe(true);

    session.activeStepIndex = 0;
    session.unlockAllControls = false;
    expect(shouldShowPredictionCard(session, false)).toBe(true);
    expect(shouldShowPredictionCard(session, true)).toBe(false);

    session.activeStepIndex = 1;
    expect(shouldShowPredictionCard(session, false)).toBe(false);

    session.activeStepIndex = 3;
    expect(shouldShowPredictionCard(session, false)).toBe(true);
    expect(shouldShowPredictionCard(session, true)).toBe(true);

    session.activeStepIndex = 0;
    session.unlockAllControls = true;
    expect(shouldShowPredictionCard(session, false)).toBe(false);

    const savedSteps = session.steps;
    session.steps = [];
    expect(shouldShowPredictionCard(session, true)).toBe(true);
    session.steps = savedSteps;

    session.setCustomLessonMetadata({ prediction: null });
    expect(shouldShowPredictionCard(session, false)).toBe(false);
  });

  it('keeps callouts free of protectRects across all 32 steps of L01/L02/L03/L04/L08/L10/L12/L13 at 1920x1080 and step 0 at 1280x720', () => {
    const ids = [
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f4-capacitor',
      'f8-pn-diode',
      'f9-mosfet-transistor',
      'f10-rc-lowpass',
      'f11-rc-highpass',
    ] as const;
    const checkViewport = (vw: number, vh: number, onlyStep0: boolean) => {
      const safe = computeSafeRect(vw, vh, false);
      for (const id of ids) {
        const preset = getExperimentById(id);
        const scene = preset.buildScene();
        const steps = preset.steps!;
        expect(steps).toHaveLength(4);
        const indices = onlyStep0 ? [0] : [0, 1, 2, 3];
        for (const stepIndex of indices) {
          const step = steps[stepIndex];
          const camera = new ViewportCamera(scene.width, scene.height, vw, vh, 1.0);
          camera.fitToRect(
            step.cameraRect ?? { x0: 0, y0: 0, x1: scene.width, y1: scene.height },
            safe,
          );
          const { keepOutRects, protectScreenRects } = buildCalloutKeepOutRects(
            scene,
            step,
            camera,
            null,
          );
          const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
          for (const co of step.callouts) {
            const targetScreen = co.targetCell
              ? camera.gridToScreen(co.targetCell.x + 0.5, co.targetCell.y + 0.5)
              : null;
            const placement = scoreCalloutPlacement({
              safeRect: safe,
              cardWidth: co.cardWidth ?? 300,
              cardHeight: 110,
              cardPos: co.cardPos,
              targetScreen,
              keepOutRects,
              protectScreenRects,
              placedCards: placed,
            });
            expect(
              placement.overlapsProtectRect,
              `${id} step ${stepIndex} at ${vw}x${vh}`,
            ).toBe(false);
            placed.push({
              x: placement.x,
              y: placement.y,
              w: placement.w,
              h: placement.h,
            });
          }
        }
      }
    };
    checkViewport(1376, 867, false);
    checkViewport(736, 507, true);
  });

  it('renders shortLabel in step pills and clears shortLabel when a Teacher step label is edited', () => {
    class FakeElement {
      tagName: string;
      id = '';
      className = '';
      type = '';
      value = '';
      title = '';
      textContent = '';
      innerHTML = '';
      hidden = false;
      disabled = false;
      style: Record<string, string> = {};
      dataset: Record<string, string> = {};
      children: FakeElement[] = [];
      listeners: Record<string, Array<(e?: unknown) => void>> = {};
      classList = { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false };
      constructor(tag: string) {
        this.tagName = tag.toUpperCase();
      }
      appendChild(child: FakeElement): FakeElement {
        this.children.push(child);
        return child;
      }
      addEventListener(event: string, fn: (e?: unknown) => void): void {
        (this.listeners[event] ??= []).push(fn);
      }
      querySelector(): FakeElement | null {
        return null;
      }
      click(): void {
        for (const fn of this.listeners.click ?? []) fn();
      }
      setAttribute(): void {}
      getAttribute(): string | null {
        return null;
      }
    }
    const pane = new FakeElement('div');
    const scrubberBar = new FakeElement('div');
    const created: FakeElement[] = [];
    const fakeDoc = {
      getElementById(id: string): FakeElement | null {
        if (id === 'step-scrubber-bar') return scrubberBar;
        return null;
      },
      querySelector(selector: string): FakeElement | null {
        if (selector === '[data-teacher-pane="steps"]') return pane;
        return null;
      },
      createElement(tag: string): FakeElement {
        const el = new FakeElement(tag);
        created.push(el);
        return el;
      },
    };
    const globalObj = globalThis as unknown as { document?: unknown };
    const prevDocument = globalObj.document;
    globalObj.document = fakeDoc;
    try {
      const session = new SimulationSession('sandbox-editor');
      session.steps = [
        {
          id: 'step-1',
          label: '1. Original Full Label',
          shortLabel: '1. Short Label',
          callouts: [],
        },
        {
          id: 'step-2',
          label: '2. Second Step',
          shortLabel: '2. Second Short',
          callouts: [],
        },
      ];
      const ui = new StoryboardUI({
        getSession: () => session,
        getCamera: () => null,
        onSelectStep: () => {},
        onStepsMutated: () => {},
      });
      ui.renderStepScrubber();
      const pills = scrubberBar.children.filter((c) =>
        c.className.split(' ').includes('step-pill'),
      );
      expect(pills).toHaveLength(2);
      expect(pills[0].textContent).toBe('1. Short Label');
      expect(pills[0].title).toBe('1. Original Full Label');

      ui.renderTeacherStepsPane();
      const labelInput = created.find(
        (el) => el.className === 'teacher-step-label-input',
      );
      expect(labelInput).toBeDefined();
      labelInput!.value = 'Renamed Step';
      for (const fn of labelInput!.listeners.change ?? []) fn();
      expect(session.steps[0].label).toBe('Renamed Step');
      expect('shortLabel' in session.steps[0]).toBe(false);

      // Without shortLabel the pill falls back to the renamed label, then numeric fallback when empty.
      session.steps[0].label = '';
      session.steps[0].shortLabel = undefined;
      scrubberBar.children.length = 0;
      ui.renderStepScrubber();
      const fallbackPills = scrubberBar.children.filter((c) =>
        c.className.split(' ').includes('step-pill'),
      );
      expect(fallbackPills[0].textContent).toBe('1');
    } finally {
      if (prevDocument === undefined) {
        delete globalObj.document;
      } else {
        globalObj.document = prevDocument;
      }
    }
  });
});
