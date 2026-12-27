/**
 * @module tests/scripts/measure.test.ts — Unit and smoke tests for the `npm run measure` GPU-only CLI, browser runner, RTX worker pool, non-finite JSON encoding, and browser bundle safety.
 * @scope Verifies `parseMeasureArgs` flag parsing and validation (including `--backend dawn|chrome`), `parseRtxWorkers` bounds (`DEFAULT_RTX_WORKERS`, `MAX_RTX_WORKERS`), `runAppMeasurement` and `replayLessonSteps` seed aggregation, pure-DC `warm > 1024` batching with AC and `wantPump` non-batching controls, storyboard replay, and multi-frame `depletionWidthCells` averaging via `createFakeGpuEngine`, `stringifyWithNonFinite` / `parseWithNonFinite` round-trip encoding, the `l04AcStep3` full result shape (`iAcRms`, `iAcFundAmp`, `vCapFundAmp`, `vCapMaxAbs`, `freedSlots`) (`NaN`, `Infinity`, `-Infinity`, `-0`), `runInChromeTab` CDP orchestration (including transient readiness-error retries, persistent-error timeout, and non-transient error propagation) and `AbortSignal` cancellation, `runChromeLessonContracts` persistent LPT worker-tab pool (`DEFAULT_WORKER_POLL_MS`), contract-job result fakes for the `mosfet70x40Steady` / `mosfet70x40Sequential` kinds, and esbuild browser-bundle verification of `scripts/measure-core.ts` and `tests/long/helpers/lessonContractsCollect.ts`.
 * @anti-scope Does not assert physical magnitudes; lesson targets live in `tests/ui/lessons.test.ts`, `tests/gpu/lessons-tier2.test.ts`, and `tests/long/lesson-contracts.test.ts`.
 * @invariants
 * - THE measure CLI tests SHALL use tiny step counts (< 10 steps per phase) so the suite stays fast, except for the single fast fake-GPU `warm > 1024` warmup-batching unit test (and its AC / `wantPump` non-batching negative controls).
 * - THE measure CLI tests SHALL verify `replayLessonSteps` averages `depletionWidthCells` over every `f8-pn-diode` window frame from distinct per-frame `bandProfile` arrays.
 * - THE browser-bundle safety test SHALL fail if `scripts/measure-core.ts` or `tests/long/helpers/lessonContractsCollect.ts` imports `node:*`, `fs`, `path`, `webgpu`, or `vitest`.
 * - THE RTX Chrome pool tests SHALL verify persistent tab reuse, LPT job dispatch, vendor validation, and bounded abort/teardown via fake `VisualCheckTransport` without launching Chrome.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../scripts/measure.ts
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';
import type { CdpEventListener, VisualCheckTransport } from '../../scripts/cdp-visual-check.mjs';
import {
  DEFAULT_RTX_WORKERS,
  DEFAULT_WORKER_POLL_MS,
  MAX_RTX_WORKERS,
  formatMeasureReport,
  isConductorMaterialCode,
  isSemiconductorMaterialCode,
  parseMeasureArgs,
  parseRtxWorkers,
  parseWithNonFinite,
  replayLessonSteps,
  runAppMeasurement,
  runChromeLessonContracts,
  runInChromeTab,
  stringifyWithNonFinite,
} from '../../scripts/measure.js';
import {
  orderJobsLongestFirst,
  planContractJobs,
  planPresetSteps,
  type ContractJob,
  type ContractJobResult,
} from '../long/helpers/lessonContractsCollect.js';
import { DEFAULT_MATERIALS, MATERIALS, MaterialCode } from '../../src/sim/materials.js';
import { getExperimentById } from '../../src/ui/experiments.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import { createFakeGpuEngine } from '../ui/helpers/fakeGpuEngine.js';

describe('parseMeasureArgs', () => {
  it('parses lists, seed ranges, repeated flags, --flag=value and negative voltages with default engine gpu', () => {
    const o = parseMeasureArgs([
      '--preset', 'f8-pn-diode',
      '--V=-6,6',
      '--seeds', '1-3',
      '--warm', '10',
      '--window=20',
      '--world', 'dampedWall=false,pumpRate=4',
      '--material', 'Silicon.bindingEnergy=0.04',
      '--paint', 'silicon:8,5,24,8',
      '--paint', 'Metal:0,0,2,2',
      '--voltmeter', 'V_wide:8.5,7.5,13.5,7.5',
      '--ammeter', 'I_extra:10,5,10,9',
      '--trace', '80,5,80',
    ]);
    expect(o.preset).toBe('f8-pn-diode');
    expect(o.engine).toBe('gpu');
    expect(o.voltages).toEqual([-6, 6]);
    expect(o.seeds).toEqual([1, 2, 3]);
    expect(o.warm).toBe(10);
    expect(o.window).toBe(20);
    expect(o.post).toBe(20);
    expect(o.world).toEqual({ dampedWall: false, pumpRate: 4 });
    expect(o.materials).toEqual([{ code: MaterialCode.Silicon, key: 'bindingEnergy', value: 0.04 }]);
    expect(o.paints.map((p) => p.code)).toEqual([MaterialCode.Silicon, MaterialCode.Metal]);
    expect(o.voltmeters[0]).toEqual({ label: 'V_wide', x0: 8.5, y0: 7.5, x1: 13.5, y1: 7.5 });
    expect(o.ammeters[0]).toEqual({ label: 'I_extra', x0: 10, y0: 5, x1: 10, y1: 9 });
    expect(o.trace).toEqual([5, 80]);
  });

  it('rejects a missing preset, unknown flags, unknown world keys and unknown materials', () => {
    expect(() => parseMeasureArgs([])).toThrow(/--preset is required/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--bogus', '1'])).toThrow(/Unknown flag/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--world', 'notAKey=1'])).toThrow(/unknown WorldSettings key/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--material', 'Unobtainium.bindingEnergy=1'])).toThrow(/unknown material/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--material', 'Silicon.colour=1'])).toThrow(/unknown key/);
  });

  it('accepts --step and --dwell without --engine, accepts --engine gpu, and rejects --engine cpu, --counter, --region, and --bz', () => {
    const o = parseMeasureArgs([
      '--preset', 'f1-wide-vs-narrow',
      '--step', '1',
      '--dwell', '8',
    ]);
    expect(o.engine).toBe('gpu');
    expect(o.backend).toBe('dawn');
    expect(o.step).toBe(1);
    expect(o.dwell).toBe(8);

    const withChromeBackend = parseMeasureArgs([
      '--preset', 'f1-wide-vs-narrow',
      '--backend', 'chrome',
    ]);
    expect(withChromeBackend.backend).toBe('chrome');

    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--backend', 'bogus']),
    ).toThrow(/--backend: must be "dawn" or "chrome"/);

    const withGpuFlag = parseMeasureArgs([
      '--preset', 'f1-wide-vs-narrow',
      '--engine', 'gpu',
      '--step', '0',
    ]);
    expect(withGpuFlag.engine).toBe('gpu');
    expect(withGpuFlag.step).toBe(0);

    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--engine', 'cpu']),
    ).toThrow(/--engine: only "gpu" is supported \(CPU Engine is retired\)/);
    expect(() =>
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--step', '0',
        '--material', 'Silicon.bindingEnergy=0.04',
      ]),
    ).toThrow(/--material cannot be combined with --step/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--counter', 'sw:1,1,2,2']),
    ).toThrow(/cannot be used with --engine gpu/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--region', 'gap:1,1,2,2']),
    ).toThrow(/cannot be used with --engine gpu/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--bz', '5,5']),
    ).toThrow(/cannot be used with --engine gpu/);
  });
});

describe('runAppMeasurement', () => {
  it('aggregates default probes and extra channels over seeds for each voltage on f2-field-before-flow', async () => {
    const report = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f2-field-before-flow',
        '--V', '0,8',
        '--seeds', '1-2',
        '--warm', '4',
        '--window', '4',
        '--voltmeter', 'V_extra:10,20,30,20',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    expect(report.combos).toHaveLength(2);
    for (const combo of report.combos) {
      expect(combo.error).toBeUndefined();
      expect(combo.closed.map((s) => s.label)).toContain('V_extra');
      for (const s of combo.closed) {
        expect(Number.isFinite(s.mean)).toBe(true);
        expect(s.seedMin).toBeLessThanOrEqual(s.seedMax);
      }
    }
    expect(formatMeasureReport(report)).toContain('V = 8, T = preset');
    expect(formatMeasureReport(report)).toContain('gpu engine through SimulationController');
  });

  it('records an open-switch transient with peaks and trace samples', async () => {
    const report = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f5-inductor',
        '--probes', 'V_switch',
        '--warm', '4',
        '--window', '4',
        '--open-switch',
        '--post', '4',
        '--trace', '1,4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    const [combo] = report.combos;
    expect(combo.open.map((s) => s.label)).toEqual(['V_switch']);
    const vSwitch = combo.open[0];
    expect(vSwitch.peakAbs).toBeGreaterThanOrEqual(0);
    expect(vSwitch.peakStep).toBeGreaterThanOrEqual(0);
    expect(vSwitch.peakStep).toBeLessThanOrEqual(4);
    expect(vSwitch.trace.map((p) => p.step)).toEqual([4]);
  });

  it('reports a StabilityError per combination instead of aborting the sweep', async () => {
    const report = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f7-silicon-temperature',
        '--T', '0.05,0.25',
        '--warm', '4',
        '--window', '4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    expect(report.combos[0].error).toMatch(/Debye length condition violated/);
    expect(report.combos[1].error).toBeUndefined();
  });

  it('restores the material table after applying --material overrides', async () => {
    await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f7-silicon-temperature',
        '--material', 'Silicon.bindingEnergy=0.04',
        '--warm', '4',
        '--window', '4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy);
  });

  it('replays storyboard steps (--step 0 and --step 1), applies f4-capacitor step 1 cellPatches, and validates --step bounds', async () => {
    const report0 = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--step', '0',
        '--seeds', '1-2',
        '--warm', '4',
        '--window', '4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    const report1 = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--step', '1',
        '--dwell', '4',
        '--seeds', '1-2',
        '--warm', '4',
        '--window', '4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    expect(report0.combos).toHaveLength(1);
    expect(report1.combos).toHaveLength(1);
    const [combo] = report1.combos;
    expect(combo.closed.length).toBeGreaterThan(0);
    for (const ch of combo.closed) {
      expect(typeof ch.hud).toBe('number');
      expect(Number.isFinite(ch.hud)).toBe(true);
      expect(ch.seedMeans).toHaveLength(2);
    }
    expect(formatMeasureReport(report1)).toContain('gpu engine through SimulationController');
    expect(formatMeasureReport(report1)).toContain('hud');

    // f4-capacitor step 1 and f1-materials-first-principles step 1 cellPatches via prepareLessonStep + syncMorphedState
    const capReport = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f4-capacitor',
        '--step', '1',
        '--dwell', '4',
        '--warm', '4',
        '--window', '4',
      ]),
      { createGpuEngine: () => createFakeGpuEngine().engine },
    );
    expect(capReport.combos[0].error).toBeUndefined();

    const matFakes: ReturnType<typeof createFakeGpuEngine>[] = [];
    const matReport = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-materials-first-principles',
        '--step', '1',
        '--dwell', '4',
        '--warm', '4',
        '--window', '4',
      ]),
      {
        createGpuEngine: () => {
          const f = createFakeGpuEngine();
          matFakes.push(f);
          return f.engine;
        },
      },
    );
    expect(matReport.combos[0].error).toBeUndefined();
    expect(matFakes.some((f) => f.syncTo.mock.calls.length > 0)).toBe(true);
    expect(matFakes.some((f) => f.syncMorphedState.mock.calls.length > 0)).toBe(true);

    // Out-of-range --step throws clear error
    await expect(
      runAppMeasurement(
        parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--step', '99', '--warm', '2', '--window', '2']),
        { createGpuEngine: () => createFakeGpuEngine().engine },
      ),
    ).rejects.toThrow(/out of range/);

    // Missing GPUDevice / createGpuEngine throws clear error
    await expect(
      runAppMeasurement(
        parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--warm', '2', '--window', '2']),
      ),
    ).rejects.toThrow(/GPUDevice \(or createGpuEngine\) is required/);

    // Direct replayLessonSteps without dwell records every step 0..lastStep
    const preset = getExperimentById('f1-wide-vs-narrow')!;
    const session = new SimulationSession(preset.id);
    const controller = new SimulationController({
      session,
      createGpuEngine: () => createFakeGpuEngine().engine,
    });
    await controller.rebuildEngines();
    const windows = await replayLessonSteps(controller, {
      lastStep: 1,
      warm: 4,
      window: 4,
    });
    expect(windows).toHaveLength(2);
    expect(windows[0].stepIndex).toBe(0);
    expect(windows[1].stepIndex).toBe(1);
  });

  it('averages depletionWidthCells across every f8-pn-diode window frame from distinct per-frame bandProfile arrays', async () => {
    const sampleCounts = [7, 2, 4, 6];
    let flushCalls = 0;
    const fake = createFakeGpuEngine({
      flushDiagnosticsImpl: async () => {
        const count = sampleCounts[Math.min(flushCalls, sampleCounts.length - 1)]!;
        flushCalls++;
        const bandProfile = new Float32Array(64);
        for (let k = 6; k < 6 + count; k++) {
          bandProfile[2 * k + 1] = -0.2;
        }
        return {
          probeResults: new Float32Array(16),
          rawResults: new Float32Array(128),
          counters: new Int32Array(8),
          bandProfile,
        };
      },
    });
    const session = new SimulationSession('f8-pn-diode');
    const controller = new SimulationController({
      session,
      createGpuEngine: () => fake.engine,
    });
    await controller.rebuildEngines();
    const windows = await replayLessonSteps(controller, {
      lastStep: 0,
      warm: 4,
      window: 12,
    });
    const stepCells = 22 / 31;
    const expected = ((2 + 4 + 6) / 3) * stepCells;
    expect(flushCalls).toBe(4);
    expect(windows).toHaveLength(1);
    expect(windows[0]!.depletionWidthCells).toBeCloseTo(expected, 10);
  });

  it('batches pure-DC warmup > 1024 steps while keeping frame 1, final >= 1024 warm steps, and full window on stepFrameSettled', async () => {
    const preset = getExperimentById('f1-wide-vs-narrow')!;
    const session = new SimulationSession(preset.id);
    session.stepsPerFrame = 4;
    const fake = createFakeGpuEngine();
    const controller = new SimulationController({
      session,
      createGpuEngine: () => fake.engine,
    });
    await controller.rebuildEngines();
    fake.step.mockClear();
    fake.flushDiagnostics.mockClear();
    fake.onSubmittedWorkDone.mockClear();

    const windows = await replayLessonSteps(controller, {
      lastStep: 0,
      warm: 1200,
      window: 8,
    });

    const warmFrames = Math.ceil(1200 / 4);
    const settleWarmFrames = Math.min(warmFrames - 1, Math.ceil(1024 / 4));
    const batchWarmFrames = Math.max(0, warmFrames - 1 - settleWarmFrames);
    const batchSteps = batchWarmFrames * 4;
    const windowFrames = Math.ceil(8 / 4);
    const expectedFrameSteps = 1 + settleWarmFrames + windowFrames;
    expect(windows).toHaveLength(1);
    expect(fake.flushDiagnostics).toHaveBeenCalledTimes(expectedFrameSteps);
    expect(fake.stepCalls.filter((n) => n === 4)).toHaveLength(expectedFrameSteps);
    expect(fake.stepCalls.filter((n) => n !== 4)).toEqual([100, batchSteps - 100]);
    expect(fake.stepCalls.reduce((sum, n) => sum + n, 0)).toBe(1200 + 8);
    expect(batchSteps).toBe(172);
    expect(fake.onSubmittedWorkDone).toHaveBeenCalledTimes(
      Math.ceil(batchSteps / 100),
    );
  });

  it('never batches active-AC warmup frames', async () => {
    const preset = getExperimentById('f4-capacitor')!;
    const session = new SimulationSession(preset.id);
    session.stepsPerFrame = 4;
    const fake = createFakeGpuEngine();
    const controller = new SimulationController({
      session,
      createGpuEngine: () => fake.engine,
    });
    await controller.rebuildEngines();
    fake.step.mockClear();
    fake.flushDiagnostics.mockClear();

    await replayLessonSteps(controller, {
      lastStep: 3,
      warm: 1100,
      window: 8,
      dwell: 0,
    });

    const frames = Math.ceil(1100 / 4) + Math.ceil(8 / 4);
    expect(fake.flushDiagnostics).toHaveBeenCalledTimes(frames);
    expect(fake.stepCalls).toHaveLength(frames);
    expect(fake.stepCalls.every((n) => n === 4)).toBe(true);
  });

  it('never batches warmup when wantPump is true', async () => {
    const preset = getExperimentById('f1-wide-vs-narrow')!;
    const session = new SimulationSession(preset.id);
    session.stepsPerFrame = 4;
    const fake = createFakeGpuEngine();
    const controller = new SimulationController({
      session,
      createGpuEngine: () => fake.engine,
    });
    await controller.rebuildEngines();
    fake.step.mockClear();
    fake.flushDiagnostics.mockClear();

    await replayLessonSteps(controller, {
      lastStep: 0,
      warm: 1100,
      window: 8,
      edges: true,
    });

    const frames = Math.ceil(1100 / 4) + Math.ceil(8 / 4);
    expect(fake.flushDiagnostics).toHaveBeenCalledTimes(frames);
    expect(fake.stepCalls).toHaveLength(frames);
    expect(fake.stepCalls.every((n) => n === 4)).toBe(true);
  });

  it('computes edges (with null for zero interior count) and pumpSeries when --edges is passed, and mirrors Switch conductor rules', async () => {
    expect(isConductorMaterialCode(MaterialCode.Switch, false)).toBe(true);
    expect(isConductorMaterialCode(MaterialCode.Switch, true)).toBe(false);
    expect(isConductorMaterialCode(MaterialCode.Metal, false)).toBe(true);
    expect(isSemiconductorMaterialCode(MaterialCode.Silicon)).toBe(true);
    expect(isSemiconductorMaterialCode(MaterialCode.Insulator)).toBe(false);

    let snapCall = 0;
    const capReport = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f4-capacitor',
        '--step', '0',
        '--edges',
        '--warm', '8',
        '--window', '12',
      ]),
      {
        createGpuEngine: () =>
          createFakeGpuEngine({
            readSnapshotImpl: async () => {
              snapCall++;
              return {
                electrons: {
                  x: new Float32Array([6.5, 8.5, 16.5]),
                  y: new Float32Array([21.5, 21.5, 31.5]),
                  vx: new Float32Array(3),
                  vy: new Float32Array(3),
                  oldX: new Float32Array(3),
                  oldY: new Float32Array(3),
                  bound: new Uint32Array([0, 0, 0]),
                  slot: new Int32Array([-1, -1, -1]),
                },
                nuclei: {
                  x: new Float32Array(0),
                  y: new Float32Array(0),
                  vx: new Float32Array(0),
                  vy: new Float32Array(0),
                  siteX: new Float32Array(0),
                  siteY: new Float32Array(0),
                  oldX: new Float32Array(0),
                  oldY: new Float32Array(0),
                  charge: new Float32Array(0),
                  mass: new Float32Array(0),
                  siteIndex: new Uint32Array(0),
                  contactShielded: new Uint32Array(0),
                  spots: new Int32Array(0),
                },
                slotOccupant: new Int32Array(0),
                ex: new Float32Array(0),
                ey: new Float32Array(0),
                bz: new Float32Array(0),
                jx: new Float32Array(0),
                jy: new Float32Array(0),
                rho: new Float32Array(0),
                phi: new Float32Array(0),
                stepState: {
                  step: snapCall * 20,
                  transfers: snapCall === 1 ? 10 : 14,
                  lastTransferStep: 0,
                  hasSmoothed: 1,
                  smoothedVoltage: 4,
                  lastVMeas: 4,
                },
                counters: new Int32Array(0),
              };
            },
          }).engine,
      },
    );
    expect(capReport.options.edges).toBe(true);
    expect(capReport.edges).toBeDefined();
    expect(capReport.edges!.wireInterior).toBe(0);
    expect(capReport.edges!.wireRatio).toBeNull();
    expect(capReport.pumpSeries).toEqual([
      {
        step: 20,
        transfers: 4,
        minusFill: expect.any(Number),
        plusFill: expect.any(Number),
      },
    ]);
    expect(formatMeasureReport(capReport)).toContain('wireRatio=n/a');
  });
});

describe('stringifyWithNonFinite and parseWithNonFinite', () => {
  it('round-trips NaN, Infinity, -Infinity, and -0 field-by-field alongside finite numbers and nested structures', () => {
    const input = {
      scalarNaN: Number.NaN,
      posInf: Number.POSITIVE_INFINITY,
      negInf: Number.NEGATIVE_INFINITY,
      negZero: -0,
      posZero: 0,
      finite: 42.5,
      arr: [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -0, 1],
      nested: {
        channels: {
          I: {
            gpuRawSeedMeans: [Number.NaN, -1.25, Number.POSITIVE_INFINITY],
            gpuMean: Number.NaN,
          },
        },
      },
    };
    const wire = stringifyWithNonFinite(input);
    expect(wire).toContain('{"$num":"NaN"}');
    expect(wire).toContain('{"$num":"Infinity"}');
    expect(wire).toContain('{"$num":"-Infinity"}');
    expect(wire).toContain('{"$num":"-0"}');

    const revived = parseWithNonFinite<typeof input>(wire);
    expect(Number.isNaN(revived.scalarNaN)).toBe(true);
    expect(revived.posInf).toBe(Number.POSITIVE_INFINITY);
    expect(revived.negInf).toBe(Number.NEGATIVE_INFINITY);
    expect(Object.is(revived.negZero, -0)).toBe(true);
    expect(Object.is(revived.posZero, +0)).toBe(true);
    expect(revived.finite).toBe(42.5);
    expect(Number.isNaN(revived.arr[0]!)).toBe(true);
    expect(revived.arr[1]).toBe(Number.POSITIVE_INFINITY);
    expect(revived.arr[2]).toBe(Number.NEGATIVE_INFINITY);
    expect(Object.is(revived.arr[3], -0)).toBe(true);
    expect(revived.arr[4]).toBe(1);
    expect(Number.isNaN(revived.nested.channels.I.gpuRawSeedMeans[0]!)).toBe(true);
    expect(revived.nested.channels.I.gpuRawSeedMeans[1]).toBe(-1.25);
    expect(revived.nested.channels.I.gpuRawSeedMeans[2]).toBe(Number.POSITIVE_INFINITY);
    expect(Number.isNaN(revived.nested.channels.I.gpuMean)).toBe(true);
  });
});

describe('browser bundle safety for measure-core and lessonContractsCollect', () => {
  it('bundles scripts/measure-core.ts and tests/long/helpers/lessonContractsCollect.ts with esbuild (platform: browser) with zero node:/fs/path/webgpu/vitest imports', async () => {
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const forbiddenImports: string[] = [];
    const forbiddenPattern = /^(?:node:|fs$|path$|webgpu$|vitest$)/;

    for (const relEntry of ['scripts/measure-core.ts', 'tests/long/helpers/lessonContractsCollect.ts']) {
      const res = await esbuild.build({
        entryPoints: [path.join(repoRoot, relEntry)],
        bundle: true,
        platform: 'browser',
        format: 'iife',
        target: 'es2022',
        write: false,
        metafile: true,
        logLevel: 'silent',
        plugins: [
          {
            name: 'forbid-node-and-test-imports',
            setup(build) {
              build.onResolve({ filter: /.*/ }, (args) => {
                if (forbiddenPattern.test(args.path) || args.path.includes('tests/gpu/helpers/device')) {
                  forbiddenImports.push(`${relEntry} -> ${args.path}`);
                  return { path: args.path, external: true };
                }
                return null;
              });
            },
          },
        ],
      });
      expect(res.outputFiles?.length).toBe(1);
      const code = res.outputFiles![0]!.text;
      expect(code.length).toBeGreaterThan(1000);
      expect(code).not.toMatch(/\bnode:(?:fs|path|child_process|url|process)\b/);
    }
    expect(forbiddenImports).toEqual([]);
  });
});

describe('runInChromeTab CDP runner', () => {
  it('opens /json/version tab, polls WebGPU readiness, injects without awaiting, streams console, revives non-finite JSON, and closes tab in finally', async () => {
    const events: string[] = [];
    const consoleLines: string[] = [];
    let listener: CdpEventListener | null = null;
    let readyCalls = 0;
    let statusCalls = 0;

    const fakeTransport: VisualCheckTransport = {
      async httpRequest(method, url) {
        events.push(`http:${method}:${url}`);
        if (method === 'PUT') {
          return {
            status: 200,
            text: '',
            json: {
              id: 'tab-42',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/tab-42',
            },
          };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        events.push(`ws:connect:${wsUrl}`);
        return {
          onEvent(cb) {
            listener = cb;
          },
          async send(method, params) {
            if (method === 'Runtime.enable') {
              events.push('cdp:Runtime.enable');
              return {};
            }
            if (method === 'Runtime.evaluate') {
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                readyCalls++;
                events.push(`cdp:ready:${readyCalls}`);
                return { result: { value: readyCalls >= 2 } };
              }
              if (expr === '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()') {
                events.push(`cdp:inject:awaitPromise=${String(params?.awaitPromise)}`);
                listener?.('Runtime.consoleAPICalled', {
                  type: 'info',
                  args: [{ value: 'step 1 done' }],
                });
                return { result: { value: undefined } };
              }
              if (expr.includes('globalThis.__ecBrowserRun ?')) {
                statusCalls++;
                events.push(`cdp:poll:${statusCalls}`);
                return {
                  result: {
                    value: statusCalls >= 2 ? { status: 'done' } : { status: 'running' },
                  },
                };
              }
              if (expr === 'globalThis.__ecBrowserRun.json') {
                events.push('cdp:fetch-json');
                return {
                  result: {
                    value: stringifyWithNonFinite({
                      adapterInfo: { vendor: 'nvidia', architecture: 'ampere', description: '' },
                      missingChannel: Number.NaN,
                    }),
                  },
                };
              }
            }
            return {};
          },
          async close() {
            events.push('ws:close');
          },
        };
      },
      async sleep() {},
      now: (() => {
        let t = 0;
        return () => (t += 10);
      })(),
    };

    const out = await runInChromeTab<{
      adapterInfo: { vendor: string; architecture: string; description: string };
      missingChannel: number;
    }>(
      'http://127.0.0.1:9333',
      '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()',
      {
        transport: fakeTransport,
        onConsole: (line) => consoleLines.push(line),
      },
    );

    expect(out.adapterInfo.vendor).toBe('nvidia');
    expect(Number.isNaN(out.missingChannel)).toBe(true);
    expect(consoleLines).toEqual(['[chrome:info] step 1 done']);
    expect(events).toEqual([
      'http:PUT:http://127.0.0.1:9333/json/new?http%3A%2F%2F127.0.0.1%3A9333%2Fjson%2Fversion',
      'ws:connect:ws://127.0.0.1:9333/devtools/page/tab-42',
      'cdp:Runtime.enable',
      'cdp:ready:1',
      'cdp:ready:2',
      'cdp:inject:awaitPromise=false',
      'cdp:poll:1',
      'cdp:poll:2',
      'cdp:fetch-json',
      'ws:close',
      'http:GET:http://127.0.0.1:9333/json/close/tab-42',
    ]);
  });

  it('retries transient missing/destroyed execution-context readiness errors until ready', async () => {
    const events: string[] = [];
    let readyCalls = 0;

    const fakeTransport: VisualCheckTransport = {
      async httpRequest(method, url) {
        events.push(`http:${method}:${url}`);
        if (method === 'PUT') {
          return {
            status: 200,
            text: '',
            json: {
              id: 'tab-retry',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/tab-retry',
            },
          };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        events.push(`ws:connect:${wsUrl}`);
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.evaluate') {
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                readyCalls++;
                events.push(`cdp:ready:${readyCalls}`);
                if (readyCalls === 1) {
                  throw new Error(
                    'CDP Runtime.evaluate failed: Cannot find default execution context',
                  );
                }
                if (readyCalls === 2) {
                  throw new Error(
                    'CDP Runtime.evaluate failed: Execution context was destroyed.',
                  );
                }
                return { result: { value: true } };
              }
              if (expr.includes('__ecBrowserRun =')) {
                events.push('cdp:inject');
                return { result: { value: undefined } };
              }
              if (expr.includes('globalThis.__ecBrowserRun ?')) {
                events.push('cdp:poll');
                return { result: { value: { status: 'done' } } };
              }
              if (expr === 'globalThis.__ecBrowserRun.json') {
                events.push('cdp:fetch-json');
                return {
                  result: {
                    value: stringifyWithNonFinite({ ok: true, missing: Number.NaN }),
                  },
                };
              }
            }
            return {};
          },
          async close() {
            events.push('ws:close');
          },
        };
      },
      async sleep(ms) {
        events.push(`sleep:${ms}`);
      },
      now: (() => {
        let t = 0;
        return () => (t += 10);
      })(),
    };

    const out = await runInChromeTab<{ ok: boolean; missing: number }>(
      'http://127.0.0.1:9333',
      '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()',
      {
        transport: fakeTransport,
        readyPollMs: 25,
        readyTimeoutMs: 1_000,
        onConsole: () => {},
      },
    );

    expect(out.ok).toBe(true);
    expect(Number.isNaN(out.missing)).toBe(true);
    expect(readyCalls).toBe(3);
    expect(events).toEqual([
      'http:PUT:http://127.0.0.1:9333/json/new?http%3A%2F%2F127.0.0.1%3A9333%2Fjson%2Fversion',
      'ws:connect:ws://127.0.0.1:9333/devtools/page/tab-retry',
      'cdp:ready:1',
      'sleep:25',
      'cdp:ready:2',
      'sleep:25',
      'cdp:ready:3',
      'cdp:inject',
      'cdp:poll',
      'cdp:fetch-json',
      'ws:close',
      'http:GET:http://127.0.0.1:9333/json/close/tab-retry',
    ]);
  });

  it('times out cleanly and closes the tab when transient execution-context errors persist past readyTimeoutMs', async () => {
    const events: string[] = [];
    let readyCalls = 0;

    const fakeTransport: VisualCheckTransport = {
      async httpRequest(method, url) {
        events.push(`http:${method}:${url}`);
        if (method === 'PUT') {
          return {
            status: 200,
            text: '',
            json: {
              id: 'tab-timeout',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/tab-timeout',
            },
          };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        events.push(`ws:connect:${wsUrl}`);
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.evaluate') {
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                readyCalls++;
                events.push(`cdp:ready:${readyCalls}`);
                const message =
                  readyCalls % 2 === 1
                    ? 'CDP Runtime.evaluate failed: Cannot find default execution context'
                    : 'CDP Runtime.evaluate failed: Execution context was destroyed.';
                throw new Error(message);
              }
            }
            return {};
          },
          async close() {
            events.push('ws:close');
          },
        };
      },
      async sleep(ms) {
        events.push(`sleep:${ms}`);
      },
      now: (() => {
        let t = 0;
        return () => (t += 10);
      })(),
    };

    await expect(
      runInChromeTab(
        'http://127.0.0.1:9333',
        '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()',
        {
          transport: fakeTransport,
          readyPollMs: 15,
          readyTimeoutMs: 35,
          onConsole: () => {},
        },
      ),
    ).rejects.toThrow('Timed out after 35 ms waiting for document.readyState');

    expect(readyCalls).toBe(3);
    expect(events).toEqual([
      'http:PUT:http://127.0.0.1:9333/json/new?http%3A%2F%2F127.0.0.1%3A9333%2Fjson%2Fversion',
      'ws:connect:ws://127.0.0.1:9333/devtools/page/tab-timeout',
      'cdp:ready:1',
      'sleep:15',
      'cdp:ready:2',
      'sleep:15',
      'cdp:ready:3',
      'sleep:15',
      'ws:close',
      'http:GET:http://127.0.0.1:9333/json/close/tab-timeout',
    ]);
  });

  it('rethrows non-transient readiness errors immediately and still closes the tab', async () => {
    const events: string[] = [];
    let readyCalls = 0;

    const fakeTransport: VisualCheckTransport = {
      async httpRequest(method, url) {
        events.push(`http:${method}:${url}`);
        if (method === 'PUT') {
          return {
            status: 200,
            text: '',
            json: {
              id: 'tab-fatal',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/tab-fatal',
            },
          };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        events.push(`ws:connect:${wsUrl}`);
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.evaluate') {
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                readyCalls++;
                events.push(`cdp:ready:${readyCalls}`);
                throw new Error('CDP Runtime.evaluate failed: Target closed');
              }
            }
            return {};
          },
          async close() {
            events.push('ws:close');
          },
        };
      },
      async sleep(ms) {
        events.push(`sleep:${ms}`);
      },
      now: (() => {
        let t = 0;
        return () => (t += 10);
      })(),
    };

    await expect(
      runInChromeTab(
        'http://127.0.0.1:9333',
        '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()',
        {
          transport: fakeTransport,
          readyPollMs: 15,
          readyTimeoutMs: 1_000,
          onConsole: () => {},
        },
      ),
    ).rejects.toThrow('Target closed');

    expect(readyCalls).toBe(1);
    expect(events).toEqual([
      'http:PUT:http://127.0.0.1:9333/json/new?http%3A%2F%2F127.0.0.1%3A9333%2Fjson%2Fversion',
      'ws:connect:ws://127.0.0.1:9333/devtools/page/tab-fatal',
      'cdp:ready:1',
      'ws:close',
      'http:GET:http://127.0.0.1:9333/json/close/tab-fatal',
    ]);
  });

  it('aborts runInChromeTab immediately before opening a tab if AbortSignal is pre-aborted', async () => {
    const controller = new AbortController();
    controller.abort(new Error('pre-aborted run'));
    let httpCalls = 0;

    const transport: VisualCheckTransport = {
      async httpRequest() {
        httpCalls++;
        return { status: 200, text: '{}' };
      },
      async connectWebSocket() {
        throw new Error('should not connect WebSocket');
      },
    };

    await expect(
      runInChromeTab('http://127.0.0.1:9333', 'globalThis.__ecBrowserRun = { status: "running" };', {
        transport,
        signal: controller.signal,
      }),
    ).rejects.toThrow('pre-aborted run');
    expect(httpCalls).toBe(0);
  });

  it('wakes abortableSleep mid-poll on AbortSignal and tears down the tab cleanly', async () => {
    const events: string[] = [];
    const controller = new AbortController();
    let resolveSleepEntered!: () => void;
    const sleepEntered = new Promise<void>((resolve) => {
      resolveSleepEntered = resolve;
    });

    const transport: VisualCheckTransport = {
      async httpRequest(method, url) {
        events.push(`http:${method}:${url}`);
        if (method === 'PUT') {
          return {
            status: 200,
            text: '',
            json: {
              id: 'tab-abort',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/tab-abort',
            },
          };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        events.push(`ws:connect:${wsUrl}`);
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.enable') {
              events.push('cdp:Runtime.enable');
              return {};
            }
            if (method === 'Runtime.evaluate') {
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                return { result: { value: true } };
              }
              if (expr.includes('__ecBrowserRun =')) {
                events.push('cdp:inject');
                return { result: { value: undefined } };
              }
              if (expr.includes('globalThis.__ecBrowserRun ?')) {
                events.push('cdp:poll');
                return { result: { value: { status: 'running' } } };
              }
            }
            return {};
          },
          async close() {
            events.push('ws:close');
          },
        };
      },
      async sleep(ms) {
        events.push(`sleep:${ms}`);
        resolveSleepEntered();
        return new Promise<void>(() => {
          // Intentionally never resolves; AbortSignal must wake abortableSleep immediately.
        });
      },
    };

    const runPromise = runInChromeTab(
      'http://127.0.0.1:9333',
      '(() => { globalThis.__ecBrowserRun = { status: "running" }; })()',
      {
        transport,
        statusPollMs: 50,
        signal: controller.signal,
      },
    );

    await sleepEntered;
    controller.abort(new Error('mid-poll abort'));

    await expect(runPromise).rejects.toThrow('mid-poll abort');
    expect(events).toEqual([
      'http:PUT:http://127.0.0.1:9333/json/new?http%3A%2F%2F127.0.0.1%3A9333%2Fjson%2Fversion',
      'ws:connect:ws://127.0.0.1:9333/devtools/page/tab-abort',
      'cdp:Runtime.enable',
      'cdp:inject',
      'cdp:poll',
      'sleep:50',
      'ws:close',
      'http:GET:http://127.0.0.1:9333/json/close/tab-abort',
    ]);
  });
});

describe('parseRtxWorkers', () => {
  it('defaults to DEFAULT_RTX_WORKERS when unset or blank and validates bounds 1..MAX_RTX_WORKERS', () => {
    expect(DEFAULT_RTX_WORKERS).toBe(8);
    expect(MAX_RTX_WORKERS).toBe(16);
    expect(DEFAULT_WORKER_POLL_MS).toBe(100);

    expect(parseRtxWorkers(undefined)).toBe(8);
    expect(parseRtxWorkers('')).toBe(8);
    expect(parseRtxWorkers('   ')).toBe(8);
    expect(parseRtxWorkers('1')).toBe(1);
    expect(parseRtxWorkers('8')).toBe(8);
    expect(parseRtxWorkers(String(MAX_RTX_WORKERS))).toBe(16);

    for (const invalid of ['0', '-1', '17', '3.5', 'abc', '8px']) {
      expect(() => parseRtxWorkers(invalid)).toThrow(/must be an integer between 1 and 16/);
    }
  });
});

function buildFakeContractJobResult(job: ContractJob): ContractJobResult {
  const windowSummary = (vgs: number) => ({
    vgs,
    warmSteps: 1_600,
    windowSteps: vgs === 7 ? 1_200 : 600,
    iDsProbe: vgs === 7 ? 0.2 : 0.01,
    iDsExact: vgs === 7 ? 0.2 : 0,
    iCh: vgs === 7 ? 0.2 : 0,
    chCrossDelta: 0,
    vChannel: 6.0,
    vGs: vgs,
    freeOx: 0,
    freedOx: 0,
    semiInOxOrGate: 0,
    iGate25125: 0,
    iGate269375: 0,
    pBodyHolesEnd: 8,
    channelFreeMean: vgs === 7 ? 1 : 0,
  });
  switch (job.kind) {
    case 'preset': {
      const planned = planPresetSteps(getExperimentById(job.presetId));
      return {
        jobIndex: job.jobIndex,
        kind: 'preset',
        windows: planned.map((plannedStep) => ({
          stepIndex: plannedStep.stepIndex,
          channels: plannedStep.probeLabels.map((label) => ({
            label,
            raw:
              label === 'I_silicon'
                ? job.seed === 2
                  ? -0
                  : 0.001 * job.seed
                : 0.002 * job.seed,
            hud:
              label === 'I_silicon'
                ? job.seed === 3
                  ? Number.NaN
                  : 0.001 * job.seed
                : 0.002 * job.seed,
          })),
        })),
      };
    }
    case 'sandboxSmoke':
      return {
        jobIndex: job.jobIndex,
        kind: 'sandboxSmoke',
        sandboxSmokeFinite: true,
      };
    case 'inductorTransient':
      return {
        jobIndex: job.jobIndex,
        kind: 'inductorTransient',
        steadyClosedI: 0.1 * job.seed,
        steadyClosedVSwitch: 0.01 * job.seed,
        openTailI: 0.001 * job.seed,
        phiClosed: 2.0 * job.seed,
        phiOpen: 0.1 * job.seed,
        maxOpenVSwitch: 2.0 * job.seed,
        maxKickVCoil: 3.0 * job.seed,
        minSignedVCoil: -1.0 * job.seed,
      };
    case 'psuWave':
      return {
        jobIndex: job.jobIndex,
        kind: 'psuWave',
        summary: {
          seed: job.seed,
          sampleCount: 10,
          overallMu: 1.0,
          overallFano: 0.5,
          maxBlockFano: 0.5,
          minBlockMu: 1.0,
          blocks: [],
        },
      };
    case 'zeroBias':
      return {
        jobIndex: job.jobIndex,
        kind: 'zeroBias',
        meanI: 0.0001 * job.seed,
      };
    case 'l03NeckScaling':
      return {
        jobIndex: job.jobIndex,
        kind: 'l03NeckScaling',
        iNarrow: 1.0 + 0.1 * job.seed,
        iWide: 1.6 + 0.1 * job.seed,
        dVNarrow: 1.0,
        dVWide: 0.9,
        gRatio: 1.7 + 0.02 * job.seed,
        iRatio: 1.3 + 0.01 * job.seed,
      };
    case 'l04DcStep1':
      return {
        jobIndex: job.jobIndex,
        kind: 'l04DcStep1',
        iInExact: 0.001 * job.seed,
        condCrossPerStep: 0.0001 * job.seed,
        sagPct: 1.0 + job.seed,
        freedSlots: 0,
      };
    case 'l04DcMatrix':
      return {
        jobIndex: job.jobIndex,
        kind: 'l04DcMatrix',
        conditionIndex: job.conditionIndex,
        iInExact: 0.001 * job.seed + job.conditionIndex * 0.0001,
        condCrossPerStep: 0.0001 * job.seed,
        sagPct: 1.0 + job.seed,
        freedSlots: 0,
      };
    case 'l04AcStep3':
      return {
        jobIndex: job.jobIndex,
        kind: 'l04AcStep3',
        iAcRms: 0.5 + 0.01 * job.seed,
        iAcFundAmp: 0.6 + 0.01 * job.seed,
        vCapFundAmp: 2.0 + 0.02 * job.seed,
        vCapMaxAbs: 3.0 + 0.01 * job.seed,
        freedSlots: 0,
      };
    case 'tier1ZeroBiasEquilibrium':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1ZeroBiasEquilibrium',
        sceneId: job.sceneId,
        meanI: 0.001,
        maxEnergyRelDrift: 0.001,
      };
    case 'tier1BilateralOhmic':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BilateralOhmic',
        species: job.species,
        iPlus4: 1.0,
        iMinus4: -1.0,
        iZero: 0.0,
      };
    case 'l07ExtrinsicDoping':
      return {
        jobIndex: job.jobIndex,
        kind: 'l07ExtrinsicDoping',
        iNCold: 0.001,
        rhoNCold: 0,
        rhoPCold: 0,
        iN: 1,
        iP: 0.8,
        iInt: 0.01,
        rhoNHot: 0,
        rhoPHot: 0,
        rhoNormNCold: 1,
        rhoNormPCold: 1,
        rhoNormNHot: 1,
        rhoNormPHot: 1,
        eNormNCold: 1,
        eNormPCold: 1,
        eNormNHot: 1,
        eNormPHot: 1,
      };
    case 'l08SteadyDc':
      return {
        jobIndex: job.jobIndex,
        kind: 'l08SteadyDc',
        iFwd: 1,
        iRev: 0.001,
        fwdFreeInVacuum: 0,
        revFreeInVacuum: 0,
        fwdNetCrossings: 100,
        revNetCrossings: -2,
      };
    case 'f3EnergyThroughField':
      return {
        jobIndex: job.jobIndex,
        kind: 'f3EnergyThroughField',
        bridgeShare: 0.01,
        intPoynting: 1,
        intBath: 1,
        balanceError: 0.1,
      };
    case 'l02PoyntingSmoothness':
      return {
        jobIndex: job.jobIndex,
        kind: 'l02PoyntingSmoothness',
        meanS: 0.1,
        cv: 0.1,
        maxOverMean: 1.2,
      };
    case 'l07StoryboardGauss':
      return {
        jobIndex: job.jobIndex,
        kind: 'l07StoryboardGauss',
        morphGaussDiffs: [0.0001, 0.0001],
        stepEndGauss: [0.01, 0.01, 0.01, 0.01],
        barRhoNorms: [1, 1, 1, 1],
        barENorms: [1, 1, 1, 1],
        rhoN: 0.01,
        rhoP: 0.02,
        rhoSamples: 30,
        nRhoNorm: 1,
        pRhoNorm: 1,
        eNorm: 1,
      };
    case 'l12StoryboardContract':
      return {
        jobIndex: job.jobIndex,
        kind: 'l12StoryboardContract',
        stepsRun: 1920,
        vInDc: 8,
        vOutDc: 7.5,
        ampInAc: 8,
        ampOutAc: 1,
        gainAc: 0.125,
        insTotalSlots: 96,
        insFreedSlots: 0,
        syncOk: true,
      };
    case 'l13StoryboardContract':
      return {
        jobIndex: job.jobIndex,
        kind: 'l13StoryboardContract',
        stepsRun: 2200,
        vInDc: 8,
        vOutDc: 0.05,
        minVOutEdge: -2,
        ampInAc: 8,
        ampOutAc: 5,
        gainAc: 0.625,
        insTotalSlots: 140,
        insFreedSlots: 0,
        syncOk: true,
      };
    case 'tier1BondsV14':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BondsV14',
        geometry: job.geometry,
        seed: job.seed,
        energy0: 100,
        maxDrift: 0.01,
        maxMomentumDrift: 1e-5,
        maxCharge: 1e-5,
        oxideFreeCount: 0,
        madmMeanI: job.geometry === 'MADM' && job.seed === 1 ? 0.001 : null,
      };
    case 'tier1BondsF4':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BondsF4',
        insulatorQ: 2,
        vacuumQ: 1,
        ratio: 2,
      };
    case 'tier1BondsF7':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1BondsF7',
        meanFree: [1, 2, 3, 4, 5],
        slope: -1.5,
        r2: 0.99,
        niAt025: 0.01,
      };
    case 'tier1RelationsF1':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1RelationsF1',
        i2V: 0.5,
        i4V: 1.0,
        iH6: 1.0,
      };
    case 'tier1RelationsF2':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1RelationsF2',
        noiseSd: 0.01,
        peakFarVx: 1,
        endMeanDrift: 0.1,
        tFar: 1,
        maxTFar: 5,
        dispAtTFar: 0.5,
      };
    case 'tier1RelationsF3':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1RelationsF3',
        bridgeShare: 0.01,
        intPoynting: 1,
        intBath: 1,
        balanceError: 0.1,
      };
    case 'sessionF2Polarity20V':
      return {
        jobIndex: job.jobIndex,
        kind: 'sessionF2Polarity20V',
        xferDelta: 30,
        exLeftMean: 0.1,
        exRightMean: 0.1,
        free1: 70,
        free2: 70,
      };
    case 'tier1ConservationF63':
      return {
        jobIndex: job.jobIndex,
        kind: 'tier1ConservationF63',
        uf0: 1,
        coarseSlope: 0.001,
        coarseMax100: 0.01,
        fineSlope: 0.0001,
      };
    case 'l10Mosfet':
      return {
        jobIndex: job.jobIndex,
        kind: 'l10Mosfet',
        iDsOff: 0.01,
        iDsOn: 0.04,
        freeOx: 0,
        freedOx: 0,
        semiInOxOrGate: 0,
        netOxRate: 0,
      };
    case 'metalTempSweep':
      return {
        jobIndex: job.jobIndex,
        kind: 'metalTempSweep',
        iCold: 1,
        iHot: 1.4,
        meanFreeCold: 10,
        meanFreeHot: 10,
      };
    case 'rcAc':
      return {
        jobIndex: job.jobIndex,
        kind: 'rcAc',
        scene: job.scene,
        frequency: job.frequency,
        gain: job.frequency <= 0.01 ? 0.8 : 0.15,
        ampIn: 4.0,
        ampOut: 3.2,
        vppFundIn: 8.0,
        vppFundOut: 6.4,
        vppRawIn: 8.2,
        vppRawOut: 6.6,
        gaugeRelDiff: job.scene === 'f10-rc-lowpass' && job.frequency <= 0.01 ? 0.02 : null,
      };
    case 'rcDc':
      return {
        jobIndex: job.jobIndex,
        kind: 'rcDc',
        scene: job.scene,
        tau63: job.seed * 0.5 + 1,
        fc: 0.01,
        vCapFinal: 8.0,
        vOutDc: job.scene === 'f11-rc-highpass' ? 0.05 : 7.9,
        iInExact: 0.0001 * job.seed,
        condCrossPerStep: 0,
        sagPct: 0.5,
        freedSlots: 0,
      };
    case 'mosfet70x40Steady':
      return {
        jobIndex: job.jobIndex,
        kind: 'mosfet70x40Steady',
        off: windowSummary(0.0),
        on: windowSummary(7.0),
      };
    case 'mosfet70x40Sequential':
      return {
        jobIndex: job.jobIndex,
        kind: 'mosfet70x40Sequential',
        steps: [0.0, 2.0, 7.0, 7.0].map(windowSummary),
      };
  }
}

describe('runChromeLessonContracts persistent worker pool', () => {
  it('reuses persistent worker tabs, dispatches in LPT order, handles out-of-order results and non-finite values, and cleans up every tab', async () => {
    const collectOpts = {
      presetIds: ['f7-silicon-temperature'],
      seeds: [1, 2, 3],
      warm: 2,
      window: 4,
      includeSiliconSweep: true,
      includeSandboxSmoke: true,
      includeInductorTransient: false,
      includeEdgeDensity: false,
      includePsuWaveContract: false,
      includeZeroBiasContract: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
      adapterInfo: {
        vendor: 'nvidia-fallback',
        architecture: 'ampere-fallback',
        description: 'RTX Fallback Info',
      },
    };
    const lptJobs = orderJobsLongestFirst(planContractJobs(collectOpts));
    expect(lptJobs.length).toBe(4);

    let tabCounter = 0;
    const openedTabs: string[] = [];
    const closedTabs: string[] = [];
    const disposedTabs: string[] = [];
    const wsClosedTabs: string[] = [];
    const startJobOrder: number[] = [];
    const injectedBundles: string[] = [];
    const consoleLines: string[] = [];

    interface TabSimState {
      workerIndex: number;
      initPolls: number;
      jobPollsRemaining: number;
      currentJob: ContractJob | null;
      running: boolean;
      result: ContractJobResult | null;
    }
    const tabStates = new Map<string, TabSimState>();

    const transport: VisualCheckTransport = {
      async httpRequest(method, url) {
        if (method === 'PUT' && url.includes('/json/new?')) {
          const workerIndex = tabCounter++;
          const tabId = `worker-tab-${workerIndex}`;
          openedTabs.push(tabId);
          tabStates.set(tabId, {
            workerIndex,
            initPolls: 0,
            jobPollsRemaining: 0,
            currentJob: null,
            running: false,
            result: null,
          });
          return {
            status: 200,
            text: '',
            json: {
              id: tabId,
              webSocketDebuggerUrl: `ws://127.0.0.1:9333/devtools/page/${tabId}`,
            },
          };
        }
        const closePrefix = '/json/close/';
        const closeIdx = url.indexOf(closePrefix);
        if (method === 'GET' && closeIdx !== -1) {
          closedTabs.push(url.slice(closeIdx + closePrefix.length));
          return { status: 200, text: 'OK' };
        }
        throw new Error(`Unexpected HTTP call: ${method} ${url}`);
      },
      async connectWebSocket(wsUrl) {
        const tabId = wsUrl.split('/').pop()!;
        const state = tabStates.get(tabId)!;
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.enable') return {};
            if (method !== 'Runtime.evaluate') return {};
            const expr = String(params?.expression ?? '');
            if (expr.includes('document.readyState === "complete"')) {
              return { result: { value: true } };
            }
            if (expr.includes('globalThis.__ecWorker =')) {
              injectedBundles.push(expr);
              return { result: { value: undefined } };
            }
            if (expr === 'globalThis.__ecWorker ? globalThis.__ecWorker.initState : null') {
              state.initPolls++;
              if (state.initPolls === 1) {
                return { result: { value: { status: 'initializing' } } };
              }
              return {
                result: {
                  value: {
                    status: 'ready',
                    adapter: `NVIDIA GeForce RTX 3070 [w${state.workerIndex}]`,
                    adapterInfo: {
                      vendor: 'nvidia',
                      architecture: `ampere-w${state.workerIndex}`,
                      description: `Fake RTX [w${state.workerIndex}]`,
                    },
                  },
                },
              };
            }
            if (expr.startsWith('globalThis.__ecWorker.startJob(')) {
              const jsonLiteral = expr.slice(
                'globalThis.__ecWorker.startJob('.length,
                expr.length - 1,
              );
              const jobJson = JSON.parse(jsonLiteral) as string;
              const job = parseWithNonFinite<ContractJob>(jobJson);
              startJobOrder.push(job.jobIndex);
              state.currentJob = job;
              state.running = true;
              // Deliberately make earlier workers slower than later workers so completions arrive out of order.
              state.jobPollsRemaining = 4 - state.workerIndex;
              state.result = buildFakeContractJobResult(job);
              return { result: { value: undefined } };
            }
            if (expr === 'globalThis.__ecWorker.poll()') {
              if (!state.running) {
                return { result: { value: { status: 'idle' } } };
              }
              state.jobPollsRemaining--;
              if (state.jobPollsRemaining > 0) {
                return { result: { value: { status: 'running' } } };
              }
              state.running = false;
              return { result: { value: { status: 'done' } } };
            }
            if (expr === 'globalThis.__ecWorker.takeJson()') {
              const payload = stringifyWithNonFinite(state.result);
              state.result = null;
              state.currentJob = null;
              return { result: { value: payload } };
            }
            if (expr === 'globalThis.__ecWorker?.dispose?.()') {
              disposedTabs.push(tabId);
              return { result: { value: undefined } };
            }
            throw new Error(`Unexpected evaluate expression: ${expr.slice(0, 80)}`);
          },
          async close() {
            wsClosedTabs.push(tabId);
          },
        };
      },
      async sleep() {},
      now: (() => {
        let t = 0;
        return () => (t += 10);
      })(),
    };

    const artifact = await runChromeLessonContracts(
      'http://127.0.0.1:9333',
      collectOpts,
      {
        transport,
        statusPollMs: 5,
        onConsole: (line) => consoleLines.push(line),
      },
      { workers: 4 },
    );

    expect(openedTabs).toHaveLength(4);
    expect(closedTabs.sort()).toEqual([...openedTabs].sort());
    expect(disposedTabs.sort()).toEqual([...openedTabs].sort());
    expect(wsClosedTabs.sort()).toEqual([...openedTabs].sort());

    // Initial 4 dispatches match LPT order (longest jobs first), and total jobs equal lptJobs.length.
    expect(startJobOrder).toHaveLength(lptJobs.length);
    expect(startJobOrder.slice(0, 4)).toEqual(lptJobs.slice(0, 4).map((j) => j.jobIndex));

    // Adapter metadata and collectOpts.adapterInfo fallback propagation.
    expect(injectedBundles).toHaveLength(4);
    for (const bundle of injectedBundles) {
      expect(bundle).toContain('ampere-fallback');
      expect(bundle).toContain('RTX Fallback Info');
    }
    expect(artifact.adapter).toBe('NVIDIA GeForce RTX 3070 [w0]');
    expect(artifact.adapterInfo).toEqual({
      vendor: 'nvidia',
      architecture: 'ampere-w0',
      description: 'Fake RTX [w0]',
    });

    // Non-finite NaN and negative zero (-0) preserved cleanly through __ecWorker JSON transfer.
    expect(artifact.sandboxSmokeFinite).toBe(true);
    const iSilicon = artifact.steps[0]?.channels.I_silicon;
    expect(iSilicon).toBeDefined();
    expect(Object.is(iSilicon!.gpuRawSeedMeans[1], -0)).toBe(true);
    expect(Number.isNaN(iSilicon!.gpuHudSeedMeans[2])).toBe(true);
    expect(Number.isNaN(iSilicon!.gpuHudMean)).toBe(true);

    // Telemetry includes per-job elapsedMs and pool summary.
    expect(consoleLines.filter((l) => l.startsWith('[rtx-pool:job] '))).toHaveLength(
      lptJobs.length,
    );
    expect(consoleLines.some((l) => l.includes('[rtx-pool] workers=4'))).toBe(true);
  });

  it('uses single-tab execution when workers=1 or only 1 job is planned and propagates adapterInfo fallback', async () => {
    for (const scenario of [
      {
        label: 'workers=1',
        collectOpts: {
          presetIds: ['f7-silicon-temperature'],
          seeds: [1, 2],
          warm: 2,
          window: 4,
          includeSiliconSweep: true,
          includeSandboxSmoke: false,
          includeInductorTransient: false,
          includeEdgeDensity: false,
          includePsuWaveContract: false,
          includeZeroBiasContract: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
          adapterInfo: { vendor: 'nvidia', architecture: 'single-fallback' },
        },
        workers: 1,
      },
      {
        label: 'single-job-with-workers=4',
        collectOpts: {
          presetIds: ['f7-silicon-temperature'],
          seeds: [1],
          warm: 2,
          window: 4,
          includeSiliconSweep: false,
          includeSandboxSmoke: false,
          includeInductorTransient: false,
          includeEdgeDensity: false,
          includePsuWaveContract: false,
          includeZeroBiasContract: false,
      includeTier1ZeroBiasEquilibrium: false,
      includeTier1BilateralOhmic: false,
      includeL07ExtrinsicDoping: false,
      includeL08SteadyDc: false,
      includeL10Mosfet: false,
      includeMetalTempSweep: false,
          adapterInfo: { vendor: 'nvidia', architecture: 'single-job-fallback' },
        },
        workers: 4,
      },
    ]) {
      let tabsOpened = 0;
      let sawWorkerGlobal = false;
      const injectedBundles: string[] = [];

      const jobs = planContractJobs(scenario.collectOpts);
      expect(jobs.length > 0).toBe(true);

      const transport: VisualCheckTransport = {
        async httpRequest(method, url) {
          if (method === 'PUT' && url.includes('/json/new?')) {
            tabsOpened++;
            return {
              status: 200,
              text: '',
              json: {
                id: `single-tab-${tabsOpened}`,
                webSocketDebuggerUrl: `ws://127.0.0.1:9333/devtools/page/single-tab-${tabsOpened}`,
              },
            };
          }
          if (method === 'GET' && url.includes('/json/close/')) {
            return { status: 200, text: 'OK' };
          }
          throw new Error(`Unexpected HTTP call in ${scenario.label}: ${method} ${url}`);
        },
        async connectWebSocket() {
          return {
            onEvent() {},
            async send(method, params) {
              if (method === 'Runtime.enable') return {};
              if (method !== 'Runtime.evaluate') return {};
              const expr = String(params?.expression ?? '');
              if (expr.includes('__ecWorker')) sawWorkerGlobal = true;
              if (expr.includes('document.readyState === "complete"')) {
                return { result: { value: true } };
              }
              if (expr.includes('globalThis.__ecBrowserRun ?')) {
                return { result: { value: { status: 'done' } } };
              }
              if (expr === 'globalThis.__ecBrowserRun.json') {
                return {
                  result: {
                    value: stringifyWithNonFinite({
                      generatedAt: new Date(0).toISOString(),
                      adapter: 'Single Adapter',
                      adapterInfo: {
                        vendor: 'nvidia',
                        architecture: scenario.collectOpts.adapterInfo?.architecture ?? 'ampere',
                        description: 'Single RTX',
                      },
                      seeds: scenario.collectOpts.seeds,
                      warmSteps: 2,
                      windowSteps: 4,
                      sandboxSmokeFinite: false,
                      steps: [],
                      siliconTempSweep: null,
                      inductorTransient: null,
                      psuWaveContract: null,
                      zeroBiasContract: null,
                    }),
                  },
                };
              }
              injectedBundles.push(expr);
              return { result: { value: undefined } };
            },
            async close() {},
          };
        },
        async sleep() {},
      };

      const artifact = await runChromeLessonContracts(
        'http://127.0.0.1:9333',
        scenario.collectOpts,
        { transport, statusPollMs: 5, onConsole: () => {} },
        { workers: scenario.workers },
      );

      expect(tabsOpened, scenario.label).toBe(1);
      expect(sawWorkerGlobal, scenario.label).toBe(false);
      expect(injectedBundles[0]).toContain(scenario.collectOpts.adapterInfo!.architecture!);
      expect(artifact.adapterInfo.vendor).toBe('nvidia');
    }
  });

  it('rejects empty or mismatched adapter vendors and disposes every opened worker tab', async () => {
    for (const mode of ['empty-vendor', 'vendor-mismatch'] as const) {
      let tabCounter = 0;
      const openedTabs: string[] = [];
      const disposedTabs: string[] = [];
      const wsClosedTabs: string[] = [];
      const closedTabs: string[] = [];

      const transport: VisualCheckTransport = {
        async httpRequest(method, url) {
          if (method === 'PUT' && url.includes('/json/new?')) {
            const tabId = `vendor-tab-${tabCounter++}`;
            openedTabs.push(tabId);
            return {
              status: 200,
              text: '',
              json: {
                id: tabId,
                webSocketDebuggerUrl: `ws://127.0.0.1:9333/devtools/page/${tabId}`,
              },
            };
          }
          const closePrefix = '/json/close/';
          const closeIdx = url.indexOf(closePrefix);
          if (method === 'GET' && closeIdx !== -1) {
            closedTabs.push(url.slice(closeIdx + closePrefix.length));
            return { status: 200, text: 'OK' };
          }
          return { status: 200, text: 'OK' };
        },
        async connectWebSocket(wsUrl) {
          const tabId = wsUrl.split('/').pop()!;
          const idx = Number(tabId.split('-').pop()!);
          return {
            onEvent() {},
            async send(method, params) {
              if (method === 'Runtime.enable') return {};
              if (method !== 'Runtime.evaluate') return {};
              const expr = String(params?.expression ?? '');
              if (expr.includes('document.readyState === "complete"')) {
                return { result: { value: true } };
              }
              if (expr.includes('globalThis.__ecWorker =')) return { result: { value: undefined } };
              if (expr === 'globalThis.__ecWorker ? globalThis.__ecWorker.initState : null') {
                const vendor = mode === 'empty-vendor' ? '' : idx === 0 ? 'nvidia' : 'amd';
                return {
                  result: {
                    value: {
                      status: 'ready',
                      adapter: `GPU ${idx}`,
                      adapterInfo: { vendor, architecture: 'arch', description: 'desc' },
                    },
                  },
                };
              }
              if (expr === 'globalThis.__ecWorker?.dispose?.()') {
                disposedTabs.push(tabId);
                return { result: { value: undefined } };
              }
              return {};
            },
            async close() {
              wsClosedTabs.push(tabId);
            },
          };
        },
        async sleep() {},
      };

      const errPattern =
        mode === 'empty-vendor'
          ? /empty adapterInfo\.vendor/i
          : /mismatched adapterInfo\.vendor/i;

      await expect(
        runChromeLessonContracts(
          'http://127.0.0.1:9333',
          {
            presetIds: ['f7-silicon-temperature'],
            seeds: [1, 2, 3],
            warm: 2,
            window: 4,
            includeSiliconSweep: true,
          },
          { transport, statusPollMs: 5, onConsole: () => {} },
          { workers: 2 },
        ),
      ).rejects.toThrow(errPattern);

      expect(openedTabs).toHaveLength(2);
      expect(disposedTabs.sort()).toEqual([...openedTabs].sort());
      expect(wsClosedTabs.sort()).toEqual([...openedTabs].sort());
      expect(closedTabs.sort()).toEqual([...openedTabs].sort());
    }
  });

  it('aborts sibling workers blocked in never-resolving sleep on mid-job error and closes all opened tabs', async () => {
    let tabCounter = 0;
    const openedTabs: string[] = [];
    const disposedTabs: string[] = [];
    const wsClosedTabs: string[] = [];
    const closedTabs: string[] = [];
    let activeSleeps = 0;
    let resolveAllSiblingsSleeping!: () => void;
    const allSiblingsSleeping = new Promise<void>((resolve) => {
      resolveAllSiblingsSleeping = resolve;
    });

    const transport: VisualCheckTransport = {
      async httpRequest(method, url) {
        if (method === 'PUT' && url.includes('/json/new?')) {
          const tabId = `err-tab-${tabCounter++}`;
          openedTabs.push(tabId);
          return {
            status: 200,
            text: '',
            json: {
              id: tabId,
              webSocketDebuggerUrl: `ws://127.0.0.1:9333/devtools/page/${tabId}`,
            },
          };
        }
        const closePrefix = '/json/close/';
        const closeIdx = url.indexOf(closePrefix);
        if (method === 'GET' && closeIdx !== -1) {
          closedTabs.push(url.slice(closeIdx + closePrefix.length));
          return { status: 200, text: 'OK' };
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket(wsUrl) {
        const tabId = wsUrl.split('/').pop()!;
        const idx = Number(tabId.split('-').pop()!);
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.enable') return {};
            if (method !== 'Runtime.evaluate') return {};
            const expr = String(params?.expression ?? '');
            if (expr.includes('document.readyState === "complete"')) {
              return { result: { value: true } };
            }
            if (expr.includes('globalThis.__ecWorker =')) return { result: { value: undefined } };
            if (expr === 'globalThis.__ecWorker ? globalThis.__ecWorker.initState : null') {
              return {
                result: {
                  value: {
                    status: 'ready',
                    adapter: 'NVIDIA RTX 3070',
                    adapterInfo: { vendor: 'nvidia', architecture: 'ampere', description: 'RTX' },
                  },
                },
              };
            }
            if (expr.startsWith('globalThis.__ecWorker.startJob(')) {
              return { result: { value: undefined } };
            }
            if (expr === 'globalThis.__ecWorker.poll()') {
              if (idx === 1) {
                // Wait until sibling workers 0 and 2 are blocked in never-resolving sleep, then fail.
                await allSiblingsSleeping;
                return {
                  result: { value: { status: 'error', error: 'simulated WebGPU fault' } },
                };
              }
              return { result: { value: { status: 'running' } } };
            }
            if (expr === 'globalThis.__ecWorker?.dispose?.()') {
              disposedTabs.push(tabId);
              return { result: { value: undefined } };
            }
            return {};
          },
          async close() {
            wsClosedTabs.push(tabId);
          },
        };
      },
      async sleep() {
        activeSleeps++;
        if (activeSleeps >= 2) {
          resolveAllSiblingsSleeping();
        }
        return new Promise<void>(() => {
          // Never resolves unless abortableSleep cancels it cleanly.
        });
      },
    };

    await expect(
      runChromeLessonContracts(
        'http://127.0.0.1:9333',
        {
          presetIds: ['f7-silicon-temperature'],
          seeds: [1, 2, 3],
          warm: 2,
          window: 4,
          includeSiliconSweep: true,
        },
        { transport, statusPollMs: 25, onConsole: () => {} },
        { workers: 3 },
      ),
    ).rejects.toThrow('simulated WebGPU fault');

    expect(openedTabs).toHaveLength(3);
    expect(disposedTabs.sort()).toEqual([...openedTabs].sort());
    expect(wsClosedTabs.sort()).toEqual([...openedTabs].sort());
    expect(closedTabs.sort()).toEqual([...openedTabs].sort());
  });

  it('retries transient loopback ConnectTimeoutError on PUT /json/new and fails fast on non-transient HTTP errors', async () => {
    let putAttempts = 0;
    const closedTabs: string[] = [];
    const transientTransport: VisualCheckTransport = {
      async httpRequest(method, url) {
        if (method === 'PUT' && url.includes('/json/new?')) {
          putAttempts++;
          if (putAttempts <= 2) {
            const cause = Object.assign(new Error('Connect Timeout Error (127.0.0.1:9333)'), {
              code: 'UND_ERR_CONNECT_TIMEOUT',
            });
            const err = new TypeError('fetch failed') as TypeError & { cause?: unknown };
            err.cause = cause;
            throw err;
          }
          return {
            status: 200,
            text: '',
            json: {
              id: 'retry-tab-1',
              webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/retry-tab-1',
            },
          };
        }
        const closePrefix = '/json/close/';
        const closeIdx = url.indexOf(closePrefix);
        if (method === 'GET' && closeIdx !== -1) {
          closedTabs.push(url.slice(closeIdx + closePrefix.length));
        }
        return { status: 200, text: 'OK' };
      },
      async connectWebSocket() {
        return {
          onEvent() {},
          async send(method, params) {
            if (method === 'Runtime.enable') return {};
            const expr = String(params?.expression ?? '');
            if (expr.includes('document.readyState === "complete"')) return { result: { value: true } };
            if (expr.includes('globalThis.__ecBrowserRun ?')) {
              return { result: { value: { status: 'done' } } };
            }
            if (expr === 'globalThis.__ecBrowserRun.json') {
              return { result: { value: JSON.stringify({ ok: true }) } };
            }
            return { result: { value: undefined } };
          },
          async close() {},
        };
      },
      async sleep() {},
    };

    const result = await runInChromeTab<{ ok: boolean }>(
      'http://127.0.0.1:9333',
      'void 0;',
      { transport: transientTransport, readyPollMs: 1, statusPollMs: 1, onConsole: () => {} },
    );
    expect(result).toEqual({ ok: true });
    expect(putAttempts).toBe(3);
    expect(closedTabs).toEqual(['retry-tab-1']);

    let nonTransientAttempts = 0;
    const fatalTransport: VisualCheckTransport = {
      async httpRequest() {
        nonTransientAttempts++;
        throw new Error('CDP HTTP PUT http://127.0.0.1:9333/json/new failed (500): internal error');
      },
      async connectWebSocket() {
        throw new Error('should not connect');
      },
      async sleep() {},
    };
    await expect(
      runInChromeTab('http://127.0.0.1:9333', 'void 0;', {
        transport: fatalTransport,
        readyPollMs: 1,
        onConsole: () => {},
      }),
    ).rejects.toThrow(/failed \(500\)/);
    expect(nonTransientAttempts).toBe(1);
  });
});
