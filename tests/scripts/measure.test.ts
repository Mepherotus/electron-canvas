/**
 * @module tests/scripts/measure.test.ts — Unit and smoke tests for the `npm run measure` GPU-only CLI, browser runner, non-finite JSON encoding, and browser bundle safety.
 * @scope Verifies `parseMeasureArgs` flag parsing and validation (including `--backend dawn|chrome`), `runAppMeasurement` and `replayLessonSteps` seed aggregation and storyboard replay via `createFakeGpuEngine`, `stringifyWithNonFinite` / `parseWithNonFinite` round-trip encoding (`NaN`, `Infinity`, `-Infinity`, `-0`), `runInChromeTab` CDP orchestration, and esbuild browser-bundle verification of `scripts/measure-core.ts` and `tests/long/helpers/lessonContractsCollect.ts`.
 * @anti-scope Does not assert physical magnitudes; lesson targets live in `tests/ui/lessons.test.ts`, `tests/gpu/lessons-tier2.test.ts`, and `tests/long/lesson-contracts.test.ts`.
 * @invariants
 * - THE measure CLI tests SHALL use tiny step counts (< 10 steps per phase) so the suite stays fast.
 * - THE browser-bundle safety test SHALL fail if `scripts/measure-core.ts` or `tests/long/helpers/lessonContractsCollect.ts` imports `node:*`, `fs`, `path`, `webgpu`, or `vitest`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';
import type { CdpEventListener, VisualCheckTransport } from '../../scripts/cdp-visual-check.mjs';
import {
  formatMeasureReport,
  isConductorMaterialCode,
  isSemiconductorMaterialCode,
  parseMeasureArgs,
  parseWithNonFinite,
  replayLessonSteps,
  runAppMeasurement,
  runInChromeTab,
  stringifyWithNonFinite,
} from '../../scripts/measure.js';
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
      '--world', 'junctionBarriers=false,pumpRate=4',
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
    expect(o.world).toEqual({ junctionBarriers: false, pumpRate: 4 });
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
});
