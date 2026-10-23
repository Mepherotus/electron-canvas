import { describe, test, expect } from 'vitest';
import {
  mean,
  sampleSd,
  movingAverage,
  linearSlope,
  detectArrival,
  riseTime,
  netDisplacement,
} from '../../feasibility/analysis.js';

describe('Feasibility analysis helpers', () => {
  test('mean and sampleSd', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(sampleSd([1, 2, 3])).toBe(1);
    expect(sampleSd([5])).toBe(0);
    expect(sampleSd([])).toBe(0);
  });

  test('movingAverage is trailing', () => {
    expect(movingAverage([0, 0, 3, 3, 3], 3)).toEqual([0, 0, 1, 2, 3]);
  });

  test('linearSlope', () => {
    expect(linearSlope([0, 1, 2], [1, 3, 5])).toBeCloseTo(2, 12);
  });

  test('detectArrival uses the larger of 25% steady and 3 sigma', () => {
    const ts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const vs = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
    expect(detectArrival(ts, vs, 1, 0.1, 1)).toBe(4);
    expect(detectArrival(ts, vs, 1, 0.5, 1)).toBeNull();
  });

  test('riseTime of an exponential is tau*ln9', () => {
    const ts = Array.from({ length: 2001 }, (_, i) => i * 0.01);
    const ys = ts.map(t => 1 - Math.exp(-t / 2));
    expect(riseTime(ts, ys, 1)!).toBeCloseTo(2 * Math.log(9), 1);
  });

  test('riseTime returns null for a flat series', () => {
    expect(riseTime([0, 1, 2], [0, 0, 0], 1)).toBeNull();
  });

  test('netDisplacement cancels random walk', () => {
    expect(netDisplacement([1, -1], [0, 0])).toBe(0);
    expect(netDisplacement([1, 1], [1, 1])).toBeCloseTo(Math.SQRT2, 12);
  });
});
