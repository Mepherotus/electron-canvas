import { describe, it, expect } from 'vitest';
import { WORLD_SETTINGS_DESCRIPTIONS, UI_STRINGS } from '../../src/ui/strings.js';

describe('WORLD_SETTINGS_DESCRIPTIONS in strings.ts', () => {
  const expectedKeys = [
    'c',
    'heatExchangeRate',
    'fermiPressure',
    'dx',
    'dt',
    'coreRepulsion',
    'relaxCoupling',
  ] as const;

  it('contains entries for all 7 world settings', () => {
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
    expect(WORLD_SETTINGS_DESCRIPTIONS.relaxCoupling.stability.formula).toContain('0.05');
  });

  it('exposes worldSettings in UI_STRINGS', () => {
    expect(UI_STRINGS.worldSettingsDescriptions).toBe(WORLD_SETTINGS_DESCRIPTIONS);
  });
});
