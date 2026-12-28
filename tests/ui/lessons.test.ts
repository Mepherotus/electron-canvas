/**
 * @module tests/ui/lessons.test.ts — Verification of the static lesson JSON corpus and manifest index.
 * @scope
 * - Verify presence and schema validity of all static JSON files in `lessons/`.
 * - Verify `lessons/index.json` manifest structure, version, and complete catalog coverage.
 * - Verify `SimState` deserialization, 4-step `70x40` Block A storyboard structure, left-to-right linear rail topology, cross-lesson material-table reset invariants, Block C `L10` MOSFET geometry/ammeter pins, and Block D `112x64` RC storyboard/ammeter-clearance pins.
 * @anti-scope
 * - Does not perform dynamic GPU stepping or Tier 2 relational physics tests (which live in `tests/gpu/lessons-tier2.test.ts`).
 * @invariants
 * - THE lessons directory SHALL contain an `index.json` manifest with version 1 and count equal to STAGE1_EXPERIMENTS.length (14).
 * - FOR EACH preset in STAGE1_EXPERIMENTS, THE lessons module SHALL verify that a corresponding `<id>.json` file exists in `lessons/`, validates under `validateSerializedExperimentState`, deserializes into `SimulationSession` with a finite initial `SimState` matching `buildSimState`, and round-trips losslessly.
 * - THE Phase 6A curriculum presets (`L01`–`L05`) SHALL each define 4 storyboard steps on a `70x40` grid, enforce left-to-right electrode topology on `L01`–`L04`, and reset `MATERIALS` and `spotFreeingEnergy` across preset loads and storyboard steps.
 * - THE storyboard stability lint SHALL replay every preset's steps sequentially via `applyLessonStep(k, { skipWarmup: true })`, assert `temperatureClampNotice === null`, and verify each step's raw authored temperature passes `checkStability` at `computeMaxFreeDensity(session.scene)`.
 * - THE Block A structural contracts SHALL assert `L01` `cellPatches` match inclusive `{ x0: 22, y0: 24, x1: 46, y1: 28 }`, `L02` `stepIndex: 3` sets `sourceVoltage === -14.0`, and `L04` `stepIndex: 3` drives anti-phase `acPhaseDeg: 0/180` zero-DC differential AC (`V_peak = 8 V`, `f = 0.05`).
 * - THE Block B structural contracts SHALL verify `L06`–`L08` 4-step `70x40` storyboards, `L06`/`L07` left-to-right zero `y < 14` rails, `L07` 18-Donor vs 24-Acceptor dopant/ammeter clearance, and the Block B `voltageMapMode`/material-override pins.
 * - THE Block C structural contract SHALL verify `L10` (`f9-mosfet-transistor`) is a `70x40` scene with left-to-right `ContactMinus` before `ContactPlus` over `y in [17, 25)`, explicit 10-key `layers` on all 4 steps, and every `I_DS` ammeter band `[-2..+2]` in pure `Metal` over `y in [21, 25)`.
 * - THE Block D structural contracts SHALL verify `L12`/`L13` 4-step `112x64` storyboards with explicit 10-key `layers`, `scopeAvgSteps: 64`, timebases `[20, 50, 5, 20]`/`[10, 10, 5, 50]`, `L13` `stepIndex 0` `warmupSteps: 160`, `shortLabel` present and `<= 24` chars on all 44 storyboard steps with zero `<<`/`>>`, and every `I_in` ammeter band `[-2..+2]` in pure `Metal`.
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
import { MaterialCode, computeMaxFreeDensity } from '../../src/sim/scene.js';
import {
  DEFAULT_MATERIALS,
  MATERIALS,
  resetMaterialsToDefault,
} from '../../src/sim/materials.js';
import { buildSimState, getGateVoltage } from '../../src/sim/simState.js';
import { applyPatchMaterials } from '../../src/sim/morph.js';
import { checkStability } from '../../src/sim/world.js';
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
    expect(manifest.count).toBe(14);
    expect(manifest.lessons).toHaveLength(14);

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

  it('keeps every active storyboard ammeter at least 2 cells clear of unprotected cumulative cell patches (ADR-0013)', () => {
    let checkedProbes = 0;
    let cumulativePatchCells = 0;
    const violations: string[] = [];

    for (const preset of STAGE1_EXPERIMENTS) {
      const scene = preset.buildScene();
      const width = scene.width;
      const height = scene.height;
      const protectedCells = new Set<number>();
      for (const step of preset.steps ?? []) {
        for (const rect of step.protectRects ?? []) {
          const x0 = Math.max(0, Math.floor(Math.min(rect.x0, rect.x1)));
          const x1 = Math.min(width - 1, Math.floor(Math.max(rect.x0, rect.x1)));
          const y0 = Math.max(0, Math.floor(Math.min(rect.y0, rect.y1)));
          const y1 = Math.min(height - 1, Math.floor(Math.max(rect.y0, rect.y1)));
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) protectedCells.add(y * width + x);
          }
        }
      }

      const cumulative = new Set<number>();
      const steps = preset.steps ?? [];
      for (let k = 0; k < steps.length; k++) {
        const step = steps[k]!;
        for (const patch of step.cellPatches ?? []) {
          const x0 = Math.max(0, Math.floor(Math.min(patch.x0, patch.x1)));
          const x1 = Math.min(width - 1, Math.floor(Math.max(patch.x0, patch.x1)));
          const y0 = Math.max(0, Math.floor(Math.min(patch.y0, patch.y1)));
          const y1 = Math.min(height - 1, Math.floor(Math.max(patch.y0, patch.y1)));
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              cumulativePatchCells++;
              const site = y * width + x;
              // Storyboard `protectRects` declare the lesson-owned device body;
              // patches inside that body are the measured device, not new corners.
              if (!protectedCells.has(site)) cumulative.add(site);
            }
          }
        }

        const activeProbes = step.probes ?? preset.defaultProbes;
        for (const probe of activeProbes) {
          if (probe.type !== 'ammeter') continue;
          checkedProbes++;
          const vertical = probe.x0 === probe.x1;
          const bandX0 = vertical
            ? Math.floor(probe.x0) - 2
            : Math.floor(Math.min(probe.x0, probe.x1));
          const bandX1 = vertical
            ? Math.floor(probe.x0) + 2
            : Math.ceil(Math.max(probe.x0, probe.x1)) - 1;
          const bandY0 = vertical
            ? Math.floor(Math.min(probe.y0, probe.y1))
            : Math.floor(probe.y0) - 2;
          const bandY1 = vertical
            ? Math.ceil(Math.max(probe.y0, probe.y1)) - 1
            : Math.floor(probe.y0) + 2;
          for (let y = bandY0; y <= bandY1; y++) {
            for (let x = bandX0; x <= bandX1; x++) {
              if (x < 0 || y < 0 || x >= width || y >= height) continue;
              if (cumulative.has(y * width + x)) {
                violations.push(
                  `${preset.id} step ${k} ${probe.label} patch cell (${x}, ${y})`,
                );
              }
            }
          }
        }
      }
    }

    expect(cumulativePatchCells).toBeGreaterThan(0);
    expect(checkedProbes).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });

  describe('Phase 6B: Curriculum Block B Storyboards & Geometry Pins (L06–L08)', () => {
    const blockBIds = [
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
    ] as const;

    it('defines 4-step 70x40 storyboards with Step 4 prediction challenges for L06–L08', () => {
      for (const id of blockBIds) {
        const preset = getExperimentById(id);
        const scene = preset.buildScene();
        expect(scene.width, id).toBe(70);
        expect(scene.height, id).toBe(40);
        expect(preset.steps, id).toBeDefined();
        expect(preset.steps, id).toHaveLength(4);
        for (let idx = 0; idx < 4; idx++) {
          const step = preset.steps![idx]!;
          expect(step.id).toBe(`step-${idx + 1}`);
          expect(step.label.length).toBeGreaterThan(5);
          expect(step.cameraRect).toBeDefined();
          expect(step.callouts.length).toBeGreaterThanOrEqual(1);
          expect(step.callouts[0]!.targetCell).toBeDefined();
        }
        expect(preset.steps![3]!.showPrediction).toBe(true);
      }
    });

    it('enforces left-to-right zero y < 14 rail topology for L06 and L07 and preserves L08 bottom-loop geometry', () => {
      for (const id of ['f7-silicon-temperature', 'f7b-extrinsic-doping'] as const) {
        const scene = getExperimentById(id).buildScene();
        let minusSumX = 0;
        let minusCount = 0;
        let plusSumX = 0;
        let plusCount = 0;
        let bottomSites = 0;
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
            if (y < 14 && mat !== MaterialCode.Vacuum) bottomSites++;
          }
        }
        expect(minusCount).toBeGreaterThan(0);
        expect(plusCount).toBeGreaterThan(0);
        expect(minusSumX / minusCount).toBeLessThan(plusSumX / plusCount);
        expect(bottomSites).toBe(0);
      }

      const f8 = getExperimentById('f8-pn-diode').buildScene();
      expect(f8.width).toBe(70);
      expect(f8.height).toBe(40);
      expect(f8.source.voltage).toBe(6.0);
      expect(f8.materials[6 * f8.width + 18]).toBe(MaterialCode.ContactPlus);
      expect(f8.materials[6 * f8.width + 43]).toBe(MaterialCode.ContactMinus);
    });

    it('L07 discloses 18 Donors vs 24 Acceptors and satisfies dopant and ammeter clearance on all steps', () => {
      const preset = getExperimentById('f7b-extrinsic-doping');
      const scene = preset.buildScene();
      const width = scene.width;
      const text = JSON.stringify(preset);
      expect(text).not.toMatch(/equally doped/i);
      expect(preset.guidance).toMatch(/18/);
      expect(preset.guidance).toMatch(/24/);

      const expectedProbeLabels = ['V_bar', 'I_n', 'I_p'];
      for (let idx = 0; idx < 4; idx++) {
        const step = preset.steps![idx]!;
        expect(step.probes).toBeDefined();
        expect(step.probes!.map((p) => p.label).sort()).toEqual([...expectedProbeLabels].sort());
        expect(step.layers).toBeDefined();
        expect(step.voltageMapMode).toBe(idx === 3 ? 'rho' : undefined);
        expect(step.cellPatches).toBeDefined();
        for (const patch of step.cellPatches!) {
          expect(patch.x1).toBe(41);
          expect(patch.x1).toBeLessThan(42);
          if (patch.stride !== undefined) expect(patch.stride).toBe(2);
        }
        for (const probe of step.probes!) {
          if (probe.type !== 'ammeter') continue;
          expect(probe.x0).toBe(20);
          for (let y = probe.y0; y < probe.y1; y++) {
            for (let dx = -2; dx <= 2; dx++) {
              expect(scene.materials[y * width + probe.x0 + dx]).toBe(MaterialCode.Metal);
            }
          }
          expect(probe.x0 - 14).toBeGreaterThanOrEqual(6);
        }
      }

      const step2 = preset.steps![2]!;
      const patched = preset.buildScene();
      applyPatchMaterials(patched, step2.cellPatches!);
      let donorCount = 0;
      let acceptorCount = 0;
      for (let y = 0; y < patched.height; y++) {
        for (let x = 0; x < patched.width; x++) {
          const mat = patched.materials[y * patched.width + x];
          if (mat === MaterialCode.Donor) {
            donorCount++;
            expect(x % 2).toBe(0);
            expect(y % 2).toBe(0);
            expect(x).toBeGreaterThanOrEqual(30);
            expect(x).toBeLessThanOrEqual(40);
            expect(y).toBeGreaterThanOrEqual(28);
            expect(y).toBeLessThanOrEqual(32);
          } else if (mat === MaterialCode.Acceptor) {
            acceptorCount++;
            expect(x % 2).toBe(0);
            expect(y % 2).toBe(0);
            expect(x).toBeGreaterThanOrEqual(30);
            expect(x).toBeLessThanOrEqual(40);
            expect(y).toBeGreaterThanOrEqual(16);
            expect(y).toBeLessThanOrEqual(22);
          }
        }
      }
      expect(donorCount).toBe(18);
      expect(acceptorCount).toBe(24);
      for (let y = 16; y < 34; y++) {
        if (y >= 27 || y < 23) {
          expect(patched.materials[y * patched.width + 28]).toBe(MaterialCode.Metal);
          expect(patched.materials[y * patched.width + 42]).toBe(MaterialCode.Metal);
        }
      }
    });

    it('L06–L08 carry the Block B voltageMapMode and material-override storyboard pins', () => {
      const l06 = getExperimentById('f7-silicon-temperature');
      expect(l06.steps![0]!.temperature).toBe(0.25);
      expect(l06.steps![1]!.temperature).toBe(0.45);
      expect(l06.steps![2]!.temperature).toBe(0.65);
      expect(l06.steps![3]!.temperature).toBe(0.25);
      for (let idx = 0; idx < 3; idx++) {
        expect(l06.steps![idx]!.materialOverrides).toBeUndefined();
      }
      expect(l06.steps![3]!.materialOverrides?.[MaterialCode.Silicon]?.bindingEnergy).toBe(0.02);
      for (let idx = 0; idx < 4; idx++) {
        expect(l06.steps![idx]!.activeDockTab).toBe('scope');
        expect(l06.steps![idx]!.scopeMode).toBe('yt');
      }

      const l07 = getExperimentById('f7b-extrinsic-doping');
      expect(l07.steps![3]!.activeDockTab).toBe('band');
      expect(l07.steps![3]!.layers).toMatchObject({ voltageMap: true, bondingElectrons: false });
      const vBar2 = l07.steps![2]!.probes!.find((p) => p.label === 'V_bar');
      expect(vBar2).toBeDefined();
      if (vBar2!.type === 'voltmeter') {
        expect(vBar2!.ay).toBe(19.5);
        expect(vBar2!.by).toBe(19.5);
      }

      const l08 = getExperimentById('f8-pn-diode');
      expect(l08.steps![0]!.voltageMapMode).toBe('rho');
      expect(l08.steps![1]!.voltageMapMode).toBeUndefined();
      expect(l08.steps![2]!.voltageMapMode).toBeUndefined();
      expect(l08.steps![3]!.voltageMapMode).toBe('rho');
    });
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

    it('replays every preset storyboard step with no temperature clamp and raw authored temperatures passing checkStability', () => {
      try {
        let replayedSteps = 0;
        let belowFloorSteps = 0;
        for (const preset of STAGE1_EXPERIMENTS) {
          const session = new SimulationSession(preset.id);
          for (let k = 0; k < session.steps.length; k++) {
            const step = session.steps[k]!;
            session.applyLessonStep(k, { skipWarmup: true });
            replayedSteps++;
            expect(
              session.temperatureClampNotice,
              `${preset.id} step ${k} clamped: ${session.temperatureClampNotice}`,
            ).toBeNull();
            const authoredT =
              step.temperature ?? session.world.surroundingsTemperature;
            const report = checkStability(
              { ...session.world, surroundingsTemperature: authoredT },
              computeMaxFreeDensity(session.scene),
            );
            expect(
              report.ok,
              `${preset.id} step ${k} T=${authoredT}: ${report.violations.join('; ')}`,
            ).toBe(true);
            if (step.temperature !== undefined && step.temperature < 0.25) {
              belowFloorSteps++;
            }
          }
        }
        resetMaterialsToDefault();
        expect(replayedSteps).toBeGreaterThan(20);
        expect(belowFloorSteps).toBe(0);
      } finally {
        resetMaterialsToDefault();
      }
    });

    it('L01 cellPatches match the inclusive [22..46] x [24..28] body while continuous spotlight/protect rects stay [22..47] x [24..29]', () => {
      const preset = getExperimentById('f1-materials-first-principles');
      expect(preset.steps).toHaveLength(4);
      for (let k = 0; k < preset.steps!.length; k++) {
        const step = preset.steps![k]!;
        expect(step.cellPatches).toEqual([
          {
            x0: 22,
            y0: 24,
            x1: 46,
            y1: 28,
            material: k === 0 ? 'metal' : k === 1 ? 'insulator' : 'silicon',
          },
        ]);
        expect(step.spotlightRect).toEqual(
          k < 3 ? { x0: 22, y0: 24, x1: 47, y1: 29 } : null,
        );
        expect(step.protectRects).toEqual(
          k < 3 ? [{ x0: 22, y0: 24, x1: 47, y1: 29 }] : undefined,
        );
      }
      expect(preset.steps![0]!.temperature).toBe(0.25);
      const l01Text = JSON.stringify(preset);
      expect(l01Text).not.toMatch(/cryogenic|near absolute zero|cold semiconductor|T = 0\.05/);
    });

    it('L02 stepIndex 3 reverses polarity to -14.0 V while stepIndex 1 keeps the straight rail unchanged', () => {
      const preset = getExperimentById('f2-field-before-flow');
      expect(preset.steps![1]!.sourceVoltage).toBe(8.0);
      expect(preset.steps![1]!.callouts[0]!.bodyHtml).not.toMatch(/around bends/i);
      expect(preset.steps![3]!.sourceVoltage).toBe(-14.0);
      expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/-14 V|−14 V/);
      expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/revers/i);
      expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/Ghost Trace/);
    });

    it('L04 stepIndex 3 drives zero-DC anti-phase differential AC (V_peak = 8 V, f = 0.05) with no common-mode cancellation', () => {
      const preset = getExperimentById('f4-capacitor');
      const step = preset.steps![3]!;
      expect(step.sourceVoltage).toBe(8.0);
      const overrides = step.electrodeOverrides ?? [];
      const plus = overrides.find((o) => o.role === 'plus');
      const minus = overrides.find((o) => o.role === 'minus');
      expect(plus).toBeDefined();
      expect(minus).toBeDefined();
      for (const ov of [plus!, minus!]) {
        expect(ov.mode).toBe('ac');
        expect(ov.dcOffset).toBe(0);
        expect(ov.acAmp).toBe(4.0);
        expect(ov.acFreq).toBeLessThanOrEqual(0.05);
        expect(ov.acFreq).toBeGreaterThan(0);
      }
      const phasePlusDeg = plus!.acPhaseDeg ?? 0;
      const phaseMinusDeg = minus!.acPhaseDeg ?? 0;
      expect(Math.abs(phasePlusDeg - phaseMinusDeg) % 360).toBe(180);
      const f = plus!.acFreq!;
      const T = 1 / f;
      const vPlus = (t: number) =>
        (plus!.dcOffset ?? 0) +
        plus!.acAmp! * Math.sin(2 * Math.PI * f * t + (phasePlusDeg * Math.PI) / 180);
      const vMinus = (t: number) =>
        (minus!.dcOffset ?? 0) +
        minus!.acAmp! * Math.sin(2 * Math.PI * f * t + (phaseMinusDeg * Math.PI) / 180);
      const peakDiff = Math.abs(vPlus(T / 4) - vMinus(T / 4));
      expect(peakDiff).toBeCloseTo(8.0, 10);
      expect(step.callouts[0]!.bodyHtml).toMatch(/8 V/);
      expect(step.callouts[0]!.bodyHtml).toMatch(/f = 0\.05/);
    });

    it('renames L03 stepIndex 3 to Ohm\'s Law & Wire Cross-Section and keeps f6 prose on displacementOnly nuclear-dipole scattering', () => {
      const l03 = getExperimentById('f1-wide-vs-narrow');
      expect(l03.steps![3]!.label).toBe("4. Ohm's Law & Wire Cross-Section");
      expect(l03.steps![3]!.callouts[0]!.title).toBe("4. Ohm's Law & Wire Cross-Section");
      const f6 = getExperimentById('f6-metal-temperature');
      expect(f6.prediction?.correctIndex).toBe(0);
      const f6Text = JSON.stringify(f6);
      expect(f6Text).toMatch(/displacementOnly/);
      expect(f6Text).toMatch(/dipole/i);
      expect(f6Text).not.toMatch(/Gaussian core potential/i);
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

  describe('Phase 6D: Curriculum Block D Storyboards & Geometry Pins (L12–L13)', () => {
    const blockDIds = ['f10-rc-lowpass', 'f11-rc-highpass'] as const;

    it('defines 4-step 112x64 storyboards with scope settings, protectRects, and Step 4 prediction challenges', () => {
      for (const id of blockDIds) {
        const preset = getExperimentById(id);
        const scene = preset.buildScene();
        expect(scene.width, id).toBe(112);
        expect(scene.height, id).toBe(64);
        expect(preset.steps, id).toBeDefined();
        expect(preset.steps, id).toHaveLength(4);
        for (let idx = 0; idx < 4; idx++) {
          const step = preset.steps![idx]!;
          expect(step.id).toBe(`step-${idx + 1}`);
          expect(step.callouts.length).toBeGreaterThanOrEqual(1);
          expect(step.layers).toEqual({
            freeElectrons: true,
            bondingElectrons: true,
            vacancies: false,
            nucleiVibration: false,
            electricField: true,
            magneticField: false,
            voltageMap: false,
            energyFlow: false,
            surfaceCharge: true,
            currentDensity: false,
          });
          expect(step.activeDockTab).toBe('scope');
          expect(step.scopeMode).toBe('yt');
          expect(step.scopeAvgSteps).toBe(64);
          expect(step.protectRects?.length).toBeGreaterThan(0);
          expect(Math.abs(step.sourceVoltage ?? 0)).toBe(8.0);
          expect(typeof step.shortLabel, id).toBe('string');
          expect(step.shortLabel!.length, `${id} step ${idx} shortLabel`).toBeLessThanOrEqual(24);
          expect(step.shortLabel, id).not.toContain('<<');
          expect(step.shortLabel, id).not.toContain('>>');
        }
        expect(preset.steps![3]!.showPrediction).toBe(true);
      }

      const l12 = getExperimentById('f10-rc-lowpass');
      expect(l12.steps!.map((s) => s.scopeTimePerDiv)).toEqual([20, 50, 5, 20]);
      expect(l12.steps!.map((s) => s.sourceVoltage)).toEqual([8.0, 8.0, 8.0, 8.0]);
      expect(l12.steps![1]!.callouts[0]!.bodyHtml).toMatch(/0\.70/);
      expect(l12.steps![2]!.ghostTraceId).toBe('step-2');

      const l13 = getExperimentById('f11-rc-highpass');
      expect(l13.steps!.map((s) => s.scopeTimePerDiv)).toEqual([10, 10, 5, 50]);
      expect(l13.steps!.map((s) => s.sourceVoltage)).toEqual([8.0, -8.0, 8.0, 8.0]);
      expect(l13.steps![0]!.warmupSteps).toBe(160);
      expect(l13.steps![1]!.ghostTraceId).toBe('step-1');
      expect(l13.steps![3]!.callouts[0]!.bodyHtml).toMatch(/roughly 3x/);
      expect(l13.steps![3]!.callouts[0]!.bodyHtml).not.toMatch(/>= 3x/);
    });

    it('keeps L12/L13 labels and callouts free of << / >> and clears every I_in band [-2..+2] in Metal', () => {
      for (const id of blockDIds) {
        const preset = getExperimentById(id);
        const scene = preset.buildScene();
        const text = JSON.stringify(preset.steps);
        expect(text, id).not.toContain('<<');
        expect(text, id).not.toContain('>>');
        for (let idx = 0; idx < 4; idx++) {
          const step = preset.steps![idx]!;
          const probes = step.probes ?? preset.defaultProbes;
          const iIn = probes.find((p) => p.label === 'I_in');
          expect(iIn, `${id} step ${idx} I_in`).toBeDefined();
          expect(iIn!.type).toBe('ammeter');
          if (iIn!.type === 'ammeter') {
            expect(iIn!.x0).toBe(iIn!.x1);
            for (let y = iIn!.y0; y < iIn!.y1; y++) {
              for (let dx = -2; dx <= 2; dx++) {
                expect(
                  scene.materials[y * scene.width + iIn!.x0 + dx],
                  `${id} step ${idx} I_in band (${iIn!.x0 + dx}, ${y})`,
                ).toBe(MaterialCode.Metal);
              }
            }
          }
        }
      }
    });
  });

  describe('Phase 6C: Curriculum Block C Storyboard & Geometry Pins (L10)', () => {
    const l10LayerKeys = [
      'freeElectrons',
      'bondingElectrons',
      'vacancies',
      'nucleiVibration',
      'electricField',
      'magneticField',
      'voltageMap',
      'energyFlow',
      'surfaceCharge',
      'currentDensity',
    ] as const;

    it('pins the 70x40 G0_planar_8ion L10 MOSFET geometry, left-to-right contacts, explicit 10-key layers, and I_DS Metal clearance', () => {
      const preset = getExperimentById('f9-mosfet-transistor');
      const scene = preset.buildScene();
      const width = scene.width;
      expect(scene.width).toBe(70);
      expect(scene.height).toBe(40);
      expect(preset.steps).toBeDefined();
      expect(preset.steps).toHaveLength(4);

      let minusSumX = 0;
      let minusCount = 0;
      let plusSumX = 0;
      let plusCount = 0;
      for (let y = 17; y < 25; y++) {
        for (let x = 0; x < width; x++) {
          const mat = scene.materials[y * width + x];
          if (mat === MaterialCode.ContactMinus) {
            minusSumX += x;
            minusCount++;
          } else if (mat === MaterialCode.ContactPlus) {
            plusSumX += x;
            plusCount++;
          }
        }
      }
      expect(minusCount).toBeGreaterThan(0);
      expect(plusCount).toBeGreaterThan(0);
      expect(minusSumX / minusCount).toBeLessThan(plusSumX / plusCount);

      for (let idx = 0; idx < 4; idx++) {
        const step = preset.steps![idx]!;
        expect(step.id).toBe(`step-${idx + 1}`);
        expect(step.layers, `${preset.id} step ${idx} layers`).toBeDefined();
        expect(Object.keys(step.layers!).sort(), `${preset.id} step ${idx} layer keys`).toEqual(
          [...l10LayerKeys].sort(),
        );
      }

      const iDs = preset.defaultProbes.find((p) => p.label === 'I_DS');
      expect(iDs).toBeDefined();
      expect(iDs!.type).toBe('ammeter');
      if (iDs!.type === 'ammeter') {
        expect(iDs!.x0).toBe(51);
        expect(iDs!.x1).toBe(51);
        expect(iDs!.y0).toBe(25);
        expect(iDs!.y1).toBe(21);
        for (let y = Math.min(iDs!.y0, iDs!.y1); y < Math.max(iDs!.y0, iDs!.y1); y++) {
          for (let dx = -2; dx <= 2; dx++) {
            expect(
              scene.materials[y * width + iDs!.x0 + dx],
              `${preset.id} I_DS band (${iDs!.x0 + dx}, ${y})`,
            ).toBe(MaterialCode.Metal);
          }
        }
      }
    });
  });

  it('populates shortLabel (<= 24 chars, no << / >>) on all 44 storyboard steps across L01-L08, L10, L12, and L13', () => {
    const ids = [
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f4-capacitor',
      'f5-inductor',
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
      'f9-mosfet-transistor',
      'f10-rc-lowpass',
      'f11-rc-highpass',
    ] as const;
    let total = 0;
    for (const id of ids) {
      const preset = getExperimentById(id);
      expect(preset.steps, id).toHaveLength(4);
      for (const step of preset.steps!) {
        total++;
        expect(typeof step.shortLabel, `${id} ${step.id}`).toBe('string');
        expect(step.shortLabel!.length, `${id} ${step.id}`).toBeLessThanOrEqual(24);
        expect(step.shortLabel, `${id} ${step.id}`).not.toContain('<<');
        expect(step.shortLabel, `${id} ${step.id}`).not.toContain('>>');
      }
    }
    expect(total).toBe(44);
  });
});

