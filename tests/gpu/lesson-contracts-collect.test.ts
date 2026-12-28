/**
 * @module tests/gpu/lesson-contracts-collect.test.ts — Unit and Dawn GPU tests for `tests/long/helpers/lessonContractsCollect.ts` job planning, LPT ordering, pure summarization, and bit-identical equivalence.
 * @scope Verifies `planContractJobs` (including default 123-job decomposition with 3 `l04AcStep3` jobs, opt-in 3-job `includeL10Mosfet: true` plan at `5_600` cost, exact `18`-job opt-in `RC_FEASIBILITY_OPTIONS` plan, exact 6-job `MOSFET_70X40_OPTIONS` plan, `presetIds` predicates, `includeSandboxSmoke` independence, and `seeds: []` non-`null` derived summary behaviour), `orderJobsLongestFirst`, `summarizeLessonContracts` input validation, closed-form `meanRhoSites` trapezoidal weighting, field-by-field `Object.is` equivalence between `collectLessonContracts` and `runContractJob` + `summarizeLessonContracts` on Dawn (`f2-field-before-flow` + `f7-silicon-temperature`, `seeds: [1, 2]`, `warm: 40`, `window: 60`), `Object.is` bit-identity between `25`-frame FIFO-staged `runZeroBiasSeed(seed, device, 40, 250)` and `replayLessonSteps(lastStep: 0)` across seeds `1` and `2`, and `Object.is` bit-identity between the shared `runFifoProbeWindow` helper and per-frame `stepFrameSettled()` on a multi-probe pure-DC window.
 * @anti-scope Does not run the full multi-seed long suite (`tests/long/lesson-contracts.test.ts`).
 * @invariants
 * - THE collector test SHALL verify exact `planContractJobs` counts/costs/predicates, non-mutating `orderJobsLongestFirst` ordering, and error throwing on missing, duplicate, unexpected, or mismatched `summarizeLessonContracts` entries.
 * - THE collector test SHALL verify the default plan is exactly `123` jobs (`39` preset jobs) with `3` `l04AcStep3` jobs of `2_400` cost, `0` default `l10Mosfet` jobs (opt-in `includeL10Mosfet: true` for `f9-mosfet-transistor` emits `3` `l10Mosfet` jobs of `5_600` cost), `includeL04Matrix` emits `21` jobs without duplicating the `3` AC jobs and `summarizeLessonContracts` consumes the `18` `l04DcMatrix` results before the `3` `l04AcStep3` results into `l04Matrix.conditions` and `l04Matrix.acStep3`, `RC_FEASIBILITY_OPTIONS` stays `18` jobs, `MOSFET_70X40_OPTIONS` is exactly `6` jobs (`3` `mosfet70x40Steady` of `5_600` cost + `3` `mosfet70x40Sequential` of `8_800` cost) across seeds `1..3`, narrow `presetIds` subsets stay unchanged, and `meanRhoSites` reproduces any bilinear `rho(x,y)` at its rectangle centre within `1e-12`.
 * - THE Dawn GPU test SHALL verify that `collectLessonContracts` and out-of-order (`LPT` and reversed) `runContractJob` + `summarizeLessonContracts` produce field-by-field `Object.is`-identical artifacts (apart from `generatedAt`) with finite channel means, expected `edges` / `siliconTempSweep` population, and `null` disabled sweeps.
 * - THE Dawn GPU test SHALL verify that `25`-frame FIFO-staged `runZeroBiasSeed(seed, device, 40, 250)` returns the `Object.is`-identical `I` channel raw mean produced by `replayLessonSteps(lastStep: 0, warm: 40, window: 250)` with the injected `I` ammeter across seeds `1` and `2`.
 * - THE Dawn GPU test SHALL verify that the shared `25`-frame FIFO `runFifoProbeWindow` helper returns `Object.is`-identical multi-probe raw means to per-frame `stepFrameSettled()` on a pure-DC window.
 * @see ../long/helpers/lessonContractsCollect.ts
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getAdapterInfo,
  getAdapterString,
  replayLessonSteps,
} from '../../scripts/measure-core.js';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { evaluateProbe } from '../../src/ui/probes.js';
import {
  SimulationController,
  SimulationSession,
} from '../../src/ui/sessionController.js';
import { PROBE_RESULTS_SIZE } from '../../src/webgpu/layout.js';
import {
  MOSFET_70X40_OPTIONS,
  RC_FEASIBILITY_OPTIONS,
  advanceDcSteps,
  collectLessonContracts,
  meanRhoSites,
  orderJobsLongestFirst,
  planContractJobs,
  runContractJob,
  runFifoProbeWindow,
  runZeroBiasSeed,
  summarizeLessonContracts,
  type CollectLessonContractsOptions,
  type ContractJobResult,
  type LessonContractsArtifact,
} from '../long/helpers/lessonContractsCollect.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';

function assertObjectIsEqual(actual: unknown, expected: unknown, path = 'root'): void {
  if (typeof actual === 'number' || typeof expected === 'number') {
    expect(Object.is(actual, expected), `${path}: expected ${String(expected)}, got ${String(actual)}`).toBe(
      true,
    );
    return;
  }
  if (actual === null || expected === null || typeof actual !== 'object' || typeof expected !== 'object') {
    expect(Object.is(actual, expected), `${path}: expected ${String(expected)}, got ${String(actual)}`).toBe(
      true,
    );
    return;
  }
  if (Array.isArray(actual) || Array.isArray(expected)) {
    expect(Array.isArray(actual) && Array.isArray(expected), `${path}: array mismatch`).toBe(true);
    const aArr = actual as unknown[];
    const eArr = expected as unknown[];
    expect(aArr.length, `${path}.length`).toBe(eArr.length);
    for (let i = 0; i < eArr.length; i++) {
      assertObjectIsEqual(aArr[i], eArr[i], `${path}[${i}]`);
    }
    return;
  }
  const aRec = actual as Record<string, unknown>;
  const eRec = expected as Record<string, unknown>;
  const aKeys = Object.keys(aRec);
  const eKeys = Object.keys(eRec);
  expect(aKeys, `${path} keys`).toEqual(eKeys);
  for (const key of eKeys) {
    assertObjectIsEqual(aRec[key], eRec[key], `${path}.${key}`);
  }
}

describe('planContractJobs, orderJobsLongestFirst, and summarizeLessonContracts unit invariants', () => {
  it('plans all 123 default jobs with expected predicates, jobIndex ordering, and step cost estimates', () => {
    const jobs = planContractJobs();
    expect(jobs).toHaveLength(123);
    expect(jobs.map((j) => j.jobIndex)).toEqual(Array.from({ length: 123 }, (_, i) => i));

    expect(jobs.filter((j) => j.kind === 'preset')).toHaveLength(39);
    const sandbox = jobs.filter((j) => j.kind === 'sandboxSmoke');
    const inductor = jobs.filter((j) => j.kind === 'inductorTransient');
    const psuWave = jobs.filter((j) => j.kind === 'psuWave');
    const zeroBias = jobs.filter((j) => j.kind === 'zeroBias');
    const l03NeckScaling = jobs.filter((j) => j.kind === 'l03NeckScaling');
    const l04DcStep1 = jobs.filter((j) => j.kind === 'l04DcStep1');
    const l04Matrix = jobs.filter((j) => j.kind === 'l04DcMatrix');
    const l04AcStep3 = jobs.filter((j) => j.kind === 'l04AcStep3');
    const tier1ZeroBias = jobs.filter((j) => j.kind === 'tier1ZeroBiasEquilibrium');
    const tier1Bilateral = jobs.filter((j) => j.kind === 'tier1BilateralOhmic');
    const l07 = jobs.filter((j) => j.kind === 'l07ExtrinsicDoping');
    const l08 = jobs.filter((j) => j.kind === 'l08SteadyDc');
    const l10 = jobs.filter((j) => j.kind === 'l10Mosfet');
    const metalTemp = jobs.filter((j) => j.kind === 'metalTempSweep');
    const rcAc = jobs.filter((j) => j.kind === 'rcAc');
    const rcDc = jobs.filter((j) => j.kind === 'rcDc');

    expect(sandbox).toHaveLength(1);
    expect(inductor).toHaveLength(3);
    expect(psuWave).toHaveLength(3);
    expect(zeroBias).toHaveLength(3);
    expect(l03NeckScaling).toHaveLength(3);
    expect(l04DcStep1).toHaveLength(3);
    expect(l04Matrix).toHaveLength(0);
    expect(l04AcStep3).toHaveLength(3);
    expect(l04AcStep3[0]!.estimatedCostSteps).toBe(2_400);
    expect(l04AcStep3.map((j) => (j.kind === 'l04AcStep3' ? j.seed : -1))).toEqual([1, 2, 3]);

    expect(sandbox[0]!.estimatedCostSteps).toBe(200);
    expect(inductor[0]!.estimatedCostSteps).toBe(2_160);
    expect(psuWave[0]!.estimatedCostSteps).toBe(13_925);
    expect(zeroBias[0]!.estimatedCostSteps).toBe(35_052);
    expect(l03NeckScaling[0]!.estimatedCostSteps).toBe(3_600);
    expect(l03NeckScaling.map((j) => (j.kind === 'l03NeckScaling' ? j.seed : -1))).toEqual([1, 2, 3]);
    expect(l04DcStep1[0]!.estimatedCostSteps).toBe(16_000);
    expect(l04DcStep1.map((j) => (j.kind === 'l04DcStep1' ? j.seed : -1))).toEqual([1, 2, 3]);

    expect(tier1ZeroBias).toHaveLength(12);
    expect(tier1ZeroBias[0]!.estimatedCostSteps).toBe(10_000);
    expect(tier1ZeroBias.map((j) => (j.kind === 'tier1ZeroBiasEquilibrium' ? j.sceneId : ''))).toEqual([
      'metal-silicon', 'metal-silicon', 'metal-silicon',
      'madm', 'madm', 'madm',
      'np', 'np', 'np',
      'metal', 'metal', 'metal',
    ]);
    expect(tier1Bilateral).toHaveLength(6);
    expect(tier1Bilateral[0]!.estimatedCostSteps).toBe(16_800);
    expect(tier1Bilateral.map((j) => (j.kind === 'tier1BilateralOhmic' ? j.species : ''))).toEqual([
      'donor', 'donor', 'donor', 'acceptor', 'acceptor', 'acceptor',
    ]);
    expect(l07).toHaveLength(3);
    expect(l08).toHaveLength(3);
    expect(l10).toHaveLength(0);
    expect(metalTemp).toHaveLength(3);
    expect(rcAc).toHaveLength(0);
    expect(rcDc).toHaveLength(0);
    expect(l07[0]!.estimatedCostSteps).toBe(10_200);
    expect(l08[0]!.estimatedCostSteps).toBe(5_200);
    expect(metalTemp[0]!.estimatedCostSteps).toBe(3_200);

    const l10Opts: CollectLessonContractsOptions = {
      presetIds: ['f9-mosfet-transistor'],
      includeL10Mosfet: true,
      includeSandboxSmoke: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeMetalTempSweep: false,
    };
    const optInL10 = planContractJobs(l10Opts).filter((j) => j.kind === 'l10Mosfet');
    expect(optInL10).toHaveLength(3);
    expect(
      optInL10.map((j) =>
        j.kind === 'l10Mosfet' ? [j.seed, j.seedIndex, j.estimatedCostSteps] : [],
      ),
    ).toEqual([
      [1, 0, 5_600],
      [2, 1, 5_600],
      [3, 2, 5_600],
    ]);

    expect(jobs.filter((j) => j.kind === 'f3EnergyThroughField')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'l02PoyntingSmoothness')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'l07StoryboardGauss')).toHaveLength(1);
    expect(jobs.filter((j) => j.kind === 'l12StoryboardContract')).toHaveLength(1);
    expect(jobs.filter((j) => j.kind === 'l13StoryboardContract')).toHaveLength(1);
    expect(jobs.filter((j) => j.kind === 'tier1BondsV14')).toHaveLength(12);
    expect(jobs.filter((j) => j.kind === 'tier1BondsF4')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'tier1BondsF7')).toHaveLength(1);
    expect(jobs.filter((j) => j.kind === 'tier1RelationsF1')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'tier1RelationsF2')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'tier1RelationsF3')).toHaveLength(3);
    expect(jobs.filter((j) => j.kind === 'sessionF2Polarity20V')).toHaveLength(1);
    expect(jobs.filter((j) => j.kind === 'tier1ConservationF63')).toHaveLength(3);
    expect(jobs.find((j) => j.kind === 'tier1BondsV14')!.estimatedCostSteps).toBe(42_000);
    expect(jobs.find((j) => j.kind === 'tier1BondsF7')!.seed).toBe(42);
    expect(
      jobs.filter((j) => j.kind === 'tier1ConservationF63').map((j) => (j.kind === 'tier1ConservationF63' ? j.seed : -1)),
    ).toEqual([11, 12, 13]);

    const matrixOpts: CollectLessonContractsOptions = {
      presetIds: [],
      seeds: [1, 2, 3],
      includeSandboxSmoke: false,
      includeSiliconSweep: false,
      includeInductorTransient: false,
      includeEdgeDensity: false,
      includePsuWaveContract: false,
      includeZeroBiasContract: false,
      includeL03NeckScaling: false,
      includeL04Matrix: true,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
    };
    const matrixJobs = planContractJobs(matrixOpts);
    expect(matrixJobs).toHaveLength(21);
    const matrixDc = matrixJobs.filter((j) => j.kind === 'l04DcMatrix');
    const matrixAc = matrixJobs.filter((j) => j.kind === 'l04AcStep3');
    expect(matrixDc).toHaveLength(18);
    expect(matrixAc).toHaveLength(3);
    expect(matrixDc[0]!.estimatedCostSteps).toBe(16_000);
    expect(matrixAc[0]!.estimatedCostSteps).toBe(2_400);
    expect(matrixDc.map((j) => (j.kind === 'l04DcMatrix' ? j.conditionIndex : -1))).toEqual([
      0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5,
    ]);

    const matrixResults: ContractJobResult[] = matrixJobs.map((job): ContractJobResult => {
      if (job.kind === 'l04DcMatrix') {
        return {
          jobIndex: job.jobIndex,
          kind: 'l04DcMatrix',
          conditionIndex: job.conditionIndex,
          iInExact: 0.001 * (job.conditionIndex + 1),
          condCrossPerStep: 0,
          sagPct: 0,
          freedSlots: 0,
        };
      }
      if (job.kind === 'l04AcStep3') {
        return {
          jobIndex: job.jobIndex,
          kind: 'l04AcStep3',
          iAcRms: 1 + job.seedIndex,
          iAcFundAmp: 0.6 + job.seedIndex * 0.1,
          vCapFundAmp: 2 + job.seedIndex * 0.1,
          vCapMaxAbs: 3,
          freedSlots: 0,
        };
      }
      throw new Error(`unexpected matrix job kind: ${job.kind}`);
    });
    const matrixSummary = summarizeLessonContracts(matrixResults, {
      jobs: matrixJobs,
      opts: matrixOpts,
      adapter: 'mock',
      adapterInfo: { vendor: 'mock', architecture: '', description: '' },
      generatedAt: '2026-12-20T00:00:00.000Z',
    });
    expect(matrixSummary.l04Matrix).not.toBeNull();
    expect(matrixSummary.l04Matrix!.conditions).toHaveLength(6);
    expect(matrixSummary.l04Matrix!.acStep3).toEqual(matrixSummary.l04AcStep3);
    expect(matrixSummary.l04Matrix!.acStep3).not.toBeNull();
    expect(matrixSummary.l04AcStep3!.iAcRmsSeedMeans).toEqual([1, 2, 3]);
    expect(matrixSummary.l04AcStep3!.iAcRmsMean).toBe(2);
    expect(matrixSummary.l04AcStep3!.vCapMaxAbsMax).toBe(3);
  });

  it('plans exactly 18 RC jobs under RC_FEASIBILITY_OPTIONS with exact kinds, scenes, frequencies, seeds, and costs', () => {
    const jobs = planContractJobs(RC_FEASIBILITY_OPTIONS);
    expect(jobs).toHaveLength(18);
    expect(jobs.map((j) => j.jobIndex)).toEqual(Array.from({ length: 18 }, (_, i) => i));
    const ac = jobs.filter((j) => j.kind === 'rcAc');
    const dc = jobs.filter((j) => j.kind === 'rcDc');
    expect(ac).toHaveLength(12);
    expect(dc).toHaveLength(6);

    expect(
      ac.map((j) =>
        j.kind === 'rcAc' ? [j.scene, j.frequency, j.seed, j.seedIndex, j.estimatedCostSteps] : [],
      ),
    ).toEqual([
      ['f10-rc-lowpass', 0.005, 1, 0, 17_600],
      ['f10-rc-lowpass', 0.005, 2, 1, 17_600],
      ['f10-rc-lowpass', 0.005, 3, 2, 17_600],
      ['f10-rc-lowpass', 0.05, 1, 0, 4_800],
      ['f10-rc-lowpass', 0.05, 2, 1, 4_800],
      ['f10-rc-lowpass', 0.05, 3, 2, 4_800],
      ['f11-rc-highpass', 0.005, 1, 0, 17_600],
      ['f11-rc-highpass', 0.005, 2, 1, 17_600],
      ['f11-rc-highpass', 0.005, 3, 2, 17_600],
      ['f11-rc-highpass', 0.05, 1, 0, 4_800],
      ['f11-rc-highpass', 0.05, 2, 1, 4_800],
      ['f11-rc-highpass', 0.05, 3, 2, 4_800],
    ]);
    expect(
      dc.map((j) =>
        j.kind === 'rcDc' ? [j.scene, j.seed, j.seedIndex, j.estimatedCostSteps] : [],
      ),
    ).toEqual([
      ['f10-rc-lowpass', 1, 0, 16_000],
      ['f10-rc-lowpass', 2, 1, 16_000],
      ['f10-rc-lowpass', 3, 2, 16_000],
      ['f11-rc-highpass', 1, 0, 16_000],
      ['f11-rc-highpass', 2, 1, 16_000],
      ['f11-rc-highpass', 3, 2, 16_000],
    ]);
  });

  it('plans exactly 6 MOSFET 70x40 jobs under MOSFET_70X40_OPTIONS (3 steady + 3 sequential) with exact costs and seeds', () => {
    const jobs = planContractJobs(MOSFET_70X40_OPTIONS);
    expect(jobs).toHaveLength(6);
    expect(jobs.map((j) => j.jobIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    const steady = jobs.filter((j) => j.kind === 'mosfet70x40Steady');
    const sequential = jobs.filter((j) => j.kind === 'mosfet70x40Sequential');
    expect(steady).toHaveLength(3);
    expect(sequential).toHaveLength(3);
    expect(
      steady.map((j) =>
        j.kind === 'mosfet70x40Steady' ? [j.seed, j.seedIndex, j.estimatedCostSteps] : [],
      ),
    ).toEqual([
      [1, 0, 5_600],
      [2, 1, 5_600],
      [3, 2, 5_600],
    ]);
    expect(
      sequential.map((j) =>
        j.kind === 'mosfet70x40Sequential' ? [j.seed, j.seedIndex, j.estimatedCostSteps] : [],
      ),
    ).toEqual([
      [1, 0, 8_800],
      [2, 1, 8_800],
      [3, 2, 8_800],
    ]);
    expect(planContractJobs()).toHaveLength(123);
    expect(planContractJobs(RC_FEASIBILITY_OPTIONS)).toHaveLength(18);

    const window = (vgs: number) => ({
      vgs,
      warmSteps: 1_600,
      windowSteps: vgs === 7.0 ? 1_200 : 600,
      iDsProbe: 0.01 + vgs * 0.02,
      iDsExact: 0.02 * vgs,
      iCh: 0.01 * vgs,
      chCrossDelta: 0,
      vChannel: 6.0,
      vGs: vgs,
      freeOx: 0,
      freedOx: 0,
      semiInOxOrGate: 0,
      iGate25125: 0,
      iGate269375: 0,
      pBodyHolesEnd: 8,
      channelFreeMean: vgs >= 7.0 ? 1.5 : 0,
    });
    const results: ContractJobResult[] = jobs.map((job): ContractJobResult => {
      if (job.kind === 'mosfet70x40Steady') {
        return {
          jobIndex: job.jobIndex,
          kind: 'mosfet70x40Steady',
          off: window(0.0),
          on: window(7.0),
        };
      }
      if (job.kind === 'mosfet70x40Sequential') {
        return {
          jobIndex: job.jobIndex,
          kind: 'mosfet70x40Sequential',
          steps: [0.0, 2.0, 7.0, 7.0].map(window),
        };
      }
      throw new Error(`unexpected MOSFET plan job kind: ${job.kind}`);
    });
    const mSummary = summarizeLessonContracts(results, {
      jobs,
      opts: MOSFET_70X40_OPTIONS,
      adapter: 'mock',
      adapterInfo: { vendor: 'mock', architecture: '', description: '' },
      generatedAt: '2026-12-27T00:00:00.000Z',
    });
    expect(mSummary.mosfet70x40).not.toBeNull();
    expect(mSummary.mosfet70x40!.seeds).toEqual([1, 2, 3]);
    expect(mSummary.mosfet70x40!.steady.map((entry) => entry.seed)).toEqual([1, 2, 3]);
    expect(
      mSummary.mosfet70x40!.steady.map((entry) => [entry.off.vgs, entry.on.vgs]),
    ).toEqual([
      [0, 7],
      [0, 7],
      [0, 7],
    ]);
    expect(mSummary.mosfet70x40!.sequential.map((entry) => entry.seed)).toEqual([1, 2, 3]);
    expect(
      mSummary.mosfet70x40!.sequential.map((entry) => entry.steps.map((s) => s.vgs)),
    ).toEqual([
      [0, 2, 7, 7],
      [0, 2, 7, 7],
      [0, 2, 7, 7],
    ]);
  });

  it('respects presetIds predicates, keeps sandboxSmoke independent of presetIds, and preserves non-null derived objects for seeds: []', () => {
    const narrowOpts: CollectLessonContractsOptions = {
      presetIds: ['f1-materials-first-principles'],
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
    };
    const narrowJobs = planContractJobs(narrowOpts);
    expect(narrowJobs.filter((j) => j.kind === 'preset')).toHaveLength(3);
    expect(narrowJobs.filter((j) => j.kind === 'sandboxSmoke')).toHaveLength(1);
    expect(narrowJobs.filter((j) => j.kind === 'l04DcStep1')).toHaveLength(0);
    expect(narrowJobs).toHaveLength(4);

    const noSandboxJobs = planContractJobs({
      presetIds: ['f1-materials-first-principles'],
      includeSandboxSmoke: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
    });
    expect(noSandboxJobs).toHaveLength(3);

    const emptySeedsOpts: CollectLessonContractsOptions = {
      presetIds: ['f2-field-before-flow', 'f7-silicon-temperature'],
      seeds: [],
      includeSandboxSmoke: false,
      includeSiliconSweep: true,
      includeInductorTransient: false,
      includePsuWaveContract: false,
      includeZeroBiasContract: true,
    };
    const emptySeedsJobs = planContractJobs(emptySeedsOpts);
    expect(emptySeedsJobs).toEqual([]);

    const summary = summarizeLessonContracts([], {
      jobs: emptySeedsJobs,
      opts: emptySeedsOpts,
      adapter: 'mock',
      adapterInfo: { vendor: 'mock', architecture: '', description: '' },
      generatedAt: '2026-11-14T00:00:00.000Z',
    });
    expect(summary.seeds).toEqual([]);
    expect(summary.sandboxSmokeFinite).toBe(false);
    expect(summary.siliconTempSweep).not.toBeNull();
    expect(summary.siliconTempSweep!.iT025SeedMeans).toEqual([]);
    expect(summary.siliconTempSweep!.iT065SeedMeans).toEqual([]);
    expect(summary.inductorTransient).toBeNull();
    expect(summary.psuWaveContract).toBeNull();
    expect(summary.zeroBiasContract).not.toBeNull();
    expect(summary.zeroBiasContract!.seedMeans).toEqual([]);
  });

  it('orders jobs longest-first without mutating input and breaks ties by ascending jobIndex', () => {
    const jobs = planContractJobs();
    const snapshotBefore = jobs.map((j) => j.jobIndex);
    const ordered = orderJobsLongestFirst(jobs);

    expect(jobs.map((j) => j.jobIndex)).toEqual(snapshotBefore);
    expect(ordered).toHaveLength(jobs.length);
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1]!;
      const curr = ordered[i]!;
      const validOrder =
        prev.estimatedCostSteps > curr.estimatedCostSteps ||
        (prev.estimatedCostSteps === curr.estimatedCostSteps && prev.jobIndex < curr.jobIndex);
      expect(validOrder).toBe(true);
    }
    expect(ordered[0]!.kind).toBe('tier1BondsV14');
    expect(ordered[ordered.length - 1]!.kind).toBe('sandboxSmoke');
  });

  it('rejects incomplete, duplicate, unexpected, or kind-mismatched results in summarizeLessonContracts', () => {
    const opts: CollectLessonContractsOptions = {
      presetIds: ['f7-silicon-temperature'],
      seeds: [1, 2],
      includeSandboxSmoke: false,
      includeSiliconSweep: true,
      includeInductorTransient: false,
      includePsuWaveContract: false,
      includeZeroBiasContract: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
    };
    const jobs = planContractJobs(opts);
    expect(jobs).toHaveLength(2);
    const makeWindows = (raw: number) =>
      [0, 1, 2, 3].map((stepIndex) => ({
        stepIndex,
        channels: [{ label: 'I_silicon', raw, hud: raw }],
      }));
    const validResults: ContractJobResult[] = [
      { jobIndex: 0, kind: 'preset', windows: makeWindows(-1) },
      { jobIndex: 1, kind: 'preset', windows: makeWindows(-2) },
    ];
    const meta = {
      jobs,
      opts,
      adapter: 'mock',
      adapterInfo: { vendor: 'mock', architecture: '', description: '' },
      generatedAt: '2026-11-14T00:00:00.000Z',
    };

    expect(() => summarizeLessonContracts(validResults.slice(0, 1), meta)).toThrow(/Incomplete/);
    expect(() =>
      summarizeLessonContracts([validResults[0]!, validResults[0]!], meta),
    ).toThrow(/Duplicate/);
    expect(() =>
      summarizeLessonContracts(
        [...validResults, { jobIndex: 99, kind: 'sandboxSmoke', sandboxSmokeFinite: true }],
        meta,
      ),
    ).toThrow(/Unexpected/);
    expect(() =>
      summarizeLessonContracts(
        [validResults[0]!, { jobIndex: 1, kind: 'sandboxSmoke', sandboxSmokeFinite: true }],
        meta,
      ),
    ).toThrow(/Mismatched/);
  });

  it('evaluates any bilinear rho(x,y) field at the bar-rectangle centre via cell-aligned trapezoidal meanRhoSites', () => {
    const nx = 140;
    const ny = 80;
    const stride = nx + 1;
    const dx = 0.5;
    const a = -0.4;
    const b = 0.03;
    const c = -0.02;
    const d = 0.0015;
    const rho = new Float64Array(stride * (ny + 1));
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        const y = j * dx;
        rho[i + j * stride] = a + b * x + c * y + d * x * y;
      }
    }
    const fieldAt = (x: number, y: number) => a + b * x + c * y + d * x * y;
    const nMean = meanRhoSites(rho, nx, 29, 42, 27, 34, dx);
    const pMean = meanRhoSites(rho, nx, 29, 42, 16, 23, dx);
    expect(Math.abs(nMean - fieldAt(35.5, 30.5))).toBeLessThanOrEqual(1e-12);
    expect(Math.abs(pMean - fieldAt(35.5, 19.5))).toBeLessThanOrEqual(1e-12);
    expect(meanRhoSites(new Float64Array(stride * (ny + 1)).fill(7.25), nx, 29, 42, 27, 34, dx)).toBeCloseTo(7.25, 12);
  });
});

describe('collectLessonContracts Dawn GPU equivalence with decomposed LPT job execution', () => {
  const gpuOpts: CollectLessonContractsOptions = {
    presetIds: ['f2-field-before-flow', 'f7-silicon-temperature'],
    seeds: [1, 2],
    warm: 40,
    window: 60,
    includeEdgeDensity: true,
    includeSiliconSweep: true,
    includeInductorTransient: false,
    includePsuWaveContract: false,
    includeZeroBiasContract: false,
    includeSandboxSmoke: false,
    includeTier1ZeroBiasEquilibrium: false,
    includeTier1BilateralOhmic: false,
    includeL07ExtrinsicDoping: false,
    includeL08SteadyDc: false,
    includeL10Mosfet: false,
    includeMetalTempSweep: false,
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

  let device: GPUDevice;
  let directArtifact: LessonContractsArtifact;
  let lptArtifact: LessonContractsArtifact;
  let reversedArtifact: LessonContractsArtifact;

  beforeAll(async () => {
    device = await getTestDevice();
    directArtifact = await collectLessonContracts(device, gpuOpts);

    const jobs = planContractJobs(gpuOpts);
    const lptResults: ContractJobResult[] = [];
    for (const job of orderJobsLongestFirst(jobs)) {
      lptResults.push(await runContractJob(device, job));
    }

    const meta = {
      jobs,
      opts: gpuOpts,
      adapter: getAdapterString(device),
      adapterInfo: getAdapterInfo(device),
      generatedAt: directArtifact.generatedAt,
    };
    lptArtifact = summarizeLessonContracts(lptResults, meta);
    reversedArtifact = summarizeLessonContracts([...lptResults].reverse(), meta);
  }, 120_000);

  afterAll(() => {
    releaseTestDevice();
  });

  it('returns the expected artifact shape with finite channel means, edges on f2, siliconTempSweep, and null disabled sweeps', () => {
    expect(directArtifact.seeds).toEqual([1, 2]);
    expect(directArtifact.warmSteps).toBe(40);
    expect(directArtifact.windowSteps).toBe(60);
    expect(directArtifact.sandboxSmokeFinite).toBe(false);
    expect(directArtifact.siliconTempSweep).not.toBeNull();
    expect(directArtifact.siliconTempSweep!.iT025SeedMeans).toHaveLength(2);
    expect(directArtifact.siliconTempSweep!.iT065SeedMeans).toHaveLength(2);
    expect(directArtifact.inductorTransient).toBeNull();
    expect(directArtifact.psuWaveContract).toBeNull();
    expect(directArtifact.zeroBiasContract).toBeNull();
    expect(directArtifact.l03NeckScaling).toBeNull();
    expect(directArtifact.l04DcStep1).toBeNull();
    expect(directArtifact.l04AcStep3).toBeNull();
    expect(directArtifact.l04Matrix).toBeNull();
    expect(directArtifact.tier1ZeroBiasEquilibrium).toBeNull();
    expect(directArtifact.tier1BilateralOhmic).toBeNull();
    expect(directArtifact.l07ExtrinsicDoping).toBeNull();
    expect(directArtifact.l08SteadyDc).toBeNull();
    expect(directArtifact.f3EnergyThroughField).toBeNull();
    expect(directArtifact.l02PoyntingSmoothness).toBeNull();
    expect(directArtifact.l07StoryboardGauss).toBeNull();
    expect(directArtifact.l12StoryboardContract).toBeNull();
    expect(directArtifact.l13StoryboardContract).toBeNull();
    expect(directArtifact.tier1BondsV14).toBeNull();
    expect(directArtifact.tier1BondsF4).toBeNull();
    expect(directArtifact.tier1BondsF7).toBeNull();
    expect(directArtifact.tier1RelationsF1).toBeNull();
    expect(directArtifact.tier1RelationsF2).toBeNull();
    expect(directArtifact.tier1RelationsF3).toBeNull();
    expect(directArtifact.sessionF2Polarity20V).toBeNull();
    expect(directArtifact.tier1ConservationF63).toBeNull();
    expect(directArtifact.l10Mosfet).toBeNull();
    expect(directArtifact.metalTempSweep).toBeNull();
    expect(directArtifact.rcFeasibility).toBeNull();
    expect(directArtifact.mosfet70x40).toBeNull();
    expect(typeof directArtifact.adapter).toBe('string');
    expect(directArtifact.adapter.length).toBeGreaterThan(0);
    expect(directArtifact.adapterInfo).toBeDefined();
    expect(typeof directArtifact.adapterInfo.vendor).toBe('string');
    expect(directArtifact.steps.length).toBe(8);

    for (const step of directArtifact.steps) {
      if (step.presetId === 'f2-field-before-flow') {
        expect(step.edges).toBeDefined();
      } else {
        expect(step.presetId).toBe('f7-silicon-temperature');
        expect(step.edges).toBeUndefined();
      }
      const channels = Object.values(step.channels);
      expect(channels.length).toBeGreaterThan(0);
      for (const ch of channels) {
        expect(ch.gpuRawSeedMeans).toHaveLength(2);
        expect(ch.gpuHudSeedMeans).toHaveLength(2);
        expect(Number.isFinite(ch.gpuMean)).toBe(true);
        expect(Number.isFinite(ch.gpuHudMean)).toBe(true);
      }
    }
  });

  it('produces field-by-field Object.is bit-identical artifacts across direct, LPT, and reversed result orderings', () => {
    assertObjectIsEqual(lptArtifact, directArtifact, 'lptArtifact');
    assertObjectIsEqual(reversedArtifact, directArtifact, 'reversedArtifact');
  });

  it('keeps 25-frame FIFO-staged runZeroBiasSeed Object.is bit-identical to replayLessonSteps across seeds 1 and 2', async () => {
    for (const seed of [1, 2]) {
      const session = new SimulationSession('f2-field-before-flow');
      session.scene.seed = seed;
      const controller = new SimulationController({ session });
      try {
        await controller.rebuildEngines(device);
        session.running = true;
        const windows = await replayLessonSteps(controller, {
          lastStep: 0,
          warm: 40,
          window: 250,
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
        const expected = windows[0]?.channels.find((c) => c.label === 'I')?.raw;
        const actual = await runZeroBiasSeed(seed, device, 40, 250);
        expect(
          Object.is(actual, expected),
          `seed ${seed}: actual=${String(actual)} expected=${String(expected)}`,
        ).toBe(true);
      } finally {
        controller.gpuEngine?.destroy();
        resetMaterialsToDefault();
      }
    }
  }, 120_000);

  it('keeps the shared 25-frame FIFO probe helper Object.is bit-identical to stepFrameSettled on a multi-probe pure-DC window', async () => {
    const warmSteps = 40;
    const windowFrames = 50;
    const makeController = async (): Promise<SimulationController> => {
      const session = new SimulationSession('f7-silicon-temperature');
      session.scene.seed = 1;
      session.stepsPerFrame = 4;
      const controller = new SimulationController({ session });
      await controller.rebuildEngines(device);
      session.running = true;
      controller.setSource(5.0, true);
      return controller;
    };
    const expected: number[] = [];
    const reference = await makeController();
    try {
      await reference.stepFrameSettled();
      await advanceDcSteps(reference, warmSteps - reference.session.stepsPerFrame, 100);
      const probes = reference.session.probes;
      const sums = probes.map(() => 0);
      for (let f = 0; f < windowFrames; f++) {
        const diag = await reference.stepFrameSettled();
        for (let i = 0; i < probes.length; i++) {
          sums[i] = sums[i]! + evaluateProbe(probes[i]!, reference.state, diag, i);
        }
      }
      for (const sum of sums) expected.push(sum / windowFrames);
    } finally {
      reference.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
    const actual: number[] = [];
    const fifo = await makeController();
    try {
      await fifo.stepFrameSettled();
      await advanceDcSteps(fifo, warmSteps - fifo.session.stepsPerFrame, 100);
      const probes = fifo.session.probes;
      const sums = probes.map(() => 0);
      await runFifoProbeWindow(fifo, windowFrames, 'fifo-spot-check', (mapped, _base, count) => {
        for (let b = 0; b < count; b++) {
          const frameProbes = new Float32Array(
            mapped,
            b * PROBE_RESULTS_SIZE,
            PROBE_RESULTS_SIZE / 4,
          );
          for (let i = 0; i < probes.length; i++) {
            sums[i] = sums[i]! + frameProbes[i * 4]!;
          }
        }
      });
      for (const sum of sums) actual.push(sum / windowFrames);
    } finally {
      fifo.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
    expect(expected.length).toBeGreaterThanOrEqual(2);
    expect(actual).toHaveLength(expected.length);
    for (let i = 0; i < expected.length; i++) {
      expect(
        Object.is(actual[i], expected[i]),
        `probe ${i}: actual=${String(actual[i])} expected=${String(expected[i])}`,
      ).toBe(true);
    }
  }, 120_000);
});
