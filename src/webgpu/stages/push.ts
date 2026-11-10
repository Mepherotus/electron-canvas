/**
 * @module src/webgpu/stages/push.ts — Executes GPU compute passes for electron/nucleus force accumulation, Boris velocity integration, speed clamping, and material boundary reflection.
 * @scope Owns `WGSL_PUSH` (`pushElectrons`, `pushNuclei`) and `PushStage`.
 * @anti-scope Must never accumulate reaction forces onto nuclei without `FORCE_SCALE` (`65536.0`) fixed-point atomic scaling; must never violate Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in `'full'` or `'displacementOnly'` modes; must never allow reflected coordinates to round onto an impassable cell boundary in `f32`.
 * @invariants
 * - THE stages/push module SHALL accumulate electron-on-nucleus bond and core reaction forces enforcing exact Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in both `'full'` and `'displacementOnly'` modes into `nucleusForce` using `atomicAdd` scaled by `FORCE_SCALE = 65536.0` and divide back (with `atomicExchange` zeroing) in `pushNuclei`.
 * - WHEN `pushElectrons` integrates a free electron (`bound == 0u`), THE stages/push module SHALL zero `sampleE` components facing non-conducting neighbors (`Vacuum`, `Insulator`, or open `Switch`) and apply conductor-facing interface unsticking (`localRho > 0.45`) when `params.sourceOn != 0u && paramContactUnsticking()` inside equipotential electrode cells (`code == 6 || code == 7`) when `paramDampedWall()` is enabled, clamp speed to `MAX_FREE_ELECTRON_SPEED` (`3.4`), and reflect impassable boundary crossings into `[iOld + EDGE_EPS, iOld + 1 - EDGE_EPS]`.
 * - THE stages/push module SHALL perform specular boundary reflection (`vn -> -vn`) in `crossMaterialBoundary`, scale reflected velocity components by `paramWallRestitution()` (defaulting to `0.35` when `paramDampedWall()` is true and `1.0` when false, matching `src/sim/engine.ts`), and when `paramDampedWall()` is true enforce work-function boundary confinement (`confineToMaterial`) so electrons inside a solid material (`code > 0`) cannot escape into `Vacuum` (`code <= 0`) cells and any electron in a `Vacuum` cell adjacent to a material cell is clamped back inside the material boundary with damped outward normal velocity.
 * - WHEN `pushElectrons` evaluates core interactions and Fermi degeneracy pressure, THE stages/push module SHALL skip zero-separation core forces (`r2R <= 1e-24`), evaluate static core pseudopotentials across `contactShielded` electrode nuclei and empty vacuum neighbors when `paramMirrorBoundaryCore()` is true in `'full'` mode (`params.latticeMode == 0u`), and bilinearly interpolate the 3x3 Sobel-smoothed centered charge gradients at the 4 corners of cell `(i0, j0)` with clamped neighbor coordinates.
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

const MAX_FREE_ELECTRON_SPEED: f32 = 3.4;

struct ParticlePV {
  pos: vec2<f32>,            // offset 0, size 8
  vel: vec2<f32>,            // offset 8, size 8 -> total stride: 16 bytes
};

fn borisPush(v: vec2<f32>, E: vec2<f32>, bz: f32, qm: f32, dt: f32, c: f32) -> vec2<f32> {
  let halfDt = dt * 0.5;
  let qmHalf = qm * halfDt;

  if (c > 0.0) {
    let invCSq = 1.0 / (c * c);
    let vSq = dot(v, v);
    let gamma0 = 1.0 / sqrt(max(1e-6, 1.0 - vSq * invCSq));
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

fn handleXCrossing(
  iOld: i32,
  jCurrent: i32,
  iNew: i32,
  xEdge: f32,
  pv: ParticlePV,
  m: f32
) -> ParticlePV {
  var res = pv;
  let offOld = siteOffset(iOld, jCurrent);
  let offNew = siteOffset(iNew, jCurrent);
  let delta = transitionDelta(iOld, jCurrent, iNew, jCurrent);

  if (delta == 0.0) {
    return res;
  }

  let vn = res.vel.x;
  let eKinNormal = 0.5 * m * vn * vn;

  if (eKinNormal > delta) {
    let s = select(-1.0, 1.0, vn >= 0.0);
    res.vel.x = s * sqrt(vn * vn - (2.0 * delta) / m);
  } else {
    res.vel.x = -vn;
    let reflX = 2.0 * xEdge - res.pos.x;
    if (reflX < f32(iOld) || reflX >= f32(iOld + 1)) {
      res.pos.x = max(f32(iOld) + EDGE_EPS, min(f32(iOld + 1) - EDGE_EPS, reflX));
    } else {
      res.pos.x = reflX;
    }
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
  let offOld = siteOffset(iCurrent, jOld);
  let offNew = siteOffset(iCurrent, jNew);
  let delta = transitionDelta(iCurrent, jOld, iCurrent, jNew);

  if (delta == 0.0) {
    return res;
  }

  let vn = res.vel.y;
  let eKinNormal = 0.5 * m * vn * vn;

  if (eKinNormal > delta) {
    let s = select(-1.0, 1.0, vn >= 0.0);
    res.vel.y = s * sqrt(vn * vn - (2.0 * delta) / m);
  } else {
    res.vel.y = -vn;
    let reflY = 2.0 * yEdge - res.pos.y;
    if (reflY < f32(jOld) || reflY >= f32(jOld + 1)) {
      res.pos.y = max(f32(jOld) + EDGE_EPS, min(f32(jOld + 1) - EDGE_EPS, reflY));
    } else {
      res.pos.y = reflY;
    }
  }
  return res;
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
    let initialEkin = 0.5 * m * (pv.vel.x * pv.vel.x + pv.vel.y * pv.vel.y);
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
        pv.pos.x = max(f32(iOld) + EDGE_EPS, min(f32(iOld + 1) - EDGE_EPS, pv.pos.x));
        pv.pos.y = max(f32(jOld) + EDGE_EPS, min(f32(jOld + 1) - EDGE_EPS, pv.pos.y));
      }
    }
  }

  let sceneW = f32(params.sceneW);
  let sceneH = f32(params.sceneH);

  if (pv.pos.x < 0.0) {
    pv.pos.x = min(sceneW - EDGE_EPS, abs(pv.pos.x));
    pv.vel.x = abs(pv.vel.x);
  } else if (pv.pos.x >= sceneW) {
    pv.pos.x = max(0.0, 2.0 * sceneW - pv.pos.x - EDGE_EPS);
    pv.vel.x = -abs(pv.vel.x);
  }

  if (pv.pos.y < 0.0) {
    pv.pos.y = min(sceneH - EDGE_EPS, abs(pv.pos.y));
    pv.vel.y = abs(pv.vel.y);
  } else if (pv.pos.y >= sceneH) {
    pv.pos.y = max(0.0, 2.0 * sceneH - pv.pos.y - EDGE_EPS);
    pv.vel.y = -abs(pv.vel.y);
  }

  return pv;
}

fn reflectDomain(pvIn: ParticlePV) -> ParticlePV {
  var pv = pvIn;
  let sceneW = f32(params.sceneW);
  let sceneH = f32(params.sceneH);

  if (pv.pos.x < 0.0) {
    pv.pos.x = min(sceneW - EDGE_EPS, abs(pv.pos.x));
    pv.vel.x = abs(pv.vel.x);
  } else if (pv.pos.x >= sceneW) {
    pv.pos.x = max(0.0, 2.0 * sceneW - pv.pos.x - EDGE_EPS);
    pv.vel.x = -abs(pv.vel.x);
  }

  if (pv.pos.y < 0.0) {
    pv.pos.y = min(sceneH - EDGE_EPS, abs(pv.pos.y));
    pv.vel.y = abs(pv.vel.y);
  } else if (pv.pos.y >= sceneH) {
    pv.pos.y = max(0.0, 2.0 * sceneH - pv.pos.y - EDGE_EPS);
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
      let u = e.pos.x / params.dx;
      let v = e.pos.y / params.dx;
      let i0 = i32(floor(u));
      let j0 = i32(floor(v));
      if (i0 >= 0 && i0 < i32(params.nx) && j0 >= 0 && j0 < i32(params.ny)) {
        let fx = u - f32(i0);
        let fy = v - f32(j0);
        let stride = params.nx + 1u;
        let u0 = u32(i0);
        let u1 = u0 + 1u;
        let row0 = u32(j0) * stride;
        let row1 = u32(j0 + 1) * stride;
        let r00 = rho[row0 + u0];
        let r10 = rho[row0 + u1];
        let r01 = rho[row1 + u0];
        let r11 = rho[row1 + u1];
        let w00 = (1.0 - fx) * (1.0 - fy);
        let w10 = fx * (1.0 - fy);
        let w01 = (1.0 - fx) * fy;
        let w11 = fx * fy;
        let localRho = w00 * r00 + w10 * r10 + w01 * r01 + w11 * r11;
        if (localRho < 0.0) {
          let um1 = u32(max(0, i0 - 1));
          let up2 = min(params.nx, u1 + 1u);
          let rowM1 = u32(max(0, j0 - 1)) * stride;
          let row2 = min(params.ny, u32(j0 + 2)) * stride;

          let rmm = rho[rowM1 + um1];
          let r0m = rho[rowM1 + u0];
          let r1m = rho[rowM1 + u1];
          let r2m = rho[rowM1 + up2];

          let rm0 = rho[row0 + um1];
          let r20 = rho[row0 + up2];

          let rm1 = rho[row1 + um1];
          let r21 = rho[row1 + up2];

          let rm2 = rho[row2 + um1];
          let r02 = rho[row2 + u0];
          let r12 = rho[row2 + u1];
          let r22 = rho[row2 + up2];

          let gx00 = (r1m - rmm) + 2.0 * (r10 - rm0) + (r11 - rm1);
          let gy00 = (rm1 - rmm) + 2.0 * (r01 - r0m) + (r11 - r1m);

          let gx10 = (r2m - r0m) + 2.0 * (r20 - r00) + (r21 - r01);
          let gy10 = (r01 - r0m) + 2.0 * (r11 - r1m) + (r21 - r2m);

          let gx01 = (r10 - rm0) + 2.0 * (r11 - rm1) + (r12 - rm2);
          let gy01 = (rm2 - rm0) + 2.0 * (r02 - r00) + (r12 - r10);

          let gx11 = (r20 - r00) + 2.0 * (r21 - r01) + (r22 - r02);
          let gy11 = (r02 - r00) + 2.0 * (r12 - r10) + (r22 - r20);

          let inv8Dx = 1.0 / (8.0 * params.dx);
          let drhoDx = (w00 * gx00 + w10 * gx10 + w01 * gx01 + w11 * gx11) * inv8Dx;
          let drhoDy = (w00 * gy00 + w10 * gy10 + w01 * gy01 + w11 * gy11) * inv8Dx;
          var fDeg = vec2<f32>(
            params.fermiPressure * (-localRho) * drhoDx,
            params.fermiPressure * (-localRho) * drhoDy
          );
          let fDegSq = dot(fDeg, fDeg);
          let MAX_FERMI_FORCE: f32 = 0.5;
          if (fDegSq > MAX_FERMI_FORCE * MAX_FERMI_FORCE) {
            fDeg = fDeg * (MAX_FERMI_FORCE / sqrt(fDegSq));
          }
          fe = fe + fDeg;
        }
      }
    }
  }

  let qm = -1.0 / params.electronMass;
  var eSample = sampleE(e.pos);
  if (paramDampedWall() && e.bound == 0u) {
    let si = i32(floor(e.pos.x));
    let sj = i32(floor(e.pos.y));
    let eMat = siteAt(si, sj).x;
    if (eMat == 6 || eMat == 7) {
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

  e.vel = borisPush(e.vel, Eeff, bz, qm, params.dt, 0.0);
  if (e.bound == 0u) {
    let speedSq = dot(e.vel, e.vel);
    if (speedSq > MAX_FREE_ELECTRON_SPEED * MAX_FREE_ELECTRON_SPEED) {
      e.vel = e.vel * (MAX_FREE_ELECTRON_SPEED / sqrt(speedSq));
    }
  }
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

  let eSample = sampleE(nuc.pos);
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
