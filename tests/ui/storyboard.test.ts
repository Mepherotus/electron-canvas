/**
 * @module tests/ui/storyboard.test.ts — Storyboard player, callout placement, keyframe recorder, and `voltageMapMode` serialization contracts.
 * @scope Covers callout placement, `resizeSceneNonDestructive` step shifting, `f8-pn-diode` step transitions, teacher keyframe record/update, and Phase 6B `voltageMapMode` B1/B2 oracles.
 * @anti-scope Must never launch a browser or Dawn GPU.
 * @invariants
 * - THE storyboard tests SHALL verify `f8-pn-diode` `applyLessonStep` sets `voltageMapMode = 'rho'` on steps `0` and `3` and resets to `'potential'` on steps `1` and `2` that omit it, and that `toSerializedState`/`fromSerializedState` round-trips or `fallbackStep`-restores `'rho'`.
 * - THE storyboard tests SHALL verify `recordStepFromView` and `updateActiveStepFromView` capture `voltageMapMode` and `loadPreset`/`reset` reset it to `'potential'`.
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
  BrowserApp,
  scoreCalloutPlacement,
  buildCalloutKeepOutRects,
  clipGridRectToScene,
} from '../../src/ui/app.js';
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
});
