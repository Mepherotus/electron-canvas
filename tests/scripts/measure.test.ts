/**
 * @module tests/scripts/measure.test.ts — Unit and smoke tests for the `npm run measure` GPU-only CLI and `feasibility/run.ts` flag parser.
 * @scope Verifies `parseMeasureArgs` flag parsing and validation, `runAppMeasurement` and `replayLessonSteps` seed aggregation and storyboard replay via `createFakeGpuEngine`, and `feasibility/run.ts` `--lesson-world` parsing.
 * @anti-scope Does not assert physical magnitudes; lesson targets live in `tests/ui/lessons.test.ts` and `tests/sim/`.
 * @invariants
 * - THE measure CLI tests SHALL use tiny step counts (< 10 steps per phase) so the suite stays fast.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, expect, it } from 'vitest';
import {
  formatMeasureReport,
  parseMeasureArgs,
  replayLessonSteps,
  runAppMeasurement,
} from '../../scripts/measure.js';
import { parseArgs as parseFeasibilityArgs } from '../../feasibility/run.js';
import { LESSON_WORLD_OVERRIDES } from '../../feasibility/types.js';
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
    expect(o.step).toBe(1);
    expect(o.dwell).toBe(8);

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

  it('feasibility parseArgs applies LESSON_WORLD_OVERRIDES on --lesson-world and lets --set override it', () => {
    const opts = parseFeasibilityArgs(['--lesson-world', '--set', 'c=8']);
    expect(opts.overrides.dampedWall).toBe(LESSON_WORLD_OVERRIDES.dampedWall);
    expect(opts.overrides.fermiPressure).toBe(LESSON_WORLD_OVERRIDES.fermiPressure);
    expect(opts.overrides.c).toBe(8);
  });
});
