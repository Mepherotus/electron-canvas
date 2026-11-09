/**
 * @module tests/ui/lessons.test.ts — Verification of the static lesson JSON corpus and manifest index.
 * @scope
 * - Verify presence and schema validity of all static JSON files in `lessons/`.
 * - Verify `lessons/index.json` manifest structure, version, and complete catalog coverage.
 * - Verify `SimState` deserialization, 4-step `70x40` Block A storyboard structure, left-to-right linear rail topology, and cross-lesson material-table reset invariants.
 * @anti-scope
 * - Does not perform dynamic GPU stepping or Tier 2 relational physics tests (which live in `tests/gpu/lessons-tier2.test.ts`).
 * @invariants
 * - THE lessons directory SHALL contain an `index.json` manifest with version 1 and count equal to STAGE1_EXPERIMENTS.length (12).
 * - FOR EACH preset in STAGE1_EXPERIMENTS, THE lessons module SHALL verify that a corresponding `<id>.json` file exists in `lessons/`, validates under `validateSerializedExperimentState`, deserializes into `SimulationSession` with a finite initial `SimState` matching `buildSimState`, and round-trips losslessly.
 * - THE Phase 6A curriculum presets (`L01`–`L05`) SHALL each define 4 storyboard steps on a `70x40` grid, enforce left-to-right electrode topology on `L01`–`L04`, and reset `MATERIALS` and `spotFreeingEnergy` across preset loads and storyboard steps.
 * @see ../gpu/lessons-tier2.test.ts
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { validateSerializedExperimentState, type SerializedExperimentState } from '../../src/ui/share.js';
import type { LessonManifest } from '../../src/ui/lessonExport.js';
import { SimulationSession } from '../../src/ui/app.js';
import { MaterialCode } from '../../src/sim/scene.js';
import {
  DEFAULT_MATERIALS,
  MATERIALS,
  resetMaterialsToDefault,
} from '../../src/sim/materials.js';
import { buildSimState, getGateVoltage } from '../../src/sim/simState.js';
import type { WebGPUEngine } from '../../src/webgpu/engine.js';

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

  it('deserializes every lesson JSON into SimulationSession with matching SimState and round-trips losslessly', () => {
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

      const simState = session.state;
      expect(simState.scene.width).toBe(state.scene.w);
      expect(simState.scene.height).toBe(state.scene.h);

      const refScene = preset.buildScene();
      const refState = buildSimState(refScene, session.world);
      expect(simState.scene.materials).toEqual(refScene.materials);
      expect(simState.electrons.count).toBe(refState.electrons.count);
      expect(simState.nuclei.count).toBe(refState.nuclei.count);

      if (preset.prediction) {
        expect(session.getEffectivePrediction()).toEqual(preset.prediction);
      } else {
        expect(session.getEffectivePrediction()).toBeUndefined();
      }

      if (state.defaultGateVoltage !== undefined) {
        expect(getGateVoltage(simState)).toBe(state.defaultGateVoltage);
      }

      if (simState.electrons.count > 0) {
        expect(Number.isFinite(simState.electrons.x[0])).toBe(true);
        expect(Number.isFinite(simState.electrons.y[0])).toBe(true);
      }
      expect(Number.isFinite(simState.grid.phi[0])).toBe(true);
      expect(Number.isFinite(simState.grid.ex[0])).toBe(true);
      expect(Number.isFinite(simState.grid.ey[0])).toBe(true);
      expect(Number.isFinite(simState.grid.bz[0])).toBe(true);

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
        const refState = buildSimState(preset.buildScene(), session.world);
        expect(session.state.bonds.spotFreeingEnergy).toEqual(
          refState.bonds.spotFreeingEnergy,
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

