/**
 * @module tests/ui/lessons.test.ts — Verification of the static lesson JSON corpus and manifest index.
 * @scope
 * - Verify presence and schema validity of all static JSON files in `lessons/`.
 * - Verify `lessons/index.json` manifest structure, version, and complete catalog coverage.
 * @anti-scope
 * - Does not perform dynamic GPU rendering tests.
 * @invariants
 * - THE lessons directory SHALL contain an `index.json` manifest with version 1 and count equal to STAGE1_EXPERIMENTS.length (11).
 * - FOR EACH preset in STAGE1_EXPERIMENTS, a corresponding `<id>.json` file SHALL exist in `lessons/` and validate under `validateSerializedExperimentState`.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { validateSerializedExperimentState, type SerializedExperimentState } from '../../src/ui/share.js';
import type { LessonManifest } from '../../src/ui/lessonExport.js';
import { SimulationSession } from '../../src/ui/app.js';
import { Engine } from '../../src/sim/engine.js';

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
    expect(manifest.count).toBe(11);
    expect(manifest.lessons).toHaveLength(11);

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
});

