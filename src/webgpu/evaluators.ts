/**
 * @module src/webgpu/evaluators.ts — Standalone Float64 GPU snapshot and stencil evaluators for energy, total charge, momentum, 9-point Mehrstellen Poisson residuals, and integer Esirkepov continuity residuals.
 * @scope Owns `EvaluatorContext`, `evaluatorContext`, `SnapshotEnergy`, `SnapshotMomentum`, `snapshotEnergy`, `fermiEnergy`, `snapshotTotalCharge`, `snapshotMomentum`, `poissonResidual`, and `continuityResidual`.
 * @anti-scope Must never import `Engine` or `coreInteraction` from `src/sim/`; must never run during interactive browser playback frames.
 * @invariants
 * - WHEN `evaluatorContext(state)` is called on a `SimState`, THE evaluators module SHALL expose `world`, `materials`, `switchOpen`, and `bonds` via live getters on `state` so a context created before `morphSceneCells` or switch changes reflects the live topology.
 * - WHEN `snapshotEnergy` is called on a `GpuSnapshot` and `EvaluatorContext`, THE evaluators module SHALL accumulate cancellation-free relativistic `kineticElectrons` (`(gamma * gamma * me * v^2) / (gamma + 1)` with `gamma = 1 / sqrt(max(1e-7, 1 - v^2 / c^2))` when `c > 0`), Newtonian `kineticNuclei`, `nucleusSprings`, `bondPotential`, `corePotential`, `field`, `fermi` (`0` when `materials` is absent or `fermiPressure <= 0`, otherwise `K/2 * sum_g invA_g * (Q_g^2 - sum_p w_pg^2)` over free electrons with snapped CIC weights), and `total` in `Float64`, throwing a `RangeError` if a bound electron's `slot` is at or above `2 * bonds.spotCount`.
 * - WHEN `snapshotTotalCharge` is called on a `GpuSnapshot`, THE evaluators module SHALL return the sum of nuclear charges minus the count of non-`Inactive` electrons plus continuous pad reservoir charge `sum(rhoPad) * dx^2` when `snap.rhoPad` and `snap.dx > 0` are present.
 * - WHEN `snapshotMomentum` is called on a `GpuSnapshot` and `EvaluatorContext`, THE evaluators module SHALL return relativistic electron momentum (`gamma * me * v`) and Newtonian nuclear momentum (`M * v`) components excluding `Inactive` electrons.
 * - WHEN `poissonResidual` is called on an isolated Mehrstellen potential array, THE evaluators module SHALL return the maximum absolute unnormalised 9-point residual `|4 * axial + diagonal + 6 * (dx^2 / eps0) * rho[idx] - 20 * phi[idx]|` over interior nodes where `!(pinned && pinned[idx] > 0)`.
 * - WHEN `continuityResidual` is called on integer `accum` slices `rho0`, `rho1`, `jx`, and `jy`, THE evaluators module SHALL return the maximum absolute discrete continuity residual `|(rho1 - rho0) + (jxCurr - jxPrev) + (jyCurr - jyPrev)|` across all `(nx + 1) * (ny + 1)` nodes with out-of-bounds faces treated as `0`.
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
  bonds: Pick<BondTopology, 'spotCount' | 'spotA' | 'spotB' | 'spotDir' | 'spotStiffness' | 'spotFreeingEnergy'>;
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
    bondPotential += Math.min(springU, Ef);
  }

  let corePotential = 0;
  if (world.coreRepulsion > 0 && world.coreRadius > 0) {
    const mirrorBoundaryCore = !!world.mirrorBoundaryCore && world.latticeScattering === 'full';
    const invSigma2 = 1 / (world.coreRadius * world.coreRadius);
    const U0 = world.coreRepulsion;
    for (let i = 0; i < electrons.x.length; i++) {
      if (electrons.bound[i] !== ElectronBoundState.Free) continue;
      const ex = electrons.x[i];
      const ey = electrons.y[i];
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

const roundHalfEven = (x: number): number => {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
};

function fermiSitePassTs(code: number, switchOpen: boolean): boolean {
  if (code <= 0) return false;
  const mat = MATERIALS[code as MaterialCode];
  if (!mat) return false;
  const conductor =
    !(code === MaterialCode.Switch && switchOpen) &&
    Boolean(mat.hasNucleus) &&
    mat.bondSlots === 0 &&
    mat.valenceElectrons > 0;
  const semi = mat.bondSlots > 0 && mat.bondStiffness > 0 && mat.bindingEnergy < 3.0;
  return conductor || semi;
}

/**
 * Evaluates the free-electron pair Fermi energy `U_F = K/2 * sum_g invA_g * (Q_g^2 - sum_p w_pg^2)`
 * in Float64 using snapped CIC weights and walkable dual node areas `A_g = m_g / (4 * kN^2)`.
 */
export function fermiEnergy(snap: GpuSnapshot, ctx: EvaluatorContext): number {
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
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const L = i <= 0 ? -1 : Math.floor((i - 1) / kN), R = Math.floor(i / kN);
      const B = j <= 0 ? -1 : Math.floor((j - 1) / kN), T = Math.floor(j / kN);
      const m = pass(L, B) + pass(R, B) + pass(L, T) + pass(R, T);
      invA[j * stride + i] = m > 0 ? invQ / m : 0;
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
  for (let g = 0; g < Q.length; g++) sum += Q[g]! * Q[g]! * invA[g]!;
  return 0.5 * K * (sum - self);
}
