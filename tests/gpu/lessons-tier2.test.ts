/**
 * @module tests/gpu/lessons-tier2.test.ts — Single-seed GPU Tier 2 lesson behavioural contracts, conduction electron delocalization, and Block A (`L01`–`L05`) storyboard verification.
 * @scope
 * - Conduction electron delocalization (`> 98%`) and collective wire drift (`meanDx > 0.06`, `stdTvy < 0.08`, single-site stuck fraction `< 0.15`) in `f2-field-before-flow` and `f1-wide-vs-narrow` on `WebGPUEngine`.
 * - `L01` (`f1-materials-first-principles`, deferred `6A-R`): Steps 0..3 finite smoke within `1.15x` voltmeter bound and explicit `6 V` Metal-vs-Insulator conduction contrast (`|I_bar(Metal, 6 V)| > 0.25 A` and `> 5 * |I_bar(Insulator, 6 V)|`).
 * - `L02` (`f2-field-before-flow`) Tier 2 contract via steady-state storyboard replay (`lastStep: 3`, `warm: 800`, `window: 600`): forward conduction (`|I(8 V)| > 0.30 A`) and Ohmic voltage scaling (`|I(14 V)| / |I(8 V)|` in `[1.35, 2.15]`); zero-bias equilibrium is covered by the 3-seed `|i0| < 0.25 A` and 34,649-step `< 0.03 A` contracts in `tests/long/lesson-contracts.test.ts`.
 * - `L03` (`f1-wide-vs-narrow`) Tier 2 contract: series continuity (`|I_wide - I_narrow| / |I_wide| < 0.20`), `1.15x` voltmeter bound, Step 2 constriction Joule heating (`T_wire > 0.25 + 0.05 eV` at `warm: 400, window: 600`), and `it.fails` constriction width scaling (`|I_wide(neck=6)| / |I_wide(neck=3)| >= 1.6`, owned by `PHYS-1B2`).
 * - `L04` (`f4-capacitor`) Tier 2 contract on Steps 0..2 (`±4 V` DC charging and polarity reversal: transient `0 -> 1 -> 2` RC current decay and reverse current surge, plus steady replay Step 1 `V_cap > 0.7 * 4.0 V` and Step 2 `V_cap < -1.5 V` at `warm: 400, window: 600`) and Step 3 (`8 V` AC, deferred `PHYS-2A`) displacement current (`I_AC,rms > 0.15 A`).
 * - `L05` (`f5-inductor`, deferred `PHYS-1C`): closed-switch conduction (`steadyClosedI > 0.20 A`), `V_switch` open-gap voltage smoke check (`maxOpenVSwitch > 0.50 V`), and `it.fails` coil back-EMF (`peak |V_coil| > |V_source| = 8.0 V`, owned by `PHYS-1C`).
 * - Tier 2 single-seed wire edge-density checks (800 steps each, snapshots every 40 steps from step 400 to 800): wire edge/interior ratio `wireRatio <= 1.10` on `L02` Steps 0..1 and `L03` Step 1, and `wireRatio === null` on `L04` Step 0 (3-seed contact-pad `padRatio <= 1.10` lives in `tests/long/lesson-contracts.test.ts`).
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - EVERY GPU test in this file SHALL reuse the shared `GPUDevice` from `./helpers/device.ts` and execute inside `withValidationScope(device, ...)`.
 * - EVERY `it.fails(...)` test SHALL read a scalar cached by a preceding passing `it(...)` test that already verified its positive finite companion norm (`Number.isFinite(val) && Math.abs(val) > 0`).
 * - WHEN `L04` (`f4-capacitor`) evaluates Steps 0..2 THE test SHALL keep the `0 -> 1 -> 2` transient sequence on its own controller and assert steady Step 1 `V_cap > 0.7 * 4.0` and Step 2 `V_cap < -1.5` on a separate `replayLessonSteps` controller (`lastStep: 2`, `warm: 400`, `window: 600`).
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { replayLessonSteps, type EdgeStats } from '../../scripts/measure-core.js';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { MaterialCode, paintRect } from '../../src/sim/scene.js';
import { evaluateProbe, type Probe } from '../../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope } from './helpers/guard.js';

let device: GPUDevice;
let l03WidthScalingRatio: number | undefined;
let l05MaxKickVCoil: number | undefined;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

async function measureL03NeckCurrent(widenNeckTo6: boolean): Promise<number> {
  const session = new SimulationSession('f1-wide-vs-narrow');
  if (widenNeckTo6) {
    paintRect(session.scene, 27, 21, 37, 27, MaterialCode.Metal);
  }
  session.setSourceVoltage(8.0);
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.session.running = true;

    const wideIdx = ctrl.session.probes.findIndex((p) => p.label === 'I_wide');
    const pWide = ctrl.session.probes[wideIdx]!;

    for (let f = 0; f < 50; f++) {
      await ctrl.stepFrameSettled();
    }
    let sumWide = 0;
    for (let f = 0; f < 50; f++) {
      const diag = await ctrl.stepFrameSettled();
      sumWide += evaluateProbe(pWide, ctrl.state, diag, wideIdx);
    }
    return Math.abs(sumWide / 50);
  } finally {
    ctrl.gpuEngine?.destroy();
    resetMaterialsToDefault();
  }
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
    'L01 (f1-materials-first-principles, deferred 6A-R): steps 0..3 stay finite within 1.15x voltmeter bound and Metal conducts > 5x Insulator under 6 V override',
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
            if (vSrc > 0) {
              expect(Math.abs(meanV)).toBeLessThanOrEqual(1.15 * vSrc);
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
    'L02 (f2-field-before-flow) Tier 2 contract: forward conduction |I(8 V)| > 0.30 A and Ohmic scaling |I(14 V)| / |I(8 V)| in [1.35, 2.15]',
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
          expect(Math.abs(i8)).toBeGreaterThan(0.30);
          expect(i14).toBeLessThan(i8);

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
        const iNarrowNeck = await measureL03NeckCurrent(false);
        const iWideNeck = await measureL03NeckCurrent(true);
        expect(Number.isFinite(iNarrowNeck) && iNarrowNeck > 0.5).toBe(true);
        expect(Number.isFinite(iWideNeck) && iWideNeck > 0.5).toBe(true);
        l03WidthScalingRatio = iWideNeck / iNarrowNeck;
      });
    },
    180_000,
  );

  // Known physical failure owned by PHYS-1B2 (see docs/KNOWN-INCONSISTENCIES.md §2.4, §2.5):
  // GPU constriction width scaling |I_wide(neck=6)| / |I_wide(neck=3)| measures ~1.10, below >= 1.6.
  it.fails(
    'L03 constriction width scaling: widening neck from 3 to 6 cells increases |I_wide| by >= 1.6x (owned by PHYS-1B2)',
    () => {
      expect(l03WidthScalingRatio).toBeDefined();
      expect(l03WidthScalingRatio!).toBeGreaterThanOrEqual(1.6);
    },
  );

  it(
    'L04 (f4-capacitor) Tier 2 contract: Steps 0..2 (+4 V / -4 V DC) RC charging, current decay, and polarity reversal; Step 3 (8 V AC, deferred PHYS-2A) displacement current',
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

          const s0 = await runStepFrames(0, 100);
          const s1 = await runStepFrames(1, 100);
          const s2 = await runStepFrames(2, 75);

          expect(s0.vCap).toBeGreaterThan(0.5 * 4.0);
          expect(s1.vCap).toBeGreaterThan(s0.vCap);
          expect(Math.abs(s0.vCap)).toBeLessThanOrEqual(4.60);
          expect(Math.abs(s1.vCap)).toBeLessThanOrEqual(4.60);
          expect(Math.abs(s2.vCap)).toBeLessThanOrEqual(4.60);

          expect(s0.iIn).toBeLessThan(-0.10);
          expect(Math.abs(s1.iIn)).toBeLessThan(0.5 * Math.abs(s0.iIn));

          expect(s2.iIn).toBeGreaterThan(0.15);
          expect(Math.abs(s2.iIn)).toBeGreaterThan(Math.abs(s1.iIn));

          // Step 3: 8 V AC at 0.25 Hz (deferred PHYS-2A smoke + displacement current)
          await ctrl.applyLessonStep(3);
          if (ctrl.session.sceneDirtyForRebuild) {
            await ctrl.rebuildEngines(device);
            ctrl.session.running = true;
          }
          const vIdx3 = ctrl.session.probes.findIndex((p) => p.label === 'V_cap');
          const iIdx3 = ctrl.session.probes.findIndex((p) => p.label === 'I_in');
          const pV3 = ctrl.session.probes[vIdx3]!;
          const pI3 = ctrl.session.probes[iIdx3]!;

          for (let f = 0; f < 20; f++) {
            await ctrl.stepFrameSettled();
          }
          let sumV3 = 0;
          let sumSqI3 = 0;
          for (let f = 0; f < 60; f++) {
            const diag = await ctrl.stepFrameSettled();
            const v = evaluateProbe(pV3, ctrl.state, diag, vIdx3);
            const cur = evaluateProbe(pI3, ctrl.state, diag, iIdx3);
            sumV3 += v;
            sumSqI3 += cur * cur;
          }
          const vCap3Mean = sumV3 / 60;
          const iACRms = Math.sqrt(sumSqI3 / 60);

          expect(Math.abs(vCap3Mean)).toBeLessThanOrEqual(9.20);
          expect(iACRms).toBeGreaterThan(0.15);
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
    'L05 (f5-inductor, deferred PHYS-1C): closed-switch conduction, V_switch open-switch gap voltage smoke check, and finite V_coil companion norm',
    async () => {
      await withValidationScope(device, async () => {
        const session = new SimulationSession('f5-inductor');
        const vCoilProbe: Probe = {
          id: 'v-coil',
          type: 'voltmeter',
          label: 'V_coil',
          ax: 16,
          ay: 17,
          bx: 48,
          by: 17,
        };
        session.probes.push(vCoilProbe);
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
          for (let f = 0; f < 75; f++) {
            const diag = await ctrl.stepFrameSettled();
            if (f === 74) {
              steadyClosedI = Math.abs(evaluateProbe(pICoil, ctrl.state, diag, iCoilIdx));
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

          expect(steadyClosedI).toBeGreaterThan(0.20);
          expect(maxOpenVSwitch).toBeGreaterThan(0.50);
          expect(Number.isFinite(maxKickVCoil) && maxKickVCoil > 0.1).toBe(true);
          l05MaxKickVCoil = maxKickVCoil;
        } finally {
          ctrl.gpuEngine?.destroy();
          resetMaterialsToDefault();
        }
      });
    },
    180_000,
  );

  // Known physical failure owned by PHYS-1C (see docs/KNOWN-INCONSISTENCIES.md §2.4, §2.5):
  // Opening the switch on f5-inductor produces peak |V_coil| ~ 2.39 V across (16, 17) -> (48, 17), below |V_source| = 8.0 V.
  it.fails(
    'L05 inductor Faraday back-EMF: opening switch under load produces peak |V_coil| > |V_source| = 8.0 V across coil leads (owned by PHYS-1C)',
    () => {
      expect(l05MaxKickVCoil).toBeDefined();
      expect(l05MaxKickVCoil!).toBeGreaterThan(8.0);
    },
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
});
