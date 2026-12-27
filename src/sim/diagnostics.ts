// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/diagnostics.ts — Evaluates static setup observables over `SetupGrid` and `Nuclei` (`regionTemperature`, `voltmeterSampleCount`, `voltageBetween`, `lineCurrent`, and `CrossingCounter`).
 * @scope Owns `Rect`, `regionTemperature`, `voltmeterSampleCount`, `voltageBetween`, `CrossingCounter`, and `lineCurrent`.
 * @anti-scope Must never mutate simulation fields, particle coordinates, or bond occupancy; must never import UI, DOM, or WebGPU modules; must never advance time.
 * @invariants
 * - THE diagnostics module SHALL operate as a pure read-only observer over `SetupGrid` and `Nuclei` state (except when recording segments into a `CrossingCounter` instance).
 * - WHEN `regionTemperature` is evaluated over a region containing `N > 1` nuclei, THE diagnostics module SHALL subtract the center-of-mass drift velocity `(meanVx, meanVy)` before computing kinetic temperature `T = (1 / (2 * (N - 1))) * sum(M_i * |v_i - v_mean|^2)`, returning 0 for `N <= 1`.
 * - WHEN `voltageBetween` is evaluated between points `(ax, ay)` and `(bx, by)`, THE diagnostics module SHALL integrate `-int E . dl` using midpoint sampling across `samples` segments (default `200`), and WHEN `voltmeterSampleCount(segmentLength)` is called, THE diagnostics module SHALL return `max(200, ceil(8 * segmentLength))`.
 * - WHEN `CrossingCounter.record` evaluates a directed segment moved to `(xNew, yNew)`, THE diagnostics module SHALL apply the DEBT-18 half-plane sign-transition rule (`+1` iff `dOld < 0 && dNew >= 0`, `-1` iff `dOld >= 0 && dNew < 0`, `u in [0, 1]`, skipping zero-length segments) so endpoint landings telescope without double counting.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0013-gaussian-spatial-band-averaging-for-ammeters.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { Nuclei } from './particles.js';
import type { SetupGrid } from './setupGrid.js';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Computes lattice kinetic temperature inside the specified rectangle:
 * T = (1 / (2 * (N - 1))) * Σ M_i * ((v_{x,i} - v̄_x)² + (v_{y,i} - v̄_y)²)
 * over nuclei inside rect [x0, x1] × [y0, y1] for N > 1 (0 for N <= 1).
 */
export function regionTemperature(nuclei: Nuclei, rect: Rect): number {
  let count = 0;
  let sumVx = 0;
  let sumVy = 0;

  for (let i = 0; i < nuclei.count; i++) {
    const x = nuclei.x[i];
    const y = nuclei.y[i];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      count++;
      sumVx += nuclei.vx[i];
      sumVy += nuclei.vy[i];
    }
  }

  if (count <= 1) {
    return 0;
  }

  const meanVx = sumVx / count;
  const meanVy = sumVy / count;

  let sumVar = 0;
  for (let i = 0; i < nuclei.count; i++) {
    const x = nuclei.x[i];
    const y = nuclei.y[i];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      const dvx = nuclei.vx[i] - meanVx;
      const dvy = nuclei.vy[i] - meanVy;
      sumVar += nuclei.mass[i] * (dvx * dvx + dvy * dvy);
    }
  }

  return sumVar / (2 * (count - 1));
}

/**
 * Canonical midpoint quadrature sample count for voltmeter line integrals (`-∫ E·dl`):
 * `max(200, ceil(8 * segmentLength))`, keeping sample spacing `h <= dx / 4` across all grid sizes.
 */
export function voltmeterSampleCount(segmentLength: number): number {
  return Math.max(200, Math.ceil(8 * segmentLength));
}

/**
 * Line integral voltage φ(b) − φ(a) = −∫ E·dl using midpoint rule.
 */
export function voltageBetween(
  g: SetupGrid,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  samples = 200,
): number {
  const dx = (bx - ax) / samples;
  const dy = (by - ay) / samples;
  let sumEdl = 0;
  const out = { x: 0, y: 0 };

  for (let k = 0; k < samples; k++) {
    const x = ax + (k + 0.5) * dx;
    const y = ay + (k + 0.5) * dy;
    g.sampleE(x, y, out);
    sumEdl += out.x * dx + out.y * dy;
  }

  return -sumEdl;
}

/**
 * Signed particle crossing counter across a directed line segment (x0, y0) -> (x1, y1).
 * Net electronCount records crossings toward the left normal (-dy, dx).
 */
export class CrossingCounter {
  electronCount: number = 0;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  private readonly dx: number;
  private readonly dy: number;

  constructor(x0: number, y0: number, x1: number, y1: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.x1 = x1;
    this.y1 = y1;
    this.dx = x1 - x0;
    this.dy = y1 - y0;
  }

  record(xOld: number, yOld: number, xNew: number, yNew: number): void {
    const abx = this.dx;
    const aby = this.dy;
    const abLenSq = abx * abx + aby * aby;
    if (!(abLenSq > 0)) {
      return;
    }
    const px0 = xOld - this.x0;
    const py0 = yOld - this.y0;
    const px1 = xNew - this.x0;
    const py1 = yNew - this.y0;
    const dOld = abx * py0 - aby * px0;
    const dNew = abx * py1 - aby * px1;
    const crossPos = dOld < 0.0 && dNew >= 0.0;
    const crossNeg = dOld >= 0.0 && dNew < 0.0;
    if (!(crossPos || crossNeg)) {
      return;
    }
    const denom = dNew - dOld;
    const t = Math.max(0, Math.min(1, -dOld / denom));
    const ix = xOld + t * (xNew - xOld) - this.x0;
    const iy = yOld + t * (yNew - yOld) - this.y0;
    const u = (ix * abx + iy * aby) / abLenSq;
    if (u >= 0 && u <= 1) {
      this.electronCount += crossPos ? 1 : -1;
    }
  }

  reset(): void {
    this.electronCount = 0;
  }
}

function sampleJx(g: SetupGrid, x: number, y: number): number {
  const nx = g.nx;
  const ny = g.ny;
  const dx = g.dx;

  // Staggered Jx at ((i + 0.5) * dx, j * dx)
  const ux = x / dx - 0.5;
  const vx = y / dx;

  const i0x = nx > 1 ? Math.max(0, Math.min(nx - 2, Math.floor(ux))) : 0;
  const i1x = nx > 1 ? i0x + 1 : 0;
  const fx = nx > 1 ? Math.max(0, Math.min(1, ux - i0x)) : 0;

  const j0x = ny > 0 ? Math.max(0, Math.min(ny - 1, Math.floor(vx))) : 0;
  const j1x = ny > 0 ? j0x + 1 : 0;
  const fyX = ny > 0 ? Math.max(0, Math.min(1, vx - j0x)) : 0;

  const jx00 = g.jx[j0x * nx + i0x];
  const jx10 = g.jx[j0x * nx + i1x];
  const jx01 = g.jx[j1x * nx + i0x];
  const jx11 = g.jx[j1x * nx + i1x];

  return (
    (1 - fx) * (1 - fyX) * jx00 +
    fx * (1 - fyX) * jx10 +
    (1 - fx) * fyX * jx01 +
    fx * fyX * jx11
  );
}

function sampleJy(g: SetupGrid, x: number, y: number): number {
  const nx = g.nx;
  const ny = g.ny;
  const dx = g.dx;

  // Staggered Jy at (i * dx, (j + 0.5) * dx)
  const uy = x / dx;
  const vy = y / dx - 0.5;

  const i0y = nx > 0 ? Math.max(0, Math.min(nx - 1, Math.floor(uy))) : 0;
  const i1y = nx > 0 ? i0y + 1 : 0;
  const fxY = nx > 0 ? Math.max(0, Math.min(1, uy - i0y)) : 0;

  const j0y = ny > 1 ? Math.max(0, Math.min(ny - 2, Math.floor(vy))) : 0;
  const j1y = ny > 1 ? j0y + 1 : 0;
  const fyY = ny > 1 ? Math.max(0, Math.min(1, vy - j0y)) : 0;

  const strideEy = nx + 1;
  const jy00 = g.jy[j0y * strideEy + i0y];
  const jy10 = g.jy[j0y * strideEy + i1y];
  const jy01 = g.jy[j1y * strideEy + i0y];
  const jy11 = g.jy[j1y * strideEy + i1y];

  return (
    (1 - fxY) * (1 - fyY) * jy00 +
    fxY * (1 - fyY) * jy10 +
    (1 - fxY) * fyY * jy01 +
    fxY * fyY * jy11
  );
}

/**
 * Conventional current through an axis-aligned directed line segment (x0, y0) -> (x1, y1).
 * Midpoint rule over samples points with bilinear interpolation of the staggered jx or jy.
 * Positive flux flows along the directed segment normal n = ((y1 - y0)/L, -(x1 - x0)/L).
 * - Vertical line: y1 >= y0 normal points +x (+1.0); y1 < y0 normal points -x (-1.0).
 * - Horizontal line: x1 >= x0 normal points -y (-1.0 in world, down on screen); x1 < x0 normal points +y (+1.0).
 * Throws if the line is not axis-aligned.
 */
export function lineCurrent(
  g: SetupGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  samples = 100,
): number {
  if (x0 !== x1 && y0 !== y1) {
    throw new Error('Line must be axis-aligned');
  }

  if (x0 === x1) {
    const len = Math.abs(y1 - y0);
    if (len === 0) return 0;
    const sign = y1 >= y0 ? 1.0 : -1.0;
    const yMin = Math.min(y0, y1);
    const dy = len / samples;
    let sum = 0;
    for (let k = 0; k < samples; k++) {
      const y = yMin + (k + 0.5) * dy;
      sum += sampleJx(g, x0, y);
    }
    return sign * sum * dy;
  } else {
    const len = Math.abs(x1 - x0);
    if (len === 0) return 0;
    const sign = x1 >= x0 ? -1.0 : 1.0;
    const xMin = Math.min(x0, x1);
    const dx = len / samples;
    let sum = 0;
    for (let k = 0; k < samples; k++) {
      const x = xMin + (k + 0.5) * dx;
      sum += sampleJy(g, x, y0);
    }
    return sign * sum * dx;
  }
}
