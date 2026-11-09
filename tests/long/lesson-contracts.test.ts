/**
 * @module tests/long/lesson-contracts.test.ts — Multi-seed (3-seed) GPU-only lesson storyboard replay, voltmeter bound, and Tier 2 behavioural contract suite.
 * @scope
 * - Exports `RestatementEntry` and `KNOWN_GAP_RESTATEMENTS` (all 36 retired CPU-comparison entries restated onto Tier 1 scenarios, Tier 2 GPU contracts, or owning `PHYS-*` / `6A-R` phases).
 * - Replays all 11 interactive presets in `STAGE1_EXPERIMENTS` (29 step/stepless windows) across `SEEDS = [1, 2, 3]` on `WebGPUEngine` (`WARM_STEPS = 400`, `WINDOW_STEPS = 600`) via `SimulationController` + `replayLessonSteps`, plus a 1-seed smoke window on `sandbox-editor`, a 3-seed `T = 0.25 eV` vs `0.65 eV` sweep on `f7-silicon-temperature`, and a 3-seed open-switch transient on `f5-inductor`.
 * - Writes `artifacts/long/lesson-contracts.json` and enforces per-window finite raw/HUD means, `1.15x` voltmeter bounds (`V_bar`, `V_wire`, `V_cap`, `V_diode`), Tier 2 relational contracts (`L02`, `L03`, `L04`), storyboard relations (`L01`, `L06`, `L08`), and `it.fails` physics targets (`L04` DC leakage owned by `PHYS-0B`, `L05` coil back-EMF owned by `PHYS-0`).
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - THE lesson-contracts module SHALL execute all GPU replays in `beforeAll` so a simulation crash fails the suite immediately rather than satisfying an `it.fails` block.
 * - WHEN a step has nonzero effective source voltage and includes `V_bar`, `V_wire`, `V_cap`, or `V_diode`, THE lesson-contracts module SHALL assert `|gpuMean| <= 1.15 * |V_source|`.
 * - EVERY `it.fails(...)` test SHALL read a scalar whose positive finite companion norm (`Number.isFinite(val) && Math.abs(val) > 0`) was verified in a preceding passing `it(...)` test.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getAdapterString, replayLessonSteps, type StepWindow } from '../../scripts/measure.js';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
} from '../../src/ui/experiments.js';
import { evaluateProbe, type Probe } from '../../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

export interface RestatementEntry {
  source: 'lesson-parity' | 'feasibility-parity' | 'feasibility-lesson';
  key: string;
  target: 'tier1' | 'tier2' | 'PHYS-0' | 'PHYS-0B' | 'PHYS-1' | 'PHYS-2' | 'PHYS-3' | '6A-R';
  verification: string;
}

export const KNOWN_GAP_RESTATEMENTS: readonly RestatementEntry[] = [
  // 23 entries from tests/long/lesson-parity.test.ts
  {
    source: 'lesson-parity',
    key: 'f1-materials-first-principles:2:I_bar',
    target: '6A-R',
    verification:
      'L01 Step 2 Semimetal vs Step 1 Insulator conduction contrast in tests/long/lesson-contracts.test.ts; full sub-floor temperature & semimetal calibration owned by 6A-R',
  },
  {
    source: 'lesson-parity',
    key: 'f2-field-before-flow:1:I',
    target: 'tier2',
    verification:
      'L02 Step 1 forward conduction (I < -1.0 A, |I(step 1)| > 10 * |I(step 0)|) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f2-field-before-flow:3:I',
    target: 'tier2',
    verification:
      'L02 Step 3 vs Step 2 Ohmic voltage scaling (|I(14 V)| / |I(8 V)| in [1.35, 2.15]) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:0:V_wire',
    target: 'tier2',
    verification:
      'L03 Step 0 voltmeter bound (0 < V_wire <= 1.15 * 8.0 V) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:0:I_narrow',
    target: 'tier2',
    verification:
      'L03 Step 0 series current continuity (|I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:1:V_wire',
    target: 'tier2',
    verification:
      'L03 Step 1 voltmeter bound (0 < V_wire <= 1.15 * 8.0 V) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:1:I_wide',
    target: 'tier2',
    verification:
      'L03 Step 1 series current continuity (I_wide < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:1:I_narrow',
    target: 'tier2',
    verification:
      'L03 Step 1 series current continuity (I_narrow < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:2:V_wire',
    target: 'tier2',
    verification:
      'L03 Step 2 voltmeter bound (0 < V_wire <= 1.15 * 8.0 V) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:2:I_wide',
    target: 'tier2',
    verification:
      'L03 Step 2 series current continuity (I_wide < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:2:I_narrow',
    target: 'tier2',
    verification:
      'L03 Step 2 series current continuity (I_narrow < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:2:T_wire',
    target: 'tier2',
    verification:
      'L03 Step 2 constriction Joule heating above bath (T_wire > 0.25 + 0.05 eV) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:3:V_wire',
    target: 'tier2',
    verification:
      'L03 Step 3 voltmeter bound (0 < V_wire <= 1.15 * 8.0 V) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:3:I_wide',
    target: 'tier2',
    verification:
      'L03 Step 3 series current continuity (I_wide < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts; neck width scaling owned by PHYS-2',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:3:I_narrow',
    target: 'tier2',
    verification:
      'L03 Step 3 series current continuity (I_narrow < -1.0 A, |I_wide - I_narrow| / |I_wide| < 0.20) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f1-wide-vs-narrow:3:T_wire',
    target: 'tier2',
    verification:
      'L03 Step 3 monotonic narrowing Joule heating (T_wire(step 3) > T_wire(step 2) > 0.25 eV) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f3-energy-through-field:-1:I_wire',
    target: 'PHYS-1',
    verification:
      'Legacy stepless f3-energy-through-field finite GPU smoke in tests/long/lesson-contracts.test.ts; relaxCoupling and Poynting energy balance owned by PHYS-1 and PHYS-2',
  },
  {
    source: 'lesson-parity',
    key: 'f4-capacitor:2:V_cap',
    target: 'tier2',
    verification:
      'L04 Step 2 (-4 V DC) polarity reversal (V_cap(step 2) < -1.5 V, |V_cap| <= 4.60 V) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:1:V_switch',
    target: 'PHYS-0',
    verification:
      'L05 Step 1 finite GPU smoke and open-switch transient in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts; inductive flyback owned by PHYS-0',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:2:V_switch',
    target: 'PHYS-0',
    verification:
      'L05 Step 2 finite GPU smoke and open-switch transient in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts; inductive flyback owned by PHYS-0',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:3:V_switch',
    target: 'PHYS-0',
    verification:
      'L05 Step 3 finite GPU smoke and it.fails coil back-EMF (peak |V_coil| > 8.0 V) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts; owned by PHYS-0',
  },
  {
    source: 'lesson-parity',
    key: 'f8-pn-diode:1:V_diode',
    target: 'PHYS-3',
    verification:
      'L08 Step 1 unbiased equilibrium (|V_diode(step 1)| < 0.25 V) in tests/long/lesson-contracts.test.ts; semiconductor orbital model owned by PHYS-3',
  },
  {
    source: 'lesson-parity',
    key: 'f8-pn-diode:3:V_diode:bound-cpu',
    target: 'PHYS-3',
    verification:
      'L08 Step 3 GPU voltmeter bound (|V_diode(step 3)| <= 1.15 * 6.0 = 6.90 V) and forward/reverse rectification in tests/long/lesson-contracts.test.ts; owned by PHYS-3',
  },

  // 5 entries from tests/long/feasibility-parity.test.ts
  {
    source: 'feasibility-parity',
    key: 'F7_free_T03',
    target: 'tier1',
    verification:
      'Tier 1 micro-scenario thermal carrier activation in tests/gpu/tier1-bonds.test.ts and L06 thermal sweep in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-parity',
    key: 'F7_free_T08',
    target: 'tier1',
    verification:
      'Tier 1 micro-scenario thermal carrier activation in tests/gpu/tier1-bonds.test.ts and L06 thermal sweep in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-parity',
    key: 'F7_T08_gt_T03',
    target: 'tier1',
    verification:
      'Tier 1 thermal carrier monotonicity in tests/gpu/tier1-bonds.test.ts and L06 |I(T=0.65)| > 2 * |I(T=0.25)| in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-parity',
    key: 'F1_crossings',
    target: 'tier1',
    verification:
      'Tier 1 Esirkepov / ammeter crossing conservation and F1 strip scaling in tests/gpu/tier1-conservation.test.ts and tests/gpu/tier1-relations.test.ts',
  },
  {
    source: 'feasibility-parity',
    key: 'gaussGrowth_lt_1e-3',
    target: 'tier1',
    verification:
      'Tier 1 discrete Gauss law and continuity invariant in tests/gpu/tier1-conservation.test.ts',
  },

  // 8 entries from tests/long/feasibility-lesson.test.ts
  {
    source: 'feasibility-lesson',
    key: 'F1',
    target: 'PHYS-2',
    verification:
      'Tier 1 F1 strip width scaling (it.fails in tests/gpu/tier1-relations.test.ts) and Tier 2 L03 neck width scaling (it.fails in tests/gpu/lessons-tier2.test.ts), owned by PHYS-2',
  },
  {
    source: 'feasibility-lesson',
    key: 'F2',
    target: 'tier1',
    verification:
      'Tier 1 F2 signal arrival before charge drift in tests/gpu/tier1-relations.test.ts and Tier 2 L02 contracts in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F3',
    target: 'PHYS-2',
    verification:
      'Poynting flux vs Joule heating balance owned by PHYS-2; f3-energy-through-field GPU smoke in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F4',
    target: 'PHYS-0B',
    verification:
      'Tier 2 L04 DC charging/reversal contracts and it.fails steady-state dielectric leakage (|I_in(step 1)| < 0.005 A) in tests/long/lesson-contracts.test.ts, owned by PHYS-0B',
  },
  {
    source: 'feasibility-lesson',
    key: 'F5',
    target: 'PHYS-0',
    verification:
      'L05 it.fails inductive coil back-EMF (peak |V_coil| > 8.0 V) in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts, owned by PHYS-0',
  },
  {
    source: 'feasibility-lesson',
    key: 'F6',
    target: 'PHYS-1',
    verification:
      'Tier 1 F6.1 closed-box energy conservation (it.fails in tests/gpu/tier1-conservation.test.ts) and displacementOnly R(T) scaling owned by PHYS-1',
  },
  {
    source: 'feasibility-lesson',
    key: 'F7',
    target: 'tier1',
    verification:
      'Tier 1 thermal freeing monotonicity in tests/gpu/tier1-bonds.test.ts and L06 3-seed thermal monotonicity in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F8',
    target: 'PHYS-3',
    verification:
      'L08 3-seed PN junction equilibrium and rectification in tests/long/lesson-contracts.test.ts and tests/gpu/sessionController.test.ts; full orbital junction model owned by PHYS-3',
  },
];

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
  }
  return sum / values.length;
}

function sampleSd(values: readonly number[]): number {
  if (values.length <= 1) return 0;
  const m = mean(values);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i]! - m;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / (values.length - 1));
}

const SEEDS = [1, 2, 3] as const;
const WARM_STEPS = 400;
const WINDOW_STEPS = 600;
const BOUNDED_VOLTMETER_LABELS = new Set(['V_bar', 'V_wire', 'V_cap', 'V_diode']);

export interface ChannelContractSummary {
  label: string;
  gpuRawSeedMeans: number[];
  gpuHudSeedMeans: number[];
  gpuMean: number;
  gpuSd: number;
  gpuHudMean: number;
}

export interface StepContractSummary {
  presetId: string;
  stepIndex: number;
  sourceVoltage: number;
  channels: Record<string, ChannelContractSummary>;
}

export interface InductorTransientSummary {
  steadyClosedISeedMeans: number[];
  steadyClosedVSwitchSeedMeans: number[];
  maxOpenVSwitchSeedMeans: number[];
  maxKickVCoilSeedMeans: number[];
  steadyClosedIMean: number;
  steadyClosedVSwitchMean: number;
  maxOpenVSwitchMean: number;
  maxKickVCoilMean: number;
}

export interface SiliconTempSweepSummary {
  iT025SeedMeans: number[];
  iT065SeedMeans: number[];
  iT025Mean: number;
  iT065Mean: number;
}

export interface LessonContractsArtifact {
  generatedAt: string;
  adapter: string;
  seeds: readonly number[];
  warmSteps: number;
  windowSteps: number;
  sandboxSmokeFinite: boolean;
  steps: StepContractSummary[];
  siliconTempSweep: SiliconTempSweepSummary;
  inductorTransient: InductorTransientSummary;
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
    const step = steps[i]!;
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
  device: GPUDevice,
  temperatureOverride?: number,
): Promise<StepWindow[]> {
  const session = new SimulationSession(preset.id);
  session.scene.seed = seed;
  if (temperatureOverride !== undefined) {
    session.world.surroundingsTemperature = temperatureOverride;
  }
  const controller = new SimulationController({ session });
  try {
    await controller.rebuildEngines(device);
    if (temperatureOverride !== undefined) {
      session.world.surroundingsTemperature = temperatureOverride;
      controller.syncGpuParams();
    }
    session.running = true;
    const lastStep = preset.steps && preset.steps.length > 0 ? preset.steps.length - 1 : -1;
    return await replayLessonSteps(controller, {
      lastStep,
      warm: WARM_STEPS,
      window: WINDOW_STEPS,
      afterApply: () => {
        if (temperatureOverride !== undefined) {
          session.world.surroundingsTemperature = temperatureOverride;
          controller.syncGpuParams();
        }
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

async function runSandboxSmoke(device: GPUDevice): Promise<boolean> {
  const session = new SimulationSession('sandbox-editor');
  session.scene.seed = 1;
  session.probes.push({
    id: 'v-sandbox',
    type: 'voltmeter',
    label: 'V_sandbox',
    ax: 8,
    ay: 10,
    bx: 24,
    by: 10,
  });
  const controller = new SimulationController({ session });
  try {
    await controller.rebuildEngines(device);
    controller.syncGpuProbes();
    session.running = true;
    const windows = await replayLessonSteps(controller, {
      lastStep: -1,
      warm: 100,
      window: 100,
    });
    const ch = windows[0]?.channels[0];
    return Boolean(ch && Number.isFinite(ch.raw) && Number.isFinite(ch.hud));
  } finally {
    controller.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runInductorTransientSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  steadyClosedI: number;
  steadyClosedVSwitch: number;
  maxOpenVSwitch: number;
  maxKickVCoil: number;
}> {
  const session = new SimulationSession('f5-inductor');
  session.scene.seed = seed;
  session.probes.push({
    id: 'v-coil',
    type: 'voltmeter',
    label: 'V_coil',
    ax: 16,
    ay: 17,
    bx: 48,
    by: 17,
  });
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.syncGpuProbes();
    ctrl.session.running = true;

    const iCoilIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_coil');
    const vSwitchIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_switch');
    const vCoilIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_coil');
    const pICoil = ctrl.session.probes[iCoilIdx]!;
    const pVSwitch = ctrl.session.probes[vSwitchIdx]!;
    const pVCoil = ctrl.session.probes[vCoilIdx]!;

    let steadyClosedI = 0;
    let steadyClosedVSwitch = 0;
    for (let f = 0; f < 75; f++) {
      const diag = await ctrl.stepFrameSettled();
      if (f === 74) {
        steadyClosedI = Math.abs(evaluateProbe(pICoil, ctrl.state, diag, iCoilIdx));
        steadyClosedVSwitch = Math.abs(evaluateProbe(pVSwitch, ctrl.state, diag, vSwitchIdx));
      }
    }

    ctrl.setSwitchOpen(true);
    let maxOpenVSwitch = 0;
    let maxKickVCoil = 0;
    for (let f = 0; f < 20; f++) {
      const diag = await ctrl.stepFrameSettled();
      const vSw = Math.abs(evaluateProbe(pVSwitch, ctrl.state, diag, vSwitchIdx));
      const vCoil = Math.abs(evaluateProbe(pVCoil, ctrl.state, diag, vCoilIdx));
      if (vSw > maxOpenVSwitch) maxOpenVSwitch = vSw;
      if (vCoil > maxKickVCoil) maxKickVCoil = vCoil;
    }

    return { steadyClosedI, steadyClosedVSwitch, maxOpenVSwitch, maxKickVCoil };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

let device: GPUDevice;
const summaryByPresetStep = new Map<string, StepContractSummary>();
const allStepSummaries: StepContractSummary[] = [];
let sandboxSmokeFinite = false;
let siliconTempSweep: SiliconTempSweepSummary;
let inductorTransient: InductorTransientSummary;

// Cached scalars verified in passing it(...) tests for companion it.fails(...) tests (rule G3-2)
let l04Step1LeakageCurrent: number | undefined;
let l05MaxKickVCoil: number | undefined;

const interactivePresets = STAGE1_EXPERIMENTS.filter((p) => p.id !== 'sandbox-editor');

beforeAll(async () => {
  device = await getTestDevice();

  for (const preset of interactivePresets) {
    const plannedSteps = planPresetSteps(preset);
    const gpuWindowsBySeed: StepWindow[][] = [];

    for (const seed of SEEDS) {
      gpuWindowsBySeed.push(await runSingleReplay(preset, seed, device));
    }

    for (let sIdx = 0; sIdx < plannedSteps.length; sIdx++) {
      const planned = plannedSteps[sIdx]!;
      const channels: Record<string, ChannelContractSummary> = {};

      for (const label of planned.probeLabels) {
        const gpuRawSeedMeans: number[] = [];
        const gpuHudSeedMeans: number[] = [];

        for (let k = 0; k < SEEDS.length; k++) {
          const gpuWin = gpuWindowsBySeed[k]![sIdx];
          const gpuCh = gpuWin?.channels.find((c) => c.label === label);
          gpuRawSeedMeans.push(gpuCh ? gpuCh.raw : Number.NaN);
          gpuHudSeedMeans.push(gpuCh ? gpuCh.hud : Number.NaN);
        }

        channels[label] = {
          label,
          gpuRawSeedMeans,
          gpuHudSeedMeans,
          gpuMean: mean(gpuRawSeedMeans),
          gpuSd: sampleSd(gpuRawSeedMeans),
          gpuHudMean: mean(gpuHudSeedMeans),
        };
      }

      const stepSummary: StepContractSummary = {
        presetId: preset.id,
        stepIndex: planned.stepIndex,
        sourceVoltage: planned.sourceVoltage,
        channels,
      };
      summaryByPresetStep.set(`${preset.id}:${planned.stepIndex}`, stepSummary);
      allStepSummaries.push(stepSummary);
    }
  }

  sandboxSmokeFinite = await runSandboxSmoke(device);

  // L06 (f7-silicon-temperature) 3-seed T = 0.25 eV (from replay) vs T = 0.65 eV sweep
  const f7Preset = getExperimentById('f7-silicon-temperature');
  const f7T025Summary = summaryByPresetStep.get('f7-silicon-temperature:-1')!;
  const iT025SeedMeans = f7T025Summary.channels['I_silicon']!.gpuRawSeedMeans.map((v) =>
    Math.abs(v),
  );
  const iT065SeedMeans: number[] = [];
  for (const seed of SEEDS) {
    const wins = await runSingleReplay(f7Preset, seed, device, 0.65);
    const ch = wins[0]?.channels.find((c) => c.label === 'I_silicon');
    iT065SeedMeans.push(ch ? Math.abs(ch.raw) : Number.NaN);
  }
  siliconTempSweep = {
    iT025SeedMeans,
    iT065SeedMeans,
    iT025Mean: mean(iT025SeedMeans),
    iT065Mean: mean(iT065SeedMeans),
  };

  // L05 (f5-inductor) 3-seed open-switch transient
  const steadyClosedISeedMeans: number[] = [];
  const steadyClosedVSwitchSeedMeans: number[] = [];
  const maxOpenVSwitchSeedMeans: number[] = [];
  const maxKickVCoilSeedMeans: number[] = [];
  for (const seed of SEEDS) {
    const res = await runInductorTransientSeed(seed, device);
    steadyClosedISeedMeans.push(res.steadyClosedI);
    steadyClosedVSwitchSeedMeans.push(res.steadyClosedVSwitch);
    maxOpenVSwitchSeedMeans.push(res.maxOpenVSwitch);
    maxKickVCoilSeedMeans.push(res.maxKickVCoil);
  }
  inductorTransient = {
    steadyClosedISeedMeans,
    steadyClosedVSwitchSeedMeans,
    maxOpenVSwitchSeedMeans,
    maxKickVCoilSeedMeans,
    steadyClosedIMean: mean(steadyClosedISeedMeans),
    steadyClosedVSwitchMean: mean(steadyClosedVSwitchSeedMeans),
    maxOpenVSwitchMean: mean(maxOpenVSwitchSeedMeans),
    maxKickVCoilMean: mean(maxKickVCoilSeedMeans),
  };

  const outPath = path.join('artifacts', 'long', 'lesson-contracts.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const artifact: LessonContractsArtifact = {
    generatedAt: new Date().toISOString(),
    adapter: getAdapterString(device),
    seeds: SEEDS,
    warmSteps: WARM_STEPS,
    windowSteps: WINDOW_STEPS,
    sandboxSmokeFinite,
    steps: allStepSummaries,
    siliconTempSweep,
    inductorTransient,
  };
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf-8');
}, 3_600_000);

afterAll(() => {
  releaseTestDevice();
});

function getChannelMean(presetId: string, stepIndex: number, label: string): number {
  const summary = summaryByPresetStep.get(`${presetId}:${stepIndex}`);
  expect(summary, `Missing summary for ${presetId}:${stepIndex}`).toBeDefined();
  const ch = summary!.channels[label];
  expect(ch, `Missing channel ${label} on ${presetId}:${stepIndex}`).toBeDefined();
  return ch!.gpuMean;
}

describe('Multi-seed GPU-only lesson storyboard contracts & KNOWN_GAPS restatements', () => {
  it('restates all 36 retired CPU-comparison KNOWN_GAPS entries onto Tier 1, Tier 2, or owning phases', () => {
    expect(KNOWN_GAP_RESTATEMENTS).toHaveLength(36);
    const lessonParityCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'lesson-parity',
    ).length;
    const feasParityCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'feasibility-parity',
    ).length;
    const feasLessonCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'feasibility-lesson',
    ).length;

    expect(lessonParityCount).toBe(23);
    expect(feasParityCount).toBe(5);
    expect(feasLessonCount).toBe(8);

    const keys = new Set<string>();
    for (const entry of KNOWN_GAP_RESTATEMENTS) {
      expect(entry.key.length).toBeGreaterThan(0);
      expect(entry.verification.length).toBeGreaterThan(10);
      const compositeKey = `${entry.source}:${entry.key}`;
      expect(keys.has(compositeKey), `Duplicate restatement key ${compositeKey}`).toBe(false);
      keys.add(compositeKey);
    }
  });

  it('produces finite 3-seed raw and HUD means across all 29 interactive windows and 1-seed sandbox-editor smoke', () => {
    expect(allStepSummaries).toHaveLength(29);
    expect(sandboxSmokeFinite).toBe(true);

    for (const stepSummary of allStepSummaries) {
      for (const ch of Object.values(stepSummary.channels)) {
        expect(
          Number.isFinite(ch.gpuMean),
          `Non-finite gpuMean on ${stepSummary.presetId}:${stepSummary.stepIndex}:${ch.label}`,
        ).toBe(true);
        expect(
          Number.isFinite(ch.gpuHudMean),
          `Non-finite gpuHudMean on ${stepSummary.presetId}:${stepSummary.stepIndex}:${ch.label}`,
        ).toBe(true);
      }
    }
  });

  describe('1.15x GPU voltmeter bounds across nonzero-voltage steps', () => {
    for (const preset of interactivePresets) {
      const plannedSteps = planPresetSteps(preset);
      for (const planned of plannedSteps) {
        const stepTag = planned.stepIndex === -1 ? 'stepless' : `step ${planned.stepIndex}`;
        for (const vLabel of planned.boundedVoltmeters) {
          const boundLimit = 1.15 * Math.abs(planned.sourceVoltage);
          it(`${preset.id} ${stepTag} voltmeter ${vLabel} GPU bound |V| <= 1.15 * |V_source| (${boundLimit.toFixed(2)} V)`, () => {
            const val = getChannelMean(preset.id, planned.stepIndex, vLabel);
            expect(Math.abs(val)).toBeLessThanOrEqual(boundLimit);
          });
        }
      }
    }
  });

  it('L02 (f2-field-before-flow) 3-seed Tier 2 contract: zero-bias equilibrium, forward conduction, steady continuation, and Ohmic scaling', () => {
    const i0 = getChannelMean('f2-field-before-flow', 0, 'I');
    const i1 = getChannelMean('f2-field-before-flow', 1, 'I');
    const i2 = getChannelMean('f2-field-before-flow', 2, 'I');
    const i3 = getChannelMean('f2-field-before-flow', 3, 'I');

    expect(Math.abs(i0)).toBeLessThan(0.25);
    expect(i1).toBeLessThan(-1.0);
    expect(i2).toBeLessThan(-1.0);
    expect(Math.abs(i1)).toBeGreaterThan(10 * Math.abs(i0));

    const contRelDiff = Math.abs(i2 - i1) / Math.abs(i1);
    expect(contRelDiff).toBeLessThan(0.25);

    expect(i3).toBeLessThan(i2);
    expect(i2).toBeLessThan(0);
    const ratio14Over8 = Math.abs(i3) / Math.abs(i2);
    expect(ratio14Over8).toBeGreaterThanOrEqual(1.35);
    expect(ratio14Over8).toBeLessThanOrEqual(2.15);
  });

  it('L03 (f1-wide-vs-narrow) 3-seed Tier 2 contract: series continuity on Steps 0..3 and monotonic constriction Joule heating on Steps 2..3', () => {
    for (let s = 0; s < 4; s++) {
      const vWire = getChannelMean('f1-wide-vs-narrow', s, 'V_wire');
      const iWide = getChannelMean('f1-wide-vs-narrow', s, 'I_wide');
      const iNarrow = getChannelMean('f1-wide-vs-narrow', s, 'I_narrow');
      const relDiff = Math.abs(iWide - iNarrow) / Math.abs(iWide);

      expect(vWire).toBeGreaterThan(0);
      expect(vWire).toBeLessThanOrEqual(1.15 * 8.0);
      expect(iWide).toBeLessThan(-1.0);
      expect(iNarrow).toBeLessThan(-1.0);
      expect(relDiff).toBeLessThan(0.20);
    }

    const t2 = getChannelMean('f1-wide-vs-narrow', 2, 'T_wire');
    const t3 = getChannelMean('f1-wide-vs-narrow', 3, 'T_wire');
    expect(t2).toBeGreaterThan(0.25 + 0.05);
    expect(t3).toBeGreaterThan(0.25 + 0.05);
    expect(t3).toBeGreaterThan(t2);
  });

  it('L04 (f4-capacitor) 3-seed Tier 2 contract on Steps 0..2: DC charging, RC current decay, polarity reversal, and finite Step 1 companion norm', () => {
    const v0 = getChannelMean('f4-capacitor', 0, 'V_cap');
    const v1 = getChannelMean('f4-capacitor', 1, 'V_cap');
    const v2 = getChannelMean('f4-capacitor', 2, 'V_cap');
    const i0 = getChannelMean('f4-capacitor', 0, 'I_in');
    const i1 = getChannelMean('f4-capacitor', 1, 'I_in');
    const i2 = getChannelMean('f4-capacitor', 2, 'I_in');

    expect(v0).toBeGreaterThan(0.5 * 4.0);
    expect(v1).toBeGreaterThan(v0);
    expect(v1).toBeGreaterThan(0.7 * 4.0);

    expect(i0).toBeLessThan(-0.10);
    expect(Math.abs(i1)).toBeLessThan(0.5 * Math.abs(i0));

    expect(v2).toBeLessThan(-1.5);
    expect(i2).toBeGreaterThan(0.15);
    expect(Math.abs(i2)).toBeGreaterThan(Math.abs(i1));

    // Verify positive finite companion norm for the PHYS-0B it.fails test outside it.fails (rule G3-2)
    expect(Number.isFinite(i1) && Math.abs(i1) > 0).toBe(true);
    l04Step1LeakageCurrent = Math.abs(i1);
  });

  // Known physical failure owned by PHYS-0B (see docs/KNOWN-INCONSISTENCIES.md §2.4, §2.5):
  // Steady-state DC dielectric leakage |I_in(step 1)| over steps 1000..2000 measures ~0.0667 A, above < 0.005 A.
  it.fails(
    'L04 (f4-capacitor) hardened DC dielectric blocking: |I_in(step 1)| < 0.005 A (owned by PHYS-0B)',
    () => {
      expect(l04Step1LeakageCurrent).toBeDefined();
      expect(l04Step1LeakageCurrent!).toBeLessThan(0.005);
    },
  );

  it('L01 (f1-materials-first-principles, deferred 6A-R) 3-seed storyboard relations: 0 V equilibrium, Insulator blocking, and Semimetal vs Insulator contrast', () => {
    const i0 = Math.abs(getChannelMean('f1-materials-first-principles', 0, 'I_bar'));
    const i1 = Math.abs(getChannelMean('f1-materials-first-principles', 1, 'I_bar'));
    const i2 = Math.abs(getChannelMean('f1-materials-first-principles', 2, 'I_bar'));

    expect(i0).toBeLessThan(0.20);
    expect(i1).toBeLessThan(0.15);
    expect(i2).toBeGreaterThan(0.50);
    expect(i2).toBeGreaterThan(10 * i1);
  });

  it('L05 (f5-inductor, deferred PHYS-0) 3-seed open-switch gap voltage smoke and finite V_coil companion norm', () => {
    expect(inductorTransient.steadyClosedIMean).toBeGreaterThan(0.20);
    expect(inductorTransient.steadyClosedVSwitchMean).toBeLessThan(0.50);
    expect(inductorTransient.maxOpenVSwitchMean).toBeGreaterThan(0.50);

    // Verify positive finite companion norm for the PHYS-0 it.fails test outside it.fails (rule G3-2)
    expect(
      Number.isFinite(inductorTransient.maxKickVCoilMean) &&
        inductorTransient.maxKickVCoilMean > 0.1,
    ).toBe(true);
    l05MaxKickVCoil = inductorTransient.maxKickVCoilMean;
  });

  // Known physical failure owned by PHYS-0 (see docs/KNOWN-INCONSISTENCIES.md §2.4, §2.5):
  // Inductive coil back-EMF peak |V_coil| across (16, 17) -> (48, 17) measures ~2.39 V, below |V_source| = 8.0 V.
  it.fails(
    'L05 (f5-inductor) Faraday coil back-EMF: opening switch under load produces 3-seed peak |V_coil| > |V_source| = 8.0 V (owned by PHYS-0)',
    () => {
      expect(l05MaxKickVCoil).toBeDefined();
      expect(l05MaxKickVCoil!).toBeGreaterThan(8.0);
    },
  );

  it('L06 (f7-silicon-temperature, deferred PHYS-3) 3-seed thermal carrier monotonicity: |I_silicon(T = 0.65)| > 2 * |I_silicon(T = 0.25)|', () => {
    expect(
      Number.isFinite(siliconTempSweep.iT025Mean) && siliconTempSweep.iT025Mean > 0,
    ).toBe(true);
    expect(
      Number.isFinite(siliconTempSweep.iT065Mean) && siliconTempSweep.iT065Mean > 0,
    ).toBe(true);
    expect(siliconTempSweep.iT065Mean).toBeGreaterThan(2 * siliconTempSweep.iT025Mean);
  });

  it('L08 (f8-pn-diode, deferred PHYS-3) 3-seed unbiased equilibrium and forward-vs-reverse rectification', () => {
    const vStep1 = Math.abs(getChannelMean('f8-pn-diode', 1, 'V_diode'));
    const iFwd = Math.abs(getChannelMean('f8-pn-diode', 2, 'I_diode'));
    const iRev = Math.abs(getChannelMean('f8-pn-diode', 3, 'I_diode'));

    expect(vStep1).toBeLessThan(0.25);
    expect(iFwd).toBeGreaterThan(0.20);
    expect(iFwd).toBeGreaterThan(5 * Math.max(1e-4, iRev));
  });
});
