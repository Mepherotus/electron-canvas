/**
 * @module tests/long/helpers/lessonContractsCollect.ts — Browser-safe GPU replay collector for `tests/long/lesson-contracts.test.ts` and `tests/gpu/lesson-contracts-collect.test.ts`.
 * @scope Owns `SEEDS`, `WARM_STEPS`, `WINDOW_STEPS`, `BOUNDED_VOLTMETER_LABELS`, `ChannelContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `LessonContractsArtifact`, `PlannedStep`, `CollectLessonContractsOptions`, `mean`, `sampleSd`, `planPresetSteps`, `runSingleReplay`, `runSandboxSmoke`, `runInductorTransientSeed`, and `collectLessonContracts`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, `webgpu`, or `tests/gpu/helpers/device.ts`, and must never reference `process`.
 * @invariants
 * - THE collector SHALL replay every requested preset across every requested seed using `warm` warmup steps and `window` averaging steps through `SimulationController` and `replayLessonSteps`.
 * - THE collector SHALL run the `f7-silicon-temperature` sweep and `f5-inductor` open-switch transient only when their boolean options are enabled and their preset is in `presetIds`, setting the corresponding artifact field to `null` otherwise.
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

export const SEEDS = [1, 2, 3] as const;
export const WARM_STEPS = 400;
export const WINDOW_STEPS = 600;
export const BOUNDED_VOLTMETER_LABELS = new Set(['V_bar', 'V_wire', 'V_cap', 'V_diode']);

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
  adapterInfo: AdapterInfoSummary;
  seeds: readonly number[];
  warmSteps: number;
  windowSteps: number;
  sandboxSmokeFinite: boolean;
  steps: StepContractSummary[];
  siliconTempSweep: SiliconTempSweepSummary | null;
  inductorTransient: InductorTransientSummary | null;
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

  const summaryByPresetStep = new Map<string, StepContractSummary>();
  const allStepSummaries: StepContractSummary[] = [];

  for (const preset of selectedPresets) {
    const plannedSteps = planPresetSteps(preset);
    const gpuWindowsBySeed: StepWindow[][] = [];

    for (const seed of seeds) {
      gpuWindowsBySeed.push(
        await runSingleReplay(preset, seed, device, undefined, warmSteps, windowSteps),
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
  };
}
