import { describe, test, expect } from 'vitest';
import {
  DEFAULT_WORLD,
  DEFAULT_FERMI_PRESSURE,
  checkStability,
  StabilityError,
} from '../../src/sim/world.js';

describe('world settings and stability gate', () => {
  test('defaults are exactly the planned values', () => {
    expect(DEFAULT_WORLD).toEqual({
      c: 10,
      dx: 0.5,
      dt: 0.025,
      epsilon0: 1,
      electronMass: 1,
      nucleusMass: 200,
      nucleusSpring: 20,
      coreRepulsion: 2.0,
      coreRadius: 0.3,
      latticeScattering: 'full',
      surroundingsTemperature: 0.5,
      heatExchangeRate: 0.001,
      pumpRate: 1,
      fermiPressure: 0,
    });
    expect(DEFAULT_WORLD.fermiPressure).toBe(0);
    expect(DEFAULT_FERMI_PRESSURE).toBe(0.60);
  });

  test('defaults pass the stability gate at metal density', () => {
    const r = checkStability(DEFAULT_WORLD, 1);
    expect(r.ok).toBe(true);
    expect(r.courant).toBeCloseTo((10 * 0.025 * Math.SQRT2) / 0.5, 10); // 0.7071
    expect(r.plasma).toBeCloseTo(0.025, 10); // ω_p = 1
    expect(r.debyeRatio).toBeCloseTo(0.5 / Math.sqrt(0.5), 10); // 0.7071
    expect(r.violations).toEqual([]);

    const rPeak = checkStability({ ...DEFAULT_WORLD, fermiPressure: DEFAULT_FERMI_PRESSURE }, 2.0);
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

  test('StabilityError holds the report and formats message', () => {
    const report = checkStability({ ...DEFAULT_WORLD, dt: 0.1 }, 1);
    const err = new StabilityError(report);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('StabilityError');
    expect(err.report).toBe(report);
    expect(err.message).toMatch(/Courant/);
  });
});
