// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/evaluators.ts — Standalone Float64 GPU snapshot and stencil evaluators for energy, total charge, momentum, 9-point Mehrstellen Poisson residuals, and integer Esirkepov continuity residuals.
 * @scope Owns `EvaluatorContext`, `evaluatorContext`, `SnapshotEnergy`, `SnapshotMomentum`, `YeeSubBox`, `SubBoxEnergyAndBath`, `snapshotEnergy`, `fermiEnergy`, `yeeSubBoxInwardPoyntingPower`, `yeeSubBoxEmEnergy`, `yeeSubBoxMagneticFlux`, `yeeSubBoxMagneticEnergy`, `yeeSubBoxElectricCirculation`, `subBoxEnergyAndBathPower`, `snapshotTotalCharge`, `snapshotMomentum`, `poissonResidual`, `continuityResidual`, `BAND_COLLAR_WIDTH`, `semiNeighborOffsetTs`, and `posBandOffsetTs`.
 * @anti-scope Must never import `Engine` or `coreInteraction` from `src/sim/`; must never run during interactive browser playback frames.
 * @invariants
 * - WHEN `evaluatorContext(state)` is called on a `SimState`, THE evaluators module SHALL expose `world`, `materials`, `switchOpen`, and `bonds` via live getters on `state` so a context created before `morphSceneCells` or switch changes reflects the live topology.
 * - WHEN `snapshotEnergy` is called on a `GpuSnapshot` and `EvaluatorContext` with live materials, THE evaluators module SHALL add `posBandOffsetTs(materials, width, height, x, y, switchOpen)` for every free electron to `bondPotential` (the upward-only C1 Hermite band collar over real semiconductor hosts excluding virtual code `9`), subtract `hostOff = siteStepOffsetTs(host) + fermiPressure` from every active vacant slot, and evaluate the Fermi pair energy with the linear `+2 * Q_g * defNode_g` reference-deficit term.
 * - WHEN `snapshotEnergy` is called on a `GpuSnapshot` and `EvaluatorContext`, THE evaluators module SHALL accumulate the Option S slot-referenced positive-definite bond potential (occupied active slot `Ef * (1 - exp(-springU / Ef))`, active vacant slot `+Ef` for `sub < spotCapacity[sp]`, never unused second slots on `1`-slot spots), cancellation-free relativistic `kineticElectrons` (`(gamma * gamma * me * v^2) / (gamma + 1)` with `gamma = 1 / sqrt(max(1e-7, 1 - v^2 / c^2))` when `c > 0`), Newtonian `kineticNuclei`, `nucleusSprings`, `bondPotential`, `corePotential`, `field`, `fermi` (`0` when `materials` is absent or `fermiPressure <= 0`, otherwise `K/2 * sum_g invA_g * (Q_g^2 - sum_p w_pg^2)` over free electrons with snapped CIC weights), and `total` in `Float64`, throwing a `RangeError` if a bound electron's `slot` is at or above `2 * bonds.spotCount`.
 * - WHEN `snapshotTotalCharge` is called on a `GpuSnapshot`, THE evaluators module SHALL return the sum of nuclear charges minus the count of non-`Inactive` electrons plus continuous pad reservoir charge `sum(rhoPad) * dx^2` when `snap.rhoPad` and `snap.dx > 0` are present.
 * - WHEN `snapshotMomentum` is called on a `GpuSnapshot` and `EvaluatorContext`, THE evaluators module SHALL return relativistic electron momentum (`gamma * me * v`) and Newtonian nuclear momentum (`M * v`) components excluding `Inactive` electrons.
 * - WHEN `poissonResidual` is called on an isolated Mehrstellen potential array, THE evaluators module SHALL return the maximum absolute unnormalised 9-point residual `|4 * axial + diagonal + 6 * (dx^2 / eps0) * rho[idx] - 20 * phi[idx]|` over interior nodes where `!(pinned && pinned[idx] > 0)`.
 * - WHEN `continuityResidual` is called on integer `accum` slices `rho0`, `rho1`, `jx`, and `jy`, THE evaluators module SHALL return the maximum absolute discrete continuity residual `|(rho1 - rho0) + (jxCurr - jxPrev) + (jyCurr - jyPrev)|` across all `(nx + 1) * (ny + 1)` nodes with out-of-bounds faces treated as `0`.
 * - WHEN `yeeSubBoxInwardPoyntingPower` is called on a `YeeSubBox`, THE evaluators module SHALL telescope `S = eps0 * c^2 * (E x B)` through every face of the dual Yee sub-box using two-cell-averaged `Bz`, so vacuum `dU_EM - integral(Phi_in) dt` vanishes at `O(dt^2)`.
 * - WHEN `yeeSubBoxEmEnergy` is called on a `YeeSubBox`, THE evaluators module SHALL weight shared boundary `Ex`/`Ey` faces by the boundary trapezoid `0.5` and interior faces by `1.0`.
 * - WHEN `yeeSubBoxMagneticFlux` is called on a `YeeSubBox`, THE evaluators module SHALL return `sum(Bz) * dx^2` over `i in [i0, i1)`, `j in [j0, j1)` so the discrete Faraday balance `dPhi_B/dt + C(E)` telescopes.
 * - WHEN `yeeSubBoxMagneticEnergy` is called on a `YeeSubBox`, THE evaluators module SHALL return `0.5 * eps0 * c^2 * sum(Bz^2) * dx^2` with `1 / mu0 = eps0 * c^2`.
 * - WHEN `yeeSubBoxElectricCirculation` is called on a `YeeSubBox`, THE evaluators module SHALL accumulate the counter-clockwise boundary loop `oint E . dl` as bottom-minus-top `Ex * dx` plus right-minus-left `Ey * dx`.
 * - WHEN `subBoxEnergyAndBathPower` is called, THE evaluators module SHALL add the exact per-step Dunkel-Hanggi Langevin bath power for in-box `Bound` and `Free` electrons plus all in-box nuclei, and restrict `fermiEnergy` to the same sub-box with node weights `1.0`/`0.5`/`0.25`/`0`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 */

import { slotAnchor, type BondTopology } from '../sim/bonds.js';
import { ElectronBoundState } from '../sim/particles.js';
import { MATERIALS, MaterialCode } from '../sim/scene.js';
import type { SimState } from '../sim/simState.js';
import type { WorldSettings } from '../sim/world.js';
import type { GpuSnapshot } from './state.js';

export interface EvaluatorContext {
  world: WorldSettings;
  materials?: Uint8Array;
  switchOpen?: boolean;
  width: number;
  height: number;
  bonds: Pick<
    BondTopology,
    'spotCount' | 'spotA' | 'spotB' | 'spotDir' | 'spotStiffness' | 'spotFreeingEnergy'
  > &
    Partial<Pick<BondTopology, 'spotCapacity'>>;
  siteToNucleus: Int32Array;
}

export function evaluatorContext(state: SimState): EvaluatorContext {
  return {
    get world() { return state.world; },
    get materials() { return state.scene.materials; },
    get switchOpen() { return state.scene.switchOpen; },
    width: state.scene.width,
    height: state.scene.height,
    get bonds() { return state.bonds; },
    siteToNucleus: state.siteToNucleus,
  };
}

export interface SnapshotEnergy {
  kineticElectrons: number;
  kineticNuclei: number;
  nucleusSprings: number;
  bondPotential: number;
  corePotential: number;
  field: number;
  fermi: number;
  total: number;
}

export interface SnapshotMomentum {
  pxElectrons: number;
  pyElectrons: number;
  pxNuclei: number;
  pyNuclei: number;
}

/** Half-open dual-Yee sub-box in Yee-cell indices: nodes `[i0..i1] x [j0..j1]`. */
export interface YeeSubBox {
  i0: number;
  i1: number;
  j0: number;
  j1: number;
}

export interface SubBoxEnergyAndBath extends SnapshotEnergy {
  bathPower: number;
}

function corePairEnergy(
  ex: number,
  ey: number,
  nuclei: GpuSnapshot['nuclei'],
  k: number,
  world: WorldSettings,
  U0: number,
  invSigma2: number,
  mirrorBoundaryCore: boolean,
): number {
  const isShielded = !!(nuclei.contactShielded && nuclei.contactShielded[k]);
  const rx = ex - nuclei.x[k];
  const ry = ey - nuclei.y[k];
  const distSq = rx * rx + ry * ry;
  if (distSq <= 1e-24) {
    if (!isShielded || mirrorBoundaryCore) {
      return world.latticeScattering === 'displacementOnly' ? 0 : U0;
    }
    return 0;
  }
  if (isShielded && mirrorBoundaryCore) return U0 * Math.exp(-distSq * invSigma2);
  if (isShielded) return 0;

  const UR = U0 * Math.exp(-distSq * invSigma2);
  if (world.latticeScattering === 'displacementOnly') {
    const sx = ex - nuclei.siteX[k];
    const sy = ey - nuclei.siteY[k];
    const r2S = sx * sx + sy * sy;
    const US = U0 * Math.exp(-r2S * invSigma2);
    return UR - US;
  }
  return UR;
}

export function snapshotEnergy(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotEnergy {
  const { electrons, nuclei } = snap;
  const { world, width, height, bonds, siteToNucleus } = ctx;

  let kineticElectrons = 0;
  const me = world.electronMass;
  const invC2 = world.c > 0 ? 1 / (world.c * world.c) : 0;
  for (let i = 0; i < electrons.x.length; i++) {
    if (electrons.bound[i] === ElectronBoundState.Inactive) continue;
    const vx = electrons.vx[i];
    const vy = electrons.vy[i];
    const v2 = vx * vx + vy * vy;
    const gamma = 1 / Math.sqrt(Math.max(1e-7, 1 - v2 * invC2));
    kineticElectrons += (gamma * gamma * me * v2) / (gamma + 1);
  }

  let kineticNuclei = 0;
  for (let k = 0; k < nuclei.x.length; k++) {
    const M = nuclei.mass[k];
    const vx = nuclei.vx[k];
    const vy = nuclei.vy[k];
    kineticNuclei += 0.5 * M * (vx * vx + vy * vy);
  }

  let nucleusSprings = 0;
  const K = world.nucleusSpring;
  for (let k = 0; k < nuclei.x.length; k++) {
    const dx = nuclei.x[k] - nuclei.siteX[k];
    const dy = nuclei.y[k] - nuclei.siteY[k];
    nucleusSprings += 0.5 * K * (dx * dx + dy * dy);
  }

  let bondPotential = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  const maxSlots = 2 * bonds.spotCount;
  for (let i = 0; i < electrons.x.length; i++) {
    if (electrons.bound[i] !== ElectronBoundState.Bound) continue;
    const slot = electrons.slot[i];
    if (slot < 0) continue;
    if (slot >= maxSlots) {
      throw new RangeError(`Bound electron ${i} has slot ${slot} >= 2 * spotCount (${maxSlots})`);
    }
    const spot = Math.floor(slot / 2);
    const kSpot = bonds.spotStiffness[spot];
    const Ef = bonds.spotFreeingEnergy[spot];
    slotAnchor(bonds, nuclei, slot, anc);
    const bx = electrons.x[i] - anc.x;
    const by = electrons.y[i] - anc.y;
    const springU = 0.5 * kSpot * (bx * bx + by * by);
    bondPotential += kSpot > 0 && Ef > 0 ? Ef * (1 - Math.exp(-springU / Ef)) : 0;
  }
  if (bonds.spotCapacity && snap.slotOccupant.length >= maxSlots) {
    const spotCapacity = bonds.spotCapacity;
    for (let sp = 0; sp < bonds.spotCount; sp++) {
      const kSpot = bonds.spotStiffness[sp];
      const Ef = bonds.spotFreeingEnergy[sp];
      if (kSpot <= 0 || Ef <= 0) continue;
      for (let sub = 0; sub < spotCapacity[sp]!; sub++) {
        if (snap.slotOccupant[2 * sp + sub] < 0) bondPotential += Ef;
      }
    }
    if (ctx.materials) {
      const kFermi = Math.max(0, world.fermiPressure ?? 0);
      for (let sp = 0; sp < bonds.spotCount; sp++) {
        const kSpot = bonds.spotStiffness[sp];
        const Ef = bonds.spotFreeingEnergy[sp];
        if (kSpot <= 0 || Ef <= 0) continue;
        const nA = bonds.spotA[sp];
        if (nA < 0) continue;
        const hi = Math.max(0, Math.min(width - 1, Math.floor(nuclei.siteX[nA]!)));
        const hj = Math.max(0, Math.min(height - 1, Math.floor(nuclei.siteY[nA]!)));
        const hostOff = siteStepOffsetTs(ctx.materials, width, height, hi, hj, !!ctx.switchOpen) + kFermi;
        for (let sub = 0; sub < spotCapacity[sp]!; sub++) {
          if (snap.slotOccupant[2 * sp + sub] < 0) bondPotential -= hostOff;
        }
      }
    }
  }

  let corePotential = 0;
  const coreActive = world.coreRepulsion > 0 && world.coreRadius > 0;
  const mirrorBoundaryCore = coreActive && !!world.mirrorBoundaryCore && world.latticeScattering === 'full';
  const invSigma2 = coreActive ? 1 / (world.coreRadius * world.coreRadius) : 0;
  const U0 = world.coreRepulsion;
  for (let i = 0; i < electrons.x.length; i++) {
    if (electrons.bound[i] !== ElectronBoundState.Free) continue;
    const ex = electrons.x[i];
    const ey = electrons.y[i];
    if (ctx.materials) {
      bondPotential += posBandOffsetTs(ctx.materials, width, height, ex, ey, !!ctx.switchOpen);
    }
    if (!coreActive) continue;
    const siteI = Math.floor(ex);
    const siteJ = Math.floor(ey);
    const startI = Math.max(0, siteI - 1);
    const endI = Math.min(width - 1, siteI + 1);
    const startJ = Math.max(0, siteJ - 1);
    const endJ = Math.min(height - 1, siteJ + 1);
    for (let sj = startJ; sj <= endJ; sj++) {
      const rowOffset = sj * width;
      for (let si = startI; si <= endI; si++) {
        const k = siteToNucleus[rowOffset + si];
        if (k >= 0) {
          corePotential += corePairEnergy(ex, ey, nuclei, k, world, U0, invSigma2, mirrorBoundaryCore);
        }
      }
    }
  }

  let sumEx2 = 0;
  for (let i = 0; i < snap.ex.length; i++) {
    sumEx2 += snap.ex[i] * snap.ex[i];
  }
  let sumEy2 = 0;
  for (let i = 0; i < snap.ey.length; i++) {
    sumEy2 += snap.ey[i] * snap.ey[i];
  }
  let sumBz2 = 0;
  for (let i = 0; i < snap.bz.length; i++) {
    sumBz2 += snap.bz[i] * snap.bz[i];
  }
  const eps0 = world.epsilon0;
  const c = world.c;
  const mu0 = 1 / (eps0 * c * c);
  const cellArea = world.dx * world.dx;
  const field = (0.5 * eps0 * (sumEx2 + sumEy2) + (0.5 / mu0) * sumBz2) * cellArea;

  const fermi = fermiEnergy(snap, ctx);
  const total =
    fermi +
    kineticElectrons +
    kineticNuclei +
    nucleusSprings +
    bondPotential +
    corePotential +
    field;

  return {
    kineticElectrons,
    kineticNuclei,
    nucleusSprings,
    bondPotential,
    corePotential,
    field,
    fermi,
    total,
  };
}

export function snapshotTotalCharge(snap: GpuSnapshot): number {
  let q = 0;
  for (let k = 0; k < snap.nuclei.charge.length; k++) {
    q += snap.nuclei.charge[k];
  }
  let activeElectrons = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    if (snap.electrons.bound[i] !== ElectronBoundState.Inactive) activeElectrons++;
  }
  let qPad = 0;
  if (snap.rhoPad && snap.dx !== undefined && snap.dx > 0) {
    const dx2 = snap.dx * snap.dx;
    for (let g = 0; g < snap.rhoPad.length; g++) {
      qPad += snap.rhoPad[g] * dx2;
    }
  }
  return q - activeElectrons + qPad;
}

export function snapshotMomentum(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotMomentum {
  const me = ctx.world.electronMass;
  const invC2 = ctx.world.c > 0 ? 1 / (ctx.world.c * ctx.world.c) : 0;
  let pxElectrons = 0;
  let pyElectrons = 0;
  for (let i = 0; i < snap.electrons.bound.length; i++) {
    const vx = snap.electrons.vx[i];
    const vy = snap.electrons.vy[i];
    const g = 1 / Math.sqrt(Math.max(1e-7, 1 - (vx * vx + vy * vy) * invC2));
    if (snap.electrons.bound[i] !== ElectronBoundState.Inactive) pxElectrons += g * me * vx;
    if (snap.electrons.bound[i] !== ElectronBoundState.Inactive) pyElectrons += g * me * vy;
  }
  let pxNuclei = 0;
  let pyNuclei = 0;
  for (let k = 0; k < snap.nuclei.mass.length; k++) {
    pxNuclei += snap.nuclei.mass[k] * snap.nuclei.vx[k];
    pyNuclei += snap.nuclei.mass[k] * snap.nuclei.vy[k];
  }
  return { pxElectrons, pyElectrons, pxNuclei, pyNuclei };
}

export function poissonResidual(
  phi: ArrayLike<number>,
  rho: ArrayLike<number>,
  nx: number,
  ny: number,
  dx: number,
  eps0: number,
  pinned?: ArrayLike<number>,
): number {
  const stride = nx + 1;
  const dx2OverEps0 = (dx * dx) / eps0;
  let maxRes = 0;
  for (let j = 1; j < ny; j++) {
    const row = j * stride;
    const rowN = (j + 1) * stride;
    const rowS = (j - 1) * stride;
    for (let i = 1; i < nx; i++) {
      const idx = row + i;
      if (pinned && pinned[idx] > 0) continue;
      const axial = phi[rowN + i] + phi[rowS + i] + phi[row + i + 1] + phi[row + i - 1];
      const diagonal = phi[rowN + i + 1] + phi[rowN + i - 1] + phi[rowS + i + 1] + phi[rowS + i - 1];
      const residual = 4 * axial + diagonal + 6 * dx2OverEps0 * rho[idx] - 20 * phi[idx];
      const absRes = Math.abs(residual);
      if (absRes > maxRes) maxRes = absRes;
    }
  }
  return maxRes;
}

export function continuityResidual(
  rho0: Int32Array,
  rho1: Int32Array,
  jx: Int32Array,
  jy: Int32Array,
  nx: number,
  ny: number,
): number {
  const stride = nx + 1;
  let maxRes = 0;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const idx = j * stride + i;
      const jxCurr = i < nx ? jx[j * nx + i] : 0;
      const jxPrev = i > 0 ? jx[j * nx + (i - 1)] : 0;
      const jyCurr = j < ny ? jy[j * stride + i] : 0;
      const jyPrev = j > 0 ? jy[(j - 1) * stride + i] : 0;
      const residual = (rho1[idx] - rho0[idx]) + (jxCurr - jxPrev) + (jyCurr - jyPrev);
      const absRes = Math.abs(residual);
      if (absRes > maxRes) maxRes = absRes;
    }
  }
  return maxRes;
}

function subBoxDims(ctx: EvaluatorContext): {
  dx: number;
  nx: number;
  ny: number;
  eps0: number;
  c: number;
} {
  const dx = ctx.world.dx;
  return {
    dx,
    nx: Math.round(ctx.width / dx),
    ny: Math.round(ctx.height / dx),
    eps0: ctx.world.epsilon0,
    c: ctx.world.c,
  };
}

function assertSubBox(box: YeeSubBox, nx: number, ny: number): void {
  if (!(box.i0 >= 1 && box.i0 < box.i1 && box.i1 < nx && box.j0 >= 1 && box.j0 < box.j1 && box.j1 < ny)) {
    throw new RangeError(
      `YeeSubBox must satisfy 1 <= i0 < i1 < nx and 1 <= j0 < j1 < ny (nx=${nx}, ny=${ny}, ${box.i0},${box.i1},${box.j0},${box.j1})`,
    );
  }
}

/**
 * Exact discrete dual-Yee-face inward Poynting power `oint S . n dA` through a sub-box
 * boundary, using two-cell-averaged `Bz` on every full face and `S = (E x B) / mu0` with
 * `1 / mu0 = eps0 * c^2`.
 */
export function yeeSubBoxInwardPoyntingPower(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): number {
  const { dx, nx, ny, eps0, c } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const invMu0 = eps0 * c * c;
  const { i0, i1, j0, j1 } = box;
  const strideEy = nx + 1;
  let flux = 0;
  for (let i = i0; i < i1; i++) {
    const exBot = snap.ex[j0 * nx + i]!;
    const bzBotAvg = 0.5 * (snap.bz[j0 * nx + i]! + snap.bz[(j0 - 1) * nx + i]!);
    flux += -invMu0 * exBot * bzBotAvg * dx;
    const exTop = snap.ex[j1 * nx + i]!;
    const bzTopAvg = 0.5 * (snap.bz[j1 * nx + i]! + snap.bz[(j1 - 1) * nx + i]!);
    flux += invMu0 * exTop * bzTopAvg * dx;
  }
  for (let j = j0; j < j1; j++) {
    const eyLeft = snap.ey[j * strideEy + i0]!;
    const bzLeftAvg = 0.5 * (snap.bz[j * nx + i0]! + snap.bz[j * nx + i0 - 1]!);
    flux += invMu0 * eyLeft * bzLeftAvg * dx;
    const eyRight = snap.ey[j * strideEy + i1]!;
    const bzRightAvg = 0.5 * (snap.bz[j * nx + i1]! + snap.bz[j * nx + i1 - 1]!);
    flux += -invMu0 * eyRight * bzRightAvg * dx;
  }
  return flux;
}

/**
 * Boundary-trapezoid electromagnetic energy `0.5 * (eps0 * (Ex^2 + Ey^2) + eps0 * c^2 * Bz^2) * dx^2`
 * inside a dual-Yee sub-box; shared boundary faces count with weight `0.5`.
 */
export function yeeSubBoxEmEnergy(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): number {
  const { dx, nx, ny, eps0, c } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const { i0, i1, j0, j1 } = box;
  const strideEy = nx + 1;
  let sumEx2 = 0;
  for (let j = j0; j <= j1; j++) {
    const w = j === j0 || j === j1 ? 0.5 : 1.0;
    for (let i = i0; i < i1; i++) {
      const ex = snap.ex[j * nx + i]!;
      sumEx2 += w * ex * ex;
    }
  }
  let sumEy2 = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const wy = i === i0 || i === i1 ? 0.5 : 1.0;
      const ey = snap.ey[j * strideEy + i]!;
      sumEy2 += wy * ey * ey;
    }
  }
  let sumBz2 = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const bz = snap.bz[j * nx + i]!;
      sumBz2 += bz * bz;
    }
  }
  return 0.5 * (eps0 * (sumEx2 + sumEy2) + eps0 * c * c * sumBz2) * (dx * dx);
}

/**
 * Discrete magnetic flux `Phi_B = sum(Bz) * dx^2` through the Yee cells of a
 * dual-Yee sub-box, paired with `yeeSubBoxElectricCirculation` for the discrete
 * Faraday balance `(Phi_B^{k+1} - Phi_B^k) / dt + 0.5 * (C^k + C^{k+1}) = O(dt^2)`.
 */
export function yeeSubBoxMagneticFlux(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): number {
  const { dx, nx, ny } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const { i0, i1, j0, j1 } = box;
  let sumBz = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      sumBz += snap.bz[j * nx + i]!;
    }
  }
  return sumBz * (dx * dx);
}

/**
 * Magnetic energy `U_B = 0.5 / mu0 * int Bz^2 dA` inside a dual-Yee sub-box with
 * `1 / mu0 = eps0 * c^2` and one Yee cell per `bz` sample.
 */
export function yeeSubBoxMagneticEnergy(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): number {
  const { dx, nx, ny, eps0, c } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const { i0, i1, j0, j1 } = box;
  let sumBzSq = 0;
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const bz = snap.bz[j * nx + i]!;
      sumBzSq += bz * bz;
    }
  }
  return 0.5 * eps0 * c * c * sumBzSq * (dx * dx);
}

/**
 * Counter-clockwise discrete electric circulation `C(E) = oint E . dl` around
 * the boundary of a dual-Yee sub-box, using bottom/top `Ex` rows and left/right
 * `Ey` columns.
 */
export function yeeSubBoxElectricCirculation(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): number {
  const { dx, nx, ny } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const { i0, i1, j0, j1 } = box;
  const strideEy = nx + 1;
  let circ = 0;
  for (let i = i0; i < i1; i++) {
    circ += (snap.ex[j0 * nx + i]! - snap.ex[j1 * nx + i]!) * dx;
  }
  for (let j = j0; j < j1; j++) {
    circ += (snap.ey[j * strideEy + i1]! - snap.ey[j * strideEy + i0]!) * dx;
  }
  return circ;
}

/**
 * Sub-box matter + field + Fermi energy and the exact per-step Langevin bath power
 * (Dunkel-Hanggi splitting mirrored from `thermostatElectrons` / `thermostatNuclei`).
 */
export function subBoxEnergyAndBathPower(
  snap: GpuSnapshot,
  ctx: EvaluatorContext,
  box: YeeSubBox,
): SubBoxEnergyAndBath {
  const { dx, nx, ny } = subBoxDims(ctx);
  assertSubBox(box, nx, ny);
  const { electrons, nuclei } = snap;
  const { world, width, height, bonds, siteToNucleus } = ctx;
  const c = world.c;
  const invC2 = c > 0 ? 1 / (c * c) : 0;
  const me = world.electronMass;
  const x0 = box.i0 * dx;
  const x1 = box.i1 * dx;
  const y0 = box.j0 * dx;
  const y1 = box.j1 * dx;
  const inBox = (px: number, py: number): boolean =>
    px >= x0 && px < x1 && py >= y0 && py < y1;

  const bathRate = world.heatExchangeRate;
  const bathT = world.surroundingsTemperature;
  const dt = world.dt;
  const bathActive = bathRate > 0 && dt > 0;
  const ghNodes = [-Math.sqrt(3), 0, Math.sqrt(3)];
  const ghWeights = [1 / 6, 2 / 3, 1 / 6];

  let kineticElectrons = 0;
  let bondPotential = 0;
  let corePotential = 0;
  let pBathElec = 0;

  const mirrorBoundaryCore = !!world.mirrorBoundaryCore && world.latticeScattering === 'full';
  const invSigma2 = world.coreRadius > 0 ? 1 / (world.coreRadius * world.coreRadius) : 0;
  const U0 = world.coreRepulsion;
  const maxSlots = 2 * bonds.spotCount;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };

  for (let p = 0; p < electrons.x.length; p++) {
    const bState = electrons.bound[p]!;
    if (bState === ElectronBoundState.Inactive) continue;
    const ex = electrons.x[p]!;
    const ey = electrons.y[p]!;
    if (!inBox(ex, ey)) continue;
    const vx = electrons.vx[p]!;
    const vy = electrons.vy[p]!;
    const v2 = vx * vx + vy * vy;
    const gam0 = invC2 > 0 ? 1 / Math.sqrt(Math.max(1e-7, 1 - v2 * invC2)) : 1;
    const u0x = gam0 * vx;
    const u0y = gam0 * vy;
    const ke0 = (me * (u0x * u0x + u0y * u0y)) / (gam0 + 1);
    kineticElectrons += ke0;

    if (bState === ElectronBoundState.Bound) {
      const slot = electrons.slot[p]!;
      if (slot >= 0) {
        if (slot >= maxSlots) {
          throw new RangeError(`Bound electron ${p} has slot ${slot} >= 2 * spotCount (${maxSlots})`);
        }
        const spot = Math.floor(slot / 2);
        const kSub = bonds.spotStiffness[spot]!;
        const efSub = bonds.spotFreeingEnergy[spot]!;
        slotAnchor(bonds, nuclei, slot, anc);
        const bx = ex - anc.x;
        const by = ey - anc.y;
        const springSub = 0.5 * kSub * (bx * bx + by * by);
        bondPotential += kSub > 0 && efSub > 0 ? efSub * (1 - Math.exp(-springSub / efSub)) : 0;
      }
    } else if (bState === ElectronBoundState.Free) {
      if (ctx.materials) {
        bondPotential += posBandOffsetTs(ctx.materials, width, height, ex, ey, !!ctx.switchOpen);
      }
      if (U0 > 0 && world.coreRadius > 0) {
        const siteI = Math.floor(ex);
        const siteJ = Math.floor(ey);
        const startI = Math.max(0, siteI - 1);
        const endI = Math.min(width - 1, siteI + 1);
        const startJ = Math.max(0, siteJ - 1);
        const endJ = Math.min(height - 1, siteJ + 1);
        for (let sj = startJ; sj <= endJ; sj++) {
          for (let si = startI; si <= endI; si++) {
            const k = siteToNucleus[sj * width + si]!;
            if (k >= 0) {
              corePotential += corePairEnergy(ex, ey, nuclei, k, world, U0, invSigma2, mirrorBoundaryCore);
            }
          }
        }
      }
    }

    if (
      bathActive &&
      (bState === ElectronBoundState.Bound || bState === ElectronBoundState.Free)
    ) {
      const gammaEff = bathRate / gam0;
      const gDt = gammaEff * dt;
      const damping = gDt < 0.02 ? 1 - gDt : Math.exp(-gDt);
      const factor = gDt < 0.02 ? 2 * bathRate * bathT * dt : (1 - damping * damping) * gam0 * bathT;
      const sigmaU = factor > 0 && me > 0 ? Math.sqrt(factor / me) : 0;
      let expectedKe1 = 0;
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          const u1x = u0x * damping + sigmaU * ghNodes[a]!;
          const u1y = u0y * damping + sigmaU * ghNodes[b]!;
          const u1Sq = u1x * u1x + u1y * u1y;
          const gam1 = c > 0 ? Math.sqrt(1 + u1Sq * invC2) : 1;
          expectedKe1 += ghWeights[a]! * ghWeights[b]! * ((me * u1Sq) / (gam1 + 1));
        }
      }
      pBathElec += (ke0 - expectedKe1) / dt;
    }
  }

  if (bonds.spotCapacity && snap.slotOccupant.length >= maxSlots) {
    const spotCapacity = bonds.spotCapacity;
    for (let spSub = 0; spSub < bonds.spotCount; spSub++) {
      const kSubSpot = bonds.spotStiffness[spSub]!;
      const efSubSpot = bonds.spotFreeingEnergy[spSub]!;
      if (kSubSpot <= 0 || efSubSpot <= 0) continue;
      for (let sLocal = 0; sLocal < spotCapacity[spSub]!; sLocal++) {
        if (snap.slotOccupant[2 * spSub + sLocal]! >= 0) continue;
        slotAnchor(bonds, nuclei, 2 * spSub + sLocal, anc);
        if (inBox(anc.x, anc.y)) bondPotential += efSubSpot;
      }
    }
  }

  let kineticNuclei = 0;
  let nucleusSprings = 0;
  let pBathNuc = 0;
  const springK = world.nucleusSpring;
  for (let k = 0; k < nuclei.x.length; k++) {
    const siteX = nuclei.siteX[k]!;
    const siteY = nuclei.siteY[k]!;
    if (!inBox(siteX, siteY)) continue;
    const M = nuclei.mass[k]!;
    const nvx = nuclei.vx[k]!;
    const nvy = nuclei.vy[k]!;
    const keN = 0.5 * M * (nvx * nvx + nvy * nvy);
    kineticNuclei += keN;
    const nucDx = nuclei.x[k]! - siteX;
    const nucDy = nuclei.y[k]! - siteY;
    nucleusSprings += 0.5 * springK * (nucDx * nucDx + nucDy * nucDy);
    if (bathActive) {
      const gDtNuc = bathRate * dt;
      const dNuc = gDtNuc < 0.02 ? 1 - gDtNuc : Math.exp(-gDtNuc);
      const factorNuc = gDtNuc < 0.02 ? 2 * bathRate * bathT * dt : (1 - dNuc * dNuc) * bathT;
      pBathNuc += ((1 - dNuc * dNuc) * keN - factorNuc) / dt;
    }
  }

  const field = yeeSubBoxEmEnergy(snap, ctx, box);
  const fermi = fermiEnergy(snap, ctx, box);
  const bathPower = pBathElec + pBathNuc;
  const total =
    fermi +
    kineticElectrons +
    kineticNuclei +
    nucleusSprings +
    bondPotential +
    corePotential +
    field;

  return {
    kineticElectrons,
    kineticNuclei,
    nucleusSprings,
    bondPotential,
    corePotential,
    field,
    fermi,
    total,
    bathPower,
  };
}

const roundHalfEven = (x: number): number => {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
};

function isConductorCodeTs(code: number, switchOpen: boolean): boolean {
  if (code <= 0 || (code === MaterialCode.Switch && switchOpen)) return false;
  const mat = MATERIALS[code as MaterialCode];
  return Boolean(mat) && Boolean(mat.hasNucleus) && mat.bondSlots === 0 && mat.valenceElectrons > 0;
}

function isSemiconductorCodeTs(code: number): boolean {
  if (code <= 0 || code > 8) return false;
  const mat = MATERIALS[code as MaterialCode];
  return Boolean(mat) && mat.bondSlots > 0 && mat.bondStiffness > 0 && mat.bindingEnergy < 3.5;
}

function isNDopedCodeTs(code: number): boolean {
  if (!isSemiconductorCodeTs(code)) return false;
  const mat = MATERIALS[code as MaterialCode]!;
  return mat.valenceElectrons > mat.bondSlots;
}

function isPAcceptorCodeTs(code: number): boolean {
  if (!isSemiconductorCodeTs(code)) return false;
  const mat = MATERIALS[code as MaterialCode]!;
  return mat.valenceElectrons < mat.bondSlots;
}

function isIntrinsicHostCodeTs(code: number): boolean {
  if (!isSemiconductorCodeTs(code)) return false;
  const mat = MATERIALS[code as MaterialCode]!;
  return mat.valenceElectrons === mat.bondSlots;
}

function isSparseDopantSiteTs(
  materials: Uint8Array,
  width: number,
  height: number,
  i: number,
  j: number,
): number {
  if (i < 0 || i >= width || j < 0 || j >= height) return 0;
  const mc = materials[j * width + i]!;
  if (!isSemiconductorCodeTs(mc)) return 0;
  const mat = MATERIALS[mc as MaterialCode]!;
  if (mat.valenceElectrons === mat.bondSlots) return 0;
  let same = 0;
  if (i + 1 < width && materials[j * width + i + 1] === mc) same++;
  if (i - 1 >= 0 && materials[j * width + i - 1] === mc) same++;
  if (j + 1 < height && materials[(j + 1) * width + i] === mc) same++;
  if (j - 1 >= 0 && materials[(j - 1) * width + i] === mc) same++;
  if (same >= 2) return 0;
  return mat.valenceElectrons > mat.bondSlots ? 1 : -1;
}

function effectiveHostCodeTs(
  materials: Uint8Array,
  width: number,
  height: number,
  i: number,
  j: number,
): number {
  if (i < 0 || i >= width || j < 0 || j >= height) return -1;
  const code = materials[j * width + i]!;
  if (!isIntrinsicHostCodeTs(code)) return code;
  let nSparse = 0;
  let pSparse = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      if (di === 0 && dj === 0) continue;
      const sd = isSparseDopantSiteTs(materials, width, height, i + di, j + dj);
      if (sd > 0) nSparse++;
      else if (sd < 0) pSparse++;
    }
  }
  if (nSparse > pSparse) return MaterialCode.Donor;
  if (pSparse > nSparse) return MaterialCode.Acceptor;
  if (nSparse > 0) return 9;
  return code;
}

function siteStepOffsetTs(
  materials: Uint8Array,
  width: number,
  height: number,
  i: number,
  j: number,
  switchOpen: boolean,
): number {
  const code = effectiveHostCodeTs(materials, width, height, i, j);
  if (code <= 0) return 0;
  if (code === MaterialCode.Switch) return switchOpen ? 6 : 0;
  if (code === 9) {
    return 0.5 * (MATERIALS[MaterialCode.Donor].energyOffset + MATERIALS[MaterialCode.Acceptor].energyOffset);
  }
  return MATERIALS[code as MaterialCode]?.energyOffset ?? 0;
}

const BAND_COLLAR_WIDTH = 0.22;

function semiNeighborOffsetTs(
  materials: Uint8Array,
  width: number,
  height: number,
  i: number,
  j: number,
): number {
  if (i < 0 || i >= width || j < 0 || j >= height) return -1e30;
  const hc = effectiveHostCodeTs(materials, width, height, i, j);
  if (!isSemiconductorCodeTs(hc)) return -1e30;
  return MATERIALS[hc as MaterialCode]?.energyOffset ?? 0;
}

function posBandOffsetTs(
  materials: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  switchOpen: boolean,
): number {
  const ci = Math.floor(x);
  const cj = Math.floor(y);
  const hc = effectiveHostCodeTs(materials, width, height, ci, cj);
  if (
    ci < 0 || ci >= width ||
    cj < 0 || cj >= height ||
    !isSemiconductorCodeTs(hc)
  ) {
    return siteStepOffsetTs(materials, width, height, ci, cj, switchOpen);
  }
  const eSelf = MATERIALS[hc as MaterialCode]!.energyOffset;
  const fx = Math.max(0, Math.min(1, x - ci));
  const fy = Math.max(0, Math.min(1, y - cj));
  const sx = fx >= 0.5 ? 1 : -1;
  const sy = fy >= 0.5 ? 1 : -1;
  const dx = Math.min(fx, 1 - fx);
  const dy = Math.min(fy, 1 - fy);
  if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) return eSelf;
  const ux = Math.max(0, Math.min(1, (BAND_COLLAR_WIDTH - dx) / BAND_COLLAR_WIDTH));
  const uy = Math.max(0, Math.min(1, (BAND_COLLAR_WIDTH - dy) / BAND_COLLAR_WIDTH));
  const ax = ux * ux * (3 - 2 * ux);
  const ay = uy * uy * (3 - 2 * uy);
  const m00 = eSelf;
  const m10 = Math.max(eSelf, semiNeighborOffsetTs(materials, width, height, ci + sx, cj));
  const m01 = Math.max(eSelf, semiNeighborOffsetTs(materials, width, height, ci, cj + sy));
  const m11 = Math.max(
    Math.max(m10, m01),
    semiNeighborOffsetTs(materials, width, height, ci + sx, cj + sy),
  );
  if (m10 === m00 && m01 === m00 && m11 === m00) return m00;
  return (
    (1 - ax) * (1 - ay) * m00 +
    ax * (1 - ay) * m10 +
    (1 - ax) * ay * m01 +
    ax * ay * m11
  );
}

function fermiSiteDeficitTs(
  materials: Uint8Array,
  width: number,
  height: number,
  i: number,
  j: number,
): number {
  const code = effectiveHostCodeTs(materials, width, height, i, j);
  if (code === 9) return 0.875;
  if (!isSemiconductorCodeTs(code)) return 0;
  if (isNDopedCodeTs(code)) return 0.75;
  return 1.0;
}

function fermiSitePassTs(code: number, switchOpen: boolean): boolean {
  if (code <= 0) return false;
  const mat = MATERIALS[code as MaterialCode];
  if (!mat) return false;
  const conductor =
    !(code === MaterialCode.Switch && switchOpen) &&
    Boolean(mat.hasNucleus) &&
    mat.bondSlots === 0 &&
    mat.valenceElectrons > 0;
  const semi = mat.bondSlots > 0 && mat.bondStiffness > 0 && mat.bindingEnergy < 3.5;
  return conductor || semi;
}

/**
 * Evaluates the free-electron pair Fermi energy `U_F = K/2 * sum_g invA_g * (Q_g^2 - sum_p w_pg^2)`
 * in Float64 using snapped CIC weights and walkable dual node areas `A_g = m_g / (4 * kN^2)`.
 * An optional `box` restricts the node sum with trapezoidal weights (1.0 interior, 0.5 on box
 * edges, 0.25 on box corners, 0 outside).
 */
export function fermiEnergy(snap: GpuSnapshot, ctx: EvaluatorContext, box?: YeeSubBox): number {
  const K = ctx.world.fermiPressure ?? 0;
  if (!(K > 0) || !ctx.materials) return 0;
  const dx = ctx.world.dx;
  const kN = Math.max(2, Math.round(1 / dx));
  const W = ctx.width;
  const H = ctx.height;
  const nx = Math.round(W / dx);
  const ny = Math.round(H / dx);
  const stride = nx + 1;
  const pass = (I: number, J: number): number =>
    I < 0 || J < 0 || I >= W || J >= H ? 0 : fermiSitePassTs(ctx.materials![J * W + I]!, !!ctx.switchOpen) ? 1 : 0;
  const invQ = 4 * kN * kN;
  const invA = new Float64Array(stride * (ny + 1));
  const defNode = new Float64Array(stride * (ny + 1));
  const mat = ctx.materials!;
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const L = i <= 0 ? -1 : Math.floor((i - 1) / kN), R = Math.floor(i / kN);
      const B = j <= 0 ? -1 : Math.floor((j - 1) / kN), T = Math.floor(j / kN);
      const pLB = pass(L, B), pRB = pass(R, B), pLT = pass(L, T), pRT = pass(R, T);
      const m = pLB + pRB + pLT + pRT;
      let nodeWeight = 1.0;
      if (box) {
        if (i < box.i0 || i > box.i1 || j < box.j0 || j > box.j1) {
          nodeWeight = 0.0;
        } else {
          const onI = i === box.i0 || i === box.i1;
          const onJ = j === box.j0 || j === box.j1;
          nodeWeight = onI && onJ ? 0.25 : onI || onJ ? 0.5 : 1.0;
        }
      }
      invA[j * stride + i] = m > 0 ? (invQ / m) * nodeWeight : 0;
      defNode[j * stride + i] =
        m > 0
          ? ((pLB * fermiSiteDeficitTs(mat, W, H, L, B) +
              pRB * fermiSiteDeficitTs(mat, W, H, R, B) +
              pLT * fermiSiteDeficitTs(mat, W, H, L, T) +
              pRT * fermiSiteDeficitTs(mat, W, H, R, T)) /
              m) *
            nodeWeight
          : 0;
    }
  }
  const Q = new Float64Array(stride * (ny + 1));
  let self = 0;
  const { electrons } = snap;
  for (let p = 0; p < electrons.x.length; p++) {
    if (electrons.bound[p] !== ElectronBoundState.Free) continue;
    const u1 = roundHalfEven(Math.fround(Math.fround(electrons.x[p]! * kN) * 256)) / 256;
    const v1 = roundHalfEven(Math.fround(Math.fround(electrons.y[p]! * kN) * 256)) / 256;
    const i0 = Math.floor(u1);
    const j0 = Math.floor(v1);
    const fx = u1 - i0;
    const fy = v1 - j0;
    const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
    for (let k = 0; k < 4; k++) {
      const ii = i0 + (k & 1);
      const jj = j0 + (k >> 1);
      if (ii < 0 || jj < 0 || ii > nx || jj > ny) continue;
      const g = jj * stride + ii;
      Q[g] += w[k]!;
      self += w[k]! * w[k]! * invA[g]!;
    }
  }
  let sum = 0;
  for (let g = 0; g < Q.length; g++) sum += Q[g]! * Q[g]! * invA[g]! + 2 * Q[g]! * defNode[g]!;
  return 0.5 * K * (sum - self);
}
