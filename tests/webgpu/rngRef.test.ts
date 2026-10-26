import { describe, it, expect } from 'vitest';
import { pcg4d, uniform01, normalPair } from '../../src/webgpu/rngRef.js';

describe('pcg4d CPU reference', () => {
  it('matches known test vectors', () => {
    expect(pcg4d(0, 0, 0, 0)).toEqual([251852841, 760645481, 850445371, 3542436074]);
    expect(pcg4d(1, 2, 3, 4)).toEqual([908250390, 4044648920, 3775961919, 45698095]);
    expect(pcg4d(12345, 7, 2, 4095)).toEqual([2974982617, 2971056332, 3696615191, 3888110687]);
  });

  it('produces uniform variates with expected mean and variance', () => {
    // 200000 uniforms from pcg4d(12345, 7, 0, i)[0]: mean within 0.5 ± 0.003, variance within 1/12 ± 0.002
    const n = 200_000;
    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const u = uniform01(pcg4d(12345, 7, 0, i)[0]);
      sum += u;
      sumSq += u * u;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.003);
    expect(Math.abs(variance - 1 / 12)).toBeLessThan(0.002);
  });

  it('produces normalPair variates with zero cross-lane correlation and unit variance', () => {
    const n = 100_000;
    let sumX = 0;
    let sumSqX = 0;
    let sumY = 0;
    let sumSqY = 0;
    let sumXY = 0;
    for (let i = 0; i < n; i++) {
      const [nx, ny] = normalPair(12345, 7, 0, i);
      sumX += nx;
      sumSqX += nx * nx;
      sumY += ny;
      sumSqY += ny * ny;
      sumXY += nx * ny;
    }
    const meanX = sumX / n;
    const varX = sumSqX / n - meanX * meanX;
    const meanY = sumY / n;
    const varY = sumSqY / n - meanY * meanY;
    const covXY = sumXY / n - meanX * meanY;

    expect(Math.abs(meanX)).toBeLessThan(0.02);
    expect(varX).toBeGreaterThanOrEqual(0.97);
    expect(varX).toBeLessThanOrEqual(1.03);
    expect(Math.abs(meanY)).toBeLessThan(0.02);
    expect(varY).toBeGreaterThanOrEqual(0.97);
    expect(varY).toBeLessThanOrEqual(1.03);
    // Covariance between x and y should be close to 0
    expect(Math.abs(covXY)).toBeLessThan(0.02);
  });
});
