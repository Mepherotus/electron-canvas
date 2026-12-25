// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/lessonExport.ts — Lossless experiment preset serialization, manifest indexing, and disk export engine.
 * @scope
 * - Export individual `ExperimentPreset` definitions to schema-valid `SerializedExperimentState` objects.
 * - Export every preset in `STAGE1_EXPERIMENTS` (the generated corpus in `lessons/`) and its metadata `index.json` manifest.
 * @anti-scope
 * - Must never mutate simulation engines or modify preset configurations in-place during export.
 * - Must never allow malformed or partial experiment payloads to bypass schema validation during export.
 * @invariants
 * - THE lessonExport module SHALL serialize every preset with `v = 1`, preserving full RLE scene grid data, probes, worldOverrides, and guidance, and include `uiProfile.voltageRange` only when the preset defines it.
 * - THE lessonExport module SHALL write `index.json` containing an ordered manifest of all exported lessons matching the presets in `STAGE1_EXPERIMENTS`.
 * - WHEN `exportAllLessonsToDirectory` executes, THE lessonExport module SHALL return the complete list of written file paths and the manifest object.
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { STAGE1_EXPERIMENTS, type ExperimentPreset } from './experiments.js';
import {
  serializeScene,
  packLayerFlags,
  type SerializedExperimentState,
} from './share.js';

export interface LessonManifestEntry {
  id: string;
  title: string;
  subtitle: string;
  file: string;
  hasPrediction: boolean;
  probesCount: number;
}

export interface LessonManifest {
  version: number;
  count: number;
  lessons: LessonManifestEntry[];
}

export interface ExportAllLessonsResult {
  writtenFiles: string[];
  manifest: LessonManifest;
}

/**
 * Serializes an ExperimentPreset into a standard, schema-valid SerializedExperimentState.
 */
export function exportLessonPresetToJson(preset: ExperimentPreset): SerializedExperimentState {
  const scene = preset.buildScene();
  const serializedScene = serializeScene(scene);
  const layers = packLayerFlags(preset.defaultLayers);
  const probes = preset.defaultProbes.map((p) => ({ ...p }));

  const state: SerializedExperimentState = {
    v: 1,
    presetId: preset.id,
    title: preset.title,
    subtitle: preset.subtitle,
    scene: serializedScene,
    layers,
    probes,
    guidance: preset.guidance,
  };

  if (preset.prediction) {
    state.prediction = {
      prompt: preset.prediction.prompt,
      options: [...preset.prediction.options],
      correctIndex: preset.prediction.correctIndex,
      explanation: preset.prediction.explanation,
    };
  }

  if (preset.uiProfile) {
    const prof = preset.uiProfile;
    state.uiProfile = {
      showVoltageSlider: prof.showVoltageSlider,
      showGateVoltageSlider: prof.showGateVoltageSlider,
      showTempSlider: prof.showTemperatureSlider,
      showSwitchToggle: prof.showSwitchToggle,
      showWorldSettings: prof.showWorldSettings,
      showProbes: prof.allowProbes,
      allowedBrushes: [...prof.visibleBrushes],
      allowedLayers: [...prof.visibleLayers],
      ...(prof.voltageRange !== undefined
        ? {
            voltageRange: {
              min: prof.voltageRange.min,
              max: prof.voltageRange.max,
            },
          }
        : {}),
    };
  }

  if (preset.worldOverrides) {
    state.worldOverrides = { ...preset.worldOverrides };
  }

  if (preset.defaultGateVoltage !== undefined) {
    state.defaultGateVoltage = preset.defaultGateVoltage;
  }

  if (preset.steps && preset.steps.length > 0) {
    state.steps = structuredClone(preset.steps);
  }

  return state;
}

/**
 * Exports all 11 curated lesson presets and an index manifest to the specified directory.
 */
export function exportAllLessonsToDirectory(outDir: string): ExportAllLessonsResult {
  fs.mkdirSync(outDir, { recursive: true });

  const writtenFiles: string[] = [];
  const manifestLessons: LessonManifestEntry[] = [];

  for (const preset of STAGE1_EXPERIMENTS) {
    const serialized = exportLessonPresetToJson(preset);
    const fileName = `${preset.id}.json`;
    const filePath = path.join(outDir, fileName);

    fs.writeFileSync(filePath, JSON.stringify(serialized, null, 2) + '\n', 'utf-8');
    writtenFiles.push(filePath);

    manifestLessons.push({
      id: preset.id,
      title: preset.title,
      subtitle: preset.subtitle,
      file: fileName,
      hasPrediction: preset.prediction !== undefined,
      probesCount: preset.defaultProbes.length,
    });
  }

  const manifest: LessonManifest = {
    version: 1,
    count: manifestLessons.length,
    lessons: manifestLessons,
  };

  const indexPath = path.join(outDir, 'index.json');
  fs.writeFileSync(indexPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  writtenFiles.push(indexPath);

  return {
    writtenFiles,
    manifest,
  };
}
