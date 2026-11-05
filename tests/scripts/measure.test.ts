/**
 * @module tests/scripts/measure.test.ts — Unit and smoke tests for the `npm run measure` CLI and `feasibility/run.ts` flag parser.
 * @scope Verifies `parseMeasureArgs` flag parsing and validation, `runMeasurement` seed aggregation, `runAppMeasurement` and `replayLessonSteps` app-faithful measurement, and `feasibility/run.ts` `--lesson-world` parsing.
 * @anti-scope Does not assert physical magnitudes; lesson targets live in `tests/ui/lessons.test.ts` and `tests/sim/`.
 * @invariants
 * - THE measure CLI tests SHALL use tiny step counts (< 10 steps per phase) so the suite stays fast.
 */

import { describe, expect, it } from 'vitest';
import {
  formatMeasureReport,
  parseMeasureArgs,
  replayLessonSteps,
  runAppMeasurement,
  runMeasurement,
} from '../../scripts/measure.js';
import { parseArgs as parseFeasibilityArgs } from '../../feasibility/run.js';
import { LESSON_WORLD_OVERRIDES } from '../../feasibility/types.js';
import { DEFAULT_MATERIALS, MATERIALS, MaterialCode } from '../../src/sim/materials.js';
import { getExperimentById } from '../../src/ui/experiments.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';

describe('parseMeasureArgs', () => {
  it('parses lists, seed ranges, repeated flags, --flag=value and negative voltages', () => {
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
      '--counter', 'sw:11,6,11,9',
      '--region', 'gap:33,15,37,25',
      '--bz', '35,20.5',
      '--trace', '80,5,80',
    ]);
    expect(o.preset).toBe('f8-pn-diode');
    expect(o.voltages).toEqual([-6, 6]);
    expect(o.seeds).toEqual([1, 2, 3]);
    expect(o.warm).toBe(10);
    expect(o.window).toBe(20);
    expect(o.post).toBe(20);
    expect(o.world).toEqual({ junctionBarriers: false, pumpRate: 4 });
    expect(o.materials).toEqual([{ code: MaterialCode.Silicon, key: 'bindingEnergy', value: 0.04 }]);
    expect(o.paints.map((p) => p.code)).toEqual([MaterialCode.Silicon, MaterialCode.Metal]);
    expect(o.voltmeters[0]).toEqual({ label: 'V_wide', x0: 8.5, y0: 7.5, x1: 13.5, y1: 7.5 });
    expect(o.counters[0].label).toBe('sw');
    expect(o.regions[0]).toEqual({ label: 'gap', x0: 33, y0: 15, x1: 37, y1: 25 });
    expect(o.bzPoints[0]).toEqual({ label: 'Bz@35,20.5', x: 35, y: 20.5 });
    expect(o.trace).toEqual([5, 80]);
  });

  it('rejects a missing preset, unknown flags, unknown world keys and unknown materials', () => {
    expect(() => parseMeasureArgs([])).toThrow(/--preset is required/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--bogus', '1'])).toThrow(/Unknown flag/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--world', 'notAKey=1'])).toThrow(/unknown WorldSettings key/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--material', 'Unobtainium.bindingEnergy=1'])).toThrow(/unknown material/);
    expect(() => parseMeasureArgs(['--preset', 'f5-inductor', '--material', 'Silicon.colour=1'])).toThrow(/unknown key/);
  });

  it('parses --engine, --step, and --dwell and rejects invalid flag combinations', () => {
    const o = parseMeasureArgs([
      '--preset', 'f1-wide-vs-narrow',
      '--engine', 'cpu',
      '--step', '1',
      '--dwell', '8',
    ]);
    expect(o.engine).toBe('cpu');
    expect(o.step).toBe(1);
    expect(o.dwell).toBe(8);

    expect(() => parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--step', '0'])).toThrow(/--step and --dwell require --engine/);
    expect(() => parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--dwell', '10'])).toThrow(/--step and --dwell require --engine/);
    expect(() =>
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--engine', 'cpu',
        '--step', '0',
        '--material', 'Silicon.bindingEnergy=0.04',
      ]),
    ).toThrow(/--material cannot be combined with --step/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--engine', 'gpu', '--counter', 'sw:1,1,2,2']),
    ).toThrow(/cannot be used with --engine gpu/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--engine', 'gpu', '--region', 'gap:1,1,2,2']),
    ).toThrow(/cannot be used with --engine gpu/);
    expect(() =>
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--engine', 'gpu', '--bz', '5,5']),
    ).toThrow(/cannot be used with --engine gpu/);
  });
});

describe('runMeasurement', () => {
  it('aggregates default probes and extra channels over seeds for each voltage', () => {
    const report = runMeasurement(
      parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--V', '0,8', '--seeds', '1-2', '--warm', '3', '--window', '3', '--bz', '35,26']),
    );
    expect(report.combos).toHaveLength(2);
    for (const combo of report.combos) {
      expect(combo.error).toBeUndefined();
      expect(combo.closed.map((s) => s.label)).toEqual(['V_wire', 'I_wide', 'I_narrow', 'T_wire', 'Bz@35,26']);
      for (const s of combo.closed) {
        expect(Number.isFinite(s.mean)).toBe(true);
        expect(s.seedMin).toBeLessThanOrEqual(s.seedMax);
      }
    }
    expect(formatMeasureReport(report)).toContain('V = 8, T = preset');
  });

  it('records an open-switch transient with peaks and trace samples', () => {
    const report = runMeasurement(
      parseMeasureArgs([
        '--preset', 'f5-inductor', '--probes', 'V_switch', '--counter', 'sw:11,6,11,9',
        '--warm', '2', '--window', '2', '--open-switch', '--post', '4', '--trace', '1,4',
      ]),
    );
    const [combo] = report.combos;
    expect(combo.open.map((s) => s.label)).toEqual(['V_switch', 'sw (e-/step)']);
    const vSwitch = combo.open[0];
    expect(vSwitch.peakAbs).toBeGreaterThanOrEqual(0);
    expect(vSwitch.peakStep).toBeGreaterThanOrEqual(0);
    expect(vSwitch.peakStep).toBeLessThanOrEqual(4);
    expect(vSwitch.trace.map((p) => p.step)).toEqual([1, 4]);
  });

  it('reports a StabilityError per combination instead of aborting the sweep', () => {
    const report = runMeasurement(
      parseMeasureArgs(['--preset', 'f7-silicon-temperature', '--T', '0.05,0.25', '--warm', '1', '--window', '1']),
    );
    expect(report.combos[0].error).toMatch(/Debye length condition violated/);
    expect(report.combos[1].error).toBeUndefined();
  });

  it('restores the material table after applying --material overrides', () => {
    runMeasurement(
      parseMeasureArgs(['--preset', 'f7-silicon-temperature', '--material', 'Silicon.bindingEnergy=0.04', '--warm', '1', '--window', '1']),
    );
    expect(MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy);
  });

  it('runs app-faithful CPU measurement with replayLessonSteps, hud, and seedMeans, and validates --step bounds', async () => {
    const report = await runAppMeasurement(
      parseMeasureArgs([
        '--preset', 'f1-wide-vs-narrow',
        '--engine', 'cpu',
        '--step', '1',
        '--dwell', '4',
        '--seeds', '1-2',
        '--warm', '4',
        '--window', '4',
      ]),
    );
    expect(report.combos).toHaveLength(1);
    const [combo] = report.combos;
    expect(combo.closed.length).toBeGreaterThan(0);
    for (const ch of combo.closed) {
      expect(typeof ch.hud).toBe('number');
      expect(Number.isFinite(ch.hud)).toBe(true);
      expect(ch.seedMeans).toHaveLength(2);
    }
    expect(formatMeasureReport(report)).toContain('cpu engine through SimulationController');
    expect(formatMeasureReport(report)).toContain('hud');

    // Out-of-range --step throws clear error
    await expect(
      runAppMeasurement(
        parseMeasureArgs(['--preset', 'f1-wide-vs-narrow', '--engine', 'cpu', '--step', '99', '--warm', '2', '--window', '2']),
      ),
    ).rejects.toThrow(/out of range/);

    // Direct replayLessonSteps without dwell records every step 0..lastStep
    const preset = getExperimentById('f1-wide-vs-narrow')!;
    const session = new SimulationSession(preset.id);
    const controller = new SimulationController({ session });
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
