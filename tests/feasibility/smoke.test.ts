import { describe, test, expect } from 'vitest';
import { CASES } from '../../feasibility/harness.js';

describe('Feasibility Cases Smoke Tests', () => {
  test.each(CASES.map((c) => [c.id, c]))(
    '%s: every case reports the seeds it was given',
    (_id, c) => {
      const r = c.run({ quick: true, seeds: [4] });
      expect(r.id).toBe(_id);
      expect(r.particles).toBeGreaterThan(0);
      for (const v of Object.values(r.measurements)) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(r.quick).toBe(true);
      expect(r.seeds).toEqual([4]);
      expect(r.scenarioSteps).toBeGreaterThan(0);
      expect(r.stepsToPayoff).toBeLessThanOrEqual(r.scenarioSteps);
      expect(typeof r.stability.ok).toBe('boolean');
    },
    120_000,
  );
});
