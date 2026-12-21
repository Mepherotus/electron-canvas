/**
 * @module tests/gpu/lessons-tier2.test.ts — Single-seed GPU Tier 2 lesson behavioural contracts, conduction electron delocalization, and Block A (`L01`–`L05`), Block B (`L06`–`L08`), plus Block D (`L12`–`L13`) storyboard verification.
 * @scope
 * - Conduction electron delocalization (`> 98%`) and collective wire drift (`meanDx > 0.06`, `stdTvy < 0.08`, single-site stuck fraction `< 0.15`) in `f2-field-before-flow` and `f1-wide-vs-narrow` on `WebGPUEngine`.
 * - `L01` (`f1-materials-first-principles`): Steps 0..3 fast `15`-frame (`60`-step) smoke within `1.15x` voltmeter bounds (`<= 6.90 V` on Step 1, `<= 4.60 V` on Step 2, `<= 6.90 V` on Step 3) and explicit `6 V` Metal-vs-Insulator conduction contrast (`|I_bar(Metal, 6 V)| > 0.25 A` and `> 5 * |I_bar(Insulator, 6 V)|`).
 * - `L02` (`f2-field-before-flow`) Tier 2 contract via steady-state storyboard replay (`lastStep: 3`, `warm: 800`, `window: 600`): forward conduction (`I(8 V) < -0.30 A` on Steps 1 and 2), `-14 V` polarity reversal (`I(-14 V) > +0.30 A`), Ohmic ratio (`|I(-14 V)| / |I(8 V)|` in `[1.35, 2.15]`), and Step 2 exterior Yee Poynting temporal smoothness (`mean |S_ext| > 0.05`, `CV <= 0.30`, `max/mean <= 2.0` across seeds `1..3`); zero-bias equilibrium is covered by the 3-seed `|i0| < 0.25 A` and 34,649-step `< 0.03 A` contracts in `tests/long/lesson-contracts.test.ts`.
 * - `L03` (`f1-wide-vs-narrow`) Tier 2 contract: series continuity (`|I_wide - I_narrow| / |I_wide| < 0.20`), `1.15x` voltmeter bound, Step 2 constriction Joule heating (`T_wire > 0.25 + 0.05 eV` at `warm: 400, window: 600`), Option `L03-A` neck conductance gain (`G_neck(6) / G_neck(3) >= 1.60` from `|I_wide| / |dV_neck|` over `400 + 1,400` steps), and series current gain (`|I_wide(6)| / |I_wide(3)| >= 1.20`).
 * - `F3` (`f3-energy-through-field`) Tier 2 contract at `8.0 V` (`warm: 800`, `window: 1,200`): `topHalo = { i0: 38, i1: 102, j0: 49, j1: 57 }` sits in a vacuum halo outside the pads (`subBoxBridgeShare < 0.05`) and the 25-pair sliding-endpoint balance `=|intPoynting - (dU + intBath)| / max(...)` stays `<= 0.32` across seeds `1..3`.
 * - `L04` (`f4-capacitor`) Tier 2 contract on Steps 0..2 (`±4 V` DC charging and polarity reversal: transient `0 -> 1 -> 2` RC current decay and reverse current surge at `160/160/100` frames, plus steady replay Step 1 `V_cap > 0.7 * 4.0 V` and Step 2 `V_cap < -1.5 V` at `warm: 400, window: 600`) and Step 3 (`V_peak = 8 V`, `f = 0.05` anti-phase AC; `spf = 8`, `50` warm + `100` window frames = `0.5 + 1` exact cycles) displacement current (`vCapFundAmp > 1.0 V`, `vCapMaxAbs <= 9.20 V`, `|vCapMean| <= 9.20 V`, `iACRms > 0.15 A`, `iAcFundAmp > 0.30 A`).
 * - `L05` (`f5-inductor`) Tier 2 transient contract via `runInductorTransientSeed(1, device)`: closed conduction (`steadyClosedI > 0.50 A`), closed switch span (`steadyClosedVSwitch < 1.20 V`), 2D Ampere-turn non-cancellation (`L05_CORE_BOX` flux ratio `phiClosed / steadyClosedI` in `[7.296, 10.944]` with `phiClosed > 10.0`), post-open tail current (`openTailI < 0.15 * steadyClosedI`), flux collapse (`phiOpen < 0.50 * phiClosed`), and inductive flyback over-voltage (`maxOpenVSwitch > 8.0 V`) with coil polarity reversal (`minSignedVCoil < -0.50 V`), plus `subBoxBridgeShare < 0.02`.
 * - Tier 2 single-seed wire edge-density checks (800 steps each, snapshots every 40 steps from step 400 to 800): wire edge/interior ratio `wireRatio <= 1.10` on `L02` Steps 0..1 and `L03` Step 1, and `wireRatio === null` on `L04` Step 0 (3-seed contact-pad `padRatio <= 1.10` lives in `tests/long/lesson-contracts.test.ts`).
 * - `L06` (`f7-silicon-temperature`) Tier 2 contract via `replayLessonSteps` (`lastStep: 3`, `400 + 600`): `|I(2)| / max(|I(0)|, 1e-3) >= 5.0`, `|I(3)| > 1.0 A`, `T(2) > T(0) + 0.25 eV`, and `|V_silicon| <= 6.90 V` on `stepIndex 0..3`.
 * - `L07` (`f7b-extrinsic-doping`) Tier 2 contract via a manual async step loop (`warm = 800`, `window = 600`, `stepsPerFrame = 4`): pre/post-morph `gaussError` change `< 1e-3` across `applyLessonStep(1)` and `applyLessonStep(2)`, per-step `endGauss < 0.10` paired with positive bar-node `rho`/`E` norms, `|I_n(1)| > 0.80 A`, `|I_n(1)| > 4 * |I_p(1)|`, `|I_n(2)| > 0.80 A`, `|I_p(2)| > 0.06 A`, `|V_bar| <= 6.90 V`, and `stepIndex 3` `30`-snapshot full-bar `meanRhoSites` means `|<rho_N>| < 0.04`, `|<rho_P>| < 0.08`.
 * - `L08` (`f8-pn-diode`) Tier 2 contract via `replayLessonSteps` (`lastStep: 3`, `1,600 + 600`): `|V_diode(0)| < 0.30 V`, `|V_diode(2)| <= 14.95 V`, `|V_diode(3)| <= 6.90 V`, `I_diode(2) > 0.15 A`, `W_dep(3) / W_dep(0) >= 1.6`, and `W_dep(3) / W_dep(2) >= 1.6`.
 * - `L12` (`f10-rc-lowpass`, seed 1, `spf = 4`, exact `1,920` steps, `300_000` ms timeout): `stepIndex 0 -> 1 -> 2 -> 3 -> 0` verifying `checkStability.ok`, `temperatureClampNotice === null`, `scopeAvgSteps = 64`, `scopeAveragingWindow = 64`, `probeManager.averagingWindow = 64`, `scopeTimePerDiv = [20, 50, 5, 20, 20]`, live `hasAcElectrode` `false -> true -> true -> true -> false`, DC pass-through (`V_in > 4.5 V`, `V_out > 1.5 V`, both `<= 9.20 V`), finite positive `V_in` on transition steps, `f = 0.05` fundamental `ampIn > 4.0 V`, `ampIn <= 9.20 V`, `ampOut <= 9.20 V`, `|H|(0.05) < 0.35`, and `96` active Insulator slots with `freedSlots === 0`.
 * - `L13` (`f11-rc-highpass`, seed 1, `spf = 4`, exact `2,200` steps, `300_000` ms timeout): `stepIndex 0 -> 1 -> 2 -> 3 -> 0` (`skipWarmup = true` on backward `stepIndex 0`) verifying `checkStability.ok`, `temperatureClampNotice === null`, `scopeAvgSteps = 64`, `scopeAveragingWindow = 64`, `probeManager.averagingWindow = 64`, `scopeTimePerDiv = [10, 10, 5, 50, 10]`, live `hasAcElectrode` `false -> false -> true -> true -> false`, `160`-step warmup + DC blocking (`V_in > 5.0 V`, `|V_out| < 1.5 V`, both `<= 9.20 V`), `-8 V` edge `min V_out < -1.5 V`, `f = 0.05` fundamental `ampIn > 4.0 V`, `ampIn <= 9.20 V`, `ampOut > 2.0 V`, `ampOut <= 9.20 V`, `|H|(0.05) >= 0.35`, finite positive `V_in` companions, and `140` active Insulator slots with `freedSlots === 0`.
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - EVERY GPU test in this file SHALL reuse the shared `GPUDevice` from `./helpers/device.ts` and execute inside `withValidationScope(device, ...)`.
 * - EVERY `it.fails(...)` test SHALL read a scalar cached by a preceding passing `it(...)` test that already verified its positive finite companion norm (`Number.isFinite(val) && Math.abs(val) > 0`).
 * - WHEN `L04` (`f4-capacitor`) evaluates Steps 0..2 THE test SHALL keep the `0 -> 1 -> 2` transient sequence on its own controller and assert steady Step 1 `V_cap > 0.7 * 4.0` and Step 2 `V_cap < -1.5` on a separate `replayLessonSteps` controller (`lastStep: 2`, `warm: 400`, `window: 600`).
 * - WHEN `L04` (`f4-capacitor`) Step 3 runs THE test SHALL step `spf = 8` with `50` warm frames (`0.5` cycle) plus `100` window frames (`1` exact cycle at `f = 0.05`), evaluate `V_cap` and `I_in` via `evaluateProbe`, and assert fundamental DFT amplitudes `vCapFundAmp > 1.0 V` and `iAcFundAmp > 0.30 A`, `vCapMaxAbs <= 9.20 V`, `|vCapMean| <= 9.20 V`, and `iACRms > 0.15 A`.
 * - THE Block B Tier 2 tests SHALL run `L06`/`L07`/`L08` single-seed contracts inside `withValidationScope(device, ...)`, with `L07`'s manual async step loop asserting pre/post-morph `gaussError` drift `< 1e-3`, per-step `endGauss < 0.10`, positive bar-node `rho`/`E` norms, and 30-snapshot step 3 `meanRhoSites` bounds.
 * - THE Block D Tier 2 tests SHALL run `L12`/`L13` manual async loops inside `withValidationScope(device, ...)`, stepping with `ctrl.session.play()` + `await ctrl.stepFrameSettled()`, awaiting `device.queue.onSubmittedWorkDone()` every `<= 100` steps and before/after every `applyLessonStep`, asserting live `hasAcElectrode` sync and `countActiveInsulatorSlots` positive total slots with `freedSlots === 0`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { replayLessonSteps, type EdgeStats } from '../../scripts/measure-core.js';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { MaterialCode, computeMaxFreeDensity, paintRect } from '../../src/sim/scene.js';
import { evaluateProbe, type Probe } from '../../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import type { Scene } from '../../src/sim/scene.js';
import { checkStability, type WorldSettings } from '../../src/sim/world.js';
import { hasActiveAcElectrode } from '../../src/webgpu/layout.js';
import {
  evaluatorContext,
  yeeSubBoxInwardPoyntingPower,
  subBoxEnergyAndBathPower,
  type YeeSubBox,
} from '../../src/webgpu/evaluators.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { expectPositiveNorm, withValidationScope } from './helpers/guard.js';
import {
  L05_CORE_BOX,
  countActiveInsulatorSlots,
  meanRhoSites,
  runInductorTransientSeed,
} from '../long/helpers/lessonContractsCollect.js';
import { gaussError } from '../../src/sim/poisson.js';

let device: GPUDevice;
let l03NeckConductanceRatio: number | undefined;
let l03NeckCurrentRatio: number | undefined;

interface F6MetalMetrics {
  i: number;
  meanFree: number;
}

/** Single-seed Classical F6 metallic-effusion smoke at `T = 0.25` or `0.85 eV`. */
async function measureF6MetalTemperature(temperature: number): Promise<F6MetalMetrics> {
  const session = new SimulationSession('f6-metal-temperature');
  session.scene.seed = 1;
  session.scene.source = { voltage: 3.0, on: true };
  session.world.surroundingsTemperature = temperature;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;
    const idx = ctrl.session.probes.findIndex((p) => p.label === 'I_metal');
    const probe = ctrl.session.probes[idx]!;
    let sumI = 0;
    let freeSum = 0;
    let freeSamples = 0;
    for (let f = 0; f < 400; f++) {
      const diag = await ctrl.stepFrameSettled();
      if (f < 100) continue;
      sumI += evaluateProbe(probe, ctrl.state, diag, idx);
      if ((f - 100) % 10 === 0) {
        const snap = await ctrl.gpuEngine!.readSnapshot();
        let free = 0;
        for (let k = 0; k < snap.electrons.bound.length; k++) {
          if (snap.electrons.bound[k] === 0) free++;
        }
        freeSum += free;
        freeSamples++;
      }
    }
    return {
      i: Math.abs(sumI / 300),
      meanFree: freeSum / Math.max(1, freeSamples),
    };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

function rcSampleMean(values: readonly number[]): number {
  let sum = 0;
  for (const v of values) sum += v;
  return sum / Math.max(1, values.length);
}

function rcDftFundAmp(xs: readonly number[], fAc: number, frameDt: number): number {
  const m = rcSampleMean(xs);
  let re = 0;
  let im = 0;
  for (let k = 0; k < xs.length; k++) {
    const t = k * frameDt;
    const angle = 2 * Math.PI * fAc * t;
    re += (xs[k]! - m) * Math.cos(angle);
    im -= (xs[k]! - m) * Math.sin(angle);
  }
  return (2 / Math.max(1, xs.length)) * Math.hypot(re, im);
}

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

interface L03NeckMetrics {
  iWide: number;
  dVNeck: number;
}

/**
 * Option `L03-A`: measures `|I_wide|` and `|V_neck|` across the horizontal
 * constriction over `400` warm + `1,400` window steps at `8.0 V`, optionally
 * widening the painted neck from `3` to `6` sites.
 */
async function measureL03NeckMetrics(
  widenNeckTo6: boolean,
  seed = 1,
): Promise<L03NeckMetrics> {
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
    let sumWide = 0;
    let sumV = 0;
    for (let f = 0; f < 350; f++) {
      const diag = await ctrl.stepFrameSettled();
      sumWide += evaluateProbe(pWide, ctrl.state, diag, wideIdx);
      sumV += evaluateProbe(pV, ctrl.state, diag, vIdx);
    }
    return { iWide: Math.abs(sumWide / 350), dVNeck: Math.abs(sumV / 350) };
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
}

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

describe('Single-seed GPU Tier 2 lesson contracts & Block A checks (L01–L05)', () => {
  it(
    'delocalizes >98% of conduction electrons and produces collective wire drift in f2-field-before-flow and f1-wide-vs-narrow',
    async () => {
      await withValidationScope(device, async () => {
        for (const id of ['f2-field-before-flow', 'f1-wide-vs-narrow'] as const) {
          const session = new SimulationSession(id);
          const ctrl = new SimulationController({ session });
          try {
            await ctrl.rebuildEngines(device);
            ctrl.session.running = true;

            // 75 warmup frames (300 steps)
            for (let f = 0; f < 75; f++) {
              await ctrl.stepFrameSettled();
            }

            let snap = await ctrl.gpuEngine!.readSnapshot();
            const count = snap.electrons.x.length;
            let activeCount = 0;
            let initialFreeCount = 0;
            for (let i = 0; i < count; i++) {
              if (snap.electrons.bound[i] !== 2) {
                activeCount++;
                if (snap.electrons.bound[i] === 0) initialFreeCount++;
              }
            }
            expect(initialFreeCount / Math.max(1, activeCount)).toBeGreaterThan(0.98);

            const uniqueSites = Array.from(
              { length: count },
              (_, i) =>
                new Set<string>([
                  `${Math.floor(snap.electrons.x[i])},${Math.floor(snap.electrons.y[i])}`,
                ]),
            );

            // Horizontal wire channel: [32, 50] x [25, 28) on f1-wide-vs-narrow, [25, 50] x [21, 25) on f2-field-before-flow
            const xMin = id === 'f1-wide-vs-narrow' ? 32 : 25;
            const xMax = 50;
            const yMin = id === 'f1-wide-vs-narrow' ? 25 : 21;
            const yMax = id === 'f1-wide-vs-narrow' ? 28 : 25;
            const wireIndices: number[] = [];
            for (let i = 0; i < count; i++) {
              if (
                snap.electrons.bound[i] === 0 &&
                snap.electrons.y[i] >= yMin &&
                snap.electrons.y[i] < yMax &&
                snap.electrons.x[i] >= xMin &&
                snap.electrons.x[i] <= xMax
              ) {
                wireIndices.push(i);
              }
            }
            expect(wireIndices.length).toBeGreaterThan(10);
            const xStart = wireIndices.map((i) => snap.electrons.x[i]);

            // 25 drift frames (100 steps)
            const tvySamples: number[] = [];
            for (let f = 0; f < 25; f++) {
              await ctrl.stepFrameSettled();
              snap = await ctrl.gpuEngine!.readSnapshot();
              for (let i = 0; i < count; i++) {
                if (snap.electrons.bound[i] === 0) {
                  uniqueSites[i].add(
                    `${Math.floor(snap.electrons.x[i])},${Math.floor(snap.electrons.y[i])}`,
                  );
                }
              }
              if (id === 'f2-field-before-flow') {
                let sumVy = 0;
                for (let k = 0; k < wireIndices.length; k++) {
                  sumVy += snap.electrons.vy[wireIndices[k]];
                }
                tvySamples.push(sumVy / Math.max(1, wireIndices.length));
              }
            }

            let sumDx = 0;
            let nonWrappedCount = 0;
            for (let k = 0; k < wireIndices.length; k++) {
              const dx = snap.electrons.x[wireIndices[k]] - xStart[k];
              // Exclude electrons recirculated from the right contact back to the left contact
              if (dx > -20) {
                sumDx += dx;
                nonWrappedCount++;
              }
            }
            const meanDx = sumDx / Math.max(1, nonWrappedCount);
            expect(meanDx).toBeGreaterThan(0.06);

            if (id === 'f2-field-before-flow') {
              const meanTvy = tvySamples.reduce((s, v) => s + v, 0) / tvySamples.length;
              const stdTvy = Math.sqrt(
                tvySamples.reduce((s, v) => s + (v - meanTvy) ** 2, 0) / tvySamples.length,
              );
              expect(stdTvy).toBeLessThan(0.08);
            }

            // 38 site-coverage frames (152 steps)
            for (let f = 0; f < 38; f++) {
              await ctrl.stepFrameSettled();
              snap = await ctrl.gpuEngine!.readSnapshot();
              for (let i = 0; i < count; i++) {
                if (snap.electrons.bound[i] === 0) {
                  uniqueSites[i].add(
                    `${Math.floor(snap.electrons.x[i])},${Math.floor(snap.electrons.y[i])}`,
                  );
                }
              }
            }

            let stuckInSingleSite = 0;
            let freeCount = 0;
            for (let i = 0; i < count; i++) {
              if (snap.electrons.bound[i] === 0) {
                freeCount++;
                if (uniqueSites[i].size <= 1) {
                  stuckInSingleSite++;
                }
              }
            }
            expect(stuckInSingleSite / Math.max(1, freeCount)).toBeLessThan(0.15);
          } finally {
            ctrl.gpuEngine?.destroy();
            resetMaterialsToDefault();
          }
        }
      });
    },
    180_000,
  );

  it(
    'L01 (f1-materials-first-principles): steps 0..3 stay finite within 1.15x voltmeter bound and Metal conducts > 5x Insulator under 6 V override',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f1-materials-first-principles');
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;

          for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
            await ctrl.applyLessonStep(stepIdx);
            if (ctrl.session.sceneDirtyForRebuild) {
              await ctrl.rebuildEngines(device);
              ctrl.session.running = true;
            }
            const vIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_bar');
            const iIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_bar');
            const pV = ctrl.session.probes[vIdx]!;
            const pI = ctrl.session.probes[iIdx]!;

            let sumV = 0;
            let sumI = 0;
            for (let f = 0; f < 15; f++) {
              const diag = await ctrl.stepFrameSettled();
              sumV += evaluateProbe(pV, ctrl.state, diag, vIdx);
              sumI += evaluateProbe(pI, ctrl.state, diag, iIdx);
            }
            const meanV = sumV / 15;
            const meanI = sumI / 15;
            expect(Number.isFinite(meanV)).toBe(true);
            expect(Number.isFinite(meanI)).toBe(true);

            const vSrc = Math.abs(ctrl.session.scene.source.voltage);
            const stepBounds = [Infinity, 6.90, 4.60, 6.90];
            if (vSrc > 0) {
              expect(Math.abs(meanV)).toBeLessThanOrEqual(1.15 * vSrc);
              expect(Math.abs(meanV)).toBeLessThanOrEqual(stepBounds[stepIdx]!);
            }
          }

          // Compare Step 0 with explicit 6 V override (Metal, E_b = 0) vs Step 1 (6 V, Insulator E_b = 4.5 eV)
          await ctrl.applyLessonStep(0);
          if (ctrl.session.sceneDirtyForRebuild) {
            await ctrl.rebuildEngines(device);
          }
          ctrl.session.setSourceVoltage(6.0);
          ctrl.syncGpuParams();
          ctrl.session.running = true;

          const iIdxMetal = ctrl.session.probes.findIndex((p) => p.label === 'I_bar');
          const pIMetal = ctrl.session.probes[iIdxMetal]!;
          for (let f = 0; f < 38; f++) {
            await ctrl.stepFrameSettled();
          }
          let sumIMetal = 0;
          for (let f = 0; f < 38; f++) {
            const diag = await ctrl.stepFrameSettled();
            sumIMetal += evaluateProbe(pIMetal, ctrl.state, diag, iIdxMetal);
          }
          const iMetal6V = Math.abs(sumIMetal / 38);

          await ctrl.applyLessonStep(1);
          if (ctrl.session.sceneDirtyForRebuild) {
            await ctrl.rebuildEngines(device);
          }
          ctrl.session.running = true;

          const iIdxIns = ctrl.session.probes.findIndex((p) => p.label === 'I_bar');
          const pIIns = ctrl.session.probes[iIdxIns]!;
          for (let f = 0; f < 38; f++) {
            await ctrl.stepFrameSettled();
          }
          let sumIIns = 0;
          for (let f = 0; f < 38; f++) {
            const diag = await ctrl.stepFrameSettled();
            sumIIns += evaluateProbe(pIIns, ctrl.state, diag, iIdxIns);
          }
          const iInsulator6V = Math.abs(sumIIns / 38);

          expect(iMetal6V).toBeGreaterThan(0.25);
          expect(iMetal6V).toBeGreaterThan(5 * iInsulator6V);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    180_000,
  );

  it(
    'L02 (f2-field-before-flow) Tier 2 contract: forward conduction I(8 V) < -0.30 A, -14 V polarity reversal I(-14 V) > +0.30 A, and Ohmic ratio |I(-14 V)| / |I(8 V)| in [1.35, 2.15]',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f2-field-before-flow');
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;
          const steps = await replayLessonSteps(ctrl, {
            lastStep: 3,
            warm: 800,
            window: 600,
            afterApply: () => {
              if (!ctrl.session.probes.some((p) => p.id === 'I')) {
                const ammeter: Probe = {
                  id: 'I',
                  type: 'ammeter',
                  label: 'I',
                  x0: 35,
                  y0: 20,
                  x1: 35,
                  y1: 26,
                };
                ctrl.session.probes.push(ammeter);
                ctrl.syncGpuProbes();
              }
            },
          });
          const i8Step1 = steps[1]!.channels.find((c) => c.label === 'I')!.raw;
          const i8 = steps[2]!.channels.find((c) => c.label === 'I')!.raw;
          const i14 = steps[3]!.channels.find((c) => c.label === 'I')!.raw;

          expect(i8Step1).toBeLessThan(-0.30);
          expect(i8).toBeLessThan(-0.30);
          expect(i14).toBeGreaterThan(0.30);

          const ratio = Math.abs(i14) / Math.abs(i8);
          expect(ratio).toBeGreaterThanOrEqual(1.35);
          expect(ratio).toBeLessThanOrEqual(2.15);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    180_000,
  );

  it(
    'L03 (f1-wide-vs-narrow) Tier 2 contract: series continuity |I_wide - I_narrow| / |I_wide| < 0.20, voltmeter bound <= 1.15x, neck Joule heating above 0.25 eV bath, and finite neck=3 vs neck=6 currents',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f1-wide-vs-narrow');
        session.setSourceVoltage(8.0);
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;

          const vIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_wire');
          const wideIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_wide');
          const narrowIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_narrow');
          const pV = ctrl.session.probes[vIdx]!;
          const pWide = ctrl.session.probes[wideIdx]!;
          const pNarrow = ctrl.session.probes[narrowIdx]!;

          for (let f = 0; f < 20; f++) {
            await ctrl.stepFrameSettled();
          }

          let sumV = 0;
          let sumWide = 0;
          let sumNarrow = 0;
          for (let f = 1; f <= 100; f++) {
            const diag = await ctrl.stepFrameSettled();
            sumV += evaluateProbe(pV, ctrl.state, diag, vIdx);
            sumWide += evaluateProbe(pWide, ctrl.state, diag, wideIdx);
            sumNarrow += evaluateProbe(pNarrow, ctrl.state, diag, narrowIdx);
          }

          const vWire = sumV / 100;
          const iWide = sumWide / 100;
          const iNarrow = sumNarrow / 100;
          const relDiff = Math.abs(iWide - iNarrow) / Math.max(1e-6, Math.abs(iWide));

          expect(iWide).toBeLessThan(-1.0);
          expect(iNarrow).toBeLessThan(-1.0);
          expect(relDiff).toBeLessThan(0.20);
          expect(vWire).toBeGreaterThan(0);
          expect(vWire).toBeLessThanOrEqual(1.15 * 8.0);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }

        // Measure T_wire > 0.30 on Step 2 at 400 warm + 600 window via replayLessonSteps (matching the 3-seed contract)
        const stepSession = new SimulationSession('f1-wide-vs-narrow');
        const stepCtrl = new SimulationController({ session: stepSession });
        try {
          await stepCtrl.rebuildEngines(device);
          stepCtrl.session.running = true;
          const stepWins = await replayLessonSteps(stepCtrl, {
            lastStep: 2,
            warm: 400,
            window: 600,
          });
          const tWireStep2 = stepWins[2]!.channels.find((c) => c.label === 'T_wire')!.raw;
          expect(tWireStep2).toBeGreaterThan(0.25 + 0.05);
        } finally {
          stepCtrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }

        // Measure neck=3 vs neck=6 currents and verify positive finite companion norms here
        // so the subsequent it.fails block never runs a simulation or companion-norm assertion.
        const narrow = await measureL03NeckMetrics(false);
        const wide = await measureL03NeckMetrics(true);
        expect(Number.isFinite(narrow.iWide) && narrow.iWide > 0.5).toBe(true);
        expect(Number.isFinite(wide.iWide) && wide.iWide > 0.5).toBe(true);
        expect(Number.isFinite(narrow.dVNeck) && narrow.dVNeck > 0.2).toBe(true);
        expect(Number.isFinite(wide.dVNeck) && wide.dVNeck > 0.2).toBe(true);
        l03NeckConductanceRatio =
          (wide.iWide / wide.dVNeck) / (narrow.iWide / narrow.dVNeck);
        l03NeckCurrentRatio = wide.iWide / narrow.iWide;
      });
    },
    180_000,
  );

  it('L03 constriction width scaling: widening the neck from 3 to 6 cells raises G_neck by >= 1.60x and |I_wide| by >= 1.20x', () => {
    expect(l03NeckConductanceRatio).toBeDefined();
    expect(l03NeckConductanceRatio!).toBeGreaterThanOrEqual(1.6);
    expect(l03NeckCurrentRatio).toBeDefined();
    expect(l03NeckCurrentRatio!).toBeGreaterThanOrEqual(1.2);
  });

  it(
    'L04 (f4-capacitor) Tier 2 contract: Steps 0..2 (+4 V / -4 V DC) RC charging, current decay, and polarity reversal; Step 3 (V_peak = 8 V, f = 0.05 anti-phase AC) displacement current',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f4-capacitor');
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;

          const runStepFrames = async (
            stepIdx: number,
            frames: number,
          ): Promise<{ vCap: number; iIn: number }> => {
            await ctrl.applyLessonStep(stepIdx);
            if (ctrl.session.sceneDirtyForRebuild) {
              await ctrl.rebuildEngines(device);
              ctrl.session.running = true;
            }
            const vIdx = ctrl.session.probes.findIndex((p) => p.label === 'V_cap');
            const iIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_in');
            const pV = ctrl.session.probes[vIdx]!;
            const pI = ctrl.session.probes[iIdx]!;

            const vStartFrame = Math.floor(frames / 2);
            let sumV = 0;
            let vSamples = 0;
            let sumI = 0;
            for (let f = 0; f < frames; f++) {
              const diag = await ctrl.stepFrameSettled();
              if (f >= vStartFrame) {
                sumV += evaluateProbe(pV, ctrl.state, diag, vIdx);
                vSamples++;
              }
              sumI += evaluateProbe(pI, ctrl.state, diag, iIdx);
            }
            return { vCap: sumV / Math.max(1, vSamples), iIn: sumI / frames };
          };

          const s0 = await runStepFrames(0, 160);
          const s1 = await runStepFrames(1, 160);
          const s2 = await runStepFrames(2, 100);

          expect(s0.vCap).toBeGreaterThan(0.5 * 4.0);
          expect(s1.vCap).toBeGreaterThan(s0.vCap);
          expect(Math.abs(s0.vCap)).toBeLessThanOrEqual(4.60);
          expect(Math.abs(s1.vCap)).toBeLessThanOrEqual(4.60);
          expect(Math.abs(s2.vCap)).toBeLessThanOrEqual(4.60);

          expect(s0.iIn).toBeLessThan(-0.10);
          expect(Math.abs(s1.iIn)).toBeLessThan(0.5 * Math.abs(s0.iIn));

          expect(s2.iIn).toBeGreaterThan(0.15);
          expect(Math.abs(s2.iIn)).toBeGreaterThan(Math.abs(s1.iIn));

          // Step 3: V_peak = 8 V, f = 0.05 anti-phase AC displacement current:
          // spf = 8, 50 warm frames (400 steps = 0.5 cycle) + 100 window frames (800 steps = 1 exact cycle)
          ctrl.session.stepsPerFrame = 8;
          await ctrl.applyLessonStep(3);
          if (ctrl.session.sceneDirtyForRebuild) {
            await ctrl.rebuildEngines(device);
            ctrl.session.running = true;
          }
          const vIdx3 = ctrl.session.probes.findIndex((p) => p.label === 'V_cap');
          const iIdx3 = ctrl.session.probes.findIndex((p) => p.label === 'I_in');
          const pV3 = ctrl.session.probes[vIdx3]!;
          const pI3 = ctrl.session.probes[iIdx3]!;
          const spf3 = ctrl.session.stepsPerFrame;
          const dt3 = ctrl.session.world.dt;
          const fAc = 0.05;

          for (let f = 0; f < 50; f++) {
            await ctrl.stepFrameSettled();
          }
          const vSamples: number[] = [];
          const iSamples: number[] = [];
          for (let f = 0; f < 100; f++) {
            const diag = await ctrl.stepFrameSettled();
            vSamples.push(evaluateProbe(pV3, ctrl.state, diag, vIdx3));
            iSamples.push(evaluateProbe(pI3, ctrl.state, diag, iIdx3));
          }
          const sampleMean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
          const dftFundAmp = (xs: number[]) => {
            const m = sampleMean(xs);
            let re = 0;
            let im = 0;
            for (let k = 0; k < xs.length; k++) {
              const t = k * spf3 * dt3;
              const angle = 2 * Math.PI * fAc * t;
              re += (xs[k]! - m) * Math.cos(angle);
              im -= (xs[k]! - m) * Math.sin(angle);
            }
            return (2 / xs.length) * Math.hypot(re, im);
          };
          const vCap3Mean = sampleMean(vSamples);
          const vCapFundAmp = dftFundAmp(vSamples);
          const vCapMaxAbs = Math.max(...vSamples.map((v) => Math.abs(v)));
          const iACRms = Math.sqrt(
            iSamples.reduce((acc, cur) => acc + cur * cur, 0) / iSamples.length,
          );
          const iAcFundAmp = dftFundAmp(iSamples);

          expect(vCapFundAmp).toBeGreaterThan(1.0);
          expect(vCapMaxAbs).toBeLessThanOrEqual(9.20);
          expect(Math.abs(vCap3Mean)).toBeLessThanOrEqual(9.20);
          expect(iACRms).toBeGreaterThan(0.15);
          expect(iAcFundAmp).toBeGreaterThan(0.30);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }

        // Measure Step 1 V_cap > 0.7 * 4.0 V and Step 2 V_cap < -1.5 V at 400 warm + 600 window
        // on their own replay controller so the Step 0 -> 1 -> 2 transient above keeps its state.
        const stepSession = new SimulationSession('f4-capacitor');
        const stepCtrl = new SimulationController({ session: stepSession });
        try {
          await stepCtrl.rebuildEngines(device);
          stepCtrl.session.running = true;
          const stepWins = await replayLessonSteps(stepCtrl, {
            lastStep: 2,
            warm: 400,
            window: 600,
          });
          const vCapStep1 = stepWins[1]!.channels.find((c) => c.label === 'V_cap')!.raw;
          const vCapStep2 = stepWins[2]!.channels.find((c) => c.label === 'V_cap')!.raw;
          expect(vCapStep1).toBeGreaterThan(0.7 * 4.0);
          expect(vCapStep2).toBeLessThan(-1.5);
          expect(Math.abs(vCapStep1)).toBeLessThanOrEqual(4.60);
          expect(Math.abs(vCapStep2)).toBeLessThanOrEqual(4.60);
        } finally {
          stepCtrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    180_000,
  );

  it(
    'L05 (f5-inductor) hollow-core coil transient: closed conduction, Ampere-turn non-cancellation, open-switch flyback over-voltage and coil polarity reversal',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f5-inductor');
        expect(subBoxBridgeShare(session.scene, session.world, L05_CORE_BOX)).toBeLessThan(0.02);

        const res = await runInductorTransientSeed(1, device);
        expect(res.steadyClosedI).toBeGreaterThan(0.50);
        expect(res.steadyClosedVSwitch).toBeLessThan(1.20);
        expect(res.openTailI).toBeLessThan(0.15 * res.steadyClosedI);
        expect(res.phiClosed).toBeGreaterThan(10.0);
        expect(res.phiClosed / res.steadyClosedI).toBeGreaterThanOrEqual(7.296);
        expect(res.phiClosed / res.steadyClosedI).toBeLessThanOrEqual(10.944);
        expect(res.phiOpen).toBeLessThan(0.50 * res.phiClosed);
        expect(res.maxOpenVSwitch).toBeGreaterThan(8.0);
        expect(res.minSignedVCoil).toBeLessThan(-0.50);
      });
    },
    180_000,
  );

  it(
    'Tier 2 single-seed wire edge-density contract: wireRatio <= 1.10 on L02 Steps 0..1 and L03 Step 1, and wireRatio === null on L04 Step 0',
    async () => {
      await withValidationScope(device, async () => {
        const runEdges = async (presetId: string, lastStep: number): Promise<EdgeStats[]> => {
          const session = new SimulationSession(presetId);
          const ctrl = new SimulationController({ session });
          try {
            await ctrl.rebuildEngines(device);
            ctrl.session.running = true;
            const wins = await replayLessonSteps(ctrl, {
              lastStep,
              warm: 400,
              window: 400,
              edges: true,
              pumpSeries: false,
            });
            return wins.map((w) => w.edges!);
          } finally {
            ctrl.gpuEngine?.destroy();
            resetMaterialsToDefault();
          }
        };

        const l02Edges = await runEdges('f2-field-before-flow', 1);
        const l03Edges = await runEdges('f1-wide-vs-narrow', 1);
        const l04Edges = await runEdges('f4-capacitor', 0);

        const l02s0 = l02Edges[0]!;
        const l02s1 = l02Edges[1]!;
        const l03s1 = l03Edges[1]!;
        const l04s0 = l04Edges[0]!;

        expect(l02s0.wireRatio).not.toBeNull();
        expect(l02s0.wireRatio!).toBeGreaterThan(0);
        expect(l02s0.wireRatio!).toBeLessThanOrEqual(1.10);

        expect(l02s1.wireRatio).not.toBeNull();
        expect(l02s1.wireRatio!).toBeGreaterThan(0);
        expect(l02s1.wireRatio!).toBeLessThanOrEqual(1.10);

        expect(l03s1.wireRatio).not.toBeNull();
        expect(l03s1.wireRatio!).toBeGreaterThan(0);
        expect(l03s1.wireRatio!).toBeLessThanOrEqual(1.10);

        expect(l04s0.wireInterior).toBe(0);
        expect(l04s0.wireRatio).toBeNull();

        for (const e of [l02s0, l02s1, l03s1, l04s0]) {
          expect(e.padRatio !== null && Number.isFinite(e.padRatio) && e.padRatio > 0).toBe(true);
        }
      });
    },
    120_000,
  );

  it(
    'F3 (f3-energy-through-field) Tier 2 contract: inward Yee Poynting flux balances EM/matter/bath energy change within 32% across seeds 1..3 at 8.0 V',
    async () => {
      await withValidationScope(device, async () => {
        const box: YeeSubBox = { i0: 38, i1: 102, j0: 49, j1: 57 };
        for (const seed of [1, 2, 3]) {
          const session = new SimulationSession('f3-energy-through-field');
          session.scene.seed = seed;
          session.setSourceVoltage(8.0);
          const ctrl = new SimulationController({ session });
          try {
            await ctrl.rebuildEngines(device);
            ctrl.session.running = true;
            expect(subBoxBridgeShare(session.scene, session.world, box)).toBeLessThan(0.05);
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
              if (k > 0) gpu.step(4);
              const snap = await gpu.readSnapshot();
              const energy = subBoxEnergyAndBathPower(snap, ctx, box);
              U.push(energy.total);
              phi.push(yeeSubBoxInwardPoyntingPower(snap, ctx, box));
              bath.push(energy.bathPower);
            }
            const balance = slidingEndpoints(U, phi, bath, 4 * session.world.dt, 25);
            expectPositiveNorm(`intPoynting (seed=${seed})`, balance.intPoynting);
            expectPositiveNorm(`intBath (seed=${seed})`, balance.intBath);
            expect(balance.intPoynting).toBeGreaterThan(0.5);
            expect(balance.intBath).toBeGreaterThan(0.5);
            expect(balance.balanceError).toBeLessThanOrEqual(0.32);
          } finally {
            ctrl.gpuEngine?.destroy();
            resetMaterialsToDefault();
          }
        }
      });
    },
    600_000,
  );

  it(
    'L02 (f2-field-before-flow) Step 2 exterior Yee Poynting smoothness: CV(|S_ext|) <= 0.30 and max/mean <= 2.0 across seeds 1..3',
    async () => {
      await withValidationScope(device, async () => {
        const box: YeeSubBox = { i0: 40, i1: 100, j0: 41, j1: 51 };
        for (const seed of [1, 2, 3]) {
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
            const cv = Math.sqrt(variance) / meanS;
            const maxS = Math.max(...samples);
            expectPositiveNorm(`mean |S_ext| (seed=${seed})`, meanS);
            expect(meanS).toBeGreaterThan(0.05);
            expect(cv).toBeLessThanOrEqual(0.30);
            expect(maxS / meanS).toBeLessThanOrEqual(2.0);
          } finally {
            ctrl.gpuEngine?.destroy();
            resetMaterialsToDefault();
          }
        }
      });
    },
    600_000,
  );

  it(
    'L06 (f7-silicon-temperature) Tier 2 contract: NTC thermal ratio >= 5x, semimetal collapse |I(3)| > 1.0 A, thermometer rise, and 1.15x V_silicon bounds',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f7-silicon-temperature');
        session.scene.seed = 1;
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;
          const steps = await replayLessonSteps(ctrl, {
            lastStep: 3,
            warm: 400,
            window: 600,
          });
          expect(steps).toHaveLength(4);
          const channel = (stepIndex: number, label: string): number => {
            const ch = steps[stepIndex]!.channels.find((c) => c.label === label);
            expect(ch, `${label} step ${stepIndex}`).toBeDefined();
            return ch!.raw;
          };
          const i0 = Math.abs(channel(0, 'I_silicon'));
          const i2 = Math.abs(channel(2, 'I_silicon'));
          const i3 = Math.abs(channel(3, 'I_silicon'));
          expect(i2 / Math.max(i0, 1e-3)).toBeGreaterThanOrEqual(5.0);
          expect(i3).toBeGreaterThan(1.0);
          const t0 = channel(0, 'T_silicon');
          const t2 = channel(2, 'T_silicon');
          expect(t2).toBeGreaterThan(t0 + 0.25);
          for (let stepIndex = 0; stepIndex < 4; stepIndex++) {
            expect(Math.abs(channel(stepIndex, 'V_silicon'))).toBeLessThanOrEqual(6.90);
          }
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    300_000,
  );

  it(
    'L07 (f7b-extrinsic-doping) Tier 2 contract: morph Gauss reconciliation, majority-carrier currents, bar neutrality, and full-bar meanRhoSites',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f7b-extrinsic-doping');
        session.scene.seed = 1;
        session.stepsPerFrame = 4;
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;
          const probeMeans: Array<{ iN: number; iP: number; v: number }> = [];
          let rhoNSum = 0;
          let rhoPSum = 0;
          let rhoSamples = 0;
          for (let s = 0; s < 4; s++) {
            if (s === 1 || s === 2) {
              await ctrl.gpuEngine!.syncTo(ctrl.state);
              const preMorphGauss = gaussError(ctrl.state.grid);
              await ctrl.applyLessonStep(s);
              await ctrl.gpuEngine!.syncTo(ctrl.state);
              const postMorphGauss = gaussError(ctrl.state.grid);
              expect(Math.abs(postMorphGauss - preMorphGauss)).toBeLessThan(1e-3);
            } else {
              await ctrl.applyLessonStep(s);
            }
            const probes = ctrl.session.probes;
            const idxN = probes.findIndex((p) => p.label === 'I_n');
            const idxP = probes.findIndex((p) => p.label === 'I_p');
            const idxV = probes.findIndex((p) => p.label === 'V_bar');
            expect(idxN).toBeGreaterThanOrEqual(0);
            expect(idxP).toBeGreaterThanOrEqual(0);
            expect(idxV).toBeGreaterThanOrEqual(0);
            for (let f = 0; f < 200; f++) {
              await ctrl.stepFrameSettled();
            }
            let sumN = 0;
            let sumP = 0;
            let sumV = 0;
            for (let f = 0; f < 150; f++) {
              const diag = await ctrl.stepFrameSettled();
              sumN += evaluateProbe(probes[idxN]!, ctrl.state, diag, idxN);
              sumP += evaluateProbe(probes[idxP]!, ctrl.state, diag, idxP);
              sumV += evaluateProbe(probes[idxV]!, ctrl.state, diag, idxV);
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
                expectPositiveNorm('L07 step3 N-bar rho', nRho);
                expectPositiveNorm('L07 step3 P-bar rho', pRho);
                expectPositiveNorm('L07 step3 bar E', eNormValues);
                rhoNSum += meanRhoSites(snap.rho, grid.nx, 29, 42, 27, 34, ctrl.state.world.dx);
                rhoPSum += meanRhoSites(snap.rho, grid.nx, 29, 42, 16, 23, ctrl.state.world.dx);
                rhoSamples++;
              }
            }
            probeMeans.push({ iN: sumN / 150, iP: sumP / 150, v: sumV / 150 });
            await ctrl.gpuEngine!.syncTo(ctrl.state);
            const endGauss = gaussError(ctrl.state.grid);
            expect(endGauss).toBeLessThan(0.10);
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
            expectPositiveNorm(`L07 step ${s} bar rho`, barRho);
            expectPositiveNorm(`L07 step ${s} bar E`, barE);
          }
          expect(rhoSamples).toBe(30);
          expect(Math.abs(probeMeans[1]!.iN)).toBeGreaterThan(0.80);
          expect(Math.abs(probeMeans[1]!.iN)).toBeGreaterThan(4 * Math.abs(probeMeans[1]!.iP));
          expect(Math.abs(probeMeans[2]!.iN)).toBeGreaterThan(0.80);
          expect(Math.abs(probeMeans[2]!.iP)).toBeGreaterThan(0.06);
          for (let s = 0; s < 3; s++) {
            expect(Math.abs(probeMeans[s]!.v)).toBeLessThanOrEqual(6.90);
          }
          expect(Math.abs(rhoNSum / rhoSamples)).toBeLessThan(0.04);
          expect(Math.abs(rhoPSum / rhoSamples)).toBeLessThan(0.08);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    300_000,
  );

  it(
    'L08 (f8-pn-diode) Tier 2 contract: sequential voltmeter bounds, forward current > 0.15 A, and depletion widening >= 1.6x from 0 V and +13 V to -6 V',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f8-pn-diode');
        session.scene.seed = 1;
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.running = true;
          const steps = await replayLessonSteps(ctrl, {
            lastStep: 3,
            warm: 1_600,
            window: 600,
          });
          expect(steps).toHaveLength(4);
          const channel = (stepIndex: number, label: string): number => {
            const ch = steps[stepIndex]!.channels.find((c) => c.label === label);
            expect(ch, `${label} step ${stepIndex}`).toBeDefined();
            return ch!.raw;
          };
          expect(Math.abs(channel(0, 'V_diode'))).toBeLessThan(0.30);
          expect(Math.abs(channel(2, 'V_diode'))).toBeLessThanOrEqual(14.95);
          expect(Math.abs(channel(3, 'V_diode'))).toBeLessThanOrEqual(6.90);
          expect(channel(2, 'I_diode')).toBeGreaterThan(0.15);
          const w0 = steps[0]!.depletionWidthCells;
          const w2 = steps[2]!.depletionWidthCells;
          const w3 = steps[3]!.depletionWidthCells;
          expect(w0).toBeDefined();
          expect(w2).toBeDefined();
          expect(w3).toBeDefined();
          expect(w3! / w0!).toBeGreaterThanOrEqual(1.6);
          expect(w3! / w2!).toBeGreaterThanOrEqual(1.6);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    600_000,
  );

  it('Classical F6 (f6-metal-temperature) 1-seed effusion smoke: |I(0.85)| / |I(0.25)| > 1.05 with meanFree ratio in [0.90, 1.10]', async () => {
    await withValidationScope(device, async () => {
      const cold = await measureF6MetalTemperature(0.25);
      const hot = await measureF6MetalTemperature(0.85);
      expectPositiveNorm('|I(0.25 eV)|', cold.i);
      expectPositiveNorm('|I(0.85 eV)|', hot.i);
      expect(hot.i / cold.i).toBeGreaterThan(1.05);
      expectPositiveNorm('meanFree(0.25 eV)', cold.meanFree);
      expectPositiveNorm('meanFree(0.85 eV)', hot.meanFree);
      const freeRatio = hot.meanFree / cold.meanFree;
      expect(freeRatio).toBeGreaterThanOrEqual(0.90);
      expect(freeRatio).toBeLessThanOrEqual(1.10);
    });
  }, 300_000);

  it(
    'L12 (f10-rc-lowpass) Tier 2 contract: DC pass-through, slow/fast AC, scope window sync, live AC flag, and 96 Insulator slots',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f10-rc-lowpass');
        session.scene.seed = 1;
        session.stepsPerFrame = 4;
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.play();
          const expectedTimePerDiv = [20, 50, 5, 20, 20];
          const expectedAc = [false, true, true, true, false];
          const visitSteps = [0, 1, 2, 3, 0];
          let stepsRun = 0;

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
          const applyStep = async (stepIndex: number) => {
            await drain();
            const step = await ctrl.applyLessonStep(stepIndex, null, null, false);
            await drain();
            expect(step, `L12 applyLessonStep(${stepIndex})`).not.toBeNull();
            expect(ctrl.session.temperatureClampNotice).toBeNull();
            expect(
              checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
            ).toBe(true);
            return step!;
          };

          expect(
            checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
          ).toBe(true);

          for (let visit = 0; visit < visitSteps.length; visit++) {
            const stepIndex = visitSteps[visit]!;
            const step = await applyStep(stepIndex);
            expect(step.warmupSteps).toBeUndefined();
            expect(ctrl.session.scopeAvgSteps).toBe(64);
            expect(ctrl.scopeAveragingWindow).toBe(64);
            expect(ctrl.probeManager.averagingWindow).toBe(64);
            expect(ctrl.session.scopeTimePerDiv).toBe(expectedTimePerDiv[visit]);
            expect(hasActiveAcElectrode(ctrl.state.pump.electrodes)).toBe(expectedAc[visit]);
            expect(Boolean(ctrl.gpuEngine!.state.params.hasAcElectrode)).toBe(expectedAc[visit]);
            expect(Boolean(ctrl.gpuEngine!.state.params.hasAcElectrode)).toBe(
              hasActiveAcElectrode(ctrl.state.pump.electrodes),
            );

            const probes = ctrl.session.probes;
            const vInIdx = probes.findIndex((p) => p.label === 'V_in');
            const vOutIdx = probes.findIndex((p) => p.label === 'V_out');
            expect(vInIdx).toBeGreaterThanOrEqual(0);
            expect(vOutIdx).toBeGreaterThanOrEqual(0);
            const pIn = probes[vInIdx]!;
            const pOut = probes[vOutIdx]!;

            if (visit === 0) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(100); // 400 warmup steps
              await runFrames(50, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              const vIn = rcSampleMean(vInSamples);
              const vOut = rcSampleMean(vOutSamples);
              expect(vIn).toBeGreaterThan(4.5);
              expect(vOut).toBeGreaterThan(1.5);
              expect(vIn).toBeLessThanOrEqual(9.20);
              expect(vOut).toBeLessThanOrEqual(9.20);
            } else if (visit === 1) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(10, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              expectPositiveNorm('L12 step 1 maxAbsVIn', vInSamples);
            } else if (visit === 2) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(100); // 400 warmup steps = 0.5 cycle at f = 0.05
              await runFrames(200, (diag) => {
                // 800 steps = 1 exact cycle at f = 0.05
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              const frameDt = session.stepsPerFrame * session.world.dt;
              const ampIn = rcDftFundAmp(vInSamples, 0.05, frameDt);
              const ampOut = rcDftFundAmp(vOutSamples, 0.05, frameDt);
              expectPositiveNorm('L12 step 2 ampIn', ampIn);
              expect(ampIn).toBeGreaterThan(4.0);
              expect(ampIn).toBeLessThanOrEqual(9.20);
              expectPositiveNorm('L12 step 2 ampOut', ampOut);
              expect(ampOut).toBeLessThanOrEqual(9.20);
              expect(ampOut / ampIn).toBeLessThan(0.35);
            } else {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(10, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              expectPositiveNorm(`L12 visit ${visit} maxAbsVIn`, vInSamples);
            }
          }

          expect(stepsRun).toBe(1920);
          expect(
            checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
          ).toBe(true);
          const snap = await ctrl.gpuEngine!.readSnapshot();
          const ins = countActiveInsulatorSlots(ctrl, snap);
          expectPositiveNorm('L12 active Insulator slots', ins.totalSlots);
          expect(ins.totalSlots).toBe(96);
          expect(ins.freedSlots).toBe(0);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    300_000,
  );

  it(
    'L13 (f11-rc-highpass) Tier 2 contract: DC block, negative edge pulse, AC passband, scope window sync, live AC flag, and 140 Insulator slots',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f11-rc-highpass');
        session.scene.seed = 1;
        session.stepsPerFrame = 4;
        const ctrl = new SimulationController({ session });
        try {
          await ctrl.rebuildEngines(device);
          ctrl.session.play();
          const expectedTimePerDiv = [10, 10, 5, 50, 10];
          const expectedAc = [false, false, true, true, false];
          const visitSteps = [0, 1, 2, 3, 0];
          let stepsRun = 0;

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
            expect(step, `L13 applyLessonStep(${stepIndex})`).not.toBeNull();
            expect(ctrl.session.temperatureClampNotice).toBeNull();
            expect(
              checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
            ).toBe(true);
            return step!;
          };

          expect(
            checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
          ).toBe(true);

          for (let visit = 0; visit < visitSteps.length; visit++) {
            const stepIndex = visitSteps[visit]!;
            const step = await applyStep(stepIndex, visit === 4);
            if (visit === 0) {
              expect(step.warmupSteps).toBe(160);
              stepsRun += 160;
            }
            expect(ctrl.session.scopeAvgSteps).toBe(64);
            expect(ctrl.scopeAveragingWindow).toBe(64);
            expect(ctrl.probeManager.averagingWindow).toBe(64);
            expect(ctrl.session.scopeTimePerDiv).toBe(expectedTimePerDiv[visit]);
            expect(hasActiveAcElectrode(ctrl.state.pump.electrodes)).toBe(expectedAc[visit]);
            expect(Boolean(ctrl.gpuEngine!.state.params.hasAcElectrode)).toBe(expectedAc[visit]);
            expect(Boolean(ctrl.gpuEngine!.state.params.hasAcElectrode)).toBe(
              hasActiveAcElectrode(ctrl.state.pump.electrodes),
            );

            const probes = ctrl.session.probes;
            const vInIdx = probes.findIndex((p) => p.label === 'V_in');
            const vOutIdx = probes.findIndex((p) => p.label === 'V_out');
            expect(vInIdx).toBeGreaterThanOrEqual(0);
            expect(vOutIdx).toBeGreaterThanOrEqual(0);
            const pIn = probes[vInIdx]!;
            const pOut = probes[vOutIdx]!;

            if (visit === 0) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(100); // 400 warmup steps after 160-step step warmup
              await runFrames(50, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              const vIn = rcSampleMean(vInSamples);
              const vOut = rcSampleMean(vOutSamples);
              expect(vIn).toBeGreaterThan(5.0);
              expect(Math.abs(vOut)).toBeLessThan(1.5);
              expect(vIn).toBeLessThanOrEqual(9.20);
              expect(Math.abs(vOut)).toBeLessThanOrEqual(9.20);
            } else if (visit === 1) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(40, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              const minVOut = Math.min(...vOutSamples);
              expect(minVOut).toBeLessThan(-1.5);
              expectPositiveNorm('L13 step 1 |min V_out|', Math.abs(minVOut));
              expectPositiveNorm('L13 step 1 maxAbsVIn', vInSamples);
            } else if (visit === 2) {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(100); // 400 warmup steps = 0.5 cycle at f = 0.05
              await runFrames(200, (diag) => {
                // 800 steps = 1 exact cycle at f = 0.05
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              const frameDt = session.stepsPerFrame * session.world.dt;
              const ampIn = rcDftFundAmp(vInSamples, 0.05, frameDt);
              const ampOut = rcDftFundAmp(vOutSamples, 0.05, frameDt);
              expectPositiveNorm('L13 step 2 ampIn', ampIn);
              expectPositiveNorm('L13 step 2 ampOut', ampOut);
              expect(ampIn).toBeGreaterThan(4.0);
              expect(ampIn).toBeLessThanOrEqual(9.20);
              expect(ampOut).toBeGreaterThan(2.0);
              expect(ampOut).toBeLessThanOrEqual(9.20);
              expect(ampOut / ampIn).toBeGreaterThanOrEqual(0.35);
            } else {
              const vInSamples: number[] = [];
              const vOutSamples: number[] = [];
              await runFrames(10, (diag) => {
                vInSamples.push(evaluateProbe(pIn, ctrl.state, diag, vInIdx));
                vOutSamples.push(evaluateProbe(pOut, ctrl.state, diag, vOutIdx));
              });
              expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
              expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
              expectPositiveNorm(`L13 visit ${visit} maxAbsVIn`, vInSamples);
            }
          }

          expect(stepsRun).toBe(2200);
          expect(
            checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
          ).toBe(true);
          const snap = await ctrl.gpuEngine!.readSnapshot();
          const ins = countActiveInsulatorSlots(ctrl, snap);
          expectPositiveNorm('L13 active Insulator slots', ins.totalSlots);
          expect(ins.totalSlots).toBe(140);
          expect(ins.freedSlots).toBe(0);
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    300_000,
  );
});
