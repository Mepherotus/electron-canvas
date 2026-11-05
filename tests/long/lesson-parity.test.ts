/**
 * @module tests/long/lesson-parity.test.ts — Multi-seed (3-seed) continuous storyboard replay CPU/GPU parity and voltmeter bound suite across all interactive lessons.
 * @scope Replays all 11 interactive presets in `STAGE1_EXPERIMENTS` (29 step/stepless windows) across seeds 1..3 on both CPU and headless WebGPU through `SimulationController` + `replayLessonSteps`, writes `artifacts/long/lesson-parity.json`, and asserts per-probe CPU/GPU statistical parity and 1.15x voltmeter bounds (`V_wire`, `V_cap`, `V_diode`).
 * @anti-scope Sandbox editor (`sandbox-editor`) has no curriculum claim; known gaps are tracked in `KNOWN_GAPS` with `it.fails` so improvements turn the test red until the entry is retired.
 * @invariants
 * - THE lesson-parity module SHALL execute continuous per-preset, per-seed replays in `beforeAll` and register one `it` (or `it.fails` when listed in `KNOWN_GAPS`) per `(presetId, stepIndex, label, check)` observable.
 * - WHEN comparing CPU and GPU probe window means across 3 seeds, THE lesson-parity module SHALL assert `|gpuMean - cpuMean| <= max(3 * sqrt((cpuSd^2 + gpuSd^2) / 3), 0.1 * |cpuMean|, 0.02)`.
 * - WHEN a step has nonzero effective source voltage and includes `V_wire`, `V_cap`, or `V_diode`, THE lesson-parity module SHALL assert `|V| <= 1.15 * |V_source|` on both CPU and GPU.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mean, sampleSd } from '../../feasibility/analysis.js';
import { getAdapterString } from '../../feasibility/gpu-parity.js';
import { replayLessonSteps, type StepWindow } from '../../scripts/measure.js';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { STAGE1_EXPERIMENTS, type ExperimentPreset } from '../../src/ui/experiments.js';
import type { Probe } from '../../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

export type GapCheck = 'parity' | 'bound-cpu' | 'bound-gpu';

export interface GapEntry {
  presetId: string;
  stepIndex: number;
  label: string;
  check: GapCheck;
  cause: string;
  reason: string;
}

export const KNOWN_GAPS: readonly GapEntry[] = [
  {
    presetId: 'f1-materials-first-principles',
    stepIndex: 2,
    label: 'V_bar',
    check: 'parity',
    cause: 'HOTFIX-3',
    reason: 'cpuMean=3.0062, gpuMean=2.5817, diff=0.4245 > tol=0.3009 (cellPatches reset GPU particles over live fields)',
  },
  {
    presetId: 'f1-materials-first-principles',
    stepIndex: 2,
    label: 'I_bar',
    check: 'parity',
    cause: 'HOTFIX-3',
    reason: 'cpuMean=-1.4784, gpuMean=-2.1898, diff=0.7113 > tol=0.1478 (cellPatches reset GPU particles over live fields)',
  },
  {
    presetId: 'f1-materials-first-principles',
    stepIndex: 3,
    label: 'I_bar',
    check: 'parity',
    cause: 'HOTFIX-3',
    reason: 'cpuMean=-0.4394, gpuMean=-0.2901, diff=0.1493 > tol=0.0694 (cellPatches reset GPU particles over live fields)',
  },
  {
    presetId: 'f2-field-before-flow',
    stepIndex: 1,
    label: 'I',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-4.7271, gpuMean=-3.8927, diff=0.8344 > tol=0.4727',
  },
  {
    presetId: 'f2-field-before-flow',
    stepIndex: 3,
    label: 'I',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-4.8955, gpuMean=-6.9222, diff=2.0267 > tol=1.6533',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 0,
    label: 'V_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=5.0702, gpuMean=5.8990, diff=0.8288 > tol=0.6183',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 0,
    label: 'I_narrow',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-3.5834, gpuMean=-4.6420, diff=1.0586 > tol=0.3815',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 1,
    label: 'V_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=4.5547, gpuMean=6.0026, diff=1.4479 > tol=0.9839',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 1,
    label: 'I_wide',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.4182, gpuMean=-4.6081, diff=3.1899 > tol=0.3330',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 1,
    label: 'I_narrow',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.4468, gpuMean=-4.5466, diff=3.0998 > tol=0.3791',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 2,
    label: 'V_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=4.1577, gpuMean=5.8259, diff=1.6682 > tol=0.8357',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 2,
    label: 'I_wide',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.1262, gpuMean=-4.6549, diff=3.5287 > tol=0.3458',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 2,
    label: 'I_narrow',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.2177, gpuMean=-4.3707, diff=3.1531 > tol=0.5846',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 2,
    label: 'T_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=0.4198, gpuMean=0.5326, diff=0.1128 > tol=0.0871',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 3,
    label: 'V_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=3.9742, gpuMean=5.8568, diff=1.8827 > tol=1.2208',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 3,
    label: 'I_wide',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.1602, gpuMean=-4.5546, diff=3.3944 > tol=0.4695',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 3,
    label: 'I_narrow',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.1352, gpuMean=-4.4490, diff=3.3138 > tol=0.3032',
  },
  {
    presetId: 'f1-wide-vs-narrow',
    stepIndex: 3,
    label: 'T_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=0.3718, gpuMean=0.6004, diff=0.2286 > tol=0.0692',
  },
  {
    presetId: 'f3-energy-through-field',
    stepIndex: -1,
    label: 'I_wire',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-1.0874, gpuMean=-0.9408, diff=0.1467 > tol=0.1465',
  },
  {
    presetId: 'f4-capacitor',
    stepIndex: 2,
    label: 'V_cap',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=-2.2955, gpuMean=-3.0689, diff=0.7734 > tol=0.2295',
  },
  {
    presetId: 'f5-inductor',
    stepIndex: 1,
    label: 'V_switch',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=0.7898, gpuMean=1.0880, diff=0.2982 > tol=0.2476',
  },
  {
    presetId: 'f5-inductor',
    stepIndex: 2,
    label: 'V_switch',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=2.1343, gpuMean=4.4663, diff=2.3321 > tol=1.4650',
  },
  {
    presetId: 'f5-inductor',
    stepIndex: 3,
    label: 'V_switch',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=2.5631, gpuMean=5.2991, diff=2.7360 > tol=1.3967',
  },
  {
    presetId: 'f8-pn-diode',
    stepIndex: 1,
    label: 'V_diode',
    check: 'parity',
    cause: 'unattributed',
    reason: 'cpuMean=0.5012, gpuMean=-0.0341, diff=0.5353 > tol=0.2538',
  },
  {
    presetId: 'f8-pn-diode',
    stepIndex: 3,
    label: 'V_diode',
    check: 'bound-cpu',
    cause: '5F-1 ruling',
    reason: 'cpuMean=7.1604 (|V_diode|=7.1604 > 1.15 * |-6| = 6.9000; gpuMean=6.6666)',
  },
];

function isKnownGap(
  presetId: string,
  stepIndex: number,
  label: string,
  check: GapCheck,
): boolean {
  return KNOWN_GAPS.some(
    (g) =>
      g.presetId === presetId &&
      g.stepIndex === stepIndex &&
      g.label === label &&
      g.check === check,
  );
}

const SEEDS = [1, 2, 3] as const;
const WARM_STEPS = 400;
const WINDOW_STEPS = 600;
const BOUNDED_VOLTMETER_LABELS = new Set(['V_wire', 'V_cap', 'V_diode']);

export interface ChannelParitySummary {
  label: string;
  cpuRawSeedMeans: number[];
  gpuRawSeedMeans: number[];
  cpuHudSeedMeans: number[];
  gpuHudSeedMeans: number[];
  cpuMean: number;
  cpuSd: number;
  gpuMean: number;
  gpuSd: number;
  cpuHudMean: number;
  gpuHudMean: number;
  tolerance: number;
  diff: number;
  parityPassed: boolean;
}

export interface StepParitySummary {
  presetId: string;
  stepIndex: number;
  sourceVoltage: number;
  channels: Record<string, ChannelParitySummary>;
}

export interface LessonParityArtifact {
  generatedAt: string;
  adapter: string;
  seeds: readonly number[];
  warmSteps: number;
  windowSteps: number;
  steps: StepParitySummary[];
}

interface PlannedStep {
  stepIndex: number;
  sourceVoltage: number;
  probeLabels: string[];
  boundedVoltmeters: string[];
}

function planPresetSteps(preset: ExperimentPreset): PlannedStep[] {
  const steps = preset.steps ?? [];
  let currentProbes: Probe[] = preset.defaultProbes.map((p) => ({ ...p }));
  const ensureF2Ammeter = (list: Probe[]): void => {
    if (preset.id === 'f2-field-before-flow' && !list.some((p) => p.id === 'I')) {
      list.push({
        id: 'I',
        type: 'ammeter',
        label: 'I',
        x0: 35,
        y0: 20,
        x1: 35,
        y1: 26,
      });
    }
  };
  ensureF2Ammeter(currentProbes);

  let currentVSource = preset.buildScene().source?.voltage ?? 0;

  if (steps.length === 0) {
    const labels = currentProbes.map((p) => p.label);
    const bounded = currentProbes
      .filter((p) => p.type === 'voltmeter' && BOUNDED_VOLTMETER_LABELS.has(p.label))
      .map((p) => p.label);
    return [
      {
        stepIndex: -1,
        sourceVoltage: currentVSource,
        probeLabels: labels,
        boundedVoltmeters: Math.abs(currentVSource) > 0 ? bounded : [],
      },
    ];
  }

  const planned: PlannedStep[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (typeof step.sourceVoltage === 'number') {
      currentVSource = step.sourceVoltage;
    }
    if (step.probes && step.probes.length > 0) {
      currentProbes = step.probes.map((p) => ({ ...p }));
    }
    ensureF2Ammeter(currentProbes);
    const labels = currentProbes.map((p) => p.label);
    const bounded = currentProbes
      .filter((p) => p.type === 'voltmeter' && BOUNDED_VOLTMETER_LABELS.has(p.label))
      .map((p) => p.label);
    planned.push({
      stepIndex: i,
      sourceVoltage: currentVSource,
      probeLabels: labels,
      boundedVoltmeters: Math.abs(currentVSource) > 0 ? bounded : [],
    });
  }
  return planned;
}

async function runSingleReplay(
  preset: ExperimentPreset,
  seed: number,
  device: GPUDevice | null,
): Promise<StepWindow[]> {
  const session = new SimulationSession(preset.id);
  session.scene.seed = seed;
  const controller = new SimulationController({ session });
  try {
    await controller.rebuildEngines(device);
    session.running = true;
    const lastStep = preset.steps && preset.steps.length > 0 ? preset.steps.length - 1 : -1;
    return await replayLessonSteps(controller, {
      lastStep,
      warm: WARM_STEPS,
      window: WINDOW_STEPS,
      afterApply: () => {
        if (preset.id === 'f2-field-before-flow' && !session.probes.some((p) => p.id === 'I')) {
          session.probes.push({
            id: 'I',
            type: 'ammeter',
            label: 'I',
            x0: 35,
            y0: 20,
            x1: 35,
            y1: 26,
          });
          controller.syncGpuProbes();
        }
      },
    });
  } finally {
    if (controller.gpuEngine) {
      controller.gpuEngine.destroy();
      controller.gpuEngine = null;
    }
    resetMaterialsToDefault();
  }
}

let device: GPUDevice;
const summaryByPresetStep = new Map<string, StepParitySummary>();
const allStepSummaries: StepParitySummary[] = [];

beforeAll(async () => {
  device = await getTestDevice();
}, 120_000);

afterAll(() => {
  const outPath = path.join('artifacts', 'long', 'lesson-parity.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const artifact: LessonParityArtifact = {
    generatedAt: new Date().toISOString(),
    adapter: device ? getAdapterString(device) : 'unknown',
    seeds: SEEDS,
    warmSteps: WARM_STEPS,
    windowSteps: WINDOW_STEPS,
    steps: allStepSummaries,
  };
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf-8');
  releaseTestDevice();
});

const interactivePresets = STAGE1_EXPERIMENTS.filter((p) => p.id !== 'sandbox-editor');

describe('Multi-seed lesson storyboard CPU/GPU parity & voltmeter bounds', () => {
  for (const preset of interactivePresets) {
    const plannedSteps = planPresetSteps(preset);

    describe(`preset ${preset.id}`, () => {
      beforeAll(async () => {
        const cpuWindowsBySeed: StepWindow[][] = [];
        const gpuWindowsBySeed: StepWindow[][] = [];

        for (const seed of SEEDS) {
          cpuWindowsBySeed.push(await runSingleReplay(preset, seed, null));
          gpuWindowsBySeed.push(await runSingleReplay(preset, seed, device));
        }

        for (let sIdx = 0; sIdx < plannedSteps.length; sIdx++) {
          const planned = plannedSteps[sIdx];
          const channels: Record<string, ChannelParitySummary> = {};

          for (const label of planned.probeLabels) {
            const cpuRawSeedMeans: number[] = [];
            const gpuRawSeedMeans: number[] = [];
            const cpuHudSeedMeans: number[] = [];
            const gpuHudSeedMeans: number[] = [];

            for (let k = 0; k < SEEDS.length; k++) {
              const cpuWin = cpuWindowsBySeed[k][sIdx];
              const gpuWin = gpuWindowsBySeed[k][sIdx];
              const cpuCh = cpuWin?.channels.find((c) => c.label === label);
              const gpuCh = gpuWin?.channels.find((c) => c.label === label);
              cpuRawSeedMeans.push(cpuCh ? cpuCh.raw : Number.NaN);
              gpuRawSeedMeans.push(gpuCh ? gpuCh.raw : Number.NaN);
              cpuHudSeedMeans.push(cpuCh ? cpuCh.hud : Number.NaN);
              gpuHudSeedMeans.push(gpuCh ? gpuCh.hud : Number.NaN);
            }

            const cpuMean = mean(cpuRawSeedMeans);
            const cpuSd = sampleSd(cpuRawSeedMeans);
            const gpuMean = mean(gpuRawSeedMeans);
            const gpuSd = sampleSd(gpuRawSeedMeans);
            const cpuHudMean = mean(cpuHudSeedMeans);
            const gpuHudMean = mean(gpuHudSeedMeans);
            const tolerance = Math.max(
              3 * Math.sqrt((cpuSd ** 2 + gpuSd ** 2) / SEEDS.length),
              0.1 * Math.abs(cpuMean),
              0.02,
            );
            const diff = Math.abs(gpuMean - cpuMean);
            const parityPassed = diff <= tolerance;

            channels[label] = {
              label,
              cpuRawSeedMeans,
              gpuRawSeedMeans,
              cpuHudSeedMeans,
              gpuHudSeedMeans,
              cpuMean,
              cpuSd,
              gpuMean,
              gpuSd,
              cpuHudMean,
              gpuHudMean,
              tolerance,
              diff,
              parityPassed,
            };
          }

          const stepSummary: StepParitySummary = {
            presetId: preset.id,
            stepIndex: planned.stepIndex,
            sourceVoltage: planned.sourceVoltage,
            channels,
          };
          summaryByPresetStep.set(`${preset.id}:${planned.stepIndex}`, stepSummary);
          allStepSummaries.push(stepSummary);
        }
      }, 3_600_000);

      for (const planned of plannedSteps) {
        const stepTag = planned.stepIndex === -1 ? 'stepless' : `step ${planned.stepIndex}`;

        for (const label of planned.probeLabels) {
          const testFn = isKnownGap(preset.id, planned.stepIndex, label, 'parity')
            ? it.fails
            : it;
          testFn(
            `${preset.id} ${stepTag} probe ${label} CPU/GPU parity`,
            () => {
              const summary = summaryByPresetStep.get(`${preset.id}:${planned.stepIndex}`);
              expect(summary, `Missing summary for ${preset.id}:${planned.stepIndex}`).toBeDefined();
              const ch = summary!.channels[label];
              expect(ch, `Missing channel ${label}`).toBeDefined();
              expect(
                ch.diff,
                `${preset.id} ${stepTag} ${label}: |gpuMean (${ch.gpuMean.toFixed(4)}) - cpuMean (${ch.cpuMean.toFixed(4)})| = ${ch.diff.toFixed(4)} > tol ${ch.tolerance.toFixed(4)} (cpuSd=${ch.cpuSd.toFixed(4)}, gpuSd=${ch.gpuSd.toFixed(4)})`,
              ).toBeLessThanOrEqual(ch.tolerance);
            },
          );
        }

        for (const vLabel of planned.boundedVoltmeters) {
          const boundLimit = 1.15 * Math.abs(planned.sourceVoltage);

          const cpuTestFn = isKnownGap(preset.id, planned.stepIndex, vLabel, 'bound-cpu')
            ? it.fails
            : it;
          cpuTestFn(
            `${preset.id} ${stepTag} voltmeter ${vLabel} CPU bound |V| <= 1.15 * |V_source| (${boundLimit.toFixed(3)} V)`,
            () => {
              const summary = summaryByPresetStep.get(`${preset.id}:${planned.stepIndex}`);
              expect(summary).toBeDefined();
              const ch = summary!.channels[vLabel];
              expect(ch).toBeDefined();
              expect(
                Math.abs(ch.cpuMean),
                `${preset.id} ${stepTag} ${vLabel} CPU |${ch.cpuMean.toFixed(4)}| > ${boundLimit.toFixed(4)} (V_source=${planned.sourceVoltage})`,
              ).toBeLessThanOrEqual(boundLimit);
            },
          );

          const gpuTestFn = isKnownGap(preset.id, planned.stepIndex, vLabel, 'bound-gpu')
            ? it.fails
            : it;
          gpuTestFn(
            `${preset.id} ${stepTag} voltmeter ${vLabel} GPU bound |V| <= 1.15 * |V_source| (${boundLimit.toFixed(3)} V)`,
            () => {
              const summary = summaryByPresetStep.get(`${preset.id}:${planned.stepIndex}`);
              expect(summary).toBeDefined();
              const ch = summary!.channels[vLabel];
              expect(ch).toBeDefined();
              expect(
                Math.abs(ch.gpuMean),
                `${preset.id} ${stepTag} ${vLabel} GPU |${ch.gpuMean.toFixed(4)}| > ${boundLimit.toFixed(4)} (V_source=${planned.sourceVoltage})`,
              ).toBeLessThanOrEqual(boundLimit);
            },
          );
        }
      }
    });
  }
});
