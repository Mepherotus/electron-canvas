/**
 * @module src/sim/forces.ts — Evaluates Boris velocity integration, soft-core electron-nucleus pseudopotentials, Fermi degeneracy pressure, and elastic material boundary crossings.
 * @scope Owns `borisPush`, `coreInteraction`, `fermiDegeneracyForce`, `crossMaterialBoundary`, `clampElectronSpeed`, `transitionDelta`, `materialTransitionDelta`, `siteTransitionDelta`, `baseMaterialOffset`, and boundary constants (`EDGE_EPS`, `MAX_FREE_ELECTRON_SPEED`, `MAX_FERMI_FORCE`).
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never introduce empirical Drude collision-rate damping knobs, optical phonon drag, inelastic wall restitution, or artificial boundary core repulsion; must never violate Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`); must never allocate heap objects inside force evaluation or boundary reflection functions.
 * @invariants
 * - THE forces module SHALL conserve kinetic energy `0.5 * m * (vx^2 + vy^2)` to machine precision during magnetic rotation in `borisPush` when `Ex === 0` and `Ey === 0`.
 * - WHEN `coreInteraction` is called, THE forces module SHALL enforce exact Hamiltonian canonical forces (`Fe = -dU/dr_e = fR - fS` and `Fn = -dU/dR_k = -fR`, with `+fS` absorbed by the fixed crystal frame `s_k` in `'displacementOnly'` mode and `Fn = -Fe = -fR` in `'full'` mode).
 * - WHEN `junctionBarriers` is enabled, THE forces module SHALL enforce the +1.0 eV barrier for conductor-to-P-doped transitions in `transitionDelta` while keeping ohmic and intra-semiconductor transitions barrier-free.
 * - IF a free electron encounters an impassable material potential barrier (`eKinNormal <= delta`), THEN THE forces module SHALL reflect the coordinate elastically and specularly back into `[iOld + EDGE_EPS, iOld + 1 - EDGE_EPS]` so floating-point rounding never leaks the particle across the cell edge.
 * - WHEN `fermiDegeneracyForce` is evaluated, THE forces module SHALL bilinearly interpolate the 3x3 Sobel-smoothed centered charge gradients at the 4 corners of cell `(i0, j0)` (clamping neighbor coordinates to `[0, nx]` x `[0, ny]`) to eliminate 45-degree Nyquist checkerboard modes and single-node self-force.
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 * @see ../../docs/adr/0018-explicit-solver-regime-configuration.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

import type { WorldSettings } from './world.js';
import type { FieldGrid } from './field.js';
import {
  type Scene,
  siteMaterial,
  MaterialCode,
} from './scene.js';
import { MATERIALS } from './materials.js';
import type { Nuclei } from './particles.js';

export const EDGE_EPS = 1e-4;
export const MAX_FREE_ELECTRON_SPEED = 3.4;
export const MAX_FERMI_FORCE = 0.5;

export function fermiDegeneracyForce(
  ex: number,
  ey: number,
  g: FieldGrid,
  kDeg: number,
  out: { x: number; y: number },
): void {
  if (kDeg <= 0) {
    out.x = 0;
    out.y = 0;
    return;
  }
  const dx = g.dx;
  const u = ex / dx;
  const v = ey / dx;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fx = u - i0;
  const fy = v - j0;

  if (i0 < 0 || i0 >= g.nx || j0 < 0 || j0 >= g.ny) {
    out.x = 0;
    out.y = 0;
    return;
  }

  const stride = g.nx + 1;
  const i1 = i0 + 1;
  const j1 = j0 + 1;
  const row0 = j0 * stride;
  const row1 = j1 * stride;
  const rho = g.rho;

  const r00 = rho[row0 + i0];
  const r10 = rho[row0 + i1];
  const r01 = rho[row1 + i0];
  const r11 = rho[row1 + i1];

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  // Bilinear interpolation of rho
  const localRho = w00 * r00 + w10 * r10 + w01 * r01 + w11 * r11;

  if (localRho >= 0) {
    out.x = 0;
    out.y = 0;
    return;
  }

  // Bilinear interpolation of 3x3 Sobel-smoothed centered gradients at the 4 cell corners
  const im1 = i0 > 0 ? i0 - 1 : 0;
  const ip2 = i1 < g.nx ? i1 + 1 : g.nx;
  const rowM1 = (j0 > 0 ? j0 - 1 : 0) * stride;
  const row2 = (j1 < g.ny ? j1 + 1 : g.ny) * stride;

  const rmm = rho[rowM1 + im1];
  const r0m = rho[rowM1 + i0];
  const r1m = rho[rowM1 + i1];
  const r2m = rho[rowM1 + ip2];

  const rm0 = rho[row0 + im1];
  const r20 = rho[row0 + ip2];

  const rm1 = rho[row1 + im1];
  const r21 = rho[row1 + ip2];

  const rm2 = rho[row2 + im1];
  const r02 = rho[row2 + i0];
  const r12 = rho[row2 + i1];
  const r22 = rho[row2 + ip2];

  const gx00 = (r1m - rmm) + 2 * (r10 - rm0) + (r11 - rm1);
  const gy00 = (rm1 - rmm) + 2 * (r01 - r0m) + (r11 - r1m);

  const gx10 = (r2m - r0m) + 2 * (r20 - r00) + (r21 - r01);
  const gy10 = (r01 - r0m) + 2 * (r11 - r1m) + (r21 - r2m);

  const gx01 = (r10 - rm0) + 2 * (r11 - rm1) + (r12 - rm2);
  const gy01 = (rm2 - rm0) + 2 * (r02 - r00) + (r12 - r10);

  const gx11 = (r20 - r00) + 2 * (r21 - r01) + (r22 - r02);
  const gy11 = (r02 - r00) + 2 * (r12 - r10) + (r22 - r20);

  const inv8Dx = 1 / (8 * dx);
  const drhoDx = (w00 * gx00 + w10 * gx10 + w01 * gx01 + w11 * gx11) * inv8Dx;
  const drhoDy = (w00 * gy00 + w10 * gy10 + w01 * gy01 + w11 * gy11) * inv8Dx;

  // F_deg = -K_deg * max(0, -rho) * grad(-rho) = +K_deg * (-rho) * grad(rho)
  const excess = -localRho;
  const rawFx = kDeg * excess * drhoDx;
  const rawFy = kDeg * excess * drhoDy;
  const fMagSq = rawFx * rawFx + rawFy * rawFy;
  if (fMagSq > MAX_FERMI_FORCE * MAX_FERMI_FORCE) {
    const scale = MAX_FERMI_FORCE / Math.sqrt(fMagSq);
    out.x = rawFx * scale;
    out.y = rawFy * scale;
  } else {
    out.x = rawFx;
    out.y = rawFy;
  }
}

export function clampElectronSpeed(
  v: { x: number; y: number },
  maxSpeed: number = MAX_FREE_ELECTRON_SPEED,
): void {
  const speedSq = v.x * v.x + v.y * v.y;
  if (speedSq > maxSpeed * maxSpeed) {
    const scale = maxSpeed / Math.sqrt(speedSq);
    v.x *= scale;
    v.y *= scale;
  }
}

/**
 * Boris pusher integrating q/m * (E + v x B) over time step dt.
 * When speed-of-light `c > 0` is supplied, integrates in relativistic proper-velocity
 * space `u = gamma * v` so coordinate speed `|v| < c` is naturally bounded.
 * When `c` is omitted or `<= 0`, executes exact classical Boris integration.
 * Directly mutates velocity vector v = { x, y }.
 */
export function borisPush(
  v: { x: number; y: number },
  ex: number,
  ey: number,
  bz: number,
  qm: number,
  dt: number,
  c?: number,
): void {
  const halfDt = dt * 0.5;
  const qmHalf = qm * halfDt;

  if (c !== undefined && c > 0) {
    const invCSq = 1 / (c * c);
    const vSq = v.x * v.x + v.y * v.y;
    const gamma0 = 1 / Math.sqrt(Math.max(1e-6, 1 - vSq * invCSq));
    const uMinusX = gamma0 * v.x + qmHalf * ex;
    const uMinusY = gamma0 * v.y + qmHalf * ey;

    const uMinusSq = uMinusX * uMinusX + uMinusY * uMinusY;
    const gammaMinus = Math.sqrt(1 + uMinusSq * invCSq);
    const tz = (qmHalf * bz) / gammaMinus;
    const tz2 = tz * tz;
    const sz = (2 * tz) / (1 + tz2);

    const uPrimeX = uMinusX + uMinusY * tz;
    const uPrimeY = uMinusY - uMinusX * tz;

    const uPlusX = uMinusX + uPrimeY * sz;
    const uPlusY = uMinusY - uPrimeX * sz;

    const uNewX = uPlusX + qmHalf * ex;
    const uNewY = uPlusY + qmHalf * ey;
    const uNewSq = uNewX * uNewX + uNewY * uNewY;
    const invGammaNew = 1 / Math.sqrt(1 + uNewSq * invCSq);

    v.x = uNewX * invGammaNew;
    v.y = uNewY * invGammaNew;
    return;
  }

  // 1. Half-step electric field acceleration: vMinus = v + qm * E * dt/2
  const vMinusX = v.x + qmHalf * ex;
  const vMinusY = v.y + qmHalf * ey;

  // 2. Magnetic rotation:
  // Rotation vector t = qm * B * dt/2 = (0, 0, tz)
  const tz = qmHalf * bz;
  const tz2 = tz * tz;
  // Scaling factor s = 2 * t / (1 + |t|^2)
  const sz = (2 * tz) / (1 + tz2);

  // vPrime = vMinus + vMinus x t
  // In 2D: (vx, vy, 0) x (0, 0, tz) = (vy * tz, -vx * tz, 0)
  const vPrimeX = vMinusX + vMinusY * tz;
  const vPrimeY = vMinusY - vMinusX * tz;

  // vPlus = vMinus + vPrime x s
  const vPlusX = vMinusX + vPrimeY * sz;
  const vPlusY = vMinusY - vPrimeX * sz;

  // 3. Second half-step electric field acceleration: v = vPlus + qm * E * dt/2
  v.x = vPlusX + qmHalf * ex;
  v.y = vPlusY + qmHalf * ey;
}

/**
 * Computes short-range Gaussian core repulsion between an electron at (ex, ey)
 * and nucleus k in the Nuclei storage.
 *
 * U(r) = U0 * exp(-r^2 / sigma^2) where U0 = w.coreRepulsion, sigma = w.coreRadius.
 *
 * Mode 'full':
 *   U(|e - R_k|).
 *   Force on electron: Fe = -nabla_e U.
 *   Force on nucleus: Fn = -Fe.
 *
 * Mode 'displacementOnly':
 *   U(|e - R_k|) - U(|e - site_k|).
 *   Force on electron: Fe = -nabla_e [U(|e - R_k|) - U(|e - site_k|)] = fR - fS.
 *   Force on nucleus: Fn = -nabla_{R_k} U = -fR (strictly the negative of the R_k term only).
 *
 * Returns potential energy U and writes force on the electron into outForce.
 * Optionally writes force on the nucleus into outNucleusForce if provided.
 */
export function coreInteraction(
  ex: number,
  ey: number,
  n: Nuclei,
  k: number,
  w: WorldSettings,
  outForce: { x: number; y: number },
  outNucleusForce?: { x: number; y: number },
): number {
  const U0 = w.coreRepulsion;
  const sigma = w.coreRadius;
  if (sigma <= 0 || U0 === 0 || (n.contactShielded && n.contactShielded[k])) {
    outForce.x = 0;
    outForce.y = 0;
    if (outNucleusForce) {
      outNucleusForce.x = 0;
      outNucleusForce.y = 0;
    }
    return 0;
  }

  const sigma2 = sigma * sigma;
  const invSigma2 = 1 / sigma2;
  const forceFactor = 2 * U0 * invSigma2;

  // Nucleus current position R_k
  const dxR = ex - n.x[k];
  const dyR = ey - n.y[k];
  const r2R = dxR * dxR + dyR * dyR;
  const expR = Math.exp(-r2R * invSigma2);
  const UR = U0 * expR;
  const coefR = forceFactor * expR;
  const fxR = coefR * dxR;
  const fyR = coefR * dyR;

  if (w.latticeScattering === 'displacementOnly') {
    // Nucleus rest position site_k
    const dxS = ex - n.siteX[k];
    const dyS = ey - n.siteY[k];
    const r2S = dxS * dxS + dyS * dyS;
    const expS = Math.exp(-r2S * invSigma2);
    const US = U0 * expS;
    const coefS = forceFactor * expS;
    const fxS = coefS * dxS;
    const fyS = coefS * dyS;

    outForce.x = fxR - fxS;
    outForce.y = fyR - fyS;

    if (outNucleusForce) {
      // Canonical Hamiltonian force on nucleus: Fn = -dU/dR_k = -fR
      outNucleusForce.x = -fxR;
      outNucleusForce.y = -fyR;
    }

    return UR - US;
  }

  // Mode 'full'
  outForce.x = fxR;
  outForce.y = fyR;

  if (outNucleusForce) {
    outNucleusForce.x = -fxR;
    outNucleusForce.y = -fyR;
  }

  return UR;
}

/**
 * Base material potential energy offset for force evaluation and boundary transmission.
 * Switch material always has base offset 0.0 so interior switch cells do not sit on a +6.0 eV pedestal;
 * open-switch barrier transitions are handled explicitly in `transitionDelta`.
 */
export function baseMaterialOffset(mat: MaterialCode): number {
  if (mat === MaterialCode.Switch) {
    return 0.0;
  }
  return MATERIALS[mat]?.energyOffset ?? 0;
}

/**
 * Returns the effective energy offset for site (i, j).
 * Coordinates outside the scene boundary count as offset = Infinity.
 */
function getSiteOffset(scene: Scene, i: number, j: number): number {
  if (i < 0 || i >= scene.width || j < 0 || j >= scene.height) {
    return Infinity;
  }
  return baseMaterialOffset(siteMaterial(scene, i, j));
}

function computeDelta(offNew: number, offOld: number): number {
  if (offNew === Infinity && offOld === Infinity) {
    return 0;
  }
  if (offNew === Infinity) {
    return Infinity;
  }
  if (offOld === Infinity) {
    return 0;
  }
  return offNew - offOld;
}

function isConductorMaterial(m: MaterialCode, switchOpen: boolean): boolean {
  return (
    m === MaterialCode.Metal ||
    m === MaterialCode.ContactPlus ||
    m === MaterialCode.ContactMinus ||
    (m === MaterialCode.Switch && !switchOpen)
  );
}

function isSemiconductorMaterial(m: MaterialCode): boolean {
  return (
    m === MaterialCode.Silicon ||
    m === MaterialCode.Donor ||
    m === MaterialCode.Acceptor
  );
}

export function isPDopedSite(scene: Scene, i: number, j: number): boolean {
  if (i < 0 || i >= scene.width || j < 0 || j >= scene.height) return false;
  const m = siteMaterial(scene, i, j);
  if (m === MaterialCode.Acceptor) return true;
  if (m === MaterialCode.Silicon) {
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        if (siteMaterial(scene, i + di, j + dj) === MaterialCode.Acceptor) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isNDopedSite(scene: Scene, i: number, j: number): boolean {
  if (i < 0 || i >= scene.width || j < 0 || j >= scene.height) return false;
  const m = siteMaterial(scene, i, j);
  if (m === MaterialCode.Donor) return true;
  if (m === MaterialCode.Silicon) {
    for (let dj = -2; dj <= 2; dj++) {
      for (let di = -2; di <= 2; di++) {
        if (di === 0 && dj === 0) continue;
        if (siteMaterial(scene, i + di, j + dj) === MaterialCode.Donor) {
          return true;
        }
      }
    }
  }
  return false;
}

export function materialTransitionDelta(
  scene: Scene,
  mFrom: MaterialCode,
  mTo: MaterialCode,
  dampedWall: boolean = false,
): number {
  if (mFrom === mTo) return 0;
  if (
    scene.switchOpen &&
    (mFrom === MaterialCode.Switch || mTo === MaterialCode.Switch)
  ) {
    return 6.0;
  }
  if (dampedWall) {
    if (isConductorMaterial(mFrom, scene.switchOpen) && mTo === MaterialCode.Acceptor) {
      return 1.0;
    }
    if (
      (isConductorMaterial(mFrom, scene.switchOpen) || isSemiconductorMaterial(mFrom)) &&
      (isConductorMaterial(mTo, scene.switchOpen) || isSemiconductorMaterial(mTo))
    ) {
      return 0;
    }
  }
  return computeDelta(
    baseMaterialOffset(mTo),
    baseMaterialOffset(mFrom),
  );
}

export function siteTransitionDelta(
  scene: Scene,
  iFrom: number,
  jFrom: number,
  iTo: number,
  jTo: number,
  dampedWall: boolean = false,
): number {
  if (
    iFrom >= 0 &&
    iFrom < scene.width &&
    jFrom >= 0 &&
    jFrom < scene.height &&
    iTo >= 0 &&
    iTo < scene.width &&
    jTo >= 0 &&
    jTo < scene.height
  ) {
    const mFrom = siteMaterial(scene, iFrom, jFrom);
    const mTo = siteMaterial(scene, iTo, jTo);
    if (mFrom === mTo) return 0;
    if (
      scene.switchOpen &&
      (mFrom === MaterialCode.Switch || mTo === MaterialCode.Switch)
    ) {
      return 6.0;
    }
    if (dampedWall) {
      // Conductor -> P-doped region has +1.0 eV barrier (blocks free electrons in negative metal contact from flooding P-type in reverse bias)
      if (isConductorMaterial(mFrom, scene.switchOpen) && isPDopedSite(scene, iTo, jTo)) {
        return 1.0;
      }
      // Ohmic N-contact (Conductor <-> Donor/Silicon), P-contact extraction (P-doped -> Conductor), and intra-semiconductor (Donor <-> Silicon <-> Acceptor) have zero step
      if (
        (isConductorMaterial(mFrom, scene.switchOpen) || isSemiconductorMaterial(mFrom)) &&
        (isConductorMaterial(mTo, scene.switchOpen) || isSemiconductorMaterial(mTo))
      ) {
        return 0;
      }
    }
  }
  return computeDelta(
    getSiteOffset(scene, iTo, jTo),
    getSiteOffset(scene, iFrom, jFrom),
  );
}

export function transitionDelta(
  scene: Scene,
  from: MaterialCode,
  to: MaterialCode,
  dampedWall?: boolean,
): number;
export function transitionDelta(
  scene: Scene,
  iFrom: number,
  jFrom: number,
  iTo: number,
  jTo: number,
  dampedWall?: boolean,
): number;
export function transitionDelta(
  scene: Scene,
  a: number,
  b: number,
  c?: number | boolean,
  d?: number,
  e?: boolean,
): number {
  if (typeof d === 'number') {
    return siteTransitionDelta(
      scene,
      a,
      b,
      c as number,
      d,
      typeof e === 'boolean' ? e : false,
    );
  }
  return materialTransitionDelta(
    scene,
    a as MaterialCode,
    b as MaterialCode,
    typeof c === 'boolean' ? c : false,
  );
}

/**
 * Handles potential barrier transmission and specular reflection at material interfaces
 * and domain boundaries.
 *
 * If the step from (xOld, yOld) crossed a site edge into a material with a different
 * effectiveOffset, let Delta = offset_new - offset_old.
 *
 * - If 0.5 * m * v_n^2 > Delta: transmits with v_n' = sign(v_n) * sqrt(v_n^2 - 2 * Delta / m).
 * - Otherwise: reflects specularly (v_n -> -v_n, position mirrored back across the edge).
 * - The domain edge counts as offset = Infinity (always reflects).
 */
export function crossMaterialBoundary(
  scene: Scene,
  xOld: number,
  yOld: number,
  p: { x: number; y: number; vx: number; vy: number },
  m: number,
  junctionBarriers: boolean = false,
): void {
  const iOld = Math.floor(xOld);
  const jOld = Math.floor(yOld);
  const iNew = Math.floor(p.x);
  const jNew = Math.floor(p.y);

  const crossedX = iNew !== iOld;
  const crossedY = jNew !== jOld;

  if (!crossedX && !crossedY) {
    return;
  }

  const initialEkin = 0.5 * m * (p.vx * p.vx + p.vy * p.vy);
  const xEdge = p.x > xOld ? Math.floor(xOld) + 1 : Math.floor(xOld);
  const yEdge = p.y > yOld ? Math.floor(yOld) + 1 : Math.floor(yOld);

  if (crossedX && !crossedY) {
    handleXCrossing(scene, iOld, jOld, iNew, xEdge, p, m, junctionBarriers);
  } else if (crossedY && !crossedX) {
    handleYCrossing(scene, iOld, jOld, jNew, yEdge, p, m, junctionBarriers);
  } else {
    // Both crossed: determine which edge was reached first
    const dx = p.x - xOld;
    const dy = p.y - yOld;
    const tx = dx !== 0 ? (xEdge - xOld) / dx : 0;
    const ty = dy !== 0 ? (yEdge - yOld) / dy : 0;

    if (tx <= ty) {
      handleXCrossing(scene, iOld, jOld, iNew, xEdge, p, m, junctionBarriers);
      const iInter = Math.floor(p.x);
      handleYCrossing(scene, iInter, jOld, jNew, yEdge, p, m, junctionBarriers);
    } else {
      handleYCrossing(scene, iOld, jOld, jNew, yEdge, p, m, junctionBarriers);
      const jInter = Math.floor(p.y);
      handleXCrossing(scene, iOld, jInter, iNew, xEdge, p, m, junctionBarriers);
    }
  }

  const iFinal = Math.floor(p.x);
  const jFinal = Math.floor(p.y);
  if (iFinal !== iOld || jFinal !== jOld) {
    const deltaFinal = siteTransitionDelta(
      scene,
      iOld,
      jOld,
      iFinal,
      jFinal,
      junctionBarriers,
    );
    if (deltaFinal > initialEkin) {
      if (iFinal !== iOld) {
        p.vx = -p.vx;
      }
      if (jFinal !== jOld) {
        p.vy = -p.vy;
      }
      p.x = Math.max(iOld + EDGE_EPS, Math.min(iOld + 1 - EDGE_EPS, p.x));
      p.y = Math.max(jOld + EDGE_EPS, Math.min(jOld + 1 - EDGE_EPS, p.y));
    }
  }

  // Ensure particle never stays outside domain boundaries
  if (p.x < 0) {
    p.x = Math.min(scene.width - 1e-9, Math.abs(p.x));
    p.vx = Math.abs(p.vx);
  } else if (p.x >= scene.width) {
    p.x = Math.max(0, 2 * scene.width - p.x - 1e-9);
    p.vx = -Math.abs(p.vx);
  }
  if (p.y < 0) {
    p.y = Math.min(scene.height - 1e-9, Math.abs(p.y));
    p.vy = Math.abs(p.vy);
  } else if (p.y >= scene.height) {
    p.y = Math.max(0, 2 * scene.height - p.y - 1e-9);
    p.vy = -Math.abs(p.vy);
  }
}

function handleXCrossing(
  scene: Scene,
  iOld: number,
  jCurrent: number,
  iNew: number,
  xEdge: number,
  p: { x: number; y: number; vx: number; vy: number },
  m: number,
  junctionBarriers: boolean = false,
): void {
  const offOld = getSiteOffset(scene, iOld, jCurrent);
  const offNew = getSiteOffset(scene, iNew, jCurrent);
  const delta = siteTransitionDelta(
    scene,
    iOld,
    jCurrent,
    iNew,
    jCurrent,
    junctionBarriers,
  );

  if (delta === 0) {
    return;
  }

  const vn = p.vx;
  const eKinNormal = 0.5 * m * vn * vn;

  if (eKinNormal > delta) {
    // Transmits
    const sign = vn >= 0 ? 1 : -1;
    p.vx = sign * Math.sqrt(vn * vn - (2 * delta) / m);
  } else {
    // Elastic specular reflection: normal velocity reflects elastically, zero kinetic loss
    p.vx = -vn;
    const reflX = 2 * xEdge - p.x;
    if (reflX < iOld || reflX >= iOld + 1) {
      p.x = Math.max(iOld + EDGE_EPS, Math.min(iOld + 1 - EDGE_EPS, reflX));
    } else {
      p.x = reflX;
    }
  }
}

function handleYCrossing(
  scene: Scene,
  iCurrent: number,
  jOld: number,
  jNew: number,
  yEdge: number,
  p: { x: number; y: number; vx: number; vy: number },
  m: number,
  junctionBarriers: boolean = false,
): void {
  const offOld = getSiteOffset(scene, iCurrent, jOld);
  const offNew = getSiteOffset(scene, iCurrent, jNew);
  const delta = siteTransitionDelta(
    scene,
    iCurrent,
    jOld,
    iCurrent,
    jNew,
    junctionBarriers,
  );

  if (delta === 0) {
    return;
  }

  const vn = p.vy;
  const eKinNormal = 0.5 * m * vn * vn;

  if (eKinNormal > delta) {
    // Transmits
    const sign = vn >= 0 ? 1 : -1;
    p.vy = sign * Math.sqrt(vn * vn - (2 * delta) / m);
  } else {
    // Elastic specular reflection: normal velocity reflects elastically, zero kinetic loss
    p.vy = -vn;
    const reflY = 2 * yEdge - p.y;
    if (reflY < jOld || reflY >= jOld + 1) {
      p.y = Math.max(jOld + EDGE_EPS, Math.min(jOld + 1 - EDGE_EPS, reflY));
    } else {
      p.y = reflY;
    }
  }
}
