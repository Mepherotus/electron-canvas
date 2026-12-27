// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/stages/push.ts — Executes GPU compute passes for electron/nucleus force accumulation, adjoint Esirkepov electric gather, relativistic Boris velocity integration, and 4-momentum material boundary crossings.
 * @scope Owns `WGSL_PUSH` (`BAND_COLLAR_WIDTH`, `effectiveHostCode`, `isSparseDopantIon`, `isEmbeddedDopantIon`, `effectiveSiteOffset`, `semiNeighborOffset`, `bandOffsetInCell`, `bandForceAt`, `faceTransitionDelta`, `fermiSiteDeficit`, `contactSaddleBoost`, `isBoundImpassable`, `spotOrbitalParams`, `pushElectrons`, `pushNuclei`, `sampleNucleusForceE`) and `PushStage`.
 * @anti-scope Must never accumulate reaction forces onto nuclei without `FORCE_SCALE` (`65536.0`) fixed-point atomic scaling; must never violate Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in `'full'` or `'displacementOnly'` modes; must never clamp free-electron coordinate speed to an ad-hoc ceiling below `params.c`; must never allow reflected coordinates to round onto an impassable cell boundary in `f32`; must never apply the continuous band collar to `bound == 1u` valence electrons or to virtual compensated `code 9` cells.
 * @invariants
 * - WHEN `pushElectrons` evaluates a `bound == 0u` free electron in or next to a real semiconductor host (`isSemiconductorCode`, excluding virtual code `9`), THE stages/push module SHALL apply the upward-only C1 Hermite band collar `bandOffsetInCell` / `bandForceAt` (collar width `BAND_COLLAR_WIDTH`) and the clamped `faceTransitionDelta` across non-semiconductor faces, while `bound == 1u` valence electrons stay on `effectiveSiteOffset`.
 * - WHEN `recordCrossing` evaluates a directed counter segment, THE stages/push module SHALL apply the DEBT-18 half-plane sign-transition rule (`+1` iff `dOld < 0 && dNew >= 0`, `-1` iff `dOld >= 0 && dNew < 0`, `u in [0, 1]`) so endpoint landings telescope without double counting.
 * - THE stages/push module SHALL accumulate electron-on-nucleus bond and core reaction forces enforcing exact Hamiltonian canonical forces (`Fn = -dU/dR_k = -fR`) in both `'full'` and `'displacementOnly'` modes into `nucleusForce` using `atomicAdd` scaled by `FORCE_SCALE = 65536.0`, divide back (with `atomicExchange` zeroing) in `pushNuclei`, and gather nuclear electrostatic forces via `sampleNucleusForceE` (a purely position-dependent C^1 `smoothstep` collar of half-width `0.15` Yee cells around integer Yee grid nodes matching `sampleForceE` outside the collar and canceling self-field jumps at equilibrium site centers).
 * - WHEN `pushElectrons` integrates an electron (`bound != 2u`), THE stages/push module SHALL gather bulk electric forces everywhere via `sampleForceE(e.pos)`, advance velocity via relativistic `borisPush(..., params.c)` preserving `|v| < params.c`, and resolve potential-step boundary crossings via 4-momentum conservation (`crossBarrier4Mom`) with 1-ULP specular reflection (`oneUlpBelow` / `reflectIntoCell`).
 * - THE stages/push module SHALL perform specular boundary reflection (`vn -> -vn`) in `crossMaterialBoundary` (including `1e30` Vacuum barrier confinement when `paramDampedWall()` is true), scale reflected velocity components by `paramWallRestitution()` (defaulting to `1.0` in both damped and specular regimes unless explicitly overridden via `wallRestitution`), and when `paramDampedWall()` is true enforce fallback material confinement (`confineToMaterial`) for any electron landing in a `Vacuum` (`code <= 0`) cell.
 * - WHEN `params.switchOpen != 0u` and a crossed unit-cell face adjoins a `Switch` (`code == 8`) site — including internal `Switch | Switch` faces — THE stages/push module SHALL return a `1e30` eV barrier from `transitionDelta` before the `mFrom == mTo` early-out, so `crossBarrier4Mom` specularly reflects every crossing with no position snapping, velocity kick or `fields.ts` change.
 * - WHEN `pushElectrons` evaluates a bound electron, THE stages/push module SHALL read `spotOrbitalParams(sp)` (on-site `dir == 4u` host orbitals track live `matBondStiffness`/`matBindingEnergy`; dopant spots keep their baked `spotStiffness`/`spotFreeingEnergy`) and apply the smooth saturating Gaussian force `fBond = -(k * exp(-0.5 * k * distSq / Ef)) * d` with equal-and-opposite `FORCE_SCALE` nucleus reaction (`-0.5 * fBond` per shared nucleus, `-fBond` on the on-site host), with no harmonic or quartic-wall stiffening and no `springU < Ef` cutoff so a saddle-point maximum restoring force exists at `q E_crit = sqrt(k * Eb / e)`.
 * - WHEN `pushElectrons` evaluates Fermi degeneracy pressure in a heterogeneous lattice, THE stages/push module SHALL resolve the effective host code (raw, sparse `Donor`/`Acceptor`, or virtual code `9`) for band offsets, subtract `params.fermiPressure * grad(fermiSiteDeficit)` alongside the density-pressure gradient, apply the symmetric `contactSaddleBoost` crest test only on Conductor -> P-Acceptor faces, and confine bound `Eb >= 3.5` orbitals specularly with `isBoundImpassable`; free electrons are governed solely by the `transitionDelta` open-Switch `1e30` barrier.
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
  if (code <= 0 || code > 8) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.5;
}

const BAND_COLLAR_WIDTH: f32 = 0.22;

fn isNDopedCode(code: i32) -> bool {
  if (code <= 0 || code > 8) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.5 && matValenceElectrons(u) > matBondSlots(u);
}

fn isPAcceptorCode(code: i32) -> bool {
  if (code <= 0 || code > 8) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.5 && matValenceElectrons(u) < matBondSlots(u);
}

fn isIntrinsicHostCode(code: i32) -> bool {
  if (code <= 0 || code > 8) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) < 3.5 && matValenceElectrons(u) == matBondSlots(u);
}

fn isSparseDopantIon(i: i32, j: i32) -> i32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return 0;
  }
  let mc = siteAt(i, j).x;
  let d = select(0, 1, isNDopedCode(mc)) - select(0, 1, isPAcceptorCode(mc));
  if (d == 0) {
    return 0;
  }
  let w = i32(params.sceneW);
  let h = i32(params.sceneH);
  var same = 0;
  if (i + 1 < w && siteAt(i + 1, j).x == mc) { same = same + 1; }
  if (i - 1 >= 0 && siteAt(i - 1, j).x == mc) { same = same + 1; }
  if (j + 1 < h && siteAt(i, j + 1).x == mc) { same = same + 1; }
  if (j - 1 >= 0 && siteAt(i, j - 1).x == mc) { same = same + 1; }
  if (same >= 2) { return 0; }
  return d;
}

fn effectiveHostCode(i: i32, j: i32) -> i32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return -1;
  }
  let code = siteAt(i, j).x;
  if (!isIntrinsicHostCode(code)) {
    return code;
  }
  var nSparse = 0;
  var pSparse = 0;
  for (var k: i32 = 0; k < 9; k = k + 1) {
    if (k == 4) { continue; }
    let di = (k % 3) - 1;
    let dj = (k / 3) - 1;
    let sd = isSparseDopantIon(i + di, j + dj);
    if (sd > 0) { nSparse = nSparse + 1; }
    else if (sd < 0) { pSparse = pSparse + 1; }
  }
  if (nSparse > pSparse) { return 4; }
  if (pSparse > nSparse) { return 5; }
  if (nSparse > 0) { return 9; }
  return code;
}

fn isEmbeddedDopantIon(i: i32, j: i32, code: i32) -> bool {
  if (!isNDopedCode(code) && !isPAcceptorCode(code)) {
    return false;
  }
  var same = 0;
  let w = i32(params.sceneW);
  let h = i32(params.sceneH);
  if (i + 1 < w && siteAt(i + 1, j).x == code) { same = same + 1; }
  if (i - 1 >= 0 && siteAt(i - 1, j).x == code) { same = same + 1; }
  if (j + 1 < h && siteAt(i, j + 1).x == code) { same = same + 1; }
  if (j - 1 >= 0 && siteAt(i, j - 1).x == code) { same = same + 1; }
  if (same < 2) {
    return true;
  }
  return (i % 2 == 0) && (j % 2 == 0);
}

fn spotOrbitalParams(sp: Spot) -> vec2<f32> {
  var k = sp.stiffness;
  var Ef = sp.freeingEnergy;
  if (sp.dir == 4u && sp.a >= 0) {
    let siteIdx = nuclei[u32(sp.a)].siteIndex;
    let code = sites[siteIdx].x;
    if (code > 0) {
      let si = i32(siteIdx % params.sceneW);
      let sj = i32(siteIdx / params.sceneW);
      if (!isEmbeddedDopantIon(si, sj, code) || sp.freeingEnergy < 3.5) {
        let hc = effectiveHostCode(si, sj);
        if (hc == 9) {
          k = 0.5 * (matBondStiffness(4u) + matBondStiffness(5u));
          Ef = 0.5 * (matBindingEnergy(4u) + matBindingEnergy(5u));
        } else if (hc > 0) {
          let u = u32(hc);
          k = matBondStiffness(u);
          Ef = matBindingEnergy(u);
        }
      }
    }
  }
  return vec2<f32>(k, Ef);
}

fn effectiveSiteOffset(i: i32, j: i32) -> f32 {
  let hc = effectiveHostCode(i, j);
  if (hc < 0) {
    return 1e30;
  }
  if (hc == 8) {
    return 0.0;
  }
  if (hc == 9) {
    return 0.5 * (matEnergyOffset(4u) + matEnergyOffset(5u));
  }
  return matEnergyOffset(u32(hc));
}

fn semiNeighborOffset(i: i32, j: i32) -> f32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return -1e30;
  }
  let hc = effectiveHostCode(i, j);
  if (!isSemiconductorCode(hc)) {
    return -1e30;
  }
  return matEnergyOffset(u32(hc));
}

fn bandOffsetInCell(ci: i32, cj: i32, pos: vec2<f32>) -> f32 {
  let fx = clamp(pos.x - f32(ci), 0.0, 1.0);
  let fy = clamp(pos.y - f32(cj), 0.0, 1.0);
  let dx = min(fx, 1.0 - fx);
  let dy = min(fy, 1.0 - fy);
  let hc = effectiveHostCode(ci, cj);
  if (
    ci < 0 || ci >= i32(params.sceneW) ||
    cj < 0 || cj >= i32(params.sceneH) ||
    !isSemiconductorCode(hc)
  ) {
    if (hc < 0) {
      return 1e30;
    }
    if (hc == 8) {
      return 0.0;
    }
    if (hc == 9) {
      return 0.5 * (matEnergyOffset(4u) + matEnergyOffset(5u));
    }
    return matEnergyOffset(u32(hc));
  }
  let eSelf = matEnergyOffset(u32(hc));
  if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) {
    return eSelf;
  }
  let sx = select(-1, 1, fx >= 0.5);
  let sy = select(-1, 1, fy >= 0.5);
  let ux = clamp((BAND_COLLAR_WIDTH - dx) / BAND_COLLAR_WIDTH, 0.0, 1.0);
  let uy = clamp((BAND_COLLAR_WIDTH - dy) / BAND_COLLAR_WIDTH, 0.0, 1.0);
  let ax = ux * ux * (3.0 - 2.0 * ux);
  let ay = uy * uy * (3.0 - 2.0 * uy);
  let m00 = eSelf;
  var m10 = eSelf;
  var m01 = eSelf;
  var m11 = eSelf;
  for (var nb: i32 = 0; nb < 3; nb = nb + 1) {
    if (nb == 0 && ux == 0.0) { continue; }
    if (nb == 1 && uy == 0.0) { continue; }
    if (nb == 2 && (ux == 0.0 || uy == 0.0)) { continue; }
    let ni = select(ci, ci + sx, nb != 1);
    let nj = select(cj, cj + sy, nb != 0);
    let eNbr = semiNeighborOffset(ni, nj);
    if (nb == 0) { m10 = max(eSelf, eNbr); }
    else if (nb == 1) { m01 = max(eSelf, eNbr); }
    else { m11 = max(max(m10, m01), eNbr); }
  }
  if (ux == 0.0 || uy == 0.0) {
    m11 = max(m10, m01);
  }
  if (m10 == m00 && m01 == m00 && m11 == m00) {
    return m00;
  }
  return (1.0 - ax) * (1.0 - ay) * m00
    + ax * (1.0 - ay) * m10
    + (1.0 - ax) * ay * m01
    + ax * ay * m11;
}

fn bandForceAt(pos: vec2<f32>) -> vec2<f32> {
  let ci = i32(floor(pos.x));
  let cj = i32(floor(pos.y));
  if (
    ci < 0 || ci >= i32(params.sceneW) ||
    cj < 0 || cj >= i32(params.sceneH)
  ) {
    return vec2<f32>(0.0, 0.0);
  }
  let fx = clamp(pos.x - f32(ci), 0.0, 1.0);
  let fy = clamp(pos.y - f32(cj), 0.0, 1.0);
  let dx = min(fx, 1.0 - fx);
  let dy = min(fy, 1.0 - fy);
  if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) {
    return vec2<f32>(0.0, 0.0);
  }
  let hc = effectiveHostCode(ci, cj);
  if (!isSemiconductorCode(hc)) {
    return vec2<f32>(0.0, 0.0);
  }
  let eSelf = matEnergyOffset(u32(hc));
  let sx = select(-1, 1, fx >= 0.5);
  let sy = select(-1, 1, fy >= 0.5);
  let ux = clamp((BAND_COLLAR_WIDTH - dx) / BAND_COLLAR_WIDTH, 0.0, 1.0);
  let uy = clamp((BAND_COLLAR_WIDTH - dy) / BAND_COLLAR_WIDTH, 0.0, 1.0);
  let ax = ux * ux * (3.0 - 2.0 * ux);
  let ay = uy * uy * (3.0 - 2.0 * uy);
  let m00 = eSelf;
  var m10 = eSelf;
  var m01 = eSelf;
  var m11 = eSelf;
  for (var nb: i32 = 0; nb < 3; nb = nb + 1) {
    if (nb == 0 && ux == 0.0) { continue; }
    if (nb == 1 && uy == 0.0) { continue; }
    if (nb == 2 && (ux == 0.0 || uy == 0.0)) { continue; }
    let ni = select(ci, ci + sx, nb != 1);
    let nj = select(cj, cj + sy, nb != 0);
    let eNbr = semiNeighborOffset(ni, nj);
    if (nb == 0) { m10 = max(eSelf, eNbr); }
    else if (nb == 1) { m01 = max(eSelf, eNbr); }
    else { m11 = max(max(m10, m01), eNbr); }
  }
  if (ux == 0.0 || uy == 0.0) {
    m11 = max(m10, m01);
  }
  if (m10 == m00 && m01 == m00 && m11 == m00) {
    return vec2<f32>(0.0, 0.0);
  }
  let dax = f32(sx) * (6.0 * ux * (1.0 - ux)) / BAND_COLLAR_WIDTH;
  let day = f32(sy) * (6.0 * uy * (1.0 - uy)) / BAND_COLLAR_WIDTH;
  let dUdx = dax * ((1.0 - ay) * (m10 - m00) + ay * (m11 - m01));
  let dUdy = day * ((1.0 - ax) * (m01 - m00) + ax * (m11 - m10));
  return vec2<f32>(-dUdx, -dUdy);
}

fn fermiSiteDeficit(i: i32, j: i32) -> f32 {
  let code = effectiveHostCode(i, j);
  if (code == 9) {
    return 0.875;
  }
  if (!isSemiconductorCode(code)) {
    return 0.0;
  }
  if (isNDopedCode(code)) {
    return 0.75;
  }
  return 1.0;
}

fn semiContactDoping(si: i32, sj: i32) -> i32 {
  let hc = effectiveHostCode(si, sj);
  if (isNDopedCode(hc)) { return 1; }
  if (isPAcceptorCode(hc)) { return -1; }
  return 0;
}

fn contactSaddleBoost(iFrom: i32, jFrom: i32, iTo: i32, jTo: i32) -> f32 {
  if (
    iFrom < 0 || iFrom >= i32(params.sceneW) ||
    jFrom < 0 || jFrom >= i32(params.sceneH) ||
    iTo < 0 || iTo >= i32(params.sceneW) ||
    jTo < 0 || jTo >= i32(params.sceneH)
  ) {
    return 0.0;
  }
  let cFrom = isConductorCode(siteAt(iFrom, jFrom).x);
  let cTo = isConductorCode(siteAt(iTo, jTo).x);
  if (cFrom == cTo) {
    return 0.0;
  }
  let dSemi = select(semiContactDoping(iFrom, jFrom), semiContactDoping(iTo, jTo), cFrom);
  if (dSemi == -1) {
    return 3.0;
  }
  return 0.0;
}

fn transitionDelta(iFrom: i32, jFrom: i32, iTo: i32, jTo: i32) -> f32 {
  if (
    iFrom >= 0 && iFrom < i32(params.sceneW) &&
    jFrom >= 0 && jFrom < i32(params.sceneH) &&
    iTo >= 0 && iTo < i32(params.sceneW) &&
    jTo >= 0 && jTo < i32(params.sceneH)
  ) {
    let mFrom = effectiveHostCode(iFrom, jFrom);
    let mTo = effectiveHostCode(iTo, jTo);
    if (params.switchOpen != 0u && (mFrom == 8 || mTo == 8)) {
      return 1e30;
    }
    if (mFrom == mTo) {
      return 0.0;
    }
    if (isSemiconductorCode(mFrom) && isSemiconductorCode(mTo)) {
      return 0.0;
    }
    if (paramDampedWall() && mFrom > 0 && mTo <= 0) {
      return 1e30;
    }
  }
  return computeDelta(effectiveSiteOffset(iTo, jTo), effectiveSiteOffset(iFrom, jFrom));
}

fn faceTransitionDelta(
  iFrom: i32,
  jFrom: i32,
  iTo: i32,
  jTo: i32,
  facePos: vec2<f32>
) -> f32 {
  let base = transitionDelta(iFrom, jFrom, iTo, jTo);
  if (base >= 1e20) {
    return base;
  }
  if (
    iFrom >= 0 && iFrom < i32(params.sceneW) &&
    jFrom >= 0 && jFrom < i32(params.sceneH) &&
    iTo >= 0 && iTo < i32(params.sceneW) &&
    jTo >= 0 && jTo < i32(params.sceneH)
  ) {
    let mFrom = effectiveHostCode(iFrom, jFrom);
    let mTo = effectiveHostCode(iTo, jTo);
    if (isSemiconductorCode(mFrom) != isSemiconductorCode(mTo)) {
      return computeDelta(
        bandOffsetInCell(iTo, jTo, facePos),
        bandOffsetInCell(iFrom, jFrom, facePos)
      );
    }
  }
  return base;
}

fn crossBarrier4Mom(
  vel: vec2<f32>,
  nHat: vec2<f32>,
  delta: f32,
  saddle: f32,
  m: f32
) -> Barrier4MomResult {
  let un = dot(vel, nHat);
  let vTang = vel - un * nHat;
  if (delta >= 1e20 || saddle >= 1e20) {
    return Barrier4MomResult(vel - 2.0 * un * nHat, 1u, 0u);
  }
  let c2 = params.c * params.c;
  let invC2 = 1.0 / c2;
  let gamma = 1.0 / sqrt(max(1e-7, 1.0 - dot(vel, vel) * invC2));
  let unProper = gamma * un;
  let uTang = gamma * vTang;
  if (saddle > 0.0) {
    let crestDelta = max(0.0, delta) + saddle;
    let dGammaCrest = -crestDelta / (m * c2);
    let gammaCrest = gamma + dGammaCrest;
    let unSqCrest = unProper * unProper + dGammaCrest * (2.0 * gamma + dGammaCrest) * c2;
    if (gammaCrest <= 1.0 || unSqCrest <= 0.0) {
      return Barrier4MomResult(vel - 2.0 * un * nHat, 1u, 0u);
    }
  }
  let dGamma = -delta / (m * c2);
  let gammaNew = gamma + dGamma;
  let unSqNew = unProper * unProper + dGamma * (2.0 * gamma + dGamma) * c2;
  if (gammaNew <= 1.0 || unSqNew <= 0.0) {
    return Barrier4MomResult(vel - 2.0 * un * nHat, 1u, 0u);
  }
  let uNew = uTang + sqrt(unSqNew) * nHat;
  return Barrier4MomResult(uNew / sqrt(1.0 + dot(uNew, uNew) * invC2), 0u, 0u);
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

    let dx = pv.pos.x - xOld;
    let dy = pv.pos.y - yOld;
    let tx = select(0.0, clamp((xEdge - xOld) / dx, 0.0, 1.0), dx != 0.0);
    let ty = select(0.0, clamp((yEdge - yOld) / dy, 0.0, 1.0), dy != 0.0);
    let yAtX = yOld + tx * dy;
    let xAtY = xOld + ty * dx;

    let xFirst = crossedX && (!crossedY || tx <= ty);
    let stepCount = select(1, 2, crossedX && crossedY);
    for (var passIdx: i32 = 0; passIdx < 3; passIdx = passIdx + 1) {
      if (passIdx >= stepCount && passIdx < 2) { continue; }
      var doX = false;
      var iFrom = iOld;
      var jFrom = jOld;
      var iTo = iNew;
      var jTo = jNew;
      var facePos = vec2<f32>(xEdge, yEdge);
      if (passIdx == 2) {
        let iFinal = i32(floor(pv.pos.x));
        let jFinal = i32(floor(pv.pos.y));
        if (iFinal == iOld || jFinal == jOld) { continue; }
        iTo = iFinal;
        jTo = jFinal;
      } else {
        doX = select(!xFirst, xFirst, passIdx == 0);
        if (doX) {
          jTo = jFrom;
          facePos = vec2<f32>(xEdge, yAtX);
          if (passIdx == 1) {
            let jInter = i32(floor(pv.pos.y));
            jFrom = jInter;
            jTo = jInter;
            let yAtX2 = select(yAtX, clamp(2.0 * yEdge - yAtX, f32(jOld), oneUlpBelow(f32(jOld + 1))), jInter == jOld);
            facePos = vec2<f32>(xEdge, yAtX2);
          }
        } else {
          iTo = iFrom;
          facePos = vec2<f32>(xAtY, yEdge);
          if (passIdx == 1) {
            let iInter = i32(floor(pv.pos.x));
            iFrom = iInter;
            iTo = iInter;
            let xAtY2 = select(xAtY, clamp(2.0 * xEdge - xAtY, f32(iOld), oneUlpBelow(f32(iOld + 1))), iInter == iOld);
            facePos = vec2<f32>(xAtY2, yEdge);
          }
        }
      }
      let delta = faceTransitionDelta(iFrom, jFrom, iTo, jTo, facePos);
      if (passIdx == 2) {
        let deltaFinal = max(0.0, delta);
        if (deltaFinal > initialEkin) {
          pv.vel.x = -pvIn.vel.x;
          pv.vel.y = -pvIn.vel.y;
          pv.pos.x = reflectIntoCell(pv.pos.x, iOld);
          pv.pos.y = reflectIntoCell(pv.pos.y, jOld);
        }
      } else {
        let saddle = contactSaddleBoost(iFrom, jFrom, iTo, jTo);
        if (delta != 0.0 || saddle != 0.0) {
          let nHat = select(vec2<f32>(0.0, select(-1.0, 1.0, pv.vel.y >= 0.0)), vec2<f32>(select(-1.0, 1.0, pv.vel.x >= 0.0), 0.0), doX);
          let step = crossBarrier4Mom(pv.vel, nHat, delta, saddle, m);
          pv.vel = step.vel;
          if (step.reflected != 0u) {
            if (doX) { pv.pos.x = reflectIntoCell(2.0 * xEdge - pv.pos.x, iFrom); }
            else { pv.pos.y = reflectIntoCell(2.0 * yEdge - pv.pos.y, jFrom); }
          }
        }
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

fn isBoundImpassable(i: i32, j: i32, allowInsulator: bool) -> bool {
  let c = siteMatSafe(i, j);
  if (c <= 0) {
    return true;
  }
  if (!allowInsulator && params.switchOpen != 0u && c == 8) {
    return true;
  }
  if (!allowInsulator && c <= 8) {
    let u = u32(c);
    if (matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matBindingEnergy(u) >= 3.5) {
      return true;
    }
  }
  return false;
}

fn confineToMaterial(xOld: f32, yOld: f32, pvIn: ParticlePV, restitution: f32, allowInsulator: bool) -> ParticlePV {
  var pv = pvIn;
  let iCur = i32(floor(pv.pos.x));
  let jCur = i32(floor(pv.pos.y));
  let iOld = i32(floor(xOld));
  let jOld = i32(floor(yOld));
  if (!isBoundImpassable(iCur, jCur, allowInsulator)) {
    return pv;
  }

  let eps = 1e-3;
  if (!isBoundImpassable(iOld, jOld, allowInsulator)) {
    let mXBlocked = isBoundImpassable(iCur, jOld, allowInsulator);
    let mYBlocked = isBoundImpassable(iOld, jCur, allowInsulator);
    let clampX = iCur != iOld && (mXBlocked || jCur == jOld);
    let clampY = jCur != jOld && (mYBlocked || iCur == iOld);
    if (clampX || (!clampY && iCur != iOld)) {
      pv.pos.x = select(f32(iOld) + eps, f32(iOld + 1) - eps, iCur > iOld);
      pv.vel.x = select(abs(pv.vel.x), -abs(pv.vel.x), iCur > iOld) * restitution;
    }
    if (clampY || (!clampX && jCur != jOld)) {
      pv.pos.y = select(f32(jOld) + eps, f32(jOld + 1) - eps, jCur > jOld);
      pv.vel.y = select(abs(pv.vel.y), -abs(pv.vel.y), jCur > jOld) * restitution;
    }
    if (isBoundImpassable(i32(floor(pv.pos.x)), i32(floor(pv.pos.y)), allowInsulator)) {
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
        if (!isBoundImpassable(ni, nj, allowInsulator)) {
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
    let ax = line.x;
    let ay = line.y;
    let abx = line.z - ax;
    let aby = line.w - ay;
    let abLenSq = abx * abx + aby * aby;
    if (!(abLenSq > 0.0)) {
      continue;
    }
    let dOld = abx * (yOld - ay) - aby * (xOld - ax);
    let dNew = abx * (yNew - ay) - aby * (xNew - ax);
    let crossPos = dOld < 0.0 && dNew >= 0.0;
    let crossNeg = dOld >= 0.0 && dNew < 0.0;
    if (!(crossPos || crossNeg)) {
      continue;
    }
    let denom = dNew - dOld;
    let t = clamp(-dOld / denom, 0.0, 1.0);
    let ix = xOld + t * (xNew - xOld) - ax;
    let iy = yOld + t * (yNew - yOld) - ay;
    let u = (ix * abx + iy * aby) / abLenSq;
    if (u >= 0.0 && u <= 1.0) {
      let inc: i32 = select(-1, 1, crossPos);
      atomicAdd(&counterAcc[k], inc);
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
    let orb = spotOrbitalParams(sp);
    let k = orb.x;
    let Ef = orb.y;

    let anc = slotAnchor(slot);
    let d = e.pos - anc.pos;
    let distSq = dot(d, d);
    let springU = 0.5 * k * distSq;

    if (k > 0.0 && Ef > 0.0) {
      let fBond = -(k * exp(-springU / Ef)) * d;
      fe = fe + fBond;
      let nA = sp.a;
      let nB = sp.b;
      if (nB >= 0) {
        let rxHalf = -0.5 * fBond.x;
        let ryHalf = -0.5 * fBond.y;
        atomicAdd(&nucleusForce[2u * u32(nA)], toFixed(rxHalf, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nA) + 1u], toFixed(ryHalf, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nB)], toFixed(rxHalf, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nB) + 1u], toFixed(ryHalf, FORCE_SCALE));
      } else if (nA >= 0) {
        let rxHost = -fBond.x;
        let ryHost = -fBond.y;
        atomicAdd(&nucleusForce[2u * u32(nA)], toFixed(rxHost, FORCE_SCALE));
        atomicAdd(&nucleusForce[2u * u32(nA) + 1u], toFixed(ryHost, FORCE_SCALE));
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
      let defAC = pAC * fermiSiteDeficit(sxA, syC);
      let defBC = pBC * fermiSiteDeficit(sxB, syC);
      let defAD = pAD * fermiSiteDeficit(sxA, syD);
      let defBD = pBD * fermiSiteDeficit(sxB, syD);
      let d00 = select(0.0, (cx0A * cy0C * defAC + cx0B * cy0C * defBC + cx0A * cy0D * defAD + cx0B * cy0D * defBD) / max(m00, 1.0), m00 > 0.0);
      let d10 = select(0.0, (cx1A * cy0C * defAC + cx1B * cy0C * defBC + cx1A * cy0D * defAD + cx1B * cy0D * defBD) / max(m10, 1.0), m10 > 0.0);
      let d01 = select(0.0, (cx0A * cy1C * defAC + cx0B * cy1C * defBC + cx0A * cy1D * defAD + cx0B * cy1D * defBD) / max(m01, 1.0), m01 > 0.0);
      let d11 = select(0.0, (cx1A * cy1C * defAC + cx1B * cy1C * defBC + cx1A * cy1D * defAD + cx1B * cy1D * defBD) / max(m11, 1.0), m11 > 0.0);
      let ddx = ((1.0 - fy) * (d10 - d00) + fy * (d11 - d01)) * fk;
      let ddy = ((1.0 - fx) * (d01 - d00) + fx * (d11 - d10)) * fk;
      fe = fe - params.fermiPressure * vec2<f32>(ddx, ddy);
    }
    fe = fe + bandForceAt(e.pos);
  }

  let qm = -1.0 / params.electronMass;
  var eSample = sampleForceE(e.pos);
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
      pv = confineToMaterial(e.oldPos.x, e.oldPos.y, pv, restitution, true);
    }
    recordCrossing(e.oldPos.x, e.oldPos.y, pv.pos.x, pv.pos.y);
  } else {
    pv = reflectDomain(pv);
    if (paramDampedWall()) {
      var hostIsIns = false;
      if (e.slot >= 0) {
        let spHost = spots[u32(e.slot / 2)];
        if (spHost.a >= 0) {
          let hCode = sites[nuclei[u32(spHost.a)].siteIndex].x;
          if (hCode > 0 && hCode <= 8) {
            let hu = u32(hCode);
            hostIsIns = matBondSlots(hu) > 0u && matBondStiffness(hu) > 0.0 && matBindingEnergy(hu) >= 3.5;
          }
        }
      }
      pv = confineToMaterial(e.oldPos.x, e.oldPos.y, pv, restitution, hostIsIns);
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
