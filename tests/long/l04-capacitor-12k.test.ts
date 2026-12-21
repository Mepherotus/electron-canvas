/**
 * @module tests/long/l04-capacitor-12k.test.ts — Named RTX-only `L04` capacitor long-horizon gate: 3-seed 16,000-step DC matrix (±4 V, ±10 V, +10 V at T = 0.50 eV, +25 V) plus 3-seed 2,400-step V_peak = 8 V, f = 0.05 anti-phase AC Step 3 displacement-current windows.
 * @scope Verifies the `L04` hardened DC dielectric-blocking gate and AC displacement current through `runChromeLessonContracts` with `presetIds: []`, `includeL04Matrix: true` (18 DC + 3 AC jobs, `~7 min` at 8 RTX workers); skipped under Dawn `test:long` unless `EC_RUN_L04_12K_DAWN=1`.
 * @anti-scope Must never run in `test:gpu:ci`; must never store coupled multi-step run output as a reference; must never import lesson presets, `Engine`, or CPU solver routines.
 * @invariants
 * - THE gate SHALL assert `|l04Matrix.conditions[*].iInExactMean| < 0.005 A`, per-seed `condCrossPerStep < 0.0002`, per-seed `sagPct < 5%`, and per-seed `freedSlots === 0` on every DC condition.
 * - THE gate SHALL assert per-seed `vCapFundAmp > 1.0 V`, `vCapMaxAbs <= 9.20 V`, `iAcRms > 0.15 A`, `iAcFundAmp > 0.30 A`, and `freedSlots === 0` for the Step 3 `V_peak = 8 V, f = 0.05` anti-phase AC window.
 * - THE `L04_MATRIX_OPTIONS` gate SHALL explicitly disable all 13 `PERF-1` relocated job kinds so the named matrix keeps exactly 18 DC + 3 AC jobs.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseRtxWorkers,
  runChromeLessonContracts,
  type AdapterInfoSummary,
} from '../../scripts/measure.js';
import { collectLessonContracts, type L04MatrixSummary } from '../long/helpers/lessonContractsCollect.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

const L04_MATRIX_OPTIONS = {
  presetIds: [] as string[],
  includeSandboxSmoke: false,
  includeSiliconSweep: false,
  includeInductorTransient: false,
  includeEdgeDensity: false,
  includePsuWaveContract: false,
  includeZeroBiasContract: false,
  includeL03NeckScaling: false,
  includeL04DcStep1: false,
  includeL04Matrix: true,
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
};

describe.skipIf(
  !process.env.EC_GPU_SESSION_CDP && process.env.EC_RUN_L04_12K_DAWN !== '1',
)('L04 capacitor 16,000-step DC matrix and AC Step 3 displacement current', () => {
  let device: GPUDevice | null = null;
  let adapterInfo: AdapterInfoSummary = { vendor: '', architecture: '', description: '' };
  let l04Matrix: L04MatrixSummary | undefined;

  beforeAll(async () => {
    const cdpBase = process.env.EC_GPU_SESSION_CDP;
    if (cdpBase) {
      const workers = parseRtxWorkers(process.env.EC_RTX_WORKERS);
      const artifact = await runChromeLessonContracts(
        cdpBase,
        L04_MATRIX_OPTIONS,
        undefined,
        { workers },
      );
      adapterInfo = artifact.adapterInfo;
      l04Matrix = artifact.l04Matrix ?? undefined;
    } else {
      device = await getTestDevice();
      const artifact = await collectLessonContracts(device, L04_MATRIX_OPTIONS);
      adapterInfo = artifact.adapterInfo;
      l04Matrix = artifact.l04Matrix ?? undefined;
    }
  }, 3_600_000);

  afterAll(() => {
    if (device) {
      releaseTestDevice();
      device = null;
    }
  });

  it('reports a matching EC_GPU_ADAPTER vendor when set', () => {
    const expected = process.env.EC_GPU_ADAPTER;
    if (expected) {
      expect(adapterInfo.vendor).toBe(expected);
    }
  });

  it('runs the 18-condition DC bias/temperature matrix with |mean iInExact| < 0.005 A, condCrossPerStep < 0.0002, sagPct < 5% and freedSlots === 0 on every seed', () => {
    expect(l04Matrix).toBeDefined();
    const artifactDir = 'artifacts/long';
    fs.mkdirSync(artifactDir, { recursive: true });
    fs.writeFileSync(
      path.join(artifactDir, 'l04-capacitor-12k.json'),
      JSON.stringify(l04Matrix, null, 2),
      'utf-8',
    );
    expect(l04Matrix!.conditions).toHaveLength(6);
    for (const condition of l04Matrix!.conditions) {
      expect(condition.iInExactSeedMeans).toHaveLength(3);
      expect(Number.isFinite(condition.iInExactMean)).toBe(true);
      expect(Math.abs(condition.iInExactMean)).toBeLessThan(0.005);
      for (let k = 0; k < 3; k++) {
        expect(Number.isFinite(condition.condCrossPerStepSeedMeans[k]!)).toBe(true);
        expect(condition.condCrossPerStepSeedMeans[k]!).toBeLessThan(0.0002);
        expect(condition.sagPctSeedMeans[k]!).toBeLessThan(5.0);
        expect(condition.freedSlotsSeedMeans[k]!).toBe(0);
      }
    }
  }, 120_000);

  it('runs the Step 3 V_peak = 8 V, f = 0.05 anti-phase AC window with per-seed vCapFundAmp > 1.0 V, vCapMaxAbs <= 9.20 V, iAcRms > 0.15 A, iAcFundAmp > 0.30 A and freedSlots === 0', () => {
    expect(l04Matrix).toBeDefined();
    const ac = l04Matrix!.acStep3;
    expect(ac.vCapFundAmpSeedMeans).toHaveLength(3);
    expect(ac.vCapMaxAbsSeedMeans).toHaveLength(3);
    expect(ac.iAcRmsSeedMeans).toHaveLength(3);
    expect(ac.iAcFundAmpSeedMeans).toHaveLength(3);
    expect(ac.freedSlotsSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(Number.isFinite(ac.vCapFundAmpSeedMeans[k]!)).toBe(true);
      expect(ac.vCapFundAmpSeedMeans[k]!).toBeGreaterThan(1.0);
      expect(ac.vCapMaxAbsSeedMeans[k]!).toBeLessThanOrEqual(9.20);
      expect(ac.iAcRmsSeedMeans[k]!).toBeGreaterThan(0.15);
      expect(ac.iAcFundAmpSeedMeans[k]!).toBeGreaterThan(0.30);
      expect(ac.freedSlotsSeedMeans[k]!).toBe(0);
    }
  }, 120_000);
});
