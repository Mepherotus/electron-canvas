/**
 * @module tests/ui/lessonExport.test.ts — Static lesson JSON export and schema-validation tests for `exportLessonPresetToJson` and `exportAllLessonsToDirectory`.
 * @scope Covers per-preset export shape (`f5-inductor`, `f9-mosfet-transistor`), validation rejections, and the full 14-preset / 15-file lesson export including Block D `f10-rc-lowpass` and `f11-rc-highpass`.
 * @anti-scope Must never launch a browser or Dawn GPU; must never mutate `lessons/` in place (writes to temporary directories).
 * @invariants
 * - THE lesson-export tests SHALL verify `exportAllLessonsToDirectory` writes `15` files (`14` lesson JSON files plus `index.json`), with manifest count `14` and Block D IDs `f10-rc-lowpass` and `f11-rc-highpass` present in `STAGE1_EXPERIMENTS`.
 * @see ../../src/ui/lessonExport.ts
 * @see ../../src/ui/experiments.ts
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { getExperimentById, STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import {
  exportLessonPresetToJson,
  exportAllLessonsToDirectory,
} from '../../src/ui/lessonExport.js';
import { validateSerializedExperimentState } from '../../src/ui/share.js';

describe('Lesson Serialization & Export Engine', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas-lessons-test-'));
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('exportLessonPresetToJson', () => {
    it('produces valid SerializedExperimentState for f5-inductor', () => {
      const preset = getExperimentById('f5-inductor');
      const exported = exportLessonPresetToJson(preset);

      expect(exported.v).toBe(1);
      expect(exported.presetId).toBe('f5-inductor');
      expect(exported.title).toBe(preset.title);
      expect(exported.subtitle).toBe(preset.subtitle);
      expect(exported.guidance).toBe(preset.guidance);
      expect(exported.scene).toBeDefined();
      expect(exported.scene.w).toBeGreaterThan(0);
      expect(exported.scene.h).toBeGreaterThan(0);
      expect(typeof exported.scene.m).toBe('string');
      expect(exported.scene.m.length).toBeGreaterThan(0);
      expect(exported.probes).toEqual(preset.defaultProbes);
      expect(exported.worldOverrides).toEqual(preset.worldOverrides);
      expect(exported.prediction).toEqual(preset.prediction);
    });

    it('produces valid SerializedExperimentState with defaultGateVoltage for f9-mosfet-transistor', () => {
      const preset = getExperimentById('f9-mosfet-transistor');
      const exported = exportLessonPresetToJson(preset);

      expect(exported.v).toBe(1);
      expect(exported.presetId).toBe('f9-mosfet-transistor');
      expect(exported.defaultGateVoltage).toBe(0.0);
      expect(exported.worldOverrides).toEqual(preset.worldOverrides);
    });
  });

  describe('validateSerializedExperimentState', () => {
    it('validates and preserves subtitle, worldOverrides, and defaultGateVoltage', () => {
      const f5Preset = getExperimentById('f5-inductor');
      const f5Exported = exportLessonPresetToJson(f5Preset);
      const validatedF5 = validateSerializedExperimentState(f5Exported);

      expect(validatedF5).not.toBeNull();
      expect(validatedF5?.subtitle).toBe(f5Preset.subtitle);
      expect(validatedF5?.worldOverrides).toEqual(f5Preset.worldOverrides);

      const f9Preset = getExperimentById('f9-mosfet-transistor');
      const f9Exported = exportLessonPresetToJson(f9Preset);
      const validatedF9 = validateSerializedExperimentState(f9Exported);

      expect(validatedF9).not.toBeNull();
      expect(validatedF9?.defaultGateVoltage).toBe(0.0);
      expect(validatedF9?.worldOverrides).toEqual(f9Preset.worldOverrides);
    });

    it('rejects invalid subtitle, defaultGateVoltage, or worldOverrides', () => {
      const base = exportLessonPresetToJson(getExperimentById('f5-inductor'));

      // Non-string subtitle
      expect(validateSerializedExperimentState({ ...base, subtitle: 123 })).toBeNull();

      // Non-number defaultGateVoltage
      expect(validateSerializedExperimentState({ ...base, defaultGateVoltage: 'invalid' })).toBeNull();
      expect(validateSerializedExperimentState({ ...base, defaultGateVoltage: NaN })).toBeNull();

      // Invalid worldOverrides
      expect(validateSerializedExperimentState({ ...base, worldOverrides: 'invalid' })).toBeNull();
      expect(validateSerializedExperimentState({ ...base, worldOverrides: { c: 'fast' } })).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...base,
          worldOverrides: { latticeScattering: 'unknown' },
        }),
      ).toBeNull();
    });
  });

  describe('exportAllLessonsToDirectory', () => {
    it('writes all 14 lesson JSON files and index.json to target directory', () => {
      const result = exportAllLessonsToDirectory(tempDir);

      expect(result.writtenFiles.length).toBe(15);
      expect(result.manifest.count).toBe(14);
      expect(result.manifest.lessons.length).toBe(14);

      const expectedIds = [
        'f1-materials-first-principles',
        'f1-wide-vs-narrow',
        'f2-field-before-flow',
        'f3-energy-through-field',
        'f4-capacitor',
        'f5-inductor',
        'f6-metal-temperature',
        'f7-silicon-temperature',
        'f7b-extrinsic-doping',
        'f8-pn-diode',
        'f9-mosfet-transistor',
        'f10-rc-lowpass',
        'f11-rc-highpass',
        'sandbox-editor',
      ];

      for (const id of expectedIds) {
        const filePath = path.join(tempDir, `${id}.json`);
        expect(fs.existsSync(filePath), `Expected ${id}.json to exist`).toBe(true);

        const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        const validated = validateSerializedExperimentState(content);
        expect(validated, `Schema validation for ${id}.json failed`).not.toBeNull();
        expect(validated?.presetId).toBe(id);
      }

      const indexPath = path.join(tempDir, 'index.json');
      expect(fs.existsSync(indexPath), 'Expected index.json to exist').toBe(true);

      const indexContent = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
      expect(indexContent.count).toBe(14);
      expect(indexContent.lessons.length).toBe(14);
      expect(indexContent.lessons.map((l: { id: string }) => l.id).sort()).toEqual(
        [...expectedIds].sort(),
      );
    });
  });
});
