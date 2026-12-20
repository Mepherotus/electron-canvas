/**
 * @module tests/sim/world.test.ts — Unit tests for `WorldSettings` defaults, stability-gate violations, `resolveWorldSettings`, and `computeMinStableTemperature`.
 * @scope Verifies exact `DEFAULT_WORLD` values, named Courant/plasma/Debye/CFL violations, Debye floor formula values across `dx`/`epsilon0`/density triples, and the 1-ULP upward guard.
 * @anti-scope Must never run GPU stepping or depend on lesson presets.
 * @invariants
 * - THE world test SHALL assert `computeMinStableTemperature(DEFAULT_WORLD, 1) === 0.25`, exact values at `dx = 0.25` and `epsilon0 = 2, n = 4`, and `0` for non-positive density `dx` or `epsilon0`.
 * - THE world test SHALL assert `checkStability` passes with `debyeRatio <= 1.0` at the guarded floor for `(dx = 0.5, dt = 0.01, epsilon0 = 0.7, n = 3)`.
 * @see ../../src/sim/world.ts
 */
import { describe, test, expect } from 'vitest';
import {
  DEFAULT_WORLD,
  DEFAULT_FERMI_PRESSURE,
  computeMinStableTemperature,
  resolveWorldSettings,
  checkStability,
  StabilityError,
} from '../../src/sim/world.js';

describe('world settings and stability gate', () => {
  test('defaults are exactly the planned values', () => {
    expect(DEFAULT_WORLD).toEqual({
      c: 5,
      dx: 0.5,
      dt: 0.025,
      epsilon0: 1,
      electronMass: 1,
      nucleusMass: 200,
      nucleusSpring: 20,
      coreRepulsion: 0.45,
      coreRadius: 0.5,
      latticeScattering: 'displacementOnly',
      surroundingsTemperature: 0.25,
      heatExchangeRate: 0.1,
      pumpRate: 8,
      fermiPressure: DEFAULT_FERMI_PRESSURE,
      dampedWall: true,
      mirrorBoundaryCore: true,
      wallRestitution: 1.0,
    });
    expect(DEFAULT_WORLD.fermiPressure).toBe(DEFAULT_FERMI_PRESSURE);
    expect(DEFAULT_FERMI_PRESSURE).toBe(0.60);
  });

  test('defaults pass the stability gate at metal density', () => {
    const r = checkStability(DEFAULT_WORLD, 1);
    expect(r.ok).toBe(true);
    expect(r.courant).toBeCloseTo((5 * 0.025 * Math.SQRT2) / 0.5, 10); // 0.3536
    expect(r.plasma).toBeCloseTo(0.025, 10); // ω_p = 1
    expect(r.debyeRatio).toBeCloseTo(0.5 / Math.sqrt(0.25), 10); // 1.0
    expect(r.violations).toEqual([]);

    const rPeak = checkStability({ ...DEFAULT_WORLD, fermiPressure: DEFAULT_FERMI_PRESSURE }, 1.0);
    expect(rPeak.ok).toBe(true);
    expect(rPeak.violations).toEqual([]);
  });

  test('violations are named', () => {
    const r = checkStability({ ...DEFAULT_WORLD, dt: 0.1 }, 1);
    expect(r.ok).toBe(false);
    expect(r.violations.join(' ')).toMatch(/Courant/);
  });

  test('slow light only warns on speed ratio', () => {
    const r = checkStability({ ...DEFAULT_WORLD, c: 4, dt: 0.035 }, 1);
    expect(r.ok).toBe(true);
    expect(r.warnings.join(' ')).toMatch(/speed/);
  });

  test('detects plasma frequency violation', () => {
    // With high density n=100: omega_p = sqrt(100/1) = 10, plasma = 10 * 0.025 = 0.25 > 0.2
    const r = checkStability(DEFAULT_WORLD, 100);
    expect(r.ok).toBe(false);
    expect(r.violations.join(' ')).toMatch(/plasma/);
  });

  test('detects Debye length violation', () => {
    // dx = 1.0, T = 0.5, n = 1: lambda_D = sqrt(0.5) ~= 0.707. dx / lambda_D = 1 / 0.707 = 1.414 > 1
    const r = checkStability({ ...DEFAULT_WORLD, dx: 1.0, dt: 0.01 }, 1);
    expect(r.ok).toBe(false);
    expect(r.violations.join(' ')).toMatch(/Debye/);
  });

  test('enforces grid commensurability (1/dx integer >= 2)', () => {
    for (const badDx of [1.0, 0.35, 0.4]) {
      const r = checkStability({ ...DEFAULT_WORLD, dx: badDx, dt: 0.002 }, 1);
      expect(r.ok).toBe(false);
      expect(r.violations.join(' ')).toMatch(/grid commensurability violated/);
    }
    for (const goodDx of [0.5, 0.25, 0.2, 0.125, 0.1]) {
      const r = checkStability({ ...DEFAULT_WORLD, dx: goodDx, dt: 0.002 }, 1);
      expect(r.violations.join(' ')).not.toMatch(/grid commensurability violated/);
      expect(r.ok).toBe(true);
    }
  });

  test('detects particle CFL violation', () => {
    // If temperature is high: T = 8, v_max = 4 * sqrt(8) = 11.31
    // v_max * dt / dx = 11.31 * 0.05 / 0.5 = 1.131 > 1
    const r = checkStability(
      { ...DEFAULT_WORLD, surroundingsTemperature: 8, dt: 0.05, c: 20 },
      1,
    );
    // If Fermi degeneracy pressure is extreme, acoustic CFL violates particleCfl
    const rFermi = checkStability(
      { ...DEFAULT_WORLD, fermiPressure: 500, dt: 0.025 },
      1,
    );
    expect(rFermi.ok).toBe(false);
    expect(rFermi.violations.join(' ')).toMatch(/particle CFL/);
  });

  test('computeMinStableTemperature returns the exact Debye floor dx^2 * n / epsilon0', () => {
    expect(computeMinStableTemperature(DEFAULT_WORLD, 1)).toBe(0.25);
    expect(computeMinStableTemperature({ dx: 0.25, epsilon0: 1 }, 1)).toBe(0.0625);
    expect(computeMinStableTemperature({ dx: 0.5, epsilon0: 2 }, 4)).toBe(0.5);
    expect(computeMinStableTemperature(DEFAULT_WORLD, 0)).toBe(0);
    expect(computeMinStableTemperature(DEFAULT_WORLD, -1)).toBe(0);
    expect(computeMinStableTemperature({ dx: 0, epsilon0: 1 }, 2)).toBe(0);
    expect(computeMinStableTemperature({ dx: 0.5, epsilon0: 0 }, 2)).toBe(0);
  });

  test('computeMinStableTemperature applies a 1-ULP upward guard for non-power-of-two triples', () => {
    const tMin = computeMinStableTemperature({ dx: 0.5, epsilon0: 0.7 }, 3);
    const report = checkStability(
      {
        ...DEFAULT_WORLD,
        dx: 0.5,
        dt: 0.01,
        epsilon0: 0.7,
        surroundingsTemperature: tMin,
      },
      3,
    );
    expect(report.ok).toBe(true);
    expect(report.debyeRatio).toBeLessThanOrEqual(1.0);
  });

  test('StabilityError holds the report and formats message', () => {
    const report = checkStability({ ...DEFAULT_WORLD, dt: 0.1 }, 1);
    const err = new StabilityError(report);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('StabilityError');
    expect(err.report).toBe(report);
    expect(err.message).toMatch(/Courant/);
  });

  describe('resolveWorldSettings', () => {
    test('resolves the frozen unified regime with no coreRadius inference', () => {
      const resolved = resolveWorldSettings();
      expect(resolved.dampedWall).toBe(true);
      expect(resolved.mirrorBoundaryCore).toBe(true);
      expect(resolved.wallRestitution).toBe(1.0);
      expect(resolved.coreRadius).toBe(0.5);
      expect(resolved.c).toBe(5);
      expect(resolved.latticeScattering).toBe('displacementOnly');
      expect('ribbonTransfer' in resolved).toBe(false);
      expect('dirichletRelaxation' in resolved).toBe(false);
      expect('junctionBarriers' in resolved).toBe(false);
      expect('contactUnsticking' in resolved).toBe(false);
      expect('pumpInteriorReplenish' in resolved).toBe(false);
      expect('relaxCoupling' in resolved).toBe(false);
    });

    test('preserves explicit dampedWall, mirrorBoundaryCore and wallRestitution overrides', () => {
      const resolved = resolveWorldSettings({
        coreRadius: 0.5,
        dampedWall: false,
        mirrorBoundaryCore: false,
        wallRestitution: 0.8,
      });
      expect(resolved.dampedWall).toBe(false);
      expect(resolved.mirrorBoundaryCore).toBe(false);
      expect(resolved.wallRestitution).toBe(0.8);
      expect(resolved.coreRadius).toBe(0.5);
    });

    test('does not infer the regime from a legacy coreRadius', () => {
      const legacy = resolveWorldSettings({ coreRadius: 0.3 });
      expect(legacy.dampedWall).toBe(true);
      expect(legacy.mirrorBoundaryCore).toBe(true);
      expect(legacy.wallRestitution).toBe(1.0);
    });
  });
});
