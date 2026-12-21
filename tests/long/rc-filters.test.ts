/**
 * @module tests/long/rc-filters.test.ts — Opt-in 18-job RTX/Dawn RC filter feasibility gate: 3-seed LP `f10-rc-lowpass` / HP `f11-rc-highpass` frequency response, quasi-static gauge, corner/DC output, and 12,800-step DC blocking.
 * @scope Verifies `RC_FEASIBILITY_OPTIONS` (`12` `rcAc` + `6` `rcDc` jobs) via `runChromeLessonContracts` on RTX (`~4-5 min` at 8 workers) or Dawn when `EC_RUN_RC_DAWN=1`; skipped under Dawn `test:long` unless enabled.
 * @anti-scope Must never run in `test:gpu:ci`; must never store coupled multi-step run output as a reference; must never import CPU `Engine`, solver routines, `STAGE1_EXPERIMENTS`, or `getExperimentById` (the locked geometry builder re-exports via `rcFilterScenes.ts` are permitted).
 * @invariants
 * - THE gate SHALL assert per-seed LP `|H|(0.005) >= 0.70` and LP separation `|H|(0.005) / |H|(0.05) >= 3.0`, and per-seed HP separation `|H|(0.05) / |H|(0.005) >= 3.0`.
 * - THE gate SHALL assert per-seed LP `f = 0.005` `V_out` quasi-static `40`-instant `|amp_phi_40 - amp_Edl_40| / max(1e-9, amp_Edl_40) <= 0.15`.
 * - THE gate SHALL assert per-seed `f_c in (0.005, 0.05)` on both scenes, per-seed HP `|V_out(DC)| < 0.4 V`, per-scene 3-seed `|mean(iInExact)| < 0.005 A`, per-seed `condCrossPerStep < 0.0002`, `sagPct < 5%`, `freedSlots === 0`, and `V_bd >= 2.5 * V_peak` derived from `DEFAULT_MATERIALS`.
 * @see ./helpers/rcFilterScenes.ts
 * @see ./helpers/lessonContractsCollect.ts
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  parseRtxWorkers,
  runChromeLessonContracts,
  type AdapterInfoSummary,
} from '../../scripts/measure.js';
import {
  RC_FEASIBILITY_OPTIONS,
  collectLessonContracts,
  type RcAcSummary,
  type RcDcSummary,
  type RcFeasibilitySummary,
} from './helpers/lessonContractsCollect.js';
import {
  RC_AC_PEAK_VOLTAGE,
  RC_DC_VOLTAGE,
  buildRcHighPassScene,
  buildRcLowPassScene,
  rcBreakdownVoltage,
} from './helpers/rcFilterScenes.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

describe.skipIf(
  !process.env.EC_GPU_SESSION_CDP && process.env.EC_RUN_RC_DAWN !== '1',
)('Phase 6.0 GPU RC-filter feasibility (18-job opt-in gate)', () => {
  let device: GPUDevice | null = null;
  let adapterInfo: AdapterInfoSummary = { vendor: '', architecture: '', description: '' };
  let rc: RcFeasibilitySummary | undefined;

  beforeAll(async () => {
    const cdpBase = process.env.EC_GPU_SESSION_CDP;
    let artifact;
    if (cdpBase) {
      const workers = parseRtxWorkers(process.env.EC_RTX_WORKERS);
      artifact = await runChromeLessonContracts(
        cdpBase,
        RC_FEASIBILITY_OPTIONS,
        undefined,
        { workers },
      );
    } else {
      device = await getTestDevice();
      artifact = await collectLessonContracts(device, RC_FEASIBILITY_OPTIONS);
    }
    adapterInfo = artifact.adapterInfo;
    rc = artifact.rcFeasibility ?? undefined;
    const artifactDir = 'artifacts/long';
    fs.mkdirSync(artifactDir, { recursive: true });
    fs.writeFileSync(
      path.join(artifactDir, 'rc-filters.json'),
      JSON.stringify(rc, null, 2),
      'utf-8',
    );
  }, 3_600_000);

  afterAll(() => {
    if (device) {
      releaseTestDevice();
      device = null;
    }
  });

  const acEntry = (scene: RcAcSummary['scene'], frequency: number): RcAcSummary => {
    expect(rc).toBeDefined();
    const entry = rc!.ac.find((a) => a.scene === scene && a.frequency === frequency);
    expect(entry, `missing rcAc summary for ${scene} @ ${frequency}`).toBeDefined();
    return entry!;
  };

  const dcEntry = (scene: RcDcSummary['scene']): RcDcSummary => {
    expect(rc).toBeDefined();
    const entry = rc!.dc.find((d) => d.scene === scene);
    expect(entry, `missing rcDc summary for ${scene}`).toBeDefined();
    return entry!;
  };

  it('reports a matching EC_GPU_ADAPTER vendor when set', () => {
    const expected = process.env.EC_GPU_ADAPTER;
    if (expected) {
      expect(adapterInfo.vendor).toBe(expected);
    }
  });

  it('produces exactly 4 AC summaries x 3 seeds and 2 DC summaries x 3 seeds with finite values', () => {
    expect(rc).toBeDefined();
    expect(rc!.ac).toHaveLength(4);
    expect(rc!.dc).toHaveLength(2);
    const expectedAc: Array<[RcAcSummary['scene'], number]> = [
      ['f10-rc-lowpass', 0.005],
      ['f10-rc-lowpass', 0.05],
      ['f11-rc-highpass', 0.005],
      ['f11-rc-highpass', 0.05],
    ];
    expect(rc!.ac.map((a) => [a.scene, a.frequency])).toEqual(expectedAc);
    expect(rc!.dc.map((d) => d.scene)).toEqual(['f10-rc-lowpass', 'f11-rc-highpass']);
    for (const ac of rc!.ac) {
      expect(ac.gainSeedMeans).toHaveLength(3);
      expect(ac.ampInSeedMeans).toHaveLength(3);
      expect(ac.ampOutSeedMeans).toHaveLength(3);
      expect(ac.vppFundInSeedMeans).toHaveLength(3);
      expect(ac.vppFundOutSeedMeans).toHaveLength(3);
      expect(ac.vppRawInSeedMeans).toHaveLength(3);
      expect(ac.vppRawOutSeedMeans).toHaveLength(3);
      for (const arr of [
        ac.gainSeedMeans,
        ac.ampInSeedMeans,
        ac.ampOutSeedMeans,
        ac.vppFundInSeedMeans,
        ac.vppFundOutSeedMeans,
        ac.vppRawInSeedMeans,
        ac.vppRawOutSeedMeans,
      ]) {
        expect(arr.every((v) => Number.isFinite(v))).toBe(true);
      }
    }
    for (const dc of rc!.dc) {
      for (const arr of [
        dc.tau63SeedMeans,
        dc.fcSeedMeans,
        dc.vCapFinalSeedMeans,
        dc.vOutDcSeedMeans,
        dc.iInExactSeedMeans,
        dc.condCrossPerStepSeedMeans,
        dc.sagPctSeedMeans,
        dc.freedSlotsSeedMeans,
      ]) {
        expect(arr).toHaveLength(3);
        expect(arr.every((v) => Number.isFinite(v))).toBe(true);
      }
      expect(Number.isFinite(dc.iInExactMean)).toBe(true);
    }
  });

  it('LP passes |H|(0.005) >= 0.70 and LP |H|(0.005)/|H|(0.05) >= 3.0; HP |H|(0.05)/|H|(0.005) >= 3.0 on every seed', () => {
    const lpLow = acEntry('f10-rc-lowpass', 0.005);
    const lpHigh = acEntry('f10-rc-lowpass', 0.05);
    const hpLow = acEntry('f11-rc-highpass', 0.005);
    const hpHigh = acEntry('f11-rc-highpass', 0.05);
    for (let k = 0; k < 3; k++) {
      const lpLowGain = lpLow.gainSeedMeans[k]!;
      const lpHighGain = lpHigh.gainSeedMeans[k]!;
      expect(lpLowGain).toBeGreaterThanOrEqual(0.70);
      expect(lpLowGain / lpHighGain).toBeGreaterThanOrEqual(3.0);
      const hpLowGain = hpLow.gainSeedMeans[k]!;
      const hpHighGain = hpHigh.gainSeedMeans[k]!;
      expect(hpHighGain / hpLowGain).toBeGreaterThanOrEqual(3.0);
    }
  });

  it('LP f = 0.005 40-instant snap.phi gauge agrees with GPU -int E.dl within 15% on every seed', () => {
    const lpLow = acEntry('f10-rc-lowpass', 0.005);
    expect(lpLow.gaugeRelDiffSeedMeans).toHaveLength(3);
    for (let k = 0; k < 3; k++) {
      expect(lpLow.ampOutSeedMeans[k]!).toBeGreaterThan(0);
      expect(lpLow.gaugeRelDiffSeedMeans[k]!).toBeLessThanOrEqual(0.15);
    }
  });

  it('both scenes have f_c in (0.005, 0.05) and HP |V_out(DC)| < 0.4 V on every seed', () => {
    const lpDc = dcEntry('f10-rc-lowpass');
    const hpDc = dcEntry('f11-rc-highpass');
    for (let k = 0; k < 3; k++) {
      expect(lpDc.fcSeedMeans[k]!).toBeGreaterThan(0.005);
      expect(lpDc.fcSeedMeans[k]!).toBeLessThan(0.05);
      expect(hpDc.fcSeedMeans[k]!).toBeGreaterThan(0.005);
      expect(hpDc.fcSeedMeans[k]!).toBeLessThan(0.05);
      expect(Math.abs(hpDc.vOutDcSeedMeans[k]!)).toBeLessThan(0.4);
    }
  });

  it('both scenes pass the 12,800-step DC blocking criterion: |mean iInExact| < 0.005 A, condCrossPerStep < 0.0002, sagPct < 5%, freedSlots === 0', () => {
    const lpDc = dcEntry('f10-rc-lowpass');
    const hpDc = dcEntry('f11-rc-highpass');
    for (const dc of [lpDc, hpDc]) {
      expect(dc.iInExactSeedMeans).toHaveLength(3);
      expect(Math.abs(dc.iInExactMean)).toBeLessThan(0.005);
      for (let k = 0; k < 3; k++) {
        expect(dc.condCrossPerStepSeedMeans[k]!).toBeLessThan(0.0002);
        expect(dc.sagPctSeedMeans[k]!).toBeLessThan(5.0);
        expect(dc.freedSlotsSeedMeans[k]!).toBe(0);
      }
    }
  });

  it('INSULATOR breakdown voltage derived from DEFAULT_MATERIALS exceeds 2.5x peak drive for both scene thicknesses', () => {
    const lpMeta = buildRcLowPassScene(1, { mode: 'dc', voltage: RC_DC_VOLTAGE }).metadata;
    const hpMeta = buildRcHighPassScene(1, { mode: 'dc', voltage: RC_DC_VOLTAGE }).metadata;
    const drivePeak = Math.max(RC_DC_VOLTAGE, RC_AC_PEAK_VOLTAGE);
    expect(rcBreakdownVoltage(lpMeta.insulatorThickness)).toBeGreaterThanOrEqual(2.5 * drivePeak);
    expect(rcBreakdownVoltage(hpMeta.insulatorThickness)).toBeGreaterThanOrEqual(2.5 * drivePeak);
  });
});
