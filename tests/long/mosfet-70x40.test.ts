// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module tests/long/mosfet-70x40.test.ts — Opt-in 6-job RTX/Dawn `G0_planar_8ion` 70x40 N-MOSFET gate: 3-seed steady `0.0 V` vs `+7.0 V` and 3-seed sequential `0.0, +2.0, +7.0, +7.0 V` Option `1G-A` Gates `(a)`–`(d)`.
 * @scope Verifies `MOSFET_70X40_OPTIONS` (`3` `mosfet70x40Steady` + `3` `mosfet70x40Sequential` jobs) via `runChromeLessonContracts` on RTX or Dawn when `EC_RUN_MOSFET_70X40_DAWN=1`; writes `artifacts/long/mosfet-70x40.json`.
 * @anti-scope Must never run in `test:gpu:ci` or default `test:long:rtx`; must never store coupled multi-step run output as a reference; must never alter seeds, geometry, or thresholds to pass a red gate.
 * @invariants
 * - THE gate SHALL assert Option `1G-A` Gate `(a)` steady 3-seed means (`I_DS` and `iDsExact` ratios `>= 5.0`, `n_ch(0 V) < 0.05`, `n_ch(+7 V) >= 0.50` and ratio `>= 10.0`, `iCh(+7 V) > 0.12` and swing `> 0.12`, `|V_gs(0 V)| < 0.15` and `3/3 < 0.25`).
 * - THE gate SHALL assert Gate `(b)` per-seed steady floors and ON/OFF dominance (`iDsExact > 0.18`, `I_DS > 0.12`, `n_ch > 0.25`, and ON > OFF across `iDsExact`, `I_DS`, `iCh`), Gate `(c)` sequential Steady-DC-anchored non-droop bounds, and Gate `(d)` zero oxide leakage across all `18/18` steady and sequential windows.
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
  MOSFET_70X40_OPTIONS,
  collectLessonContracts,
  mean,
  type Mosfet70x40Summary,
} from './helpers/lessonContractsCollect.js';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';

describe.skipIf(
  !process.env.EC_GPU_SESSION_CDP && process.env.EC_RUN_MOSFET_70X40_DAWN !== '1',
)('Phase PHYS-5 G0_planar_8ion MOSFET 70x40 (6-job opt-in gate)', () => {
  let device: GPUDevice | null = null;
  let adapterInfo: AdapterInfoSummary = { vendor: '', architecture: '', description: '' };
  let mosfet: Mosfet70x40Summary | undefined;

  beforeAll(async () => {
    const cdpBase = process.env.EC_GPU_SESSION_CDP;
    let artifact;
    if (cdpBase) {
      const workers = parseRtxWorkers(process.env.EC_RTX_WORKERS);
      artifact = await runChromeLessonContracts(
        cdpBase,
        MOSFET_70X40_OPTIONS,
        undefined,
        { workers },
      );
    } else {
      device = await getTestDevice();
      artifact = await collectLessonContracts(device, MOSFET_70X40_OPTIONS);
    }
    adapterInfo = artifact.adapterInfo;
    mosfet = artifact.mosfet70x40 ?? undefined;
    const artifactDir = 'artifacts/long';
    fs.mkdirSync(artifactDir, { recursive: true });
    fs.writeFileSync(
      path.join(artifactDir, 'mosfet-70x40.json'),
      JSON.stringify(mosfet, null, 2),
      'utf-8',
    );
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

  it('produces 3 steady seed pairs and 3 four-step sequential sequences with finite summaries', () => {
    expect(mosfet).toBeDefined();
    expect(mosfet!.seeds).toEqual([1, 2, 3]);
    expect(mosfet!.steady).toHaveLength(3);
    expect(mosfet!.sequential).toHaveLength(3);
    expect(mosfet!.steady.map((entry) => entry.seed)).toEqual([1, 2, 3]);
    expect(mosfet!.sequential.map((entry) => entry.seed)).toEqual([1, 2, 3]);
    for (const entry of mosfet!.steady) {
      for (const window of [entry.off, entry.on]) {
        expect(window.warmSteps).toBe(1_600);
        expect(window.windowSteps).toBe(1_200);
        for (const value of [
          window.iDsProbe,
          window.iDsExact,
          window.iCh,
          window.chCrossDelta,
          window.vChannel,
          window.vGs,
          window.iGate25125,
          window.iGate269375,
          window.channelFreeMean,
        ]) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
      expect(entry.off.vgs).toBe(0.0);
      expect(entry.on.vgs).toBe(7.0);
    }
    for (const entry of mosfet!.sequential) {
      expect(entry.steps).toHaveLength(4);
      expect(entry.steps.map((window) => window.vgs)).toEqual([0.0, 2.0, 7.0, 7.0]);
      for (const window of entry.steps) {
        expect(window.warmSteps).toBe(1_600);
        expect(window.windowSteps).toBe(600);
        for (const value of [
          window.iDsProbe,
          window.iDsExact,
          window.iCh,
          window.chCrossDelta,
          window.vChannel,
          window.vGs,
          window.iGate25125,
          window.iGate269375,
          window.channelFreeMean,
        ]) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
    }
  });

  it('Gate (a): 3-seed steady ensemble ON/OFF probe and exact ratios, channel inversion, iCh swing, and source-referenced V_gs(0 V)', () => {
    const steady = mosfet!.steady;
    const meanOnProbe = mean(steady.map((entry) => entry.on.iDsProbe));
    const meanOffProbe = mean(steady.map((entry) => entry.off.iDsProbe));
    expect(meanOnProbe / Math.max(Math.abs(meanOffProbe), 1e-3)).toBeGreaterThanOrEqual(5.0);
    const meanOnExact = mean(steady.map((entry) => entry.on.iDsExact));
    const meanOffExact = mean(steady.map((entry) => entry.off.iDsExact));
    expect(meanOnExact / Math.max(Math.abs(meanOffExact), 1e-3)).toBeGreaterThanOrEqual(5.0);
    const meanOnCh = mean(steady.map((entry) => entry.on.channelFreeMean));
    const meanOffCh = mean(steady.map((entry) => entry.off.channelFreeMean));
    expect(meanOffCh).toBeLessThan(0.05);
    expect(meanOnCh).toBeGreaterThanOrEqual(0.50);
    expect(meanOnCh / Math.max(meanOffCh, 1e-3)).toBeGreaterThanOrEqual(10.0);
    const meanOnICh = mean(steady.map((entry) => entry.on.iCh));
    const meanOffICh = mean(steady.map((entry) => entry.off.iCh));
    expect(meanOnICh).toBeGreaterThan(0.12);
    expect(meanOnICh - meanOffICh).toBeGreaterThan(0.12);
    const meanOffVgs = mean(steady.map((entry) => entry.off.vGs));
    expect(Math.abs(meanOffVgs)).toBeLessThan(0.15);
    for (const entry of steady) {
      expect(Math.abs(entry.off.vGs)).toBeLessThan(0.25);
    }
  });

  it('Gate (b): 3/3 per-seed steady floors and ON > OFF dominance across iDsExact, I_DS, channelFreeMean, and iCh', () => {
    for (const entry of mosfet!.steady) {
      expect(entry.on.iDsExact).toBeGreaterThan(0.18);
      expect(entry.on.iDsExact).toBeGreaterThan(entry.off.iDsExact);
      expect(entry.on.iDsProbe).toBeGreaterThan(0.12);
      expect(entry.on.iDsProbe).toBeGreaterThan(entry.off.iDsProbe);
      expect(entry.on.channelFreeMean).toBeGreaterThan(0.25);
      expect(entry.on.iCh).toBeGreaterThan(entry.off.iCh);
    }
  });

  it('Gate (c): 4-step sequential 0/+2/+7/+7 V Steady-DC-anchored Step 3 non-droop and OFF/ON floor ratios', () => {
    const steady = mosfet!.steady;
    const sequential = mosfet!.sequential;
    const step0 = sequential.map((entry) => entry.steps[0]!);
    const step2 = sequential.map((entry) => entry.steps[2]!);
    const step3 = sequential.map((entry) => entry.steps[3]!);
    const meanSteadyOnProbe = mean(steady.map((entry) => entry.on.iDsProbe));
    const meanSteadyOnExact = mean(steady.map((entry) => entry.on.iDsExact));
    const meanSteadyOffProbe = mean(steady.map((entry) => entry.off.iDsProbe));
    const meanSteadyOnCh = mean(steady.map((entry) => entry.on.channelFreeMean));
    const meanStep0Probe = mean(step0.map((window) => window.iDsProbe));
    const meanStep2Probe = mean(step2.map((window) => window.iDsProbe));
    const meanStep3Probe = mean(step3.map((window) => window.iDsProbe));
    const meanStep3Exact = mean(step3.map((window) => window.iDsExact));
    const meanStep2ICh = mean(step2.map((window) => window.iCh));
    const meanStep3ICh = mean(step3.map((window) => window.iCh));
    const meanStep0Ch = mean(step0.map((window) => window.channelFreeMean));
    const meanStep2Ch = mean(step2.map((window) => window.channelFreeMean));
    const meanStep3Ch = mean(step3.map((window) => window.channelFreeMean));
    expect(meanStep3Probe).toBeGreaterThanOrEqual(0.85 * meanSteadyOnProbe);
    expect(meanStep3Exact).toBeGreaterThanOrEqual(0.85 * meanSteadyOnExact);
    expect(meanStep3ICh).toBeGreaterThanOrEqual(0.80 * meanStep2ICh);
    expect(meanStep0Ch).toBeLessThan(0.05);
    expect(meanStep2Ch).toBeGreaterThanOrEqual(0.50);
    expect(meanStep3Ch).toBeGreaterThanOrEqual(
      Math.max(0.50, 0.80 * meanSteadyOnCh),
    );
    expect(
      meanStep3Probe / Math.max(Math.abs(meanSteadyOffProbe), 1e-3),
    ).toBeGreaterThanOrEqual(5.0);
    expect(
      (0.5 * (meanStep2Probe + meanStep3Probe)) / Math.max(Math.abs(meanStep0Probe), 1e-3),
    ).toBeGreaterThanOrEqual(5.0);
  });

  it('Gate (d): zero oxide leakage across all 18/18 steady and sequential windows', () => {
    const windows = [
      ...mosfet!.steady.flatMap((entry) => [entry.off, entry.on]),
      ...mosfet!.sequential.flatMap((entry) => entry.steps),
    ];
    expect(windows).toHaveLength(18);
    for (const window of windows) {
      expect(window.freeOx).toBe(0);
      expect(window.freedOx).toBe(0);
      expect(window.semiInOxOrGate).toBe(0);
      expect(window.iGate25125).toBeLessThan(0.01);
      expect(window.iGate269375).toBeLessThan(0.01);
    }
  });
});
