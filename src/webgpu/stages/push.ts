/**
 * @module src/webgpu/stages/push.ts — Executes GPU compute passes for electron/nucleus force accumulation, adjoint Esirkepov electric gather, relativistic Boris velocity integration, and 4-momentum material boundary crossings.
 * @scope Owns `WGSL_PUSH` (`pushElectrons`, `pushNuclei`, `sampleNucleusForceE`) and `PushStage`.
 * @anti-scope Must never accumulate reaction forces onto nuclei without `FORCE_SCALE` (`65536.0`) fixed-point atomic scaling; must never violate Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in `'full'` or `'displacementOnly'` modes; must never clamp free-electron coordinate speed to an ad-hoc ceiling below `params.c`; must never allow reflected coordinates to round onto an impassable cell boundary in `f32`.
 * @invariants
 * - THE stages/push module SHALL accumulate electron-on-nucleus bond and core reaction forces enforcing exact Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in both `'full'` and `'displacementOnly'` modes into `nucleusForce` using `atomicAdd` scaled by `FORCE_SCALE = 65536.0`, divide back (with `atomicExchange` zeroing) in `pushNuclei`, and gather nuclear electrostatic forces via `sampleNucleusForceE` (a purely position-dependent C^1 `smoothstep` collar of half-width `0.15` Yee cells around integer Yee grid nodes matching `sampleForceE` outside the collar and canceling self-field jumps at equilibrium site centers).
 * - WHEN `pushElectrons` integrates an electron (`bound != 2u`), THE stages/push module SHALL gather bulk electric forces via `sampleForceE` (re-sampling `sampleE`, zeroing components facing non-conducting neighbors, and applying conductor-facing interface unsticking `localRho > 0.45` inside equipotential electrode cells `code == 6 || code == 7` when `paramDampedWall() && e.bound == 0u`), advance velocity via relativistic `borisPush(..., params.c)` preserving `|v| < params.c`, and resolve potential-step boundary crossings via 4-momentum conservation (`crossBarrier4Mom`) with 1-ULP specular reflection (`oneUlpBelow` / `reflectIntoCell`).
 * - THE stages/push module SHALL perform specular boundary reflection (`vn -> -vn`) in `crossMaterialBoundary` (including `1e30` Vacuum barrier confinement when `paramDampedWall()` is true), scale reflected velocity components by `paramWallRestitution()` (defaulting to `1.0` in both damped and specular regimes unless explicitly overridden via `wallRestitution`), and when `paramDampedWall()` is true enforce fallback material confinement (`confineToMaterial`) for any electron landing in a `Vacuum` (`code <= 0`) cell.
 * - WHEN `pushElectrons` evaluates core interactions and Fermi degeneracy pressure, THE stages/push module SHALL skip zero-separation core forces (`r2R <= 1e-24`), evaluate static core pseudopotentials across `contactShielded` electrode nuclei and empty vacuum neighbors when `paramMirrorBoundaryCore()` is true in `'full'` mode (`params.latticeMode == 0u`), and when `params.fermiPressure > 0.0` subtract `params.fermiPressure * grad(n_f)` computed from `rho[nRho .. 2 * nRho)` with each free electron's own snapped CIC weights removed, normalized by each node's walkable dual area `A_g = m_g / (4 * kN^2)` (`kN = max(2, i32(round(1.0 / params.dx)))`, `m_g == 0` guarded to `0.0`) and differentiated with continuous in-cell weights.
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 * @see ../../../docs/adr/0007-fixed-point-atomic-accumulation-in-wgsl.md
 * @see ../../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 * @see ../../../docs/adr/0018-explicit-solver-regime-configuration.md
 * @see ../../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

import type { GpuState } from '../state.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_FIXED,
  WGSL_SITES,
  WGSL_FIELD_SAMPLE,
  WGSL_SLOT_ANCHOR,
} from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_PUSH = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(3) var<storage, read_write> nucleusForce: array<atomic<i32>>;
@group(1) @binding(4) var<storage, read> spots: array<Spot>;
@group(1) @binding(5) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(6) var<storage, read_write> counterAcc: array<atomic<i32>>;
@group(1) @binding(7) var<storage, read> rho: array<f32>;

${WGSL_FIXED}
${WGSL_SITES}
${WGSL_FIELD_SAMPLE}
${WGSL_SLOT_ANCHOR}

struct ParticlePV {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8 -> total stride: 16 bytes
};

struct Barrier4MomResult {
  vel: vec2<f32>,            // offset 0, size 8
  reflected: u32,            // offset 8, size 4
  _pad: u32,                 // offset 12, size 4 -> total stride: 16 bytes
};

fn oneUlpBelow(upper: f32) -> f32 {
  return upper - max(1e-7, abs(upper) * 1.1920929e-7);
}

fn reflectIntoCell(refl: f32, cellIdx: i32) -> f32 {
  return clamp(refl, f32(cellIdx), oneUlpBelow(f32(cellIdx + 1)));
}

fn borisPush(v: vec2<f32>, E: vec2<f32>, bz: f32, qm: f32, dt: f32, c: f32) -> vec2<f32> {
  let halfDt = dt * 0.5;
  let qmHalf = qm * halfDt;

  if (c > 0.0) {
    let invCSq = 1.0 / (c * c);
    let vSq = dot(v, v);
    let gamma0 = 1.0 / sqrt(max(1e-7, 1.0 - vSq * invCSq));
    let uMinus = gamma0 * v + qmHalf * E;

    let gammaMinus = sqrt(1.0 + dot(uMinus, uMinus) * invCSq);
    let tz = (qmHalf * bz) / gammaMinus;
    let tz2 = tz * tz;
    let sz = (2.0 * tz) / (1.0 + tz2);

    let uPrime = vec2<f32>(uMinus.x + uMinus.y * tz, uMinus.y - uMinus.x * tz);
    let uPlus = vec2<f32>(uMinus.x + uPrime.y * sz, uMinus.y - uPrime.x * sz);
    let uNew = uPlus + qmHalf * E;
    let invGammaNew = 1.0 / sqrt(1.0 + dot(uNew, uNew) * invCSq);
    return uNew * invGammaNew;
  }

  let vMinus = v + qmHalf * E;

  let tz = qmHalf * bz;
  let tz2 = tz * tz;
  let sz = (2.0 * tz) / (1.0 + tz2);

  let vPrime = vec2<f32>(vMinus.x + vMinus.y * tz, vMinus.y - vMinus.x * tz);
  let vPlus = vec2<f32>(vMinus.x + vPrime.y * sz, vMinus.y - vPrime.x * sz);

  return vPlus + qmHalf * E;
}

fn computeDelta(offNew: f32, offOld: f32) -> f32 {
  if (offNew >= 1e29 && offOld >= 1e29) {
    return 0.0;
  }
  if (offNew >= 1e29) {
    return 1e30;
  }
  if (offOld >= 1e29) {
    return 0.0;
  }
  return offNew - offOld;
}

fn isConductorCode(code: i32) -> bool {
  if (code <= 0 || (code == 8 && params.switchOpen != 0u)) {
    return false;
  }
  let u = u32(code);
  return matHasNucleus(u) && matBondSlots(u) == 0u && matValenceElectrons(u) > 0u;
}

fn isSemiconductorCode(code: i32) -> bool {
  if (code <= 0) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.0;
}

fn isPAcceptorCode(code: i32) -> bool {
  if (code <= 0) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matValenceElectrons(u) < matBondSlots(u);
}

fn isIntrinsicSemiconductorCode(code: i32) -> bool {
  if (code <= 0) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.0 && matValenceElectrons(u) == matBondSlots(u);
}

fn isPDopedSite(i: i32, j: i32) -> bool {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return false;
  }
  let code = siteAt(i, j).x;
  if (isPAcceptorCode(code)) {
    return true;
  }
  if (isIntrinsicSemiconductorCode(code)) {
    for (var dj = -1; dj <= 1; dj = dj + 1) {
      for (var di = -1; di <= 1; di = di + 1) {
        if (di == 0 && dj == 0) {
          continue;
        }
        let ni = i + di;
        let nj = j + dj;
        if (ni >= 0 && ni < i32(params.sceneW) && nj >= 0 && nj < i32(params.sceneH)) {
          if (isPAcceptorCode(siteAt(ni, nj).x)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

fn effectiveOffset(mat: u32) -> f32 {
  if (mat == 8u) {
    return 0.0;
  }
  return matEnergyOffset(mat);
}

fn transitionDeltaMat(mFrom: u32, mTo: u32, switchOpen: u32, dampedWall: bool) -> f32 {
  if (mFrom == mTo) {
    return 0.0;
  }
  if (dampedWall && mFrom > 0u && mTo == 0u) {
    return 1e30;
  }
  if (switchOpen != 0u && (mFrom == 8u || mTo == 8u)) {
    return 6.0;
  }
  if (dampedWall) {
    if (isConductorCode(i32(mFrom)) && isPAcceptorCode(i32(mTo))) {
      return 6.0;
    }
    if (
      (isConductorCode(i32(mFrom)) || isSemiconductorCode(i32(mFrom))) &&
      (isConductorCode(i32(mTo)) || isSemiconductorCode(i32(mTo)))
    ) {
      return 0.0;
    }
  }
  return computeDelta(effectiveOffset(mTo), effectiveOffset(mFrom));
}

fn transitionDelta(iFrom: i32, jFrom: i32, iTo: i32, jTo: i32) -> f32 {
  if (
    iFrom >= 0 && iFrom < i32(params.sceneW) &&
    jFrom >= 0 && jFrom < i32(params.sceneH) &&
    iTo >= 0 && iTo < i32(params.sceneW) &&
    jTo >= 0 && jTo < i32(params.sceneH)
  ) {
    let mFrom = siteAt(iFrom, jFrom).x;
    let mTo = siteAt(iTo, jTo).x;
    if (mFrom == mTo) {
      return 0.0;
    }
    if (paramDampedWall() && mFrom > 0 && mTo <= 0) {
      return 1e30;
    }
    if (params.switchOpen != 0u && (mFrom == 8 || mTo == 8)) {
      return 6.0;
    }
    if (paramJunctionBarriers()) {
      if (isConductorCode(mFrom) && isPDopedSite(iTo, jTo)) {
        return 6.0;
      }
      if (
        (isConductorCode(mFrom) || isSemiconductorCode(mFrom)) &&
        (isConductorCode(mTo) || isSemiconductorCode(mTo))
      ) {
        return 0.0;
      }
    }
  }
  return computeDelta(siteOffset(iTo, jTo), siteOffset(iFrom, jFrom));
}

fn crossBarrier4Mom(
  vel: vec2<f32>,
  nHat: vec2<f32>,
  delta: f32,
  m: f32
) -> Barrier4MomResult {
  let un = dot(vel, nHat);
  let vTang = vel - un * nHat;
  if (delta >= 1e20) {
    return Barrier4MomResult(vel - 2.0 * un * nHat, 1u, 0u);
  }
  let c2 = params.c * params.c;
  let invC2 = 1.0 / c2;
  let gamma = 1.0 / sqrt(max(1e-7, 1.0 - dot(vel, vel) * invC2));
  let unProper = gamma * un;
  let uTang = gamma * vTang;
  let dGamma = -delta / (m * c2);
  let gammaNew = gamma + dGamma;
  let unSqNew = unProper * unProper + dGamma * (2.0 * gamma + dGamma) * c2;
  if (gammaNew <= 1.0 || unSqNew <= 0.0) {
    return Barrier4MomResult(vel - 2.0 * un * nHat, 1u, 0u);
  }
  let uNew = uTang + sqrt(unSqNew) * nHat;
  return Barrier4MomResult(uNew / sqrt(1.0 + dot(uNew, uNew) * invC2), 0u, 0u);
}

fn handleXCrossing(
  iOld: i32,
  jCurrent: i32,
  iNew: i32,
  xEdge: f32,
  pv: ParticlePV,
  m: f32
) -> ParticlePV {
  var res = pv;
  let delta = transitionDelta(iOld, jCurrent, iNew, jCurrent);

  if (delta == 0.0) {
    return res;
  }

  let nHat = vec2<f32>(select(-1.0, 1.0, res.vel.x >= 0.0), 0.0);
  let step = crossBarrier4Mom(res.vel, nHat, delta, m);
  res.vel = step.vel;
  if (step.reflected != 0u) {
    res.pos.x = reflectIntoCell(2.0 * xEdge - res.pos.x, iOld);
  }
  return res;
}

fn handleYCrossing(
  iCurrent: i32,
  jOld: i32,
  jNew: i32,
  yEdge: f32,
  pv: ParticlePV,
  m: f32
) -> ParticlePV {
  var res = pv;
  let delta = transitionDelta(iCurrent, jOld, iCurrent, jNew);

  if (delta == 0.0) {
    return res;
  }

  let nHat = vec2<f32>(0.0, select(-1.0, 1.0, res.vel.y >= 0.0));
  let step = crossBarrier4Mom(res.vel, nHat, delta, m);
  res.vel = step.vel;
  if (step.reflected != 0u) {
    res.pos.y = reflectIntoCell(2.0 * yEdge - res.pos.y, jOld);
  }
  return res;
}

fn fermiSitePass(i: i32, j: i32) -> f32 {
  let code = siteAt(i, j).x;
  return select(0.0, 1.0, isConductorCode(code) || isSemiconductorCode(code));
}

fn crossMaterialBoundary(
  xOld: f32,
  yOld: f32,
  pvIn: ParticlePV,
  m: f32
) -> ParticlePV {
  var pv = pvIn;
  let iOld = i32(floor(xOld));
  let jOld = i32(floor(yOld));
  let iNew = i32(floor(pv.pos.x));
  let jNew = i32(floor(pv.pos.y));

  let crossedX = (iNew != iOld);
  let crossedY = (jNew != jOld);

  if (crossedX || crossedY) {
    let invC2 = 1.0 / (params.c * params.c);
    let gammaInit = 1.0 / sqrt(max(1e-7, 1.0 - dot(pv.vel, pv.vel) * invC2));
    let initialEkin = (gammaInit * gammaInit * m * dot(pv.vel, pv.vel)) / (gammaInit + 1.0);
    let xEdge = select(floor(xOld), floor(xOld) + 1.0, pv.pos.x > xOld);
    let yEdge = select(floor(yOld), floor(yOld) + 1.0, pv.pos.y > yOld);

    if (crossedX && !crossedY) {
      pv = handleXCrossing(iOld, jOld, iNew, xEdge, pv, m);
    } else if (crossedY && !crossedX) {
      pv = handleYCrossing(iOld, jOld, jNew, yEdge, pv, m);
    } else {
      let dx = pv.pos.x - xOld;
      let dy = pv.pos.y - yOld;
      let tx = select(0.0, (xEdge - xOld) / dx, dx != 0.0);
      let ty = select(0.0, (yEdge - yOld) / dy, dy != 0.0);

      if (tx <= ty) {
        pv = handleXCrossing(iOld, jOld, iNew, xEdge, pv, m);
        let iInter = i32(floor(pv.pos.x));
        pv = handleYCrossing(iInter, jOld, jNew, yEdge, pv, m);
      } else {
        pv = handleYCrossing(iOld, jOld, jNew, yEdge, pv, m);
        let jInter = i32(floor(pv.pos.y));
        pv = handleXCrossing(iOld, jInter, iNew, xEdge, pv, m);
      }
    }

    let iFinal = i32(floor(pv.pos.x));
    let jFinal = i32(floor(pv.pos.y));
    if (iFinal != iOld || jFinal != jOld) {
      let deltaFinal = transitionDelta(iOld, jOld, iFinal, jFinal);
      if (deltaFinal > initialEkin) {
        if (iFinal != iOld) {
          pv.vel.x = -pv.vel.x;
        }
        if (jFinal != jOld) {
          pv.vel.y = -pv.vel.y;
        }
        pv.pos.x = reflectIntoCell(pv.pos.x, iOld);
        pv.pos.y = reflectIntoCell(pv.pos.y, jOld);
      }
    }
  }

  let sceneW = f32(params.sceneW);
  let sceneH = f32(params.sceneH);

  if (pv.pos.x < 0.0) {
    pv.pos.x = clamp(-pv.pos.x, 0.0, oneUlpBelow(sceneW));
    pv.vel.x = abs(pv.vel.x);
  } else if (pv.pos.x >= sceneW) {
    pv.pos.x = clamp(2.0 * sceneW - pv.pos.x, 0.0, oneUlpBelow(sceneW));
    pv.vel.x = -abs(pv.vel.x);
  }

  if (pv.pos.y < 0.0) {
    pv.pos.y = clamp(-pv.pos.y, 0.0, oneUlpBelow(sceneH));
    pv.vel.y = abs(pv.vel.y);
  } else if (pv.pos.y >= sceneH) {
    pv.pos.y = clamp(2.0 * sceneH - pv.pos.y, 0.0, oneUlpBelow(sceneH));
    pv.vel.y = -abs(pv.vel.y);
  }

  return pv;
}

fn reflectDomain(pvIn: ParticlePV) -> ParticlePV {
  var pv = pvIn;
  let sceneW = f32(params.sceneW);
  let sceneH = f32(params.sceneH);

  if (pv.pos.x < 0.0) {
    pv.pos.x = clamp(-pv.pos.x, 0.0, oneUlpBelow(sceneW));
    pv.vel.x = abs(pv.vel.x);
  } else if (pv.pos.x >= sceneW) {
    pv.pos.x = clamp(2.0 * sceneW - pv.pos.x, 0.0, oneUlpBelow(sceneW));
    pv.vel.x = -abs(pv.vel.x);
  }

  if (pv.pos.y < 0.0) {
    pv.pos.y = clamp(-pv.pos.y, 0.0, oneUlpBelow(sceneH));
    pv.vel.y = abs(pv.vel.y);
  } else if (pv.pos.y >= sceneH) {
    pv.pos.y = clamp(2.0 * sceneH - pv.pos.y, 0.0, oneUlpBelow(sceneH));
    pv.vel.y = -abs(pv.vel.y);
  }

  return pv;
}

fn siteMatSafe(i: i32, j: i32) -> i32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return 0;
  }
  return siteAt(i, j).x;
}

fn confineToMaterial(xOld: f32, yOld: f32, pvIn: ParticlePV, restitution: f32) -> ParticlePV {
  var pv = pvIn;
  let iCur = i32(floor(pv.pos.x));
  let jCur = i32(floor(pv.pos.y));
  if (siteMatSafe(iCur, jCur) > 0) {
    return pv;
  }

  let eps = 1e-3;
  let iOld = i32(floor(xOld));
  let jOld = i32(floor(yOld));
  if (siteMatSafe(iOld, jOld) > 0) {
    let mX = siteMatSafe(iCur, jOld);
    let mY = siteMatSafe(iOld, jCur);
    let clampX = iCur != iOld && (mX <= 0 || jCur == jOld);
    let clampY = jCur != jOld && (mY <= 0 || iCur == iOld);
    if (clampX || (!clampY && iCur != iOld)) {
      pv.pos.x = select(f32(iOld) + eps, f32(iOld + 1) - eps, iCur > iOld);
      pv.vel.x = select(abs(pv.vel.x), -abs(pv.vel.x), iCur > iOld) * restitution;
    }
    if (clampY || (!clampX && jCur != jOld)) {
      pv.pos.y = select(f32(jOld) + eps, f32(jOld + 1) - eps, jCur > jOld);
      pv.vel.y = select(abs(pv.vel.y), -abs(pv.vel.y), jCur > jOld) * restitution;
    }
    if (siteMatSafe(i32(floor(pv.pos.x)), i32(floor(pv.pos.y))) <= 0) {
      pv.pos.x = clamp(pv.pos.x, f32(iOld) + eps, f32(iOld + 1) - eps);
      pv.pos.y = clamp(pv.pos.y, f32(jOld) + eps, f32(jOld + 1) - eps);
    }
  } else {
    var bestDist: f32 = 1e30;
    var bestX = pv.pos.x;
    var bestY = pv.pos.y;
    var bestDi = 0;
    var bestDj = 0;
    for (var dj = -1; dj <= 1; dj = dj + 1) {
      for (var di = -1; di <= 1; di = di + 1) {
        if (di == 0 && dj == 0) {
          continue;
        }
        let ni = iCur + di;
        let nj = jCur + dj;
        if (siteMatSafe(ni, nj) > 0) {
          let cx = clamp(pv.pos.x, f32(ni) + eps, f32(ni + 1) - eps);
          let cy = clamp(pv.pos.y, f32(nj) + eps, f32(nj + 1) - eps);
          let dx = pv.pos.x - cx;
          let dy = pv.pos.y - cy;
          let d2 = dx * dx + dy * dy;
          if (d2 < bestDist) {
            bestDist = d2;
            bestX = cx;
            bestY = cy;
            bestDi = di;
            bestDj = dj;
          }
        }
      }
    }
    if (bestDist < 1e20) {
      pv.pos.x = bestX;
      pv.pos.y = bestY;
      if (bestDi != 0 && pv.vel.x * f32(bestDi) < 0.0) {
        pv.vel.x = -pv.vel.x * restitution;
      }
      if (bestDj != 0 && pv.vel.y * f32(bestDj) < 0.0) {
        pv.vel.y = -pv.vel.y * restitution;
      }
    }
  }

  return pv;
}

fn recordCrossing(xOld: f32, yOld: f32, xNew: f32, yNew: f32) {
  let count = params.counterCount;
  for (var k = 0u; k < count; k = k + 1u) {
    let line = counterLines.lines[k];
    let x0 = line.x;
    let y0 = line.y;
    let x1 = line.z;
    let y1 = line.w;

    let dx = x1 - x0;
    let dy = y1 - y0;
    let sx = xNew - xOld;
    let sy = yNew - yOld;
    let D = dx * sy - dy * sx;

    if (abs(D) >= 1e-7) {
      let px0 = xOld - x0;
      let py0 = yOld - y0;

      let u = (px0 * sy - py0 * sx) / D;
      let t = (px0 * dy - py0 * dx) / D;

      if (u >= 0.0 && u <= 1.0 && t >= 0.0 && t <= 1.0) {
        let inc = select(-1, 1, D > 0.0);
        atomicAdd(&counterAcc[k], inc);
      }
    }
  }
}

@compute @workgroup_size(64)
fn pushElectrons(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  if (idx >= params.electronCount) {
    return;
  }

  var e = electrons[idx];
  if (e.bound == 2u) {
    e.oldPos = e.pos;
    e.vel = vec2<f32>(0.0, 0.0);
    electrons[idx] = e;
    return;
  }
  e.oldPos = e.pos;

  var fe = vec2<f32>(0.0, 0.0);

  if (e.bound == 1u && e.slot >= 0) {
    let slot = e.slot;
    let spotIdx = u32(slot / 2);
    let sp = spots[spotIdx];
    let k = sp.stiffness;
    var Ef = sp.freeingEnergy;
    if (sp.dir == 4u && sp.a >= 0 && sp.freeingEnergy < 5.5) {
      let siteIdx = nuclei[u32(sp.a)].siteIndex;
      Ef = matBindingEnergy(u32(max(sites[siteIdx].x, 0)));
    }

    let anc = slotAnchor(slot);
    let d = e.pos - anc.pos;
    let distSq = dot(d, d);
    let springU = 0.5 * k * distSq;

    if (sp.dir == 4u) {
      if (k < 3.5 || distSq < 1.6 * 1.6) {
        let kEff = select(k, k * (1.0 + 12.0 * distSq * distSq), k < 3.5);
        let fBond = -kEff * d;
        fe = fe + fBond;
        let nA = sp.a;
        let rx = -fBond.x;
        let ry = -fBond.y;
        atomicAdd(&nucleusForce[2u * u32(nA)], toFixed(rx, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nA) + 1u], toFixed(ry, FORCE_SCALE));
      }
    } else if (springU < Ef) {
      let fBond = -k * d;
      fe = fe + fBond;

      let nA = sp.a;
      let nB = sp.b;
      if (nB >= 0) {
        let rx = -0.5 * fBond.x;
        let ry = -0.5 * fBond.y;
        atomicAdd(&nucleusForce[2u * u32(nA)], toFixed(rx, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nA) + 1u], toFixed(ry, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nB)], toFixed(rx, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nB) + 1u], toFixed(ry, FORCE_SCALE));
      } else {
        let rx = -fBond.x;
        let ry = -fBond.y;
        atomicAdd(&nucleusForce[2u * u32(nA)], toFixed(rx, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nA) + 1u], toFixed(ry, FORCE_SCALE));
      }
    }
  } else if (e.bound == 0u) {
    if (params.coreRepulsion > 0.0 && params.coreRadius > 0.0) {
      let siteI = i32(floor(e.pos.x));
      let siteJ = i32(floor(e.pos.y));
      let invSigma2 = 1.0 / (params.coreRadius * params.coreRadius);
      let forceFactor = 2.0 * params.coreRepulsion * invSigma2;
      let mirrorBoundaryCore = paramMirrorBoundaryCore() && (params.latticeMode == 0u);
      let startI = max(0, siteI - 1);
      let endI = min(i32(params.sceneW) - 1, siteI + 1);
      let startJ = max(0, siteJ - 1);
      let endJ = min(i32(params.sceneH) - 1, siteJ + 1);

      for (var sj = startJ; sj <= endJ; sj = sj + 1) {
        for (var si = startI; si <= endI; si = si + 1) {
          let siteInfo = siteAt(si, sj);
          let k = siteInfo.y;
          if (k >= 0) {
            let nuc = nuclei[u32(k)];
            if (nuc.contactShielded != 0u) {
              if (mirrorBoundaryCore) {
                let dR = e.pos - nuc.pos;
                let r2R = dot(dR, dR);
                if (r2R > 1e-24) {
                  let expR = exp(-r2R * invSigma2);
                  fe = fe + (forceFactor * expR) * dR;
                }
              }
              continue;
            }
            let dR = e.pos - nuc.pos;
            let r2R = dot(dR, dR);
            if (r2R <= 1e-24) {
              continue;
            }
            let expR = exp(-r2R * invSigma2);
            let fR = (forceFactor * expR) * dR;

            var fElec = fR;
            if (params.latticeMode == 1u) {
              let dS = e.pos - nuc.site;
              let r2S = dot(dS, dS);
              let expS = exp(-r2S * invSigma2);
              let fS = (forceFactor * expS) * dS;
              fElec = fR - fS;
            }

            fe = fe + fElec;
            let fnAdd = -fR;
            atomicAdd(&nucleusForce[2u * u32(k)], toFixed(fnAdd.x, FORCE_SCALE));
            atomicAdd(&nucleusForce[2u * u32(k) + 1u], toFixed(fnAdd.y, FORCE_SCALE));
          } else if (mirrorBoundaryCore) {
            let dM = e.pos - vec2<f32>(f32(si) + 0.5, f32(sj) + 0.5);
            let r2M = dot(dM, dM);
            if (r2M > 1e-24) {
              let expM = exp(-r2M * invSigma2);
              fe = fe + (forceFactor * expM) * dM;
            }
          }
        }
      }
    }

    if (params.fermiPressure > 0.0) {
      let kN = max(2, i32(round(1.0 / params.dx)));
      let fk = f32(kN);
      let u = e.pos.x * fk;
      let v = e.pos.y * fk;
      let i0 = clamp(i32(floor(u)), 0, i32(params.nx) - 1);
      let j0 = clamp(i32(floor(v)), 0, i32(params.ny) - 1);
      let fx = u - f32(i0);
      let fy = v - f32(j0);
      let sfx = round(fx * DEPOSIT_SNAP) / DEPOSIT_SNAP;
      let sfy = round(fy * DEPOSIT_SNAP) / DEPOSIT_SNAP;
      let ws00 = (1.0 - sfx) * (1.0 - sfy);
      let ws10 = sfx * (1.0 - sfy);
      let ws01 = (1.0 - sfx) * sfy;
      let ws11 = sfx * sfy;
      let fStride = params.nx + 1u;
      let fBase = (params.nx + 1u) * (params.ny + 1u);
      let fRow0 = fBase + u32(j0) * fStride;
      let fRow1 = fRow0 + fStride;
      let qF00 = rho[fRow0 + u32(i0)];
      let qF10 = rho[fRow0 + u32(i0) + 1u];
      let qF01 = rho[fRow1 + u32(i0)];
      let qF11 = rho[fRow1 + u32(i0) + 1u];
      let qx0 = select((i0 - 1) / kN, -1, i0 <= 0);
      let qx1 = i0 / kN;
      let qx2 = (i0 + 1) / kN;
      let qy0 = select((j0 - 1) / kN, -1, j0 <= 0);
      let qy1 = j0 / kN;
      let qy2 = (j0 + 1) / kN;
      let sxA = qx0;
      let sxB = qx0 + 1;
      let syC = qy0;
      let syD = qy0 + 1;
      let pAC = fermiSitePass(sxA, syC);
      let pBC = fermiSitePass(sxB, syC);
      let pAD = fermiSitePass(sxA, syD);
      let pBD = fermiSitePass(sxB, syD);
      // Quadrant multiplicities: node i0 has quadrants in sites qx0, qx1; node i0+1 in qx1, qx2
      let cx0A = 1.0 + select(0.0, 1.0, qx1 == qx0);
      let cx0B = select(0.0, 1.0, qx1 == sxB);
      let cx1A = select(0.0, 1.0, qx1 == qx0) + select(0.0, 1.0, qx2 == qx0);
      let cx1B = select(0.0, 1.0, qx1 == sxB) + select(0.0, 1.0, qx2 == sxB);
      let cy0C = 1.0 + select(0.0, 1.0, qy1 == qy0);
      let cy0D = select(0.0, 1.0, qy1 == syD);
      let cy1C = select(0.0, 1.0, qy1 == qy0) + select(0.0, 1.0, qy2 == qy0);
      let cy1D = select(0.0, 1.0, qy1 == syD) + select(0.0, 1.0, qy2 == syD);
      let m00 = cx0A * cy0C * pAC + cx0B * cy0C * pBC + cx0A * cy0D * pAD + cx0B * cy0D * pBD;
      let m10 = cx1A * cy0C * pAC + cx1B * cy0C * pBC + cx1A * cy0D * pAD + cx1B * cy0D * pBD;
      let m01 = cx0A * cy1C * pAC + cx0B * cy1C * pBC + cx0A * cy1D * pAD + cx0B * cy1D * pBD;
      let m11 = cx1A * cy1C * pAC + cx1B * cy1C * pBC + cx1A * cy1D * pAD + cx1B * cy1D * pBD;
      let invQ = 4.0 * fk * fk;
      let n00 = (qF00 - ws00) * select(0.0, invQ / max(m00, 1.0), m00 > 0.0);
      let n10 = (qF10 - ws10) * select(0.0, invQ / max(m10, 1.0), m10 > 0.0);
      let n01 = (qF01 - ws01) * select(0.0, invQ / max(m01, 1.0), m01 > 0.0);
      let n11 = (qF11 - ws11) * select(0.0, invQ / max(m11, 1.0), m11 > 0.0);
      let dnx = ((1.0 - fy) * (n10 - n00) + fy * (n11 - n01)) * fk;
      let dny = ((1.0 - fx) * (n01 - n00) + fx * (n11 - n10)) * fk;
      fe = fe - params.fermiPressure * vec2<f32>(dnx, dny);
    }
  }

  let qm = -1.0 / params.electronMass;
  var eSample = sampleForceE(e.pos);
  if (paramDampedWall() && e.bound == 0u) {
    let si = i32(floor(e.pos.x));
    let sj = i32(floor(e.pos.y));
    let eMat = siteAt(si, sj).x;
    if (eMat == 6 || eMat == 7) {
      eSample = sampleE(e.pos);
      let uRho = e.pos.x / params.dx;
      let vRho = e.pos.y / params.dx;
      let i0Rho = clamp(i32(floor(uRho)), 0, max(0, i32(params.nx) - 1));
      let j0Rho = clamp(i32(floor(vRho)), 0, max(0, i32(params.ny) - 1));
      let i1Rho = min(i32(params.nx), i0Rho + 1);
      let j1Rho = min(i32(params.ny), j0Rho + 1);
      let fxRho = clamp(uRho - f32(i0Rho), 0.0, 1.0);
      let fyRho = clamp(vRho - f32(j0Rho), 0.0, 1.0);
      let strideRho = params.nx + 1u;
      let r00c = rho[u32(j0Rho) * strideRho + u32(i0Rho)];
      let r10c = rho[u32(j0Rho) * strideRho + u32(i1Rho)];
      let r01c = rho[u32(j1Rho) * strideRho + u32(i0Rho)];
      let r11c = rho[u32(j1Rho) * strideRho + u32(i1Rho)];
      let localRho =
        (1.0 - fxRho) * (1.0 - fyRho) * r00c +
        fxRho * (1.0 - fyRho) * r10c +
        (1.0 - fxRho) * fyRho * r01c +
        fxRho * fyRho * r11c;

      if (e.pos.x > f32(si) + 0.5) {
        let mR = select(0, siteAt(si + 1, sj).x, si + 1 < i32(params.sceneW));
        if (!(isConductorCode(mR) || isSemiconductorCode(mR))) {
          eSample.x = 0.0;
        } else if (mR != eMat && params.sourceOn != 0u && paramContactUnsticking() && localRho > 0.45) {
          if (eSample.x < 0.0) {
            eSample.x = 0.0;
          }
          eSample.x = eSample.x + min(1.5, 2.0 * localRho);
        }
      } else if (e.pos.x < f32(si) + 0.5) {
        let mL = select(0, siteAt(si - 1, sj).x, si - 1 >= 0);
        if (!(isConductorCode(mL) || isSemiconductorCode(mL))) {
          eSample.x = 0.0;
        } else if (mL != eMat && params.sourceOn != 0u && paramContactUnsticking() && localRho > 0.45) {
          if (eSample.x > 0.0) {
            eSample.x = 0.0;
          }
          eSample.x = eSample.x - min(1.5, 2.0 * localRho);
        }
      }
      if (e.pos.y > f32(sj) + 0.5) {
        let mU = select(0, siteAt(si, sj + 1).x, sj + 1 < i32(params.sceneH));
        if (!(isConductorCode(mU) || isSemiconductorCode(mU))) {
          eSample.y = 0.0;
        } else if (mU != eMat && params.sourceOn != 0u && paramContactUnsticking() && localRho > 0.45) {
          if (eSample.y < 0.0) {
            eSample.y = 0.0;
          }
          eSample.y = eSample.y + min(1.5, 2.0 * localRho);
        }
      } else if (e.pos.y < f32(sj) + 0.5) {
        let mD = select(0, siteAt(si, sj - 1).x, sj - 1 >= 0);
        if (!(isConductorCode(mD) || isSemiconductorCode(mD))) {
          eSample.y = 0.0;
        } else if (mD != eMat && params.sourceOn != 0u && paramContactUnsticking() && localRho > 0.45) {
          if (eSample.y > 0.0) {
            eSample.y = 0.0;
          }
          eSample.y = eSample.y - min(1.5, 2.0 * localRho);
        }
      }
    }
  }
  let bz = sampleB(e.pos);
  let Eeff = eSample + vec2<f32>(params.externalEx, params.externalEy) - fe;

  e.vel = borisPush(e.vel, Eeff, bz, qm, params.dt, params.c);
  e.pos = e.pos + e.vel * params.dt;

  var pv: ParticlePV;
  pv.pos = e.pos;
  pv.vel = e.vel;

  let restitution = paramWallRestitution();
  if (e.bound == 0u) {
    let preVel = pv.vel;
    pv = crossMaterialBoundary(e.oldPos.x, e.oldPos.y, pv, params.electronMass);
    if (restitution != 1.0) {
      if (pv.vel.x * preVel.x < 0.0) {
        pv.vel.x = pv.vel.x * restitution;
      }
      if (pv.vel.y * preVel.y < 0.0) {
        pv.vel.y = pv.vel.y * restitution;
      }
    }
    if (paramDampedWall()) {
      pv = confineToMaterial(e.oldPos.x, e.oldPos.y, pv, restitution);
    }
    recordCrossing(e.oldPos.x, e.oldPos.y, pv.pos.x, pv.pos.y);
  } else {
    pv = reflectDomain(pv);
    if (paramDampedWall()) {
      pv = confineToMaterial(e.oldPos.x, e.oldPos.y, pv, restitution);
      recordCrossing(e.oldPos.x, e.oldPos.y, pv.pos.x, pv.pos.y);
    }
  }

  e.pos = pv.pos;
  e.vel = pv.vel;

  electrons[idx] = e;
}

fn sampleNucleusForceE(p: vec2<f32>) -> vec2<f32> {
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);
  let strideEy = nx + 1u;
  let fk = f32(max(2, i32(round(1.0 / params.dx))));
  let ux = clamp(p.x * fk, 0.0, f32(nx));
  let vy = clamp(p.y * fk, 0.0, f32(ny));

  let iL = u32(clamp(i32(floor(ux - 0.5)), 0, max(0, i32(nx) - 1)));
  let iR = min(iL + 1u, max(nx, 1u) - 1u);
  let wx = select(0.0, smoothstep(f32(iL) + 0.85, f32(iL) + 1.15, ux), iR > iL);
  let j0 = min(u32(floor(vy)), max(ny, 1u) - 1u);
  let j1 = min(j0 + 1u, ny);
  let fy = vy - f32(j0);
  let exL = (1.0 - fy) * fieldEB[j0 * nx + iL] + fy * fieldEB[j1 * nx + iL];
  let exR = (1.0 - fy) * fieldEB[j0 * nx + iR] + fy * fieldEB[j1 * nx + iR];
  let ex = mix(exL, exR, wx);

  let i0 = min(u32(floor(ux)), max(nx, 1u) - 1u);
  let i1 = min(i0 + 1u, nx);
  let fx = ux - f32(i0);
  let jB = u32(clamp(i32(floor(vy - 0.5)), 0, max(0, i32(ny) - 1)));
  let jT = min(jB + 1u, max(ny, 1u) - 1u);
  let wy = select(0.0, smoothstep(f32(jB) + 0.85, f32(jB) + 1.15, vy), jT > jB);
  let eyB = (1.0 - fx) * fieldEB[nEx + jB * strideEy + i0] + fx * fieldEB[nEx + jB * strideEy + i1];
  let eyT = (1.0 - fx) * fieldEB[nEx + jT * strideEy + i0] + fx * fieldEB[nEx + jT * strideEy + i1];
  let ey = mix(eyB, eyT, wy);

  return vec2<f32>(ex, ey);
}

@compute @workgroup_size(64)
fn pushNuclei(@builtin(global_invocation_id) id: vec3<u32>) {
  let k = id.x;
  if (k >= params.nucleusCount) {
    return;
  }

  let fnRawX = atomicExchange(&nucleusForce[2u * k], 0);
  let fnRawY = atomicExchange(&nucleusForce[2u * k + 1u], 0);
  let Fn = vec2<f32>(f32(fnRawX), f32(fnRawY)) / FORCE_SCALE;

  var nuc = nuclei[k];
  nuc.oldPos = nuc.pos;

  let q = nuc.charge;
  let M = nuc.mass;

  let eSample = sampleNucleusForceE(nuc.pos);
  let E = eSample + vec2<f32>(params.externalEx, params.externalEy);

  let fSpring = -params.nucleusSpring * (nuc.pos - nuc.site);

  let F = q * E + fSpring + Fn;

  let dt = params.dt;
  nuc.vel = nuc.vel + (F / M) * dt;
  nuc.pos = nuc.pos + nuc.vel * dt;

  nuclei[k] = nuc;
}
`;

export class PushStage {
  static async create(state: GpuState): Promise<PushStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'pushGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 6,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 7,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'pushGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.fieldEB } },
        { binding: 3, resource: { buffer: state.buffers.nucleusForce } },
        { binding: 4, resource: { buffer: state.buffers.spots } },
        { binding: 5, resource: { buffer: state.buffers.sites } },
        { binding: 6, resource: { buffer: state.buffers.counterAcc } },
        { binding: 7, resource: { buffer: state.buffers.rho } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'pushPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'push',
      WGSL_PUSH,
      pipelineLayout,
      ['pushElectrons', 'pushNuclei'],
    );

    return new PushStage(
      state,
      group1,
      pipelines.pushElectrons,
      pipelines.pushNuclei,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineElectrons: GPUComputePipeline;
  readonly pipelineNuclei: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineElectrons: GPUComputePipeline,
    pipelineNuclei: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineElectrons = pipelineElectrons;
    this.pipelineNuclei = pipelineNuclei;
  }

  encodeElectrons(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineElectrons);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeNuclei(pass: GPUComputePassEncoder): void {
    const count = this.state.params.nucleusCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineNuclei);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encode(pass: GPUComputePassEncoder): void {
    this.encodeElectrons(pass);
    this.encodeNuclei(pass);
  }
}
