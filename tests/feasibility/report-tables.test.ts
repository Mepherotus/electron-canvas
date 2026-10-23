import { describe, test, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DEFAULT_WORLD, type StabilityReport } from '../../src/sim/world.js';
import {
  type TaggedResult,
  loadResults,
  emergedStatus,
  renderSummaryTable,
  renderBudgetTable,
} from '../../feasibility/report-tables.js';

const base = {
  title: 't',
  criteria: 'c',
  measurements: {},
  world: DEFAULT_WORLD,
  steps: 1,
  particles: 10,
  cells: 20,
  wallSeconds: 1,
  notes: ['n1'],
  quick: false,
  seeds: [1, 2, 3],
  scenarioSteps: 9000,
  stability: {} as StabilityReport,
  materialOverrides: {},
  engineCommit: 'abc1234',
  engineDirty: false,
};

const mk = (
  id: string,
  tag: string,
  passed: boolean,
  stepsToPayoff = 4000,
  extra = {},
): TaggedResult => ({
  file: `${id}-${tag}.json`,
  tag,
  result: { ...base, id, passed, stepsToPayoff, ...extra },
});

describe('report-tables', () => {
  test('emergedStatus prefers default, then tuned', () => {
    expect(emergedStatus('F1', [mk('F1', 'default', true)]).status).toBe('yes');
    expect(
      emergedStatus('F1', [mk('F1', 'default', false), mk('F1', 'tune2', true)]),
    ).toEqual({ status: 'with tuned settings', file: 'F1-tune2.json' });
    expect(
      emergedStatus('F1', [mk('F1', 'default', false), mk('F1', 'tune1', false)]).status,
    ).toBe('no');
  });

  test('emergedStatus selects first passing tuned in numeric order', () => {
    const res = emergedStatus('F1', [
      mk('F1', 'default', false),
      mk('F1', 'tune2', true),
      mk('F1', 'tune1', true),
    ]);
    expect(res).toEqual({ status: 'with tuned settings', file: 'F1-tune1.json' });
  });

  test('emergedStatus defaults pointing to default file when no tunes pass', () => {
    const res = emergedStatus('F1', [
      mk('F1', 'default', false),
      mk('F1', 'tune1', false),
    ]);
    expect(res).toEqual({ status: 'no', file: 'F1-default.json' });
  });

  test('budget is ceil(stepsToPayoff / 30)', () => {
    expect(renderBudgetTable([mk('F4', 'default', true, 4000)])).toMatch(
      /\| F4 \|.*\| 134 \|/,
    );
  });

  test('renderBudgetTable formats all columns correctly', () => {
    const table = renderBudgetTable([mk('F4', 'default', true, 3000)]);
    const lines = table.trim().split('\n');
    expect(lines[0]).toBe('| ID | Particles | Cells | stepsToPayoff | Steps/s for 30 s |');
    expect(lines[1]).toBe('| --- | --- | --- | --- | --- |');
    expect(lines[2]).toBe('| F4 | 10 | 20 | 3000 | 100 |');
  });

  test('refuses mixed engine commits', () => {
    expect(() =>
      renderSummaryTable([
        mk('F1', 'default', true),
        mk('F2', 'default', true, 10, { engineCommit: 'zzz9999' }),
      ]),
    ).toThrow('mixed engine commits');
  });

  test('refuses dirty engine', () => {
    expect(() =>
      renderSummaryTable([
        mk('F1', 'default', true, 10, { engineDirty: true }),
      ]),
    ).toThrow('dirty engine');
  });

  test('renderSummaryTable produces expected columns and joins notes', () => {
    const rs = [
      mk('F1', 'default', false, 1000, {
        title: 'ohmic-width',
        notes: ['Ratio = 1.72', 'Heating = -41%'],
      }),
      mk('F1', 'tune2', true, 1000, {
        title: 'ohmic-width',
        notes: ['Passed with heatExchangeRate=0.0001'],
      }),
    ];
    const table = renderSummaryTable(rs);
    const lines = table.trim().split('\n');
    expect(lines[0]).toBe('| ID | Payoff | Emerged | Source file | Notes |');
    expect(lines[1]).toBe('| --- | --- | --- | --- | --- |');
    expect(lines[2]).toBe(
      '| F1 | ohmic-width | with tuned settings | F1-tune2.json | Passed with heatExchangeRate=0.0001 |',
    );
  });

  test('loadResults reads json files, extracts tags, and ignores quick/ directory', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loadResults-test-'));
    try {
      // Create quick directory
      const quickDir = path.join(tmpDir, 'quick');
      fs.mkdirSync(quickDir);
      fs.writeFileSync(
        path.join(quickDir, 'F1-quick.json'),
        JSON.stringify({ ...base, id: 'F1' }),
      );

      // Create regular files
      fs.writeFileSync(
        path.join(tmpDir, 'F1-default.json'),
        JSON.stringify({ ...base, id: 'F1', title: 'ohmic' }),
      );
      fs.writeFileSync(
        path.join(tmpDir, 'F2.json'),
        JSON.stringify({ ...base, id: 'F2', title: 'wave' }),
      );
      fs.writeFileSync(
        path.join(tmpDir, 'F5-c4.json'),
        JSON.stringify({ ...base, id: 'F5', title: 'inductor' }),
      );
      // Non-json file
      fs.writeFileSync(path.join(tmpDir, 'ignore.txt'), 'hello');

      const results = loadResults(tmpDir);
      expect(results).toHaveLength(3);

      const f1 = results.find((r) => r.result.id === 'F1');
      expect(f1).toBeDefined();
      expect(f1?.file).toBe('F1-default.json');
      expect(f1?.tag).toBe('default');

      const f2 = results.find((r) => r.result.id === 'F2');
      expect(f2).toBeDefined();
      expect(f2?.file).toBe('F2.json');
      expect(f2?.tag).toBe('default');

      const f5 = results.find((r) => r.result.id === 'F5');
      expect(f5).toBeDefined();
      expect(f5?.file).toBe('F5-c4.json');
      expect(f5?.tag).toBe('c4');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
