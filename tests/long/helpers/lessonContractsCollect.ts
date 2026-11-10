/**
 * @module tests/long/helpers/lessonContractsCollect.ts — Browser-safe GPU replay collector for `tests/long/lesson-contracts.test.ts` and `tests/gpu/lesson-contracts-collect.test.ts`.
 * @scope Owns `SEEDS`, `WARM_STEPS`, `WINDOW_STEPS`, `ZERO_BIAS_WINDOW_STEPS`, `PSU_WAVE_WARM_STEPS`, `PSU_WAVE_WINDOW_STEPS`, `BOUNDED_VOLTMETER_LABELS`, `EDGE_DENSITY_PRESET_IDS`, `ChannelContractSummary`, `EdgeDensityContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `PsuWaveBlockSummary`, `PsuWaveSeedSummary`, `PsuWaveContractSummary`, `ZeroBiasContractSummary`, `LessonContractsArtifact`, `PlannedStep`, `CollectLessonContractsOptions`, `mean`, `sampleSd`, `sampleFano`, `planPresetSteps`, `runSingleReplay`, `runSandboxSmoke`, `runInductorTransientSeed`, `runPsuWaveSeed`, `runZeroBiasSeed`, and `collectLessonContracts`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, `webgpu`, or `tests/gpu/helpers/device.ts`, and must never reference `process`.
 * @invariants
 * - THE collector SHALL replay every requested preset across every requested seed using `warm` warmup steps and `window` averaging steps through `SimulationController` and `replayLessonSteps`, collecting `edges` on Tier 2 presets (`f2-field-before-flow`, `f1-wide-vs-narrow`, `f4-capacitor`) when `includeEdgeDensity` is enabled.
 * - THE collector SHALL run the `f7-silicon-temperature` sweep, `f5-inductor` open-switch transient, `f1-wide-vs-narrow` Step 1 6,000-step PSU wave trace (`psuWaveContract`), and `f2-field-before-flow` Step 0 34,649-step zero-bias replay (`zeroBiasContract`) only when their boolean options are enabled and their preset is in `presetIds`, setting the corresponding artifact field to `null` otherwise.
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
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
} from '../../../src/ui/experiments.js';
import { evaluateProbe, type Probe } from '../../../src/ui/probes.js';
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
export const WINDOW_STEPS = 600;
export const ZERO_BIAS_WINDOW_STEPS = 34_649;
export const PSU_WAVE_WARM_STEPS = 1_000;
export const PSU_WAVE_WINDOW_STEPS = 5_000;
export const BOUNDED_VOLTMETER_LABELS = new Set(['V_bar', 'V_wire', 'V_cap', 'V_diode']);
export const EDGE_DENSITY_PRESET_IDS = new Set([
  'f2-field-before-flow',
  'f1-wide-vs-narrow',
  'f4-capacitor',
]);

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
  window?: number;
  includeSiliconSweep?: boolean;
  includeInductorTransient?: boolean;
  includeSandboxSmoke?: boolean;
  includeEdgeDensity?: boolean;
  includePsuWaveContract?: boolean;
  includeZeroBiasContract?: boolean;
  adapterInfo?: Partial<AdapterInfoSummary>;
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

export async function collectLessonContracts(
  device: GPUDevice,
  opts: CollectLessonContractsOptions = {},
): Promise<LessonContractsArtifact> {
  const defaultPresets = STAGE1_EXPERIMENTS.filter((p) => p.id !== 'sandbox-editor');
  const selectedPresets: ExperimentPreset[] = opts.presetIds
    ? opts.presetIds.map((id) => getExperimentById(id))
    : defaultPresets;
  const seeds: readonly number[] = opts.seeds ?? SEEDS;
  const warmSteps = opts.warm ?? WARM_STEPS;
  const windowSteps = opts.window ?? WINDOW_STEPS;
  const includeSandboxSmoke = opts.includeSandboxSmoke ?? true;
  const includeSiliconSweep = opts.includeSiliconSweep ?? true;
  const includeInductorTransient = opts.includeInductorTransient ?? true;
  const includeEdgeDensity = opts.includeEdgeDensity ?? true;
  const includePsuWaveContract = opts.includePsuWaveContract ?? true;
  const includeZeroBiasContract = opts.includeZeroBiasContract ?? true;

  const summaryByPresetStep = new Map<string, StepContractSummary>();
  const allStepSummaries: StepContractSummary[] = [];

  for (const preset of selectedPresets) {
    const plannedSteps = planPresetSteps(preset);
    const gpuWindowsBySeed: StepWindow[][] = [];
    const collectEdgesForPreset = includeEdgeDensity && EDGE_DENSITY_PRESET_IDS.has(preset.id);

    for (const seed of seeds) {
      gpuWindowsBySeed.push(
        await runSingleReplay(
          preset,
          seed,
          device,
          undefined,
          warmSteps,
          windowSteps,
          collectEdgesForPreset,
        ),
      );
    }

    for (let sIdx = 0; sIdx < plannedSteps.length; sIdx++) {
      const planned = plannedSteps[sIdx]!;
      const channels: Record<string, ChannelContractSummary> = {};

      for (const label of planned.probeLabels) {
        const gpuRawSeedMeans: number[] = [];
        const gpuHudSeedMeans: number[] = [];

        for (let k = 0; k < seeds.length; k++) {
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
        const stepEdges = seeds.map((_, k) => gpuWindowsBySeed[k]![sIdx]?.edges);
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

  const sandboxSmokeFinite = includeSandboxSmoke ? await runSandboxSmoke(device) : false;

  let siliconTempSweep: SiliconTempSweepSummary | null = null;
  if (includeSiliconSweep && selectedPresets.some((p) => p.id === 'f7-silicon-temperature')) {
    const f7Preset = getExperimentById('f7-silicon-temperature');
    const f7T025Summary = summaryByPresetStep.get('f7-silicon-temperature:-1')!;
    const iT025SeedMeans = f7T025Summary.channels['I_silicon']!.gpuRawSeedMeans.map((v) =>
      Math.abs(v),
    );
    const iT065SeedMeans: number[] = [];
    for (const seed of seeds) {
      const wins = await runSingleReplay(f7Preset, seed, device, 0.65, warmSteps, windowSteps);
      const ch = wins[0]?.channels.find((c) => c.label === 'I_silicon');
      iT065SeedMeans.push(ch ? Math.abs(ch.raw) : Number.NaN);
    }
    siliconTempSweep = {
      iT025SeedMeans,
      iT065SeedMeans,
      iT025Mean: mean(iT025SeedMeans),
      iT065Mean: mean(iT065SeedMeans),
    };
  }

  let inductorTransient: InductorTransientSummary | null = null;
  if (includeInductorTransient && selectedPresets.some((p) => p.id === 'f5-inductor')) {
    const steadyClosedISeedMeans: number[] = [];
    const steadyClosedVSwitchSeedMeans: number[] = [];
    const maxOpenVSwitchSeedMeans: number[] = [];
    const maxKickVCoilSeedMeans: number[] = [];
    for (const seed of seeds) {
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
  }

  let psuWaveContract: PsuWaveContractSummary | null = null;
  if (includePsuWaveContract && selectedPresets.some((p) => p.id === 'f1-wide-vs-narrow')) {
    const waveSeeds: PsuWaveSeedSummary[] = [];
    for (const seed of seeds) {
      waveSeeds.push(await runPsuWaveSeed(seed, device));
    }
    psuWaveContract = {
      presetId: 'f1-wide-vs-narrow',
      stepIndex: 1,
      totalSteps: PSU_WAVE_WARM_STEPS + PSU_WAVE_WINDOW_STEPS,
      seeds: waveSeeds,
    };
  }

  let zeroBiasContract: ZeroBiasContractSummary | null = null;
  if (includeZeroBiasContract && selectedPresets.some((p) => p.id === 'f2-field-before-flow')) {
    const seedMeans: number[] = [];
    for (const seed of seeds) {
      seedMeans.push(await runZeroBiasSeed(seed, device, warmSteps, ZERO_BIAS_WINDOW_STEPS));
    }
    zeroBiasContract = {
      presetId: 'f2-field-before-flow',
      stepIndex: 0,
      warmSteps,
      windowSteps: ZERO_BIAS_WINDOW_STEPS,
      seedMeans,
      mean: mean(seedMeans),
      sd: sampleSd(seedMeans),
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    adapter: getAdapterString(device, opts.adapterInfo),
    adapterInfo: getAdapterInfo(device, opts.adapterInfo),
    seeds,
    warmSteps,
    windowSteps,
    sandboxSmokeFinite,
    steps: allStepSummaries,
    siliconTempSweep,
    inductorTransient,
    psuWaveContract,
    zeroBiasContract,
  };
}
