import type { FieldGrid } from '../../src/sim/field.js';
import { depositCharge } from '../../src/sim/deposit.js';
import type { Electrons, Nuclei } from '../../src/sim/particles.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { slotAnchor } from '../../src/sim/bonds.js';
import type { Engine } from '../../src/sim/engine.js';
import { voltageBetween } from '../../src/sim/diagnostics.js';

/**
 * Line across the loop wire opposite the battery.
 * Segment from (10.5, 17) to (10.5, 14), with left normal pointing in +x (electron drift direction).
 */
export const MID_WIRE_LINE: [number, number, number, number] = [10.5, 17, 10.5, 14];

/**
 * Builds a 20×20 open battery scene:
 * ContactMinus 3×6 and ContactPlus 3×6 side by side, separated by one Insulator column.
 * Isolated in vacuum (open circuit).
 */
export function openBatteryScene(seed = 1): Scene {
  const s = createScene(20, 20, seed);
  paintRect(s, 6, 7, 9, 13, MaterialCode.ContactMinus);
  paintRect(s, 9, 7, 10, 13, MaterialCode.Insulator);
  paintRect(s, 10, 7, 13, 13, MaterialCode.ContactPlus);
  return s;
}

/**
 * Builds a 24×20 closed loop scene with battery and switch:
 * Battery at bottom: ContactMinus [7, 10) × [3, 9), Insulator [10, 11) × [3, 9), ContactPlus [11, 14) × [3, 9).
 * Loop wire is 3 sites wide:
 * - Left lead & vertical run: [4, 7) × [3, 17)
 * - Top run: [4, 17) × [14, 17)
 * - Right lead & vertical run: [14, 17) × [3, 17)
 * - Switch patch: 2 sites long in right run, [14, 17) × [9, 11).
 */
export function loopWithSwitchScene(seed = 1): Scene {
  const s = createScene(24, 20, seed);

  // Loop wire (metal):
  // Left wire: x in [4, 7), y in [3, 17)
  paintRect(s, 4, 3, 7, 17, MaterialCode.Metal);
  // Top wire: x in [4, 17), y in [14, 17)
  paintRect(s, 4, 14, 17, 17, MaterialCode.Metal);
  // Right wire: x in [14, 17), y in [3, 17)
  paintRect(s, 14, 3, 17, 17, MaterialCode.Metal);

  // Bottom battery:
  paintRect(s, 7, 3, 10, 9, MaterialCode.ContactMinus);
  paintRect(s, 10, 3, 11, 9, MaterialCode.Insulator);
  paintRect(s, 11, 3, 14, 9, MaterialCode.ContactPlus);

  // Switch patch: 2 sites long in right leg:
  paintRect(s, 14, 9, 17, 11, MaterialCode.Switch);

  return s;
}

/**
 * Measures the voltage between the negative and positive contacts of the engine's source.
 */
export function measuredSourceVoltage(e: Engine): number {
  if (!e.pump) return 0;
  return voltageBetween(
    e.grid,
    e.pump.minusCentroid.x,
    e.pump.minusCentroid.y,
    e.pump.plusCentroid.x,
    e.pump.plusCentroid.y,
  );
}

/**
 * Seeds a Gaussian pulse propagating in the +x direction.
 * Ey(x) = exp(-((x - x0)/width)^2)
 * Bz(x) = Ey(x) / c
 */
export function seedGaussianPulseTravellingPlusX(
  g: FieldGrid,
  x0: number,
  width: number,
): void {
  const invWidthSq = 1 / (width * width);
  g.ex.fill(0);
  g.jx.fill(0);
  g.jy.fill(0);
  g.rho.fill(0);

  // Ey[i, j] at (i * dx, (j + 0.5) * dx)
  for (let j = 0; j < g.ny; j++) {
    const row = j * (g.nx + 1);
    for (let i = 0; i <= g.nx; i++) {
      const x = i * g.dx;
      const dist = x - x0;
      g.ey[row + i] = Math.exp(-dist * dist * invWidthSq);
    }
  }

  // Bz[i, j] at ((i + 0.5) * dx, (j + 0.5) * dx)
  // For +x travelling wave: Bz = Ey / c
  const invC = 1 / g.c;
  for (let j = 0; j < g.ny; j++) {
    const row = j * g.nx;
    for (let i = 0; i < g.nx; i++) {
      const x = (i + 0.5) * g.dx;
      const dist = x - x0;
      g.bz[row + i] = invC * Math.exp(-dist * dist * invWidthSq);
    }
  }
}

/**
 * Finds the x-coordinate (in lattice units) of the peak of |Ey|.
 */
export function peakEyX(g: FieldGrid): number {
  const midJ = Math.floor(g.ny / 2);
  const row = midJ * (g.nx + 1);
  let maxVal = -Infinity;
  let maxI = 0;

  for (let i = 0; i <= g.nx; i++) {
    const val = Math.abs(g.ey[row + i]);
    if (val > maxVal) {
      maxVal = val;
      maxI = i;
    }
  }

  // Sub-grid parabolic refinement if within bounds
  if (maxI > 0 && maxI < g.nx) {
    const y0 = Math.abs(g.ey[row + maxI - 1]);
    const y1 = maxVal;
    const y2 = Math.abs(g.ey[row + maxI + 1]);
    const denom = 2 * (2 * y1 - y0 - y2);
    if (denom > 1e-12) {
      const delta = (y2 - y0) / denom;
      return (maxI + delta) * g.dx;
    }
  }

  return maxI * g.dx;
}

/**
 * Fills Ex and Ey arrays with the given continuous functions (evaluated in lattice units).
 */
export function fillLinear(
  g: FieldGrid,
  fx: (x: number, y: number) => number,
  fy: (x: number, y: number) => number,
): void {
  // Ex[i, j] at ((i + 0.5) * dx, j * dx)
  for (let j = 0; j <= g.ny; j++) {
    const row = j * g.nx;
    const y = j * g.dx;
    for (let i = 0; i < g.nx; i++) {
      const x = (i + 0.5) * g.dx;
      g.ex[row + i] = fx(x, y);
    }
  }

  // Ey[i, j] at (i * dx, (j + 0.5) * dx)
  for (let j = 0; j < g.ny; j++) {
    const row = j * (g.nx + 1);
    const y = (j + 0.5) * g.dx;
    for (let i = 0; i <= g.nx; i++) {
      const x = i * g.dx;
      g.ey[row + i] = fy(x, y);
    }
  }
}

/**
 * Returns a fresh Float64Array representing the charge density (rho)
 * resulting from depositing a single charge q at position (x, y).
 * Preserves the original g.rho buffer.
 */
export function chargeOf(
  g: FieldGrid,
  x: number,
  y: number,
  q: number,
): Float64Array {
  const saved = new Float64Array(g.rho);
  g.rho.fill(0);
  depositCharge(g, x, y, q);
  const result = new Float64Array(g.rho);
  g.rho.set(saved);
  return result;
}

/**
 * Computes the maximum continuity residual:
 * |(rho1 - rho0)/dt + div(J)| across grid nodes.
 */
export function maxContinuityResidual(
  g: FieldGrid,
  rho0: Float64Array,
  rho1: Float64Array,
  dt: number,
): number {
  let maxRes = 0;
  for (let j = 0; j <= g.ny; j++) {
    const rhoRow = j * (g.nx + 1);
    for (let i = 0; i <= g.nx; i++) {
      const dRho = (rho1[rhoRow + i] - rho0[rhoRow + i]) / dt;
      const jxR = i < g.nx ? g.jx[g.indexJx(i, j)] : 0;
      const jxL = i > 0 ? g.jx[g.indexJx(i - 1, j)] : 0;
      const divJx = (jxR - jxL) / g.dx;

      const jyT = j < g.ny ? g.jy[g.indexJy(i, j)] : 0;
      const jyB = j > 0 ? g.jy[g.indexJy(i, j - 1)] : 0;
      const divJy = (jyT - jyB) / g.dx;

      const res = Math.abs(dRho + divJx + divJy);
      if (res > maxRes) {
        maxRes = res;
      }
    }
  }
  return maxRes;
}

/**
 * Computes the net charge of the system (positive nuclei charges minus electron count).
 */
export function totalCharge(nuclei: Nuclei, electrons: Electrons): number {
  let q = 0;
  for (let i = 0; i < nuclei.count; i++) {
    q += nuclei.charge[i];
  }
  q -= electrons.count;
  return q;
}

/**
 * Builds a 20×20 scene with a centered 10×10 metal block.
 */
export function metalBlockScene(seed = 11): Scene {
  const s = createScene(20, 20, seed);
  paintRect(s, 5, 5, 15, 15, MaterialCode.Metal);
  return s;
}

/**
 * Computes mean displacement in x of all bound electrons from their anchors.
 */
export function meanBoundDisplacementX(e: Engine): number {
  let sumDx = 0;
  let count = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < e.electrons.count; i++) {
    if (e.electrons.bound[i] === 1) {
      const slot = e.electrons.slot[i];
      if (slot >= 0) {
        slotAnchor(e.bonds, e.nuclei, slot, anc);
        sumDx += e.electrons.x[i] - anc.x;
        count++;
      }
    }
  }
  return count > 0 ? sumDx / count : 0;
}

