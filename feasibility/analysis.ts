/**
 * @module feasibility/analysis.ts — Pure statistical and signal-processing helpers for the feasibility suite.
 * @scope Owns `mean`, `sampleSd`, `movingAverage`, `linearSlope`, `detectArrival`, `riseTime`, and `netDisplacement`.
 * @anti-scope Must never import engine, UI, DOM or WebGPU modules; must never mutate its input arrays.
 * @invariants
 * - THE analysis module SHALL be pure: every helper depends only on its arguments and returns a new value.
 * - WHEN an input has too few samples (`mean` on an empty array; `sampleSd` and `linearSlope` below 2 samples; `linearSlope` with zero time variance), THE analysis module SHALL return 0 instead of `NaN` or throwing.
 */

/**
 * Computes the arithmetic mean of an array of numbers.
 * Returns 0 for an empty array.
 */
export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
  }
  return sum / xs.length;
}

/**
 * Computes the sample standard deviation with n - 1 denominator.
 * Returns 0 when n < 2.
 */
export function sampleSd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let sumSq = 0;
  for (let i = 0; i < xs.length; i++) {
    const diff = xs[i] - m;
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq / (xs.length - 1));
}

/**
 * Trailing moving average over min(window, i + 1) samples.
 */
export function movingAverage(xs: number[], window: number): number[] {
  const n = xs.length;
  if (n === 0) return [];
  const w = Math.max(1, Math.floor(window));
  const result: number[] = new Array(n);
  let currentSum = 0;

  for (let i = 0; i < n; i++) {
    currentSum += xs[i];
    if (i >= w) {
      currentSum -= xs[i - w];
    }
    const count = Math.min(w, i + 1);
    result[i] = currentSum / count;
  }
  return result;
}

/**
 * Computes the least-squares linear slope of ys vs ts.
 * Returns 0 if fewer than 2 points or if variance of ts is 0.
 */
export function linearSlope(ts: number[], ys: number[]): number {
  const n = Math.min(ts.length, ys.length);
  if (n < 2) return 0;

  let sumT = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumT += ts[i];
    sumY += ys[i];
  }
  const meanT = sumT / n;
  const meanY = sumY / n;

  let cov = 0;
  let varT = 0;
  for (let i = 0; i < n; i++) {
    const dt = ts[i] - meanT;
    cov += dt * (ys[i] - meanY);
    varT += dt * dt;
  }

  if (varT === 0) return 0;
  return cov / varT;
}

/**
 * Detects arrival time: the first t where movingAverage(vs, window) >= max(0.25 * steady, 3 * noiseSd).
 * vs is assumed already signed so that drift is positive.
 */
export function detectArrival(
  ts: number[],
  vs: number[],
  steady: number,
  noiseSd: number,
  window: number,
): number | null {
  if (ts.length === 0 || ts.length !== vs.length) return null;
  const threshold = Math.max(0.25 * steady, 3 * noiseSd);
  const ma = movingAverage(vs, window);
  for (let i = 0; i < ma.length; i++) {
    if (ma[i] >= threshold) {
      return ts[i];
    }
  }
  return null;
}

/**
 * Computes 10-90% rise time: t90 - t10.
 * t90 is searched only after t10.
 * Returns null if either level is never reached or steady <= 0.
 */
export function riseTime(
  ts: number[],
  ys: number[],
  steady: number,
): number | null {
  if (steady <= 0 || ts.length === 0 || ts.length !== ys.length) {
    return null;
  }
  const target10 = 0.1 * steady;
  const target90 = 0.9 * steady;

  let idx10 = -1;
  for (let i = 0; i < ys.length; i++) {
    if (ys[i] >= target10) {
      idx10 = i;
      break;
    }
  }
  if (idx10 === -1) {
    return null;
  }

  let idx90 = -1;
  for (let i = idx10; i < ys.length; i++) {
    if (ys[i] >= target90) {
      idx90 = i;
      break;
    }
  }
  if (idx90 === -1) {
    return null;
  }

  return ts[idx90] - ts[idx10];
}

/**
 * Computes net displacement: hypot(mean(dxs), mean(dys)).
 */
export function netDisplacement(dxs: number[], dys: number[]): number {
  return Math.hypot(mean(dxs), mean(dys));
}
