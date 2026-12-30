import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_WORLD, computeMinStableTemperature } from '../../src/sim/world.js';
import {
  WORLD_SETTINGS_DESCRIPTIONS,
  UI_STRINGS,
  PIC_SCALING_ROWS,
  MODEL_BOUNDARY_SUMMARY,
} from '../../src/ui/strings.js';

describe('WORLD_SETTINGS_DESCRIPTIONS in strings.ts', () => {
  const expectedKeys = [
    'c',
    'heatExchangeRate',
    'fermiPressure',
    'dx',
    'dt',
    'coreRepulsion',
  ] as const;

  it('contains entries for all 6 world settings', () => {
    expect(WORLD_SETTINGS_DESCRIPTIONS).toBeDefined();
    for (const key of expectedKeys) {
      expect(WORLD_SETTINGS_DESCRIPTIONS[key], `Missing key: ${key}`).toBeDefined();
      expect(WORLD_SETTINGS_DESCRIPTIONS[key].key).toBe(key);
    }
  });

  it('defines comprehensive physical copy for each setting', () => {
    for (const key of expectedKeys) {
      const s = WORLD_SETTINGS_DESCRIPTIONS[key];
      expect(s.name.length).toBeGreaterThan(3);
      expect(s.symbol.length).toBeGreaterThanOrEqual(1);
      expect(s.description.length).toBeGreaterThan(20);
      expect(s.effect.increase.length).toBeGreaterThan(10);
      expect(s.effect.decrease.length).toBeGreaterThan(10);
      expect(s.stability.formula.length).toBeGreaterThan(3);
      expect(s.stability.boundary.length).toBeGreaterThan(10);
      expect(s.stability.safeRange.length).toBeGreaterThan(3);
      expect(s.stability.violationSymptoms.length).toBeGreaterThan(15);
      expect(typeof s.defaultVal).toBe('number');
    }
  });

  it('pins exact mathematical stability conditions', () => {
    expect(WORLD_SETTINGS_DESCRIPTIONS.c.stability.formula).toContain('√2');
    expect(WORLD_SETTINGS_DESCRIPTIONS.c.stability.formula).toContain('Δx');
    expect(WORLD_SETTINGS_DESCRIPTIONS.dx.stability.formula).toContain('λ_D');
    expect(WORLD_SETTINGS_DESCRIPTIONS.dt.stability.formula).toContain('ω_p');
  });

  it('exposes worldSettings in UI_STRINGS', () => {
    expect(UI_STRINGS.worldSettingsDescriptions).toBe(WORLD_SETTINGS_DESCRIPTIONS);
  });

  it('uses normalized 2D PIC units rather than misleading SI labels', () => {
    expect(WORLD_SETTINGS_DESCRIPTIONS.c.unit).toBe('sites / t_sim');
    expect(WORLD_SETTINGS_DESCRIPTIONS.dx.unit).toBe('sites / Yee cell');
    expect(WORLD_SETTINGS_DESCRIPTIONS.dt.unit).toBe('t_sim');
  });

  it('keeps coreRepulsion safeRange covering DEFAULT_WORLD.coreRepulsion in strings.ts and index.html', () => {
    const parseRange = (raw: string): [number, number] => {
      const m = raw.match(/([0-9]+(?:\.[0-9]+)?)\s*[–-]\s*([0-9]+(?:\.[0-9]+)?)/);
      expect(m, `Could not parse safe range: ${raw}`).not.toBeNull();
      return [parseFloat(m![1]), parseFloat(m![2])];
    };
    const [minS, maxS] = parseRange(WORLD_SETTINGS_DESCRIPTIONS.coreRepulsion.stability.safeRange);
    expect(DEFAULT_WORLD.coreRepulsion).toBeGreaterThanOrEqual(minS);
    expect(DEFAULT_WORLD.coreRepulsion).toBeLessThanOrEqual(maxS);

    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
    const cardMatch = html.match(
      /<article[^>]*data-setting="coreRepulsion"[\s\S]*?<\/article>/i,
    );
    expect(cardMatch).not.toBeNull();
    const safeMatch = cardMatch![0].match(/Safe:\s*([^<]+)/i);
    expect(safeMatch).not.toBeNull();
    const [minH, maxH] = parseRange(safeMatch![1]);
    expect(DEFAULT_WORLD.coreRepulsion).toBeGreaterThanOrEqual(minH);
    expect(DEFAULT_WORLD.coreRepulsion).toBeLessThanOrEqual(maxH);
  });

  it('pins all 13 PIC_SCALING_ROWS matching canonical DEFAULT_WORLD defaults', () => {
    const expectedIds = [
      'c',
      'dx',
      'dt',
      'epsilon0',
      'mu0',
      'electronMass',
      'nucleusMass',
      'elementaryCharge',
      'surroundingsTemperature',
      'fermiPressure',
      'heatExchangeRate',
      'coreRepulsion',
      'coreRadius',
    ];
    expect(PIC_SCALING_ROWS.map((r) => r.id)).toEqual(expectedIds);

    const byId = new Map(PIC_SCALING_ROWS.map((r) => [r.id, r]));
    expect(byId.get('c')!.numericValue).toBe(DEFAULT_WORLD.c);
    expect(byId.get('dx')!.numericValue).toBe(DEFAULT_WORLD.dx);
    expect(byId.get('dt')!.numericValue).toBe(DEFAULT_WORLD.dt);
    expect(byId.get('epsilon0')!.numericValue).toBe(DEFAULT_WORLD.epsilon0);
    expect(byId.get('mu0')!.numericValue).toBeCloseTo(
      1 / (DEFAULT_WORLD.epsilon0 * DEFAULT_WORLD.c ** 2),
      12,
    );
    expect(byId.get('electronMass')!.numericValue).toBe(DEFAULT_WORLD.electronMass);
    expect(byId.get('nucleusMass')!.numericValue).toBe(DEFAULT_WORLD.nucleusMass);
    expect(byId.get('elementaryCharge')!.numericValue).toBe(1);
    expect(byId.get('surroundingsTemperature')!.numericValue).toBeCloseTo(
      computeMinStableTemperature(DEFAULT_WORLD, 1),
      12,
    );
    expect(byId.get('fermiPressure')!.numericValue).toBe(DEFAULT_WORLD.fermiPressure);
    expect(byId.get('heatExchangeRate')!.numericValue).toBe(DEFAULT_WORLD.heatExchangeRate);
    expect(byId.get('coreRepulsion')!.numericValue).toBe(DEFAULT_WORLD.coreRepulsion);
    expect(byId.get('coreRadius')!.numericValue).toBe(DEFAULT_WORLD.coreRadius);
  });

  it('pins all 4 directly integrated laws and 9 effective 2D mesoscopic closures', () => {
    expect(MODEL_BOUNDARY_SUMMARY.directlyIntegrated.map((i) => i.id)).toEqual([
      'yee-maxwell-fdtd',
      'esirkepov-continuity',
      'relativistic-boris',
      'conservative-event-recoil',
    ]);
    expect(MODEL_BOUNDARY_SUMMARY.mesoscopicClosures.map((i) => i.id)).toEqual([
      'slowed-light',
      'debye-temperature-floor',
      'one-active-shell-bands',
      'gaussian-orbital-vacancies',
      'displacement-only-lattice',
      'fermi-degeneracy-pressure',
      'global-thermal-bath',
      'thevenin-pad-boundary',
      'mur-abc-sponge',
    ]);
  });

  it('keeps student-facing transparency copy free of internal phase, ADR, and code identifiers', () => {
    const forbidden =
      /\b(?:PHYS-\d|F4-A|1D-C|Option S|ADR-\d{4}|slotOccupant|solveTheveninDrive|applyBridgeDrive|PadReservoirStage|runPadReservoir|BAND_COLLAR_WIDTH)\b/;
    const texts: string[] = [
      ...PIC_SCALING_ROWS.flatMap((r) => [r.label, r.unit, r.note]),
      ...MODEL_BOUNDARY_SUMMARY.directlyIntegrated.flatMap((i) => [i.title, i.detail]),
      ...MODEL_BOUNDARY_SUMMARY.mesoscopicClosures.flatMap((i) => [i.title, i.detail]),
      ...UI_STRINGS.liberties.flatMap((l) => [l.title, l.summary, l.detail]),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(forbidden);
    }
  });
});
