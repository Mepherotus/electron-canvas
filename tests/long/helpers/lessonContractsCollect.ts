/**
 * @module tests/long/helpers/lessonContractsCollect.ts — Browser-safe atomic GPU replay collector and pure summarizer for `tests/long/lesson-contracts.test.ts` and `tests/gpu/lesson-contracts-collect.test.ts`.
 * @scope Owns `SEEDS`, `WARM_STEPS`, `L02_INDUCTIVE_WARM_STEPS`, `DEFAULT_PRESET_WARM_STEPS`, `WINDOW_STEPS`, `ZERO_BIAS_WINDOW_STEPS`, `PSU_WAVE_WARM_STEPS`, `PSU_WAVE_WINDOW_STEPS`, `STEPS_PER_FRAME`, `PSU_WAVE_SNAPSHOT_STEP_WEIGHT`, `EDGE_SNAPSHOT_STEP_WEIGHT`, `BOUNDED_VOLTMETER_LABELS`, `EDGE_DENSITY_PRESET_IDS`, `L05_CORE_BOX`, `L04_DC_STEP1_WARM_STEPS`, `L04_DC_STEP1_WINDOW_STEPS`, `L04_DC_STEPS_PER_FRAME`, `L04_AC_STEP3_WARM_FRAMES`, `L04_AC_STEP3_WINDOW_FRAMES`, `L04_AC_STEPS_PER_FRAME`, `L04_MID_AMMETER`, `L04_DC_MATRIX_CONDITIONS`, `RC_AC_WARM_STEPS`, `RC_AC_LOW_FREQ_WINDOW_STEPS`, `RC_AC_HIGH_FREQ_WINDOW_STEPS`, `RC_AC_LOW_FREQ_STEPS_PER_FRAME`, `RC_AC_HIGH_FREQ_STEPS_PER_FRAME`, `RC_DC_STEPS_PER_FRAME`, `RC_DC_WARM_FRAMES`, `RC_DC_BLOCK_FRAMES`, `RC_DC_BLOCK_STEPS`, `RC_DC_COST_STEPS`, `RC_TAU63_TARGET`, `RC_FEASIBILITY_OPTIONS`, `MOSFET_70X40_OPTIONS`, `TIER1_ZERO_BIAS_SCENE_IDS`, `CANONICAL_BILATERAL_WORLD`, `ChannelContractSummary`, `EdgeDensityContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `PsuWaveBlockSummary`, `PsuWaveSeedSummary`, `PsuWaveContractSummary`, `ZeroBiasContractSummary`, `L03NeckScalingContractSummary`, `L04DcConditionSummary`, `L04MatrixConditionSummary`, `L04AcStep3Summary`, `L04MatrixSummary`, `RcAcSummary`, `RcDcSummary`, `RcFeasibilitySummary`, `Tier1ZeroBiasEquilibriumSummary`, `Tier1BilateralOhmicSummary`, `L07ExtrinsicDopingSummary`, `L08SteadyDcSummary`, `F3EnergyThroughFieldSummary`, `L02PoyntingSmoothnessSummary`, `L07StoryboardGaussSummary`, `L12StoryboardContractSummary`, `L13StoryboardContractSummary`, `Tier1BondsV14JobSummary`, `Tier1BondsF4Summary`, `Tier1BondsF7Summary`, `Tier1RelationsF1Summary`, `Tier1RelationsF2Summary`, `Tier1RelationsF3Summary`, `SessionF2Polarity20VSummary`, `Tier1ConservationF63Summary`, `L10MosfetSummary`, `Mosfet70x40WindowSummary`, `Mosfet70x40Summary`, `MetalTempSweepSummary`, `LessonContractsArtifact`, `PlannedStep`, `CollectLessonContractsOptions`, `ContractJob`, `ContractJobResult`, `SummarizeLessonContractsMeta`, `mean`, `sampleSd`, `sampleFano`, `meanRhoSites`, `planPresetSteps`, `planContractJobs`, `orderJobsLongestFirst`, `advanceDcSteps`, `countActiveInsulatorSlots`, `runSingleReplay`, `runSandboxSmoke`, `runInductorTransientSeed`, `runPsuWaveSeed`, `runZeroBiasSeed`, `runL04DcCondition`, `runL04AcStep3`, `buildMosfet70x40Planar8IonScene`, `runRcAcJob`, `runRcDcJob`, `stepDrained`, `runContractJob`, `summarizeLessonContracts`, and `collectLessonContracts`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, the `webgpu` package, or `tests/gpu/helpers/device.ts`, and must never reference `process`.
 * @invariants
 * - THE collector SHALL decompose every requested preset replay and optional sweep into deterministic atomic `(task, seed)` `ContractJob` entries via `planContractJobs` (126 default jobs, including the 13 relocated RTX job kinds `f3EnergyThroughField`, `l02PoyntingSmoothness`, `l07StoryboardGauss`, `l12StoryboardContract`, `l13StoryboardContract`, `tier1BondsV14`, `tier1BondsF4`, `tier1BondsF7`, `tier1RelationsF1`, `tier1RelationsF2`, `tier1RelationsF3`, `sessionF2Polarity20V`, `tier1ConservationF63` defaulting to `opts.presetIds === undefined` and explicitly disabled in `RC_FEASIBILITY_OPTIONS`, `L04_MATRIX_OPTIONS`, and `gpuOpts`; with `siliconTempSweep` derived from `f7-silicon-temperature` preset step 0/2 windows instead of standalone jobs), sort non-mutating copies via `orderJobsLongestFirst`, execute individual jobs sequentially on a `GPUDevice` via `runContractJob` with `resetMaterialsToDefault()` cleanup, and aggregate `ContractJobResult` entries in canonical preset/step/seed order via pure `summarizeLessonContracts`.
 * - THE collector SHALL bound voltmeter labels `V_bar`, `V_wire`, `V_cap`, `V_diode`, `V_silicon`, `V_in`, and `V_out` under the `1.15x` source-voltage rule, and export `countActiveInsulatorSlots(ctrl, snap)` returning `{ totalSlots, freedSlots }` over active `Insulator` bond slots with `l04FreedSlotCount` delegating to it.
 * - THE collector SHALL replay every requested preset across every requested seed using per-preset `presetWarmSteps[preset.id] ?? warm` warmup steps (`DEFAULT_PRESET_WARM_STEPS` setting `f2-field-before-flow` to `L02_INDUCTIVE_WARM_STEPS = 800` and `f7b-extrinsic-doping` to `800` when `opts.warm` is omitted) and `window` averaging steps through `SimulationController` and `replayLessonSteps`, collecting `edges` on Tier 2 presets (`f2-field-before-flow`, `f1-wide-vs-narrow`, `f4-capacitor`) when `includeEdgeDensity` is enabled.
 * - THE collector SHALL plan and emit non-`null` `siliconTempSweep` (derived from `f7-silicon-temperature:0`/`:2` `I_silicon` windows), `inductorTransient`, `psuWaveContract`, `zeroBiasContract`, and `l03NeckScaling` summaries only when their boolean options are enabled and their preset is in `presetIds` (even for empty `seeds`), setting the corresponding artifact field to `null` otherwise; `meanRhoSites` SHALL integrate a full-bar `rho` node region with a cell-aligned trapezoidal weight sum (`wSum = 364` on `13x7` at `dx = 0.5`).
 * - WHEN `runInductorTransientSeed` runs `f5-inductor` at `stepsPerFrame = 16`, THE collector SHALL step `75` closed frames then `60` open frames, reducing signed 15-frame window means (`steadyClosedI`, `steadyClosedVSwitch`, `openTailI`), `L05_CORE_BOX` flux magnitudes (`phiClosed`, `phiOpen`), and `minSignedVCoil` over the open frames.
 * - WHEN `includeL03NeckScaling` is omitted, THE collector SHALL enable it exactly when `presetIds` is omitted, planning `3` paired `kind: 'l03NeckScaling'` jobs (`2 * (400 + 1,400) = 3,600` estimated steps each) after the `zeroBias` jobs.
 * - THE collector SHALL run the `f4-capacitor` `L04` DC condition gate (`stepIndex: 1`, `+4 V`) on `3` seeds through `runL04DcCondition` (`3,200` warm + `12,800` window steps at `stepsPerFrame = 16`, contiguous half-window exact cumulative-counter current `iInExact`, bound-subtracted mid-gap conduction crossing `condCrossPerStep`, `sagPct`, and active-`Insulator` `freedSlots`) when `includeL04DcStep1` is enabled, run the `18`-condition `L04` DC matrix (`+4/-4/+10/-10/+10 at T = 0.50/ +25 V`) when `includeL04Matrix` is enabled, and emit the `3` `stepIndex: 3` anti-phase AC jobs (`V_peak = 8 V`, `f = 0.05`, `200` warm + `400` window frames at `stepsPerFrame = 4` = `2,400` steps = `1 + 2` exact cycles) once whenever `includeL04Matrix` is enabled or `includeL04AcStep3` is enabled for `f4-capacitor` (defaulting to `opts.presetIds === undefined`), consuming `l04DcMatrix` results before `l04AcStep3` in `summarizeLessonContracts` and populating both `artifact.l04AcStep3` and `artifact.l04Matrix.acStep3`.
 * - WHEN `advanceDcSteps` runs an unsampled DC warmup, THE collector SHALL step the active engine in chunks, advance `advanceClock` and `simTime` bookkeeping, and await `onSubmittedWorkDone` after every chunk.
 * - WHEN any relocated `PERF-1` job advances multi-step loops on Dawn, THE collector SHALL use `stepDrained` or `advanceDcSteps` in `<= 100`-step drained chunks and await `onSubmittedWorkDone` after each chunk.
 * - WHEN `l08SteadyDc` measures `f8-pn-diode`, THE collector SHALL keep `1,600`-step DC warmup + `1,000`-step window means and additionally record per-seed `fwdFreeInVacuum`, `revFreeInVacuum`, `fwdNetCrossings`, and `revNetCrossings` for the 3-seed `Decision 1A` contract.
 * - WHEN `tier1BondsV14` measures MADM on seeds `1..3`, THE collector SHALL keep `0..2,000`-step closed-box conservation, then measure the equilibrium current over `8,000` post-warmup steps with cross-face bound polarization subtracted via `madmCrossFaceBoundPolarization`.
 * - WHEN the bilateral Ohmic, `L07`, `L08` and `L10` jobs run, THE collector SHALL use explicit canonical regimes, batched DC warmups, host-nucleus-rest-site material classification, and 3-seed ensemble means for their contract thresholds.
 * - WHEN `includeRcFeasibility` is enabled, THE collector SHALL append exactly `12` `rcAc` jobs (2 scenes x 2 frequencies x 3 seeds, `estimatedCostSteps` `17,600` at `f <= 0.01` and `4,800` otherwise) and `6` `rcDc` jobs (2 scenes x 3 seeds, `estimatedCostSteps` `16,000`) last, run them through the locked `rcFilterScenes` builders under `DEFAULT_WORLD`, compute single-tone DFT fundamental amplitudes/gains plus `Vpp_raw`, `40`-instant LP `f = 0.005` `snap.phi` gauge relative difference, DC `tau63`/`fc`/`V_out(DC)`/`sagPct`/`iInExact`/`condCrossPerStep`/`freedSlots`, and expose the aggregate as `rcFeasibility` (`null` when disabled).
 * - WHEN `includeMosfet70x40` is enabled (default `false`), THE collector SHALL append exactly `3` `mosfet70x40Steady` jobs (`estimatedCostSteps` `5_600`, `1_600` warm + `1_200` window steps at `0.0 V` and `+7.0 V` from fresh neutral starts) and `3` `mosfet70x40Sequential` jobs (`estimatedCostSteps` `8_800`, `1_600` warm + `600` window steps per step at `0.0, +2.0, +7.0, +7.0 V` on one controller) across seeds `1..3` last, keeping default `planContractJobs()` at `126` jobs and `RC_FEASIBILITY_OPTIONS` at `18` jobs, and expose `mosfet70x40` (`null` when disabled).
 * - WHEN a `mosfet70x40` job measures a window, THE collector SHALL replay `buildMosfet70x40Planar8IonScene` (`70x40`, `CANONICAL_LESSON_WORLD`, `DEFAULT_MATERIALS`, `V_DS = +6.0 V`) through `SimulationSession`/`SimulationController` (`stepsPerFrame = 4`) with `V_channel (26, 24) -> (44, 24)`, `V_gs (10, 21) -> (35, 28.5)`, `I_DS` (`i-ds`, `(51, 25) -> (51, 21)`), `iCh` (`ch-35`, `(35, 23) -> (35, 25)`), and mid-oxide counters `ox-lo` at `y = 25.125` and `ox-hi` at `y = 26.9375`, sampling `channelFreeMean` over `startSnap` plus `(f + 1) % 25 === 0` snapshots and taking `Math.max` of `freeOx`, `freedOx`, and `semiInOxOrGate` over start, mid-window, and end snapshots.
 * - THE collector SHALL align bound-carrier companion indicators with the DEBT-18 half-plane partition: `insulatorHostedCount` keeps `y >= 7.125`, `l04BoundRightCount` keeps `x > 35`, `rcHpBoundRightCount` keeps `x > 48`, and the `mosfet70x40` oxide counters keep `y >= 25.125` and `y >= 26.9375`.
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
import { applyPatchMaterials } from '../../../src/sim/morph.js';
import {
  MaterialCode,
  computeMaxFreeDensity,
  createScene,
  paintRect,
  siteMaterial,
  type Scene,
} from '../../../src/sim/scene.js';
import { ElectronBoundState } from '../../../src/sim/particles.js';
import { CrossingCounter } from '../../../src/sim/diagnostics.js';
import { gaussError } from '../../../src/sim/poisson.js';
import { buildElectrodeDriveData } from '../../../src/sim/psu.js';
import {
  CANONICAL_LESSON_WORLD,
  DEFAULT_WORLD,
  checkStability,
  resolveWorldSettings,
  type WorldSettings,
} from '../../../src/sim/world.js';
import { advanceClock, buildSimState, type SimState } from '../../../src/sim/simState.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
} from '../../../src/ui/experiments.js';
import { evaluateProbe, type Probe } from '../../../src/ui/probes.js';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotMomentum,
  snapshotTotalCharge,
  subBoxEnergyAndBathPower,
  yeeSubBoxInwardPoyntingPower,
  yeeSubBoxMagneticFlux,
  type YeeSubBox,
} from '../../../src/webgpu/evaluators.js';
import { WebGPUEngine } from '../../../src/webgpu/engine.js';
import {
  hasActiveAcElectrode,
  unpackElectrons,
  unpackNuclei,
  type ElectronArrays,
  type NucleusArrays,
} from '../../../src/webgpu/layout.js';
import { SimulationController, SimulationSession } from '../../../src/ui/sessionController.js';
import {
  buildRcHighPassScene,
  buildRcLowPassScene,
  RC_AC_FREQUENCIES,
  RC_AC_PEAK_VOLTAGE,
  RC_DC_VOLTAGE,
  RC_SCENE_IDS,
  type RcDriveSpec,
  type RcSceneBuild,
  type RcSceneId,
} from './rcFilterScenes.js';
import {
  closedBoxScene,
  makeTier1BondsF4Scene,
  makeTier1BondsF7Scene,
  makeTier1BondsScene,
  resistiveLoopScene,
  uniformStripScene,
  type Tier1BondsGeometry,
} from './tier1Scenes.js';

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

/** Builds the locked `G0_planar_8ion` 70x40 N-MOSFET scene (`V_DS = +6.0 V`). */
export function buildMosfet70x40Planar8IonScene(seed: number, vDs = 6.0): Scene {
  const scene = createScene(70, 40, seed);
  paintRect(scene, 24, 19, 30, 21, MaterialCode.Vacuum);
  paintRect(scene, 40, 19, 46, 21, MaterialCode.Vacuum);
  paintRect(scene, 6, 17, 14, 25, MaterialCode.ContactMinus);
  paintRect(scene, 14, 17, 24, 25, MaterialCode.Metal);
  paintRect(scene, 24, 17, 35, 19, MaterialCode.Metal);
  paintRect(scene, 30, 19, 40, 23, MaterialCode.Silicon);
  for (const j of [19, 21]) {
    for (const i of [31, 34, 37, 39]) {
      scene.materials[j * scene.width + i] = MaterialCode.Acceptor;
    }
  }
  paintRect(scene, 24, 21, 30, 25, MaterialCode.Donor);
  paintRect(scene, 40, 21, 46, 25, MaterialCode.Donor);
  paintRect(scene, 30, 23, 40, 25, MaterialCode.Silicon);
  paintRect(scene, 46, 21, 56, 25, MaterialCode.Metal);
  paintRect(scene, 56, 17, 64, 25, MaterialCode.ContactPlus);
  paintRect(scene, 28, 25, 42, 27, MaterialCode.Insulator);
  paintRect(scene, 29, 27, 41, 30, MaterialCode.ContactPlus);
  scene.source = { voltage: vDs, on: true };
  return scene;
}

const MOSFET_70X40_PROBES: readonly Probe[] = [
  { id: 'v-channel', type: 'voltmeter', label: 'V_channel', ax: 26, ay: 24, bx: 44, by: 24 },
  { id: 'v-gs', type: 'voltmeter', label: 'V_gs', ax: 10, ay: 21, bx: 35, by: 28.5 },
  { id: 'i-ds', type: 'ammeter', label: 'I_DS', x0: 51, y0: 25, x1: 51, y1: 21 },
  { id: 'ch-35', type: 'ammeter', label: 'I_ch', x0: 35, y0: 23, x1: 35, y1: 25 },
  { id: 'ox-lo', type: 'ammeter', label: 'I_G_lo', x0: 0, y0: 25.125, x1: 70, y1: 25.125 },
  { id: 'ox-hi', type: 'ammeter', label: 'I_G_hi', x0: 0, y0: 26.9375, x1: 70, y1: 26.9375 },
];
export const WARM_STEPS = 400;
export const L02_INDUCTIVE_WARM_STEPS = 800;
export const DEFAULT_PRESET_WARM_STEPS: Readonly<Record<string, number>> = {
  'f2-field-before-flow': L02_INDUCTIVE_WARM_STEPS,
  'f4-capacitor': L02_INDUCTIVE_WARM_STEPS,
  'f7b-extrinsic-doping': 800,
  'f8-pn-diode': 1_600,
};
export const WINDOW_STEPS = 600;
export const ZERO_BIAS_WINDOW_STEPS = 34_649;
export const PSU_WAVE_WARM_STEPS = 1_000;
export const PSU_WAVE_WINDOW_STEPS = 5_000;
export const STEPS_PER_FRAME = 4;
export const PSU_WAVE_SNAPSHOT_STEP_WEIGHT = 25;
export const EDGE_SNAPSHOT_STEP_WEIGHT = 25;
export const BOUNDED_VOLTMETER_LABELS = new Set([
  'V_bar',
  'V_wire',
  'V_cap',
  'V_diode',
  'V_silicon',
  'V_in',
  'V_out',
]);
export const EDGE_DENSITY_PRESET_IDS = new Set([
  'f2-field-before-flow',
  'f1-wide-vs-narrow',
  'f4-capacitor',
]);

/** Tier 1 zero-bias equilibrium scene ids, in planner order. */
export const TIER1_ZERO_BIAS_SCENE_IDS = ['metal-silicon', 'madm', 'np', 'metal'] as const;

/** Tier 1 jobs pin a deterministic undamped canonical-temperature world. */
const TIER1_WORLD: Partial<WorldSettings> = {
  dt: 0.025,
  surroundingsTemperature: 0.25,
  heatExchangeRate: 0,
  dampedWall: true,
};

/** Tier 1 bilateral Ohmic jobs pin the full canonical lesson regime explicitly. */
export const CANONICAL_BILATERAL_WORLD: Partial<WorldSettings> = {
  ...CANONICAL_LESSON_WORLD,
  dampedWall: true,
  mirrorBoundaryCore: true,
  wallRestitution: 1.0,
};

/** L05 `f5-inductor` Yee-cell core sub-box: `[50, 88) x [28, 52)` = 38 x 24 = 912 cells. */
export const L05_CORE_BOX: YeeSubBox = { i0: 50, i1: 88, j0: 28, j1: 52 };

/** L04 `f4-capacitor` DC condition gate: `3,200` warm + `12,800` window steps at `stepsPerFrame = 16`. */
export const L04_DC_STEP1_WARM_STEPS = 3_200;
export const L04_DC_STEP1_WINDOW_STEPS = 12_800;
export const L04_DC_STEPS_PER_FRAME = 16;

/** L04 `f4-capacitor` Step 3 anti-phase AC window: `200` warm + `400` window frames at `stepsPerFrame = 4` (`1 + 2` exact cycles at `f = 0.05` = `2,400` steps). */
export const L04_AC_STEP3_WARM_FRAMES = 200;
export const L04_AC_STEP3_WINDOW_FRAMES = 400;
export const L04_AC_STEPS_PER_FRAME = 4;
export const L04_AC_STEP3_STEPS = (L04_AC_STEP3_WARM_FRAMES + L04_AC_STEP3_WINDOW_FRAMES) * L04_AC_STEPS_PER_FRAME;

/** Mid-gap ammeter probe injected onto `f4-capacitor` for the bound-subtracted conduction-crossing check. */
export const L04_MID_AMMETER = {
  id: 'a_mid',
  type: 'ammeter',
  label: 'I_mid',
  x0: 35,
  y0: 15,
  x1: 35,
  y1: 25,
} as const;

/** Phase 6.0 RC feasibility windows and job costs. */
export const RC_AC_WARM_STEPS = 1_600;
export const RC_AC_LOW_FREQ_WINDOW_STEPS = 16_000;
export const RC_AC_HIGH_FREQ_WINDOW_STEPS = 3_200;
export const RC_AC_LOW_FREQ_STEPS_PER_FRAME = 16;
export const RC_AC_HIGH_FREQ_STEPS_PER_FRAME = 4;
export const RC_AC_LOW_FREQ_COST_STEPS = 17_600;
export const RC_AC_HIGH_FREQ_COST_STEPS = 4_800;
export const RC_DC_STEPS_PER_FRAME = 16;
export const RC_DC_WARM_FRAMES = 200;
export const RC_DC_BLOCK_FRAMES = 800;
export const RC_DC_BLOCK_STEPS = RC_DC_BLOCK_FRAMES * RC_DC_STEPS_PER_FRAME;
export const RC_DC_COST_STEPS = RC_DC_BLOCK_STEPS + RC_DC_WARM_FRAMES * RC_DC_STEPS_PER_FRAME;
export const RC_TAU63_TARGET = 0.6321205588;
export const RC_GAUGE_SAMPLE_EVERY_FRAMES = 25;

/** L04 DC matrix conditions: 6 bias/temperature points x 3 seeds at `16,000` steps. */
export const L04_DC_MATRIX_CONDITIONS = [
  { label: '+4V', voltage: 4.0, temperature: null },
  { label: '-4V', voltage: -4.0, temperature: null },
  { label: '+10V', voltage: 10.0, temperature: null },
  { label: '-10V', voltage: -10.0, temperature: null },
  { label: '+10V-T0.50', voltage: 10.0, temperature: 0.5 },
  { label: '+25V', voltage: 25.0, temperature: null },
] as const;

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
  depletionWidthCells?: number | null;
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

export interface Tier1ZeroBiasSceneSummary {
  sceneId: string;
  meanISeedMeans: number[];
  maxEnergyRelDriftSeedMeans: number[];
}

export interface Tier1ZeroBiasEquilibriumSummary {
  scenes: Tier1ZeroBiasSceneSummary[];
}

export interface Tier1BilateralOhmicSpeciesSummary {
  species: 'donor' | 'acceptor';
  iPlus4SeedMeans: number[];
  iMinus4SeedMeans: number[];
  iZeroSeedMeans: number[];
  ratioSeedMeans: number[];
  iPlus4Mean: number;
  iMinus4Mean: number;
  meanRatio: number;
}

export interface Tier1BilateralOhmicSummary {
  species: Tier1BilateralOhmicSpeciesSummary[];
}

export interface L07ExtrinsicDopingSummary {
  iNColdSeedMeans: number[];
  rhoNColdSeedMeans: number[];
  rhoPColdSeedMeans: number[];
  iNSeedMeans: number[];
  iPSeedMeans: number[];
  iIntSeedMeans: number[];
  rNSeedMeans: number[];
  rPSeedMeans: number[];
  rhoNHotSeedMeans: number[];
  rhoPHotSeedMeans: number[];
  rhoNormNColdSeedMeans: number[];
  rhoNormPColdSeedMeans: number[];
  rhoNormNHotSeedMeans: number[];
  rhoNormPHotSeedMeans: number[];
  eNormNColdSeedMeans: number[];
  eNormPColdSeedMeans: number[];
  eNormNHotSeedMeans: number[];
  eNormPHotSeedMeans: number[];
}

export interface L08SteadyDcSummary {
  iFwdSeedMeans: number[];
  iRevSeedMeans: number[];
  fwdFreeInVacuumSeedMeans: number[];
  revFreeInVacuumSeedMeans: number[];
  fwdNetCrossingsSeedMeans: number[];
  revNetCrossingsSeedMeans: number[];
}

export interface F3EnergyThroughFieldSummary {
  bridgeShareSeedMeans: number[];
  intPoyntingSeedMeans: number[];
  intBathSeedMeans: number[];
  balanceErrorSeedMeans: number[];
}

export interface L02PoyntingSmoothnessSummary {
  meanSSeedMeans: number[];
  cvSeedMeans: number[];
  maxOverMeanSeedMeans: number[];
}

export interface L07StoryboardGaussSummary {
  morphGaussDiffs: number[];
  stepEndGauss: number[];
  barRhoNorms: number[];
  barENorms: number[];
  rhoN: number;
  rhoP: number;
  rhoSamples: number;
  nRhoNorm: number;
  pRhoNorm: number;
  eNorm: number;
}

export interface L12StoryboardContractSummary {
  stepsRun: number;
  vInDc: number;
  vOutDc: number;
  ampInAc: number;
  ampOutAc: number;
  gainAc: number;
  insTotalSlots: number;
  insFreedSlots: number;
  syncOk: boolean;
}

export interface L13StoryboardContractSummary extends L12StoryboardContractSummary {
  minVOutEdge: number;
}

export interface Tier1BondsV14JobSummary {
  geometry: Tier1BondsGeometry;
  seed: number;
  energy0: number;
  maxDrift: number;
  maxMomentumDrift: number;
  maxCharge: number;
  oxideFreeCount: number;
  madmMeanI: number | null;
}

export interface Tier1BondsF4Summary {
  insulatorQSeedMeans: number[];
  vacuumQSeedMeans: number[];
  ratioSeedMeans: number[];
}

export interface Tier1BondsF7Summary {
  meanFree: number[];
  slope: number;
  r2: number;
  niAt025: number;
}

export interface Tier1RelationsF1Summary {
  i2VSeedMeans: number[];
  i4VSeedMeans: number[];
  iH6SeedMeans: number[];
}

export interface Tier1RelationsF2Summary {
  noiseSdSeedMeans: number[];
  peakFarVxSeedMeans: number[];
  endMeanDriftSeedMeans: number[];
  tFarSeedMeans: Array<number | null>;
  maxTFarSeedMeans: number[];
  dispAtTFarSeedMeans: number[];
}

export interface Tier1RelationsF3Summary {
  bridgeShareSeedMeans: number[];
  intPoyntingSeedMeans: number[];
  intBathSeedMeans: number[];
  balanceErrorSeedMeans: number[];
}

export interface SessionF2Polarity20VSummary {
  xferDelta: number;
  exLeftMean: number;
  exRightMean: number;
  free1: number;
  free2: number;
}

export interface Tier1ConservationF63Summary {
  seeds: number[];
  uf0SeedMeans: number[];
  coarseSlopeSeedMeans: number[];
  coarseMax100SeedMeans: number[];
  fineSlopeSeedMeans: number[];
}

export interface L10MosfetSummary {
  iDsOffSeedMeans: number[];
  iDsOnSeedMeans: number[];
  freeOxSeedMeans: number[];
  freedOxSeedMeans: number[];
  semiInOxOrGateSeedMeans: number[];
  netOxRateSeedMeans: number[];
}

export interface Mosfet70x40WindowSummary {
  vgs: number;
  warmSteps: number;
  windowSteps: number;
  iDsProbe: number;
  iDsExact: number;
  iCh: number;
  chCrossDelta: number;
  vChannel: number;
  vGs: number;
  freeOx: number;
  freedOx: number;
  semiInOxOrGate: number;
  iGate25125: number;
  iGate269375: number;
  pBodyHolesEnd: number;
  channelFreeMean: number;
}

export interface Mosfet70x40Summary {
  seeds: number[];
  steady: Array<{
    seed: number;
    off: Mosfet70x40WindowSummary;
    on: Mosfet70x40WindowSummary;
  }>;
  sequential: Array<{ seed: number; steps: Mosfet70x40WindowSummary[] }>;
}

export interface MetalTempSweepSummary {
  iColdSeedMeans: number[];
  iHotSeedMeans: number[];
  meanFreeColdSeedMeans: number[];
  meanFreeHotSeedMeans: number[];
  iRatioSeedMeans: number[];
  meanFreeRatioSeedMeans: number[];
  iColdMean: number;
  iHotMean: number;
  meanFreeColdMean: number;
  meanFreeHotMean: number;
  meanIRatio: number;
  meanFreeRatio: number;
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

export interface L04DcConditionSummary {
  iInExactSeedMeans: number[];
  condCrossPerStepSeedMeans: number[];
  sagPctSeedMeans: number[];
  freedSlotsSeedMeans: number[];
  iInExactMean: number;
}

export interface L04MatrixConditionSummary {
  label: string;
  voltage: number;
  temperature: number | null;
  iInExactSeedMeans: number[];
  condCrossPerStepSeedMeans: number[];
  sagPctSeedMeans: number[];
  freedSlotsSeedMeans: number[];
  iInExactMean: number;
}

export interface L04AcStep3Summary {
  iAcRmsSeedMeans: number[];
  iAcRmsMean: number;
  iAcFundAmpSeedMeans: number[];
  iAcFundAmpMean: number;
  vCapFundAmpSeedMeans: number[];
  vCapFundAmpMean: number;
  vCapMaxAbsSeedMeans: number[];
  vCapMaxAbsMax: number;
  freedSlotsSeedMeans: number[];
  freedSlotsMax: number;
}

export interface L04MatrixSummary {
  conditions: L04MatrixConditionSummary[];
  acStep3: L04AcStep3Summary;
}

export interface L04DcConditionResult {
  iInExact: number;
  condCrossPerStep: number;
  sagPct: number;
  freedSlots: number;
}

export interface RcAcSummary {
  scene: RcSceneId;
  frequency: number;
  gainSeedMeans: number[];
  ampInSeedMeans: number[];
  ampOutSeedMeans: number[];
  vppFundInSeedMeans: number[];
  vppFundOutSeedMeans: number[];
  vppRawInSeedMeans: number[];
  vppRawOutSeedMeans: number[];
  gaugeRelDiffSeedMeans: number[];
}

export interface RcDcSummary {
  scene: RcSceneId;
  tau63SeedMeans: number[];
  fcSeedMeans: number[];
  vCapFinalSeedMeans: number[];
  vOutDcSeedMeans: number[];
  iInExactSeedMeans: number[];
  iInExactMean: number;
  condCrossPerStepSeedMeans: number[];
  sagPctSeedMeans: number[];
  freedSlotsSeedMeans: number[];
}

export interface RcFeasibilitySummary {
  ac: RcAcSummary[];
  dc: RcDcSummary[];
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
  l04DcStep1: L04DcConditionSummary | null;
  l04AcStep3: L04AcStep3Summary | null;
  l04Matrix: L04MatrixSummary | null;
  tier1ZeroBiasEquilibrium: Tier1ZeroBiasEquilibriumSummary | null;
  tier1BilateralOhmic: Tier1BilateralOhmicSummary | null;
  l07ExtrinsicDoping: L07ExtrinsicDopingSummary | null;
  l08SteadyDc: L08SteadyDcSummary | null;
  f3EnergyThroughField: F3EnergyThroughFieldSummary | null;
  l02PoyntingSmoothness: L02PoyntingSmoothnessSummary | null;
  l07StoryboardGauss: L07StoryboardGaussSummary | null;
  l12StoryboardContract: L12StoryboardContractSummary | null;
  l13StoryboardContract: L13StoryboardContractSummary | null;
  tier1BondsV14: Tier1BondsV14JobSummary[] | null;
  tier1BondsF4: Tier1BondsF4Summary | null;
  tier1BondsF7: Tier1BondsF7Summary | null;
  tier1RelationsF1: Tier1RelationsF1Summary | null;
  tier1RelationsF2: Tier1RelationsF2Summary | null;
  tier1RelationsF3: Tier1RelationsF3Summary | null;
  sessionF2Polarity20V: SessionF2Polarity20VSummary | null;
  tier1ConservationF63: Tier1ConservationF63Summary | null;
  l10Mosfet: L10MosfetSummary | null;
  metalTempSweep: MetalTempSweepSummary | null;
  rcFeasibility?: RcFeasibilitySummary | null;
  mosfet70x40?: Mosfet70x40Summary | null;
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
  includeL04DcStep1?: boolean;
  includeL04Matrix?: boolean;
  includeL04AcStep3?: boolean;
  includeTier1ZeroBiasEquilibrium?: boolean;
  includeTier1BilateralOhmic?: boolean;
  includeL07ExtrinsicDoping?: boolean;
  includeL08SteadyDc?: boolean;
  includeL10Mosfet?: boolean;
  includeMetalTempSweep?: boolean;
  includeRcFeasibility?: boolean;
  includeF3EnergyThroughField?: boolean;
  includeL02PoyntingSmoothness?: boolean;
  includeL07StoryboardGauss?: boolean;
  includeL12StoryboardContract?: boolean;
  includeL13StoryboardContract?: boolean;
  includeTier1BondsV14?: boolean;
  includeTier1BondsF4?: boolean;
  includeTier1BondsF7?: boolean;
  includeTier1RelationsF1?: boolean;
  includeTier1RelationsF2?: boolean;
  includeTier1RelationsF3?: boolean;
  includeSessionF2Polarity20V?: boolean;
  includeTier1ConservationF63?: boolean;
  includeMosfet70x40?: boolean;
  adapterInfo?: Partial<AdapterInfoSummary>;
}

/** Exact opt-in RC feasibility options: all non-RC switches disabled, `18` atomic RC jobs. */
export const RC_FEASIBILITY_OPTIONS: CollectLessonContractsOptions = {
  presetIds: [],
  includeSandboxSmoke: false,
  includeSiliconSweep: false,
  includeInductorTransient: false,
  includeEdgeDensity: false,
  includePsuWaveContract: false,
  includeZeroBiasContract: false,
  includeL03NeckScaling: false,
  includeL04DcStep1: false,
  includeL04Matrix: false,
  includeL04AcStep3: false,
  includeTier1ZeroBiasEquilibrium: false,
  includeTier1BilateralOhmic: false,
  includeL07ExtrinsicDoping: false,
  includeL08SteadyDc: false,
  includeL10Mosfet: false,
  includeMetalTempSweep: false,
  includeRcFeasibility: true,
  includeF3EnergyThroughField: false,
  includeL02PoyntingSmoothness: false,
  includeL07StoryboardGauss: false,
  includeL12StoryboardContract: false,
  includeL13StoryboardContract: false,
  includeTier1BondsV14: false,
  includeTier1BondsF4: false,
  includeTier1BondsF7: false,
  includeTier1RelationsF1: false,
  includeTier1RelationsF2: false,
  includeTier1RelationsF3: false,
  includeSessionF2Polarity20V: false,
  includeTier1ConservationF63: false,
};

/** Exact opt-in MOSFET 70x40 options: all non-MOSFET switches disabled, `6` flat jobs. */
export const MOSFET_70X40_OPTIONS: CollectLessonContractsOptions = {
  presetIds: [],
  includeSandboxSmoke: false,
  includeSiliconSweep: false,
  includeInductorTransient: false,
  includeEdgeDensity: false,
  includePsuWaveContract: false,
  includeZeroBiasContract: false,
  includeL03NeckScaling: false,
  includeL04DcStep1: false,
  includeL04Matrix: false,
  includeL04AcStep3: false,
  includeTier1ZeroBiasEquilibrium: false,
  includeTier1BilateralOhmic: false,
  includeL07ExtrinsicDoping: false,
  includeL08SteadyDc: false,
  includeL10Mosfet: false,
  includeMetalTempSweep: false,
  includeRcFeasibility: false,
  includeF3EnergyThroughField: false,
  includeL02PoyntingSmoothness: false,
  includeL07StoryboardGauss: false,
  includeL12StoryboardContract: false,
  includeL13StoryboardContract: false,
  includeTier1BondsV14: false,
  includeTier1BondsF4: false,
  includeTier1BondsF7: false,
  includeTier1RelationsF1: false,
  includeTier1RelationsF2: false,
  includeTier1RelationsF3: false,
  includeSessionF2Polarity20V: false,
  includeTier1ConservationF63: false,
  includeMosfet70x40: true,
};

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
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l04DcStep1';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l04DcMatrix';
      seed: number;
      seedIndex: number;
      conditionIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l04AcStep3';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1ZeroBiasEquilibrium';
      sceneId: string;
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1BilateralOhmic';
      species: 'donor' | 'acceptor';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l07ExtrinsicDoping';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l08SteadyDc';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l10Mosfet';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'metalTempSweep';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'f3EnergyThroughField';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l02PoyntingSmoothness';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l07StoryboardGauss';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l12StoryboardContract';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'l13StoryboardContract';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1BondsV14';
      geometry: Tier1BondsGeometry;
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1BondsF4';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1BondsF7';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1RelationsF1';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1RelationsF2';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1RelationsF3';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'sessionF2Polarity20V';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'tier1ConservationF63';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'rcAc';
      scene: RcSceneId;
      frequency: number;
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'rcDc';
      scene: RcSceneId;
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'mosfet70x40Steady';
      seed: number;
      seedIndex: number;
    }
  | {
      jobIndex: number;
      estimatedCostSteps: number;
      kind: 'mosfet70x40Sequential';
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
    }
  | ({ jobIndex: number; kind: 'l04DcStep1' } & L04DcConditionResult)
  | ({
      jobIndex: number;
      kind: 'l04DcMatrix';
      conditionIndex: number;
    } & L04DcConditionResult)
  | {
      jobIndex: number;
      kind: 'l04AcStep3';
      iAcRms: number;
      iAcFundAmp: number;
      vCapFundAmp: number;
      vCapMaxAbs: number;
      freedSlots: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1ZeroBiasEquilibrium';
      sceneId: string;
      meanI: number;
      maxEnergyRelDrift: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1BilateralOhmic';
      species: 'donor' | 'acceptor';
      iPlus4: number;
      iMinus4: number;
      iZero: number;
    }
  | {
      jobIndex: number;
      kind: 'l07ExtrinsicDoping';
      iNCold: number;
      rhoNCold: number;
      rhoPCold: number;
      iN: number;
      iP: number;
      iInt: number;
      rhoNHot: number;
      rhoPHot: number;
      rhoNormNCold: number;
      rhoNormPCold: number;
      rhoNormNHot: number;
      rhoNormPHot: number;
      eNormNCold: number;
      eNormPCold: number;
      eNormNHot: number;
      eNormPHot: number;
    }
  | {
      jobIndex: number;
      kind: 'l08SteadyDc';
      iFwd: number;
      iRev: number;
      fwdFreeInVacuum: number;
      revFreeInVacuum: number;
      fwdNetCrossings: number;
      revNetCrossings: number;
    }
  | {
      jobIndex: number;
      kind: 'f3EnergyThroughField';
      bridgeShare: number;
      intPoynting: number;
      intBath: number;
      balanceError: number;
    }
  | {
      jobIndex: number;
      kind: 'l02PoyntingSmoothness';
      meanS: number;
      cv: number;
      maxOverMean: number;
    }
  | {
      jobIndex: number;
      kind: 'l07StoryboardGauss';
      morphGaussDiffs: number[];
      stepEndGauss: number[];
      barRhoNorms: number[];
      barENorms: number[];
      rhoN: number;
      rhoP: number;
      rhoSamples: number;
      nRhoNorm: number;
      pRhoNorm: number;
      eNorm: number;
    }
  | {
      jobIndex: number;
      kind: 'l12StoryboardContract';
      stepsRun: number;
      vInDc: number;
      vOutDc: number;
      ampInAc: number;
      ampOutAc: number;
      gainAc: number;
      insTotalSlots: number;
      insFreedSlots: number;
      syncOk: boolean;
    }
  | {
      jobIndex: number;
      kind: 'l13StoryboardContract';
      stepsRun: number;
      vInDc: number;
      vOutDc: number;
      minVOutEdge: number;
      ampInAc: number;
      ampOutAc: number;
      gainAc: number;
      insTotalSlots: number;
      insFreedSlots: number;
      syncOk: boolean;
    }
  | {
      jobIndex: number;
      kind: 'tier1BondsV14';
      geometry: Tier1BondsGeometry;
      seed: number;
      energy0: number;
      maxDrift: number;
      maxMomentumDrift: number;
      maxCharge: number;
      oxideFreeCount: number;
      madmMeanI: number | null;
    }
  | {
      jobIndex: number;
      kind: 'tier1BondsF4';
      insulatorQ: number;
      vacuumQ: number;
      ratio: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1BondsF7';
      meanFree: number[];
      slope: number;
      r2: number;
      niAt025: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1RelationsF1';
      i2V: number;
      i4V: number;
      iH6: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1RelationsF2';
      noiseSd: number;
      peakFarVx: number;
      endMeanDrift: number;
      tFar: number | null;
      maxTFar: number;
      dispAtTFar: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1RelationsF3';
      bridgeShare: number;
      intPoynting: number;
      intBath: number;
      balanceError: number;
    }
  | {
      jobIndex: number;
      kind: 'sessionF2Polarity20V';
      xferDelta: number;
      exLeftMean: number;
      exRightMean: number;
      free1: number;
      free2: number;
    }
  | {
      jobIndex: number;
      kind: 'tier1ConservationF63';
      uf0: number;
      coarseSlope: number;
      coarseMax100: number;
      fineSlope: number;
    }
  | {
      jobIndex: number;
      kind: 'l10Mosfet';
      iDsOff: number;
      iDsOn: number;
      freeOx: number;
      freedOx: number;
      semiInOxOrGate: number;
      netOxRate: number;
    }
  | {
      jobIndex: number;
      kind: 'metalTempSweep';
      iCold: number;
      iHot: number;
      meanFreeCold: number;
      meanFreeHot: number;
    }
  | {
      jobIndex: number;
      kind: 'rcAc';
      scene: RcSceneId;
      frequency: number;
      gain: number;
      ampIn: number;
      ampOut: number;
      vppFundIn: number;
      vppFundOut: number;
      vppRawIn: number;
      vppRawOut: number;
      gaugeRelDiff: number | null;
    }
  | {
      jobIndex: number;
      kind: 'rcDc';
      scene: RcSceneId;
      tau63: number;
      fc: number;
      vCapFinal: number;
      vOutDc: number;
      iInExact: number;
      condCrossPerStep: number;
      sagPct: number;
      freedSlots: number;
    }
  | {
      jobIndex: number;
      kind: 'mosfet70x40Steady';
      off: Mosfet70x40WindowSummary;
      on: Mosfet70x40WindowSummary;
    }
  | {
      jobIndex: number;
      kind: 'mosfet70x40Sequential';
      steps: Mosfet70x40WindowSummary[];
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
  includeL04DcStep1: boolean;
  includeL04Matrix: boolean;
  includeL04AcStep3: boolean;
  includeTier1ZeroBiasEquilibrium: boolean;
  includeTier1BilateralOhmic: boolean;
  includeL07ExtrinsicDoping: boolean;
  includeL08SteadyDc: boolean;
  includeL10Mosfet: boolean;
  includeMetalTempSweep: boolean;
  includeRcFeasibility: boolean;
  includeF3EnergyThroughField: boolean;
  includeL02PoyntingSmoothness: boolean;
  includeL07StoryboardGauss: boolean;
  includeL12StoryboardContract: boolean;
  includeL13StoryboardContract: boolean;
  includeTier1BondsV14: boolean;
  includeTier1BondsF4: boolean;
  includeTier1BondsF7: boolean;
  includeTier1RelationsF1: boolean;
  includeTier1RelationsF2: boolean;
  includeTier1RelationsF3: boolean;
  includeSessionF2Polarity20V: boolean;
  includeTier1ConservationF63: boolean;
  includeMosfet70x40: boolean;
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
    includeL04DcStep1:
      opts.includeL04DcStep1 ?? (opts.presetIds === undefined),
    includeL04Matrix: opts.includeL04Matrix ?? false,
    includeL04AcStep3: opts.includeL04AcStep3 ?? (opts.presetIds === undefined),
    includeTier1ZeroBiasEquilibrium: opts.includeTier1ZeroBiasEquilibrium ?? true,
    includeTier1BilateralOhmic: opts.includeTier1BilateralOhmic ?? true,
    includeL07ExtrinsicDoping: opts.includeL07ExtrinsicDoping ?? true,
    includeL08SteadyDc: opts.includeL08SteadyDc ?? true,
    includeL10Mosfet: opts.includeL10Mosfet ?? true,
    includeMetalTempSweep: opts.includeMetalTempSweep ?? true,
    includeRcFeasibility: opts.includeRcFeasibility ?? false,
    includeF3EnergyThroughField:
      opts.includeF3EnergyThroughField ?? (opts.presetIds === undefined),
    includeL02PoyntingSmoothness:
      opts.includeL02PoyntingSmoothness ?? (opts.presetIds === undefined),
    includeL07StoryboardGauss:
      opts.includeL07StoryboardGauss ?? (opts.presetIds === undefined),
    includeL12StoryboardContract:
      opts.includeL12StoryboardContract ?? (opts.presetIds === undefined),
    includeL13StoryboardContract:
      opts.includeL13StoryboardContract ?? (opts.presetIds === undefined),
    includeTier1BondsV14:
      opts.includeTier1BondsV14 ?? (opts.presetIds === undefined),
    includeTier1BondsF4:
      opts.includeTier1BondsF4 ?? (opts.presetIds === undefined),
    includeTier1BondsF7:
      opts.includeTier1BondsF7 ?? (opts.presetIds === undefined),
    includeTier1RelationsF1:
      opts.includeTier1RelationsF1 ?? (opts.presetIds === undefined),
    includeTier1RelationsF2:
      opts.includeTier1RelationsF2 ?? (opts.presetIds === undefined),
    includeTier1RelationsF3:
      opts.includeTier1RelationsF3 ?? (opts.presetIds === undefined),
    includeSessionF2Polarity20V:
      opts.includeSessionF2Polarity20V ?? (opts.presetIds === undefined),
    includeTier1ConservationF63:
      opts.includeTier1ConservationF63 ?? (opts.presetIds === undefined),
    includeMosfet70x40: opts.includeMosfet70x40 ?? false,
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

  if (cfg.includeL04DcStep1) {
    const estimatedCostSteps =
      L04_DC_STEP1_WARM_STEPS + L04_DC_STEP1_WINDOW_STEPS;
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps,
        kind: 'l04DcStep1',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeL04Matrix) {
    const dcCostSteps = L04_DC_STEP1_WARM_STEPS + L04_DC_STEP1_WINDOW_STEPS;
    for (let conditionIndex = 0; conditionIndex < L04_DC_MATRIX_CONDITIONS.length; conditionIndex++) {
      for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
        jobs.push({
          jobIndex: jobs.length,
          estimatedCostSteps: dcCostSteps,
          kind: 'l04DcMatrix',
          seed: cfg.seeds[seedIndex]!,
          seedIndex,
          conditionIndex,
        });
      }
    }
  }

  if (cfg.includeL04Matrix || (cfg.includeL04AcStep3 && hasPreset('f4-capacitor'))) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: L04_AC_STEP3_STEPS,
        kind: 'l04AcStep3',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeTier1ZeroBiasEquilibrium) {
    for (const sceneId of TIER1_ZERO_BIAS_SCENE_IDS) {
      for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
        jobs.push({
          jobIndex: jobs.length,
          estimatedCostSteps: 10_000,
          kind: 'tier1ZeroBiasEquilibrium',
          sceneId,
          seed: cfg.seeds[seedIndex]!,
          seedIndex,
        });
      }
    }
  }

  if (cfg.includeTier1BilateralOhmic) {
    for (const species of ['donor', 'acceptor'] as const) {
      for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
        jobs.push({
          jobIndex: jobs.length,
          estimatedCostSteps: 16_800,
          kind: 'tier1BilateralOhmic',
          species,
          seed: cfg.seeds[seedIndex]!,
          seedIndex,
        });
      }
    }
  }

  if (cfg.includeL07ExtrinsicDoping && hasPreset('f7b-extrinsic-doping')) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 10_200,
        kind: 'l07ExtrinsicDoping',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeL08SteadyDc && hasPreset('f8-pn-diode')) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 5_200,
        kind: 'l08SteadyDc',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeL10Mosfet && hasPreset('f9-mosfet-transistor')) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 2_000,
        kind: 'l10Mosfet',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeMetalTempSweep && hasPreset('f6-metal-temperature')) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 3_200,
        kind: 'metalTempSweep',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeF3EnergyThroughField) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 9_500,
        kind: 'f3EnergyThroughField',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeL02PoyntingSmoothness) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 2_150,
        kind: 'l02PoyntingSmoothness',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeL07StoryboardGauss) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: 6_500,
      kind: 'l07StoryboardGauss',
      seed: 1,
      seedIndex: 0,
    });
  }

  if (cfg.includeL12StoryboardContract) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: 1_920,
      kind: 'l12StoryboardContract',
      seed: 1,
      seedIndex: 0,
    });
  }

  if (cfg.includeL13StoryboardContract) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: 2_200,
      kind: 'l13StoryboardContract',
      seed: 1,
      seedIndex: 0,
    });
  }

  if (cfg.includeTier1BondsV14) {
    const v14Costs: Record<Tier1BondsGeometry, readonly [number, number, number]> = {
      'Metal|Si': [42_000, 9_600, 7_000],
      MADM: [18_000, 14_500, 10_800],
      NP: [8_200, 6_000, 5_000],
      'Si|Ins': [4_500, 4_100, 3_700],
    };
    for (const geometry of ['Metal|Si', 'MADM', 'NP', 'Si|Ins'] as const) {
      for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
        jobs.push({
          jobIndex: jobs.length,
          estimatedCostSteps: v14Costs[geometry][seedIndex]!,
          kind: 'tier1BondsV14',
          geometry,
          seed: cfg.seeds[seedIndex]!,
          seedIndex,
        });
      }
    }
  }

  if (cfg.includeTier1BondsF4) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 4_000,
        kind: 'tier1BondsF4',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeTier1BondsF7) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: 8_500,
      kind: 'tier1BondsF7',
      seed: 42,
      seedIndex: 0,
    });
  }

  if (cfg.includeTier1RelationsF1) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 10_500,
        kind: 'tier1RelationsF1',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeTier1RelationsF2) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 4_400,
        kind: 'tier1RelationsF2',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeTier1RelationsF3) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 9_300,
        kind: 'tier1RelationsF3',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeSessionF2Polarity20V) {
    jobs.push({
      jobIndex: jobs.length,
      estimatedCostSteps: 2_000,
      kind: 'sessionF2Polarity20V',
      seed: 1,
      seedIndex: 0,
    });
  }

  if (cfg.includeTier1ConservationF63) {
    for (let seedIndex = 0; seedIndex < 3; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 10_100,
        kind: 'tier1ConservationF63',
        seed: [11, 12, 13][seedIndex]!,
        seedIndex,
      });
    }
  }

  if (cfg.includeRcFeasibility) {
    for (const scene of RC_SCENE_IDS) {
      for (const frequency of RC_AC_FREQUENCIES) {
        const estimatedCostSteps =
          frequency <= 0.01 ? RC_AC_LOW_FREQ_COST_STEPS : RC_AC_HIGH_FREQ_COST_STEPS;
        for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
          jobs.push({
            jobIndex: jobs.length,
            estimatedCostSteps,
            kind: 'rcAc',
            scene,
            frequency,
            seed: cfg.seeds[seedIndex]!,
            seedIndex,
          });
        }
      }
    }
    for (const scene of RC_SCENE_IDS) {
      for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
        jobs.push({
          jobIndex: jobs.length,
          estimatedCostSteps: RC_DC_COST_STEPS,
          kind: 'rcDc',
          scene,
          seed: cfg.seeds[seedIndex]!,
          seedIndex,
        });
      }
    }
  }

  if (cfg.includeMosfet70x40) {
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 5_600,
        kind: 'mosfet70x40Steady',
        seed: cfg.seeds[seedIndex]!,
        seedIndex,
      });
    }
    for (let seedIndex = 0; seedIndex < cfg.seeds.length; seedIndex++) {
      jobs.push({
        jobIndex: jobs.length,
        estimatedCostSteps: 8_800,
        kind: 'mosfet70x40Sequential',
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


function configureL04Drive(
  ctrl: SimulationController,
  voltage: number,
  temperature: number | null,
): void {
  ctrl.session.scene.source.voltage = voltage;
  ctrl.session.scene.source.on = true;
  if (temperature !== null) {
    ctrl.session.world.surroundingsTemperature = temperature;
  }
  ctrl.syncGpuParams();
}

async function withL04Controller<T>(
  device: GPUDevice,
  seed: number,
  stepIndex: number,
  stepsPerFrame: number,
  body: (ctrl: SimulationController) => Promise<T>,
): Promise<T> {
  const session = new SimulationSession('f4-capacitor');
  session.scene.seed = seed;
  session.stepsPerFrame = stepsPerFrame;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    await ctrl.applyLessonStep(stepIndex);
    if (ctrl.session.sceneDirtyForRebuild) {
      await ctrl.rebuildEngines(device);
      ctrl.session.running = true;
    }
    ctrl.session.probes.push({ ...L04_MID_AMMETER });
    ctrl.syncGpuProbes();
    return await body(ctrl);
  } finally {
    if (ctrl.gpuEngine) {
      ctrl.gpuEngine.destroy();
      ctrl.gpuEngine = null;
    }
    resetMaterialsToDefault();
  }
}

function l04BoundRightCount(snap: {
  electrons: { bound: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> };
}): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (
      snap.electrons.bound[i] === 1 &&
      snap.electrons.x[i]! > 35 &&
      snap.electrons.y[i]! >= 15 &&
      snap.electrons.y[i]! <= 25
    ) {
      count++;
    }
  }
  return count;
}

/**
 * Counts active `Insulator` bond slots (`sub < spotCapacity[sp]`) and those with
 * no occupied electron (`slotOccupant < 0`) for neutral Tier 2 companion checks.
 */
export function countActiveInsulatorSlots(
  ctrl: SimulationController,
  snap: { slotOccupant: ArrayLike<number> },
): { totalSlots: number; freedSlots: number } {
  const bonds = ctrl.state.bonds;
  const scene = ctrl.session.scene;
  let totalSlots = 0;
  let freedSlots = 0;
  for (let sp = 0; sp < bonds.spotCount; sp++) {
    const hostSite = ctrl.state.nuclei.site[bonds.spotA[sp]!]!;
    const i = hostSite % scene.width;
    const j = Math.floor(hostSite / scene.width);
    if (scene.materials[j * scene.width + i] !== MaterialCode.Insulator) continue;
    const capacity = bonds.spotCapacity[sp]!;
    for (let sub = 0; sub < capacity; sub++) {
      totalSlots++;
      if (snap.slotOccupant[2 * sp + sub]! < 0) freedSlots++;
    }
  }
  return { totalSlots, freedSlots };
}

/** Counts active `Insulator` bond slots (`sub < spotCapacity[sp]`) with no occupied electron. */
function l04FreedSlotCount(
  ctrl: SimulationController,
  snap: { slotOccupant: ArrayLike<number> },
): number {
  return countActiveInsulatorSlots(ctrl, snap).freedSlots;
}

/**
 * Runs one `f4-capacitor` DC condition: `3,200` warm steps plus `800` settled frames
 * (`12,800` steps) at `stepsPerFrame = 16`, measuring the contiguous half-window
 * exact cumulative-counter current `iInExact = (qLate - qEarly) / (400 * 16 * dt)`,
 * the bound-subtracted mid-gap `condCrossPerStep`, `sagPct`, and `freedSlots`.
 */
export async function runL04DcCondition(
  device: GPUDevice,
  seed: number,
  stepIndex: number,
  voltage: number,
  temperature: number | null = null,
): Promise<L04DcConditionResult> {
  return withL04Controller(device, seed, stepIndex, L04_DC_STEPS_PER_FRAME, async (ctrl) => {
    configureL04Drive(ctrl, voltage, temperature);
    const spf = Math.max(1, ctrl.session.stepsPerFrame);
    const dt = ctrl.session.world.dt;
    const ammeterLabels = ctrl.session.probes.filter((p) => p.type === 'ammeter');
    const inCounterIdx = ammeterLabels.findIndex((p) => p.label === 'I_in');
    const midCounterIdx = ammeterLabels.findIndex((p) => p.label === 'I_mid');
    const pV = ctrl.session.probes.find((p) => p.label === 'V_cap')!;

    await ctrl.stepFrameSettled();
    await advanceDcSteps(ctrl, 2_160, 100);
    let diag = (await ctrl.stepFrameSettled())!;
    for (let f = 1; f < 64; f++) {
      diag = (await ctrl.stepFrameSettled())!;
    }
    const snapWarm = await ctrl.gpuEngine!.readSnapshot();
    const qValues: number[] = [-diag.counters[inCounterIdx]!];
    const vValues: number[] = [0];
    const cMidWarm = diag.counters[midCounterIdx]!;
    let lastDiag = diag;
    for (let m = 1; m <= 800; m++) {
      lastDiag = (await ctrl.stepFrameSettled())!;
      qValues.push(-lastDiag.counters[inCounterIdx]!);
      // `probeValues.get(vCapId)`: the ProbeManager HUD map fed by
      // `stepFrameSettled()` (same source as the `hud` replay channel).
      vValues.push(ctrl.probeManager.latestValues.get(pV.id) ?? 0);
    }
    const snapEnd = await ctrl.gpuEngine!.readSnapshot();
    const cMidEnd = lastDiag.counters[midCounterIdx]!;

    const qEarly = mean(qValues.slice(1, 401));
    const qLate = mean(qValues.slice(401, 801));
    const iInExact = (qLate - qEarly) / (400 * spf * dt);
    const vEarly = mean(vValues.slice(1, 401));
    const vLate = mean(vValues.slice(401, 801));
    const sagPct =
      ((Math.abs(vEarly) - Math.abs(vLate)) / Math.max(1e-6, Math.abs(vEarly))) * 100;
    const condCrossPerStep =
      Math.abs(
        cMidEnd - cMidWarm + (l04BoundRightCount(snapEnd) - l04BoundRightCount(snapWarm)),
      ) / L04_DC_STEP1_WINDOW_STEPS;
    return {
      iInExact,
      condCrossPerStep,
      sagPct,
      freedSlots: l04FreedSlotCount(ctrl, snapEnd),
    };
  });
}

/**
 * Runs the `f4-capacitor` Step 3 (`V_peak = 8 V`, `f = 0.05` anti-phase AC) window:
 * `200` warm frames plus `400` window frames at `stepsPerFrame = 4` (`1 + 2` exact
 * cycles = `2,400` steps), returning RMS and single-tone fundamental amplitudes of
 * the exact-counter current and zero-readback GPU `V_cap`, plus `vCapMaxAbs` and
 * window-end `Insulator` `freedSlots`.
 */
export async function runL04AcStep3(
  device: GPUDevice,
  seed: number,
): Promise<{
  iAcRms: number;
  iAcFundAmp: number;
  vCapFundAmp: number;
  vCapMaxAbs: number;
  freedSlots: number;
}> {
  return withL04Controller(device, seed, 3, L04_AC_STEPS_PER_FRAME, async (ctrl) => {
    const spf = Math.max(1, ctrl.session.stepsPerFrame);
    const dt = ctrl.session.world.dt;
    const ammeterLabels = ctrl.session.probes.filter((p) => p.type === 'ammeter');
    const inCounterIdx = ammeterLabels.findIndex((p) => p.label === 'I_in');
    const vCapIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_cap');
    let diag = (await ctrl.stepFrameSettled())!;
    for (let f = 1; f < L04_AC_STEP3_WARM_FRAMES; f++) {
      diag = (await ctrl.stepFrameSettled())!;
    }
    let prev = diag.counters[inCounterIdx]!;
    const currents: number[] = [];
    const voltages: number[] = [];
    for (let m = 1; m <= L04_AC_STEP3_WINDOW_FRAMES; m++) {
      diag = (await ctrl.stepFrameSettled())!;
      const counter = diag.counters[inCounterIdx]!;
      currents.push(-(counter - prev) / (spf * dt));
      prev = counter;
      voltages.push(diag.probeResults[vCapIdx] ?? 0);
    }
    const snapEnd = await ctrl.gpuEngine!.readSnapshot();
    const windowMeanI = mean(currents);
    const windowMeanV = mean(voltages);
    let sumSq = 0;
    for (const value of currents) {
      sumSq += (value - windowMeanI) * (value - windowMeanI);
    }
    const iAcRms = Math.sqrt(sumSq / Math.max(1, currents.length));
    const frequency = 0.05;
    const frameDt = spf * dt;
    let reI = 0;
    let imI = 0;
    let reV = 0;
    let imV = 0;
    for (let m = 0; m < currents.length; m++) {
      const t = m * frameDt;
      const angle = 2 * Math.PI * frequency * t;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const di = currents[m]! - windowMeanI;
      const dv = voltages[m]! - windowMeanV;
      reI += di * cos;
      imI -= di * sin;
      reV += dv * cos;
      imV -= dv * sin;
    }
    const ampScale = 2 / Math.max(1, currents.length);
    const iAcFundAmp = ampScale * Math.hypot(reI, imI);
    const vCapFundAmp = ampScale * Math.hypot(reV, imV);
    let vCapMaxAbs = 0;
    for (const v of voltages) {
      const abs = Math.abs(v);
      if (abs > vCapMaxAbs) vCapMaxAbs = abs;
    }
    return {
      iAcRms,
      iAcFundAmp,
      vCapFundAmp,
      vCapMaxAbs,
      freedSlots: l04FreedSlotCount(ctrl, snapEnd),
    };
  });
}

type GpuSnap = Awaited<ReturnType<WebGPUEngine['readSnapshot']>>;

function makeTier1Scene(sceneId: string, seed: number): Scene {
  const scene = createScene(16, 8, seed);
  switch (sceneId) {
    case 'metal-silicon':
      paintRect(scene, 2, 1, 8, 7, MaterialCode.Metal);
      paintRect(scene, 8, 1, 14, 7, MaterialCode.Silicon);
      break;
    case 'madm':
      paintRect(scene, 2, 1, 5, 7, MaterialCode.Metal);
      paintRect(scene, 5, 1, 8, 7, MaterialCode.Acceptor);
      paintRect(scene, 8, 1, 11, 7, MaterialCode.Donor);
      paintRect(scene, 11, 1, 14, 7, MaterialCode.Metal);
      break;
    case 'np':
      paintRect(scene, 2, 1, 8, 7, MaterialCode.Donor);
      paintRect(scene, 8, 1, 14, 7, MaterialCode.Acceptor);
      break;
    case 'metal':
      paintRect(scene, 2, 1, 14, 7, MaterialCode.Metal);
      break;
    default:
      throw new Error(`Unknown tier1 zero-bias scene "${sceneId}"`);
  }
  return scene;
}

function makeBilateralScene(
  species: 'donor' | 'acceptor',
  seed: number,
  voltage: number,
): Scene {
  const scene = createScene(24, 8, seed);
  paintRect(scene, 1, 1, 4, 7, MaterialCode.ContactMinus);
  paintRect(scene, 4, 1, 7, 7, MaterialCode.Metal);
  paintRect(
    scene,
    7,
    1,
    17,
    7,
    species === 'donor' ? MaterialCode.Donor : MaterialCode.Acceptor,
  );
  paintRect(scene, 17, 1, 20, 7, MaterialCode.Metal);
  paintRect(scene, 20, 1, 23, 7, MaterialCode.ContactPlus);
  scene.source = { voltage, on: true };
  return scene;
}

function makeTier1Session(
  scene: Scene,
  probes: Probe[] = [],
  world: Partial<WorldSettings> = TIER1_WORLD,
): SimulationSession {
  const session = new SimulationSession('sandbox-editor');
  session.scene = scene;
  session.probes = probes.map((probe) => ({ ...probe }));
  session.world = resolveWorldSettings({ ...DEFAULT_WORLD, ...world });
  session.lastGateVoltage = undefined;
  session.stepsPerFrame = 4;
  session.running = false;
  return session;
}

/**
 * Steps an unsampled DC warmup in fixed chunks, mirroring `stepFrameSettled`'s
 * `engine.step` + `advanceClock` + `simTime` bookkeeping while draining the
 * device queue after every chunk (ADR-0017 / AGENTS.md §6).
 */
export async function advanceDcSteps(
  ctrl: SimulationController,
  totalSteps: number,
  chunkSize = 200,
): Promise<void> {
  const engine = ctrl.gpuEngine;
  if (!engine) throw new Error('advanceDcSteps requires an active GPU engine');
  const dt = ctrl.state.world.dt;
  let done = 0;
  while (done < totalSteps) {
    const chunk = Math.min(chunkSize, totalSteps - done);
    engine.step(chunk);
    advanceClock(ctrl.state, chunk);
    ctrl.simTime += chunk * dt;
    done += chunk;
    await engine.state.device.queue.onSubmittedWorkDone();
  }
}

function leftHalfActiveCharge(snap: GpuSnap): number {
  let charge = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] === ElectronBoundState.Inactive) continue;
    if (snap.electrons.x[i]! < 8.0) charge -= 1;
  }
  return charge;
}

export function meanRhoSites(
  rho: ArrayLike<number>,
  nx: number,
  sx0: number,
  sx1: number,
  sy0: number,
  sy1: number,
  dx = 0.5,
): number {
  const stride = nx + 1;
  const sub = Math.round(1 / dx);
  const i0 = sub * sx0;
  const i1 = sub * sx1;
  const j0 = sub * sy0;
  const j1 = sub * sy1;
  let sum = 0;
  let wSum = 0;
  for (let j = j0; j <= j1; j++) {
    const wy = j === j0 || j === j1 ? 0.5 : 1.0;
    for (let i = i0; i <= i1; i++) {
      const wx = i === i0 || i === i1 ? 0.5 : 1.0;
      const w = wx * wy;
      sum += rho[i + j * stride]! * w;
      wSum += w;
    }
  }
  return wSum > 0 ? sum / wSum : 0;
}

/** Host nucleus rest-site material of a bound electron's slot (`-1` when unhosted). */
function hostMaterialOfSlot(
  state: SimulationController['state'],
  slot: number,
): number | undefined {
  if (slot < 0) return undefined;
  const spot = slot >> 1;
  const spotA = state.bonds.spotA[spot];
  if (spotA === undefined) return undefined;
  const hostSite = state.nuclei.site[spotA];
  if (hostSite === undefined) return undefined;
  return state.scene.materials[hostSite];
}

function oxideRegionCounts(
  state: SimulationController['state'],
  snap: GpuSnap,
): { freeOx: number; freedOx: number; semiInOxOrGate: number } {
  const width = state.scene.width;
  let freeOx = 0;
  let freedOx = 0;
  let semiInOxOrGate = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    const x = snap.electrons.x[i]!;
    const y = snap.electrons.y[i]!;
    const bound = snap.electrons.bound[i]!;
    if (bound === ElectronBoundState.Free) {
      if (x >= 10 && x < 22 && y >= 7 && y < 9) freeOx++;
      continue;
    }
    if (bound !== ElectronBoundState.Bound || y >= 9.0) continue;
    const hostMat = hostMaterialOfSlot(state, snap.electrons.slot[i]!);
    if (hostMat !== MaterialCode.Insulator) semiInOxOrGate++;
  }
  const bones = state.bonds;
  for (let sp = 0; sp < bones.spotCount; sp++) {
    const hostSite = state.nuclei.site[bones.spotA[sp]!]!;
    const si = hostSite % width;
    const sj = Math.floor(hostSite / width);
    if (si < 10 || si >= 22 || sj < 7 || sj >= 9) continue;
    if (state.scene.materials[sj * width + si] !== MaterialCode.Insulator) continue;
    const capacity = bones.spotCapacity?.[sp] ?? 0;
    for (let sub = 0; sub < capacity; sub++) {
      if (snap.slotOccupant[2 * sp + sub]! < 0) freedOx++;
    }
  }
  return { freeOx, freedOx, semiInOxOrGate };
}

/** Bound electrons whose host slot is oxide, with no x clip, above the `y = 7.125` counter. */
function insulatorHostedCount(state: SimulationController['state'], snap: GpuSnap): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
    if (snap.electrons.y[i]! < 7.125) continue;
    if (hostMaterialOfSlot(state, snap.electrons.slot[i]!) === MaterialCode.Insulator) count++;
  }
  return count;
}

async function runTier1ZeroBiasEquilibriumSeed(
  sceneId: string,
  seed: number,
  device: GPUDevice,
): Promise<{ meanI: number; maxEnergyRelDrift: number }> {
  const session = makeTier1Session(makeTier1Scene(sceneId, seed));
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    const engine = ctrl.gpuEngine!;
    const ctx = evaluatorContext(ctrl.state);
    const dt = ctrl.session.world.dt;
    const initial = await engine.readSnapshot();
    const e0 = snapshotEnergy(initial, ctx).total;
    let maxRelDrift = 0;
    let qAt2000 = 0;
    let qAt10000 = 0;
    for (let done = 0; done < 10_000; ) {
      const chunk = Math.min(100, 10_000 - done);
      engine.step(chunk);
      done += chunk;
      if (done % 25 === 0) {
        const snap = await engine.readSnapshot();
        if (done === 2_000) {
          qAt2000 = leftHalfActiveCharge(snap);
        }
        const e = snapshotEnergy(snap, ctx).total;
        if (Math.abs(e0) > 1e-12) {
          maxRelDrift = Math.max(maxRelDrift, Math.abs(e - e0) / Math.abs(e0));
        }
      }
    }
    qAt10000 = leftHalfActiveCharge(await engine.readSnapshot());
    return {
      meanI: Math.abs(qAt10000 - qAt2000) / (8_000 * dt),
      maxEnergyRelDrift: maxRelDrift,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runTier1BilateralOhmicSeed(
  species: 'donor' | 'acceptor',
  seed: number,
  device: GPUDevice,
): Promise<{ iPlus4: number; iMinus4: number; iZero: number }> {
  const measure = async (voltage: number): Promise<number> => {
    const probe: Probe = {
      id: 'i-mid',
      type: 'ammeter',
      label: 'I_mid',
      x0: 12,
      y0: 1,
      x1: 12,
      y1: 7,
    };
    const session = makeTier1Session(
      makeBilateralScene(species, seed, voltage),
      [probe],
      CANONICAL_BILATERAL_WORLD,
    );
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.session.running = true;
      ctrl.setSource(voltage, true);
      await advanceDcSteps(ctrl, 800);
      const engine = ctrl.gpuEngine!;
      const dt = ctrl.state.world.dt;
      const countStart = (await engine.readSnapshot()).counters[0]!;
      await advanceDcSteps(ctrl, 4_800);
      const countEnd = (await engine.readSnapshot()).counters[0]!;
      return (countEnd - countStart) / (4_800 * dt);
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };
  return {
    iPlus4: await measure(4),
    iMinus4: await measure(-4),
    iZero: await measure(0),
  };
}

async function runL07ExtrinsicDopingSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  iNCold: number;
  rhoNCold: number;
  rhoPCold: number;
  iN: number;
  iP: number;
  iInt: number;
  rhoNHot: number;
  rhoPHot: number;
  rhoNormNCold: number;
  rhoNormPCold: number;
  rhoNormNHot: number;
  rhoNormPHot: number;
  eNormNCold: number;
  eNormPCold: number;
  eNormNHot: number;
  eNormPHot: number;
}> {
  const preset = getExperimentById('f7b-extrinsic-doping');
  const dopedPatches = preset.steps?.[2]?.cellPatches ?? [];
  const run = async (
    voltage: number,
    intrinsicSiliconControl: boolean,
  ): Promise<{
    iN: number;
    iP: number;
    rhoN: number;
    rhoP: number;
    rhoNormN: number;
    rhoNormP: number;
    eNormN: number;
    eNormP: number;
  }> => {
    const session = new SimulationSession('f7b-extrinsic-doping');
    session.scene.seed = seed;
    if (!intrinsicSiliconControl) {
      applyPatchMaterials(session.scene, dopedPatches);
    }
    session.stepsPerFrame = 16;
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.session.stepsPerFrame = 16;
      ctrl.session.running = true;
      ctrl.setSource(voltage, true);
      await advanceDcSteps(ctrl, 1_600);
      const probes = ctrl.session.probes;
      const idxN = probes.findIndex((p) => p.label === 'I_n');
      const idxP = probes.findIndex((p) => p.label === 'I_p');
      const spf = Math.max(1, ctrl.session.stepsPerFrame);
      const windowFrames = Math.ceil(1_800 / spf);
      const dx = ctrl.state.world.dx;
      const sub = Math.round(1 / dx);
      const grid = ctrl.state.grid;
      const barRange = (sy0: number, sy1: number) => ({
        i0: sub * 29,
        i1: sub * 42,
        j0: sub * sy0,
        j1: sub * sy1,
      });
      const nBar = barRange(27, 34);
      const pBar = barRange(16, 23);
      const maxAbsOverNodes = (
        values: ArrayLike<number>,
        indexOf: (i: number, j: number) => number,
        range: { i0: number; i1: number; j0: number; j1: number },
        limitI?: number,
        limitJ?: number,
      ): number => {
        let maxAbs = 0;
        for (let j = range.j0; j <= range.j1; j++) {
          if (limitJ !== undefined && j > limitJ) continue;
          for (let i = range.i0; i <= range.i1; i++) {
            if (limitI !== undefined && i > limitI) continue;
            const v = Math.abs(values[indexOf(i, j)]!);
            if (v > maxAbs) maxAbs = v;
          }
        }
        return maxAbs;
      };
      const barNorm = (
        snap: GpuSnap,
        range: { i0: number; i1: number; j0: number; j1: number },
      ) => ({
        rhoNorm: maxAbsOverNodes(snap.rho, (i, j) => grid.indexRho(i, j), range),
        eNorm: Math.max(
          maxAbsOverNodes(snap.ex, (i, j) => grid.indexEx(i, j), range, grid.nx - 1),
          maxAbsOverNodes(snap.ey, (i, j) => grid.indexEy(i, j), range, undefined, grid.ny - 1),
        ),
      });
      let sumN = 0;
      let sumP = 0;
      let rhoN = 0;
      let rhoP = 0;
      let rhoNormN = 0;
      let rhoNormP = 0;
      let eNormN = 0;
      let eNormP = 0;
      let rhoSamples = 0;
      for (let f = 0; f < windowFrames; f++) {
        const diag = await ctrl.stepFrameSettled();
        sumN += evaluateProbe(probes[idxN]!, ctrl.state, diag, idxN);
        sumP += evaluateProbe(probes[idxP]!, ctrl.state, diag, idxP);
        if (f % 5 === 0) {
          const snap = await ctrl.gpuEngine!.readSnapshot();
          rhoN += meanRhoSites(snap.rho, grid.nx, 29, 42, 27, 34, dx);
          rhoP += meanRhoSites(snap.rho, grid.nx, 29, 42, 16, 23, dx);
          const nNorm = barNorm(snap, nBar);
          const pNorm = barNorm(snap, pBar);
          rhoNormN += nNorm.rhoNorm;
          rhoNormP += pNorm.rhoNorm;
          eNormN += nNorm.eNorm;
          eNormP += pNorm.eNorm;
          rhoSamples++;
        }
      }
      const denom = Math.max(1, windowFrames);
      const normDenom = Math.max(1, rhoSamples);
      return {
        iN: sumN / denom,
        iP: sumP / denom,
        rhoN: rhoN / normDenom,
        rhoP: rhoP / normDenom,
        rhoNormN: rhoNormN / normDenom,
        rhoNormP: rhoNormP / normDenom,
        eNormN: eNormN / normDenom,
        eNormP: eNormP / normDenom,
      };
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };

  const cold = await run(0, false);
  const hot = await run(6.0, false);
  const intrinsic = await run(6.0, true);
  return {
    iNCold: cold.iN,
    rhoNCold: cold.rhoN,
    rhoPCold: cold.rhoP,
    iN: hot.iN,
    iP: hot.iP,
    iInt: 0.5 * (intrinsic.iN + intrinsic.iP),
    rhoNHot: hot.rhoN,
    rhoPHot: hot.rhoP,
    rhoNormNCold: cold.rhoNormN,
    rhoNormPCold: cold.rhoNormP,
    rhoNormNHot: hot.rhoNormN,
    rhoNormPHot: hot.rhoNormP,
    eNormNCold: cold.eNormN,
    eNormPCold: cold.eNormP,
    eNormNHot: hot.eNormN,
    eNormPHot: hot.eNormP,
  };
}

function freeElectronsInVacuum(ctrl: SimulationController, snap: GpuSnap): number {
  const scene = ctrl.session.scene;
  let freeInVacuum = 0;
  const e = snap.electrons;
  for (let i = 0; i < e.x.length; i++) {
    if (e.bound[i] !== 0) continue;
    const si = Math.floor(e.x[i]!);
    const sj = Math.floor(e.y[i]!);
    if (si < 0 || sj < 0 || si >= scene.width || sj >= scene.height) {
      freeInVacuum++;
      continue;
    }
    if (siteMaterial(scene, si, sj) === MaterialCode.Vacuum) freeInVacuum++;
  }
  return freeInVacuum;
}

async function runL08SteadyDcSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  iFwd: number;
  iRev: number;
  fwdFreeInVacuum: number;
  revFreeInVacuum: number;
  fwdNetCrossings: number;
  revNetCrossings: number;
}> {
  const run = async (voltage: number): Promise<{
    meanI: number;
    freeInVacuum: number;
    netCrossings: number;
  }> => {
    const session = new SimulationSession('f8-pn-diode');
    session.scene.seed = seed;
    session.stepsPerFrame = 4;
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.session.stepsPerFrame = 4;
      ctrl.session.running = true;
      ctrl.setSource(voltage, true);
      await advanceDcSteps(ctrl, 1_600, 100);
      const idx = ctrl.session.probes.findIndex((p) => p.label === 'I_diode');
      const probe = ctrl.session.probes[idx]!;
      const ammeterIndex = ctrl.session.probes
        .filter((p) => p.type === 'ammeter')
        .findIndex((p) => p.id === probe.id);
      const spf = Math.max(1, ctrl.session.stepsPerFrame);
      const windowFrames = Math.ceil(1_000 / spf);
      const start = await ctrl.gpuEngine!.readSnapshot();
      let sum = 0;
      for (let f = 0; f < windowFrames; f++) {
        const diag = await ctrl.stepFrameSettled();
        sum += evaluateProbe(probe, ctrl.state, diag, idx);
      }
      const end = await ctrl.gpuEngine!.readSnapshot();
      return {
        meanI: sum / Math.max(1, windowFrames),
        freeInVacuum: freeElectronsInVacuum(ctrl, end),
        netCrossings: end.counters[ammeterIndex]! - start.counters[ammeterIndex]!,
      };
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };
  const fwd = await run(13.0);
  const rev = await run(-6.0);
  return {
    iFwd: fwd.meanI,
    iRev: rev.meanI,
    fwdFreeInVacuum: fwd.freeInVacuum,
    revFreeInVacuum: rev.freeInVacuum,
    fwdNetCrossings: fwd.netCrossings,
    revNetCrossings: rev.netCrossings,
  };
}

async function runL10MosfetSeed(
  seed: number,
  device: GPUDevice,
): Promise<{
  iDsOff: number;
  iDsOn: number;
  freeOx: number;
  freedOx: number;
  semiInOxOrGate: number;
  netOxRate: number;
}> {
  const run = async (
    vgs: number,
  ): Promise<{
    iDs: number;
    freeOx: number;
    freedOx: number;
    semiInOxOrGate: number;
    netOxRate: number;
  }> => {
    const session = new SimulationSession('f9-mosfet-transistor');
    session.scene.seed = seed;
    session.scene.source = { voltage: 2.5, on: true };
    session.lastGateVoltage = vgs;
    session.stepsPerFrame = 4;
    session.probes.push({
      id: 'c-ox-7125',
      type: 'ammeter',
      label: 'I_ox7125',
      x0: 0,
      y0: 7.125,
      x1: 32,
      y1: 7.125,
    });
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.session.stepsPerFrame = 4;
      ctrl.session.running = true;
      ctrl.setSource(2.5, true);
      ctrl.setGateVoltage(vgs);
      const engine = ctrl.gpuEngine!;
      const probeIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_drain');
      const ammeterIndex = ctrl.session.probes
        .filter((p) => p.type === 'ammeter')
        .findIndex((p) => p.id === 'c-ox-7125');
      const spf = Math.max(1, ctrl.session.stepsPerFrame);
      const windowFrames = Math.ceil(600 / spf);
      const dt = ctrl.state.world.dt;
      await advanceDcSteps(ctrl, 400);
      const startSnap = await engine.readSnapshot();
      const countStart = startSnap.counters[ammeterIndex]!;
      const dInsStart = insulatorHostedCount(ctrl.state, startSnap);
      let sumI = 0;
      let freeOx = 0;
      let freedOx = 0;
      let semiInOxOrGate = 0;
      for (let f = 0; f < windowFrames; f++) {
        const diag = await ctrl.stepFrameSettled();
        sumI += evaluateProbe(ctrl.session.probes[probeIdx]!, ctrl.state, diag, probeIdx);
        if (f % 5 === 0) {
          const snap = await engine.readSnapshot();
          const counts = oxideRegionCounts(ctrl.state, snap);
          freeOx = Math.max(freeOx, counts.freeOx);
          freedOx = Math.max(freedOx, counts.freedOx);
          semiInOxOrGate = Math.max(semiInOxOrGate, counts.semiInOxOrGate);
        }
      }
      const endSnap = await engine.readSnapshot();
      const countEnd = endSnap.counters[ammeterIndex]!;
      const dInsEnd = insulatorHostedCount(ctrl.state, endSnap);
      const netOxRate =
        Math.abs(countEnd - countStart - (dInsEnd - dInsStart)) /
        (Math.max(1, windowFrames) * spf * dt);
      return {
        iDs: sumI / Math.max(1, windowFrames),
        freeOx,
        freedOx,
        semiInOxOrGate,
        netOxRate,
      };
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };

  const off = await run(0);
  const on = await run(7.5);
  return {
    iDsOff: off.iDs,
    iDsOn: on.iDs,
    freeOx: Math.max(off.freeOx, on.freeOx),
    freedOx: Math.max(off.freedOx, on.freedOx),
    semiInOxOrGate: Math.max(off.semiInOxOrGate, on.semiInOxOrGate),
    netOxRate: Math.max(off.netOxRate, on.netOxRate),
  };
}

function countFreeElectronsInRect(
  snap: GpuSnap,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Free) continue;
    const x = snap.electrons.x[i]!;
    const y = snap.electrons.y[i]!;
    if (x >= x0 && x < x1 && y >= y0 && y < y1) count++;
  }
  return count;
}

function countVacantActiveSlotsInRect(
  state: SimulationController['state'],
  snap: { slotOccupant: ArrayLike<number> },
  x0: number,
  x1: number,
  y0: number,
  y1: number,
): number {
  const width = state.scene.width;
  const bonds = state.bonds;
  let count = 0;
  for (let sp = 0; sp < bonds.spotCount; sp++) {
    const hostSite = state.nuclei.site[bonds.spotA[sp]!]!;
    const si = hostSite % width;
    const sj = Math.floor(hostSite / width);
    if (si < x0 || si >= x1 || sj < y0 || sj >= y1) continue;
    const capacity = bonds.spotCapacity?.[sp] ?? 0;
    for (let sub = 0; sub < capacity; sub++) {
      if (snap.slotOccupant[2 * sp + sub]! < 0) count++;
    }
  }
  return count;
}

function insulatorHostedAboveCount(
  state: SimulationController['state'],
  snap: GpuSnap,
  yLine: number,
): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
    if (snap.electrons.y[i]! < yLine) continue;
    if (hostMaterialOfSlot(state, snap.electrons.slot[i]!) === MaterialCode.Insulator) count++;
  }
  return count;
}

function mosfet70x40OxideCounts(
  state: SimulationController['state'],
  snap: GpuSnap,
): { freeOx: number; freedOx: number; semiInOxOrGate: number } {
  let freeOx = 0;
  let semiInOxOrGate = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    const bound = snap.electrons.bound[i]!;
    const x = snap.electrons.x[i]!;
    const y = snap.electrons.y[i]!;
    if (bound === ElectronBoundState.Free) {
      if (x >= 28 && x < 42 && y >= 25 && y < 27) freeOx++;
      continue;
    }
    if (bound !== ElectronBoundState.Bound) continue;
    if (y >= 25.0 && x >= 27 && x < 43) {
      const hostMat = hostMaterialOfSlot(state, snap.electrons.slot[i]!);
      if (hostMat !== MaterialCode.Insulator) semiInOxOrGate++;
    }
  }
  const freedOx = countVacantActiveSlotsInRect(state, snap, 28, 42, 25, 27);
  return { freeOx, freedOx, semiInOxOrGate };
}

function makeMosfet70x40Session(seed: number, vDs: number): SimulationSession {
  const session = new SimulationSession('f9-mosfet-transistor');
  session.scene = buildMosfet70x40Planar8IonScene(seed, vDs);
  session.world = resolveWorldSettings({ ...DEFAULT_WORLD, ...CANONICAL_LESSON_WORLD });
  session.probes = MOSFET_70X40_PROBES.map((probe) => ({ ...probe }));
  session.lastGateVoltage = 0.0;
  session.stepsPerFrame = 4;
  session.running = false;
  return session;
}

async function runMosfet70x40Window(
  ctrl: SimulationController,
  vgs: number,
  warmSteps: number,
  windowSteps: number,
): Promise<Mosfet70x40WindowSummary> {
  ctrl.session.running = true;
  ctrl.setGateVoltage(vgs);
  if (warmSteps > 0) await advanceDcSteps(ctrl, warmSteps, 100);

  const engine = ctrl.gpuEngine!;
  const spf = Math.max(1, ctrl.session.stepsPerFrame);
  const windowFrames = Math.ceil(windowSteps / spf);
  const dt = ctrl.state.world.dt;
  const dtWin = windowFrames * spf * dt;
  const probes = ctrl.session.probes;
  const vChannelIdx = probes.findIndex((p) => p.label === 'V_channel');
  const vGsIdx = probes.findIndex((p) => p.label === 'V_gs');
  const iDsProbeIdx = probes.findIndex((p) => p.id === 'i-ds');
  const ammeterIndex = (id: string): number =>
    probes.filter((p) => p.type === 'ammeter').findIndex((p) => p.id === id);
  const iDsAmmeterIdx = ammeterIndex('i-ds');
  const chAmmeterIdx = ammeterIndex('ch-35');
  const oxLoAmmeterIdx = ammeterIndex('ox-lo');
  const oxHiAmmeterIdx = ammeterIndex('ox-hi');

  const startSnap = await engine.readSnapshot();
  const cIdsStart = startSnap.counters[iDsAmmeterIdx]!;
  const cChStart = startSnap.counters[chAmmeterIdx]!;
  const cOxLoStart = startSnap.counters[oxLoAmmeterIdx]!;
  const cOxHiStart = startSnap.counters[oxHiAmmeterIdx]!;
  const insLoStart = insulatorHostedAboveCount(ctrl.state, startSnap, 25.125);
  const insHiStart = insulatorHostedAboveCount(ctrl.state, startSnap, 26.9375);

  let freeOx = 0;
  let freedOx = 0;
  let semiInOxOrGate = 0;
  const startCounts = mosfet70x40OxideCounts(ctrl.state, startSnap);
  freeOx = Math.max(freeOx, startCounts.freeOx);
  freedOx = Math.max(freedOx, startCounts.freedOx);
  semiInOxOrGate = Math.max(semiInOxOrGate, startCounts.semiInOxOrGate);
  let channelFreeSum = countFreeElectronsInRect(startSnap, 30, 40, 23, 25);
  let channelFreeSamples = 1;

  let sumIDs = 0;
  let sumVChannel = 0;
  let sumVGs = 0;
  for (let f = 0; f < windowFrames; f++) {
    const diag = await ctrl.stepFrameSettled();
    sumIDs += evaluateProbe(probes[iDsProbeIdx]!, ctrl.state, diag, iDsProbeIdx);
    sumVChannel += evaluateProbe(probes[vChannelIdx]!, ctrl.state, diag, vChannelIdx);
    sumVGs += evaluateProbe(probes[vGsIdx]!, ctrl.state, diag, vGsIdx);
    if ((f + 1) % 25 === 0) {
      const snap = await engine.readSnapshot();
      channelFreeSum += countFreeElectronsInRect(snap, 30, 40, 23, 25);
      channelFreeSamples++;
      const counts = mosfet70x40OxideCounts(ctrl.state, snap);
      freeOx = Math.max(freeOx, counts.freeOx);
      freedOx = Math.max(freedOx, counts.freedOx);
      semiInOxOrGate = Math.max(semiInOxOrGate, counts.semiInOxOrGate);
    }
  }

  const endSnap = await engine.readSnapshot();
  const endCounts = mosfet70x40OxideCounts(ctrl.state, endSnap);
  freeOx = Math.max(freeOx, endCounts.freeOx);
  freedOx = Math.max(freedOx, endCounts.freedOx);
  semiInOxOrGate = Math.max(semiInOxOrGate, endCounts.semiInOxOrGate);
  const cIdsEnd = endSnap.counters[iDsAmmeterIdx]!;
  const cChEnd = endSnap.counters[chAmmeterIdx]!;
  const cOxLoEnd = endSnap.counters[oxLoAmmeterIdx]!;
  const cOxHiEnd = endSnap.counters[oxHiAmmeterIdx]!;
  const chCrossDelta = cChEnd - cChStart;
  const iDsExact = (cIdsEnd - cIdsStart) / dtWin;
  const iCh = -chCrossDelta / dtWin;
  const dInsLo = insulatorHostedAboveCount(ctrl.state, endSnap, 25.125) - insLoStart;
  const dInsHi = insulatorHostedAboveCount(ctrl.state, endSnap, 26.9375) - insHiStart;
  const iGate25125 = Math.abs((cOxLoEnd - cOxLoStart) - dInsLo) / dtWin;
  const iGate269375 = Math.abs((cOxHiEnd - cOxHiStart) - dInsHi) / dtWin;
  const pBodyHolesEnd = countVacantActiveSlotsInRect(ctrl.state, endSnap, 30, 40, 19, 23);

  return {
    vgs,
    warmSteps,
    windowSteps,
    iDsProbe: sumIDs / Math.max(1, windowFrames),
    iDsExact,
    iCh,
    chCrossDelta,
    vChannel: sumVChannel / Math.max(1, windowFrames),
    vGs: sumVGs / Math.max(1, windowFrames),
    freeOx,
    freedOx,
    semiInOxOrGate,
    iGate25125,
    iGate269375,
    pBodyHolesEnd,
    channelFreeMean: channelFreeSum / Math.max(1, channelFreeSamples),
  };
}

async function runMosfet70x40SteadySeed(
  seed: number,
  device: GPUDevice,
): Promise<{ off: Mosfet70x40WindowSummary; on: Mosfet70x40WindowSummary }> {
  const run = async (vgs: number): Promise<Mosfet70x40WindowSummary> => {
    const session = makeMosfet70x40Session(seed, 6.0);
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      return await runMosfet70x40Window(ctrl, vgs, 1_600, 1_200);
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };
  const off = await run(0.0);
  const on = await run(7.0);
  return { off, on };
}

async function runMosfet70x40SequentialSeed(
  seed: number,
  device: GPUDevice,
): Promise<{ steps: Mosfet70x40WindowSummary[] }> {
  const session = makeMosfet70x40Session(seed, 6.0);
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    const steps: Mosfet70x40WindowSummary[] = [];
    for (const vgs of [0.0, 2.0, 7.0, 7.0]) {
      steps.push(await runMosfet70x40Window(ctrl, vgs, 1_600, 600));
    }
    return { steps };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runMetalTempSweepSeed(
  seed: number,
  device: GPUDevice,
): Promise<{ iCold: number; iHot: number; meanFreeCold: number; meanFreeHot: number }> {
  const run = async (temperature: number): Promise<{ i: number; meanFree: number }> => {
    const session = new SimulationSession('f6-metal-temperature');
    session.scene.seed = seed;
    session.scene.source = { voltage: 3.0, on: true };
    session.world.surroundingsTemperature = temperature;
    const ctrl = new SimulationController({ session });
    try {
      await ctrl.rebuildEngines(device);
      ctrl.session.running = true;
      const idx = ctrl.session.probes.findIndex((p) => p.label === 'I_metal');
      const spf = Math.max(1, ctrl.session.stepsPerFrame);
      const warmFrames = Math.ceil(400 / spf);
      const windowFrames = Math.ceil(1_200 / spf);
      let sumI = 0;
      let freeSum = 0;
      let freeSamples = 0;
      for (let f = 0; f < warmFrames + windowFrames; f++) {
        const diag = await ctrl.stepFrameSettled();
        if (f < warmFrames) continue;
        sumI += evaluateProbe(ctrl.session.probes[idx]!, ctrl.state, diag, idx);
        if ((f - warmFrames) % 10 === 0) {
          const snap = await ctrl.gpuEngine!.readSnapshot();
          let free = 0;
          for (let k = 0; k < snap.electrons.bound.length; k++) {
            if (snap.electrons.bound[k] === ElectronBoundState.Free) free++;
          }
          freeSum += free;
          freeSamples++;
        }
      }
      return {
        i: Math.abs(sumI / Math.max(1, windowFrames)),
        meanFree: freeSum / Math.max(1, freeSamples),
      };
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  };

  const cold = await run(0.25);
  const hot = await run(0.85);
  return {
    iCold: cold.i,
    iHot: hot.i,
    meanFreeCold: cold.meanFree,
    meanFreeHot: hot.meanFree,
  };
}

function buildRcScene(scene: RcSceneId, seed: number, drive: RcDriveSpec): RcSceneBuild {
  return scene === 'f10-rc-lowpass'
    ? buildRcLowPassScene(seed, drive)
    : buildRcHighPassScene(seed, drive);
}

function createRcSession(build: RcSceneBuild): SimulationSession {
  const session = new SimulationSession('sandbox-editor');
  session.scene = build.scene;
  session.probes = build.probes.map((probe) => ({ ...probe }));
  session.world = resolveWorldSettings(DEFAULT_WORLD);
  session.worldOverrides = undefined;
  session.lastGateVoltage = undefined;
  session.stepsPerFrame = 4;
  session.running = false;
  return session;
}

function dftAmplitude(
  times: readonly number[],
  values: readonly number[],
  frequency: number,
): number {
  const n = values.length;
  if (n === 0) return Number.NaN;
  let meanValue = 0;
  for (let k = 0; k < n; k++) meanValue += values[k]!;
  meanValue /= n;
  let re = 0;
  let im = 0;
  for (let k = 0; k < n; k++) {
    const centered = values[k]! - meanValue;
    const phase = 2 * Math.PI * frequency * times[k]!;
    re += centered * Math.cos(phase);
    im -= centered * Math.sin(phase);
  }
  return (2 / n) * Math.hypot(re, im);
}

function sampleRange(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return max - min;
}

function rcTau63(vStep: readonly number[], target: number, frameTime: number): number {
  const n = vStep.length;
  if (n === 0) return Number.NaN;
  if (vStep[0]! >= target) return frameTime;
  for (let j = 1; j < n; j++) {
    const prev = vStep[j - 1]!;
    const cur = vStep[j]!;
    if (cur >= target) {
      const dv = cur - prev;
      if (dv <= 0) return (j + 1) * frameTime;
      return j * frameTime + ((target - prev) / dv) * frameTime;
    }
  }
  return Number.NaN;
}

function rcLpBoundAboveCount(snap: GpuSnap): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
    const x = snap.electrons.x[i]!;
    const y = snap.electrons.y[i]!;
    if (x >= 53 && x <= 65 && y >= 32) count++;
  }
  return count;
}

function rcHpBoundRightCount(snap: GpuSnap): number {
  let count = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
    const x = snap.electrons.x[i]!;
    const y = snap.electrons.y[i]!;
    if (x > 48 && y >= 27 && y <= 37) count++;
  }
  return count;
}

export async function runRcAcJob(
  device: GPUDevice,
  sceneId: RcSceneId,
  frequency: number,
  seed: number,
): Promise<{
  gain: number;
  ampIn: number;
  ampOut: number;
  vppFundIn: number;
  vppFundOut: number;
  vppRawIn: number;
  vppRawOut: number;
  gaugeRelDiff: number | null;
}> {
  const drive: RcDriveSpec = {
    mode: 'ac',
    peakVoltage: RC_AC_PEAK_VOLTAGE,
    frequency,
  };
  const build = buildRcScene(sceneId, seed, drive);
  const session = createRcSession(build);
  const lowFreq = frequency <= 0.01;
  const spf = lowFreq ? RC_AC_LOW_FREQ_STEPS_PER_FRAME : RC_AC_HIGH_FREQ_STEPS_PER_FRAME;
  const windowSteps = lowFreq ? RC_AC_LOW_FREQ_WINDOW_STEPS : RC_AC_HIGH_FREQ_WINDOW_STEPS;
  session.stepsPerFrame = spf;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.syncGpuProbes();
    ctrl.session.running = true;
    const probes = ctrl.session.probes;
    const vInIdx = probes.findIndex((p) => p.label === 'V_in');
    const vOutIdx = probes.findIndex((p) => p.label === 'V_out');
    if (vInIdx < 0 || vOutIdx < 0) {
      throw new Error(`RC AC job missing V_in/V_out probes on ${sceneId}`);
    }
    const capProbe = probes[vOutIdx]!;
    if (capProbe.type !== 'voltmeter') {
      throw new Error('RC AC job V_out probe is not a voltmeter');
    }
    const warmFrames = Math.round(RC_AC_WARM_STEPS / spf);
    const windowFrames = Math.round(windowSteps / spf);
    const times: number[] = [];
    const vInValues: number[] = [];
    const vOutValues: number[] = [];
    const gaugeTimes: number[] = [];
    const gaugePhi: number[] = [];
    const gaugeEdl: number[] = [];

    for (let f = 1; f <= warmFrames + windowFrames; f++) {
      const diag = await ctrl.stepFrameSettled();
      if (!diag) throw new Error(`RC AC job ${sceneId} f=${frequency} returned null diagnostics`);
      if (f <= warmFrames) continue;
      const m = f - warmFrames;
      const t = ctrl.simTime;
      const vIn = diag.probeResults[vInIdx] ?? 0;
      const vOut = diag.probeResults[vOutIdx] ?? 0;
      times.push(t);
      vInValues.push(vIn);
      vOutValues.push(vOut);
      if (
        sceneId === 'f10-rc-lowpass' &&
        lowFreq &&
        m % RC_GAUGE_SAMPLE_EVERY_FRAMES === 0
      ) {
        const snap = await ctrl.gpuEngine!.readSnapshot();
        if (!snap.phi) throw new Error('RC LP gauge snapshot missing phi');
        ctrl.state.grid.phi.set(snap.phi);
        const dPhi =
          ctrl.state.grid.samplePhi(capProbe.bx, capProbe.by) -
          ctrl.state.grid.samplePhi(capProbe.ax, capProbe.ay);
        gaugeTimes.push(t);
        gaugePhi.push(dPhi);
        gaugeEdl.push(vOut);
      }
    }

    const ampIn = dftAmplitude(times, vInValues, frequency);
    const ampOut = dftAmplitude(times, vOutValues, frequency);
    const gain = ampOut / ampIn;
    let gaugeRelDiff: number | null = null;
    if (gaugePhi.length > 0) {
      const ampPhi = dftAmplitude(gaugeTimes, gaugePhi, frequency);
      const ampEdl40 = dftAmplitude(gaugeTimes, gaugeEdl, frequency);
      gaugeRelDiff = Math.abs(ampPhi - ampEdl40) / Math.max(1e-9, ampEdl40);
    }
    return {
      gain,
      ampIn,
      ampOut,
      vppFundIn: 2 * ampIn,
      vppFundOut: 2 * ampOut,
      vppRawIn: sampleRange(vInValues),
      vppRawOut: sampleRange(vOutValues),
      gaugeRelDiff,
    };
  } finally {
    if (ctrl.gpuEngine) {
      ctrl.gpuEngine.destroy();
      ctrl.gpuEngine = null;
    }
    resetMaterialsToDefault();
  }
}

export async function runRcDcJob(
  device: GPUDevice,
  sceneId: RcSceneId,
  seed: number,
): Promise<{
  tau63: number;
  fc: number;
  vCapFinal: number;
  vOutDc: number;
  iInExact: number;
  condCrossPerStep: number;
  sagPct: number;
  freedSlots: number;
}> {
  const drive: RcDriveSpec = { mode: 'dc', voltage: RC_DC_VOLTAGE };
  const build = buildRcScene(sceneId, seed, drive);
  const session = createRcSession(build);
  session.stepsPerFrame = RC_DC_STEPS_PER_FRAME;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.syncGpuProbes();
    ctrl.session.running = true;
    const probes = ctrl.session.probes;
    const vOutIdx = probes.findIndex((p) => p.label === 'V_out');
    const capLabel = sceneId === 'f10-rc-lowpass' ? 'V_out' : 'V_cap';
    const capProbeIdx = probes.findIndex((p) => p.label === capLabel);
    const ammeters = probes.filter((p) => p.type === 'ammeter');
    const inCounterIdx = ammeters.findIndex((p) => p.label === 'I_in');
    const midCounterIdx = ammeters.findIndex((p) => p.label === 'I_mid');
    if (
      vOutIdx < 0 ||
      capProbeIdx < 0 ||
      inCounterIdx < 0 ||
      midCounterIdx < 0
    ) {
      throw new Error(`RC DC job missing probes on ${sceneId}`);
    }

    const vStep: number[] = [];
    let lastWarmDiag: Awaited<ReturnType<SimulationController['stepFrameSettled']>> = null;
    for (let f = 1; f <= RC_DC_WARM_FRAMES; f++) {
      lastWarmDiag = await ctrl.stepFrameSettled();
      if (!lastWarmDiag) {
        throw new Error(`RC DC job ${sceneId} warm frame ${f} returned null diagnostics`);
      }
      vStep.push(lastWarmDiag.probeResults[capProbeIdx] ?? 0);
    }
    if (!lastWarmDiag) {
      throw new Error(`RC DC job ${sceneId} produced no warm diagnostics`);
    }
    const snapWarm = await ctrl.gpuEngine!.readSnapshot();
    const cMidWarm = lastWarmDiag.counters[midCounterIdx] ?? 0;

    const q: number[] = [];
    const vCap: number[] = [];
    const vOut: number[] = [];
    let lastDiag: Awaited<ReturnType<SimulationController['stepFrameSettled']>> = lastWarmDiag;
    for (let m = 1; m <= RC_DC_BLOCK_FRAMES; m++) {
      lastDiag = await ctrl.stepFrameSettled();
      if (!lastDiag) {
        throw new Error(`RC DC job ${sceneId} block frame ${m} returned null diagnostics`);
      }
      q.push(-(lastDiag.counters[inCounterIdx] ?? 0));
      vCap.push(lastDiag.probeResults[capProbeIdx] ?? 0);
      vOut.push(lastDiag.probeResults[vOutIdx] ?? 0);
    }
    if (!lastDiag) {
      throw new Error(`RC DC job ${sceneId} produced no block diagnostics`);
    }
    const snapEnd = await ctrl.gpuEngine!.readSnapshot();
    const cMidEnd = lastDiag.counters[midCounterIdx] ?? 0;

    const vCapEarly = mean(vCap.slice(0, 400));
    const vCapLate = mean(vCap.slice(400, 800));
    const invCapEarly = Math.abs(vCapEarly);
    const sagPct =
      ((invCapEarly - Math.abs(vCapLate)) / Math.max(1e-6, invCapEarly)) * 100;
    const spf = Math.max(1, ctrl.session.stepsPerFrame);
    const dt = ctrl.session.world.dt;
    const frameTime = spf * dt;
    const t63 = rcTau63(vStep, RC_TAU63_TARGET * vCapLate, frameTime);
    const fc = 1 / (2 * Math.PI * t63);
    const qEarly = mean(q.slice(0, 400));
    const qLate = mean(q.slice(400, 800));
    const iInExact = (qLate - qEarly) / (400 * spf * dt);
    const vOutDc = mean(vOut);
    const condCrossPerStep =
      sceneId === 'f10-rc-lowpass'
        ? Math.abs(
            cMidEnd -
              cMidWarm -
              (rcLpBoundAboveCount(snapEnd) - rcLpBoundAboveCount(snapWarm)),
          ) / RC_DC_BLOCK_STEPS
        : Math.abs(
            cMidEnd -
              cMidWarm +
              (rcHpBoundRightCount(snapEnd) - rcHpBoundRightCount(snapWarm)),
          ) / RC_DC_BLOCK_STEPS;
    return {
      tau63: t63,
      fc,
      vCapFinal: vCapLate,
      vOutDc,
      iInExact,
      condCrossPerStep,
      sagPct,
      freedSlots: l04FreedSlotCount(ctrl, snapEnd),
    };
  } finally {
    if (ctrl.gpuEngine) {
      ctrl.gpuEngine.destroy();
      ctrl.gpuEngine = null;
    }
    resetMaterialsToDefault();
  }
}

/** Steps a GPU engine in `<= 100`-step chunks, draining the queue after each chunk. */
export async function stepDrained(
  gpu: WebGPUEngine,
  totalSteps: number,
  chunk = 100,
): Promise<void> {
  let done = 0;
  while (done < totalSteps) {
    const k = Math.min(chunk, totalSteps - done);
    gpu.step(k);
    done += k;
    await gpu.state.device.queue.onSubmittedWorkDone();
  }
}

const ENSEMBLE_WORLD: Partial<WorldSettings> = {
  c: 5,
  dx: 0.5,
  dt: 0.025,
  coreRadius: 0.5,
  dampedWall: true,
  mirrorBoundaryCore: false,
  latticeScattering: 'full',
  heatExchangeRate: 0,
  fermiPressure: 0.6,
  coreRepulsion: 0.45,
  surroundingsTemperature: 0.25,
  pumpRate: 0,
};

const UNDAMPED_FULL_WORLD: Partial<WorldSettings> = {
  dampedWall: false,
  mirrorBoundaryCore: false,
  latticeScattering: 'full',
  c: 10,
  coreRepulsion: 2.0,
  coreRadius: 0.3,
  heatExchangeRate: 0,
  surroundingsTemperature: 0.5,
};

const TIER1_BONDS_V14_GEOMETRIES: readonly Tier1BondsGeometry[] = [
  'Metal|Si',
  'MADM',
  'NP',
  'Si|Ins',
];
const V14_BATCH_STEPS = 25;

const TIER1_CONSERVATION_F63_SEEDS = [11, 12, 13] as const;

function subBoxBridgeShare(scene: Scene, world: WorldSettings, box: YeeSubBox): number {
  const drive = buildElectrodeDriveData(scene, world);
  const nx = Math.round(scene.width / world.dx);
  const ny = Math.round(scene.height / world.dx);
  const strideEy = nx + 1;
  const nEx = nx * (ny + 1);
  let total = 0;
  let onBox = 0;
  for (const branch of drive.branches) {
    for (const edge of branch.edges) {
      const g2 = edge.gVal * edge.gVal;
      total += g2;
      let onFace = false;
      if (edge.edgeIdx < nEx) {
        const i = edge.edgeIdx % nx;
        const j = Math.floor(edge.edgeIdx / nx);
        onFace = (j === box.j0 || j === box.j1) && i >= box.i0 && i < box.i1;
      } else {
        const k = edge.edgeIdx - nEx;
        const i = k % strideEy;
        const j = Math.floor(k / strideEy);
        onFace = (i === box.i0 || i === box.i1) && j >= box.j0 && j < box.j1;
      }
      if (onFace) onBox += g2;
    }
  }
  return total > 0 ? onBox / total : 0;
}

function slidingEndpoints(
  U: readonly number[],
  phi: readonly number[],
  bath: readonly number[],
  dtSpan: number,
  kBlock: number,
): { dU: number; intPoynting: number; intBath: number; balanceError: number } {
  const samples = U.length - 1;
  let dUSum = 0;
  let phiSum = 0;
  let bathSum = 0;
  for (let tau = 0; tau < kBlock; tau++) {
    const end = samples - kBlock + 1 + tau;
    dUSum += U[end]! - U[tau]!;
    let intPhi = 0.5 * (phi[tau]! + phi[end]!);
    let intBath = 0.5 * (bath[tau]! + bath[end]!);
    for (let k = tau + 1; k < end; k++) {
      intPhi += phi[k]!;
      intBath += bath[k]!;
    }
    phiSum += intPhi * dtSpan;
    bathSum += intBath * dtSpan;
  }
  const dU = dUSum / kBlock;
  const intPoynting = phiSum / kBlock;
  const intBath = bathSum / kBlock;
  const denom = Math.max(Math.abs(intPoynting), Math.abs(dU + intBath));
  return {
    dU,
    intPoynting,
    intBath,
    balanceError: denom > 0 ? Math.abs(intPoynting - (dU + intBath)) / denom : Infinity,
  };
}

function meanFarVx(bound: Uint32Array, x: Float32Array, vx: Float32Array): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < bound.length; i++) {
    if (bound[i] === 0 && x[i]! >= 36 && x[i]! < 46) {
      sum += vx[i]!;
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

function rcSampleMean(values: readonly number[]): number {
  let sum = 0;
  for (const value of values) sum += value;
  return sum / Math.max(1, values.length);
}

function rcDftFundAmp(values: readonly number[], fAc: number, frameDt: number): number {
  const n = values.length;
  if (n === 0) return Number.NaN;
  const meanValue = rcSampleMean(values);
  let re = 0;
  let im = 0;
  for (let k = 0; k < n; k++) {
    const angle = 2 * Math.PI * fAc * (k * frameDt);
    re += (values[k]! - meanValue) * Math.cos(angle);
    im -= (values[k]! - meanValue) * Math.sin(angle);
  }
  return (2 / Math.max(1, n)) * Math.hypot(re, im);
}

async function runF3EnergyThroughFieldSeed(
  seed: number,
  device: GPUDevice,
): Promise<{ bridgeShare: number; intPoynting: number; intBath: number; balanceError: number }> {
  const box: YeeSubBox = { i0: 38, i1: 102, j0: 49, j1: 57 };
  const session = new SimulationSession('f3-energy-through-field');
  session.scene.seed = seed;
  session.setSourceVoltage(8.0);
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    const bridgeShare = subBoxBridgeShare(session.scene, session.world, box);
    for (let f = 0; f < 200; f++) {
      await ctrl.stepFrameSettled();
    }
    const ctx = evaluatorContext(ctrl.state);
    const gpu = ctrl.gpuEngine!;
    const samples = 300;
    const U: number[] = [];
    const phi: number[] = [];
    const bath: number[] = [];
    for (let k = 0; k <= samples; k++) {
      if (k > 0) await stepDrained(gpu, 4, 100);
      const snap = await gpu.readSnapshot();
      const energy = subBoxEnergyAndBathPower(snap, ctx, box);
      U.push(energy.total);
      phi.push(yeeSubBoxInwardPoyntingPower(snap, ctx, box));
      bath.push(energy.bathPower);
    }
    const balance = slidingEndpoints(U, phi, bath, 4 * session.world.dt, 25);
    return {
      bridgeShare,
      intPoynting: balance.intPoynting,
      intBath: balance.intBath,
      balanceError: balance.balanceError,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runL02PoyntingSmoothnessSeed(
  seed: number,
  device: GPUDevice,
): Promise<{ meanS: number; cv: number; maxOverMean: number }> {
  const box: YeeSubBox = { i0: 40, i1: 100, j0: 41, j1: 51 };
  const session = new SimulationSession('f2-field-before-flow');
  session.scene.seed = seed;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    await ctrl.applyLessonStep(1);
    if (ctrl.session.sceneDirtyForRebuild) {
      await ctrl.rebuildEngines(device);
      ctrl.session.running = true;
    }
    for (let f = 0; f < 200; f++) {
      await ctrl.stepFrameSettled();
    }
    const ctx = evaluatorContext(ctrl.state);
    const samples: number[] = [];
    for (let k = 0; k < 30; k++) {
      for (let f = 0; f < 5; f++) {
        await ctrl.stepFrameSettled();
      }
      const snap = await ctrl.gpuEngine!.readSnapshot();
      samples.push(Math.abs(yeeSubBoxInwardPoyntingPower(snap, ctx, box)));
    }
    const meanS = samples.reduce((a, b) => a + b, 0) / samples.length;
    const variance =
      samples.reduce((a, b) => a + (b - meanS) ** 2, 0) / (samples.length - 1);
    return {
      meanS,
      cv: Math.sqrt(variance) / meanS,
      maxOverMean: Math.max(...samples) / meanS,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runL07StoryboardGaussJob(device: GPUDevice): Promise<{
  morphGaussDiffs: number[];
  stepEndGauss: number[];
  barRhoNorms: number[];
  barENorms: number[];
  rhoN: number;
  rhoP: number;
  rhoSamples: number;
  nRhoNorm: number;
  pRhoNorm: number;
  eNorm: number;
}> {
  const session = new SimulationSession('f7b-extrinsic-doping');
  session.scene.seed = 1;
  session.stepsPerFrame = 4;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    const morphGaussDiffs: number[] = [];
    const stepEndGauss: number[] = [];
    const barRhoNorms: number[] = [];
    const barENorms: number[] = [];
    let rhoNSum = 0;
    let rhoPSum = 0;
    let rhoSamples = 0;
    let nRhoNorm = Infinity;
    let pRhoNorm = Infinity;
    let eNorm = Infinity;
    const maxAbs = (values: readonly number[]): number => {
      let m = 0;
      for (const v of values) m = Math.max(m, Math.abs(v));
      return m;
    };
    for (let s = 0; s < 4; s++) {
      if (s === 1 || s === 2) {
        await ctrl.gpuEngine!.syncTo(ctrl.state);
        const preMorphGauss = gaussError(ctrl.state.grid);
        await ctrl.applyLessonStep(s);
        await ctrl.gpuEngine!.syncTo(ctrl.state);
        const postMorphGauss = gaussError(ctrl.state.grid);
        morphGaussDiffs.push(Math.abs(postMorphGauss - preMorphGauss));
      } else {
        await ctrl.applyLessonStep(s);
      }
      for (let f = 0; f < 200; f++) {
        await ctrl.stepFrameSettled();
      }
      for (let f = 0; f < 150; f++) {
        await ctrl.stepFrameSettled();
        if (s === 3 && f % 5 === 0) {
          const snap = await ctrl.gpuEngine!.readSnapshot();
          const grid = ctrl.state.grid;
          const sub = Math.round(1 / ctrl.state.world.dx);
          const nRho: number[] = [];
          const pRho: number[] = [];
          const eNormValues: number[] = [];
          for (let j = sub * 27; j <= sub * 34; j++) {
            for (let i = sub * 29; i <= sub * 42; i++) {
              nRho.push(snap.rho[grid.indexRho(i, j)]!);
              if (i < grid.nx) eNormValues.push(snap.ex[grid.indexEx(i, j)]!);
              if (j < grid.ny) eNormValues.push(snap.ey[grid.indexEy(i, j)]!);
            }
          }
          for (let j = sub * 16; j <= sub * 23; j++) {
            for (let i = sub * 29; i <= sub * 42; i++) {
              pRho.push(snap.rho[grid.indexRho(i, j)]!);
              if (i < grid.nx) eNormValues.push(snap.ex[grid.indexEx(i, j)]!);
              if (j < grid.ny) eNormValues.push(snap.ey[grid.indexEy(i, j)]!);
            }
          }
          nRhoNorm = Math.min(nRhoNorm, maxAbs(nRho));
          pRhoNorm = Math.min(pRhoNorm, maxAbs(pRho));
          eNorm = Math.min(eNorm, maxAbs(eNormValues));
          rhoNSum += meanRhoSites(snap.rho, grid.nx, 29, 42, 27, 34, ctrl.state.world.dx);
          rhoPSum += meanRhoSites(snap.rho, grid.nx, 29, 42, 16, 23, ctrl.state.world.dx);
          rhoSamples++;
        }
      }
      await ctrl.gpuEngine!.syncTo(ctrl.state);
      const endGauss = gaussError(ctrl.state.grid);
      stepEndGauss.push(endGauss);
      const grid = ctrl.state.grid;
      const sub = Math.round(1 / ctrl.state.world.dx);
      const barRho: number[] = [];
      const barE: number[] = [];
      for (const [sy0, sy1] of [
        [27, 34],
        [16, 23],
      ] as const) {
        for (let j = sub * sy0; j <= sub * sy1; j++) {
          for (let i = sub * 29; i <= sub * 42; i++) {
            barRho.push(grid.rho[grid.indexRho(i, j)]!);
            if (i < grid.nx) barE.push(grid.ex[grid.indexEx(i, j)]!);
            if (j < grid.ny) barE.push(grid.ey[grid.indexEy(i, j)]!);
          }
        }
      }
      barRhoNorms.push(maxAbs(barRho));
      barENorms.push(maxAbs(barE));
    }
    return {
      morphGaussDiffs,
      stepEndGauss,
      barRhoNorms,
      barENorms,
      rhoN: rhoNSum / Math.max(1, rhoSamples),
      rhoP: rhoPSum / Math.max(1, rhoSamples),
      rhoSamples,
      nRhoNorm,
      pRhoNorm,
      eNorm,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runRcStoryboardContractJob(
  device: GPUDevice,
  variant: 'L12' | 'L13',
): Promise<{
  stepsRun: number;
  vInDc: number;
  vOutDc: number;
  minVOutEdge: number | null;
  ampInAc: number;
  ampOutAc: number;
  gainAc: number;
  insTotalSlots: number;
  insFreedSlots: number;
  syncOk: boolean;
}> {
  const sceneId = variant === 'L12' ? 'f10-rc-lowpass' : 'f11-rc-highpass';
  const session = new SimulationSession(sceneId);
  session.scene.seed = 1;
  session.stepsPerFrame = 4;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.play();
    const expectedTimePerDiv = variant === 'L12' ? [20, 50, 5, 20, 20] : [10, 10, 5, 50, 10];
    const expectedAc = variant === 'L12'
      ? [false, true, true, true, false]
      : [false, false, true, true, false];
    const visitSteps = [0, 1, 2, 3, 0];
    let stepsRun = 0;
    let syncOk = true;
    const drain = async () => {
      await device.queue.onSubmittedWorkDone();
    };
    const runFrames = async (
      frames: number,
      onFrame?: (
        diag: Awaited<ReturnType<SimulationController['stepFrameSettled']>>,
      ) => void,
    ) => {
      for (let f = 1; f <= frames; f++) {
        const diag = await ctrl.stepFrameSettled();
        onFrame?.(diag);
        stepsRun += session.stepsPerFrame;
        if (f % 25 === 0) await drain();
      }
      await drain();
    };
    const applyStep = async (stepIndex: number, skipWarmup: boolean) => {
      await drain();
      const step = await ctrl.applyLessonStep(stepIndex, null, null, skipWarmup);
      await drain();
      if (!step) syncOk = false;
      if (ctrl.session.temperatureClampNotice !== null) syncOk = false;
      if (!checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok) {
        syncOk = false;
      }
      return step;
    };
    if (!checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok) {
      syncOk = false;
    }
    let vInDc = Number.NaN;
    let vOutDc = Number.NaN;
    let minVOutEdge: number | null = null;
    let ampInAc = Number.NaN;
    let ampOutAc = Number.NaN;
    const anyNonFinite = (values: readonly number[]): boolean =>
      values.some((v) => !Number.isFinite(v));
    const maxAbsFinitePositive = (values: readonly number[]): boolean => {
      if (values.length === 0) return false;
      let maxAbs = 0;
      for (const v of values) {
        if (!Number.isFinite(v)) return false;
        maxAbs = Math.max(maxAbs, Math.abs(v));
      }
      return maxAbs > 0;
    };
    for (let visit = 0; visit < visitSteps.length; visit++) {
      const stepIndex = visitSteps[visit]!;
      const step = await applyStep(stepIndex, variant === 'L13' && visit === 4);
      if (variant === 'L12') {
        if (step?.warmupSteps !== undefined) syncOk = false;
      } else if (visit === 0) {
        if (step?.warmupSteps !== 160) syncOk = false;
        stepsRun += 160;
      }
      if (ctrl.session.scopeAvgSteps !== 64) syncOk = false;
      if (ctrl.scopeAveragingWindow !== 64) syncOk = false;
      if (ctrl.probeManager.averagingWindow !== 64) syncOk = false;
      if (ctrl.session.scopeTimePerDiv !== expectedTimePerDiv[visit]) syncOk = false;
      const active = hasActiveAcElectrode(ctrl.state.pump.electrodes);
      if (active !== expectedAc[visit]) syncOk = false;
      const gotAc = Boolean(ctrl.gpuEngine!.state.params.hasAcElectrode);
      if (gotAc !== expectedAc[visit] || gotAc !== active) syncOk = false;

      const probes = ctrl.session.probes;
      const vInIdx = probes.findIndex((p) => p.label === 'V_in');
      const vOutIdx = probes.findIndex((p) => p.label === 'V_out');
      if (vInIdx < 0 || vOutIdx < 0) {
        syncOk = false;
        continue;
      }
      const pIn = probes[vInIdx]!;
      const pOut = probes[vOutIdx]!;
      const vInSamples: number[] = [];
      const vOutSamples: number[] = [];
      if (visit === 0) {
        await runFrames(100);
        await runFrames(50, (diag) => {
          vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
          vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
        });
        if (anyNonFinite(vInSamples) || anyNonFinite(vOutSamples)) syncOk = false;
        vInDc = rcSampleMean(vInSamples);
        vOutDc = rcSampleMean(vOutSamples);
      } else if (visit === 1) {
        if (variant === 'L12') {
          await runFrames(10, (diag) => {
            vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
            vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
          });
          if (anyNonFinite(vInSamples) || anyNonFinite(vOutSamples)) syncOk = false;
          if (!maxAbsFinitePositive(vInSamples)) syncOk = false;
        } else {
          await runFrames(40, (diag) => {
            vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
            vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
          });
          if (anyNonFinite(vInSamples) || anyNonFinite(vOutSamples)) syncOk = false;
          minVOutEdge = Math.min(...vOutSamples);
          if (!Number.isFinite(minVOutEdge) || Math.abs(minVOutEdge) <= 0) syncOk = false;
          if (!maxAbsFinitePositive(vInSamples)) syncOk = false;
        }
      } else if (visit === 2) {
        await runFrames(100);
        await runFrames(200, (diag) => {
          vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
          vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
        });
        if (anyNonFinite(vInSamples) || anyNonFinite(vOutSamples)) syncOk = false;
        const frameDt = session.stepsPerFrame * session.world.dt;
        ampInAc = rcDftFundAmp(vInSamples, 0.05, frameDt);
        ampOutAc = rcDftFundAmp(vOutSamples, 0.05, frameDt);
        if (!Number.isFinite(ampInAc) || ampInAc <= 0) syncOk = false;
        if (!Number.isFinite(ampOutAc) || ampOutAc <= 0) syncOk = false;
      } else {
        await runFrames(10, (diag) => {
          vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
          vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
        });
        if (anyNonFinite(vInSamples) || anyNonFinite(vOutSamples)) syncOk = false;
        if (!maxAbsFinitePositive(vInSamples)) syncOk = false;
      }
    }
    if (!checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok) {
      syncOk = false;
    }
    const snap = await ctrl.gpuEngine!.readSnapshot();
    const ins = countActiveInsulatorSlots(ctrl, snap);
    const gainAc = ampOutAc / ampInAc;
    return {
      stepsRun,
      vInDc,
      vOutDc,
      minVOutEdge,
      ampInAc,
      ampOutAc,
      gainAc,
      insTotalSlots: ins.totalSlots,
      insFreedSlots: ins.freedSlots,
      syncOk,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

function madmCrossFaceBoundPolarization(
  state: SimState,
  snap: GpuSnap,
  xFace = 8.0,
): number {
  let polarization = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
    const slot = snap.electrons.slot[i]!;
    const spotA = state.bonds.spotA[slot >> 1]!;
    const hostSiteX = state.nuclei.siteX[spotA]!;
    const x = snap.electrons.x[i]!;
    if (hostSiteX >= xFace && x <= xFace) polarization++;
    else if (hostSiteX < xFace && x > xFace) polarization--;
  }
  return polarization;
}

async function runTier1BondsV14Job(
  geometry: Tier1BondsGeometry,
  seed: number,
  device: GPUDevice,
): Promise<{
  energy0: number;
  maxDrift: number;
  maxMomentumDrift: number;
  maxCharge: number;
  oxideFreeCount: number;
  madmMeanI: number | null;
}> {
  const world: Partial<WorldSettings> = {
    ...ENSEMBLE_WORLD,
    dt: 0.01,
    surroundingsTemperature: 0.25,
    heatExchangeRate: 0,
  };
  const state = buildSimState(makeTier1BondsScene(geometry, seed), world);
  state.grid.ex.fill(0);
  state.grid.ey.fill(0);
  state.grid.bz.fill(0);
  const ctx = evaluatorContext(state);
  const gpu = await WebGPUEngine.create(device, state);
  let energy0 = 0;
  let maxDrift = 0;
  let maxMomentumDrift = 0;
  let maxCharge = 0;
  let oxideFreeCount = 0;
  let madmMeanI: number | null = null;
  try {
    const initial = await gpu.readSnapshot();
    energy0 = snapshotEnergy(initial, ctx).total;
    const momentumOf = (snap: GpuSnap): { px: number; py: number } => {
      const p = snapshotMomentum(snap, ctx);
      return { px: p.pxElectrons + p.pxNuclei, py: p.pyElectrons + p.pyNuclei };
    };
    const counts = gpu.state.counts;
    const layout = gpu.state.layout;
    const electronBytes = gpu.state.buffers.electrons.size;
    const nucleusBytes = gpu.state.buffers.nuclei.size;
    const slotOccBytes = gpu.state.buffers.slotOccupant.size;
    const fieldEbBytes = gpu.state.buffers.fieldEB.size;
    const rhoBytes = gpu.state.buffers.rho.size;
    const align4 = (value: number): number => (value + 3) & ~3;
    const offBeforeE = 0;
    const offBeforeN = align4(offBeforeE + electronBytes);
    const offAfterE = align4(offBeforeN + nucleusBytes);
    const offAfterN = align4(offAfterE + electronBytes);
    const offSlotOcc = align4(offAfterN + nucleusBytes);
    const offFieldEB = align4(offSlotOcc + slotOccBytes);
    const offRho = align4(offFieldEB + fieldEbBytes);
    const stepStride = align4(offRho + rhoBytes);
    const staging = device.createBuffer({
      label: 'v14-batch-staging',
      size: Math.max(4, V14_BATCH_STEPS * stepStride),
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const copyBuffers = (copies: ReadonlyArray<readonly [GPUBuffer, number]>): void => {
        const enc = device.createCommandEncoder();
        for (const [source, destinationOffset] of copies) {
          enc.copyBufferToBuffer(source, 0, staging, destinationOffset, source.size);
        }
        device.queue.submit([enc.finish()]);
      };
      const emptyF32 = new Float32Array(0);
      const emptyI32 = new Int32Array(0);
      const emptyStepState = {
        step: 0,
        transfers: 0,
        lastTransferStep: 0,
        hasSmoothed: 0,
        smoothedVoltage: 0,
        lastVMeas: 0,
      };
      const snapshotOf = (
        electrons: ElectronArrays,
        nuclei: NucleusArrays,
        slotOccupant: Int32Array,
        eb: Float32Array | null,
        rhoAll: Float32Array | null,
      ): GpuSnap => {
        const nEx = layout.nEx;
        const nEy = layout.nEy;
        const nBz = layout.nBz;
        const nRho = layout.nRho;
        return {
          electrons,
          nuclei,
          slotOccupant,
          ex: eb ? eb.slice(0, nEx) : emptyF32,
          ey: eb ? eb.slice(nEx, nEx + nEy) : emptyF32,
          bz: eb ? eb.slice(nEx + nEy, nEx + nEy + nBz) : emptyF32,
          jx: emptyF32,
          jy: emptyF32,
          rho: rhoAll ? rhoAll.slice(0, nRho) : emptyF32,
          rhoPad: rhoAll ? rhoAll.slice(2 * nRho, 3 * nRho) : undefined,
          dx: gpu.state.params.dx,
          phi: emptyF32,
          stepState: emptyStepState,
          counters: emptyI32,
        };
      };
      for (let baseStep = 0; baseStep < 2000; baseStep += V14_BATCH_STEPS) {
        const batchCount = Math.min(V14_BATCH_STEPS, 2000 - baseStep);
        for (let s = 0; s < batchCount; s++) {
          const base = s * stepStride;
          const step = baseStep + s + 1;
          gpu.runStages(['push']);
          copyBuffers([
            [gpu.state.buffers.electrons, base + offBeforeE],
            [gpu.state.buffers.nuclei, base + offBeforeN],
          ]);
          gpu.runStages(['bondEvents']);
          const afterCopies: Array<readonly [GPUBuffer, number]> = [
            [gpu.state.buffers.electrons, base + offAfterE],
            [gpu.state.buffers.nuclei, base + offAfterN],
          ];
          if (step <= 50 || step % 25 === 0) {
            afterCopies.push(
              [gpu.state.buffers.slotOccupant, base + offSlotOcc],
              [gpu.state.buffers.fieldEB, base + offFieldEB],
              [gpu.state.buffers.rho, base + offRho],
            );
          }
          copyBuffers(afterCopies);
          gpu.runStages(['deposit']);
        }
        await staging.mapAsync(GPUMapMode.READ);
        try {
          const mapped = staging.getMappedRange();
          for (let s = 0; s < batchCount; s++) {
            const base = s * stepStride;
            const step = baseStep + s + 1;
            const beforeE = unpackElectrons(
              mapped.slice(base + offBeforeE, base + offBeforeE + electronBytes),
              counts.electrons,
            );
            const beforeN = unpackNuclei(
              mapped.slice(base + offBeforeN, base + offBeforeN + nucleusBytes),
              counts.nuclei,
            );
            const afterE = unpackElectrons(
              mapped.slice(base + offAfterE, base + offAfterE + electronBytes),
              counts.electrons,
            );
            const afterN = unpackNuclei(
              mapped.slice(base + offAfterN, base + offAfterN + nucleusBytes),
              counts.nuclei,
            );
            const pBefore = momentumOf(snapshotOf(beforeE, beforeN, emptyI32, null, null));
            const sampled = step <= 50 || step % 25 === 0;
            let afterSnap = snapshotOf(afterE, afterN, emptyI32, null, null);
            if (sampled) {
              const slotOccupant = new Int32Array(
                mapped.slice(base + offSlotOcc, base + offSlotOcc + slotOccBytes),
                0,
                2 * counts.spots,
              ).slice();
              const eb = new Float32Array(
                mapped.slice(base + offFieldEB, base + offFieldEB + fieldEbBytes),
              );
              const rhoAll = new Float32Array(
                mapped.slice(base + offRho, base + offRho + rhoBytes),
              );
              afterSnap = snapshotOf(afterE, afterN, slotOccupant, eb, rhoAll);
            }
            const pAfter = momentumOf(afterSnap);
            maxMomentumDrift = Math.max(
              maxMomentumDrift,
              Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py),
            );
            if (sampled) {
              const total = snapshotEnergy(afterSnap, ctx).total;
              maxDrift = Math.max(maxDrift, Math.abs(total - energy0) / Math.abs(energy0));
              maxCharge = Math.max(maxCharge, Math.abs(snapshotTotalCharge(afterSnap)));
            }
            if (geometry === 'Si|Ins' && step === 2000) {
              for (let p = 0; p < afterE.bound.length; p++) {
                if (afterE.bound[p] !== 0) continue;
                const px = afterE.x[p]!;
                const py = afterE.y[p]!;
                if (px >= 8 && px < 14 && py >= 1 && py < 7) oxideFreeCount++;
              }
            }
          }
        } finally {
          staging.unmap();
        }
      }
    } finally {
      staging.destroy();
    }
    if (geometry === 'MADM') {
      const smokeState = buildSimState(makeTier1BondsScene('MADM', seed), world);
      smokeState.crossingCounters.push(new CrossingCounter(8, 1, 8, 7));
      const smokeGpu = await WebGPUEngine.create(device, smokeState);
      try {
        await stepDrained(smokeGpu, 2000, 100);
        const warmSnap = await smokeGpu.readSnapshot();
        const cWarm = warmSnap.counters[0] ?? 0;
        const polWarm = madmCrossFaceBoundPolarization(smokeState, warmSnap);
        await stepDrained(smokeGpu, 8000, 200);
        const endSnap = await smokeGpu.readSnapshot();
        const cEnd = endSnap.counters[0] ?? 0;
        const polEnd = madmCrossFaceBoundPolarization(smokeState, endSnap);
        madmMeanI = Math.abs((cEnd - cWarm) - (polEnd - polWarm)) / (8000 * smokeState.world.dt);
      } finally {
        smokeGpu.destroy();
      }
    }
  } finally {
    gpu.destroy();
    resetMaterialsToDefault();
  }
  return { energy0, maxDrift, maxMomentumDrift, maxCharge, oxideFreeCount, madmMeanI };
}

async function runTier1BondsF4Seed(
  seed: number,
  device: GPUDevice,
): Promise<{ insulatorQ: number; vacuumQ: number; ratio: number }> {
  const leftAssemblyCharge = (snap: GpuSnap, dx: number): number => {
    let q = 0;
    for (let k = 0; k < snap.nuclei.x.length; k++) {
      if (snap.nuclei.x[k]! < 18) q += snap.nuclei.charge[k]!;
    }
    for (let i = 0; i < snap.electrons.x.length; i++) {
      if (snap.electrons.bound[i] !== 2 && snap.electrons.x[i]! < 18) q -= 1;
    }
    if (snap.rhoPad) {
      const sideNodes = Math.round(18 / dx) + 1;
      const stride = Math.round(56 / dx) + 1;
      for (let g = 0; g < snap.rhoPad.length; g++) {
        if (g % stride < sideNodes) q += snap.rhoPad[g]! * dx * dx;
      }
    }
    return q;
  };
  const meanAbsLeftCharge = async (gapMaterial: MaterialCode): Promise<number> => {
    const state = buildSimState(makeTier1BondsF4Scene(gapMaterial, seed), ENSEMBLE_WORLD);
    const gpu = await WebGPUEngine.create(device, state);
    try {
      const samples: number[] = [];
      for (let step = 1; step <= 1600; step++) {
        gpu.step(1);
        if (step % 100 === 0) await gpu.state.device.queue.onSubmittedWorkDone();
        if (step >= 800 && (step - 800) % 50 === 0) {
          samples.push(leftAssemblyCharge(await gpu.readSnapshot(), 0.5));
        }
      }
      return samples.reduce((a, b) => a + Math.abs(b), 0) / samples.length;
    } finally {
      gpu.destroy();
    }
  };
  const insulatorQ = await meanAbsLeftCharge(MaterialCode.Insulator);
  const vacuumQ = await meanAbsLeftCharge(MaterialCode.Vacuum);
  resetMaterialsToDefault();
  return { insulatorQ, vacuumQ, ratio: insulatorQ / vacuumQ };
}

async function runTier1BondsF7Job(device: GPUDevice): Promise<{
  meanFree: number[];
  slope: number;
  r2: number;
  niAt025: number;
}> {
  const temperatures = [0.42, 0.5, 0.62, 0.78, 1.0];
  const countFree = (snap: GpuSnap): number => {
    let free = 0;
    for (let i = 0; i < snap.electrons.bound.length; i++) {
      if (snap.electrons.bound[i] === 0) free++;
    }
    return free;
  };
  const meanFreeAt = async (T: number): Promise<number> => {
    const scene = makeTier1BondsF7Scene(42);
    const state = buildSimState(scene, {
      ...ENSEMBLE_WORLD,
      surroundingsTemperature: T,
      heatExchangeRate: 0.1,
    });
    const gpu = await WebGPUEngine.create(device, state);
    try {
      await stepDrained(gpu, 800, 100);
      let sum = 0;
      for (let frame = 0; frame < 10; frame++) {
        await stepDrained(gpu, 80, 80);
        sum += countFree(await gpu.readSnapshot());
      }
      return sum / 10;
    } finally {
      gpu.destroy();
    }
  };
  const meanFree: number[] = [];
  for (const T of temperatures) {
    meanFree.push(await meanFreeAt(T));
  }
  const xs = temperatures.map((T) => 1 / T);
  const ys = meanFree.map((n, i) => Math.log(n * Math.sqrt(temperatures[i]!)));
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - meanX) ** 2;
    sxy += (xs[i]! - meanX) * (ys[i]! - meanY);
    syy += (ys[i]! - meanY) ** 2;
  }
  const slope = sxy / sxx;
  const r2 = (sxy * sxy) / (sxx * syy);
  const cold = await meanFreeAt(0.25);
  resetMaterialsToDefault();
  return { meanFree, slope, r2, niAt025: cold / (14 * 14) };
}

async function runTier1RelationsF1Seed(
  seed: number,
  device: GPUDevice,
): Promise<{ i2V: number; i4V: number; iH6: number }> {
  const measureStripCurrent = async (L: number, H: number, V: number): Promise<number> => {
    const scene = uniformStripScene(L, H, V, seed);
    const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD, heatExchangeRate: 0.5 });
    state.crossingCounters.push(new CrossingCounter(6 + L / 2, 4, 6 + L / 2, 4 + H));
    const gpu = await WebGPUEngine.create(device, state);
    try {
      await stepDrained(gpu, 500, 100);
      const snap0 = await gpu.readSnapshot();
      const c0 = snap0.counters[0];
      await stepDrained(gpu, 3000, 100);
      const snap1 = await gpu.readSnapshot();
      const c1 = snap1.counters[0];
      return Math.abs(c1! - c0!) / 3000;
    } finally {
      gpu.destroy();
    }
  };
  const i2V = await measureStripCurrent(20, 3, 2);
  const i4V = await measureStripCurrent(20, 3, 4);
  const iH6 = await measureStripCurrent(20, 6, 2);
  resetMaterialsToDefault();
  return { i2V, i4V, iH6 };
}

async function runTier1RelationsF2Seed(
  seed: number,
  device: GPUDevice,
): Promise<{
  noiseSd: number;
  peakFarVx: number;
  endMeanDrift: number;
  tFar: number | null;
  maxTFar: number;
  dispAtTFar: number;
}> {
  const L = 40;
  const H = 8;
  const V = 8;
  const scene = uniformStripScene(L, H, V, seed);
  scene.source = { voltage: V, on: false };
  const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
  const dt = state.world.dt;
  const maxTFar = (5 * L) / state.world.c;
  const gpu = await WebGPUEngine.create(device, state);
  try {
    await stepDrained(gpu, 200, 100);
    let lastPreSnap = await gpu.readSnapshot();
    const preSamples: number[] = [];
    for (let s = 0; s < 60; s++) {
      await stepDrained(gpu, 5, 5);
      lastPreSnap = await gpu.readSnapshot();
      preSamples.push(
        meanFarVx(
          lastPreSnap.electrons.bound,
          lastPreSnap.electrons.x,
          lastPreSnap.electrons.vx,
        ),
      );
    }
    let noiseMean = 0;
    for (const v of preSamples) noiseMean += v;
    noiseMean /= preSamples.length;
    let noiseVar = 0;
    for (const v of preSamples) noiseVar += (v - noiseMean) ** 2;
    const noiseSd = Math.sqrt(noiseVar / (preSamples.length - 1));
    const nearIndices: number[] = [];
    for (let i = 0; i < lastPreSnap.electrons.bound.length; i++) {
      if (
        lastPreSnap.electrons.bound[i] === 0 &&
        lastPreSnap.electrons.x[i]! >= 6 &&
        lastPreSnap.electrons.x[i]! < 14
      ) {
        nearIndices.push(i);
      }
    }
    const nearX0 = nearIndices.map((idx) => lastPreSnap.electrons.x[idx]!);
    gpu.setSource(V, true);
    const threshold = noiseMean + 5 * noiseSd;
    let tFar: number | null = null;
    let dispAtTFar = Number.POSITIVE_INFINITY;
    let endMeanDrift = 0;
    let peakFarVx = 0;
    for (let s = 1; s <= 80; s++) {
      await stepDrained(gpu, 5, 5);
      const snap = await gpu.readSnapshot();
      const farVx = meanFarVx(snap.electrons.bound, snap.electrons.x, snap.electrons.vx);
      if (Math.abs(farVx) > peakFarVx) peakFarVx = Math.abs(farVx);
      if (tFar === null && farVx > threshold) {
        tFar = s * 5 * dt;
        let sumSignedDisp = 0;
        for (let k = 0; k < nearIndices.length; k++) {
          sumSignedDisp += snap.electrons.x[nearIndices[k]!]! - nearX0[k]!;
        }
        dispAtTFar = Math.abs(sumSignedDisp / nearIndices.length);
      }
      if (s === 80) {
        let sumEndDisp = 0;
        for (let k = 0; k < nearIndices.length; k++) {
          sumEndDisp += snap.electrons.x[nearIndices[k]!]! - nearX0[k]!;
        }
        endMeanDrift = sumEndDisp / nearIndices.length;
      }
    }
    return { noiseSd, peakFarVx, endMeanDrift, tFar, maxTFar, dispAtTFar };
  } finally {
    gpu.destroy();
    resetMaterialsToDefault();
  }
}

async function runTier1RelationsF3Seed(
  seed: number,
  device: GPUDevice,
): Promise<{ bridgeShare: number; intPoynting: number; intBath: number; balanceError: number }> {
  const box: YeeSubBox = { i0: 24, i1: 56, j0: 31, j1: 39 };
  const scene = resistiveLoopScene(seed, 6.0);
  const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
  const bridgeShare = subBoxBridgeShare(scene, state.world, box);
  const gpu = await WebGPUEngine.create(device, state);
  try {
    const ctx = evaluatorContext(state);
    await stepDrained(gpu, 600, 100);
    const sampleCount = 300;
    const u: number[] = [];
    const phi: number[] = [];
    const bath: number[] = [];
    for (let k = 0; k <= sampleCount; k++) {
      if (k > 0) await stepDrained(gpu, 4, 100);
      const snap = await gpu.readSnapshot();
      const energy = subBoxEnergyAndBathPower(snap, ctx, box);
      u.push(energy.total);
      phi.push(yeeSubBoxInwardPoyntingPower(snap, ctx, box));
      bath.push(energy.bathPower);
    }
    const balance = slidingEndpoints(u, phi, bath, 4 * state.world.dt, 25);
    return {
      bridgeShare,
      intPoynting: balance.intPoynting,
      intBath: balance.intBath,
      balanceError: balance.balanceError,
    };
  } finally {
    gpu.destroy();
    resetMaterialsToDefault();
  }
}

async function runSessionF2Polarity20VJob(device: GPUDevice): Promise<{
  xferDelta: number;
  exLeftMean: number;
  exRightMean: number;
  free1: number;
  free2: number;
}> {
  const session = new SimulationSession('f2-field-before-flow');
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    ctrl.setSource(20.0, true);
    ctrl.flipPolarity();
    const runFrames = async (frames: number): Promise<void> => {
      for (let f = 0; f < frames; f++) {
        ctrl.stepFrame();
        if ((f + 1) % 25 === 0) await device.queue.onSubmittedWorkDone();
      }
      await device.queue.onSubmittedWorkDone();
    };
    await runFrames(250);
    ctrl.flipPolarity();
    await runFrames(50);
    ctrl.flipPolarity();
    await runFrames(75);
    const snap1500 = await ctrl.gpuEngine!.readSnapshot();
    const xfer1500 = snap1500.stepState.transfers;
    await runFrames(125);
    const snap2000 = await ctrl.gpuEngine!.readSnapshot();
    const xferDelta = snap2000.stepState.transfers - xfer1500;
    const nx = ctrl.state.grid.nx;
    let exLeft = 0;
    let nLeft = 0;
    for (let gj = 42; gj < 50; gj++) {
      for (let gi = 32; gi < 70; gi++) {
        exLeft += snap2000.ex[gj * nx + gi]!;
        nLeft++;
      }
    }
    let exRight = 0;
    let nRight = 0;
    for (let gj = 42; gj < 50; gj++) {
      for (let gi = 70; gi < 108; gi++) {
        exRight += snap2000.ex[gj * nx + gi]!;
        nRight++;
      }
    }
    const w = ctrl.session.scene.width;
    const h = ctrl.session.scene.height;
    const eIdMap = ctrl.state.pump.electrodeIdOfSite;
    const e = snap2000.electrons;
    let free1 = 0;
    let free2 = 0;
    for (let i = 0; i < e.x.length; i++) {
      if (e.bound[i] !== 0) continue;
      const si = Math.floor(e.x[i]!);
      const sj = Math.floor(e.y[i]!);
      if (si >= 0 && si < w && sj >= 0 && sj < h) {
        const eid = eIdMap[sj * w + si];
        if (eid === 1) free1++;
        else if (eid === 2) free2++;
      }
    }
    return {
      xferDelta,
      exLeftMean: exLeft / nLeft,
      exRightMean: exRight / nRight,
      free1,
      free2,
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

async function runTier1ConservationF63Seed(
  seed: number,
  device: GPUDevice,
): Promise<{ uf0: number; coarseSlope: number; coarseMax100: number; fineSlope: number }> {
  const T_END = 50;
  const SAMPLE_T = 0.625;
  const runClosedBox = async (
    dt: number,
    K: number,
  ): Promise<{ slope: number; max100: number; uf0: number }> => {
    const state = buildSimState(closedBoxScene(20, 20, seed), {
      ...UNDAMPED_FULL_WORLD,
      fermiPressure: K,
      dt,
    });
    const ctx = evaluatorContext(state);
    const gpu = await WebGPUEngine.create(device, state);
    try {
      const totalSteps = Math.round(T_END / dt);
      const every = Math.round(SAMPLE_T / dt);
      const ts: number[] = [];
      const es: number[] = [];
      const s0 = snapshotEnergy(await gpu.readSnapshot(), ctx);
      ts.push(0);
      es.push(s0.total);
      let done = 0;
      let max100 = 0;
      for (let k = 0; k < 4; k++) {
        await stepDrained(gpu, 25, 25);
        done += 25;
        const e = snapshotEnergy(await gpu.readSnapshot(), ctx);
        max100 = Math.max(max100, Math.abs(e.total / s0.total - 1));
        ts.push(done * dt);
        es.push(e.total);
      }
      while (done < totalSteps) {
        const n = Math.min(every, totalSteps - done);
        await stepDrained(gpu, n, Math.min(100, n));
        done += n;
        const e = snapshotEnergy(await gpu.readSnapshot(), ctx);
        ts.push(done * dt);
        es.push(e.total);
      }
      const pts = ts
        .map((t, i) => [t, es[i]! / s0.total - 1] as const)
        .filter(([t]) => t >= 6.25);
      const mt = pts.reduce((a, [t]) => a + t, 0) / pts.length;
      const me = pts.reduce((a, [, e]) => a + e, 0) / pts.length;
      const num = pts.reduce((a, [t, e]) => a + (t - mt) * (e - me), 0);
      const den = pts.reduce((a, [t]) => a + (t - mt) ** 2, 0);
      return { slope: num / den, max100, uf0: s0.fermi };
    } finally {
      gpu.destroy();
    }
  };
  const coarseK = await runClosedBox(0.025, 0.6);
  const fineK = await runClosedBox(0.0125, 0.6);
  resetMaterialsToDefault();
  return {
    uf0: coarseK.uf0,
    coarseSlope: coarseK.slope,
    coarseMax100: coarseK.max100,
    fineSlope: fineK.slope,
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
    case 'l04DcStep1': {
      const res = await runL04DcCondition(device, job.seed, 1, 4.0);
      return { jobIndex: job.jobIndex, kind: 'l04DcStep1', ...res };
    }
    case 'l04DcMatrix': {
      const condition = L04_DC_MATRIX_CONDITIONS[job.conditionIndex]!;
      const res = await runL04DcCondition(
        device,
        job.seed,
        1,
        condition.voltage,
        condition.temperature,
      );
      return {
        jobIndex: job.jobIndex,
        kind: 'l04DcMatrix',
        conditionIndex: job.conditionIndex,
        ...res,
      };
    }
    case 'l04AcStep3': {
      const res = await runL04AcStep3(device, job.seed);
      return { jobIndex: job.jobIndex, kind: 'l04AcStep3', ...res };
    }
    case 'tier1ZeroBiasEquilibrium': {
      const res = await runTier1ZeroBiasEquilibriumSeed(job.sceneId, job.seed, device);
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1ZeroBiasEquilibrium',
        sceneId: job.sceneId,
        ...res,
      };
    }
    case 'tier1BilateralOhmic': {
      const res = await runTier1BilateralOhmicSeed(job.species, job.seed, device);
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BilateralOhmic',
        species: job.species,
        ...res,
      };
    }
    case 'l07ExtrinsicDoping': {
      const res = await runL07ExtrinsicDopingSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'l07ExtrinsicDoping', ...res };
    }
    case 'l08SteadyDc': {
      const res = await runL08SteadyDcSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'l08SteadyDc', ...res };
    }
    case 'l10Mosfet': {
      const res = await runL10MosfetSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'l10Mosfet', ...res };
    }
    case 'metalTempSweep': {
      const res = await runMetalTempSweepSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'metalTempSweep', ...res };
    }
    case 'f3EnergyThroughField': {
      const res = await runF3EnergyThroughFieldSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'f3EnergyThroughField', ...res };
    }
    case 'l02PoyntingSmoothness': {
      const res = await runL02PoyntingSmoothnessSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'l02PoyntingSmoothness', ...res };
    }
    case 'l07StoryboardGauss': {
      const res = await runL07StoryboardGaussJob(device);
      return { jobIndex: job.jobIndex, kind: 'l07StoryboardGauss', ...res };
    }
    case 'l12StoryboardContract': {
      const res = await runRcStoryboardContractJob(device, 'L12');
      return {
        jobIndex: job.jobIndex,
        kind: 'l12StoryboardContract',
        stepsRun: res.stepsRun,
        vInDc: res.vInDc,
        vOutDc: res.vOutDc,
        ampInAc: res.ampInAc,
        ampOutAc: res.ampOutAc,
        gainAc: res.gainAc,
        insTotalSlots: res.insTotalSlots,
        insFreedSlots: res.insFreedSlots,
        syncOk: res.syncOk,
      };
    }
    case 'l13StoryboardContract': {
      const res = await runRcStoryboardContractJob(device, 'L13');
      return {
        jobIndex: job.jobIndex,
        kind: 'l13StoryboardContract',
        stepsRun: res.stepsRun,
        vInDc: res.vInDc,
        vOutDc: res.vOutDc,
        minVOutEdge: res.minVOutEdge ?? Number.NaN,
        ampInAc: res.ampInAc,
        ampOutAc: res.ampOutAc,
        gainAc: res.gainAc,
        insTotalSlots: res.insTotalSlots,
        insFreedSlots: res.insFreedSlots,
        syncOk: res.syncOk,
      };
    }
    case 'tier1BondsV14': {
      const res = await runTier1BondsV14Job(job.geometry, job.seed, device);
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BondsV14',
        geometry: job.geometry,
        seed: job.seed,
        ...res,
      };
    }
    case 'tier1BondsF4': {
      const res = await runTier1BondsF4Seed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'tier1BondsF4', ...res };
    }
    case 'tier1BondsF7': {
      const res = await runTier1BondsF7Job(device);
      return { jobIndex: job.jobIndex, kind: 'tier1BondsF7', ...res };
    }
    case 'tier1RelationsF1': {
      const res = await runTier1RelationsF1Seed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'tier1RelationsF1', ...res };
    }
    case 'tier1RelationsF2': {
      const res = await runTier1RelationsF2Seed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'tier1RelationsF2', ...res };
    }
    case 'tier1RelationsF3': {
      const res = await runTier1RelationsF3Seed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'tier1RelationsF3', ...res };
    }
    case 'sessionF2Polarity20V': {
      const res = await runSessionF2Polarity20VJob(device);
      return { jobIndex: job.jobIndex, kind: 'sessionF2Polarity20V', ...res };
    }
    case 'tier1ConservationF63': {
      const res = await runTier1ConservationF63Seed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'tier1ConservationF63', ...res };
    }
    case 'rcAc': {
      const res = await runRcAcJob(device, job.scene, job.frequency, job.seed);
      return {
        jobIndex: job.jobIndex,
        kind: 'rcAc',
        scene: job.scene,
        frequency: job.frequency,
        ...res,
      };
    }
    case 'rcDc': {
      const res = await runRcDcJob(device, job.scene, job.seed);
      return {
        jobIndex: job.jobIndex,
        kind: 'rcDc',
        scene: job.scene,
        ...res,
      };
    }
    case 'mosfet70x40Steady': {
      const res = await runMosfet70x40SteadySeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'mosfet70x40Steady', ...res };
    }
    case 'mosfet70x40Sequential': {
      const res = await runMosfet70x40SequentialSeed(job.seed, device);
      return { jobIndex: job.jobIndex, kind: 'mosfet70x40Sequential', ...res };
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

      const widthSeedMeans = gpuWindowsBySeed.map(
        (windows) => windows[sIdx]?.depletionWidthCells ?? Number.NaN,
      );
      const depletionWidthCells = widthSeedMeans.every((v) => Number.isFinite(v))
        ? mean(widthSeedMeans)
        : null;
      const stepSummary: StepContractSummary = {
        presetId: preset.id,
        stepIndex: planned.stepIndex,
        sourceVoltage: planned.sourceVoltage,
        channels,
        ...(edgesSummary ? { edges: edgesSummary } : {}),
        depletionWidthCells,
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
    const iT025SeedMeans = summaryByPresetStep
      .get('f7-silicon-temperature:0')!
      .channels['I_silicon']!.gpuRawSeedMeans.map(Math.abs);
    const iT065SeedMeans = summaryByPresetStep
      .get('f7-silicon-temperature:2')!
      .channels['I_silicon']!.gpuRawSeedMeans.map(Math.abs);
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

  let l04DcStep1: L04DcConditionSummary | null = null;
  if (cfg.includeL04DcStep1) {
    const iInExactSeedMeans: number[] = [];
    const condCrossPerStepSeedMeans: number[] = [];
    const sagPctSeedMeans: number[] = [];
    const freedSlotsSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l04DcStep1', (j) => j.seed === seed && j.seedIndex === k);
      iInExactSeedMeans.push(res.iInExact);
      condCrossPerStepSeedMeans.push(res.condCrossPerStep);
      sagPctSeedMeans.push(res.sagPct);
      freedSlotsSeedMeans.push(res.freedSlots);
    }
    l04DcStep1 = {
      iInExactSeedMeans,
      condCrossPerStepSeedMeans,
      sagPctSeedMeans,
      freedSlotsSeedMeans,
      iInExactMean: mean(iInExactSeedMeans),
    };
  }

  let l04MatrixConditions: L04MatrixConditionSummary[] | null = null;
  if (cfg.includeL04Matrix) {
    const conditions: L04MatrixConditionSummary[] = [];
    for (
      let conditionIndex = 0;
      conditionIndex < L04_DC_MATRIX_CONDITIONS.length;
      conditionIndex++
    ) {
      const condition = L04_DC_MATRIX_CONDITIONS[conditionIndex]!;
      const iInExactSeedMeans: number[] = [];
      const condCrossPerStepSeedMeans: number[] = [];
      const sagPctSeedMeans: number[] = [];
      const freedSlotsSeedMeans: number[] = [];
      for (let k = 0; k < cfg.seeds.length; k++) {
        const seed = cfg.seeds[k]!;
        const res = nextResult(
          'l04DcMatrix',
          (j) =>
            j.conditionIndex === conditionIndex && j.seed === seed && j.seedIndex === k,
        );
        iInExactSeedMeans.push(res.iInExact);
        condCrossPerStepSeedMeans.push(res.condCrossPerStep);
        sagPctSeedMeans.push(res.sagPct);
        freedSlotsSeedMeans.push(res.freedSlots);
      }
      conditions.push({
        label: condition.label,
        voltage: condition.voltage,
        temperature: condition.temperature,
        iInExactSeedMeans,
        condCrossPerStepSeedMeans,
        sagPctSeedMeans,
        freedSlotsSeedMeans,
        iInExactMean: mean(iInExactSeedMeans),
      });
    }
    l04MatrixConditions = conditions;
  }

  let l04AcStep3: L04AcStep3Summary | null = null;
  if (cfg.includeL04Matrix || (cfg.includeL04AcStep3 && hasPreset('f4-capacitor'))) {
    const iAcRmsSeedMeans: number[] = [];
    const iAcFundAmpSeedMeans: number[] = [];
    const vCapFundAmpSeedMeans: number[] = [];
    const vCapMaxAbsSeedMeans: number[] = [];
    const freedSlotsSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l04AcStep3', (j) => j.seed === seed && j.seedIndex === k);
      iAcRmsSeedMeans.push(res.iAcRms);
      iAcFundAmpSeedMeans.push(res.iAcFundAmp);
      vCapFundAmpSeedMeans.push(res.vCapFundAmp);
      vCapMaxAbsSeedMeans.push(res.vCapMaxAbs);
      freedSlotsSeedMeans.push(res.freedSlots);
    }
    l04AcStep3 = {
      iAcRmsSeedMeans,
      iAcRmsMean: mean(iAcRmsSeedMeans),
      iAcFundAmpSeedMeans,
      iAcFundAmpMean: mean(iAcFundAmpSeedMeans),
      vCapFundAmpSeedMeans,
      vCapFundAmpMean: mean(vCapFundAmpSeedMeans),
      vCapMaxAbsSeedMeans,
      vCapMaxAbsMax: vCapMaxAbsSeedMeans.reduce((a, b) => Math.max(a, b), 0),
      freedSlotsSeedMeans,
      freedSlotsMax: freedSlotsSeedMeans.reduce((a, b) => Math.max(a, b), 0),
    };
  }

  let l04Matrix: L04MatrixSummary | null = null;
  if (l04MatrixConditions) {
    l04Matrix = {
      conditions: l04MatrixConditions,
      acStep3: l04AcStep3!,
    };
  }

  let tier1ZeroBiasEquilibrium: Tier1ZeroBiasEquilibriumSummary | null = null;
  if (cfg.includeTier1ZeroBiasEquilibrium) {
    const scenes: Tier1ZeroBiasSceneSummary[] = [];
    for (const sceneId of TIER1_ZERO_BIAS_SCENE_IDS) {
      const meanISeedMeans: number[] = [];
      const maxEnergyRelDriftSeedMeans: number[] = [];
      for (let k = 0; k < cfg.seeds.length; k++) {
        const seed = cfg.seeds[k]!;
        const res = nextResult(
          'tier1ZeroBiasEquilibrium',
          (j) => j.sceneId === sceneId && j.seed === seed && j.seedIndex === k,
        );
        meanISeedMeans.push(res.meanI);
        maxEnergyRelDriftSeedMeans.push(res.maxEnergyRelDrift);
      }
      scenes.push({ sceneId, meanISeedMeans, maxEnergyRelDriftSeedMeans });
    }
    tier1ZeroBiasEquilibrium = { scenes };
  }

  let tier1BilateralOhmic: Tier1BilateralOhmicSummary | null = null;
  if (cfg.includeTier1BilateralOhmic) {
    const species: Tier1BilateralOhmicSpeciesSummary[] = [];
    for (const speciesId of ['donor', 'acceptor'] as const) {
      const iPlus4SeedMeans: number[] = [];
      const iMinus4SeedMeans: number[] = [];
      const iZeroSeedMeans: number[] = [];
      const ratioSeedMeans: number[] = [];
      for (let k = 0; k < cfg.seeds.length; k++) {
        const seed = cfg.seeds[k]!;
        const res = nextResult(
          'tier1BilateralOhmic',
          (j) => j.species === speciesId && j.seed === seed && j.seedIndex === k,
        );
        iPlus4SeedMeans.push(res.iPlus4);
        iMinus4SeedMeans.push(res.iMinus4);
        iZeroSeedMeans.push(res.iZero);
        ratioSeedMeans.push(Math.abs(res.iPlus4 / res.iMinus4));
      }
      const iPlus4Mean = mean(iPlus4SeedMeans);
      const iMinus4Mean = mean(iMinus4SeedMeans);
      species.push({
        species: speciesId,
        iPlus4SeedMeans,
        iMinus4SeedMeans,
        iZeroSeedMeans,
        ratioSeedMeans,
        iPlus4Mean,
        iMinus4Mean,
        meanRatio: Math.abs(iPlus4Mean / iMinus4Mean),
      });
    }
    tier1BilateralOhmic = { species };
  }

  let l07ExtrinsicDoping: L07ExtrinsicDopingSummary | null = null;
  if (cfg.includeL07ExtrinsicDoping && hasPreset('f7b-extrinsic-doping')) {
    const iNColdSeedMeans: number[] = [];
    const rhoNColdSeedMeans: number[] = [];
    const rhoPColdSeedMeans: number[] = [];
    const iNSeedMeans: number[] = [];
    const iPSeedMeans: number[] = [];
    const iIntSeedMeans: number[] = [];
    const rNSeedMeans: number[] = [];
    const rPSeedMeans: number[] = [];
    const rhoNHotSeedMeans: number[] = [];
    const rhoPHotSeedMeans: number[] = [];
    const rhoNormNColdSeedMeans: number[] = [];
    const rhoNormPColdSeedMeans: number[] = [];
    const rhoNormNHotSeedMeans: number[] = [];
    const rhoNormPHotSeedMeans: number[] = [];
    const eNormNColdSeedMeans: number[] = [];
    const eNormPColdSeedMeans: number[] = [];
    const eNormNHotSeedMeans: number[] = [];
    const eNormPHotSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l07ExtrinsicDoping', (j) => j.seed === seed && j.seedIndex === k);
      iNColdSeedMeans.push(Math.abs(res.iNCold));
      rhoNColdSeedMeans.push(res.rhoNCold);
      rhoPColdSeedMeans.push(res.rhoPCold);
      const iN = Math.abs(res.iN);
      const iP = Math.abs(res.iP);
      const iInt = Math.abs(res.iInt);
      iNSeedMeans.push(iN);
      iPSeedMeans.push(iP);
      iIntSeedMeans.push(iInt);
      rNSeedMeans.push(iN / Math.max(1e-4, iInt));
      rPSeedMeans.push(iP / Math.max(1e-4, iInt));
      rhoNHotSeedMeans.push(res.rhoNHot);
      rhoPHotSeedMeans.push(res.rhoPHot);
      rhoNormNColdSeedMeans.push(res.rhoNormNCold);
      rhoNormPColdSeedMeans.push(res.rhoNormPCold);
      rhoNormNHotSeedMeans.push(res.rhoNormNHot);
      rhoNormPHotSeedMeans.push(res.rhoNormPHot);
      eNormNColdSeedMeans.push(res.eNormNCold);
      eNormPColdSeedMeans.push(res.eNormPCold);
      eNormNHotSeedMeans.push(res.eNormNHot);
      eNormPHotSeedMeans.push(res.eNormPHot);
    }
    l07ExtrinsicDoping = {
      iNColdSeedMeans,
      rhoNColdSeedMeans,
      rhoPColdSeedMeans,
      iNSeedMeans,
      iPSeedMeans,
      iIntSeedMeans,
      rNSeedMeans,
      rPSeedMeans,
      rhoNHotSeedMeans,
      rhoPHotSeedMeans,
      rhoNormNColdSeedMeans,
      rhoNormPColdSeedMeans,
      rhoNormNHotSeedMeans,
      rhoNormPHotSeedMeans,
      eNormNColdSeedMeans,
      eNormPColdSeedMeans,
      eNormNHotSeedMeans,
      eNormPHotSeedMeans,
    };
  }

  let l08SteadyDc: L08SteadyDcSummary | null = null;
  if (cfg.includeL08SteadyDc && hasPreset('f8-pn-diode')) {
    const iFwdSeedMeans: number[] = [];
    const iRevSeedMeans: number[] = [];
    const fwdFreeInVacuumSeedMeans: number[] = [];
    const revFreeInVacuumSeedMeans: number[] = [];
    const fwdNetCrossingsSeedMeans: number[] = [];
    const revNetCrossingsSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l08SteadyDc', (j) => j.seed === seed && j.seedIndex === k);
      iFwdSeedMeans.push(res.iFwd);
      iRevSeedMeans.push(res.iRev);
      fwdFreeInVacuumSeedMeans.push(res.fwdFreeInVacuum);
      revFreeInVacuumSeedMeans.push(res.revFreeInVacuum);
      fwdNetCrossingsSeedMeans.push(res.fwdNetCrossings);
      revNetCrossingsSeedMeans.push(res.revNetCrossings);
    }
    l08SteadyDc = {
      iFwdSeedMeans,
      iRevSeedMeans,
      fwdFreeInVacuumSeedMeans,
      revFreeInVacuumSeedMeans,
      fwdNetCrossingsSeedMeans,
      revNetCrossingsSeedMeans,
    };
  }

  let l10Mosfet: L10MosfetSummary | null = null;
  if (cfg.includeL10Mosfet && hasPreset('f9-mosfet-transistor')) {
    const iDsOffSeedMeans: number[] = [];
    const iDsOnSeedMeans: number[] = [];
    const freeOxSeedMeans: number[] = [];
    const freedOxSeedMeans: number[] = [];
    const semiInOxOrGateSeedMeans: number[] = [];
    const netOxRateSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('l10Mosfet', (j) => j.seed === seed && j.seedIndex === k);
      iDsOffSeedMeans.push(res.iDsOff);
      iDsOnSeedMeans.push(res.iDsOn);
      freeOxSeedMeans.push(res.freeOx);
      freedOxSeedMeans.push(res.freedOx);
      semiInOxOrGateSeedMeans.push(res.semiInOxOrGate);
      netOxRateSeedMeans.push(res.netOxRate);
    }
    l10Mosfet = {
      iDsOffSeedMeans,
      iDsOnSeedMeans,
      freeOxSeedMeans,
      freedOxSeedMeans,
      semiInOxOrGateSeedMeans,
      netOxRateSeedMeans,
    };
  }

  let metalTempSweep: MetalTempSweepSummary | null = null;
  if (cfg.includeMetalTempSweep && hasPreset('f6-metal-temperature')) {
    const iColdSeedMeans: number[] = [];
    const iHotSeedMeans: number[] = [];
    const meanFreeColdSeedMeans: number[] = [];
    const meanFreeHotSeedMeans: number[] = [];
    const iRatioSeedMeans: number[] = [];
    const meanFreeRatioSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('metalTempSweep', (j) => j.seed === seed && j.seedIndex === k);
      iColdSeedMeans.push(res.iCold);
      iHotSeedMeans.push(res.iHot);
      meanFreeColdSeedMeans.push(res.meanFreeCold);
      meanFreeHotSeedMeans.push(res.meanFreeHot);
      iRatioSeedMeans.push(res.iHot / Math.max(1e-12, res.iCold));
      meanFreeRatioSeedMeans.push(
        res.meanFreeHot / Math.max(1e-12, res.meanFreeCold),
      );
    }
    metalTempSweep = {
      iColdSeedMeans,
      iHotSeedMeans,
      meanFreeColdSeedMeans,
      meanFreeHotSeedMeans,
      iRatioSeedMeans,
      meanFreeRatioSeedMeans,
      iColdMean: mean(iColdSeedMeans),
      iHotMean: mean(iHotSeedMeans),
      meanFreeColdMean: mean(meanFreeColdSeedMeans),
      meanFreeHotMean: mean(meanFreeHotSeedMeans),
      meanIRatio: mean(iRatioSeedMeans),
      meanFreeRatio: mean(meanFreeRatioSeedMeans),
    };
  }

  let f3EnergyThroughField: F3EnergyThroughFieldSummary | null = null;
  if (cfg.includeF3EnergyThroughField) {
    const bridgeShareSeedMeans: number[] = [];
    const intPoyntingSeedMeans: number[] = [];
    const intBathSeedMeans: number[] = [];
    const balanceErrorSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult(
        'f3EnergyThroughField',
        (j) => j.seed === seed && j.seedIndex === k,
      );
      bridgeShareSeedMeans.push(res.bridgeShare);
      intPoyntingSeedMeans.push(res.intPoynting);
      intBathSeedMeans.push(res.intBath);
      balanceErrorSeedMeans.push(res.balanceError);
    }
    f3EnergyThroughField = {
      bridgeShareSeedMeans,
      intPoyntingSeedMeans,
      intBathSeedMeans,
      balanceErrorSeedMeans,
    };
  }

  let l02PoyntingSmoothness: L02PoyntingSmoothnessSummary | null = null;
  if (cfg.includeL02PoyntingSmoothness) {
    const meanSSeedMeans: number[] = [];
    const cvSeedMeans: number[] = [];
    const maxOverMeanSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult(
        'l02PoyntingSmoothness',
        (j) => j.seed === seed && j.seedIndex === k,
      );
      meanSSeedMeans.push(res.meanS);
      cvSeedMeans.push(res.cv);
      maxOverMeanSeedMeans.push(res.maxOverMean);
    }
    l02PoyntingSmoothness = { meanSSeedMeans, cvSeedMeans, maxOverMeanSeedMeans };
  }

  let l07StoryboardGauss: L07StoryboardGaussSummary | null = null;
  if (cfg.includeL07StoryboardGauss) {
    const res = nextResult('l07StoryboardGauss', (j) => j.seed === 1 && j.seedIndex === 0);
    l07StoryboardGauss = {
      morphGaussDiffs: [...res.morphGaussDiffs],
      stepEndGauss: [...res.stepEndGauss],
      barRhoNorms: [...res.barRhoNorms],
      barENorms: [...res.barENorms],
      rhoN: res.rhoN,
      rhoP: res.rhoP,
      rhoSamples: res.rhoSamples,
      nRhoNorm: res.nRhoNorm,
      pRhoNorm: res.pRhoNorm,
      eNorm: res.eNorm,
    };
  }

  let l12StoryboardContract: L12StoryboardContractSummary | null = null;
  if (cfg.includeL12StoryboardContract) {
    const res = nextResult(
      'l12StoryboardContract',
      (j) => j.seed === 1 && j.seedIndex === 0,
    );
    l12StoryboardContract = {
      stepsRun: res.stepsRun,
      vInDc: res.vInDc,
      vOutDc: res.vOutDc,
      ampInAc: res.ampInAc,
      ampOutAc: res.ampOutAc,
      gainAc: res.gainAc,
      insTotalSlots: res.insTotalSlots,
      insFreedSlots: res.insFreedSlots,
      syncOk: res.syncOk,
    };
  }

  let l13StoryboardContract: L13StoryboardContractSummary | null = null;
  if (cfg.includeL13StoryboardContract) {
    const res = nextResult(
      'l13StoryboardContract',
      (j) => j.seed === 1 && j.seedIndex === 0,
    );
    l13StoryboardContract = {
      stepsRun: res.stepsRun,
      vInDc: res.vInDc,
      vOutDc: res.vOutDc,
      minVOutEdge: res.minVOutEdge,
      ampInAc: res.ampInAc,
      ampOutAc: res.ampOutAc,
      gainAc: res.gainAc,
      insTotalSlots: res.insTotalSlots,
      insFreedSlots: res.insFreedSlots,
      syncOk: res.syncOk,
    };
  }

  let tier1BondsV14: Tier1BondsV14JobSummary[] | null = null;
  if (cfg.includeTier1BondsV14) {
    const list: Tier1BondsV14JobSummary[] = [];
    for (const geometry of TIER1_BONDS_V14_GEOMETRIES) {
      for (let k = 0; k < cfg.seeds.length; k++) {
        const seed = cfg.seeds[k]!;
        const res = nextResult(
          'tier1BondsV14',
          (j) => j.geometry === geometry && j.seed === seed && j.seedIndex === k,
        );
        list.push({
          geometry: res.geometry,
          seed: res.seed,
          energy0: res.energy0,
          maxDrift: res.maxDrift,
          maxMomentumDrift: res.maxMomentumDrift,
          maxCharge: res.maxCharge,
          oxideFreeCount: res.oxideFreeCount,
          madmMeanI: res.madmMeanI,
        });
      }
    }
    tier1BondsV14 = list;
  }

  let tier1BondsF4: Tier1BondsF4Summary | null = null;
  if (cfg.includeTier1BondsF4) {
    const insulatorQSeedMeans: number[] = [];
    const vacuumQSeedMeans: number[] = [];
    const ratioSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('tier1BondsF4', (j) => j.seed === seed && j.seedIndex === k);
      insulatorQSeedMeans.push(res.insulatorQ);
      vacuumQSeedMeans.push(res.vacuumQ);
      ratioSeedMeans.push(res.ratio);
    }
    tier1BondsF4 = { insulatorQSeedMeans, vacuumQSeedMeans, ratioSeedMeans };
  }

  let tier1BondsF7: Tier1BondsF7Summary | null = null;
  if (cfg.includeTier1BondsF7) {
    const res = nextResult('tier1BondsF7', (j) => j.seed === 42 && j.seedIndex === 0);
    tier1BondsF7 = {
      meanFree: [...res.meanFree],
      slope: res.slope,
      r2: res.r2,
      niAt025: res.niAt025,
    };
  }

  let tier1RelationsF1: Tier1RelationsF1Summary | null = null;
  if (cfg.includeTier1RelationsF1) {
    const i2VSeedMeans: number[] = [];
    const i4VSeedMeans: number[] = [];
    const iH6SeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('tier1RelationsF1', (j) => j.seed === seed && j.seedIndex === k);
      i2VSeedMeans.push(res.i2V);
      i4VSeedMeans.push(res.i4V);
      iH6SeedMeans.push(res.iH6);
    }
    tier1RelationsF1 = { i2VSeedMeans, i4VSeedMeans, iH6SeedMeans };
  }

  let tier1RelationsF2: Tier1RelationsF2Summary | null = null;
  if (cfg.includeTier1RelationsF2) {
    const noiseSdSeedMeans: number[] = [];
    const peakFarVxSeedMeans: number[] = [];
    const endMeanDriftSeedMeans: number[] = [];
    const tFarSeedMeans: Array<number | null> = [];
    const maxTFarSeedMeans: number[] = [];
    const dispAtTFarSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('tier1RelationsF2', (j) => j.seed === seed && j.seedIndex === k);
      noiseSdSeedMeans.push(res.noiseSd);
      peakFarVxSeedMeans.push(res.peakFarVx);
      endMeanDriftSeedMeans.push(res.endMeanDrift);
      tFarSeedMeans.push(res.tFar);
      maxTFarSeedMeans.push(res.maxTFar);
      dispAtTFarSeedMeans.push(res.dispAtTFar);
    }
    tier1RelationsF2 = {
      noiseSdSeedMeans,
      peakFarVxSeedMeans,
      endMeanDriftSeedMeans,
      tFarSeedMeans,
      maxTFarSeedMeans,
      dispAtTFarSeedMeans,
    };
  }

  let tier1RelationsF3: Tier1RelationsF3Summary | null = null;
  if (cfg.includeTier1RelationsF3) {
    const bridgeShareSeedMeans: number[] = [];
    const intPoyntingSeedMeans: number[] = [];
    const intBathSeedMeans: number[] = [];
    const balanceErrorSeedMeans: number[] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const res = nextResult('tier1RelationsF3', (j) => j.seed === seed && j.seedIndex === k);
      bridgeShareSeedMeans.push(res.bridgeShare);
      intPoyntingSeedMeans.push(res.intPoynting);
      intBathSeedMeans.push(res.intBath);
      balanceErrorSeedMeans.push(res.balanceError);
    }
    tier1RelationsF3 = {
      bridgeShareSeedMeans,
      intPoyntingSeedMeans,
      intBathSeedMeans,
      balanceErrorSeedMeans,
    };
  }

  let sessionF2Polarity20V: SessionF2Polarity20VSummary | null = null;
  if (cfg.includeSessionF2Polarity20V) {
    const res = nextResult(
      'sessionF2Polarity20V',
      (j) => j.seed === 1 && j.seedIndex === 0,
    );
    sessionF2Polarity20V = {
      xferDelta: res.xferDelta,
      exLeftMean: res.exLeftMean,
      exRightMean: res.exRightMean,
      free1: res.free1,
      free2: res.free2,
    };
  }

  let tier1ConservationF63: Tier1ConservationF63Summary | null = null;
  if (cfg.includeTier1ConservationF63) {
    const uf0SeedMeans: number[] = [];
    const coarseSlopeSeedMeans: number[] = [];
    const coarseMax100SeedMeans: number[] = [];
    const fineSlopeSeedMeans: number[] = [];
    for (let k = 0; k < TIER1_CONSERVATION_F63_SEEDS.length; k++) {
      const seed = TIER1_CONSERVATION_F63_SEEDS[k]!;
      const res = nextResult(
        'tier1ConservationF63',
        (j) => j.seed === seed && j.seedIndex === k,
      );
      uf0SeedMeans.push(res.uf0);
      coarseSlopeSeedMeans.push(res.coarseSlope);
      coarseMax100SeedMeans.push(res.coarseMax100);
      fineSlopeSeedMeans.push(res.fineSlope);
    }
    tier1ConservationF63 = {
      seeds: [...TIER1_CONSERVATION_F63_SEEDS],
      uf0SeedMeans,
      coarseSlopeSeedMeans,
      coarseMax100SeedMeans,
      fineSlopeSeedMeans,
    };
  }

  let rcFeasibility: RcFeasibilitySummary | null = null;
  if (cfg.includeRcFeasibility) {
    const ac: RcAcSummary[] = [];
    for (const scene of RC_SCENE_IDS) {
      for (const frequency of RC_AC_FREQUENCIES) {
        const gainSeedMeans: number[] = [];
        const ampInSeedMeans: number[] = [];
        const ampOutSeedMeans: number[] = [];
        const vppFundInSeedMeans: number[] = [];
        const vppFundOutSeedMeans: number[] = [];
        const vppRawInSeedMeans: number[] = [];
        const vppRawOutSeedMeans: number[] = [];
        const gaugeRelDiffSeedMeans: number[] = [];
        for (let k = 0; k < cfg.seeds.length; k++) {
          const seed = cfg.seeds[k]!;
          const res = nextResult(
            'rcAc',
            (j) =>
              j.scene === scene &&
              j.frequency === frequency &&
              j.seed === seed &&
              j.seedIndex === k,
          );
          gainSeedMeans.push(res.gain);
          ampInSeedMeans.push(res.ampIn);
          ampOutSeedMeans.push(res.ampOut);
          vppFundInSeedMeans.push(res.vppFundIn);
          vppFundOutSeedMeans.push(res.vppFundOut);
          vppRawInSeedMeans.push(res.vppRawIn);
          vppRawOutSeedMeans.push(res.vppRawOut);
          if (scene === 'f10-rc-lowpass' && frequency <= 0.01) {
            gaugeRelDiffSeedMeans.push(res.gaugeRelDiff ?? Number.NaN);
          }
        }
        ac.push({
          scene,
          frequency,
          gainSeedMeans,
          ampInSeedMeans,
          ampOutSeedMeans,
          vppFundInSeedMeans,
          vppFundOutSeedMeans,
          vppRawInSeedMeans,
          vppRawOutSeedMeans,
          gaugeRelDiffSeedMeans,
        });
      }
    }
    const dc: RcDcSummary[] = [];
    for (const scene of RC_SCENE_IDS) {
      const tau63SeedMeans: number[] = [];
      const fcSeedMeans: number[] = [];
      const vCapFinalSeedMeans: number[] = [];
      const vOutDcSeedMeans: number[] = [];
      const iInExactSeedMeans: number[] = [];
      const condCrossPerStepSeedMeans: number[] = [];
      const sagPctSeedMeans: number[] = [];
      const freedSlotsSeedMeans: number[] = [];
      for (let k = 0; k < cfg.seeds.length; k++) {
        const seed = cfg.seeds[k]!;
        const res = nextResult(
          'rcDc',
          (j) => j.scene === scene && j.seed === seed && j.seedIndex === k,
        );
        tau63SeedMeans.push(res.tau63);
        fcSeedMeans.push(res.fc);
        vCapFinalSeedMeans.push(res.vCapFinal);
        vOutDcSeedMeans.push(res.vOutDc);
        iInExactSeedMeans.push(res.iInExact);
        condCrossPerStepSeedMeans.push(res.condCrossPerStep);
        sagPctSeedMeans.push(res.sagPct);
        freedSlotsSeedMeans.push(res.freedSlots);
      }
      dc.push({
        scene,
        tau63SeedMeans,
        fcSeedMeans,
        vCapFinalSeedMeans,
        vOutDcSeedMeans,
        iInExactSeedMeans,
        iInExactMean: mean(iInExactSeedMeans),
        condCrossPerStepSeedMeans,
        sagPctSeedMeans,
        freedSlotsSeedMeans,
      });
    }
    rcFeasibility = { ac, dc };
  }

  let mosfet70x40: Mosfet70x40Summary | null = null;
  if (cfg.includeMosfet70x40) {
    const steady: Mosfet70x40Summary['steady'] = [];
    const sequential: Mosfet70x40Summary['sequential'] = [];
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const steadyRes = nextResult(
        'mosfet70x40Steady',
        (j) => j.seed === seed && j.seedIndex === k,
      );
      steady.push({ seed, off: steadyRes.off, on: steadyRes.on });
    }
    for (let k = 0; k < cfg.seeds.length; k++) {
      const seed = cfg.seeds[k]!;
      const seqRes = nextResult(
        'mosfet70x40Sequential',
        (j) => j.seed === seed && j.seedIndex === k,
      );
      sequential.push({ seed, steps: seqRes.steps });
    }
    mosfet70x40 = { seeds: [...cfg.seeds], steady, sequential };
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
    l04DcStep1,
    l04AcStep3,
    l04Matrix,
    tier1ZeroBiasEquilibrium,
    tier1BilateralOhmic,
    l07ExtrinsicDoping,
    l08SteadyDc,
    f3EnergyThroughField,
    l02PoyntingSmoothness,
    l07StoryboardGauss,
    l12StoryboardContract,
    l13StoryboardContract,
    tier1BondsV14,
    tier1BondsF4,
    tier1BondsF7,
    tier1RelationsF1,
    tier1RelationsF2,
    tier1RelationsF3,
    sessionF2Polarity20V,
    tier1ConservationF63,
    l10Mosfet,
    metalTempSweep,
    rcFeasibility,
    mosfet70x40,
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
