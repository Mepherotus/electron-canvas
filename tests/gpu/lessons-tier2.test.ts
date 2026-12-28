/**
 * @module tests/gpu/lessons-tier2.test.ts — Fast Dawn smoke checks retained from the Tier 2 lesson contract suite: conduction-electron delocalization, `L01` storyboard/insulator contrast, `L05` and `F3` bridge-share setup checks, `L10` MOSFET preset/storyboard smoke, and `L12`/`L13` RC scope/AC/slot plumbing; full 3-seed lesson, `F3`, `L02` Poynting, `L07`, and `L12`/`L13` contracts live in `tests/long/lesson-contracts.test.ts`.
 * @scope
 * - Conduction electron delocalization (`> 98%`) and collective wire drift (`meanDx > 0.06`, `stdTvy < 0.08`, single-site stuck fraction `< 0.15`) in `f2-field-before-flow` and `f1-wide-vs-narrow` on `WebGPUEngine`.
 * - `L01` (`f1-materials-first-principles`): Steps 0..3 fast `15`-frame (`60`-step) smoke within `1.15x` voltmeter bounds (`<= 6.90 V` on Step 1, `<= 4.60 V` on Step 2, `<= 6.90 V` on Step 3) and explicit `6 V` Metal-vs-Insulator conduction contrast (`|I_bar(Metal, 6 V)| > 0.25 A` and `> 5 * |I_bar(Insulator, 6 V)|`).
 * - `L05` (`f5-inductor`) `L05_CORE_BOX` bridge-share setup check (`subBoxBridgeShare < 0.02`) and `F3` (`f3-energy-through-field`) `topHalo` bridge-share setup check (`subBoxBridgeShare < 0.05`).
 * - `L10` (`f9-mosfet-transistor` `G0_planar_8ion` `70x40`, seed 1, `vDs = 6.0`): replays `applyLessonStep(0..3, null, null, true)` with `5` settled frames (`20` steps) per step = `80` steps, asserting material parity with `buildMosfet70x40Planar8IonScene(1, 6.0)`, exact `[V_channel, V_gs, I_DS]` probe order, `40/40` P-Well `Acceptor` and `20/20` channel `Silicon` host codes, `getGateVoltage = [0.0, 2.0, 7.0, 7.0]`, `activeDockTab = ['band', 'scope', 'scope', 'scope']`, `scopeMode = ['yt', 'yt', 'yt', 'xy']`, finite probes, and zero `freeOx`/`freedOx`/`semiInOxOrGate` and `iGate25125`/`iGate269375`.
 * - `L12` (`f10-rc-lowpass`, seed 1, `spf = 4`, `visitSteps = [0, 1, 2, 3, 0]`, `10` frames/visit = `200` steps): fast plumbing smoke asserting `scopeAvgSteps === 64`, `scopeTimePerDiv`, live `hasAcElectrode` sync, `checkStability`, finite positive `V_in`, and `96` active Insulator slots with `freedSlots === 0`.
 * - `L13` (`f11-rc-highpass`, seed 1, `spf = 4`, `visitSteps = [0, 1, 2, 3, 0]`, `10` frames/visit = `200` steps): fast plumbing smoke asserting `scopeAvgSteps === 64`, `scopeTimePerDiv`, live `hasAcElectrode` sync, `checkStability`, finite positive `V_in`, and `140` active Insulator slots with `freedSlots === 0`.
 * @anti-scope
 * - Must never import CPU `Engine`, `src/sim/diagnostics.ts`, or `feasibility/` modules, and must never compare against stored empirical output snapshots (ADR-0021).
 * - Must never run simulations or companion-norm assertions inside `it.fails(...)` callbacks (`G3-2`).
 * @invariants
 * - EVERY GPU test in this file SHALL reuse the shared `GPUDevice` from `./helpers/device.ts` and execute inside `withValidationScope(device, ...)`.
 * - THE Block D smoke tests SHALL step `10` frames per visit with drains before/after every `applyLessonStep` and at the end of each `<= 100`-step visit, asserting live `hasAcElectrode` sync and `countActiveInsulatorSlots` positive total slots with `freedSlots === 0`.
 * - WHEN the `G0_planar_8ion` `L10` smoke runs, THE test SHALL construct `new SimulationSession('f9-mosfet-transistor')` directly, verify scene material parity with `buildMosfet70x40Planar8IonScene(1, 6.0)` and exact `[V_channel, V_gs, I_DS]` probes, push the `ch-35`/`ox-lo`/`ox-hi` diagnostic ammeters before `rebuildEngines`, assert `40/40` P-Well `Acceptor` and `20/20` channel `Silicon` via `resolveSparseHostCode`, and replay `applyLessonStep(0..3, null, null, true)` with `5` settled frames per step, asserting gate voltage, dock/scope modes, finite probes, and zero oxide carriers/crossings over `80` steps.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { MaterialCode, computeMaxFreeDensity } from '../../src/sim/scene.js';
import { resolveSparseHostCode } from '../../src/sim/bonds.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { evaluateProbe } from '../../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import type { Scene } from '../../src/sim/scene.js';
import {
  checkStability,
  type WorldSettings,
} from '../../src/sim/world.js';
import { hasActiveAcElectrode } from '../../src/webgpu/layout.js';
import type { YeeSubBox } from '../../src/webgpu/evaluators.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { expectPositiveNorm, withValidationScope } from './helpers/guard.js';
import {
  L05_CORE_BOX,
  buildMosfet70x40Planar8IonScene,
  countActiveInsulatorSlots,
} from '../long/helpers/lessonContractsCollect.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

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

async function runRcPlumbingSmoke(variant: 'L12' | 'L13'): Promise<void> {
  await withValidationScope(device, async () => {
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
      expect(
        checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
      ).toBe(true);
      for (let visit = 0; visit < visitSteps.length; visit++) {
        await device.queue.onSubmittedWorkDone();
        const step = await ctrl.applyLessonStep(visitSteps[visit]!, null, null, true);
        await device.queue.onSubmittedWorkDone();
        expect(step, `${variant} applyLessonStep(${visitSteps[visit]})`).not.toBeNull();
        expect(ctrl.session.temperatureClampNotice).toBeNull();
        expect(
          checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
        ).toBe(true);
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
        const vInSamples: number[] = [];
        const vOutSamples: number[] = [];
        for (let f = 0; f < 10; f++) {
          const diag = await ctrl.stepFrameSettled();
          vInSamples.push(evaluateProbe(probes[vInIdx]!, ctrl.state, diag, vInIdx));
          vOutSamples.push(evaluateProbe(probes[vOutIdx]!, ctrl.state, diag, vOutIdx));
          stepsRun += session.stepsPerFrame;
        }
        await device.queue.onSubmittedWorkDone();
        expect(vInSamples.every((v) => Number.isFinite(v))).toBe(true);
        expect(vOutSamples.every((v) => Number.isFinite(v))).toBe(true);
        expectPositiveNorm(`${variant} visit ${visit} V_in`, vInSamples);
      }
      expect(stepsRun).toBe(200);
      expect(
        checkStability(ctrl.state.world, computeMaxFreeDensity(ctrl.session.scene)).ok,
      ).toBe(true);
      const snap = await ctrl.gpuEngine!.readSnapshot();
      const ins = countActiveInsulatorSlots(ctrl, snap);
      expectPositiveNorm(`${variant} active Insulator slots`, ins.totalSlots);
      expect(ins.totalSlots).toBe(variant === 'L12' ? 96 : 140);
      expect(ins.freedSlots).toBe(0);
    } finally {
      ctrl.gpuEngine?.destroy();
      resetMaterialsToDefault();
    }
  });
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

  it('L05 (f5-inductor) subBoxBridgeShare(L05_CORE_BOX) < 0.02 setup check', () => {
    const session = new SimulationSession('f5-inductor');
    expect(subBoxBridgeShare(session.scene, session.world, L05_CORE_BOX)).toBeLessThan(0.02);
  });

  it('F3 (f3-energy-through-field) topHalo subBoxBridgeShare < 0.05 setup check', () => {
    const session = new SimulationSession('f3-energy-through-field');
    const box: YeeSubBox = { i0: 38, i1: 102, j0: 49, j1: 57 };
    expect(subBoxBridgeShare(session.scene, session.world, box)).toBeLessThan(0.05);
  });

  it('L10 (f9-mosfet-transistor) G0_planar_8ion fast smoke: preset parity, 4-step replay, finite probes, zero oxide leakage, and host-code counts', async () => {
    await withValidationScope(device, async () => {
      const session = new SimulationSession('f9-mosfet-transistor');
      const expectedScene = buildMosfet70x40Planar8IonScene(1, 6.0);
      expect(Array.from(session.scene.materials)).toEqual(
        Array.from(expectedScene.materials),
      );
      expect(session.probes).toEqual([
        { id: 'v-channel', type: 'voltmeter', label: 'V_channel', ax: 26, ay: 24, bx: 44, by: 24 },
        { id: 'v-gs', type: 'voltmeter', label: 'V_gs', ax: 10, ay: 21, bx: 35, by: 28.5 },
        { id: 'i-ds', type: 'ammeter', label: 'I_DS', x0: 51, y0: 25, x1: 51, y1: 21 },
      ]);

      let pWellCode5 = 0;
      for (let j = 19; j < 23; j++) {
        for (let i = 30; i < 40; i++) {
          const m = session.scene.materials[j * session.scene.width + i] as MaterialCode;
          if (resolveSparseHostCode(session.scene, i, j, m) === MaterialCode.Acceptor) pWellCode5++;
        }
      }
      expect(pWellCode5).toBe(40);
      let channelCode3 = 0;
      for (let j = 23; j < 25; j++) {
        for (let i = 30; i < 40; i++) {
          const m = session.scene.materials[j * session.scene.width + i] as MaterialCode;
          if (resolveSparseHostCode(session.scene, i, j, m) === MaterialCode.Silicon) channelCode3++;
        }
      }
      expect(channelCode3).toBe(20);

      session.stepsPerFrame = 4;
      session.probes.push(
        { id: 'ch-35', type: 'ammeter', label: 'I_ch', x0: 35, y0: 23, x1: 35, y1: 25 },
        { id: 'ox-lo', type: 'ammeter', label: 'I_G_lo', x0: 0, y0: 25.125, x1: 70, y1: 25.125 },
        { id: 'ox-hi', type: 'ammeter', label: 'I_G_hi', x0: 0, y0: 26.9375, x1: 70, y1: 26.9375 },
      );
      const probes = session.probes;
      const ctrl = new SimulationController({ session });
      try {
        await ctrl.rebuildEngines(device);
        ctrl.session.running = true;
        const engine = ctrl.gpuEngine!;
        const ammeterIdx = (id: string): number =>
          probes.filter((probe) => probe.type === 'ammeter').findIndex((probe) => probe.id === id);
        const oxLoIdx = ammeterIdx('ox-lo');
        const oxHiIdx = ammeterIdx('ox-hi');
        const expectedGate = [0.0, 2.0, 7.0, 7.0];
        const expectedDock = ['band', 'scope', 'scope', 'scope'] as const;
        const expectedScope = ['yt', 'yt', 'yt', 'xy'] as const;
        const hostMaterialOfSlot = (
          snap: GpuSnapshot,
          slot: number,
        ): number | undefined => {
          if (slot < 0) return undefined;
          const spotA = ctrl.state.bonds.spotA[slot >> 1];
          if (spotA === undefined) return undefined;
          const hostSite = ctrl.state.nuclei.site[spotA];
          return hostSite === undefined ? undefined : session.scene.materials[hostSite];
        };
        const insulatorHostedAbove = (snap: GpuSnapshot, yLine: number): number => {
          let count = 0;
          for (let i = 0; i < snap.electrons.bound.length; i++) {
            if (snap.electrons.bound[i] !== ElectronBoundState.Bound) continue;
            if (snap.electrons.y[i]! < yLine) continue;
            if (hostMaterialOfSlot(snap, snap.electrons.slot[i]!) === MaterialCode.Insulator) count++;
          }
          return count;
        };
        const oxideCounts = (snap: GpuSnapshot) => {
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
              if (hostMaterialOfSlot(snap, snap.electrons.slot[i]!) !== MaterialCode.Insulator) {
                semiInOxOrGate++;
              }
            }
          }
          let freedOx = 0;
          const bonds = ctrl.state.bonds;
          for (let sp = 0; sp < bonds.spotCount; sp++) {
            const hostSite = ctrl.state.nuclei.site[bonds.spotA[sp]!]!;
            const si = hostSite % session.scene.width;
            const sj = Math.floor(hostSite / session.scene.width);
            if (si < 28 || si >= 42 || sj < 25 || sj >= 27) continue;
            if (session.scene.materials[hostSite] !== MaterialCode.Insulator) continue;
            const capacity = bonds.spotCapacity?.[sp] ?? 0;
            for (let sub = 0; sub < capacity; sub++) {
              if (snap.slotOccupant[2 * sp + sub]! < 0) freedOx++;
            }
          }
          return { freeOx, freedOx, semiInOxOrGate };
        };

        let stepsRun = 0;
        for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
          await device.queue.onSubmittedWorkDone();
          const step = await ctrl.applyLessonStep(stepIdx, null, null, true);
          await device.queue.onSubmittedWorkDone();
          expect(step, `applyLessonStep(${stepIdx})`).not.toBeNull();
          expect(ctrl.session.getGateVoltage()).toBe(expectedGate[stepIdx]);
          expect(ctrl.session.activeDockTab).toBe(expectedDock[stepIdx]);
          expect(ctrl.session.scopeMode).toBe(expectedScope[stepIdx]);

          const startSnap = await engine.readSnapshot();
          const cLoStart = startSnap.counters[oxLoIdx]!;
          const cHiStart = startSnap.counters[oxHiIdx]!;
          const insLoStart = insulatorHostedAbove(startSnap, 25.125);
          const insHiStart = insulatorHostedAbove(startSnap, 26.9375);
          let freeOx = 0;
          let freedOx = 0;
          let semiInOxOrGate = 0;
          const startCounts = oxideCounts(startSnap);
          freeOx = Math.max(freeOx, startCounts.freeOx);
          freedOx = Math.max(freedOx, startCounts.freedOx);
          semiInOxOrGate = Math.max(semiInOxOrGate, startCounts.semiInOxOrGate);

          const sums = new Array<number>(probes.length).fill(0);
          for (let f = 0; f < 5; f++) {
            const diag = await ctrl.stepFrameSettled();
            for (let p = 0; p < probes.length; p++) {
              sums[p]! += evaluateProbe(probes[p]!, ctrl.state, diag, p);
            }
            stepsRun += session.stepsPerFrame;
          }
          const endSnap = await engine.readSnapshot();
          const endCounts = oxideCounts(endSnap);
          freeOx = Math.max(freeOx, endCounts.freeOx);
          freedOx = Math.max(freedOx, endCounts.freedOx);
          semiInOxOrGate = Math.max(semiInOxOrGate, endCounts.semiInOxOrGate);
          const dtWin = 5 * session.stepsPerFrame * ctrl.state.world.dt;
          const dInsLo = insulatorHostedAbove(endSnap, 25.125) - insLoStart;
          const dInsHi = insulatorHostedAbove(endSnap, 26.9375) - insHiStart;
          const iGate25125 =
            Math.abs(endSnap.counters[oxLoIdx]! - cLoStart - dInsLo) / dtWin;
          const iGate269375 =
            Math.abs(endSnap.counters[oxHiIdx]! - cHiStart - dInsHi) / dtWin;

          for (let p = 0; p < probes.length; p++) {
            expect(
              Number.isFinite(sums[p]! / 5),
              `step ${stepIdx} probe ${probes[p]!.label}`,
            ).toBe(true);
          }
          expect(freeOx, `step ${stepIdx} freeOx`).toBe(0);
          expect(freedOx, `step ${stepIdx} freedOx`).toBe(0);
          expect(semiInOxOrGate, `step ${stepIdx} semiInOxOrGate`).toBe(0);
          expect(iGate25125, `step ${stepIdx} iGate25125`).toBe(0);
          expect(iGate269375, `step ${stepIdx} iGate269375`).toBe(0);
        }
        expect(stepsRun).toBe(80);
      } finally {
        ctrl.gpuEngine?.destroy();
        resetMaterialsToDefault();
      }
    });
  }, 120_000);

  it('L12 (f10-rc-lowpass) fast plumbing smoke: scope sync, live AC flag, finite positive V_in, and 96 Insulator slots', async () => {
    await runRcPlumbingSmoke('L12');
  }, 120_000);

  it('L13 (f11-rc-highpass) fast plumbing smoke: scope sync, live AC flag, finite positive V_in, and 140 Insulator slots', async () => {
    await runRcPlumbingSmoke('L13');
  }, 120_000);
});
