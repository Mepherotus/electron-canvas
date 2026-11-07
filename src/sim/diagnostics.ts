/**
 * @module src/sim/diagnostics.ts — Evaluates physical observables including lattice temperature, midpoint line-integral voltage, Poynting flux, Joule heating, and line currents.
 * @scope Owns `Rect`, `regionTemperature`, `voltmeterSampleCount`, `voltageBetween`, `CrossingCounter`, `regionCharge`, `poyntingFluxIn`, `inwardFraction`, `joulePower`, `fieldEnergyIn`, `gridJoulePower`, and `lineCurrent`.
 * @anti-scope Must never mutate simulation fields, particle coordinates, or bond occupancy; must never import UI, DOM, or WebGPU modules.
 * @invariants
 * - THE diagnostics module SHALL operate as a pure read-only observer over `SetupGrid`, `FieldGrid`, `Nuclei`, and `Engine` state (except when recording segments into a `CrossingCounter` instance).
 * - WHEN `regionTemperature` is evaluated over a region containing `N > 1` nuclei, THE diagnostics module SHALL subtract the center-of-mass drift velocity `(meanVx, meanVy)` before computing kinetic temperature `T = (1 / (2 * (N - 1))) * sum(M_i * |v_i - v_mean|^2)`, returning 0 for `N <= 1`.
 * - WHEN `voltageBetween` is evaluated between points `(ax, ay)` and `(bx, by)`, THE diagnostics module SHALL integrate `-int E . dl` using midpoint sampling across `samples` segments (default `200`), and WHEN `voltmeterSampleCount(segmentLength)` is called, THE diagnostics module SHALL return `max(200, ceil(8 * segmentLength))`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0013-gaussian-spatial-band-averaging-for-ammeters.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { Nuclei } from './particles.js';
import type { SetupGrid } from './setupGrid.js';
import type { FieldGrid } from './field.js';
import type { Engine } from './engine.js';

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
    const sx = xNew - xOld;
    const sy = yNew - yOld;
    const D = this.dx * sy - this.dy * sx;
    if (Math.abs(D) < 1e-14) {
      return;
    }

    const px0 = xOld - this.x0;
    const py0 = yOld - this.y0;

    const u = (px0 * sy - py0 * sx) / D;
    const t = (px0 * this.dy - py0 * this.dx) / D;

    if (u >= 0 && u <= 1 && t >= 0 && t <= 1) {
      if (D > 0) {
        this.electronCount++;
      } else {
        this.electronCount--;
      }
    }
  }

  reset(): void {
    this.electronCount = 0;
  }
}

/**
 * Computes net electrical charge (nuclei positive charge - electron count) inside a rectangle.
 */
export function regionCharge(engine: Engine, rect: Rect): number {
  let q = 0;
  for (let k = 0; k < engine.nuclei.count; k++) {
    const x = engine.nuclei.x[k];
    const y = engine.nuclei.y[k];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      q += engine.nuclei.charge[k];
    }
  }
  for (let i = 0; i < engine.electrons.count; i++) {
    const x = engine.electrons.x[i];
    const y = engine.electrons.y[i];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      q -= 1;
    }
  }
  return q;
}

/**
 * Inward flux of Poynting vector S = (Ey·Bz/μ₀, −Ex·Bz/μ₀) through the rectangle boundary.
 * In simulation units, 1/μ₀ = ε₀ * c².
 */
export function poyntingFluxIn(
  g: FieldGrid,
  rect: Rect,
  samples = 200,
): number {
  const eps0C2 = g.eps0 * g.c * g.c;
  const outE = { x: 0, y: 0 };
  let flux = 0;

  // Vertical edges (left and right)
  const dy = (rect.y1 - rect.y0) / samples;
  for (let k = 0; k < samples; k++) {
    const y = rect.y0 + (k + 0.5) * dy;

    // Left edge (x = rect.x0), inward normal = (+1, 0) -> +Sx
    g.sampleE(rect.x0, y, outE);
    const bzLeft = g.sampleB(rect.x0, y);
    const sxLeft = eps0C2 * outE.y * bzLeft;
    flux += sxLeft * dy;

    // Right edge (x = rect.x1), inward normal = (-1, 0) -> -Sx
    g.sampleE(rect.x1, y, outE);
    const bzRight = g.sampleB(rect.x1, y);
    const sxRight = eps0C2 * outE.y * bzRight;
    flux -= sxRight * dy;
  }

  // Horizontal edges (bottom and top)
  const dx = (rect.x1 - rect.x0) / samples;
  for (let k = 0; k < samples; k++) {
    const x = rect.x0 + (k + 0.5) * dx;

    // Bottom edge (y = rect.y0), inward normal = (0, +1) -> +Sy
    g.sampleE(x, rect.y0, outE);
    const bzBottom = g.sampleB(x, rect.y0);
    const syBottom = -eps0C2 * outE.x * bzBottom;
    flux += syBottom * dx;

    // Top edge (y = rect.y1), inward normal = (0, -1) -> -Sy
    g.sampleE(x, rect.y1, outE);
    const bzTop = g.sampleB(x, rect.y1);
    const syTop = -eps0C2 * outE.x * bzTop;
    flux -= syTop * dx;
  }

  return flux;
}

/**
 * Fraction of boundary samples where Poynting vector S points into the rectangle
 * (or toward the left normal for a directed line segment).
 */
export function inwardFraction(
  g: FieldGrid,
  segment: Rect,
  samples = 200,
): number {
  const eps0C2 = g.eps0 * g.c * g.c;
  const outE = { x: 0, y: 0 };
  let inwardCount = 0;
  let totalSamples = 0;

  // Degenerate rectangle (single straight line segment)
  if (segment.x0 === segment.x1 || segment.y0 === segment.y1) {
    const dx = (segment.x1 - segment.x0) / samples;
    const dy = (segment.y1 - segment.y0) / samples;
    // Left normal (-dy, dx)
    const nx = -(segment.y1 - segment.y0);
    const ny = segment.x1 - segment.x0;
    const nLen = Math.hypot(nx, ny);
    if (nLen < 1e-14) return 0;
    const unx = nx / nLen;
    const uny = ny / nLen;

    for (let k = 0; k < samples; k++) {
      const x = segment.x0 + (k + 0.5) * dx;
      const y = segment.y0 + (k + 0.5) * dy;
      g.sampleE(x, y, outE);
      const bz = g.sampleB(x, y);
      const sx = eps0C2 * outE.y * bz;
      const sy = -eps0C2 * outE.x * bz;
      if (sx * unx + sy * uny > 0) {
        inwardCount++;
      }
      totalSamples++;
    }
    return totalSamples > 0 ? inwardCount / totalSamples : 0;
  }

  // 4 edges of the rectangle
  const dy = (segment.y1 - segment.y0) / samples;
  for (let k = 0; k < samples; k++) {
    const y = segment.y0 + (k + 0.5) * dy;

    // Left edge (x = segment.x0), inward normal = (+1, 0)
    g.sampleE(segment.x0, y, outE);
    const bzLeft = g.sampleB(segment.x0, y);
    const sxLeft = eps0C2 * outE.y * bzLeft;
    if (sxLeft > 0) inwardCount++;
    totalSamples++;

    // Right edge (x = segment.x1), inward normal = (-1, 0)
    g.sampleE(segment.x1, y, outE);
    const bzRight = g.sampleB(segment.x1, y);
    const sxRight = eps0C2 * outE.y * bzRight;
    if (sxRight < 0) inwardCount++;
    totalSamples++;
  }

  const dx = (segment.x1 - segment.x0) / samples;
  for (let k = 0; k < samples; k++) {
    const x = segment.x0 + (k + 0.5) * dx;

    // Bottom edge (y = segment.y0), inward normal = (0, +1)
    g.sampleE(x, segment.y0, outE);
    const bzBottom = g.sampleB(x, segment.y0);
    const syBottom = -eps0C2 * outE.x * bzBottom;
    if (syBottom > 0) inwardCount++;
    totalSamples++;

    // Top edge (y = segment.y1), inward normal = (0, -1)
    g.sampleE(x, segment.y1, outE);
    const bzTop = g.sampleB(x, segment.y1);
    const syTop = -eps0C2 * outE.x * bzTop;
    if (syTop < 0) inwardCount++;
    totalSamples++;
  }

  return totalSamples > 0 ? inwardCount / totalSamples : 0;
}

/**
 * Computes Joule heating power P = Σ q·v·E over particles inside the rectangle.
 */
export function joulePower(engine: Engine, rect: Rect): number {
  let power = 0;
  const sampleEOut = { x: 0, y: 0 };

  for (let i = 0; i < engine.electrons.count; i++) {
    const x = engine.electrons.x[i];
    const y = engine.electrons.y[i];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      engine.grid.sampleE(x, y, sampleEOut);
      const vx = engine.electrons.vx[i];
      const vy = engine.electrons.vy[i];
      // Electron charge q = -1
      power += -1 * (vx * sampleEOut.x + vy * sampleEOut.y);
    }
  }

  for (let k = 0; k < engine.nuclei.count; k++) {
    const x = engine.nuclei.x[k];
    const y = engine.nuclei.y[k];
    if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
      const q = engine.nuclei.charge[k];
      if (q !== 0) {
        engine.grid.sampleE(x, y, sampleEOut);
        const vx = engine.nuclei.vx[k];
        const vy = engine.nuclei.vy[k];
        power += q * (vx * sampleEOut.x + vy * sampleEOut.y);
      }
    }
  }

  return power;
}

/**
 * Computes total electromagnetic field energy inside the specified rectangle:
 * Σ (ε₀/2)(Ex² + Ey²) + (1/(2μ₀))Bz² times dx² for grid elements in rect.
 */
export function fieldEnergyIn(g: FieldGrid, rect: Rect): number {
  const dx = g.dx;
  const nx = g.nx;
  const ny = g.ny;

  // Staggered Ex at ((i + 0.5) * dx, j * dx)
  let sumEx2 = 0;
  const iMinEx = Math.max(0, Math.floor(rect.x0 / dx - 0.5));
  const iMaxEx = Math.min(nx - 1, Math.ceil(rect.x1 / dx - 0.5));
  const jMinEx = Math.max(0, Math.floor(rect.y0 / dx));
  const jMaxEx = Math.min(ny, Math.ceil(rect.y1 / dx));
  for (let j = jMinEx; j <= jMaxEx; j++) {
    const y = j * dx;
    if (y < rect.y0 || y > rect.y1) continue;
    const row = j * nx;
    for (let i = iMinEx; i <= iMaxEx; i++) {
      const x = (i + 0.5) * dx;
      if (x >= rect.x0 && x <= rect.x1) {
        const val = g.ex[row + i];
        sumEx2 += val * val;
      }
    }
  }

  // Staggered Ey at (i * dx, (j + 0.5) * dx)
  let sumEy2 = 0;
  const iMinEy = Math.max(0, Math.floor(rect.x0 / dx));
  const iMaxEy = Math.min(nx, Math.ceil(rect.x1 / dx));
  const jMinEy = Math.max(0, Math.floor(rect.y0 / dx - 0.5));
  const jMaxEy = Math.min(ny - 1, Math.ceil(rect.y1 / dx - 0.5));
  for (let j = jMinEy; j <= jMaxEy; j++) {
    const y = (j + 0.5) * dx;
    if (y < rect.y0 || y > rect.y1) continue;
    const row = j * (nx + 1);
    for (let i = iMinEy; i <= iMaxEy; i++) {
      const x = i * dx;
      if (x >= rect.x0 && x <= rect.x1) {
        const val = g.ey[row + i];
        sumEy2 += val * val;
      }
    }
  }

  // Staggered Bz at ((i + 0.5) * dx, (j + 0.5) * dx)
  let sumBz2 = 0;
  const iMinBz = Math.max(0, Math.floor(rect.x0 / dx - 0.5));
  const iMaxBz = Math.min(nx - 1, Math.ceil(rect.x1 / dx - 0.5));
  const jMinBz = Math.max(0, Math.floor(rect.y0 / dx - 0.5));
  const jMaxBz = Math.min(ny - 1, Math.ceil(rect.y1 / dx - 0.5));
  for (let j = jMinBz; j <= jMaxBz; j++) {
    const y = (j + 0.5) * dx;
    if (y < rect.y0 || y > rect.y1) continue;
    const row = j * nx;
    for (let i = iMinBz; i <= iMaxBz; i++) {
      const x = (i + 0.5) * dx;
      if (x >= rect.x0 && x <= rect.x1) {
        const val = g.bz[row + i];
        sumBz2 += val * val;
      }
    }
  }

  const mu0 = 1 / (g.eps0 * g.c * g.c);
  const cellArea = dx * dx;
  return (
    (0.5 * g.eps0 * (sumEx2 + sumEy2) + (0.5 / mu0) * sumBz2) * cellArea
  );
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
 * Computes grid Joule power P = Σ(Jx·Ex + Jy·Ey) * dx² over staggered nodes inside rect,
 * using the exact node-inclusion rule of fieldEnergyIn.
 */
export function gridJoulePower(g: FieldGrid, rect: Rect): number {
  const dx = g.dx;
  const nx = g.nx;
  const ny = g.ny;

  // Staggered Ex at ((i + 0.5) * dx, j * dx)
  let sumJxEx = 0;
  const iMinEx = Math.max(0, Math.floor(rect.x0 / dx - 0.5));
  const iMaxEx = Math.min(nx - 1, Math.ceil(rect.x1 / dx - 0.5));
  const jMinEx = Math.max(0, Math.floor(rect.y0 / dx));
  const jMaxEx = Math.min(ny, Math.ceil(rect.y1 / dx));
  for (let j = jMinEx; j <= jMaxEx; j++) {
    const y = j * dx;
    if (y < rect.y0 || y > rect.y1) continue;
    const row = j * nx;
    for (let i = iMinEx; i <= iMaxEx; i++) {
      const x = (i + 0.5) * dx;
      if (x >= rect.x0 && x <= rect.x1) {
        const idx = row + i;
        sumJxEx += g.jx[idx] * g.ex[idx];
      }
    }
  }

  // Staggered Ey at (i * dx, (j + 0.5) * dx)
  let sumJyEy = 0;
  const iMinEy = Math.max(0, Math.floor(rect.x0 / dx));
  const iMaxEy = Math.min(nx, Math.ceil(rect.x1 / dx));
  const jMinEy = Math.max(0, Math.floor(rect.y0 / dx - 0.5));
  const jMaxEy = Math.min(ny - 1, Math.ceil(rect.y1 / dx - 0.5));
  for (let j = jMinEy; j <= jMaxEy; j++) {
    const y = (j + 0.5) * dx;
    if (y < rect.y0 || y > rect.y1) continue;
    const row = j * (nx + 1);
    for (let i = iMinEy; i <= iMaxEy; i++) {
      const x = i * dx;
      if (x >= rect.x0 && x <= rect.x1) {
        const idx = row + i;
        sumJyEy += g.jy[idx] * g.ey[idx];
      }
    }
  }

  const cellArea = dx * dx;
  return (sumJxEx + sumJyEy) * cellArea;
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

