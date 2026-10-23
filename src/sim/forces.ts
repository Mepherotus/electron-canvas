/**
 * @module src/sim/forces.ts — Evaluates relativistic-analog Boris velocity integration, soft-core electron-nucleus pseudopotentials, optical phonon drag, and inelastic material boundary crossings.
 * @scope Owns `borisPush`, `coreInteraction`, `boundaryCoreForce`, `phononDragForce`, `fermiDegeneracyForce`, `crossMaterialBoundary`, `clampElectronSpeed`, `transitionDelta`, `effectiveOffset`, and boundary dissipation constants (`EDGE_EPS`, `MAX_FREE_ELECTRON_SPEED`, `WALL_RESTITUTION`).
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never introduce empirical Drude collision-rate damping knobs; must never allocate heap objects inside force evaluation or boundary reflection functions.
 * @invariants
 * - THE forces module SHALL conserve kinetic energy `0.5 * m * (vx^2 + vy^2)` to machine precision during magnetic rotation in `borisPush` when `Ex === 0` and `Ey === 0`.
 * - WHEN `coreInteraction` is called, THE forces module SHALL apply equal and opposite forces (`fn.x = -fe.x`, `fn.y = -fe.y`) on the electron and nucleus in both `'full'` and `'displacementOnly'` modes.
 * - IF a free electron encounters an impassable material potential barrier (`eKinNormal <= delta`), THEN THE forces module SHALL reflect the coordinate back into `[iOld + EDGE_EPS, iOld + 1 - EDGE_EPS]` so floating-point rounding never leaks the particle across the cell edge.
 * - WHILE `dampedWall` is active and relative electron-nucleus speed exceeds `PHONON_KNEE_SPEED`, THE forces module SHALL transfer excess electron momentum into the host nucleus via `phononDragForce`.
 * - THE forces module SHALL eliminate dynamic heap allocations in particle boundary crossing loops by reusing module-scoped scratch vectors for velocity clamping.
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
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
export const WALL_RESTITUTION = 0.55;
export const WALL_TANGENT_TRANSFER = 0.15;
export const PHONON_KNEE_SPEED = 0.95;
export const PHONON_DRAG_RATE = 1.4;
export const BOUNDARY_CORE_SCALE = 0.5;

const scratchReflV = { x: 0, y: 0 };

export function boundaryCoreForce(
  ex: number,
  ey: number,
  si: number,
  sj: number,
  w: WorldSettings,
  outForce: { x: number; y: number },
): void {
  const U0 = w.coreRepulsion * BOUNDARY_CORE_SCALE;
  const sigma = w.coreRadius;
  if (sigma <= 0 || U0 === 0) {
    outForce.x = 0;
    outForce.y = 0;
    return;
  }
  const invSigma2 = 1 / (sigma * sigma);
  const dx = ex - (si + 0.5);
  const dy = ey - (sj + 0.5);
  const r2 = dx * dx + dy * dy;
  const coef = 2 * U0 * invSigma2 * Math.exp(-r2 * invSigma2);
  outForce.x = coef * dx;
  outForce.y = coef * dy;
}

export function phononDragForce(
  evx: number,
  evy: number,
  nvx: number,
  nvy: number,
  electronMass: number,
  outForce: { x: number; y: number },
): void {
  const dvx = evx - nvx;
  const dvy = evy - nvy;
  const relSpeed = Math.hypot(dvx, dvy);
  if (relSpeed > PHONON_KNEE_SPEED) {
    const excess = relSpeed - PHONON_KNEE_SPEED;
    const fMag = PHONON_DRAG_RATE * electronMass * excess;
    outForce.x = -fMag * (dvx / relSpeed);
    outForce.y = -fMag * (dvy / relSpeed);
  } else {
    outForce.x = 0;
    outForce.y = 0;
  }
}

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
  const r00 = g.rho[j0 * stride + i0];
  const r10 = g.rho[j0 * stride + i0 + 1];
  const r01 = g.rho[(j0 + 1) * stride + i0];
  const r11 = g.rho[(j0 + 1) * stride + i0 + 1];

  // Bilinear interpolation of rho
  const localRho =
    (1 - fx) * (1 - fy) * r00 +
    fx * (1 - fy) * r10 +
    (1 - fx) * fy * r01 +
    fx * fy * r11;

  if (localRho >= 0) {
    out.x = 0;
    out.y = 0;
    return;
  }

  // Finite difference gradient of rho: grad(rho) = (d(rho)/dx, d(rho)/dy)
  const drhoDx = ((1 - fy) * (r10 - r00) + fy * (r11 - r01)) / dx;
  const drhoDy = ((1 - fx) * (r01 - r00) + fx * (r11 - r10)) / dx;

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
 * Non-relativistic Boris pusher integrating q/m * (E + v x B) over time step dt.
 * Directly mutates velocity vector v = { x, y }.
 */
export function borisPush(
  v: { x: number; y: number },
  ex: number,
  ey: number,
  bz: number,
  qm: number,
  dt: number,
): void {
  const halfDt = dt * 0.5;
  const qmHalf = qm * halfDt;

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
 *   Force on electron: Fe = -nabla_e [U(|e - R_k|) - U(|e - site_k|)].
 *   Force on nucleus: Fn is strictly the negative of the R_k term only.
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
  if (sigma <= 0 || U0 === 0 || ((n as any).contactShielded && (n as any).contactShielded[k])) {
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
      // Force on nucleus is strictly the negative of the R_k term only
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
 * Effective potential energy offset for force evaluation and boundary transmission.
 * Switch material always has offset 0.0 so interior switch cells do not sit on a +6.0 eV pedestal.
 */
export function effectiveOffset(scene: Scene, mat: MaterialCode): number {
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
  return effectiveOffset(scene, siteMaterial(scene, i, j));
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
    const iFrom = a;
    const jFrom = b;
    const iTo = c as number;
    const jTo = d;
    const dampedWall = typeof e === 'boolean' ? e : false;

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

  const mFrom = a as MaterialCode;
  const mTo = b as MaterialCode;
  const dampedWall = typeof c === 'boolean' ? c : false;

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
    effectiveOffset(scene, mTo),
    effectiveOffset(scene, mFrom),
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
  dampedWall: boolean = false,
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
    handleXCrossing(scene, iOld, jOld, iNew, xEdge, p, m, dampedWall);
  } else if (crossedY && !crossedX) {
    handleYCrossing(scene, iOld, jOld, jNew, yEdge, p, m, dampedWall);
  } else {
    // Both crossed: determine which edge was reached first
    const dx = p.x - xOld;
    const dy = p.y - yOld;
    const tx = dx !== 0 ? (xEdge - xOld) / dx : 0;
    const ty = dy !== 0 ? (yEdge - yOld) / dy : 0;

    if (tx <= ty) {
      handleXCrossing(scene, iOld, jOld, iNew, xEdge, p, m, dampedWall);
      const iInter = Math.floor(p.x);
      handleYCrossing(scene, iInter, jOld, jNew, yEdge, p, m, dampedWall);
    } else {
      handleYCrossing(scene, iOld, jOld, jNew, yEdge, p, m, dampedWall);
      const jInter = Math.floor(p.y);
      handleXCrossing(scene, iOld, jInter, iNew, xEdge, p, m, dampedWall);
    }
  }

  const iFinal = Math.floor(p.x);
  const jFinal = Math.floor(p.y);
  if (iFinal !== iOld || jFinal !== jOld) {
    const deltaFinal = transitionDelta(
      scene,
      iOld,
      jOld,
      iFinal,
      jFinal,
      dampedWall,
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
  dampedWall: boolean = false,
): void {
  const offOld = getSiteOffset(scene, iOld, jCurrent);
  const offNew = getSiteOffset(scene, iNew, jCurrent);
  const delta = transitionDelta(
    scene,
    iOld,
    jCurrent,
    iNew,
    jCurrent,
    dampedWall,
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
  dampedWall: boolean = false,
): void {
  const offOld = getSiteOffset(scene, iCurrent, jOld);
  const offNew = getSiteOffset(scene, iCurrent, jNew);
  const delta = transitionDelta(
    scene,
    iCurrent,
    jOld,
    iCurrent,
    jNew,
    dampedWall,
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
