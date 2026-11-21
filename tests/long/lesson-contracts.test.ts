/**
 * @module tests/long/lesson-contracts.test.ts — Multi-seed (3-seed) GPU-only lesson storyboard replay, voltmeter bound, and Tier 2 behavioural contract suite.
 * @scope
 * - Exports `RestatementEntry`, `KNOWN_GAP_RESTATEMENTS`, and re-exports collector types (`ChannelContractSummary`, `EdgeDensityContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `PsuWaveBlockSummary`, `PsuWaveSeedSummary`, `PsuWaveContractSummary`, `ZeroBiasContractSummary`, `LessonContractsArtifact`) from `tests/long/helpers/lessonContractsCollect.ts`.
 * - Collects all 11 interactive presets in `STAGE1_EXPERIMENTS` (29 step/stepless windows) across `SEEDS = [1, 2, 3]` on `WebGPUEngine` (`WARM_STEPS = 400`, `L02_INDUCTIVE_WARM_STEPS = 800` on `f2-field-before-flow`, `WINDOW_STEPS = 600`) via `collectLessonContracts` (either on Dawn via `getTestDevice` or on RTX Chrome when `EC_GPU_SESSION_CDP` is set, sized by `parseRtxWorkers` / `EC_RTX_WORKERS`), plus a 1-seed smoke window on `sandbox-editor`, a 3-seed `T = 0.25 eV` vs `0.65 eV` sweep on `f7-silicon-temperature`, a 3-seed hollow-core coil transient on `f5-inductor`, a 3-seed 6,000-step PSU emission-wave Fano trace on `f1-wide-vs-narrow` Step 1 (`psuWaveContract`), and a 3-seed 34,649-step zero-bias equilibrium replay on `f2-field-before-flow` Step 0 (`zeroBiasContract`), and a 3-seed `L03` Option `L03-A` constriction replay on `f1-wide-vs-narrow` (`400 + 1,400` steps, `l03NeckScaling`).
 * - Writes `artifacts/long/lesson-contracts.json` (plus optional non-finite `stringifyWithNonFinite` output to `EC_LESSON_CONTRACTS_RAW_OUT`) and enforces adapter vendor matching (`EC_GPU_ADAPTER`), per-window finite raw/HUD means, `1.15x` voltmeter bounds (`V_bar`, `V_wire`, `V_cap`, `V_diode`), Tier 2 relational/wave/zero-bias/wire-edge/pad-edge contracts (`L02`, `L03`, `L04`), the `L04` hardened DC dielectric-blocking gate (`l04DcStep1`), storyboard relations (`L01`, `L06`, `L08`), `L05` flyback bounds, and `G3-2`-isolated L01/L08 heterojunction conduction, depletion-widening and conductance-rectification checks (no open `PHYS-2B` `it.fails`).
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - THE lesson-contracts module SHALL execute all GPU replays in `beforeAll` so a simulation crash fails the suite immediately rather than satisfying an `it.fails` block.
 * - WHEN `EC_GPU_SESSION_CDP` is set, THE lesson-contracts module SHALL pass `parseRtxWorkers` of `EC_RTX_WORKERS` to `runChromeLessonContracts` and optionally write `stringifyWithNonFinite` output to `EC_LESSON_CONTRACTS_RAW_OUT` while leaving the Dawn path sequential.
 * - WHEN `EC_GPU_ADAPTER` is set, THE lesson-contracts module SHALL assert in a passing `it(...)` test that `adapterInfo.vendor === EC_GPU_ADAPTER`, failing closed if the vendor is missing.
 * - WHEN a step has nonzero effective source voltage and includes `V_bar`, `V_wire`, `V_cap`, or `V_diode`, THE lesson-contracts module SHALL assert `|gpuMean| <= 1.15 * |V_source|`.
 * - THE lesson-contracts module SHALL assert on `f1-wide-vs-narrow` Step 1 across 3 seeds that the post-1,000-step PSU pump transfer Fano factor satisfies `overallFano <= 1.27` ($N = 250$) and every 500-step block ($N = 25$) satisfies `fano <= 1.87` with `mu > 0`, SHALL assert on `f2-field-before-flow` Step 0 across 3 seeds over `ZERO_BIAS_WINDOW_STEPS = 34,649` steps that every seed satisfies `|I| < 0.03 A`, SHALL assert `wireRatio <= 1.10` on Tier 2 steps with nonzero wire interior (`L02` Steps 0..1, `L03` Step 1), SHALL assert `padRatio <= 1.10` on closed-loop `L02` Steps 0..1, `L03` Step 1, and open-circuit `L04` Steps 0..1 plus `padEdge <= 1.10` on open-circuit `L04` Steps 0..1, and SHALL assert 3-seed `|l04DcStep1.iInExactMean| < 0.005 A` with per-seed `condCrossPerStep < 0.0002`, `sagPct < 5.0`, and `freedSlots === 0`.
 * - EVERY closed `PHYS-2B` heterojunction contract SHALL read scalars whose positive finite companion norms (`Number.isFinite(val) && Math.abs(val) > 0`) are verified in the same `it(...)` test, and all GPU simulation SHALL execute in `beforeAll` with `0` async work inside `it` bodies (`G3-2`).
 * - WHEN `inductorTransient` is populated, THE lesson-contracts module SHALL assert `steadyClosedI > 0.50`, `steadyClosedVSwitch < 1.20`, `openTailI < 0.15 * steadyClosedI`, `phiClosed > 10.0`, `phiClosed / steadyClosedI` in `[7.296, 10.944]`, `phiOpen < 0.50 * phiClosed`, `maxOpenVSwitch > 8.0`, and `minSignedVCoil < -0.50` on every seed.
 * @see ./helpers/lessonContractsCollect.ts
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  parseRtxWorkers,
  runChromeLessonContracts,
  stringifyWithNonFinite,
  type AdapterInfoSummary,
} from '../../scripts/measure.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';
import {
  ZERO_BIAS_WINDOW_STEPS,
  collectLessonContracts,
  planPresetSteps,
  type ChannelContractSummary,
  type EdgeDensityContractSummary,
  type InductorTransientSummary,
  type L03NeckScalingContractSummary,
  type L04DcConditionSummary,
  type LessonContractsArtifact,
  type PsuWaveBlockSummary,
  type PsuWaveContractSummary,
  type PsuWaveSeedSummary,
  type SiliconTempSweepSummary,
  type StepContractSummary,
  type ZeroBiasContractSummary,
} from './helpers/lessonContractsCollect.js';

export type {
  ChannelContractSummary,
  EdgeDensityContractSummary,
  InductorTransientSummary,
  L03NeckScalingContractSummary,
  L04DcConditionSummary,
  LessonContractsArtifact,
  PsuWaveBlockSummary,
  PsuWaveContractSummary,
  PsuWaveSeedSummary,
  SiliconTempSweepSummary,
  StepContractSummary,
  ZeroBiasContractSummary,
};

export interface RestatementEntry {
  source: 'lesson-parity' | 'feasibility-parity' | 'feasibility-lesson';
  key: string;
  target:
    | 'tier1'
    | 'tier2'
    | 'PHYS-1A'
    | 'PHYS-1B1'
    | 'PHYS-1B2'
    | 'PHYS-1C'
    | 'PHYS-2A'
    | 'PHYS-2B'
    | 'PHYS-3'
    | '6A-R';
  verification: string;
}

export const KNOWN_GAP_RESTATEMENTS: readonly RestatementEntry[] = [
  // 23 entries from tests/long/lesson-parity.test.ts
  {
    source: 'lesson-parity',
    key: 'f1-materials-first-principles:2:I_bar',
    target: 'PHYS-2B',
    verification:
      'L01 Step 2 Semimetal vs Step 1 Insulator conduction contrast in tests/long/lesson-contracts.test.ts; heterojunction Fermi alignment, Ohmic contacts and semimetal calibration owned by PHYS-2B (with 6A-R storyboard corrections)',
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
    key: 'f4-capacitor:2:V_cap',
    target: 'tier2',
    verification:
      'L04 Step 2 (-4 V DC) polarity reversal (V_cap(step 2) < -1.5 V, |V_cap| <= 4.60 V) in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:1:V_switch',
    target: 'tier2',
    verification:
      'L05 hollow-core coil 3-seed transient (closed conduction, L05_CORE_BOX flux ratio, open-switch flyback > 8.0 V and coil polarity reversal) in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:2:V_switch',
    target: 'tier2',
    verification:
      'L05 hollow-core coil 3-seed transient (closed conduction, L05_CORE_BOX flux ratio, open-switch flyback > 8.0 V and coil polarity reversal) in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f5-inductor:3:V_switch',
    target: 'tier2',
    verification:
      'L05 hollow-core coil 3-seed transient (closed conduction, L05_CORE_BOX flux ratio, open-switch flyback > 8.0 V and coil polarity reversal) in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'lesson-parity',
    key: 'f8-pn-diode:1:V_diode',
    target: 'PHYS-2B',
    verification:
      'L08 Step 1 unbiased equilibrium (|V_diode(step 1)| < 0.25 V) in tests/long/lesson-contracts.test.ts; junction band alignment and depletion model owned by PHYS-2B',
  },
  {
    source: 'lesson-parity',
    key: 'f8-pn-diode:3:V_diode:bound-cpu',
    target: 'PHYS-2B',
    verification:
      'L08 Step 3 GPU voltmeter bound (|V_diode(step 3)| <= 1.15 * 6.0 = 6.90 V) and forward/reverse rectification in tests/long/lesson-contracts.test.ts; owned by PHYS-2B',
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
    target: 'tier1',
    verification:
      'Tier 1 F1 isothermal bath-coupled strip scaling and Tier 1 F3 resistiveLoop Poynting balance in tests/gpu/tier1-relations.test.ts; Tier 2 L03 Option L03-A neck conductance/current scaling in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts',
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
    target: 'tier1',
    verification:
      'Tier 1 discrete Yee Poynting theorem (vacuum O(dt^2) and resistiveLoop balance) in tests/gpu/tier1-relations.test.ts; Tier 2 f3-energy-through-field balance in tests/gpu/lessons-tier2.test.ts and tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F4',
    target: 'tier2',
    verification:
      'Tier 2 L04 DC charging/reversal contracts, open-circuit capacitor padRatio <= 1.10 (closed in PHYS-1B1), and the PHYS-2A hardened DC dielectric-blocking gate (|l04DcStep1.iInExactMean| < 0.005 A, per-seed condCrossPerStep < 0.0002, sagPct < 5.0, freedSlots === 0) in tests/long/lesson-contracts.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F5',
    target: 'tier1',
    verification:
      'Tier 1 F5 wide hollow-core loop vs zero-core bifilar hairpin magnetic energy and reverse terminal kick scaling in tests/gpu/tier1-fields.test.ts',
  },
  {
    source: 'feasibility-lesson',
    key: 'F6',
    target: 'PHYS-3',
    verification:
      'Tier 1 F6.1 and F6.3 closed-box symplectic energy conservation closed in PHYS-1A (tests/gpu/tier1-conservation.test.ts); metal displacementOnly R(T) scaling owned by PHYS-3',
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
    target: 'PHYS-2B',
    verification:
      'L08 3-seed PN junction equilibrium and rectification in tests/long/lesson-contracts.test.ts and tests/gpu/sessionController.test.ts; junction band alignment and depletion model owned by PHYS-2B',
  },
];

let device: GPUDevice | null = null;
let adapterInfo: AdapterInfoSummary = { vendor: '', architecture: '', description: '' };
const summaryByPresetStep = new Map<string, StepContractSummary>();
const allStepSummaries: StepContractSummary[] = [];
let sandboxSmokeFinite = false;
let siliconTempSweep: SiliconTempSweepSummary;
let inductorTransient: InductorTransientSummary;
let psuWaveContract: PsuWaveContractSummary;
let zeroBiasContract: ZeroBiasContractSummary;
let l03NeckScaling: L03NeckScalingContractSummary;

// Cached scalars verified in passing it(...) tests for companion it.fails(...) tests (rule G3-2)
let tier2PadEdgeRatios:
  | {
      l02Step0: number;
      l02Step1: number;
      l03Step1: number;
      l04Step0: number;
      l04Step1: number;
      l04Step0PadEdge: number;
      l04Step1PadEdge: number;
    }
  | undefined;
let l04DcStep1: L04DcConditionSummary | undefined;
let l01Step2SemimetalCurrent: { i1: number; i2: number } | undefined;
let l08RectificationCurrents: { iFwd: number; iRev: number } | undefined;

const interactivePresets = STAGE1_EXPERIMENTS.filter((p) => p.id !== 'sandbox-editor');

beforeAll(async () => {
  const cdpBase = process.env.EC_GPU_SESSION_CDP;
  let artifact: LessonContractsArtifact;
  if (cdpBase) {
    const workers = parseRtxWorkers(process.env.EC_RTX_WORKERS);
    artifact = await runChromeLessonContracts(cdpBase, {}, undefined, { workers });
  } else {
    device = await getTestDevice();
    artifact = await collectLessonContracts(device);
  }

  adapterInfo = artifact.adapterInfo;
  summaryByPresetStep.clear();
  allStepSummaries.length = 0;
  for (const stepSummary of artifact.steps) {
    summaryByPresetStep.set(`${stepSummary.presetId}:${stepSummary.stepIndex}`, stepSummary);
    allStepSummaries.push(stepSummary);
  }
  sandboxSmokeFinite = artifact.sandboxSmokeFinite;
  siliconTempSweep = artifact.siliconTempSweep!;
  inductorTransient = artifact.inductorTransient!;
  psuWaveContract = artifact.psuWaveContract!;
  zeroBiasContract = artifact.zeroBiasContract!;
  l03NeckScaling = artifact.l03NeckScaling!;
  l04DcStep1 = artifact.l04DcStep1!;

  const outPath = path.join('artifacts', 'long', 'lesson-contracts.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf-8');

  const rawOutPath = process.env.EC_LESSON_CONTRACTS_RAW_OUT?.trim();
  if (rawOutPath) {
    fs.mkdirSync(path.dirname(rawOutPath), { recursive: true });
    fs.writeFileSync(rawOutPath, stringifyWithNonFinite(artifact), 'utf-8');
  }
}, 3_600_000);

afterAll(() => {
  if (device) {
    releaseTestDevice();
    device = null;
  }
});

function getChannelMean(presetId: string, stepIndex: number, label: string): number {
  const summary = summaryByPresetStep.get(`${presetId}:${stepIndex}`);
  expect(summary, `Missing summary for ${presetId}:${stepIndex}`).toBeDefined();
  const ch = summary!.channels[label];
  expect(ch, `Missing channel ${label} on ${presetId}:${stepIndex}`).toBeDefined();
  return ch!.gpuMean;
}

describe('Multi-seed GPU-only lesson storyboard contracts & KNOWN_GAPS restatements', () => {
  it('reports the expected GPU adapter vendor when EC_GPU_ADAPTER is set (failing closed on missing vendor)', () => {
    expect(adapterInfo).toBeDefined();
    const expectedAdapter = process.env.EC_GPU_ADAPTER;
    if (expectedAdapter) {
      expect(adapterInfo.vendor.length).toBeGreaterThan(0);
      expect(adapterInfo.vendor).toBe(expectedAdapter);
    }
  });

  it('restates all 34 retired CPU-comparison KNOWN_GAPS entries onto Tier 1, Tier 2, or owning phases', () => {
    expect(KNOWN_GAP_RESTATEMENTS).toHaveLength(34);
    const lessonParityCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'lesson-parity',
    ).length;
    const feasParityCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'feasibility-parity',
    ).length;
    const feasLessonCount = KNOWN_GAP_RESTATEMENTS.filter(
      (e) => e.source === 'feasibility-lesson',
    ).length;

    expect(lessonParityCount).toBe(21);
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

  it('L02 (f2-field-before-flow) Step 0 3-seed zero-bias equilibrium contract: every seed |I| < 0.03 A over W = 34,649 steps', () => {
    expect(zeroBiasContract).toBeDefined();
    expect(zeroBiasContract.windowSteps).toBe(ZERO_BIAS_WINDOW_STEPS);
    expect(zeroBiasContract.seedMeans).toHaveLength(3);
    for (const seedMean of zeroBiasContract.seedMeans) {
      expect(Number.isFinite(seedMean)).toBe(true);
      expect(Math.abs(seedMean)).toBeLessThan(0.03);
    }
  });

  it('L03 (f1-wide-vs-narrow) Option L03-A 3-seed constriction scaling: G_neck(6)/G_neck(3) >= 1.60 and |I_wide(6)|/|I_wide(3)| >= 1.20', () => {
    expect(l03NeckScaling).toBeDefined();
    expect(l03NeckScaling.presetId).toBe('f1-wide-vs-narrow');
    expect(l03NeckScaling.warmSteps).toBe(400);
    expect(l03NeckScaling.windowSteps).toBe(1_400);
    expect(l03NeckScaling.gRatioSeedMeans).toHaveLength(3);
    expect(l03NeckScaling.iRatioSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(l03NeckScaling.iNarrowSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(l03NeckScaling.iWideSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(l03NeckScaling.dVNarrowSeedMeans[k]!).toBeGreaterThan(0.2);
      expect(l03NeckScaling.dVWideSeedMeans[k]!).toBeGreaterThan(0.2);
      expect(l03NeckScaling.gRatioSeedMeans[k]!).toBeGreaterThanOrEqual(1.6);
      expect(l03NeckScaling.iRatioSeedMeans[k]!).toBeGreaterThanOrEqual(1.2);
    }
    expect(l03NeckScaling.gRatioMean).toBeGreaterThanOrEqual(1.6);
    expect(l03NeckScaling.iRatioMean).toBeGreaterThanOrEqual(1.2);
  });

  it('L03 (f1-wide-vs-narrow) Step 1 3-seed PSU emission-wave contract: shot-noise Fano bound <= 1.27 over steps 1000..6000 and <= 1.87 with mu > 0 in every 500-step block', () => {
    expect(psuWaveContract).toBeDefined();
    expect(psuWaveContract.seeds).toHaveLength(3);
    for (const seedRes of psuWaveContract.seeds) {
      expect(seedRes.sampleCount).toBe(250);
      expect(seedRes.overallMu).toBeGreaterThan(0);
      expect(seedRes.overallFano).toBeLessThanOrEqual(1.27);
      expect(seedRes.blocks).toHaveLength(10);
      for (const b of seedRes.blocks) {
        expect(b.sampleCount).toBe(25);
        expect(b.mu).toBeGreaterThan(0);
        expect(b.fano).toBeLessThanOrEqual(1.87);
      }
      expect(seedRes.minBlockMu).toBeGreaterThan(0);
      expect(seedRes.maxBlockFano).toBeLessThanOrEqual(1.87);
    }
  });

  it('Tier 2 3-seed wire edge-density contract (wireRatio <= 1.10 where wireInterior > 0) and finite positive padRatio / padEdge companion norms on L02 steps 0..1, L03 step 1, and L04 steps 0..1', () => {
    const l02s0 = summaryByPresetStep.get('f2-field-before-flow:0')?.edges;
    const l02s1 = summaryByPresetStep.get('f2-field-before-flow:1')?.edges;
    const l03s1 = summaryByPresetStep.get('f1-wide-vs-narrow:1')?.edges;
    const l04s0 = summaryByPresetStep.get('f4-capacitor:0')?.edges;
    const l04s1 = summaryByPresetStep.get('f4-capacitor:1')?.edges;

    expect(l02s0).toBeDefined();
    expect(l02s1).toBeDefined();
    expect(l03s1).toBeDefined();
    expect(l04s0).toBeDefined();
    expect(l04s1).toBeDefined();

    expect(l02s0!.wireRatio).not.toBeNull();
    expect(l02s0!.wireRatio!).toBeGreaterThan(0);
    expect(l02s0!.wireRatio!).toBeLessThanOrEqual(1.10);

    expect(l02s1!.wireRatio).not.toBeNull();
    expect(l02s1!.wireRatio!).toBeGreaterThan(0);
    expect(l02s1!.wireRatio!).toBeLessThanOrEqual(1.10);

    expect(l03s1!.wireRatio).not.toBeNull();
    expect(l03s1!.wireRatio!).toBeGreaterThan(0);
    expect(l03s1!.wireRatio!).toBeLessThanOrEqual(1.10);

    expect(l04s0!.wireInterior).toBe(0);
    expect(l04s0!.wireRatio).toBeNull();
    expect(l04s1!.wireInterior).toBe(0);
    expect(l04s1!.wireRatio).toBeNull();

    for (const e of [l02s0!, l02s1!, l03s1!, l04s0!, l04s1!]) {
      expect(e.padRatio !== null && Number.isFinite(e.padRatio) && e.padRatio > 0).toBe(true);
      expect(Number.isFinite(e.padEdge) && e.padEdge > 0).toBe(true);
      expect(Number.isFinite(e.padInterior) && e.padInterior > 0).toBe(true);
    }
    tier2PadEdgeRatios = {
      l02Step0: l02s0!.padRatio!,
      l02Step1: l02s1!.padRatio!,
      l03Step1: l03s1!.padRatio!,
      l04Step0: l04s0!.padRatio!,
      l04Step1: l04s1!.padRatio!,
      l04Step0PadEdge: l04s0!.padEdge,
      l04Step1PadEdge: l04s1!.padEdge,
    };
  });

  it(
    'Tier 2 3-seed closed-loop contact-pad edge-density contract: padRatio <= 1.10 on L02 steps 0..1 and L03 step 1, and padEdge <= 1.10 on L04 steps 0..1',
    () => {
      expect(tier2PadEdgeRatios).toBeDefined();
      expect(tier2PadEdgeRatios!.l02Step0).toBeLessThanOrEqual(1.10);
      expect(tier2PadEdgeRatios!.l02Step1).toBeLessThanOrEqual(1.10);
      expect(tier2PadEdgeRatios!.l03Step1).toBeLessThanOrEqual(1.10);
      expect(tier2PadEdgeRatios!.l04Step0PadEdge).toBeLessThanOrEqual(1.10);
      expect(tier2PadEdgeRatios!.l04Step1PadEdge).toBeLessThanOrEqual(1.10);
    },
  );

  it(
    'Tier 2 3-seed open-circuit capacitor pad-interior-depletion contract: padRatio <= 1.10 on L04 steps 0..1',
    () => {
      expect(tier2PadEdgeRatios).toBeDefined();
      expect(tier2PadEdgeRatios!.l04Step0).toBeLessThanOrEqual(1.10);
      expect(tier2PadEdgeRatios!.l04Step1).toBeLessThanOrEqual(1.10);
    },
  );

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
    expect(Math.abs(i1)).toBeLessThan(0.15);

    expect(v2).toBeLessThan(-1.5);
    expect(i2).toBeGreaterThan(0.15);
    expect(Math.abs(i2)).toBeGreaterThan(Math.abs(i1));
  });

  it('L04 (f4-capacitor) hardened DC dielectric blocking: 3-seed |I_in(step 1) contiguous half-window current| < 0.005 A with bound-subtracted mid-gap conduction, sag and freed-slot checks', () => {
    expect(l04DcStep1).toBeDefined();
    expect(l04DcStep1!.iInExactSeedMeans).toHaveLength(3);
    expect(Number.isFinite(l04DcStep1!.iInExactMean)).toBe(true);
    expect(Math.abs(l04DcStep1!.iInExactMean)).toBeLessThan(0.005);
    for (let k = 0; k < 3; k++) {
      expect(Number.isFinite(l04DcStep1!.condCrossPerStepSeedMeans[k]!)).toBe(true);
      expect(l04DcStep1!.condCrossPerStepSeedMeans[k]!).toBeLessThan(0.0002);
      expect(l04DcStep1!.sagPctSeedMeans[k]!).toBeLessThan(5.0);
      expect(l04DcStep1!.freedSlotsSeedMeans[k]!).toBe(0);
    }
  });

  it('L01 (f1-materials-first-principles) 3-seed storyboard relations: 0 V equilibrium and Insulator blocking with a finite positive Step 2 companion norm', () => {
    const i0 = Math.abs(getChannelMean('f1-materials-first-principles', 0, 'I_bar'));
    const i1 = Math.abs(getChannelMean('f1-materials-first-principles', 1, 'I_bar'));
    const i2 = Math.abs(getChannelMean('f1-materials-first-principles', 2, 'I_bar'));

    expect(i0).toBeLessThan(0.20);
    expect(i1).toBeLessThan(0.15);
    expect(Number.isFinite(i1) && i1 > 0).toBe(true);
    expect(Number.isFinite(i2) && i2 > 0).toBe(true);
    l01Step2SemimetalCurrent = { i1, i2 };
  });

  it('L01 (f1-materials-first-principles) Step 2 Metal-Semimetal heterojunction conduction: |I_bar(step 2)| > 0.50 A and > 10 * |I_bar(step 1)|', () => {
    expect(l01Step2SemimetalCurrent).toBeDefined();
    expect(l01Step2SemimetalCurrent!.i2).toBeGreaterThan(0.5);
    expect(l01Step2SemimetalCurrent!.i2).toBeGreaterThan(10 * l01Step2SemimetalCurrent!.i1);
  });

  it('L05 (f5-inductor) 3-seed hollow-core coil transient: closed conduction, L05_CORE_BOX Ampere-turn non-cancellation, flux collapse, flyback over-voltage and coil polarity reversal', () => {
    expect(inductorTransient.steadyClosedISeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      const iClosed = inductorTransient.steadyClosedISeedMeans[k]!;
      const vSwitchClosed = inductorTransient.steadyClosedVSwitchSeedMeans[k]!;
      const iOpenTail = inductorTransient.openTailISeedMeans[k]!;
      const phiClosed = inductorTransient.phiClosedSeedMeans[k]!;
      const phiOpen = inductorTransient.phiOpenSeedMeans[k]!;

      expect(iClosed).toBeGreaterThan(0.50);
      expect(vSwitchClosed).toBeLessThan(1.20);
      expect(iOpenTail).toBeLessThan(0.15 * iClosed);
      expect(phiClosed).toBeGreaterThan(10.0);
      expect(phiClosed / iClosed).toBeGreaterThanOrEqual(7.296);
      expect(phiClosed / iClosed).toBeLessThanOrEqual(10.944);
      expect(phiOpen).toBeLessThan(0.50 * phiClosed);
      expect(inductorTransient.maxOpenVSwitchSeedMeans[k]!).toBeGreaterThan(8.0);
      expect(inductorTransient.minSignedVCoilSeedMeans[k]!).toBeLessThan(-0.50);
    }
  });

  it('L06 (f7-silicon-temperature) 3-seed thermal carrier monotonicity: |I_silicon(T = 0.65)| > 2 * |I_silicon(T = 0.25)|', () => {
    expect(
      Number.isFinite(siliconTempSweep.iT025Mean) && siliconTempSweep.iT025Mean > 0,
    ).toBe(true);
    expect(
      Number.isFinite(siliconTempSweep.iT065Mean) && siliconTempSweep.iT065Mean > 0,
    ).toBe(true);
    expect(siliconTempSweep.iT065Mean).toBeGreaterThan(2 * siliconTempSweep.iT025Mean);
  });

  it('L08 (f8-pn-diode) 3-seed unbiased equilibrium and forward conduction with a finite positive reverse companion norm', () => {
    const vStep1 = Math.abs(getChannelMean('f8-pn-diode', 1, 'V_diode'));
    const iFwd = Math.abs(getChannelMean('f8-pn-diode', 2, 'I_diode'));
    const iRev = Math.abs(getChannelMean('f8-pn-diode', 3, 'I_diode'));

    expect(vStep1).toBeLessThan(0.25);
    expect(iFwd).toBeGreaterThan(0.20);
    expect(Number.isFinite(iRev) && iRev > 0).toBe(true);
    l08RectificationCurrents = { iFwd, iRev };
  });

  it('L08 (f8-pn-diode) 3-seed sequential storyboard bounds, depletion widening and conductance rectification', () => {
    expect(l08RectificationCurrents).toBeDefined();
    const v0 = Math.abs(getChannelMean('f8-pn-diode', 0, 'V_diode'));
    const v1 = Math.abs(getChannelMean('f8-pn-diode', 1, 'V_diode'));
    const v2 = Math.abs(getChannelMean('f8-pn-diode', 2, 'V_diode'));
    const v3 = Math.abs(getChannelMean('f8-pn-diode', 3, 'V_diode'));
    expect(v0).toBeLessThan(0.25);
    expect(v1).toBeLessThan(0.25);
    expect(v2).toBeLessThanOrEqual(1.15 * 13.0);
    expect(v3).toBeLessThanOrEqual(1.15 * 6.0);
    const step2 = summaryByPresetStep.get('f8-pn-diode:2')!;
    const step3 = summaryByPresetStep.get('f8-pn-diode:3')!;
    expect(step2.depletionWidthCells).toBeDefined();
    expect(step3.depletionWidthCells).toBeDefined();
    expect(step3.depletionWidthCells! / step2.depletionWidthCells!).toBeGreaterThanOrEqual(1.6);
    expect(
      l08RectificationCurrents!.iFwd / 13.0,
    ).toBeGreaterThan(l08RectificationCurrents!.iRev / 6.0);
  });
});
