/**
 * @module tests/long/lesson-contracts.test.ts — Multi-seed (3-seed) GPU-only lesson storyboard replay, voltmeter bound, and Tier 2 behavioural contract suite.
 * @scope
 * - Exports `RestatementEntry`, `KNOWN_GAP_RESTATEMENTS`, and re-exports collector types (`ChannelContractSummary`, `EdgeDensityContractSummary`, `StepContractSummary`, `InductorTransientSummary`, `SiliconTempSweepSummary`, `PsuWaveBlockSummary`, `PsuWaveSeedSummary`, `PsuWaveContractSummary`, `ZeroBiasContractSummary`, `F3EnergyThroughFieldSummary`, `L02PoyntingSmoothnessSummary`, `L07StoryboardGaussSummary`, `L12StoryboardContractSummary`, `L13StoryboardContractSummary`, `Tier1BondsV14JobSummary`, `Tier1BondsF4Summary`, `Tier1BondsF7Summary`, `Tier1RelationsF1Summary`, `Tier1RelationsF2Summary`, `Tier1RelationsF3Summary`, `SessionF2Polarity20VSummary`, `Tier1ConservationF63Summary`, `LessonContractsArtifact`) from `tests/long/helpers/lessonContractsCollect.ts`.
 * - Collects all 13 interactive presets in `STAGE1_EXPERIMENTS` (46 step/stepless windows, including the promoted 4-step `L10` `f9-mosfet-transistor` `G0_planar_8ion` storyboard) across `SEEDS = [1, 2, 3]` on `WebGPUEngine` (`WARM_STEPS = 400`, `L02_INDUCTIVE_WARM_STEPS = 800` on `f2-field-before-flow`, `'f7b-extrinsic-doping': 800`, `WINDOW_STEPS = 600`) via `collectLessonContracts` (either on Dawn via `getTestDevice` or on RTX Chrome when `EC_GPU_SESSION_CDP` is set, sized by `parseRtxWorkers` / `EC_RTX_WORKERS`), plus a 1-seed smoke window on `sandbox-editor`, a 3-seed `T = 0.25 eV` vs `0.65 eV` sweep derived from `f7-silicon-temperature` steps 0/2, a 3-seed hollow-core coil transient on `f5-inductor`, a 3-seed 6,000-step PSU emission-wave Fano trace on `f1-wide-vs-narrow` Step 1 (`psuWaveContract`), and a 3-seed 34,649-step zero-bias equilibrium replay on `f2-field-before-flow` Step 0 (`zeroBiasContract`), a 3-seed `L03` Option `L03-A` constriction replay on `f1-wide-vs-narrow` (`400 + 1,400` steps, `l03NeckScaling`), and the `PERF-1` 13 relocated job kinds (`f3EnergyThroughField`, `l02PoyntingSmoothness`, `l07StoryboardGauss`, `l12StoryboardContract`, `l13StoryboardContract`, `tier1BondsV14`, `tier1BondsF4`, `tier1BondsF7`, `tier1RelationsF1`, `tier1RelationsF2`, `tier1RelationsF3`, `sessionF2Polarity20V`, `tier1ConservationF63`) making `123` default jobs (`l10Mosfet` is opt-in, default `false`).
 * - Writes `artifacts/long/lesson-contracts.json` (plus optional non-finite `stringifyWithNonFinite` output to `EC_LESSON_CONTRACTS_RAW_OUT`) and enforces adapter vendor matching (`EC_GPU_ADAPTER`), per-window finite raw/HUD means, `1.15x` voltmeter bounds (`V_bar`, `V_wire`, `V_cap`, `V_diode`, `V_silicon`, `V_channel`, `V_in`, `V_out`), Tier 2 relational/wave/zero-bias/wire-edge/pad-edge contracts (`L02`, `L03`, `L04`), the `L04` hardened DC dielectric-blocking gate (`l04DcStep1`), the 3-seed `L04` Step 3 anti-phase AC fundamental/RMS contract (`l04AcStep3`), storyboard relations (`L01`, `L06`, `L07`, `L08`, `L10`, `L12`, `L13`), `L05` flyback bounds, and `G3-2`-isolated L01/L08 heterojunction conduction, depletion-widening and conductance-rectification checks (no open `PHYS-2B` `it.fails`).
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - THE lesson-contracts module SHALL execute all GPU replays in `beforeAll` so a simulation crash fails the suite immediately rather than satisfying an `it.fails` block.
 * - WHEN `EC_GPU_SESSION_CDP` is set, THE lesson-contracts module SHALL pass `parseRtxWorkers` of `EC_RTX_WORKERS` to `runChromeLessonContracts` and optionally write `stringifyWithNonFinite` output to `EC_LESSON_CONTRACTS_RAW_OUT` while leaving the Dawn path sequential.
 * - WHEN `EC_GPU_ADAPTER` is set, THE lesson-contracts module SHALL assert in a passing `it(...)` test that `adapterInfo.vendor === EC_GPU_ADAPTER`, failing closed if the vendor is missing.
 * - WHEN a step has nonzero effective source voltage and includes `V_bar`, `V_wire`, `V_cap`, `V_diode`, `V_silicon`, `V_channel`, `V_in`, or `V_out`, THE lesson-contracts module SHALL assert `|gpuMean| <= 1.15 * |V_source|` (never `V_gs`).
 * - THE lesson-contracts module SHALL assert 3-seed sequential replay bounds for Block D RC filters: `L12` `stepIndex 0` `V_in > 5.0 V` and `V_out > 2.5 V`, `L13` `stepIndex 0` `V_in > 5.0 V` and `|V_out| < 1.0 V`, and `L13` `stepIndex 1` `V_in < -3.0 V` and `V_out < -0.3 V` (negative edge polarity on every seed).
 * - THE lesson-contracts module SHALL assert on `f1-wide-vs-narrow` Step 1 across 3 seeds that the post-1,000-step PSU pump transfer Fano factor satisfies `overallFano <= 1.27` ($N = 250$) and every 500-step block ($N = 25$) satisfies `fano <= 1.87` with `mu > 0`, SHALL assert on `f2-field-before-flow` Step 0 across 3 seeds over `ZERO_BIAS_WINDOW_STEPS = 34,649` steps that every seed satisfies `|I| < 0.03 A`, SHALL assert `wireRatio <= 1.10` on Tier 2 steps with nonzero wire interior (`L02` Steps 0..1, `L03` Step 1), SHALL assert `padRatio <= 1.10` on closed-loop `L02` Steps 0..1, `L03` Step 1, and open-circuit `L04` Steps 0..1 plus `padEdge <= 1.10` on open-circuit `L04` Steps 0..1, SHALL assert 3-seed `|l04DcStep1.iInExactMean| < 0.005 A` with per-seed `condCrossPerStep < 0.0002`, `sagPct < 5.0`, and `freedSlots === 0`, and SHALL assert 3-seed per-seed `vCapFundAmp > 1.0 V`, `vCapMaxAbs <= 9.20 V`, `iAcRms > 0.15 A`, `iAcFundAmp > 0.30 A`, and `freedSlots === 0` on `l04AcStep3`.
 * - EVERY closed `PHYS-2B` heterojunction contract SHALL read scalars whose positive finite companion norms (`Number.isFinite(val) && Math.abs(val) > 0`) are verified in the same `it(...)` test, and all GPU simulation SHALL execute in `beforeAll` with `0` async work inside `it` bodies (`G3-2`).
 * - WHEN `inductorTransient` is populated, THE lesson-contracts module SHALL assert `steadyClosedI > 0.50`, `steadyClosedVSwitch < 1.20`, `openTailI < 0.15 * steadyClosedI`, `phiClosed > 10.0`, `phiClosed / steadyClosedI` in `[7.296, 10.944]`, `phiOpen < 0.50 * phiClosed`, `maxOpenVSwitch > 8.0`, and `minSignedVCoil < -0.50` on every seed.
 * - THE lesson-contracts module SHALL assert `L06` NTC ratio `>= 5.0` with monotonic step `0..2` currents and thermometer rise plus step `3` semimetal collapse, `L07` steady `rN >= 5.0`, `rP >= 3.0`, `|I_N| > 2.5 |I_P|` with full-bar `meanRhoSites` bounds and positive companion norms plus sequential storyboard bounds, and `L08` Checkpoint `6B-1` `W_dep(3)/W_dep(0) >= 1.6` alongside `W_dep(3)/W_dep(2) >= 1.6`.
 * - THE lesson-contracts module SHALL assert on 3-seed `L08` that forward-bias Step 2 collapses depletion (`W_dep(2) < 1.5`), reverse-bias Step 3 widens depletion (`W_dep(3) >= 8.0`), and `W_dep(3)/max(1.0, W_dep(2)) >= 1.6`.
 * - THE lesson-contracts module SHALL enforce the relocated 1-to-1 `PERF-1` bounds: `L06` `T(2) > T(0) + 0.25`, 3-seed `F3`/`L02` Poynting, `L07` `l07StoryboardGauss` morph/end-Gauss/bar-neutrality, `L12`/`L13` 1,920/2,200-step storyboards, `V14`/`F4`/`F7`/`F1`/`F2`/`F3` bonds and relations jobs, `sessionF2Polarity20V`, `tier1ConservationF63`, and `l08SteadyDc` `fwdFreeInVacuum === 0`, `revFreeInVacuum === 0`, and `mean(fwdNetCrossings) >= 6 * max(1, |mean(revNetCrossings)|)`, plus RTX-calibrated `tier1BondsF7` `r2 >= 0.90`.
 * - THE lesson-contracts module SHALL assert non-null `madmMeanI < 0.02 A` on all `3` seeds of `tier1BondsV14` MADM after `2,000`-step warmup and cross-face bound polarization subtraction.
 * - THE lesson-contracts module SHALL assert on 3-seed `f9-mosfet-transistor` `stepIndex 0..3` sequential storyboard `I_DS` that steps `0..1` are finite, `I_DS(2) > 0.20 A`, `I_DS(3) > 0.10 A`, and `|I_DS(2)| >= 3.0 * max(1e-3, |I_DS(0)|)`.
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
import { expectPositiveNorm } from '../gpu/helpers/guard.js';
import {
  ZERO_BIAS_WINDOW_STEPS,
  collectLessonContracts,
  mean,
  planPresetSteps,
  type ChannelContractSummary,
  type EdgeDensityContractSummary,
  type F3EnergyThroughFieldSummary,
  type InductorTransientSummary,
  type L02PoyntingSmoothnessSummary,
  type L03NeckScalingContractSummary,
  type L04AcStep3Summary,
  type L04DcConditionSummary,
  type L07ExtrinsicDopingSummary,
  type L07StoryboardGaussSummary,
  type L08SteadyDcSummary,
  type L12StoryboardContractSummary,
  type L13StoryboardContractSummary,
  type L10MosfetSummary,
  type LessonContractsArtifact,
  type MetalTempSweepSummary,
  type PsuWaveBlockSummary,
  type PsuWaveContractSummary,
  type PsuWaveSeedSummary,
  type SessionF2Polarity20VSummary,
  type SiliconTempSweepSummary,
  type StepContractSummary,
  type Tier1BilateralOhmicSummary,
  type Tier1BondsF4Summary,
  type Tier1BondsF7Summary,
  type Tier1BondsV14JobSummary,
  type Tier1ConservationF63Summary,
  type Tier1RelationsF1Summary,
  type Tier1RelationsF2Summary,
  type Tier1RelationsF3Summary,
  type Tier1ZeroBiasEquilibriumSummary,
  type ZeroBiasContractSummary,
} from './helpers/lessonContractsCollect.js';

export type {
  ChannelContractSummary,
  EdgeDensityContractSummary,
  F3EnergyThroughFieldSummary,
  InductorTransientSummary,
  L02PoyntingSmoothnessSummary,
  L03NeckScalingContractSummary,
  L04AcStep3Summary,
  L04DcConditionSummary,
  L07ExtrinsicDopingSummary,
  L07StoryboardGaussSummary,
  L08SteadyDcSummary,
  L12StoryboardContractSummary,
  L13StoryboardContractSummary,
  L10MosfetSummary,
  LessonContractsArtifact,
  MetalTempSweepSummary,
  PsuWaveBlockSummary,
  PsuWaveContractSummary,
  PsuWaveSeedSummary,
  SessionF2Polarity20VSummary,
  SiliconTempSweepSummary,
  StepContractSummary,
  Tier1BilateralOhmicSummary,
  Tier1BondsF4Summary,
  Tier1BondsF7Summary,
  Tier1BondsV14JobSummary,
  Tier1ConservationF63Summary,
  Tier1RelationsF1Summary,
  Tier1RelationsF2Summary,
  Tier1RelationsF3Summary,
  Tier1ZeroBiasEquilibriumSummary,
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
    target: 'tier2',
    verification:
      'L01 Step 2 Semimetal vs Step 1 Insulator conduction contrast in tests/long/lesson-contracts.test.ts; closed in PHYS-2B; L01 T = 0.25 eV stability floor and live-morph Gauss reconciliation closed in 6A-R',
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
      'L02 Step 3 -14 V polarity reversal (I(-14 V) > +1.0 A) vs Step 2 +8 V and Ohmic ratio |I(-14 V)| / |I(8 V)| in [1.35, 2.15] in tests/long/lesson-contracts.test.ts and tests/gpu/lessons-tier2.test.ts',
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
    target: 'tier2',
    verification:
      'L08 Step 1 unbiased equilibrium (|V_diode(step 1)| < 0.25 V) in tests/long/lesson-contracts.test.ts; closed in PHYS-2B',
  },
  {
    source: 'lesson-parity',
    key: 'f8-pn-diode:3:V_diode:bound-cpu',
    target: 'tier2',
    verification:
      'L08 Step 3 GPU voltmeter bound (<= 6.90 V) and neutral-start l08SteadyDc rectification (>= 10x conductance / >= 20x current) in tests/long/lesson-contracts.test.ts; closed in PHYS-2B/PHYS-3',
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
      'Tier 1 thermal carrier monotonicity in tests/gpu/tier1-bonds.test.ts and L06 |I(T=0.65)| >= 5 * |I(T=0.25)| in tests/long/lesson-contracts.test.ts',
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
    target: 'tier2',
    verification:
      'Tier 1 F6.1/F6.3 closed-box energy conservation (PHYS-1A, tests/gpu/tier1-conservation.test.ts) and Classical F6 constant-density metallic effusion contract metalTempSweep (>= 1.30x 3-seed mean current gain inside (1.0, 1.844], meanFree ratio in [0.90, 1.10]) in tests/long/lesson-contracts.test.ts; closed in PHYS-3',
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
    target: 'tier1',
    verification:
      'Tier 1 F8 discrete-siteX P-type vacancy-drift micro-oracle in tests/gpu/tier1-bonds.test.ts and L08 3-seed PN junction contracts in tests/long/lesson-contracts.test.ts; closed in PHYS-2B/PHYS-3',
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
let tier1ZeroBiasEquilibrium: Tier1ZeroBiasEquilibriumSummary;
let tier1BilateralOhmic: Tier1BilateralOhmicSummary;
let l07ExtrinsicDoping: L07ExtrinsicDopingSummary;
let l08SteadyDc: L08SteadyDcSummary;
let metalTempSweep: MetalTempSweepSummary;
let f3EnergyThroughField: F3EnergyThroughFieldSummary;
let l02PoyntingSmoothness: L02PoyntingSmoothnessSummary;
let l07StoryboardGauss: L07StoryboardGaussSummary;
let l12StoryboardContract: L12StoryboardContractSummary;
let l13StoryboardContract: L13StoryboardContractSummary;
let tier1BondsV14: Tier1BondsV14JobSummary[];
let tier1BondsF4: Tier1BondsF4Summary;
let tier1BondsF7: Tier1BondsF7Summary;
let tier1RelationsF1: Tier1RelationsF1Summary;
let tier1RelationsF2: Tier1RelationsF2Summary;
let tier1RelationsF3: Tier1RelationsF3Summary;
let sessionF2Polarity20V: SessionF2Polarity20VSummary;
let tier1ConservationF63: Tier1ConservationF63Summary;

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
let l04AcStep3: L04AcStep3Summary | undefined;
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
  l04AcStep3 = artifact.l04AcStep3!;
  tier1ZeroBiasEquilibrium = artifact.tier1ZeroBiasEquilibrium!;
  tier1BilateralOhmic = artifact.tier1BilateralOhmic!;
  l07ExtrinsicDoping = artifact.l07ExtrinsicDoping!;
  l08SteadyDc = artifact.l08SteadyDc!;
  metalTempSweep = artifact.metalTempSweep!;
  f3EnergyThroughField = artifact.f3EnergyThroughField!;
  l02PoyntingSmoothness = artifact.l02PoyntingSmoothness!;
  l07StoryboardGauss = artifact.l07StoryboardGauss!;
  l12StoryboardContract = artifact.l12StoryboardContract!;
  l13StoryboardContract = artifact.l13StoryboardContract!;
  tier1BondsV14 = artifact.tier1BondsV14!;
  tier1BondsF4 = artifact.tier1BondsF4!;
  tier1BondsF7 = artifact.tier1BondsF7!;
  tier1RelationsF1 = artifact.tier1RelationsF1!;
  tier1RelationsF2 = artifact.tier1RelationsF2!;
  tier1RelationsF3 = artifact.tier1RelationsF3!;
  sessionF2Polarity20V = artifact.sessionF2Polarity20V!;
  tier1ConservationF63 = artifact.tier1ConservationF63!;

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

  it('produces finite 3-seed raw and HUD means across all 46 interactive windows and 1-seed sandbox-editor smoke', () => {
    expect(allStepSummaries).toHaveLength(46);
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

    expect(i3).toBeGreaterThan(1.0);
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

  it('L04 (f4-capacitor) Step 3 3-seed anti-phase AC contract: vCapFundAmp > 1.0 V, vCapMaxAbs <= 9.20 V, iAcRms > 0.15 A, iAcFundAmp > 0.30 A, freedSlots === 0', () => {
    expect(l04AcStep3).toBeDefined();
    expect(l04AcStep3!.vCapFundAmpSeedMeans).toHaveLength(3);
    expect(l04AcStep3!.iAcRmsSeedMeans).toHaveLength(3);
    expect(l04AcStep3!.iAcFundAmpSeedMeans).toHaveLength(3);
    expect(l04AcStep3!.vCapMaxAbsSeedMeans).toHaveLength(3);
    expect(l04AcStep3!.freedSlotsSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(Number.isFinite(l04AcStep3!.vCapFundAmpSeedMeans[k]!)).toBe(true);
      expect(l04AcStep3!.vCapFundAmpSeedMeans[k]!).toBeGreaterThan(1.0);
      expect(l04AcStep3!.vCapMaxAbsSeedMeans[k]!).toBeLessThanOrEqual(9.20);
      expect(l04AcStep3!.iAcRmsSeedMeans[k]!).toBeGreaterThan(0.15);
      expect(l04AcStep3!.iAcFundAmpSeedMeans[k]!).toBeGreaterThan(0.30);
      expect(l04AcStep3!.freedSlotsSeedMeans[k]!).toBe(0);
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

  it('L06 (f7-silicon-temperature) 3-seed thermal contract: NTC ratio >= 5x, monotonic I_silicon across steps 0..2, T_silicon rise, and step 3 semimetal collapse', () => {
    expect(
      Number.isFinite(siliconTempSweep.iT025Mean) && siliconTempSweep.iT025Mean > 0,
    ).toBe(true);
    expect(
      Number.isFinite(siliconTempSweep.iT065Mean) && siliconTempSweep.iT065Mean > 0,
    ).toBe(true);
    expect(siliconTempSweep.iT025SeedMeans).toHaveLength(3);
    expect(siliconTempSweep.iT065SeedMeans).toHaveLength(3);
    expect(
      siliconTempSweep.iT065Mean / Math.max(siliconTempSweep.iT025Mean, 1e-3),
    ).toBeGreaterThanOrEqual(5.0);
    const i0 = Math.abs(getChannelMean('f7-silicon-temperature', 0, 'I_silicon'));
    const i1 = Math.abs(getChannelMean('f7-silicon-temperature', 1, 'I_silicon'));
    const i2 = Math.abs(getChannelMean('f7-silicon-temperature', 2, 'I_silicon'));
    const i3 = Math.abs(getChannelMean('f7-silicon-temperature', 3, 'I_silicon'));
    expect(i1).toBeGreaterThan(i0);
    expect(i2).toBeGreaterThan(i1);
    const t0 = getChannelMean('f7-silicon-temperature', 0, 'T_silicon');
    const t1 = getChannelMean('f7-silicon-temperature', 1, 'T_silicon');
    const t2 = getChannelMean('f7-silicon-temperature', 2, 'T_silicon');
    expect(t2).toBeGreaterThan(t1);
    expect(t1).toBeGreaterThan(t0);
    expect(t2).toBeGreaterThan(t0 + 0.25);
    expect(t2).toBeGreaterThan(0.55);
    expect(i3).toBeGreaterThan(1.0);
    expect(i3).toBeGreaterThan(10 * Math.max(siliconTempSweep.iT025Mean, 1e-3));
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

  it('Tier 1 3-seed zero-bias equilibrium: |<I>| < 0.02 A on Metal|Si, MADM and NP against a homogeneous Metal energy-drift control', () => {
    expect(tier1ZeroBiasEquilibrium.scenes).toHaveLength(4);
    expect(tier1ZeroBiasEquilibrium.scenes.map((scene) => scene.sceneId)).toEqual([
      'metal-silicon',
      'madm',
      'np',
      'metal',
    ]);
    const control = tier1ZeroBiasEquilibrium.scenes.find((scene) => scene.sceneId === 'metal');
    expect(control).toBeDefined();
    expect(control!.maxEnergyRelDriftSeedMeans).toHaveLength(3);
    for (const scene of tier1ZeroBiasEquilibrium.scenes) {
      expect(scene.meanISeedMeans).toHaveLength(3);
      expect(scene.maxEnergyRelDriftSeedMeans).toHaveLength(3);
      for (let k = 0; k < 3; k++) {
        expect(Number.isFinite(scene.meanISeedMeans[k]!)).toBe(true);
        expect(scene.meanISeedMeans[k]!).toBeLessThan(0.02);
        expect(Number.isFinite(scene.maxEnergyRelDriftSeedMeans[k]!)).toBe(true);
        if (scene.sceneId !== 'metal') {
          expect(scene.maxEnergyRelDriftSeedMeans[k]!).toBeLessThanOrEqual(
            1.45 * control!.maxEnergyRelDriftSeedMeans[k]!,
          );
        }
      }
    }
  });

  it('Tier 1 3-seed bilateral Ohmic non-rectification: |I(+4 V) / I(-4 V)| in [0.75, 1.33] for Metal|Donor|Metal and Metal|Acceptor|Metal', () => {
    expect(tier1BilateralOhmic.species).toHaveLength(2);
    expect(tier1BilateralOhmic.species.map((entry) => entry.species)).toEqual([
      'donor',
      'acceptor',
    ]);
    for (const entry of tier1BilateralOhmic.species) {
      expect(entry.iPlus4SeedMeans).toHaveLength(3);
      expect(entry.iMinus4SeedMeans).toHaveLength(3);
      expect(entry.iZeroSeedMeans).toHaveLength(3);
      expect(entry.ratioSeedMeans).toHaveLength(3);
      expect(Number.isFinite(entry.iPlus4Mean)).toBe(true);
      expect(Number.isFinite(entry.iMinus4Mean)).toBe(true);
      expect(Math.abs(entry.iPlus4Mean)).toBeGreaterThan(0);
      expect(Math.abs(entry.iMinus4Mean)).toBeGreaterThan(0);
      for (let k = 0; k < 3; k++) {
        expect(Number.isFinite(entry.ratioSeedMeans[k]!)).toBe(true);
      }
      expect(Number.isFinite(entry.meanRatio)).toBe(true);
      expect(entry.meanRatio).toBeGreaterThanOrEqual(0.75);
      expect(entry.meanRatio).toBeLessThanOrEqual(1.33);
    }
  });

  it('L07 (f7b-extrinsic-doping) 3-seed steady extrinsic-doping contract: rN >= 5.0, rP >= 3.0, |I_N| > 2.5 |I_P|, full-bar net-charge bounds, and positive companion norms', () => {
    expect(l07ExtrinsicDoping.iNSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rNSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rPSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rhoNColdSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rhoPColdSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rhoNHotSeedMeans).toHaveLength(3);
    expect(l07ExtrinsicDoping.rhoPHotSeedMeans).toHaveLength(3);
    const iNMean = Math.abs(mean(l07ExtrinsicDoping.iNSeedMeans));
    const iPMean = Math.abs(mean(l07ExtrinsicDoping.iPSeedMeans));
    const iIntMean = Math.abs(mean(l07ExtrinsicDoping.iIntSeedMeans));
    expect(Number.isFinite(iNMean) && iNMean > 0).toBe(true);
    expect(Number.isFinite(iPMean) && iPMean > 0).toBe(true);
    expect(Number.isFinite(iIntMean) && iIntMean > 0).toBe(true);
    expect(iNMean / Math.max(1e-4, iIntMean)).toBeGreaterThanOrEqual(5.0);
    expect(iPMean / Math.max(1e-4, iIntMean)).toBeGreaterThanOrEqual(3.0);
    expect(iNMean).toBeGreaterThan(2.5 * iPMean);
    expect(Math.abs(mean(l07ExtrinsicDoping.rhoNColdSeedMeans))).toBeLessThan(0.02);
    expect(Math.abs(mean(l07ExtrinsicDoping.rhoPColdSeedMeans))).toBeLessThan(0.055);
    expect(Math.abs(mean(l07ExtrinsicDoping.rhoNHotSeedMeans))).toBeLessThan(0.04);
    expect(Math.abs(mean(l07ExtrinsicDoping.rhoPHotSeedMeans))).toBeLessThan(0.08);
    const normKeys = [
      'rhoNormNColdSeedMeans',
      'rhoNormPColdSeedMeans',
      'rhoNormNHotSeedMeans',
      'rhoNormPHotSeedMeans',
      'eNormNColdSeedMeans',
      'eNormPColdSeedMeans',
      'eNormNHotSeedMeans',
      'eNormPHotSeedMeans',
    ] as const;
    for (const key of normKeys) {
      const values = l07ExtrinsicDoping[key];
      expect(values, key).toHaveLength(3);
      for (let k = 0; k < 3; k++) {
        expectPositiveNorm(`L07 ${key}[${k}]`, values[k]!);
      }
    }
  });

  it('L07 (f7b-extrinsic-doping) 3-seed sequential storyboard bounds: I_n(1) > 0.80 A and > 5x I_p(1), I_n(2) > 0.80 A, I_p(2) > 0.10 A, and neutral step 3 currents < 0.20 A', () => {
    const iN1 = Math.abs(getChannelMean('f7b-extrinsic-doping', 1, 'I_n'));
    const iP1 = Math.abs(getChannelMean('f7b-extrinsic-doping', 1, 'I_p'));
    const iN2 = Math.abs(getChannelMean('f7b-extrinsic-doping', 2, 'I_n'));
    const iP2 = Math.abs(getChannelMean('f7b-extrinsic-doping', 2, 'I_p'));
    const iN3 = Math.abs(getChannelMean('f7b-extrinsic-doping', 3, 'I_n'));
    const iP3 = Math.abs(getChannelMean('f7b-extrinsic-doping', 3, 'I_p'));
    expect(iN1).toBeGreaterThan(0.80);
    expect(iN1).toBeGreaterThan(5 * iP1);
    expect(iN2).toBeGreaterThan(0.80);
    expect(iP2).toBeGreaterThan(0.10);
    expect(iN3).toBeLessThan(0.20);
    expect(iP3).toBeLessThan(0.20);
  });

  it('L08 (f8-pn-diode) 3-seed neutral-start steady DC rectification: |I_rev| < 0.02 A, mean I_fwd > 0.25 A, conductance ratio >= 10, zero vacuum electrons, and net forward crossings >= 6x reverse', () => {
    expect(l08SteadyDc.iFwdSeedMeans).toHaveLength(3);
    expect(l08SteadyDc.iRevSeedMeans).toHaveLength(3);
    expect(l08SteadyDc.fwdFreeInVacuumSeedMeans).toHaveLength(3);
    expect(l08SteadyDc.revFreeInVacuumSeedMeans).toHaveLength(3);
    expect(l08SteadyDc.fwdNetCrossingsSeedMeans).toHaveLength(3);
    expect(l08SteadyDc.revNetCrossingsSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(l08SteadyDc.fwdFreeInVacuumSeedMeans[k]).toBe(0);
      expect(l08SteadyDc.revFreeInVacuumSeedMeans[k]).toBe(0);
    }
    const iFwdMean = mean(l08SteadyDc.iFwdSeedMeans);
    const iRevMean = mean(l08SteadyDc.iRevSeedMeans);
    expect(iFwdMean).toBeGreaterThan(0.25);
    expect(Math.abs(iRevMean)).toBeLessThan(0.02);
    const conductanceRatio =
      (iFwdMean / 13.0) / Math.max(1e-4 / 6.0, Math.abs(iRevMean) / 6.0);
    expect(conductanceRatio).toBeGreaterThanOrEqual(10.0);
    // The binding conductance ratio algebraically implies
    // I_fwd / max(1e-4, |I_rev|) >= 21.67 > 20.0 at 13 V / 6 V bias.
    expect(iFwdMean / Math.max(1e-4, Math.abs(iRevMean))).toBeGreaterThan(20.0);
    const fwdNetCrossingsMean = mean(l08SteadyDc.fwdNetCrossingsSeedMeans);
    const revNetCrossingsMean = mean(l08SteadyDc.revNetCrossingsSeedMeans);
    expect(fwdNetCrossingsMean).toBeGreaterThanOrEqual(
      6 * Math.max(1, Math.abs(revNetCrossingsMean)),
    );
  });

  it('L10 (f9-mosfet-transistor) 3-seed sequential storyboard switching: I_DS(+7.0 V) > 0.20 A, I_DS step 3 > 0.10 A, and |I_DS(+7.0 V)| >= 3x |I_DS(0 V)|', () => {
    const i0 = getChannelMean('f9-mosfet-transistor', 0, 'I_DS');
    const i1 = getChannelMean('f9-mosfet-transistor', 1, 'I_DS');
    const i2 = getChannelMean('f9-mosfet-transistor', 2, 'I_DS');
    const i3 = getChannelMean('f9-mosfet-transistor', 3, 'I_DS');
    expect(Number.isFinite(i0) && Number.isFinite(i1)).toBe(true);
    expect(i2).toBeGreaterThan(0.20);
    expect(i3).toBeGreaterThan(0.10);
    expect(Math.abs(i2)).toBeGreaterThanOrEqual(3.0 * Math.max(1e-3, Math.abs(i0)));
  });

  it('Classical F6 (f6-metal-temperature) 3-seed constant-density metallic effusion: mean current gain >= 1.30 inside (1.0, 1.844] with meanFree ratio in [0.90, 1.10]', () => {
    expect(metalTempSweep.iColdSeedMeans).toHaveLength(3);
    expect(metalTempSweep.iHotSeedMeans).toHaveLength(3);
    expect(metalTempSweep.meanFreeColdSeedMeans).toHaveLength(3);
    expect(metalTempSweep.meanFreeHotSeedMeans).toHaveLength(3);
    expect(Number.isFinite(metalTempSweep.iColdMean) && metalTempSweep.iColdMean > 0).toBe(true);
    expect(Number.isFinite(metalTempSweep.iHotMean) && metalTempSweep.iHotMean > 0).toBe(true);
    expect(metalTempSweep.meanIRatio).toBeGreaterThanOrEqual(1.30);
    expect(metalTempSweep.iHotMean / metalTempSweep.iColdMean).toBeGreaterThanOrEqual(1.30);
    expect(metalTempSweep.meanIRatio).toBeGreaterThan(1.0);
    expect(metalTempSweep.meanIRatio).toBeLessThanOrEqual(1.844);
    for (let k = 0; k < 3; k++) {
      expect(metalTempSweep.iRatioSeedMeans[k]!).toBeGreaterThan(1.0);
      expect(metalTempSweep.meanFreeColdSeedMeans[k]!).toBeGreaterThan(0);
      expect(metalTempSweep.meanFreeHotSeedMeans[k]!).toBeGreaterThan(0);
    }
    expect(metalTempSweep.meanFreeRatio).toBeGreaterThanOrEqual(0.90);
    expect(metalTempSweep.meanFreeRatio).toBeLessThanOrEqual(1.10);
    expect(metalTempSweep.meanFreeHotMean / metalTempSweep.meanFreeColdMean).toBeGreaterThanOrEqual(0.90);
    expect(metalTempSweep.meanFreeHotMean / metalTempSweep.meanFreeColdMean).toBeLessThanOrEqual(1.10);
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
    const step0 = summaryByPresetStep.get('f8-pn-diode:0')!;
    const step2 = summaryByPresetStep.get('f8-pn-diode:2')!;
    const step3 = summaryByPresetStep.get('f8-pn-diode:3')!;
    expect(step0.depletionWidthCells).toBeDefined();
    expect(step2.depletionWidthCells).toBeDefined();
    expect(step3.depletionWidthCells).toBeDefined();
    expect(step2.depletionWidthCells!).toBeLessThan(1.5);
    expect(step3.depletionWidthCells!).toBeGreaterThanOrEqual(8.0);
    expect(step3.depletionWidthCells! / Math.max(1.0, step2.depletionWidthCells!)).toBeGreaterThanOrEqual(1.6);
    expect(step3.depletionWidthCells! / step0.depletionWidthCells!).toBeGreaterThanOrEqual(1.6);
    expect(step3.depletionWidthCells! / step2.depletionWidthCells!).toBeGreaterThanOrEqual(1.6);
    expect(
      l08RectificationCurrents!.iFwd / 13.0,
    ).toBeGreaterThan(l08RectificationCurrents!.iRev / 6.0);
  });

  it('L12/L13 (Block D RC filters) 3-seed sequential storyboard bounds: DC pass-through, DC blocking, and negative edge polarity', () => {
    const l12VIn0 = getChannelMean('f10-rc-lowpass', 0, 'V_in');
    const l12VOut0 = getChannelMean('f10-rc-lowpass', 0, 'V_out');
    expect(l12VIn0).toBeGreaterThan(5.0);
    expect(l12VOut0).toBeGreaterThan(2.5);

    const l13VIn0 = getChannelMean('f11-rc-highpass', 0, 'V_in');
    const l13VOut0 = getChannelMean('f11-rc-highpass', 0, 'V_out');
    expect(l13VIn0).toBeGreaterThan(5.0);
    expect(Math.abs(l13VOut0)).toBeLessThan(1.0);

    const l13VIn1 = getChannelMean('f11-rc-highpass', 1, 'V_in');
    const l13VOut1 = getChannelMean('f11-rc-highpass', 1, 'V_out');
    expect(l13VIn1).toBeLessThan(-3.0);
    expect(l13VOut1).toBeLessThan(-0.3);
    const l13Step1VOut = summaryByPresetStep.get('f11-rc-highpass:1')?.channels['V_out'];
    expect(l13Step1VOut).toBeDefined();
    expect(l13Step1VOut!.gpuRawSeedMeans).toHaveLength(3);
    for (const seedMean of l13Step1VOut!.gpuRawSeedMeans) {
      expect(Number.isFinite(seedMean)).toBe(true);
      expect(seedMean).toBeLessThanOrEqual(-0.3);
    }
  });

  it('F3 (f3-energy-through-field) 3-seed inward Yee Poynting balance: bridgeShare < 0.05, intPoynting > 0.5, intBath > 0.5, balanceError <= 0.32', () => {
    expect(f3EnergyThroughField.bridgeShareSeedMeans).toHaveLength(3);
    expect(f3EnergyThroughField.intPoyntingSeedMeans).toHaveLength(3);
    expect(f3EnergyThroughField.intBathSeedMeans).toHaveLength(3);
    expect(f3EnergyThroughField.balanceErrorSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(f3EnergyThroughField.bridgeShareSeedMeans[k]!).toBeLessThan(0.05);
      expectPositiveNorm(`F3 intPoynting seed=${k}`, f3EnergyThroughField.intPoyntingSeedMeans[k]!);
      expectPositiveNorm(`F3 intBath seed=${k}`, f3EnergyThroughField.intBathSeedMeans[k]!);
      expect(f3EnergyThroughField.intPoyntingSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(f3EnergyThroughField.intBathSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(f3EnergyThroughField.balanceErrorSeedMeans[k]!).toBeLessThanOrEqual(0.32);
    }
  });

  it('L02 (f2-field-before-flow) Step 2 exterior Yee Poynting smoothness: 3-seed mean |S_ext| > 0.05, CV <= 0.30, max/mean <= 2.0', () => {
    expect(l02PoyntingSmoothness.meanSSeedMeans).toHaveLength(3);
    expect(l02PoyntingSmoothness.cvSeedMeans).toHaveLength(3);
    expect(l02PoyntingSmoothness.maxOverMeanSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expectPositiveNorm(`L02 mean |S_ext| seed=${k}`, l02PoyntingSmoothness.meanSSeedMeans[k]!);
      expect(l02PoyntingSmoothness.meanSSeedMeans[k]!).toBeGreaterThan(0.05);
      expect(l02PoyntingSmoothness.cvSeedMeans[k]!).toBeLessThanOrEqual(0.30);
      expect(l02PoyntingSmoothness.maxOverMeanSeedMeans[k]!).toBeLessThanOrEqual(2.0);
    }
  });

  it('L07 (f7b-extrinsic-doping) storyboard morph Gauss reconciliation and bar neutrality: morphDiff < 1e-3, endGauss < 0.10, |rhoN| < 0.04, |rhoP| < 0.08 and positive bar norms', () => {
    expect(l07StoryboardGauss.morphGaussDiffs).toHaveLength(2);
    for (const diff of l07StoryboardGauss.morphGaussDiffs) {
      expect(diff).toBeLessThan(1e-3);
    }
    expect(l07StoryboardGauss.stepEndGauss).toHaveLength(4);
    for (const gauss of l07StoryboardGauss.stepEndGauss) {
      expect(gauss).toBeLessThan(0.10);
    }
    expect(l07StoryboardGauss.barRhoNorms).toHaveLength(4);
    expect(l07StoryboardGauss.barENorms).toHaveLength(4);
    for (let s = 0; s < 4; s++) {
      expectPositiveNorm(`L07 step ${s} bar rho norm`, l07StoryboardGauss.barRhoNorms[s]!);
      expectPositiveNorm(`L07 step ${s} bar E norm`, l07StoryboardGauss.barENorms[s]!);
    }
    expect(l07StoryboardGauss.rhoSamples).toBe(30);
    expect(Math.abs(l07StoryboardGauss.rhoN)).toBeLessThan(0.04);
    expect(Math.abs(l07StoryboardGauss.rhoP)).toBeLessThan(0.08);
    expectPositiveNorm('L07 step 3 N-bar rho norm', l07StoryboardGauss.nRhoNorm);
    expectPositiveNorm('L07 step 3 P-bar rho norm', l07StoryboardGauss.pRhoNorm);
    expectPositiveNorm('L07 step 3 bar E norm', l07StoryboardGauss.eNorm);
  });

  it('L12 (f10-rc-lowpass) storyboard contract: 1,920 steps, DC pass-through, AC attenuation |H| < 0.35, scope/AC sync and 96 Insulator slots', () => {
    expect(l12StoryboardContract.stepsRun).toBe(1920);
    expect(l12StoryboardContract.syncOk).toBe(true);
    expect(Number.isFinite(l12StoryboardContract.vInDc)).toBe(true);
    expect(Number.isFinite(l12StoryboardContract.vOutDc)).toBe(true);
    expect(l12StoryboardContract.vInDc).toBeGreaterThan(4.5);
    expect(l12StoryboardContract.vInDc).toBeLessThanOrEqual(9.20);
    expect(l12StoryboardContract.vOutDc).toBeGreaterThan(1.5);
    expect(l12StoryboardContract.vOutDc).toBeLessThanOrEqual(9.20);
    expectPositiveNorm('L12 ampInAc', l12StoryboardContract.ampInAc);
    expect(l12StoryboardContract.ampInAc).toBeGreaterThan(4.0);
    expect(l12StoryboardContract.ampInAc).toBeLessThanOrEqual(9.20);
    expectPositiveNorm('L12 ampOutAc', l12StoryboardContract.ampOutAc);
    expect(l12StoryboardContract.ampOutAc).toBeLessThanOrEqual(9.20);
    expect(Math.abs(l12StoryboardContract.gainAc)).toBeLessThan(0.35);
    expect(l12StoryboardContract.insTotalSlots).toBe(96);
    expect(l12StoryboardContract.insFreedSlots).toBe(0);
  });

  it('L13 (f11-rc-highpass) storyboard contract: 2,200 steps, DC block, -8 V edge minVOut < -1.5 V, AC passband |H| >= 0.35 and 140 Insulator slots', () => {
    expect(l13StoryboardContract.stepsRun).toBe(2200);
    expect(l13StoryboardContract.syncOk).toBe(true);
    expect(Number.isFinite(l13StoryboardContract.vInDc)).toBe(true);
    expect(Number.isFinite(l13StoryboardContract.vOutDc)).toBe(true);
    expect(l13StoryboardContract.vInDc).toBeGreaterThan(5.0);
    expect(Math.abs(l13StoryboardContract.vOutDc)).toBeLessThan(1.5);
    expect(l13StoryboardContract.vInDc).toBeLessThanOrEqual(9.20);
    expect(Math.abs(l13StoryboardContract.vOutDc)).toBeLessThanOrEqual(9.20);
    expect(l13StoryboardContract.minVOutEdge).toBeLessThan(-1.5);
    expectPositiveNorm('L13 step 1 |min V_out|', Math.abs(l13StoryboardContract.minVOutEdge));
    expectPositiveNorm('L13 ampInAc', l13StoryboardContract.ampInAc);
    expectPositiveNorm('L13 ampOutAc', l13StoryboardContract.ampOutAc);
    expect(l13StoryboardContract.ampInAc).toBeGreaterThan(4.0);
    expect(l13StoryboardContract.ampInAc).toBeLessThanOrEqual(9.20);
    expect(l13StoryboardContract.ampOutAc).toBeGreaterThan(2.0);
    expect(l13StoryboardContract.ampOutAc).toBeLessThanOrEqual(9.20);
    expect(l13StoryboardContract.gainAc).toBeGreaterThanOrEqual(0.35);
    expect(l13StoryboardContract.insTotalSlots).toBe(140);
    expect(l13StoryboardContract.insFreedSlots).toBe(0);
  });

  it('Tier 1 3-seed V14 closed-box heterojunctions: energy drift <= 0.02, momentum drift < 1e-4, charge < 1e-4, zero oxide electrons and MADM |<I>| < 0.02 A', () => {
    expect(tier1BondsV14).toHaveLength(12);
    for (const geometry of ['Metal|Si', 'MADM', 'NP', 'Si|Ins'] as const) {
      for (const seed of [1, 2, 3]) {
        const entry = tier1BondsV14.find((e) => e.geometry === geometry && e.seed === seed);
        expect(entry, `${geometry} seed ${seed}`).toBeDefined();
        expectPositiveNorm(`${geometry} seed ${seed} energy0`, entry!.energy0);
        expect(entry!.maxDrift).toBeLessThanOrEqual(0.02);
        expect(entry!.maxMomentumDrift).toBeLessThan(1e-4);
        expect(entry!.maxCharge).toBeLessThan(1e-4);
        if (geometry === 'Si|Ins') {
          expect(entry!.oxideFreeCount).toBe(0);
        }
        if (geometry === 'MADM') {
          expect(entry!.madmMeanI).not.toBeNull();
          expect(entry!.madmMeanI!).toBeLessThan(0.02);
        }
      }
    }
  });

  it('Tier 1 3-seed F4 parallel-plate capacitor: Insulator gap stores at least 1.30x the Vacuum-gap left-assembly charge', () => {
    expect(tier1BondsF4.insulatorQSeedMeans).toHaveLength(3);
    expect(tier1BondsF4.vacuumQSeedMeans).toHaveLength(3);
    expect(tier1BondsF4.ratioSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expectPositiveNorm(`F4 insulatorQ seed=${k}`, tier1BondsF4.insulatorQSeedMeans[k]!);
      expectPositiveNorm(`F4 vacuumQ seed=${k}`, tier1BondsF4.vacuumQSeedMeans[k]!);
      expect(tier1BondsF4.ratioSeedMeans[k]!).toBeGreaterThanOrEqual(1.3);
    }
  });

  it('Tier 1 F7 intrinsic Silicon Arrhenius ionization: slope in [-1.85, -1.15], R^2 >= 0.90, n_i(0.25) < 0.02 and positive carrier norms', () => {
    expect(tier1BondsF7.meanFree).toHaveLength(5);
    for (const n of tier1BondsF7.meanFree) {
      expectPositiveNorm('F7 mean free carriers', n);
    }
    expect(tier1BondsF7.meanFree[4]!).toBeGreaterThan(tier1BondsF7.meanFree[0]!);
    expect(tier1BondsF7.slope).toBeGreaterThanOrEqual(-1.85);
    expect(tier1BondsF7.slope).toBeLessThanOrEqual(-1.15);
    expect(tier1BondsF7.r2).toBeGreaterThanOrEqual(0.90);
    expect(tier1BondsF7.niAt025).toBeLessThan(0.02);
  });

  it('Tier 1 3-seed F1 isothermal bath-coupled current scaling: 4 V/2 V and H=6/H=3 mean ratios in [1.6, 2.4]', () => {
    expect(tier1RelationsF1.i2VSeedMeans).toHaveLength(3);
    expect(tier1RelationsF1.i4VSeedMeans).toHaveLength(3);
    expect(tier1RelationsF1.iH6SeedMeans).toHaveLength(3);
    const i2VMean = mean(tier1RelationsF1.i2VSeedMeans);
    const i4VMean = mean(tier1RelationsF1.i4VSeedMeans);
    const iH6Mean = mean(tier1RelationsF1.iH6SeedMeans);
    expectPositiveNorm('I(2 V) seed mean', i2VMean);
    expectPositiveNorm('I(4 V) seed mean', i4VMean);
    expectPositiveNorm('I(H = 6) seed mean', iH6Mean);
    expect(i4VMean / i2VMean).toBeGreaterThanOrEqual(1.6);
    expect(i4VMean / i2VMean).toBeLessThanOrEqual(2.4);
    expect(iH6Mean / i2VMean).toBeGreaterThanOrEqual(1.6);
    expect(iH6Mean / i2VMean).toBeLessThanOrEqual(2.4);
  });

  it('Tier 1 3-seed F2 signal arrival before charge drift: far-window drift exceeds 5 SD before near-contact electrons drift 1 site', () => {
    expect(tier1RelationsF2.noiseSdSeedMeans).toHaveLength(3);
    expect(tier1RelationsF2.peakFarVxSeedMeans).toHaveLength(3);
    expect(tier1RelationsF2.endMeanDriftSeedMeans).toHaveLength(3);
    expect(tier1RelationsF2.tFarSeedMeans).toHaveLength(3);
    expect(tier1RelationsF2.maxTFarSeedMeans).toHaveLength(3);
    expect(tier1RelationsF2.dispAtTFarSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expectPositiveNorm(`F2 noiseSd seed=${k}`, tier1RelationsF2.noiseSdSeedMeans[k]!);
      expectPositiveNorm(`F2 peakFarVx seed=${k}`, tier1RelationsF2.peakFarVxSeedMeans[k]!);
      expectPositiveNorm(`F2 endMeanDrift seed=${k}`, tier1RelationsF2.endMeanDriftSeedMeans[k]!);
      expect(tier1RelationsF2.endMeanDriftSeedMeans[k]!).toBeGreaterThan(0);
      expect(tier1RelationsF2.tFarSeedMeans[k]).not.toBeNull();
      expect(tier1RelationsF2.tFarSeedMeans[k]!).toBeLessThanOrEqual(
        tier1RelationsF2.maxTFarSeedMeans[k]!,
      );
      expect(tier1RelationsF2.dispAtTFarSeedMeans[k]!).toBeLessThanOrEqual(1.0);
    }
  });

  it('Tier 1 3-seed F3 resistiveLoop balance: vacuum-halo bridgeShare < 0.05, intPoynting > 0.5, intBath > 0.5, balanceError <= 0.32', () => {
    expect(tier1RelationsF3.bridgeShareSeedMeans).toHaveLength(3);
    expect(tier1RelationsF3.intPoyntingSeedMeans).toHaveLength(3);
    expect(tier1RelationsF3.intBathSeedMeans).toHaveLength(3);
    expect(tier1RelationsF3.balanceErrorSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(tier1RelationsF3.bridgeShareSeedMeans[k]!).toBeLessThan(0.05);
      expectPositiveNorm(`F3 intPoynting seed=${k}`, tier1RelationsF3.intPoyntingSeedMeans[k]!);
      expectPositiveNorm(`F3 intBath seed=${k}`, tier1RelationsF3.intBathSeedMeans[k]!);
      expect(tier1RelationsF3.intPoyntingSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(tier1RelationsF3.intBathSeedMeans[k]!).toBeGreaterThan(0.5);
      expect(tier1RelationsF3.balanceErrorSeedMeans[k]!).toBeLessThanOrEqual(0.32);
    }
  });

  it('sessionF2Polarity20V: 2,000-step 20 V polarity flip keeps transfers > 20, Ex > 0.015 on both halves, and >= 60 free electrons per contact', () => {
    expect(sessionF2Polarity20V.xferDelta).toBeGreaterThan(20);
    expect(sessionF2Polarity20V.exLeftMean).toBeGreaterThan(0.015);
    expect(sessionF2Polarity20V.exRightMean).toBeGreaterThan(0.015);
    expect(sessionF2Polarity20V.free1).toBeGreaterThanOrEqual(60);
    expect(sessionF2Polarity20V.free2).toBeGreaterThanOrEqual(60);
  });

  it('Tier 1 3-seed F6.3 dt-convergence: coarse 100-step drift < 0.05, |fineSlope| < 2.0e-4 and <= 0.5 * |coarseSlope| across seeds 11..13', () => {
    expect(tier1ConservationF63.seeds).toEqual([11, 12, 13]);
    expect(tier1ConservationF63.uf0SeedMeans).toHaveLength(3);
    expect(tier1ConservationF63.coarseSlopeSeedMeans).toHaveLength(3);
    expect(tier1ConservationF63.coarseMax100SeedMeans).toHaveLength(3);
    expect(tier1ConservationF63.fineSlopeSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expectPositiveNorm(`F6.3 seed=${tier1ConservationF63.seeds[k]} U_F(0)`, tier1ConservationF63.uf0SeedMeans[k]!);
      expectPositiveNorm(
        `F6.3 seed=${tier1ConservationF63.seeds[k]} |coarseSlope|`,
        Math.abs(tier1ConservationF63.coarseSlopeSeedMeans[k]!),
      );
      expect(tier1ConservationF63.coarseMax100SeedMeans[k]!).toBeLessThan(0.05);
      expect(Math.abs(tier1ConservationF63.fineSlopeSeedMeans[k]!)).toBeLessThan(2.0e-4);
      expect(Math.abs(tier1ConservationF63.fineSlopeSeedMeans[k]!)).toBeLessThanOrEqual(
        0.5 * Math.abs(tier1ConservationF63.coarseSlopeSeedMeans[k]!),
      );
    }
  });
});
