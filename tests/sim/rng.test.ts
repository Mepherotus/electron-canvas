import { describe, test, expect } from 'vitest';
import { Rng } from '../../src/sim/rng.js';

describe('Rng', () => {
  test('same seed gives same sequence', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  test('normal() has mean≈0, var≈1', () => {
    const r = new Rng(1);
    let s = 0;
    let s2 = 0;
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      const x = r.normal();
      s += x;
      s2 += x * x;
    }
    expect(Math.abs(s / n)).toBeLessThan(0.02);
    expect(Math.abs(s2 / n - 1)).toBeLessThan(0.02);
  });

  test('int(n) produces uniform integers in [0, n)', () => {
    const r = new Rng(123);
    const counts = new Array(5).fill(0);
    const n = 10_000;
    for (let i = 0; i < n; i++) {
      const val = r.int(5);
      expect(Number.isInteger(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(5);
      counts[val]++;
    }
    for (const c of counts) {
      expect(c).toBeGreaterThan(1500);
      expect(c).toBeLessThan(2500);
    }
  });
});
