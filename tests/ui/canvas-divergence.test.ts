/**
 * @module tests/ui/canvas-divergence.test.ts — Canvas divergence, snapshot versioning, startup restore, and runtime temperature-floor regression tests.
 * @scope Covers `getCanvasDivergence`, `applyPatchMaterials`, snapshot round-trips, `#e=` detached sessions, `resolveLoadedSession`, Phase 6A-R A3/A4 clamp oracles, `HOTFIX-2` bypass retirement, Phase 6D `scopeAvgSteps`/`scopeTimePerDiv` snapshot round-trip fields, the single-session sequential Defect 2 walk restoring the edited Vacuum cell after `persistSession`, and the PHYS-4 D5 canonical contact restoration after `flipPolarity`.
 * @anti-scope Must never launch a browser or Dawn GPU.
 * @invariants
 * - THE canvas-divergence suite SHALL verify sub-floor snapshot restore wraps `fromSerializedState` in `not.toThrow()`, clamps to `0.25 eV`, records `startupNotice`, and preserves storage via `resolveStartupSession`.
 * - THE canvas-divergence suite SHALL verify sub-floor custom `applyLessonStep` and live-morphed steps omitting `temperature` clamp to `0.25 eV`, record `temperatureClampNotice`, and notify `gpuEngine.setSurroundingsTemperature`, while forced sub-floor `buildEngine()` throws `StabilityError`.
 * - THE canvas-divergence suite SHALL verify Defect 2 round-trips `scopeAvgSteps`/`scopeTimePerDiv` across every shipped preset and step and Defect 5 runs under a `15_000` ms timeout.
 * - THE canvas-divergence suite SHALL verify PHYS-4 D5: `applyLessonStep(3)` on `f8-pn-diode` after `flipPolarity()` restores canonical contacts, lands `getSignedSourceVoltage() === -6` with P-electrode `< 0 <` N-electrode and empty structural divergence, and leaves custom-painted PSU pads untouched.
 * @see ../../src/ui/sessionController.ts
 * @see ../../src/ui/app.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MaterialCode,
  MATERIALS,
} from '../../src/sim/scene.js';
import {
  DEFAULT_MATERIALS,
  resetMaterialsToDefault,
} from '../../src/sim/materials.js';
import { DEFAULT_WORLD, StabilityError } from '../../src/sim/world.js';
import { applyPatchMaterials } from '../../src/sim/morph.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { exportLessonPresetToJson } from '../../src/ui/lessonExport.js';
import {
  STORAGE_KEY,
  LAST_PRESET_KEY,
  saveStorageState,
  loadStorageState,
  clearStorageState,
  saveLastPresetId,
  loadLastPresetId,
  computePresetHash,
  encodeExperimentHash,
  validateSerializedExperimentState,
  type StorageLike,
} from '../../src/ui/share.js';
import {
  SimulationSession,
  SimulationController,
  getCanvasDivergence,
  persistSession,
} from '../../src/ui/sessionController.js';
import * as appModule from '../../src/ui/app.js';
import {
  BrowserApp,
  syncCanvasDiffBadge,
  resolveStartupSession,
} from '../../src/ui/app.js';
import type { ElectronPump } from '../../src/sim/pump.js';
import { hasActiveAcElectrode } from '../../src/webgpu/layout.js';
import { createFakeGpuEngine } from './helpers/fakeGpuEngine.js';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function createMockDoc() {
  const elements = new Map<string, Record<string, any>>();
  const makeEl = (id: string) => {
    const attrs = new Map<string, string>();
    const el: Record<string, any> = {
      id,
      hidden: false,
      textContent: '',
      title: '',
      value: '',
      checked: false,
      style: { display: '' },
      setAttribute(k: string, v: string) {
        attrs.set(k, v);
        if (k === 'hidden') el.hidden = true;
      },
      getAttribute(k: string) {
        return attrs.get(k) ?? null;
      },
      removeAttribute(k: string) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      showModal: vi.fn(() => {
        attrs.set('open', '');
      }),
      close: vi.fn(() => {
        attrs.delete('open');
      }),
    };
    elements.set(id, el);
    return el;
  };

  for (const id of [
    'canvas-diff-badge',
    'canvas-diff-popover',
    'canvas-diff-popover-summary',
    'canvas-diff-dialog',
    'canvas-diff-dialog-title',
    'canvas-diff-dialog-desc',
    'btn-diff-confirm',
    'btn-diff-cancel',
    'btn-diff-download',
    'experiment-select',
    'psu-electrode-popover',
    'material-editor-title',
    'mat-target-select',
    'mat-valence-electrons',
    'val-mat-valence-electrons',
    'mat-bond-slots',
    'val-mat-bond-slots',
    'mat-binding-energy',
    'val-mat-binding-energy',
    'mat-bond-stiffness',
    'val-mat-bond-stiffness',
    'mat-energy-offset',
    'val-mat-energy-offset',
    'setting-c',
    'setting-heat',
    'setting-fermi',
    'setting-dx',
    'setting-dt',
    'setting-repulsion',
    'setting-coupling',
    'dialog-world-settings',
  ]) {
    makeEl(id);
  }

  return {
    elements,
    getElementById(id: string) {
      return elements.get(id) ?? null;
    },
  };
}

describe('Phase UI-1: Canvas Divergence, Snapshot Versioning & Pristine-Lesson Loading', () => {
  beforeEach(() => {
    resetMaterialsToDefault();
  });

  describe('Deliverable 1 — getCanvasDivergence & applyPatchMaterials', () => {
    it('reports pristine ({ structural: [], stale: false }) for a fresh session', () => {
      const session = new SimulationSession('f2-field-before-flow');
      expect(session.appliedStepIndex).toBeNull();
      expect(getCanvasDivergence(session)).toEqual({
        structural: [],
        stale: false,
      });
    });

    it('detects 1 painted cell vs multiple painted cells with exact singular/plural wording', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      // Paint a single Vacuum cell at (0, 0)
      session.paintCell(0, 0);
      expect(getCanvasDivergence(session).structural).toEqual([
        'Materials: 1 cell changed',
      ]);

      session.paintCell(1, 0);
      expect(getCanvasDivergence(session).structural).toEqual([
        'Materials: 2 cells changed',
      ]);
    });

    it('detects probe addition, removal, and movement', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      const origCount = session.probes.length;
      expect(origCount).toBeGreaterThan(0);

      // Move an existing probe
      session.probes[0] = {
        ...session.probes[0],
        ...(session.probes[0].type === 'voltmeter'
          ? { ax: session.probes[0].ax + 3 }
          : { x0: (session.probes[0] as any).x0 + 3 }),
      } as any;
      expect(getCanvasDivergence(session).structural).toEqual(['Probes edited']);

      // Add a probe
      session.probes.push({
        id: 'v_extra',
        type: 'voltmeter',
        label: 'V_extra',
        ax: 2,
        ay: 2,
        bx: 10,
        by: 2,
      });
      expect(getCanvasDivergence(session).structural).toEqual(['Probes: +1']);

      // Remove two probes (net -1 compared to baseline)
      session.probes.pop();
      session.probes.pop();
      expect(getCanvasDivergence(session).structural).toEqual(['Probes: -1']);
    });

    it('emits all structural strings in the exact specified order', () => {
      const session = new SimulationSession('f2-field-before-flow');
      // 2. Materials changed
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      // 3. Material settings changed
      session.updateMaterialParameters(MaterialCode.Silicon, { bindingEnergy: 2.5 });
      // 4. Electrodes changed (non-dcVoltage field)
      const firstElecId = session.scene.electrodes?.[0]?.id ?? 1;
      session.updateElectrodeConfig(firstElecId, { acAmplitude: 3.0 });
      // 5. Probes: +1
      session.probes.push({
        id: 'v_new',
        type: 'voltmeter',
        label: 'V_new',
        ax: 1,
        ay: 1,
        bx: 5,
        by: 1,
      });
      // 6. Storyboard edited
      session.steps[0].label = 'Edited Step Label';
      // 7. Title edited
      session.customTitle = 'Custom Title';
      // 8. Guidance edited
      session.customGuidance = 'Custom Guidance';
      // 9. Prediction edited
      session.customPrediction = {
        prompt: 'New prompt?',
        options: ['A', 'B'],
        correctIndex: 1,
        explanation: 'Because B.',
      };
      // 10. UI profile edited
      session.customUIProfile = {
        ...session.preset.uiProfile,
        showWorldSettings: !session.preset.uiProfile.showWorldSettings,
      };
      // 11. World settings changed
      session.worldOverrides = {
        ...(session.worldOverrides ?? {}),
        c: DEFAULT_WORLD.c + 1.0,
      };

      expect(getCanvasDivergence(session).structural).toEqual([
        'Materials: 1 cell changed',
        'Material settings changed',
        'Electrodes changed',
        'Probes: +1',
        'Storyboard edited',
        'Title edited',
        'Guidance edited',
        'Prediction edited',
        'UI profile edited',
        'World settings changed',
      ]);

      // 1. Grid size changed comes first when dimensions differ
      session.resizeGrid(36, 20, 'center');
      expect(getCanvasDivergence(session).structural).toEqual([
        'Grid size changed',
        'Material settings changed',
        'Electrodes changed',
        'Probes: +1',
        'Storyboard edited',
        'Title edited',
        'Guidance edited',
        'Prediction edited',
        'UI profile edited',
        'World settings changed',
      ]);
    });

    it('keeps runtime controls (voltage, gate, temperature, switch, layers, step, teacher unlock, unchanged World Settings Apply) pristine', async () => {
      const session = new SimulationSession('f9-mosfet-transistor');
      session.applyLessonStep(0);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Voltage slider (writes source.voltage and electrode dcVoltage)
      session.setSourceVoltage(4.5);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Gate voltage slider (writes gate electrode dcVoltage)
      session.setGateVoltage(2.5);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Direct dcVoltage edit on electrode is also excluded
      const firstId = session.scene.electrodes?.[0]?.id ?? 1;
      session.updateElectrodeConfig(firstId, { dcVoltage: 9.0 });
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Temperature slider (writes world.surroundingsTemperature and/or worldOverrides.surroundingsTemperature)
      session.world.surroundingsTemperature = 0.85;
      session.worldOverrides = {
        ...(session.worldOverrides ?? {}),
        surroundingsTemperature: 0.85,
      };
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Switch toggle
      session.setSwitchOpen(!session.scene.switchOpen);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Layer visibility & dock toggles
      session.layers.voltageMap = !session.layers.voltageMap;
      session.layers.electricField = !session.layers.electricField;
      session.setDockTab('band');
      session.setScopeMode('xy');
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // Teacher unlock toggle
      session.setTeacherUnlock(true);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      // World settings modal Apply with unchanged values
      const mockDoc = createMockDoc();
      const app = new BrowserApp(
        session,
        undefined,
        async () => {},
        () => {},
      );
      app.populateWorldSettingsModal(mockDoc);
      await app.applyWorldSettingsModal(mockDoc);
      expect(getCanvasDivergence(session).structural).toEqual([]);
      expect(getCanvasDivergence(session).stale).toBe(false);
    });

    it('walks all steps forward and backward through applyLessonStep for every shipped preset with structural staying empty', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const session = new SimulationSession(preset.id);
        expect(
          getCanvasDivergence(session),
          `initial preset ${preset.id}`,
        ).toEqual({ structural: [], stale: false });

        const stepCount = session.steps.length;
        for (let i = 0; i < stepCount; i++) {
          session.applyLessonStep(i);
          expect(session.appliedStepIndex).toBe(i);
          expect(
            getCanvasDivergence(session),
            `forward preset ${preset.id} step ${i}`,
          ).toEqual({ structural: [], stale: false });
        }

        for (let i = stepCount - 1; i >= 0; i--) {
          session.applyLessonStep(i);
          expect(session.appliedStepIndex).toBe(i);
          expect(
            getCanvasDivergence(session),
            `backward preset ${preset.id} step ${i}`,
          ).toEqual({ structural: [], stale: false });
        }
      }
    });

    it('restores electrode mode, AC fields, and dcVoltage when stepping f4-capacitor back from step 4 (index 3)', () => {
      const session = new SimulationSession('f4-capacitor');
      // Step 4 (index 3) configures AC drive on electrode 1
      session.applyLessonStep(3);
      const acElec = session.getElectrodeConfig(1);
      expect(acElec?.mode).toBe('ac');
      expect(acElec?.acAmplitude).toBeGreaterThan(0);

      // Step back to Step 1 (index 0, DC 4.0 V -> electrode 1 is -2.0 V, electrode 2 is +2.0 V)
      session.applyLessonStep(0);
      const dcElec1 = session.getElectrodeConfig(1);
      const dcElec2 = session.getElectrodeConfig(2);
      expect(dcElec1?.mode).toBe('dc');
      expect(dcElec1?.acAmplitude).toBe(0);
      expect(dcElec1?.frequency).toBe(0.15);
      expect(dcElec1?.phase).toBe(0);
      expect(dcElec1?.dcVoltage).toBeCloseTo(-2.0, 5);
      expect(dcElec2?.dcVoltage).toBeCloseTo(2.0, 5);
      expect(getCanvasDivergence(session)).toEqual({
        structural: [],
        stale: false,
      });
    });

    it('keeps Flip Polarity pristine for every preset, through every step and back', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const session = new SimulationSession(preset.id);
        if (session.steps.length > 0) {
          session.applyLessonStep(0, { skipWarmup: true });
        }
        if (!session.flipPolarity()) continue;
        expect(getCanvasDivergence(session).structural, `flip ${preset.id}`).toEqual([]);

        for (let i = 0; i < session.steps.length; i++) {
          session.applyLessonStep(i, { skipWarmup: true });
          expect(
            getCanvasDivergence(session).structural,
            `flip then step ${preset.id} step ${i}`,
          ).toEqual([]);
        }

        session.flipPolarity();
        expect(getCanvasDivergence(session).structural, `flip back ${preset.id}`).toEqual([]);
      }
    });

    it('keeps Flip Polarity pristine on an AC step, where the flip moves the electrode phase', () => {
      const session = new SimulationSession('f4-capacitor');
      session.applyLessonStep(3, { skipWarmup: true });
      const phaseBefore = session.getElectrodeConfig(1)?.phase;
      expect(session.flipPolarity()).toBe(true);
      expect(session.getElectrodeConfig(1)?.phase).not.toBe(phaseBefore);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      session.updateElectrodeConfig(1, { phase: 1 });
      expect(getCanvasDivergence(session).structural).toEqual(['Electrodes changed']);
    });

    it('D5: restores canonical contact polarity on applyLessonStep after Flip Polarity and preserves custom-painted PSU pads', () => {
      const session = new SimulationSession('f8-pn-diode');
      session.applyLessonStep(2, { skipWarmup: true });
      expect(session.getSignedSourceVoltage()).toBe(13);
      expect(session.flipPolarity()).toBe(true);
      expect(session.isContactPolarityFlipped()).toBe(true);
      expect(session.getSignedSourceVoltage()).toBe(-13);
      expect(getCanvasDivergence(session)).toEqual({ structural: [], stale: false });

      const fake = createFakeGpuEngine();
      const restored = session.applyLessonStep(3, {
        skipWarmup: true,
        gpuEngine: fake.engine,
      });
      expect(restored).not.toBeNull();
      expect(session.isContactPolarityFlipped()).toBe(false);
      expect(session.getSignedSourceVoltage()).toBe(-6);
      expect(getCanvasDivergence(session)).toEqual({ structural: [], stale: false });
      const plusElectrode = session.state.pump.electrodes.find(
        (e) => e.isPlusSeed && !e.isInsulatedGate,
      );
      const minusElectrode = session.state.pump.electrodes.find(
        (e) => !e.isPlusSeed && !e.isInsulatedGate,
      );
      expect(plusElectrode).toBeDefined();
      expect(minusElectrode).toBeDefined();
      const plusV = session.state.grid.electrodeVoltages[plusElectrode!.config.id] ?? 0;
      const minusV = session.state.grid.electrodeVoltages[minusElectrode!.config.id] ?? 0;
      expect(plusV).toBeLessThan(0);
      expect(plusV).toBeLessThan(minusV);

      const custom = new SimulationSession('f8-pn-diode');
      custom.applyLessonStep(2, { skipWarmup: true });
      expect(custom.flipPolarity()).toBe(true);
      const customIdx = custom.scene.materials.findIndex(
        (m) => m === MaterialCode.Vacuum,
      );
      expect(customIdx).toBeGreaterThanOrEqual(0);
      custom.scene.materials[customIdx] = MaterialCode.ContactPlus;
      const before = new Uint8Array(custom.scene.materials);
      expect(custom.isContactPolarityFlipped()).toBe(false);
      custom.applyLessonStep(3, { skipWarmup: true });
      expect(custom.scene.materials[customIdx]).toBe(MaterialCode.ContactPlus);
      expect(Array.from(custom.scene.materials)).toEqual(Array.from(before));

      const editedSemi = new SimulationSession('f8-pn-diode');
      editedSemi.applyLessonStep(2, { skipWarmup: true });
      expect(editedSemi.flipPolarity()).toBe(true);
      const semiIdx = editedSemi.scene.materials.findIndex(
        (m) => m === MaterialCode.Vacuum,
      );
      editedSemi.scene.materials[semiIdx] = MaterialCode.Silicon;
      expect(editedSemi.isContactPolarityFlipped()).toBe(true);
      editedSemi.applyLessonStep(3, { skipWarmup: true });
      expect(editedSemi.isContactPolarityFlipped()).toBe(false);
      expect(editedSemi.scene.materials[semiIdx]).toBe(MaterialCode.Silicon);
    });

    it('reports only the real edit when a flip and a painted cell are combined', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.flipPolarity();
      const site = session.scene.materials.findIndex((m) => m === MaterialCode.Vacuum);
      session.scene.materials[site] = MaterialCode.Silicon;
      expect(getCanvasDivergence(session).structural).toEqual(['Materials: 1 cell changed']);
    });

    it('does not save a snapshot for a flip alone', () => {
      const store = new Map<string, string>();
      const storage = {
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      };
      const session = new SimulationSession('f2-field-before-flow');
      session.flipPolarity();
      persistSession(session, storage);
      expect(store.has(STORAGE_KEY)).toBe(false);
    });

    it('applyPatchMaterials paints rectangles identically to morphSceneCells', () => {
      const s1 = new SimulationSession('f1-materials-first-principles');
      const s2 = new SimulationSession('f1-materials-first-principles');
      const patches = s1.steps[1].cellPatches!;
      expect(patches.length).toBeGreaterThan(0);

      s1.applyLessonStep(1);
      applyPatchMaterials(s2.scene, patches);
      expect(s2.scene.materials).toEqual(s1.scene.materials);
    });
  });

  describe('Deliverable 2 — Snapshot Versioning, Staleness & computePresetHash', () => {
    it('computes a deterministic 8-char hex preset hash sensitive to preset fields', () => {
      const preset = STAGE1_EXPERIMENTS[0];
      const h1 = computePresetHash(preset);
      const h2 = computePresetHash(preset);
      expect(h1).toBe(h2);
      expect(h1).toMatch(/^[0-9a-f]{8}$/);

      const modifiedTitle = { ...preset, title: preset.title + ' (v2)' };
      expect(computePresetHash(modifiedTitle)).not.toBe(h1);

      const modifiedGuidance = { ...preset, guidance: preset.guidance + '!' };
      expect(computePresetHash(modifiedGuidance)).not.toBe(h1);
    });

    it('handles stale: true (hash mismatch), stale: "unknown" (v: 1 migration), and preserves stale hash across saves', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);

      // Fresh edit has loadedPresetHash === undefined -> stale: false, stamps current hash on save
      expect(session.loadedPresetHash).toBeUndefined();
      expect(getCanvasDivergence(session).stale).toBe(false);
      const v2Fresh = session.toSerializedState();
      expect(v2Fresh.v).toBe(2);
      expect(v2Fresh.presetHash).toBe(computePresetHash(session.preset));

      // Hash mismatch -> stale: true, and saving preserves the stale hash
      const staleState = { ...v2Fresh, presetHash: '0000dead' };
      const restoredStale = SimulationSession.fromSerializedState(staleState);
      expect(restoredStale.loadedPresetHash).toBe('0000dead');
      expect(getCanvasDivergence(restoredStale)).toEqual({
        structural: ['Materials: 1 cell changed'],
        stale: true,
      });
      const resavedStale = restoredStale.toSerializedState();
      expect(resavedStale.presetHash).toBe('0000dead');

      // v: 1 migration without presetHash -> loadedPresetHash === null, stale: 'unknown', omitted on save
      const v1State: any = { ...v2Fresh, v: 1 };
      delete v1State.presetHash;
      const restoredV1 = SimulationSession.fromSerializedState(v1State);
      expect(restoredV1.loadedPresetHash).toBeNull();
      expect(getCanvasDivergence(restoredV1)).toEqual({
        structural: ['Materials: 1 cell changed'],
        stale: 'unknown',
      });
      const resavedV1 = restoredV1.toSerializedState();
      expect(resavedV1.v).toBe(2);
      expect(resavedV1.presetHash).toBeUndefined();

      // When structural is empty, stale is always false even if loadedPresetHash is stale or null
      const pristineWithStaleHash = new SimulationSession('f2-field-before-flow');
      pristineWithStaleHash.loadedPresetHash = '0000dead';
      expect(getCanvasDivergence(pristineWithStaleHash)).toEqual({
        structural: [],
        stale: false,
      });
      pristineWithStaleHash.loadedPresetHash = null;
      expect(getCanvasDivergence(pristineWithStaleHash)).toEqual({
        structural: [],
        stale: false,
      });
    });

    it('round-trips stepIndex, materialOverrides, and showWorldSettings through toSerializedState / fromSerializedState', () => {
      const session = new SimulationSession('f1-materials-first-principles');
      session.applyLessonStep(2);
      session.updateMaterialParameters(MaterialCode.Silicon, {
        bindingEnergy: 2.35,
        bondStiffness: 1.9,
      });
      session.customUIProfile = {
        ...session.preset.uiProfile,
        showWorldSettings: true,
      };

      const serialized = session.toSerializedState();
      expect(serialized.v).toBe(2);
      expect(serialized.stepIndex).toBe(2);
      expect(serialized.materialOverrides?.[MaterialCode.Silicon]?.bindingEnergy).toBeCloseTo(2.35, 5);
      expect(serialized.materialOverrides?.[MaterialCode.Silicon]?.bondStiffness).toBeCloseTo(1.9, 5);
      expect(serialized.uiProfile?.showWorldSettings).toBe(true);

      // Reset MATERIALS before restoring to prove fromSerializedState re-applies materialOverrides
      resetMaterialsToDefault();
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(
        DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy,
      );

      const restored = SimulationSession.fromSerializedState(serialized);
      expect(restored.activeStepIndex).toBe(2);
      expect(restored.appliedStepIndex).toBe(2);
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(2.35, 5);
      expect(MATERIALS[MaterialCode.Silicon].bondStiffness).toBeCloseTo(1.9, 5);
      expect(restored.showWorldSettings()).toBe(true);
    });

    it('applies step materialOverrides on fromSerializedState when state.materialOverrides is absent', () => {
      const session = new SimulationSession('f1-materials-first-principles');
      session.applyLessonStep(2);
      const stepMatBinding = MATERIALS[MaterialCode.Silicon].bindingEnergy;
      const state = session.toSerializedState();
      delete state.materialOverrides;

      resetMaterialsToDefault();
      const restored = SimulationSession.fromSerializedState(state);
      expect(restored.appliedStepIndex).toBe(2);
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(stepMatBinding, 5);
    });

    it('keeps exportLessonPresetToJson at v: 1 so lessons/*.json stay byte-identical', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const exported = exportLessonPresetToJson(preset);
        expect(exported.v).toBe(1);
        expect((exported as any).presetHash).toBeUndefined();
      }
    });
  });

  describe('Deliverable 3 & 4 — Persistence, Startup, Badge States, Keep & Reset', () => {
    it('persistSession writes nothing to STORAGE_KEY when pristine and clears STORAGE_KEY when returning to pristine', () => {
      const storage = createMemoryStorage();
      const session = new SimulationSession('f4-capacitor');
      session.applyLessonStep(0);

      persistSession(session, storage);
      expect(loadStorageState(storage)).toBeNull();
      expect(loadLastPresetId(storage)).toBe('f4-capacitor');

      // Make a structural edit (paint a cell with undo snapshot)
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      persistSession(session, storage);
      expect(loadStorageState(storage)).not.toBeNull();

      // Undo back to pristine -> clears STORAGE_KEY
      session.undo();
      persistSession(session, storage);
      expect(getCanvasDivergence(session).structural).toEqual([]);
      expect(loadStorageState(storage)).toBeNull();
    });

    it('purges a pristine legacy or v2 snapshot at startup and starts fresh from code', () => {
      const storage = createMemoryStorage();
      const pristineSession = new SimulationSession('f6-metal-temperature');
      pristineSession.applyLessonStep(0);
      // Force-write a pristine v: 1 snapshot into STORAGE_KEY (simulating legacy behavior)
      const legacySnapshot: any = {
        ...pristineSession.toSerializedState(),
        v: 1,
      };
      delete legacySnapshot.presetHash;
      saveStorageState(legacySnapshot, storage);
      expect(loadStorageState(storage)).not.toBeNull();

      const resolved = resolveStartupSession('', storage);
      expect(loadStorageState(storage)).toBeNull();
      expect(resolved.session.preset.id).toBe('f6-metal-temperature');
      expect(resolved.shouldApplyStartupStep).toBe(true);
      expect(resolved.fromShareHash).toBe(false);
      expect(resolved.session.loadedPresetHash).toBeUndefined();
    });

    it('restores an edited snapshot at startup and skips startup applyLessonStep so edits survive', () => {
      const storage = createMemoryStorage();
      const edited = new SimulationSession('f1-materials-first-principles');
      edited.applyLessonStep(1);
      edited.selectedBrush = 'metal';
      edited.brushSize = 1;
      edited.paintCell(0, 0);
      edited.updateMaterialParameters(MaterialCode.Silicon, { bindingEnergy: 2.75 });
      persistSession(edited, storage);
      expect(loadStorageState(storage)).not.toBeNull();

      resetMaterialsToDefault();
      const resolved = resolveStartupSession('', storage);
      expect(resolved.shouldApplyStartupStep).toBe(false);
      expect(resolved.session.appliedStepIndex).toBe(1);
      expect(resolved.session.scene.materials[0]).toBe(MaterialCode.Metal);
      expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(2.75, 5);
      expect(getCanvasDivergence(resolved.session).structural).toEqual([
        'Materials: 1 cell changed',
        'Material settings changed',
      ]);
    });

    it('uses LAST_PRESET_KEY when STORAGE_KEY is empty and never clears STORAGE_KEY when loading a #e= link', () => {
      const storage = createMemoryStorage();
      const session = new SimulationSession('f5-inductor');
      persistSession(session, storage);
      expect(loadStorageState(storage)).toBeNull();
      expect(loadLastPresetId(storage)).toBe('f5-inductor');

      const resolvedFromLast = resolveStartupSession('', storage);
      expect(resolvedFromLast.session.preset.id).toBe('f5-inductor');
      expect(resolvedFromLast.shouldApplyStartupStep).toBe(true);

      // Save an edited snapshot in storage, then open a pristine #e= share link
      session.selectedBrush = 'metal';
      session.paintCell(0, 0);
      persistSession(session, storage);
      expect(loadStorageState(storage)).not.toBeNull();

      const sharedPristine = new SimulationSession('f2-field-before-flow');
      const hash = encodeExperimentHash(sharedPristine.toSerializedState());
      const resolvedFromHash = resolveStartupSession(hash, storage);
      expect(resolvedFromHash.fromShareHash).toBe(true);
      expect(resolvedFromHash.session.preset.id).toBe('f2-field-before-flow');
      // Existing localStorage snapshot was not cleared by opening #e=
      expect(loadStorageState(storage)).not.toBeNull();
    });

    it('KeyR (resetSimulation) on a pristine stepped lesson reapplies the active step and stays pristine', async () => {
      const session = new SimulationSession('f1-materials-first-principles');
      session.applyLessonStep(2);
      expect(getCanvasDivergence(session).structural).toEqual([]);

      const mockDoc = createMockDoc();
      const app = new BrowserApp(
        session,
        undefined,
        async () => {
          session.buildEngine();
        },
        () => {},
      );
      await app.resetSimulation(mockDoc);
      expect(session.activeStepIndex).toBe(0);
      expect(session.appliedStepIndex).toBe(0);
      expect(getCanvasDivergence(session)).toEqual({
        structural: [],
        stale: false,
      });
    });

    it('updates #canvas-diff-badge text, data-diff-state, hidden, and tooltip with precedence outdated > unknown > edited > pristine', () => {
      const mockDoc = createMockDoc();
      const badge = mockDoc.getElementById('canvas-diff-badge')!;
      const session = new SimulationSession('f2-field-before-flow');

      // 1. Pristine
      syncCanvasDiffBadge(session, mockDoc);
      expect(badge.getAttribute('data-diff-state')).toBe('pristine');
      expect(badge.hidden).toBe(true);
      expect(badge.title).toBe('');

      // 2. Edited
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      session.probes.push({
        id: 'v_extra',
        type: 'voltmeter',
        label: 'V2',
        ax: 1,
        ay: 1,
        bx: 5,
        by: 1,
      });
      syncCanvasDiffBadge(session, mockDoc);
      expect(badge.getAttribute('data-diff-state')).toBe('edited');
      expect(badge.hidden).toBe(false);
      expect(badge.textContent).toBe('Edited');
      expect(badge.title).toBe('Materials: 1 cell changed · Probes: +1');

      // 3. Unknown (v: 1 migration)
      session.loadedPresetHash = null;
      syncCanvasDiffBadge(session, mockDoc);
      expect(badge.getAttribute('data-diff-state')).toBe('unknown');
      expect(badge.hidden).toBe(false);
      expect(badge.textContent).toBe('May be outdated');
      expect(badge.title).toBe(
        'Saved by an older version · Materials: 1 cell changed · Probes: +1',
      );

      // 4. Outdated (stale === true)
      session.loadedPresetHash = 'deadbeef';
      syncCanvasDiffBadge(session, mockDoc);
      expect(badge.getAttribute('data-diff-state')).toBe('outdated');
      expect(badge.hidden).toBe(false);
      expect(badge.textContent).toBe('Outdated copy');
      expect(badge.title).toBe(
        'Saved before this lesson changed · Materials: 1 cell changed · Probes: +1',
      );
    });

    it('Keep my version adopts current preset hash and transitions badge from outdated/unknown to edited', async () => {
      const mockDoc = createMockDoc();
      const badge = mockDoc.getElementById('canvas-diff-badge')!;
      const popover = mockDoc.getElementById('canvas-diff-popover')!;
      const session = new SimulationSession('f2-field-before-flow');
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      session.loadedPresetHash = 'deadbeef';

      const app = new BrowserApp(
        session,
        undefined,
        async () => {},
        () => {},
      );
      app.updateUI(mockDoc);
      expect(badge.getAttribute('data-diff-state')).toBe('outdated');

      popover.hidden = false;
      app.keepMyVersion(mockDoc);
      expect(session.loadedPresetHash).toBe(computePresetHash(session.preset));
      expect(getCanvasDivergence(session)).toEqual({
        structural: ['Materials: 1 cell changed'],
        stale: false,
      });
      expect(badge.getAttribute('data-diff-state')).toBe('edited');
      expect(popover.hidden).toBe(true);
    });

    it('Reset to the shipped lesson clears custom edits and loadedPresetHash and returns badge to pristine', async () => {
      const mockDoc = createMockDoc();
      const badge = mockDoc.getElementById('canvas-diff-badge')!;
      const session = new SimulationSession('f2-field-before-flow');
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      session.customTitle = 'Custom';
      session.loadedPresetHash = 'deadbeef';

      const app = new BrowserApp(
        session,
        undefined,
        async () => {
          session.buildEngine();
        },
        () => {},
      );
      app.openDiffDialog('reset', undefined, mockDoc);
      expect(mockDoc.getElementById('btn-diff-confirm')!.textContent).toBe('Reset');

      await app.confirmDiffDialog(mockDoc);
      expect(session.loadedPresetHash).toBeUndefined();
      expect(session.customTitle).toBeUndefined();
      expect(getCanvasDivergence(session)).toEqual({
        structural: [],
        stale: false,
      });
      expect(badge.getAttribute('data-diff-state')).toBe('pristine');
      expect(badge.hidden).toBe(true);
    });

    it('opens confirmation dialog when switching lessons with structural edits, and restores selector on Cancel', async () => {
      const mockDoc = createMockDoc();
      const selectEl = mockDoc.getElementById('experiment-select')!;
      const session = new SimulationSession('f2-field-before-flow');
      selectEl.value = session.preset.id;

      const app = new BrowserApp(
        session,
        undefined,
        async () => {
          session.buildEngine();
        },
        () => {},
      );

      // Pristine switch happens immediately without dialog
      const res1 = await app.handleExperimentSelectChange('f4-capacitor', mockDoc);
      expect(res1).toBe('switched');
      expect(session.preset.id).toBe('f4-capacitor');

      // Paint a cell so structural is non-empty
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      session.paintCell(0, 0);
      selectEl.value = 'f5-inductor';

      const res2 = await app.handleExperimentSelectChange('f5-inductor', mockDoc);
      expect(res2).toBe('dialog-opened');
      expect(session.preset.id).toBe('f4-capacitor');
      expect(mockDoc.getElementById('btn-diff-confirm')!.textContent).toBe(
        'Switch lesson',
      );

      // Cancel restores #experiment-select to current preset
      app.cancelDiffDialog(mockDoc);
      expect(selectEl.value).toBe('f4-capacitor');
      expect(session.preset.id).toBe('f4-capacitor');

      // Re-open and confirm switch
      await app.handleExperimentSelectChange('f5-inductor', mockDoc);
      await app.confirmDiffDialog(mockDoc);
      expect(session.preset.id).toBe('f5-inductor');
      expect(getCanvasDivergence(session).structural).toEqual([]);
    });
  });

  describe('HOTFIX-1 Audit Fixes — Structural Step Rebuild & Material Editor UI Sync', () => {
    it('sets sceneDirtyForRebuild, skips gpuEngine calls, and triggers rebuildEngines in both BrowserApp and SimulationController when a step reverses a structural material edit', async () => {
      const session = new SimulationSession('f2-field-before-flow');
      // Teacher edits bondSlots (structural material change)
      session.updateMaterialParameters(MaterialCode.Silicon, {
        bondSlots: 3,
      });
      session.sceneDirtyForRebuild = false;

      const mockGpuEngine: any = {
        updateMaterialTable: vi.fn(),
        syncMorphedState: vi.fn(),
        setSurroundingsTemperature: vi.fn(),
        setSwitchOpen: vi.fn(),
        updateProbes: vi.fn(),
        setSource: vi.fn(),
        uploadPhi: vi.fn(),
        updatePumpContacts: vi.fn(),
        destroy: vi.fn(),
      };

      // Step 1 restores Silicon bondSlots from 3 -> 4 (structural change)
      session.applyLessonStep(1, { gpuEngine: mockGpuEngine });
      expect(session.sceneDirtyForRebuild).toBe(true);
      expect(mockGpuEngine.updateMaterialTable).not.toHaveBeenCalled();
      expect(mockGpuEngine.syncMorphedState).not.toHaveBeenCalled();
      expect(mockGpuEngine.setSurroundingsTemperature).not.toHaveBeenCalled();
      expect(mockGpuEngine.setSwitchOpen).not.toHaveBeenCalled();

      // Verify SimulationController.applyLessonStep triggers rebuildEngines and skips syncGpuParams/syncGpuProbes
      const ctrl = new SimulationController('f2-field-before-flow');
      ctrl.session.updateMaterialParameters(MaterialCode.Silicon, {
        bondSlots: 3,
      });
      ctrl.session.sceneDirtyForRebuild = false;
      ctrl.gpuEngine = mockGpuEngine;
      const rebuildSpy = vi
        .spyOn(ctrl, 'rebuildEngines')
        .mockResolvedValue(undefined);
      const syncParamsSpy = vi.spyOn(ctrl, 'syncGpuParams');
      const syncProbesSpy = vi.spyOn(ctrl, 'syncGpuProbes');

      await ctrl.applyLessonStep(1);
      expect(rebuildSpy).toHaveBeenCalledTimes(1);
      expect(syncParamsSpy).not.toHaveBeenCalled();
      expect(syncProbesSpy).not.toHaveBeenCalled();
      expect(mockGpuEngine.updateMaterialTable).not.toHaveBeenCalled();

      // Verify BrowserApp.applyLessonStep triggers rebuildEngines when sceneDirtyForRebuild is set
      const session2 = new SimulationSession('f2-field-before-flow');
      session2.updateMaterialParameters(MaterialCode.Silicon, {
        bondSlots: 3,
      });
      session2.sceneDirtyForRebuild = false;
      session2.play();
      const rebuildFn = vi.fn().mockResolvedValue(undefined);
      const app = new BrowserApp(
        session2,
        mockGpuEngine,
        rebuildFn,
        () => {},
      );
      await app.applyLessonStep(1);
      expect(session2.running).toBe(false);
      expect(rebuildFn).toHaveBeenCalledWith(false);
      expect(mockGpuEngine.updateMaterialTable).not.toHaveBeenCalled();
    });

    it('BrowserApp.updateUI syncs material editor sliders after a step resets material overrides', async () => {
      const mockDoc = createMockDoc();
      const session = new SimulationSession('f1-materials-first-principles');
      session.selectedBrush = 'silicon';
      session.setEditableMaterialCode(MaterialCode.Silicon);
      const app = new BrowserApp(
        session,
        undefined,
        async () => {},
        () => {},
      );

      await app.applyMaterialParameterPatch({ bindingEnergy: 3.25 }, mockDoc);
      expect(mockDoc.getElementById('mat-binding-energy')!.value).toBe('3.25');

      // Step 0 resets Silicon bindingEnergy back to default
      session.applyLessonStep(0);
      app.updateUI(mockDoc);
      expect(Number(mockDoc.getElementById('mat-binding-energy')!.value)).toBeCloseTo(
        DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy,
        2,
      );
    });
  });

  describe('Phase HOTFIX-2 — Snapshot Restore Safety (Defects 1–5)', () => {
    it('Defect 1: unknown preset id under LAST_PRESET_KEY alone or with snapshot falls back to f2-field-before-flow and overwrites LAST_PRESET_KEY', () => {
      const storage1 = createMemoryStorage();
      saveLastPresetId('gone-id', storage1);
      const res1 = resolveStartupSession('', storage1);
      expect(res1.session.preset.id).toBe('f2-field-before-flow');
      expect(res1.shouldApplyStartupStep).toBe(true);
      expect(res1.fromShareHash).toBe(false);
      expect(loadLastPresetId(storage1)).toBe('f2-field-before-flow');

      const storage2 = createMemoryStorage();
      const base = new SimulationSession('f2-field-before-flow').toSerializedState();
      saveStorageState({ ...base, presetId: 'gone-id' }, storage2);
      saveLastPresetId('gone-id', storage2);
      const res2 = resolveStartupSession('', storage2);
      expect(res2.session.preset.id).toBe('f2-field-before-flow');
      expect(res2.shouldApplyStartupStep).toBe(true);
      expect(res2.fromShareHash).toBe(false);
      expect(loadStorageState(storage2)).toBeNull();
      expect(loadLastPresetId(storage2)).toBe('f2-field-before-flow');
    });

    it('Defect 2: round-trips surroundingsTemperature, activeDockTab, scopeMode, activeSpotlightRect, and stepIndex for every shipped preset and step', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const s = new SimulationSession(preset.id);
        const stepCount = s.steps.length;
        for (let i = 0; i < stepCount; i++) {
          s.applyLessonStep(i, { skipWarmup: true });
          // Edit one cell
          const vacIdx = s.scene.materials.findIndex((m) => m === MaterialCode.Vacuum);
          expect(vacIdx).toBeGreaterThanOrEqual(0);
          s.scene.materials[vacIdx] = MaterialCode.Silicon;

          const expectedTemp = s.world.surroundingsTemperature;
          const expectedDock = s.activeDockTab;
          const expectedMode = s.scopeMode;
          const expectedScopeAvgSteps = s.scopeAvgSteps;
          const expectedScopeTimePerDiv = s.scopeTimePerDiv;
          const expectedSpotlight = s.activeSpotlightRect ? { ...s.activeSpotlightRect } : null;

          const storage = createMemoryStorage();
          persistSession(s, storage);
          s.scene.materials[vacIdx] = MaterialCode.Vacuum;

          const resolved = resolveStartupSession('', storage);
          const restored = resolved.session;
          expect(
            restored.world.surroundingsTemperature,
            `preset ${preset.id} step ${i} session temp`,
          ).toBe(expectedTemp);
          expect(
            restored.state.world.surroundingsTemperature,
            `preset ${preset.id} step ${i} engine temp`,
          ).toBe(expectedTemp);
          expect(
            restored.activeDockTab,
            `preset ${preset.id} step ${i} activeDockTab`,
          ).toBe(expectedDock);
          expect(
            restored.scopeMode,
            `preset ${preset.id} step ${i} scopeMode`,
          ).toBe(expectedMode);
          expect(
            restored.scopeAvgSteps,
            `preset ${preset.id} step ${i} scopeAvgSteps`,
          ).toBe(expectedScopeAvgSteps);
          expect(
            restored.scopeTimePerDiv,
            `preset ${preset.id} step ${i} scopeTimePerDiv`,
          ).toBe(expectedScopeTimePerDiv);
          expect(
            restored.activeSpotlightRect,
            `preset ${preset.id} step ${i} activeSpotlightRect`,
          ).toEqual(expectedSpotlight);
          expect(
            restored.activeStepIndex,
            `preset ${preset.id} step ${i} activeStepIndex`,
          ).toBe(i);
          expect(
            restored.appliedStepIndex,
            `preset ${preset.id} step ${i} appliedStepIndex`,
          ).toBe(i);
        }
      }
    }, 15_000);

    it('Defect 2: absent fields on v: 2 with numeric stepIndex fall back to step values, while v: 1 keeps session values and saved surroundingsTemperature wins over worldOverrides', () => {
      // v: 2 with numeric stepIndex and absent fields takes step values at appliedStepIndex
      const f1 = new SimulationSession('f1-materials-first-principles');
      f1.applyLessonStep(2, { skipWarmup: true });
      const v2State: any = f1.toSerializedState();
      delete v2State.surroundingsTemperature;
      delete v2State.activeDockTab;
      delete v2State.scopeMode;
      delete v2State.spotlightRect;

      const restoredV2 = SimulationSession.fromSerializedState(v2State);
      expect(restoredV2.world.surroundingsTemperature).toBe(0.25);
      expect(restoredV2.state.world.surroundingsTemperature).toBe(0.25);
      expect(restoredV2.activeDockTab).toBe('band');

      // v: 1 state (e.g. f1-materials-first-principles.json) keeps session worldOverrides temperature (0.25), not step 0 (0.15)
      const f1JsonPath = path.resolve(
        process.cwd(),
        'lessons',
        'f1-materials-first-principles.json',
      );
      const f1V1State = JSON.parse(fs.readFileSync(f1JsonPath, 'utf-8'));
      expect(f1V1State.v).toBe(1);
      expect(f1V1State.stepIndex).toBeUndefined();
      const restoredV1 = SimulationSession.fromSerializedState(f1V1State);
      expect(restoredV1.world.surroundingsTemperature).toBe(0.25);
      expect(restoredV1.state.world.surroundingsTemperature).toBe(0.25);

      // Saved surroundingsTemperature wins over worldOverrides.surroundingsTemperature, and spotlightRect: null wins over step spotlightRect
      const f8 = new SimulationSession('f8-pn-diode');
      f8.applyLessonStep(0, { skipWarmup: true });
      expect(f8.activeSpotlightRect).not.toBeNull();
      const customState: any = {
        ...f8.toSerializedState(),
        worldOverrides: { ...(f8.worldOverrides ?? {}), surroundingsTemperature: 0.45 },
        surroundingsTemperature: 0.35,
        spotlightRect: null,
      };
      const restoredCustom = SimulationSession.fromSerializedState(customState);
      expect(restoredCustom.world.surroundingsTemperature).toBe(0.35);
      expect(restoredCustom.state.world.surroundingsTemperature).toBe(0.35);
      expect(restoredCustom.worldOverrides?.surroundingsTemperature).toBe(0.45);
      expect(restoredCustom.activeSpotlightRect).toBeNull();
    });

    it('Defect 3: a session opened from a #e= link (valid or undecodable) sets snapshotDetached = true and never writes or clears storage', () => {
      const storage = createMemoryStorage();
      const savedEdited = new SimulationSession('f5-inductor');
      savedEdited.selectedBrush = 'metal';
      savedEdited.brushSize = 1;
      savedEdited.paintCell(0, 0);
      persistSession(savedEdited, storage);

      const initialSnapshotRaw = storage.getItem(STORAGE_KEY);
      const initialLastPreset = storage.getItem(LAST_PRESET_KEY);
      expect(initialSnapshotRaw).not.toBeNull();
      expect(initialLastPreset).toBe('f5-inductor');

      // 1. Open pristine #e= link
      const pristineShare = new SimulationSession('f2-field-before-flow');
      const validHash = pristineShare.toShareHash();
      const resolvedValid = resolveStartupSession(validHash, storage);
      expect((resolvedValid.session as any).snapshotDetached).toBe(true);

      persistSession(resolvedValid.session, storage);
      resolvedValid.session.selectedBrush = 'metal';
      resolvedValid.session.brushSize = 1;
      resolvedValid.session.paintCell(0, 0);
      persistSession(resolvedValid.session, storage);
      resolvedValid.session.loadPreset('f4-capacitor');
      expect((resolvedValid.session as any).snapshotDetached).toBe(true);
      resolvedValid.session.reset();
      expect((resolvedValid.session as any).snapshotDetached).toBe(true);
      persistSession(resolvedValid.session, storage);

      expect(storage.getItem(STORAGE_KEY)).toBe(initialSnapshotRaw);
      expect(storage.getItem(LAST_PRESET_KEY)).toBe(initialLastPreset);

      // 2. Open undecodable #e= link
      const resolvedInvalid = resolveStartupSession('#e=!!!bad_payload!!!', storage);
      expect((resolvedInvalid.session as any).snapshotDetached).toBe(true);
      persistSession(resolvedInvalid.session, storage);
      resolvedInvalid.session.selectedBrush = 'metal';
      resolvedInvalid.session.brushSize = 1;
      resolvedInvalid.session.paintCell(0, 0);
      persistSession(resolvedInvalid.session, storage);
      resolvedInvalid.session.loadPreset('f4-capacitor');
      persistSession(resolvedInvalid.session, storage);

      expect(storage.getItem(STORAGE_KEY)).toBe(initialSnapshotRaw);
      expect(storage.getItem(LAST_PRESET_KEY)).toBe(initialLastPreset);

      // 3. Normal session (not opened from #e= link) still saves and clears as before
      const normalStorage = createMemoryStorage();
      const resolvedNormal = resolveStartupSession('', normalStorage);
      expect((resolvedNormal.session as any).snapshotDetached).toBe(false);
      resolvedNormal.session.selectedBrush = 'metal';
      resolvedNormal.session.brushSize = 1;
      resolvedNormal.session.paintCell(0, 0);
      persistSession(resolvedNormal.session, normalStorage);
      expect(loadStorageState(normalStorage)).not.toBeNull();
      resolvedNormal.session.undo();
      persistSession(resolvedNormal.session, normalStorage);
      expect(loadStorageState(normalStorage)).toBeNull();
    });

    it('Defect 4: resolveLoadedSession validates JSON, schema, and presetId without mutating MATERIALS or current session on failure, and copies snapshotDetached on success', () => {
      const resolveLoadedSession = (appModule as any).resolveLoadedSession as (
        raw: string,
        current: SimulationSession,
      ) => SimulationSession | null;
      expect(typeof resolveLoadedSession).toBe('function');

      const current = new SimulationSession('f2-field-before-flow');
      (current as any).snapshotDetached = true;
      current.updateMaterialParameters(MaterialCode.Silicon, { bindingEnergy: 2.85 });
      const matBefore = structuredClone(MATERIALS);

      // 1. Invalid JSON
      expect(resolveLoadedSession('{not-json', current)).toBeNull();
      expect(MATERIALS).toEqual(matBefore);

      // 2. Rejected schema
      expect(
        resolveLoadedSession(
          JSON.stringify({ ...current.toSerializedState(), v: 99 }),
          current,
        ),
      ).toBeNull();
      expect(MATERIALS).toEqual(matBefore);

      // 3. Unknown presetId (checked before SimulationSession constructor resets MATERIALS)
      expect(
        resolveLoadedSession(
          JSON.stringify({ ...current.toSerializedState(), presetId: 'unknown-preset-xyz' }),
          current,
        ),
      ).toBeNull();
      expect(MATERIALS).toEqual(matBefore);

      // 4. Valid state builds session and copies snapshotDetached from current
      const targetSession = new SimulationSession('f4-capacitor');
      const validRaw = JSON.stringify(targetSession.toSerializedState());
      (current as any).snapshotDetached = true;
      const loadedDetached = resolveLoadedSession(validRaw, current);
      expect(loadedDetached).not.toBeNull();
      expect(loadedDetached!.preset.id).toBe('f4-capacitor');
      expect((loadedDetached as any).snapshotDetached).toBe(true);

      (current as any).snapshotDetached = false;
      const loadedAttached = resolveLoadedSession(validRaw, current);
      expect(loadedAttached).not.toBeNull();
      expect((loadedAttached as any).snapshotDetached).toBe(false);
    });

    it('Defect 5: buildEngine succeeds across every preset and step (3 builds each), preserves surroundingsTemperature, and still throws StabilityError on Courant violation', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const session = new SimulationSession(preset.id);
        for (let i = 0; i < session.steps.length; i++) {
          session.applyLessonStep(i, { skipWarmup: true });
          const expectedT = session.world.surroundingsTemperature;
          for (let b = 0; b < 3; b++) {
            expect(() => session.buildEngine(), `preset ${preset.id} step ${i} build ${b}`).not.toThrow();
            expect(session.world.surroundingsTemperature).toBe(expectedT);
            expect(session.state.world.surroundingsTemperature).toBe(expectedT);
          }
        }
      }

      // At or above lesson temperature, builds at requested value
      const highTempSession = new SimulationSession('f2-field-before-flow');
      highTempSession.world.surroundingsTemperature = 0.75;
      highTempSession.buildEngine();
      expect(highTempSession.state.world.surroundingsTemperature).toBe(0.75);

      // Raising world.dt past Courant limit still throws StabilityError
      const unstableSession = new SimulationSession('f2-field-before-flow');
      unstableSession.world.dt = 5.0;
      expect(() => unstableSession.buildEngine()).toThrow(StabilityError);

      // Sub-floor temperature is no longer bypassed in buildEngine(): it throws StabilityError
      const subFloorBuildSession = new SimulationSession('f2-field-before-flow');
      subFloorBuildSession.world.surroundingsTemperature = 0.05;
      expect(() => subFloorBuildSession.buildEngine()).toThrow(StabilityError);
    }, 15_000);

    it('Phase 6A-R A3: sub-floor snapshot restore clamps to 0.25 eV before buildEngine, records startupNotice, and resolveStartupSession preserves storage', () => {
      const base = new SimulationSession('f8-pn-diode').toSerializedState();
      const subFloorState: any = {
        ...base,
        surroundingsTemperature: 0.12,
        worldOverrides: { ...(base.worldOverrides ?? {}), surroundingsTemperature: 0.12 },
      };
      let restored: SimulationSession | undefined;
      expect(
        () => {
          restored = SimulationSession.fromSerializedState(subFloorState);
        },
        'sub-floor snapshot restore must clamp, not throw StabilityError',
      ).not.toThrow();
      expect(restored).toBeDefined();
      expect(restored!.world.surroundingsTemperature).toBe(0.25);
      expect(restored!.state.world.surroundingsTemperature).toBe(0.25);
      expect(restored!.worldOverrides?.surroundingsTemperature).toBe(0.25);
      expect(restored!.startupNotice).toMatch(/0\.25/);

      const storage = createMemoryStorage();
      storage.setItem(STORAGE_KEY, JSON.stringify(subFloorState));
      const rawBefore = storage.getItem(STORAGE_KEY);
      const startup = resolveStartupSession('', storage);
      expect(startup.session.world.surroundingsTemperature).toBe(0.25);
      expect(startup.session.state.world.surroundingsTemperature).toBe(0.25);
      expect(startup.session.startupNotice).toMatch(/0\.25/);
      expect(startup.shouldApplyStartupStep).toBe(false);
      expect(storage.getItem(STORAGE_KEY)).toBe(rawBefore);
    });

    it('Phase 6A-R A4: custom sub-floor applyLessonStep clamps to 0.25 eV and records temperatureClampNotice before buildEngine', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.steps[0]!.temperature = 0.05;
      session.applyLessonStep(0, { skipWarmup: true });
      expect(session.world.surroundingsTemperature).toBe(0.25);
      expect(session.state.world.surroundingsTemperature).toBe(0.25);
      expect(session.temperatureClampNotice).toMatch(/0\.25/);
      expect(() => session.buildEngine()).not.toThrow();
    });

    it('Phase 6A-R C1: live-morphed custom step omitting temperature clamps on a sub-floor Vacuum canvas and notifies the GPU engine', () => {
      const session = new SimulationSession('sandbox-editor');
      session.world.surroundingsTemperature = 0.05;
      session.steps = [
        {
          id: 'custom-metal',
          label: 'Custom Metal Patch',
          cellPatches: [
            {
              x0: 2,
              y0: 2,
              x1: 3,
              y1: 3,
              material: 'metal',
            },
          ],
          callouts: [{ id: 'c', title: 'Custom', bodyHtml: 'Custom step.' }],
        },
      ];
      const fake = createFakeGpuEngine();
      const step = session.applyLessonStep(0, {
        gpuEngine: fake.engine,
        skipWarmup: true,
      });
      expect(step).not.toBeNull();
      expect(session.world.surroundingsTemperature).toBe(0.25);
      expect(session.state.world.surroundingsTemperature).toBe(0.25);
      expect(session.temperatureClampNotice).toMatch(/0\.25/);
      expect(fake.setSurroundingsTemperature).toHaveBeenCalledWith(0.25);
    });

    it('Phase 6A-R C1: Clear Canvas -> T = 0.05 -> Undo restores Metal and clamps cleanly before buildEngine', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.clearScene();
      session.world.surroundingsTemperature = 0.05;
      expect(session.world.surroundingsTemperature).toBe(0.05);
      expect(session.undo()).toBe(true);
      expect(session.world.surroundingsTemperature).toBe(0.25);
      expect(session.temperatureClampNotice).toMatch(/0\.25/);
      expect(() => session.buildEngine()).not.toThrow();
      expect(session.state.world.surroundingsTemperature).toBe(0.25);
    });

    it('Phase 6A-R C1: resetMaterialParameters clamps a sub-floor T = 0.05 cleanly without throwing', () => {
      const session = new SimulationSession('f2-field-before-flow');
      session.world.surroundingsTemperature = 0.05;
      expect(() => session.resetMaterialParameters()).not.toThrow();
      expect(session.world.surroundingsTemperature).toBe(0.25);
      expect(session.state.world.surroundingsTemperature).toBe(0.25);
      expect(session.temperatureClampNotice).toMatch(/0\.25/);
    });

    it('Phase PHYS-0D Stage D: validator coerces non-finite worldOverrides.dx to NaN and fromSerializedState + resolveStartupSession sanitize stale dx without clearing storage', () => {
      const base = new SimulationSession('f2-field-before-flow').toSerializedState();

      // Other non-finite numeric overrides remain strictly rejected
      expect(
        validateSerializedExperimentState({
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), c: null as unknown as number },
        }),
      ).toBeNull();

      // Non-finite and non-positive dx values -> 0.5, startupNotice set, storage preserved
      for (const badDx of [null, Number.NaN, Number.POSITIVE_INFINITY, 'bad', 0, -0.5]) {
        const rawObj = {
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), dx: badDx as unknown as number },
        };
        const validated = validateSerializedExperimentState(rawObj);
        expect(validated).not.toBeNull();
        const directSession = SimulationSession.fromSerializedState(validated!);
        expect(directSession.world.dx).toBe(0.5);
        expect(typeof directSession.startupNotice).toBe('string');
        expect(directSession.startupNotice!.length).toBeGreaterThan(0);
        expect(directSession.startupNotice!.includes('\n')).toBe(false);

        // Round-trip through JSON storage where stale dx is the ONLY override
        const storage = createMemoryStorage();
        storage.setItem(STORAGE_KEY, JSON.stringify(rawObj));
        const startup = appModule.resolveStartupSession('', storage);
        expect(startup.session.world.dx).toBe(0.5);
        expect(typeof startup.session.startupNotice).toBe('string');
        expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
      }

      // 1e-5 -> first stable allowlist value >= 0.1:
      // At c = 10, dt = 0.025 -> 0.5; at lesson c = 5, dt = 0.025 -> 0.2 (Courant 0.8839 <= 1)
      {
        const rawC10 = {
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), c: 10, dt: 0.025, dx: 1e-5 },
        };
        const storageC10 = createMemoryStorage();
        storageC10.setItem(STORAGE_KEY, JSON.stringify(rawC10));
        const startupC10 = appModule.resolveStartupSession('', storageC10);
        expect(startupC10.session.world.dx).toBe(0.5);
        expect(typeof startupC10.session.startupNotice).toBe('string');
        expect(storageC10.getItem(STORAGE_KEY)).not.toBeNull();

        const rawC5 = {
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), dx: 1e-5 },
        };
        const storageC5 = createMemoryStorage();
        storageC5.setItem(STORAGE_KEY, JSON.stringify(rawC5));
        const startupC5 = appModule.resolveStartupSession('', storageC5);
        expect(startupC5.session.world.dx).toBe(0.2);
        expect(typeof startupC5.session.startupNotice).toBe('string');
        expect(storageC5.getItem(STORAGE_KEY)).not.toBeNull();
      }

      // 0.35 -> 0.5 (1/round(1/0.35) = 1/3, then upward) and 1.0 -> 0.5, without clearing storage
      for (const staleDx of [0.35, 1 / 3, 1.0]) {
        const rawStale = {
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), dx: staleDx },
        };
        const validated = validateSerializedExperimentState(JSON.parse(JSON.stringify(rawStale)));
        expect(validated).not.toBeNull();
        const fromSer = SimulationSession.fromSerializedState(validated!);
        expect(fromSer.world.dx).toBe(0.5);
        expect(typeof fromSer.startupNotice).toBe('string');

        const storage = createMemoryStorage();
        storage.setItem(STORAGE_KEY, JSON.stringify(rawStale));
        const startup = appModule.resolveStartupSession('', storage);
        expect(startup.session.world.dx).toBe(0.5);
        expect(typeof startup.session.startupNotice).toBe('string');
        expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
      }

      // 0.125 unchanged where stable (e.g. dt = 0.005), startupNotice null, storage preserved
      {
        const raw0125 = {
          ...base,
          worldOverrides: { ...(base.worldOverrides ?? {}), dx: 0.125, dt: 0.005 },
        };
        const validated = validateSerializedExperimentState(JSON.parse(JSON.stringify(raw0125)));
        expect(validated).not.toBeNull();
        const fromSer = SimulationSession.fromSerializedState(validated!);
        expect(fromSer.world.dx).toBe(0.125);
        expect(fromSer.startupNotice).toBeNull();

        const storage = createMemoryStorage();
        storage.setItem(STORAGE_KEY, JSON.stringify(raw0125));
        const startup = appModule.resolveStartupSession('', storage);
        expect(startup.session.world.dx).toBe(0.125);
        expect(startup.session.startupNotice).toBeNull();
        expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
      }
    });
  });
});

describe('Phase 6.0 Option A1: AC electrode live sync through f4-capacitor storyboard transitions', () => {
  it('applyLessonStep through DC -> AC -> DC updates GPU pump contacts and active-AC params on a fake GPU engine', () => {
    const session = new SimulationSession('f4-capacitor');
    const fake = createFakeGpuEngine();
    fake.engine.state.params.usePinnedPhi = 1;
    fake.updatePumpContacts.mockImplementation((pump: ElectronPump) => {
      fake.engine.state.params.hasAcElectrode = hasActiveAcElectrode(pump.electrodes);
    });
    const ctrl = new SimulationController({ session });
    ctrl.gpuEngine = fake.engine;
    const refresh = (
      ctrl as unknown as { refreshGpuElectrodes: () => void }
    ).refreshGpuElectrodes.bind(ctrl);

    session.applyLessonStep(0, { gpuEngine: fake.engine });
    refresh();
    expect(fake.updatePumpContacts).toHaveBeenCalled();
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);

    session.applyLessonStep(3, { gpuEngine: fake.engine });
    refresh();
    expect(fake.engine.state.params.hasAcElectrode).toBe(true);
    expect(session.state.pump.electrodes.some((e) => e.config.mode === 'ac')).toBe(true);

    session.applyLessonStep(1, { gpuEngine: fake.engine });
    refresh();
    expect(fake.engine.state.params.hasAcElectrode).toBe(false);
  });
});
