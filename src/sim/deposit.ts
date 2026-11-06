/**
 * @module src/sim/deposit.ts — Deposits particle charges and charge-conserving currents onto the 2D staggered Yee electromagnetic grid.
 * @scope Owns Cloud-in-Cell bilinear charge deposition (`depositCharge`), Esirkepov 1D shape-difference current deposition (`depositCurrent`), sub-cell trajectory segmentation (`depositSegment`), and 16-ribbon battery transfer current (`depositRibbonTransfer`).
 * @anti-scope Must never import UI or WebGPU modules; must never perform dynamic heap allocations inside deposition loops; must never use naive velocity-weighted CIC current deposition that violates discrete continuity.
 * @invariants
 * - THE deposit module SHALL satisfy the discrete continuity equation (`d(rho)/dt + div(J) = 0`) to floating-point machine precision for every deposited segment.
 * - IF a particle displacement in a single step exceeds `0.49 * dx` in either axis, THEN THE deposit module SHALL subdivide the trajectory into uniform sub-segments via `depositSegment`.
 * - WHEN a non-local battery pump transfer occurs across contacts, THE deposit module SHALL distribute the transfer current across 16 parallel horizontal ribbons via `depositRibbonTransfer` to prevent cylindrical shockwaves.
 * - THE deposit module SHALL use module-scoped scratch buffers for 1D shape differences in `depositCurrent` to guarantee zero per-step heap allocations.
 * @see ../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 * @see ../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 */

import type { FieldGrid } from './field.js';
import type { SetupGrid } from './setupGrid.js';

/**
 * 1D Cloud-in-Cell (linear) shape function for a particle at normalized position u
 * relative to grid node index i: S(u, i) = max(0, 1 - |u - i|).
 */
function shape1D(u: number, i: number): number {
  const dist = Math.abs(u - i);
  return dist < 1 ? 1 - dist : 0;
}

/**
 * Cloud-in-Cell (bilinear) charge deposition onto SetupGrid rho nodes.
 * Charge density rho = q / dx^2.
 *
 * Staggering: rho[i, j] is at (i * dx, j * dx).
 */
export function depositCharge(
  g: Pick<SetupGrid, 'dx' | 'nx' | 'ny' | 'rho' | 'indexRho'>,
  x: number,
  y: number,
  q: number,
): void {
  const invCellArea = q / (g.dx * g.dx);
  const u = x / g.dx;
  const v = y / g.dx;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fx = u - i;
  const fy = v - j;

  const w00 = (1 - fx) * (1 - fy) * invCellArea;
  const w10 = fx * (1 - fy) * invCellArea;
  const w01 = (1 - fx) * fy * invCellArea;
  const w11 = fx * fy * invCellArea;

  const nx = g.nx;
  const ny = g.ny;

  if (i >= 0 && i <= nx && j >= 0 && j <= ny) {
    g.rho[g.indexRho(i, j)] += w00;
  }
  if (i + 1 >= 0 && i + 1 <= nx && j >= 0 && j <= ny) {
    g.rho[g.indexRho(i + 1, j)] += w10;
  }
  if (i >= 0 && i <= nx && j + 1 >= 0 && j + 1 <= ny) {
    g.rho[g.indexRho(i, j + 1)] += w01;
  }
  if (i + 1 >= 0 && i + 1 <= nx && j + 1 >= 0 && j + 1 <= ny) {
    g.rho[g.indexRho(i + 1, j + 1)] += w11;
  }
}

let scratchDSx = new Float64Array(16);
let scratchBarSx = new Float64Array(16);
let scratchDSy = new Float64Array(16);
let scratchBarSy = new Float64Array(16);

function ensureDepositScratchCapacity(countX: number, countY: number): void {
  if (countX > scratchDSx.length) {
    const nextLen = Math.max(countX, scratchDSx.length * 2);
    scratchDSx = new Float64Array(nextLen);
    scratchBarSx = new Float64Array(nextLen);
  }
  if (countY > scratchDSy.length) {
    const nextLen = Math.max(countY, scratchDSy.length * 2);
    scratchDSy = new Float64Array(nextLen);
    scratchBarSy = new Float64Array(nextLen);
  }
}

/**
 * Esirkepov (2001) first-order shape scheme for charge-conserving current deposition
 * onto staggered Yee grid current arrays jx and jy.
 *
 * Precondition: |x1 - x0| < dx and |y1 - y0| < dx.
 * Guarantees discrete continuity: ∂rho/∂t + div(J) = 0 to machine precision.
 */
export function depositCurrent(
  g: FieldGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  q: number,
  dt: number,
): void {
  if (q === 0 || dt <= 0) {
    return;
  }

  const dx = g.dx;
  const nx = g.nx;
  const ny = g.ny;

  const u0 = x0 / dx;
  const v0 = y0 / dx;
  const u1 = x1 / dx;
  const v1 = y1 / dx;

  const iMin = Math.min(Math.floor(u0), Math.floor(u1));
  const iMax = Math.max(Math.floor(u0), Math.floor(u1)) + 1;
  const jMin = Math.min(Math.floor(v0), Math.floor(v1));
  const jMax = Math.max(Math.floor(v0), Math.floor(v1)) + 1;

  const countX = iMax - iMin + 1;
  const countY = jMax - jMin + 1;

  ensureDepositScratchCapacity(countX, countY);

  // Evaluate 1D shape function differences and averages along x
  for (let i = iMin; i <= iMax; i++) {
    const s0 = shape1D(u0, i);
    const s1 = shape1D(u1, i);
    const k = i - iMin;
    scratchDSx[k] = s1 - s0;
    scratchBarSx[k] = 0.5 * (s0 + s1);
  }

  // Evaluate 1D shape function differences and averages along y
  for (let j = jMin; j <= jMax; j++) {
    const s0 = shape1D(v0, j);
    const s1 = shape1D(v1, j);
    const k = j - jMin;
    scratchDSy[k] = s1 - s0;
    scratchBarSy[k] = 0.5 * (s0 + s1);
  }

  const factor = q / (dx * dt);

  // Deposit Jx[i, j] at ((i + 1/2) * dx, j * dx)
  for (let j = jMin; j <= jMax; j++) {
    if (j < 0 || j > ny) continue;
    const barSyJ = scratchBarSy[j - jMin];
    let cur = 0;
    for (let i = iMin; i <= iMax; i++) {
      cur -= factor * scratchDSx[i - iMin] * barSyJ;
      if (i >= 0 && i < nx) {
        g.jx[g.indexJx(i, j)] += cur;
      }
    }
  }

  // Deposit Jy[i, j] at (i * dx, (j + 1/2) * dx)
  for (let i = iMin; i <= iMax; i++) {
    if (i < 0 || i > nx) continue;
    const barSxI = scratchBarSx[i - iMin];
    let cur = 0;
    for (let j = jMin; j <= jMax; j++) {
      cur -= factor * barSxI * scratchDSy[j - jMin];
      if (j >= 0 && j < ny) {
        g.jy[g.indexJy(i, j)] += cur;
      }
    }
  }
}

/**
 * Subdivides an arbitrary-length segment from (x0, y0) to (x1, y1) into pieces
 * of length < 0.5 * dx, depositing each subsegment via `depositCurrent`.
 *
 * Used for electron pump transfers across the domain.
 */
export function depositSegment(
  g: FieldGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  q: number,
  dt: number,
): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (!Number.isFinite(dist) || dist <= 0) {
    return;
  }
  const maxStep = 0.49 * g.dx;
  const n = Math.min(1000, Math.max(1, Math.ceil(dist / maxStep)));
  if (!Number.isFinite(n)) {
    return;
  }

  for (let k = 0; k < n; k++) {
    const t0 = k / n;
    const t1 = (k + 1) / n;
    const xa = x0 + t0 * (x1 - x0);
    const ya = y0 + t0 * (y1 - y0);
    const xb = x0 + t1 * (x1 - x0);
    const yb = y0 + t1 * (y1 - y0);
    depositCurrent(g, xa, ya, xb, yb, q, dt);
  }
}

/**
 * Deposits current for a non-local pump transfer by splitting charge q across
 * M = 16 parallel horizontal ribbons spanning the contact vertical band around yc.
 * Each ribbon traverses (x0, y0) -> (x0, ym) -> (x1, ym) -> (x1, y1) with weight q / 16,
 * satisfying discrete charge continuity identically while spreading Jx across the band.
 */
export function depositRibbonTransfer(
  grid: FieldGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  q: number,
  dt: number,
  yc: number,
  sceneH: number,
): void {
  const M = 16;
  const yMin = Math.max(
    0.5,
    Math.min(sceneH - 0.5, Math.min(yc - 4.0, Math.min(y0, y1))),
  );
  const yMax = Math.max(
    0.5,
    Math.min(sceneH - 0.5, Math.max(yc + 4.0, Math.max(y0, y1))),
  );
  const qRibbon = q / M;
  for (let m = 0; m < M; m++) {
    const ym = yMin + ((m + 0.5) / M) * (yMax - yMin);
    depositSegment(grid, x0, y0, x0, ym, qRibbon, dt);
    depositSegment(grid, x0, ym, x1, ym, qRibbon, dt);
    depositSegment(grid, x1, ym, x1, y1, qRibbon, dt);
  }
}

