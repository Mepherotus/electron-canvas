/**
 * @module tests/ui/lessons.test.ts — Verification of the static lesson JSON corpus and manifest index.
 * @scope
 * - Verify presence and schema validity of all static JSON files in `lessons/`.
 * - Verify `lessons/index.json` manifest structure, version, and complete catalog coverage.
 * @anti-scope
 * - Does not perform dynamic GPU rendering tests.
 * @invariants
 * - THE lessons directory SHALL contain an `index.json` manifest with version 1 and count equal to STAGE1_EXPERIMENTS.length (12).
 * - FOR EACH preset in STAGE1_EXPERIMENTS, a corresponding `<id>.json` file SHALL exist in `lessons/` and validate under `validateSerializedExperimentState`.
 * - THE Phase 6A curriculum presets (`L01`–`L05`) SHALL each define 4 storyboard steps on a `70x40` grid, enforce left-to-right electrode topology on `L01`–`L04`, and satisfy all quantitative physical benchmarks.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { validateSerializedExperimentState, type SerializedExperimentState } from '../../src/ui/share.js';
import type { LessonManifest } from '../../src/ui/lessonExport.js';
import { SimulationSession } from '../../src/ui/app.js';
import { Engine } from '../../src/sim/engine.js';
import { MaterialCode, paintRect } from '../../src/sim/scene.js';
import {
  DEFAULT_MATERIALS,
  MATERIALS,
  resetMaterialsToDefault,
  updateMaterialSpec,
} from '../../src/sim/materials.js';
import type { WebGPUEngine } from '../../src/webgpu/engine.js';
import { evaluateProbe } from '../../src/ui/probes.js';
import { lineCurrent } from '../../src/sim/diagnostics.js';

describe('Curated Lessons JSON Corpus (lessons/)', () => {
  const lessonsDir = path.resolve(process.cwd(), 'lessons');
  const indexJsonPath = path.join(lessonsDir, 'index.json');

  it('has the lessons/ directory on disk', () => {
    expect(fs.existsSync(lessonsDir)).toBe(true);
    expect(fs.statSync(lessonsDir).isDirectory()).toBe(true);
  });

  it('has a valid lessons/index.json manifest matching STAGE1_EXPERIMENTS', () => {
    expect(fs.existsSync(indexJsonPath)).toBe(true);
    const content = fs.readFileSync(indexJsonPath, 'utf-8');
    const manifest = JSON.parse(content) as LessonManifest;

    expect(manifest.version).toBe(1);
    expect(manifest.count).toBe(STAGE1_EXPERIMENTS.length);
    expect(manifest.count).toBe(12);
    expect(manifest.lessons).toHaveLength(12);

    const expectedIds = STAGE1_EXPERIMENTS.map((p) => p.id);
    const manifestIds = manifest.lessons.map((l) => l.id);
    expect(manifestIds).toEqual(expectedIds);

    for (const preset of STAGE1_EXPERIMENTS) {
      const entry = manifest.lessons.find((l) => l.id === preset.id);
      expect(entry).toBeDefined();
      expect(entry!.title).toBe(preset.title);
      expect(entry!.subtitle).toBe(preset.subtitle);
      expect(entry!.file).toBe(`${preset.id}.json`);
      expect(entry!.hasPrediction).toBe(preset.prediction !== undefined);
      expect(entry!.probesCount).toBe(preset.defaultProbes.length);
    }
  });

  it('contains a valid, schema-compliant JSON file for each lesson preset', () => {
    expect(fs.existsSync(lessonsDir)).toBe(true);

    for (const preset of STAGE1_EXPERIMENTS) {
      const lessonFilePath = path.join(lessonsDir, `${preset.id}.json`);
      expect(fs.existsSync(lessonFilePath), `File ${lessonFilePath} should exist`).toBe(true);

      const raw = fs.readFileSync(lessonFilePath, 'utf-8');
      let data: unknown;
      expect(() => {
        data = JSON.parse(raw);
      }).not.toThrow();

      const validated = validateSerializedExperimentState(data);
      expect(validated, `Lesson file ${preset.id}.json must pass validation`).not.toBeNull();
      expect(validated!.presetId).toBe(preset.id);
      expect(validated!.title).toBe(preset.title);
      expect(validated!.subtitle).toBe(preset.subtitle);
      expect(validated!.guidance).toBe(preset.guidance);
      expect(validated!.scene).toBeDefined();
      expect(validated!.scene.w).toBeGreaterThan(0);
      expect(validated!.scene.h).toBeGreaterThan(0);
      expect(validated!.probes).toHaveLength(preset.defaultProbes.length);

      if (preset.worldOverrides) {
        expect(validated!.worldOverrides).toEqual(preset.worldOverrides);
      }
      if (preset.defaultGateVoltage !== undefined) {
        expect(validated!.defaultGateVoltage).toBe(preset.defaultGateVoltage);
      }
      if (preset.prediction) {
        expect(validated!.prediction).toEqual(preset.prediction);
      }
      expect(validated!.steps).toEqual(preset.steps);
    }
  });

  it('deserializes every lesson JSON into SimulationSession and simulates stably', () => {
    for (const preset of STAGE1_EXPERIMENTS) {
      const lessonFilePath = path.join(lessonsDir, `${preset.id}.json`);
      const raw = fs.readFileSync(lessonFilePath, 'utf-8');
      const state = JSON.parse(raw) as SerializedExperimentState;

      const session = SimulationSession.fromSerializedState(state);
      expect(session.preset.id).toBe(state.presetId);
      expect(session.customSubtitle).toBe(state.subtitle);
      expect(session.getEffectiveTitle()).toBe(state.title);
      expect(session.getEffectiveSubtitle()).toBe(state.subtitle);
      expect(session.getEffectiveGuidance()).toBe(state.guidance);
      expect(session.probes.length).toBe(state.probes.length);

      if (state.worldOverrides) {
        for (const [key, val] of Object.entries(state.worldOverrides)) {
          expect(session.world[key as keyof typeof session.world]).toBe(val);
        }
      }

      if (state.defaultGateVoltage !== undefined) {
        expect(session.lastGateVoltage).toBe(state.defaultGateVoltage);
      }

      const engine = session.buildEngine();
      expect(engine.scene.width).toBe(state.scene.w);
      expect(engine.scene.height).toBe(state.scene.h);

      const refScene = preset.buildScene();
      const refEngine = new Engine(refScene, session.world);
      expect(engine.scene.materials).toEqual(refScene.materials);
      expect(engine.electrons.count).toBe(refEngine.electrons.count);
      expect(engine.nuclei.count).toBe(refEngine.nuclei.count);

      if (preset.prediction) {
        expect(session.getEffectivePrediction()).toEqual(preset.prediction);
      } else {
        expect(session.getEffectivePrediction()).toBeUndefined();
      }

      if (state.defaultGateVoltage !== undefined) {
        expect(engine.getGateVoltage()).toBe(state.defaultGateVoltage);
      }

      // Step engine for 10 steps and assert zero NaN / numerical stability
      for (let s = 0; s < 10; s++) {
        expect(() => engine.step()).not.toThrow();
      }

      if (engine.electrons.count > 0) {
        expect(Number.isNaN(engine.electrons.x[0])).toBe(false);
        expect(Number.isNaN(engine.electrons.y[0])).toBe(false);
      }
      expect(Number.isNaN(engine.grid.phi[0])).toBe(false);
      expect(Number.isNaN(engine.grid.ex[0])).toBe(false);
      expect(Number.isNaN(engine.grid.ey[0])).toBe(false);
      expect(Number.isNaN(engine.grid.bz[0])).toBe(false);

      // Verify lossless round-trip to serialized state
      const roundTripped = session.toSerializedState();
      expect(roundTripped.presetId).toBe(state.presetId);
      expect(roundTripped.title).toBe(state.title);
      expect(roundTripped.subtitle).toBe(state.subtitle);
      expect(roundTripped.guidance).toBe(state.guidance);
      expect(roundTripped.scene.w).toBe(state.scene.w);
      expect(roundTripped.scene.h).toBe(state.scene.h);
      expect(roundTripped.probes).toEqual(state.probes);
      if (state.worldOverrides) {
        expect(roundTripped.worldOverrides).toEqual(state.worldOverrides);
      }
      if (state.defaultGateVoltage !== undefined) {
        expect(roundTripped.defaultGateVoltage).toBe(state.defaultGateVoltage);
      }
    }
  });

  describe('Phase 6A: Curriculum Block A Storyboards & Quantitative Benchmarks (L01–L05)', () => {
    const blockAIds = [
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f4-capacitor',
      'f5-inductor',
    ] as const;

    it('defines 4-step storyboards on 70x40 scenes with Step 4 prediction challenges for L01–L05', () => {
      for (const id of blockAIds) {
        const preset = getExperimentById(id);
        const scene = preset.buildScene();
        expect(scene.width).toBe(70);
        expect(scene.height).toBe(40);
        expect(preset.steps).toBeDefined();
        expect(preset.steps).toHaveLength(4);
        for (let idx = 0; idx < 4; idx++) {
          const step = preset.steps![idx];
          expect(step.id).toBe(`step-${idx + 1}`);
          expect(step.label.length).toBeGreaterThan(5);
          expect(step.cameraRect).toBeDefined();
          expect(step.callouts.length).toBeGreaterThanOrEqual(1);
          expect(step.callouts[0].targetCell).toBeDefined();
        }
        expect(preset.steps![3].showPrediction).toBe(true);
      }
    });

    it('enforces left-to-right linear rail topology (ContactMinus on left, ContactPlus on right, no bottom return loop) for L01–L04', () => {
      const linearIds = [
        'f1-materials-first-principles',
        'f2-field-before-flow',
        'f1-wide-vs-narrow',
        'f4-capacitor',
      ] as const;

      for (const id of linearIds) {
        const scene = getExperimentById(id).buildScene();
        let minusSumX = 0;
        let minusCount = 0;
        let plusSumX = 0;
        let plusCount = 0;
        let bottomLoopSites = 0;

        for (let y = 0; y < scene.height; y++) {
          for (let x = 0; x < scene.width; x++) {
            const mat = scene.materials[y * scene.width + x];
            if (mat === MaterialCode.ContactMinus) {
              minusSumX += x;
              minusCount++;
            } else if (mat === MaterialCode.ContactPlus) {
              plusSumX += x;
              plusCount++;
            }
            if (y < 14 && mat !== MaterialCode.Vacuum) {
              bottomLoopSites++;
            }
          }
        }

        expect(minusCount).toBeGreaterThan(0);
        expect(plusCount).toBeGreaterThan(0);
        const minusCentroidX = minusSumX / minusCount;
        const plusCentroidX = plusSumX / plusCount;
        expect(minusCentroidX).toBeLessThan(plusCentroidX);
        expect(bottomLoopSites).toBe(0);
      }
    });

    it('satisfies L01 quantitative target: |I(Metal, E_b=0)| > 0.25 A vs |I(Insulator, E_b=4.5)| < 0.02 A', () => {
      try {
        resetMaterialsToDefault();
        const preset = getExperimentById('f1-materials-first-principles');
        const ammeter = preset.defaultProbes.find((p) => p.type === 'ammeter')!;

        const sMetal = preset.buildScene();
        sMetal.source = { voltage: 6.0, on: true };
        const eMetal = new Engine(sMetal, preset.worldOverrides);
        eMetal.run(150);
        let iMetalSum = 0;
        for (let s = 0; s < 150; s++) {
          eMetal.step();
          iMetalSum += evaluateProbe(ammeter, eMetal);
        }
        const iMetal = Math.abs(iMetalSum / 150);

        updateMaterialSpec(MaterialCode.Insulator, { bondSlots: 1, bindingEnergy: 4.5 });
        const sIns = preset.buildScene();
        paintRect(sIns, 22, 24, 47, 29, MaterialCode.Insulator);
        sIns.source = { voltage: 6.0, on: true };
        const eIns = new Engine(sIns, preset.worldOverrides);
        eIns.run(150);
        let iInsSum = 0;
        for (let s = 0; s < 150; s++) {
          eIns.step();
          iInsSum += evaluateProbe(ammeter, eIns);
        }
        const iIns = Math.abs(iInsSum / 150);

        expect(iMetal).toBeGreaterThan(0.25);
        expect(iIns).toBeLessThan(0.02);
      } finally {
        resetMaterialsToDefault();
      }
    });

    it('satisfies L02 quantitative target: |I(0 V)| < 0.03 A and |I(8 V)| > 0.30 A', () => {
      const preset = getExperimentById('f2-field-before-flow');

      const s0 = preset.buildScene();
      s0.source = { voltage: 0.0, on: true };
      const e0 = new Engine(s0, preset.worldOverrides);
      e0.run(100);
      let sum0 = 0;
      for (let s = 0; s < 200; s++) {
        e0.step();
        sum0 += lineCurrent(e0.grid, 35, 20, 35, 26);
      }
      const i0 = Math.abs(sum0 / 200);

      const s8 = preset.buildScene();
      s8.source = { voltage: 8.0, on: true };
      const e8 = new Engine(s8, preset.worldOverrides);
      e8.run(100);
      let sum8 = 0;
      for (let s = 0; s < 200; s++) {
        e8.step();
        sum8 += lineCurrent(e8.grid, 35, 20, 35, 26);
      }
      const i8 = Math.abs(sum8 / 200);

      expect(i0).toBeLessThan(0.03);
      expect(i8).toBeGreaterThan(0.30);
    });

    it('satisfies L03 quantitative target: |I_wide - I_narrow| / |I_wide| < 0.20 and neck temperature rise dT_neck > 0.05 eV', () => {
      const preset = getExperimentById('f1-wide-vs-narrow');
      const s = preset.buildScene();
      s.source = { voltage: 8.0, on: true };
      const e = new Engine(s, preset.worldOverrides);
      const pWide = preset.defaultProbes.find((p) => p.label === 'I_wide')!;
      const pNarrow = preset.defaultProbes.find((p) => p.label === 'I_narrow')!;
      const pTemp = preset.defaultProbes.find((p) => p.label === 'T_wire')!;

      e.run(80);
      let sumWide = 0;
      let sumNarrow = 0;
      let sumTemp = 0;
      let tempSamples = 0;
      for (let step = 1; step <= 400; step++) {
        e.step();
        sumWide += evaluateProbe(pWide, e);
        sumNarrow += evaluateProbe(pNarrow, e);
        if (step > 300) {
          sumTemp += evaluateProbe(pTemp, e);
          tempSamples++;
        }
      }
      const iWide = sumWide / 400;
      const iNarrow = sumNarrow / 400;
      const tNeck = sumTemp / tempSamples;
      const relDiff = Math.abs(iWide - iNarrow) / Math.max(1e-6, Math.abs(iWide));

      expect(relDiff).toBeLessThan(0.20);
      expect(tNeck - 0.25).toBeGreaterThan(0.05);
    });

    it('satisfies L04 quantitative target: |I_DC(t >> RC)| < 0.05 A vs |I_AC,rms| > 0.15 A', () => {
      const preset = getExperimentById('f4-capacitor');
      const pLead = preset.defaultProbes.find((p) => p.label === 'I_in')!;

      const sDC = preset.buildScene();
      sDC.source = { voltage: 4.0, on: true };
      const eDC = new Engine(sDC, preset.worldOverrides);
      eDC.run(500);
      let sumDC = 0;
      for (let i = 0; i < 100; i++) {
        eDC.step();
        sumDC += evaluateProbe(pLead, eDC);
      }
      const iDC = Math.abs(sumDC / 100);

      const sAC = preset.buildScene();
      sAC.source = { voltage: 8.0, on: true };
      const eAC = new Engine(sAC, preset.worldOverrides);
      for (const el of eAC.electrodes) {
        if (!el.isInsulatedGate) {
          el.config.mode = 'ac';
          el.config.acAmplitude = 8.0;
          el.config.frequency = 0.25;
        }
      }
      eAC.run(80);
      let sumSqAC = 0;
      for (let i = 0; i < 240; i++) {
        eAC.step();
        const cur = evaluateProbe(pLead, eAC);
        sumSqAC += cur * cur;
      }
      const iACRms = Math.sqrt(sumSqAC / 240);

      expect(iDC).toBeLessThan(0.05);
      expect(iACRms).toBeGreaterThan(0.15);
    });

    it('satisfies L05 quantitative target: open-switch Faraday flyback spike >= 5x steady closed-switch voltage', () => {
      const preset = getExperimentById('f5-inductor');
      const s = preset.buildScene();
      const e = new Engine(s, preset.worldOverrides);
      const pSwitch = preset.defaultProbes.find((p) => p.label === 'V_switch')!;

      for (let step = 0; step < 300; step++) {
        e.step();
      }
      const steadyClosedV = Math.abs(evaluateProbe(pSwitch, e));

      e.setSwitchOpen(true);
      let maxKickV = 0;
      for (let step = 0; step < 80; step++) {
        e.step();
        const v = Math.abs(evaluateProbe(pSwitch, e));
        if (v > maxKickV) maxKickV = v;
      }

      expect(maxKickV).toBeGreaterThanOrEqual(5 * steadyClosedV);
    });

    it('resets MATERIALS and spotFreeingEnergy when loading another preset after a storyboard material override', () => {
      try {
        resetMaterialsToDefault();
        const session = new SimulationSession('f1-materials-first-principles');
        session.applyLessonStep(2);
        expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(0.04);

        session.loadPreset('f7-silicon-temperature');
        for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
          expect(MATERIALS[c]).toEqual(DEFAULT_MATERIALS[c]);
        }

        resetMaterialsToDefault();
        const preset = getExperimentById('f7-silicon-temperature');
        const refEngine = new Engine(preset.buildScene(), session.world);
        expect(session.engine.bonds.spotFreeingEnergy).toEqual(
          refEngine.bonds.spotFreeingEnergy,
        );
      } finally {
        resetMaterialsToDefault();
      }
    });

    it('applies absolute step material semantics and uploads GPU material table on every storyboard step', () => {
      try {
        resetMaterialsToDefault();
        const session = new SimulationSession('f1-materials-first-principles');
        let updateMaterialTableCalls = 0;
        const mockGpuEngine = {
          updateMaterialTable: () => {
            updateMaterialTableCalls++;
          },
          syncMorphedState: () => {},
          setSurroundingsTemperature: () => {},
          setSwitchOpen: () => {},
          updateProbes: () => {},
          step: () => {},
        } as unknown as WebGPUEngine;

        session.applyLessonStep(2, { gpuEngine: mockGpuEngine });
        expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(0.04);

        const callsBeforeStep0 = updateMaterialTableCalls;
        session.applyLessonStep(0, { gpuEngine: mockGpuEngine });
        for (let c = MaterialCode.Vacuum; c <= MaterialCode.Switch; c++) {
          expect(MATERIALS[c]).toEqual(DEFAULT_MATERIALS[c]);
        }
        expect(updateMaterialTableCalls - callsBeforeStep0).toBeGreaterThanOrEqual(1);

        session.applyLessonStep(1, { gpuEngine: mockGpuEngine });
        expect(MATERIALS[MaterialCode.Insulator].bindingEnergy).toBe(4.5);
        expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(
          DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy,
        );
      } finally {
        resetMaterialsToDefault();
      }
    });
  });
});

