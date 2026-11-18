/**
 * @module tests/long/helpers/lessonContractsCollect.ts — Browser-safe atomic GPU replay collector and pure summarizer for `tests/long/lesson-contracts.test.ts` and `tests/gpu/lesson-contracts-collect.test.ts`.
 * @scope Owns `SEEDS`, `WARM_STEPS`, `L02_INDUCTIVE_WARM_STEPS`, `DEFAULT_PRESET_WARM_STEPS`, `WINDOW_STEPS`, `ZERO_BIAS_WINDOW_STEPS`, `PSU_WAVE_WARM_STEPS`, `PSU_WAVE_WINDOW_STEPS`, `STEPS_PER_FRAME`, `PSU_WAVE_SNAPSHOT_STEP_WEIGHT`, `EDGE_SNAPSHOT_STEP_WEIGHT`, `BOUNDED_VOLTMETER_LABELS`, `EDGE_DENSITY_PRESET_IDS`, `L05_CORE_BOX`, `ChannelContractSummary`, `EdgeDensityContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `PsuWaveBlockSummary`, `PsuWaveSeedSummary`, `PsuWaveContractSummary`, `ZeroBiasContractSummary`, `L03NeckScalingContractSummary`, `LessonContractsArtifact`, `PlannedStep`, `CollectLessonContractsOptions`, `ContractJob`, `ContractJobResult`, `SummarizeLessonContractsMeta`, `mean`, `sampleSd`, `sampleFano`, `planPresetSteps`, `planContractJobs`, `orderJobsLongestFirst`, `runSingleReplay`, `runSandboxSmoke`, `runInductorTransientSeed`, `runPsuWaveSeed`, `runZeroBiasSeed`, `runContractJob`, `summarizeLessonContracts`, and `collectLessonContracts`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, the `webgpu` package, or `tests/gpu/helpers/device.ts`, and must never reference `process`.
 * @invariants
 * - THE collector SHALL decompose every requested preset replay and optional sweep into deterministic atomic `(task, seed)` `ContractJob` entries via `planContractJobs`, sort non-mutating copies via `orderJobsLongestFirst`, execute individual jobs sequentially on a `GPUDevice` via `runContractJob` with `resetMaterialsToDefault()` cleanup, and aggregate `ContractJobResult` entries in canonical preset/step/seed order via pure `summarizeLessonContracts`.
 * - THE collector SHALL replay every requested preset across every requested seed using per-preset `presetWarmSteps[preset.id] ?? warm` warmup steps (`DEFAULT_PRESET_WARM_STEPS` setting `f2-field-before-flow` to `L02_INDUCTIVE_WARM_STEPS = 800` when `opts.warm` is omitted) and `window` averaging steps through `SimulationController` and `replayLessonSteps`, collecting `edges` on Tier 2 presets (`f2-field-before-flow`, `f1-wide-vs-narrow`, `f4-capacitor`) when `includeEdgeDensity` is enabled.
 * - THE collector SHALL plan and emit non-`null` `siliconTempSweep`, `inductorTransient`, `psuWaveContract`, `zeroBiasContract`, and `l03NeckScaling` summaries only when their boolean options are enabled and their preset is in `presetIds` (even for empty `seeds`), setting the corresponding artifact field to `null` otherwise.
 * - WHEN `runInductorTransientSeed` runs `f5-inductor` at `stepsPerFrame = 16`, THE collector SHALL step `75` closed frames then `60` open frames, reducing signed 15-frame window means (`steadyClosedI`, `steadyClosedVSwitch`, `openTailI`), `L05_CORE_BOX` flux magnitudes (`phiClosed`, `phiOpen`), and `minSignedVCoil` over the open frames.
 * - WHEN `includeL03NeckScaling` is omitted, THE collector SHALL enable it exactly when `presetIds` is omitted, planning `3` paired `kind: 'l03NeckScaling'` jobs (`2 * (400 + 1,400) = 3,600` estimated steps each) after the `zeroBias` jobs.
 * - THE collector SHALL populate `adapter` and `adapterInfo` (`vendor`, `architecture`, `description`) from `device.adapterInfo` and any caller-supplied `adapterInfo` fallback.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import {
  getAdapterInfo,
  getAdapterString,
  replayLessonSteps,
  type AdapterInfoSummary,
  type StepWindow,
} from '../../../scripts/measure-core.js';
import { resetMaterialsToDefault } from '../../../src/sim/materials.js';
import { MaterialCode, paintRect } from '../../../src/sim/scene.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
} from '../../../src/ui/experiments.js';
import { evaluateProbe, type Probe } from '../../../src/ui/probes.js';
import {
  evaluatorContext,
  yeeSubBoxMagneticFlux,
  type YeeSubBox,
} from '../../../src/webgpu/evaluators.js';
import { SimulationController, SimulationSession } from '../../../src/ui/sessionController.js';

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
  }
  return sum / values.length;
}

export function sampleSd(values: readonly number[]): number {
  if (values.length <= 1) return 0;
  const m = mean(values);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i]! - m;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / (values.length - 1));
}

export function sampleFano(values: readonly number[]): number {
  if (values.length <= 1) return Number.NaN;
  const m = mean(values);
  if (!(m > 0)) return Number.NaN;
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i]! - m;
    sumSq += d * d;
  }
  const s2 = sumSq / (values.length - 1);
  return s2 / m;
}

export const SEEDS = [1, 2, 3] as const;
export const WARM_STEPS = 400;
export const L02_INDUCTIVE_WARM_STEPS = 800;
export const DEFAULT_PRESET_WARM_STEPS: Readonly<Record<string, number>> = {
  'f2-field-before-flow': L02_INDUCTIVE_WARM_STEPS,
};
export const WINDOW_STEPS = 600;
export const ZERO_BIAS_WINDOW_STEPS = 34_649;
export const PSU_WAVE_WARM_STEPS = 1_000;
export const PSU_WAVE_WINDOW_STEPS = 5_000;
export const STEPS_PER_FRAME = 4;
export const PSU_WAVE_SNAPSHOT_STEP_WEIGHT = 25;
export const EDGE_SNAPSHOT_STEP_WEIGHT = 25;
export const BOUNDED_VOLTMETER_LABELS = new Set(['V_bar', 'V_wire', 'V_cap', 'V_diode']);
export const EDGE_DENSITY_PRESET_IDS = new Set([
  'f2-field-before-flow',
  'f1-wide-vs-narrow',
  'f4-capacitor',
]);

/** L05 `f5-inductor` Yee-cell core sub-box: `[50, 88) x [28, 52)` = 38 x 24 = 912 cells. */
export const L05_CORE_BOX: YeeSubBox = { i0: 50, i1: 88, j0: 28, j1: 52 };

export interface ChannelContractSummary {
  label: string;
  gpuRawSeedMeans: number[];
  gpuHudSeedMeans: number[];
  gpuMean: number;
  gpuSd: number;
  gpuHudMean: number;
}

export interface EdgeDensityContractSummary {
  padEdgeSeedMeans: number[];
  padInteriorSeedMeans: number[];
  padRatioSeedMeans: Array<number | null>;
  wireEdgeSeedMeans: number[];
  wireInteriorSeedMeans: number[];
  wireRatioSeedMeans: Array<number | null>;
  padEdge: number;
  padInterior: number;
  padRatio: number | null;
  wireEdge: number;
  wireInterior: number;
  wireRatio: number | null;
}

export interface StepContractSummary {
  presetId: string;
  stepIndex: number;
  sourceVoltage: number;
  channels: Record<string, ChannelContractSummary>;
  edges?: EdgeDensityContractSummary;
}

export interface InductorTransientSummary {
  steadyClosedISeedMeans: number[];
  steadyClosedVSwitchSeedMeans: number[];
  openTailISeedMeans: number[];
  phiClosedSeedMeans: number[];
  phiOpenSeedMeans: number[];
  maxOpenVSwitchSeedMeans: number[];
  maxKickVCoilSeedMeans: number[];
  minSignedVCoilSeedMeans: number[];
  steadyClosedIMean: number;
  steadyClosedVSwitchMean: number;
  openTailIMean: number;
  phiClosedMean: number;
  phiOpenMean: number;
  maxOpenVSwitchMean: number;
  maxKickVCoilMean: number;
  minSignedVCoilMean: number;
}

export interface SiliconTempSweepSummary {
  iT025SeedMeans: number[];
  iT065SeedMeans: number[];
  iT025Mean: number;
  iT065Mean: number;
}

export interface PsuWaveBlockSummary {
  blockIndex: number;
  startStep: number;
  endStep: number;
  sampleCount: number;
  mu: number;
  fano: number;
}

export interface PsuWaveSeedSummary {
  seed: number;
  sampleCount: number;
  overallMu: number;
  overallFano: number;
  maxBlockFano: number;
  minBlockMu: number;
  blocks: PsuWaveBlockSummary[];
}

export interface PsuWaveContractSummary {
  presetId: string;
  stepIndex: number;
  totalSteps: number;
  seeds: PsuWaveSeedSummary[];
}

export interface ZeroBiasContractSummary {
  presetId: string;
  stepIndex: number;
  warmSteps: number;
  windowSteps: number;
  seedMeans: number[];
  mean: number;
  sd: number;
}

export interface L03NeckScalingContractSummary {
  presetId: string;
  stepIndex: number;
  warmSteps: number;
  windowSteps: number;
  iNarrowSeedMeans: number[];
  iWideSeedMeans: number[];
  dVNarrowSeedMeans: number[];
  dVWideSeedMeans: number[];
  gRatioSeedMeans: number[];
  iRatioSeedMeans: number[];
  gRatioMean: number;
  iRatioMean: number;
}

export interface LessonContractsArtifact {
  generatedAt: string;
  adapter: string;
  adapterInfo: AdapterInfoSummary;
  seeds: readonly number[];
  warmSteps: number;
  windowSteps: number;
  sandboxSmokeFinite: boolean;
  steps: StepContractSummary[];
  siliconTempSweep: SiliconTempSweepSummary | null;
  inductorTransient: InductorTransientSummary | null;
  psuWaveContract: PsuWaveContractSummary | null;
  zeroBiasContract: ZeroBiasContractSummary | null;
  l03NeckScaling: L03NeckScalingContractSummary | null;
}

export interface PlannedStep {
  stepIndex: number;
  sourceVoltage: number;
  probeLabels: string[];
  boundedVoltmeters: string[];
}

export interface CollectLessonContractsOptions {
  presetIds?: string[];
  seeds?: number[];
  warm?: number;
  presetWarmSteps?: Readonly<Record<string, number>>;
  window?: number;
  includeSiliconSweep?: boolean;
  includeInductorTransient?: boolean;
  includeSandboxSmoke?: boolean;
  includeEdgeDensity?: boolean;
  includePsuWaveContract?: boolean;
  includeZeroBiasContract?: boolean;
  includeL03NeckScaling?: boolean;
  adapterInfo?: Partial<AdapterInfoSummary>;
}

export type ContractJob =
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'preset';
      presetId: string;
      seed: number;
      seedIndex: number;
      warmSteps: number;
      windowSteps: number;
      collectEdges: boolean;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'sandboxSmoke';
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'siliconSweep';
      seed: number;
      seedIndex: number;
      warmSteps: number;
      windowSteps: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'inductorTransient';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'psuWave';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'zeroBias';
      seed: number;
      seedIndex: number;
      warmSteps: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l03NeckScaling';
      seed: number;
      seedIndex: number;
    };

export type ContractJobResult =
  | {
      jobIndex: number;
      kind: 'preset';
      windows: StepWindow[];
    }
  | {
      jobIndex: number;
      kind: 'sandboxSmoke';
      sandboxSmokeFinite: boolean;
    }
  | {
      jobIndex: number;
      kind: 'siliconSweep';
      iT065Abs: number;
    }
  | {
      jobIndex: number;
      kind: 'inductorTransient';
      steadyClosedI: number;
      steadyClosedVSwitch: number;
      openTailI: number;
      phiClosed: number;
      phiOpen: number;
      maxOpenVSwitch: number;
      maxKickVCoil: number;
      minSignedVCoil: number;
    }
  | {
      jobIndex: number;
      kind: 'psuWave';
      summary: PsuWaveSeedSummary;
    }
  | {
      jobIndex: number;
      kind: 'zeroBias';
      meanI: number;
    }
  | {
      jobIndex: number;
      kind: 'l03NeckScaling';
      iNarrow: number;
      iWide: number;
      dVNarrow: number;
      dVWide: number;
      gRatio: number;
      iRatio: number;
    };

export interface SummarizeLessonContractsMeta {
  jobs: readonly ContractJob[];
  opts?: CollectLessonContractsOptions;
  adapter: string;
  adapterInfo: AdapterInfoSummary;
  generatedAt?: string;
}

export function planPresetSteps(preset: ExperimentPreset): PlannedStep[] {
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

export async function runSingleReplay(
  preset: ExperimentPreset,
  seed: number,
  device: GPUDevice,
  temperatureOverride?: number,
  warmSteps: number = WARM_STEPS,
  windowSteps: number = WINDOW_STEPS,
  collectEdges = false,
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
      warm: warmSteps,
      window: windowSteps,
      edges: collectEdges,
      pumpSeries: false,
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

export async function runSandboxSmoke(device: GPUDevice): Promise<boolean> {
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

export async function runInductorTransientSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  steadyClosedI: number;
  steadyClosedVSwitch: number;
  openTailI: number;
  phiClosed: number;
  phiOpen: number;
  maxOpenVSwitch: number;
  maxKickVCoil: number;
  minSignedVCoil: number;
}> {
  const session = new SimulationSession('f5-inductor');
  session.scene.seed = seed;
  session.stepsPerFrame = 16;
  session.probes.push({
    id: 'v-coil',
    type: 'voltmeter',
    label: 'V_coil',
    ax: 35,
    ay: 10,
    bx: 35,
    by: 30,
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
    const ctx = evaluatorContext(ctrl.state);

    let sumClosedI = 0;
    let sumClosedVSw = 0;
    let phiClosed = 0;
    for (let f = 0; f < 75; f++) {
      const diag = await ctrl.stepFrameSettled();
      if (f >= 60) {
        sumClosedI += evaluateProbe(pICoil, ctrl.state, diag, iCoilIdx);
        sumClosedVSw += evaluateProbe(pVSwitch, ctrl.state, diag, vSwitchIdx);
      }
      if (f === 74) {
        const snapClosed = await ctrl.gpuEngine!.readSnapshot();
        phiClosed = Math.abs(yeeSubBoxMagneticFlux(snapClosed, ctx, L05_CORE_BOX));
      }
    }
    const steadyClosedI = Math.abs(sumClosedI / 15);
    const steadyClosedVSwitch = Math.abs(sumClosedVSw / 15);

    ctrl.setSwitchOpen(true);
    ctrl.gpuEngine!.setSwitchOpen(true);
    let maxOpenVSwitch = 0;
    let maxKickVCoil = 0;
    let minSignedVCoil = Number.POSITIVE_INFINITY;
    let sumOpenTailI = 0;
    let phiOpen = 0;
    for (let f = 0; f < 60; f++) {
      const diag = await ctrl.stepFrameSettled();
      const vSw = evaluateProbe(pVSwitch, ctrl.state, diag, vSwitchIdx);
      const vCoil = evaluateProbe(pVCoil, ctrl.state, diag, vCoilIdx);
      if (Math.abs(vSw) > maxOpenVSwitch) maxOpenVSwitch = Math.abs(vSw);
      if (Math.abs(vCoil) > maxKickVCoil) maxKickVCoil = Math.abs(vCoil);
      if (vCoil < minSignedVCoil) minSignedVCoil = vCoil;
      if (f >= 45) {
        sumOpenTailI += evaluateProbe(pICoil, ctrl.state, diag, iCoilIdx);
      }
      if (f === 59) {
        const snapOpen = await ctrl.gpuEngine!.readSnapshot();
        phiOpen = Math.abs(yeeSubBoxMagneticFlux(snapOpen, ctx, L05_CORE_BOX));
      }
    }
    const openTailI = Math.abs(sumOpenTailI / 15);

    return {
      steadyClosedI,
      steadyClosedVSwitch,
      openTailI,
      phiClosed,
      phiOpen,
      maxOpenVSwitch,
      maxKickVCoil,
      minSignedVCoil,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

export async function runPsuWaveSeed(
  seed: number,
  device: GPUDevice,
): Promise<PsuWaveSeedSummary> {
  const session = new SimulationSession('f1-wide-vs-narrow');
  session.scene.seed = seed;
  const controller = new SimulationController({ session });
  try {
    await controller.rebuildEngines(device);
    session.running = true;
    const windows = await replayLessonSteps(controller, {
      lastStep: 1,
      warm: PSU_WAVE_WARM_STEPS,
      window: PSU_WAVE_WINDOW_STEPS,
      dwell: WARM_STEPS,
      edges: true,
      pumpSeries: true,
    });
    const win1 = windows[windows.length - 1]!;
    const post1000Samples = (win1.pumpSeries ?? []).filter((p) => p.step > PSU_WAVE_WARM_STEPS);
    const allTransfers = post1000Samples.map((p) => p.transfers);
    const overallMu = mean(allTransfers);
    const overallFano = sampleFano(allTransfers);
    const blocks: PsuWaveBlockSummary[] = [];
    for (let b = 0; b + 25 <= post1000Samples.length; b += 25) {
      const slice = post1000Samples.slice(b, b + 25);
      const transfers = slice.map((p) => p.transfers);
      blocks.push({
        blockIndex: b / 25,
        startStep: slice[0]!.step,
        endStep: slice[slice.length - 1]!.step,
        sampleCount: transfers.length,
        mu: mean(transfers),
        fano: sampleFano(transfers),
      });
    }
    return {
      seed,
      sampleCount: allTransfers.length,
      overallMu,
      overallFano,
      maxBlockFano: blocks.length > 0 ? Math.max(...blocks.map((b) => b.fano)) : Number.NaN,
      minBlockMu: blocks.length > 0 ? Math.min(...blocks.map((b) => b.mu)) : Number.NaN,
      blocks,
    };
  } finally {
    controller.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

export async function runZeroBiasSeed(
  seed: number,
  device: GPUDevice,
  warmSteps: number = WARM_STEPS,
  windowSteps: number = ZERO_BIAS_WINDOW_STEPS,
): Promise<number> {
  const session = new SimulationSession('f2-field-before-flow');
  session.scene.seed = seed;
  const controller = new SimulationController({ session });
  try {
    await controller.rebuildEngines(device);
    session.running = true;
    const windows = await replayLessonSteps(controller, {
      lastStep: 0,
      warm: warmSteps,
      window: windowSteps,
      afterApply: () => {
        if (!session.probes.some((p) => p.id === 'I')) {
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
    const ch = windows[0]?.channels.find((c) => c.label === 'I');
    return ch ? ch.raw : Number.NaN;
  } finally {
    controller.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

interface ResolvedCollectorConfig {
  selectedPresets: ExperimentPreset[];
  seeds: readonly number[];
  warmSteps: number;
  presetWarmSteps: Readonly<Record<string, number>>;
  windowSteps: number;
  includeSandboxSmoke: boolean;
  includeSiliconSweep: boolean;
  includeInductorTransient: boolean;
  includeEdgeDensity: boolean;
  includePsuWaveContract: boolean;
  includeZeroBiasContract: boolean;
  includeL03NeckScaling: boolean;
}

function resolveCollectorConfig(opts: CollectLessonContractsOptions = {}): ResolvedCollectorConfig {
  const defaultPresets = STAGE1_EXPERIMENTS.filter((p) => p.id !== 'sandbox-editor');
  const selectedPresets: ExperimentPreset[] = opts.presetIds
    ? opts.presetIds.map((id) => getExperimentById(id))
    : defaultPresets;
  return {
    selectedPresets,
    seeds: opts.seeds ? [...opts.seeds] : [...SEEDS],
    warmSteps: opts.warm ?? WARM_STEPS,
    presetWarmSteps: opts.presetWarmSteps ?? (opts.warm !== undefined ? {} : DEFAULT_PRESET_WARM_STEPS),
    windowSteps: opts.window ?? WINDOW_STEPS,
    includeSandboxSmoke: opts.includeSandboxSmoke ?? true,
    includeSiliconSweep: opts.includeSiliconSweep ?? true,
    includeInductorTransient: opts.includeInductorTransient ?? true,
    includeEdgeDensity: opts.includeEdgeDensity ?? true,
    includePsuWaveContract: opts.includePsuWaveContract ?? true,
    includeZeroBiasContract: opts.includeZeroBiasContract ?? true,
    includeL03NeckScaling:
      opts.includeL03NeckScaling ?? (opts.presetIds === undefined),
  };
}

function roundFrames(steps: number): number {
  return Math.ceil(Math.max(0, steps) / STEPS_PER_FRAME) * STEPS_PER_FRAME;
}

function countMultiplesOf40In(lo: number, hi: number): number {
  if (hi < lo) return 0;
  const first = Math.ceil(lo / 40);
  const last = Math.floor(hi / 40);
  return last >= first ? last - first + 1 : 0;
}

export function planContractJobs(opts: CollectLessonContractsOptions = {}): ContractJob[] {
  const cfg = resolveCollectorConfig(opts);
  const jobs: ContractJob[] = [];
  const hasPreset = (id: string): boolean => cfg.selectedPresets.some((p) => p.id === id);

  for (const preset of cfg.selectedPresets) {
    const collectEdges = cfg.includeEdgeDensity && EDGE_DENSITY_PRESET_IDS.has(preset.id);
    const presetWarm = cfg.presetWarmSteps[preset.id] ?? cfg.warmSteps;
    const stepWarmups =
      preset.steps && preset.steps.length > 0
        ? preset.steps.map((s) => s.warmupSteps ?? presetWarm)
        : [presetWarm];
    let estimatedCostSteps = 0;
    for (const stepWarm of stepWarmups) {
      const stepSteps = roundFrames(stepWarm) + roundFrames(cfg.windowSteps);
      estimatedCostSteps += stepSteps;
      if (collectEdges) {
        estimatedCostSteps +=
          EDGE_SNAPSHOT_STEP_WEIGHT * Math.max(1, countMultiplesOf40In(400, Math.min(800, stepSteps)));
      }
    }
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'preset',
        presetId: preset.id,
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
        warmSteps: presetWarm,
        windowSteps: cfg.windowSteps,
        collectEdges,
      });
    }
  }

  if (cfg.includeSandboxSmoke) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: roundFrames(100) + roundFrames(100),
      kind: 'sandboxSmoke',
    });
  }

  if (cfg.includeSiliconSweep && hasPreset('f7-silicon-temperature')) {
    const estimatedCostSteps = roundFrames(cfg.warmSteps) + roundFrames(cfg.windowSteps);
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'siliconSweep',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
        warmSteps: cfg.warmSteps,
        windowSteps: cfg.windowSteps,
      });
    }
  }

  if (cfg.includeInductorTransient && hasPreset('f5-inductor')) {
    const estimatedCostSteps = (75 + 60) * 16;
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'inductorTransient',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includePsuWaveContract && hasPreset('f1-wide-vs-narrow')) {
    const totalWave = PSU_WAVE_WARM_STEPS + PSU_WAVE_WINDOW_STEPS;
    const estimatedCostSteps =
      roundFrames(WARM_STEPS) +
      roundFrames(PSU_WAVE_WARM_STEPS) +
      roundFrames(PSU_WAVE_WINDOW_STEPS) +
      PSU_WAVE_SNAPSHOT_STEP_WEIGHT * (Math.floor(totalWave / 20) + 1);
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'psuWave',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeZeroBiasContract && hasPreset('f2-field-before-flow')) {
    const estimatedCostSteps = roundFrames(cfg.warmSteps) + roundFrames(ZERO_BIAS_WINDOW_STEPS);
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'zeroBias',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
        warmSteps: cfg.warmSteps,
      });
    }
  }

  if (cfg.includeL03NeckScaling && hasPreset('f1-wide-vs-narrow')) {
    const estimatedCostSteps = 2 * (roundFrames(400) + roundFrames(1_400));
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'l03NeckScaling',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  return jobs;
}

export function orderJobsLongestFirst(jobs: readonly ContractJob[]): ContractJob[] {
  return [...jobs].sort((a, b) => b.estimatedCostSteps - a.estimatedCostSteps || a.jobIndex - b.jobIndex);
}

export async function runL03NeckScalingSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  iNarrow: number;
  iWide: number;
  dVNarrow: number;
  dVWide: number;
  gRatio: number;
  iRatio: number;
}> {
  const measure = async (widenNeckTo6: boolean): Promise<{ i: number; dV: number }> => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.scene.seed = seed;
    if (widenNeckTo6) {
      paintRect(session.scene, 32, 23, 52, 29, MaterialCode.Metal);
    }
    session.setSourceVoltage(8.0);
    session.probes.push({
      id: 'v_neck',
      type: 'voltmeter',
      label: 'V_neck',
      ax: 32,
      ay: 26.5,
      bx: 52,
      by: 26.5,
    });
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.syncGpuProbes();
      ctrl.session.running = true;
      const wideIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_wide');
      const vIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_neck');
      const pWide = ctrl.session.probes[wideIdx]!;
      const pV = ctrl.session.probes[vIdx]!;
      for (let f = 0; f < 100; f++) {
        await ctrl.stepFrameSettled();
      }
      let sumI = 0;
      let sumV = 0;
      for (let f = 0; f < 350; f++) {
        const diag = await ctrl.stepFrameSettled();
        sumI += evaluateProbe(pWide, ctrl.state, diag, wideIdx);
        sumV += evaluateProbe(pV, ctrl.state, diag, vIdx);
      }
      return { i: Math.abs(sumI / 350), dV: Math.abs(sumV / 350) };
    } finally {
      if (ctrl.gpuEngine) {
        ctrl.gpuEngine.destroy();
        ctrl.gpuEngine = null;
      }
      resetMaterialsToDefault();
    }
  };

  const narrow = await measure(false);
  const wide = await measure(true);
  return {
    iNarrow: narrow.i,
    iWide: wide.i,
    dVNarrow: narrow.dV,
    dVWide: wide.dV,
    gRatio: (wide.i / wide.dV) / (narrow.i / narrow.dV),
    iRatio: wide.i / narrow.i,
  };
}

export async function runContractJob(
  device: GPUDevice,
  job: ContractJob,
): Promise<ContractJobResult> {
  switch (job.kind) {
    case 'preset': {
      const preset = getExperimentById(job.presetId);
      const windows = await runSingleReplay(
        preset,
        job.seed,
        device,
        undefined,
        job.warmSteps,
        job.windowSteps,
        job.collectEdges,
      );
      return { jobIndex: job.jobIndex, kind: 'preset', windows };
    }
    case 'sandboxSmoke': {
      const sandboxSmokeFinite = await runSandboxSmoke(device);
      return { jobIndex: job.jobIndex, kind: 'sandboxSmoke', sandboxSmokeFinite };
    }
    case 'siliconSweep': {
      const f7Preset = getExperimentById('f7-silicon-temperature');
      const wins = await runSingleReplay(
        f7Preset,
        job.seed,
        device,
        0.65,
        job.warmSteps,
        job.windowSteps,
      );
      const ch = wins[0]?.channels.find((c) => c.label === 'I_silicon');
      return {
        jobIndex: job.jobIndex,
        kind: 'siliconSweep',
        iT065Abs: ch ? Math.abs(ch.raw) : Number.NaN,
      };
    }
    case 'inductorTransient': {
      const res = await runInductorTransientSeed(job.seed, device);
      return {
        jobIndex: job.jobIndex,
        kind: 'inductorTransient',
        ...res,
      };
    }
    case 'psuWave': {
      const summary = await runPsuWaveSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'psuWave', summary };
    }
    case 'zeroBias': {
      const meanI = await runZeroBiasSeed(job.seed, device, job.warmSteps, ZERO_BIAS_WINDOW_STEPS);
      return { jobIndex: job.jobIndex, kind: 'zeroBias', meanI };
    }
    case 'l03NeckScaling': {
      const res = await runL03NeckScalingSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'l03NeckScaling', ...res };
    }
  }
}

export function summarizeLessonContracts(
  results: readonly ContractJobResult[],
  meta: SummarizeLessonContractsMeta,
): LessonContractsArtifact {
  const expectedByIndex = new Map<number, ContractJob>();
  for (const job of meta.jobs) {
    if (expectedByIndex.has(job.jobIndex)) {
      throw new Error(`Duplicate jobIndex ${job.jobIndex} in meta.jobs`);
    }
    expectedByIndex.set(job.jobIndex, job);
  }

  const byJobIndex: Record<number, ContractJobResult> = {};
  let uniqueResultCount = 0;
  for (const result of results) {
    const expected = expectedByIndex.get(result.jobIndex);
    if (!expected) {
      throw new Error(`Unexpected result jobIndex ${result.jobIndex}`);
    }
    if (Object.prototype.hasOwnProperty.call(byJobIndex, result.jobIndex)) {
      throw new Error(`Duplicate result for jobIndex ${result.jobIndex}`);
    }
    if (result.kind !== expected.kind) {
      throw new Error(
        `Mismatched result kind for jobIndex ${result.jobIndex}: expected "${expected.kind}", got "${result.kind}"`,
      );
    }
    byJobIndex[result.jobIndex] = result;
    uniqueResultCount++;
  }

  if (results.length !== meta.jobs.length || uniqueResultCount !== meta.jobs.length) {
    const missing = meta.jobs
      .filter((j) => !Object.prototype.hasOwnProperty.call(byJobIndex, j.jobIndex))
      .map((j) => j.jobIndex);
    throw new Error(
      `Incomplete results for summarizeLessonContracts: expected ${meta.jobs.length}, got ${results.length} (missing jobIndex: ${missing.join(', ')})`,
    );
  }

  const cfg = resolveCollectorConfig(meta.opts);
  let cursor = 0;
  const nextResult = <K extends ContractJob['kind']>(
    expectedKind: K,
    validateJob?: (job: Extract<ContractJob, { kind: K }>) => boolean,
  ): Extract<ContractJobResult, { kind: K }> => {
    const job = meta.jobs[cursor++];
    if (!job || job.kind !== expectedKind) {
      throw new Error(
        `meta.jobs disagrees with meta.opts at position ${cursor - 1}: expected "${expectedKind}", got "${job ? job.kind : 'end'}"`,
      );
    }
    if (validateJob && !validateJob(job as Extract<ContractJob, { kind: K }>)) {
      throw new Error(`meta.jobs metadata disagrees with meta.opts at jobIndex ${job.jobIndex}`);
    }
    return byJobIndex[job.jobIndex] as Extract<ContractJobResult, { kind: K }>;
  };

  const summaryByPresetStep = new Map<string, StepContractSummary>();
  const allStepSummaries: StepContractSummary[] = [];

  for (const preset of cfg.selectedPresets) {
    const plannedSteps = planPresetSteps(preset);
    const gpuWindowsBySeed: StepWindow[][] = [];
    const collectEdgesForPreset = cfg.includeEdgeDensity && EDGE_DENSITY_PRESET_IDS.has(preset.id);
    const presetWarm = cfg.presetWarmSteps[preset.id] ?? cfg.warmSteps;

    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult(
        'preset',
        (j) =>
          j.presetId === preset.id &&
          j.seed === seed &&
          j.seedIndex === k &&
          j.warmSteps === presetWarm &&
          j.windowSteps === cfg.windowSteps &&
          j.collectEdges === collectEdgesForPreset,
      );
      gpuWindowsBySeed.push(res.windows);
    }

    for (let sIdx = 0; sIdx < plannedSteps.length; sIdx++) {
      const planned = plannedSteps[sIdx]!;
      const channels: Record<string, ChannelContractSummary> = {};

      for (const label of planned.probeLabels) {
        const gpuRawSeedMeans: number[] = [];
        const gpuHudSeedMeans: number[] = [];

        for (let k = 0; k < cfg.seeds.length; k++) {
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

      let edgesSummary: EdgeDensityContractSummary | undefined;
      if (collectEdgesForPreset) {
        const stepEdges = cfg.seeds.map((_, k) => gpuWindowsBySeed[k]![sIdx]?.edges);
        if (stepEdges.every((e) => e !== undefined)) {
          const padEdgeSeedMeans = stepEdges.map((e) => e!.padEdge);
          const padInteriorSeedMeans = stepEdges.map((e) => e!.padInterior);
          const padRatioSeedMeans = stepEdges.map((e) => e!.padRatio);
          const wireEdgeSeedMeans = stepEdges.map((e) => e!.wireEdge);
          const wireInteriorSeedMeans = stepEdges.map((e) => e!.wireInterior);
          const wireRatioSeedMeans = stepEdges.map((e) => e!.wireRatio);
          const padEdge = mean(padEdgeSeedMeans);
          const padInterior = mean(padInteriorSeedMeans);
          const wireEdge = mean(wireEdgeSeedMeans);
          const wireInterior = mean(wireInteriorSeedMeans);
          const hasPadInterior = padRatioSeedMeans.some((r) => r !== null) && padInterior > 0;
          const hasWireInterior = wireRatioSeedMeans.some((r) => r !== null) && wireInterior > 0;
          edgesSummary = {
            padEdgeSeedMeans,
            padInteriorSeedMeans,
            padRatioSeedMeans,
            wireEdgeSeedMeans,
            wireInteriorSeedMeans,
            wireRatioSeedMeans,
            padEdge,
            padInterior,
            padRatio: hasPadInterior ? padEdge / padInterior : null,
            wireEdge,
            wireInterior,
            wireRatio: hasWireInterior ? wireEdge / wireInterior : null,
          };
        }
      }

      const stepSummary: StepContractSummary = {
        presetId: preset.id,
        stepIndex: planned.stepIndex,
        sourceVoltage: planned.sourceVoltage,
        channels,
        ...(edgesSummary ? { edges: edgesSummary } : {}),
      };
      summaryByPresetStep.set(`${preset.id}:${planned.stepIndex}`, stepSummary);
      allStepSummaries.push(stepSummary);
    }
  }

  const sandboxSmokeFinite = cfg.includeSandboxSmoke
    ? nextResult('sandboxSmoke').sandboxSmokeFinite
    : false;

  const hasPreset = (id: string): boolean => cfg.selectedPresets.some((p) => p.id === id);

  let siliconTempSweep: SiliconTempSweepSummary | null = null;
  if (cfg.includeSiliconSweep && hasPreset('f7-silicon-temperature')) {
    const f7T025Summary = summaryByPresetStep.get('f7-silicon-temperature:-1')!;
    const iT025SeedMeans = f7T025Summary.channels['I_silicon']!.gpuRawSeedMeans.map((v) =>
      Math.abs(v),
    );
    const iT065SeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult(
        'siliconSweep',
        (j) =>
          j.seed === seed &&
          j.seedIndex === k &&
          j.warmSteps === cfg.warmSteps &&
          j.windowSteps === cfg.windowSteps,
      );
      iT065SeedMeans.push(res.iT065Abs);
    }
    siliconTempSweep = {
      iT025SeedMeans,
      iT065SeedMeans,
      iT025Mean: mean(iT025SeedMeans),
      iT065Mean: mean(iT065SeedMeans),
    };
  }

  let inductorTransient: InductorTransientSummary | null = null;
  if (cfg.includeInductorTransient && hasPreset('f5-inductor')) {
    const steadyClosedISeedMeans: number[] = [];
    const steadyClosedVSwitchSeedMeans: number[] = [];
    const openTailISeedMeans: number[] = [];
    const phiClosedSeedMeans: number[] = [];
    const phiOpenSeedMeans: number[] = [];
    const maxOpenVSwitchSeedMeans: number[] = [];
    const maxKickVCoilSeedMeans: number[] = [];
    const minSignedVCoilSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('inductorTransient', (j) => j.seed === seed && j.seedIndex === k);
      steadyClosedISeedMeans.push(res.steadyClosedI);
      steadyClosedVSwitchSeedMeans.push(res.steadyClosedVSwitch);
      openTailISeedMeans.push(res.openTailI);
      phiClosedSeedMeans.push(res.phiClosed);
      phiOpenSeedMeans.push(res.phiOpen);
      maxOpenVSwitchSeedMeans.push(res.maxOpenVSwitch);
      maxKickVCoilSeedMeans.push(res.maxKickVCoil);
      minSignedVCoilSeedMeans.push(res.minSignedVCoil);
    }
    inductorTransient = {
      steadyClosedISeedMeans,
      steadyClosedVSwitchSeedMeans,
      openTailISeedMeans,
      phiClosedSeedMeans,
      phiOpenSeedMeans,
      maxOpenVSwitchSeedMeans,
      maxKickVCoilSeedMeans,
      minSignedVCoilSeedMeans,
      steadyClosedIMean: mean(steadyClosedISeedMeans),
      steadyClosedVSwitchMean: mean(steadyClosedVSwitchSeedMeans),
      openTailIMean: mean(openTailISeedMeans),
      phiClosedMean: mean(phiClosedSeedMeans),
      phiOpenMean: mean(phiOpenSeedMeans),
      maxOpenVSwitchMean: mean(maxOpenVSwitchSeedMeans),
      maxKickVCoilMean: mean(maxKickVCoilSeedMeans),
      minSignedVCoilMean: mean(minSignedVCoilSeedMeans),
    };
  }

  let psuWaveContract: PsuWaveContractSummary | null = null;
  if (cfg.includePsuWaveContract && hasPreset('f1-wide-vs-narrow')) {
    const waveSeeds: PsuWaveSeedSummary[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('psuWave', (j) => j.seed === seed && j.seedIndex === k);
      waveSeeds.push(res.summary);
    }
    psuWaveContract = {
      presetId: 'f1-wide-vs-narrow',
      stepIndex: 1,
      totalSteps: PSU_WAVE_WARM_STEPS + PSU_WAVE_WINDOW_STEPS,
      seeds: waveSeeds,
    };
  }

  let zeroBiasContract: ZeroBiasContractSummary | null = null;
  if (cfg.includeZeroBiasContract && hasPreset('f2-field-before-flow')) {
    const seedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult(
        'zeroBias',
        (j) => j.seed === seed && j.seedIndex === k && j.warmSteps === cfg.warmSteps,
      );
      seedMeans.push(res.meanI);
    }
    zeroBiasContract = {
      presetId: 'f2-field-before-flow',
      stepIndex: 0,
      warmSteps: cfg.warmSteps,
      windowSteps: ZERO_BIAS_WINDOW_STEPS,
      seedMeans,
      mean: mean(seedMeans),
      sd: sampleSd(seedMeans),
    };
  }

  let l03NeckScaling: L03NeckScalingContractSummary | null = null;
  if (cfg.includeL03NeckScaling && hasPreset('f1-wide-vs-narrow')) {
    const iNarrowSeedMeans: number[] = [];
    const iWideSeedMeans: number[] = [];
    const dVNarrowSeedMeans: number[] = [];
    const dVWideSeedMeans: number[] = [];
    const gRatioSeedMeans: number[] = [];
    const iRatioSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l03NeckScaling', (j) => j.seed === seed && j.seedIndex === k);
      iNarrowSeedMeans.push(res.iNarrow);
      iWideSeedMeans.push(res.iWide);
      dVNarrowSeedMeans.push(res.dVNarrow);
      dVWideSeedMeans.push(res.dVWide);
      gRatioSeedMeans.push(res.gRatio);
      iRatioSeedMeans.push(res.iRatio);
    }
    l03NeckScaling = {
      presetId: 'f1-wide-vs-narrow',
      stepIndex: 1,
      warmSteps: 400,
      windowSteps: 1_400,
      iNarrowSeedMeans,
      iWideSeedMeans,
      dVNarrowSeedMeans,
      dVWideSeedMeans,
      gRatioSeedMeans,
      iRatioSeedMeans,
      gRatioMean: mean(gRatioSeedMeans),
      iRatioMean: mean(iRatioSeedMeans),
    };
  }

  if (cursor !== meta.jobs.length) {
    throw new Error(
      `meta.jobs disagrees with meta.opts: consumed ${cursor} of ${meta.jobs.length} jobs`,
    );
  }

  return {
    generatedAt: meta.generatedAt ?? new Date().toISOString(),
    adapter: meta.adapter,
    adapterInfo: meta.adapterInfo,
    seeds: cfg.seeds,
    warmSteps: cfg.warmSteps,
    windowSteps: cfg.windowSteps,
    sandboxSmokeFinite,
    steps: allStepSummaries,
    siliconTempSweep,
    inductorTransient,
    psuWaveContract,
    zeroBiasContract,
    l03NeckScaling,
  };
}

export async function collectLessonContracts(
  device: GPUDevice,
  opts: CollectLessonContractsOptions = {},
): Promise<LessonContractsArtifact> {
  const jobs = planContractJobs(opts);
  const results: ContractJobResult[] = [];
  for (const job of jobs) {
    results.push(await runContractJob(device, job));
  }
  return summarizeLessonContracts(results, {
    jobs,
    opts,
    adapter: getAdapterString(device, opts.adapterInfo),
    adapterInfo: getAdapterInfo(device, opts.adapterInfo),
  });
}
