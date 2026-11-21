/**
 * @module src/webgpu/stages/bonds.ts — Executes GPU compute passes for conservative valence-bond freeing, deterministic `atomicMin` slot capture, and vacancy hopping with exact total energy + relativistic momentum conservation including local nuclear core and Fermi chemical potentials.
 * @scope Owns `WGSL_BOND_HELPERS` (`isConductorCode`, `isSemiconductorCode`, `spotOrbitalParams`, `orbitalPotential`, `velFromMom`, `electronMom`, `electronKe`, `localCoreEnergy`, `fermiSitePass`, `fermiNodeInvA`, `snapSelfWeight`, `fermiDeltaFreeing`, `fermiDeltaCapture`, `claimNucleus`, `wonNucleus`, `claimNeighborhood3x3`, `wonNeighborhood3x3`, `capturePartnerOf`, `findKickPartner`, `latticeSinkPairs`, `pairKickNuclei`, `solveCmVel`), `WGSL_BONDS` (`resetClaims`, `freeingChoose`, `freeingApply`, `captureChoose`, `captureApply`, `hopChoose`, `hopApply`) and `BondStage`.
 * @anti-scope Must never resolve concurrent slot claims using non-deterministic `atomicExchange`; `isOhmicCondToP` is a conservative Lie–Trotter capture-geometry bypass, never a `fromConductor` gate; must never snap electron positions (`e.pos`) onto target anchors or across cells during hopping, freeing, or capture; must never bind more than 8 storage buffers; must never read `params.surroundingsT`, `fieldPhi`, or `fieldEB`, and must never reintroduce heuristic temperature/field ionization gates (`thermoScale`, `efScale`, `isSemiSpot`, `vTarget`, `fromConductor`, `bestVacFEdotU`, `2.5` stiffness gates).
 * @invariants
 * - THE stages/bonds module SHALL initialize all entries in `claims` to `NO_CLAIM` (`0xFFFFFFFFu`) via `resetClaims` before the freeing and hop choose passes, retaining `freeing` slot/nucleus/3x3 claims across `captureChoose` so an overlapping same-step capture defers by one step.
 * - THE stages/bonds module SHALL maintain continuous phase-space coordinates without snapping `e.pos` across grid cells during bond events, compatible with cell-centered `(i + 0.5, j + 0.5)` neutral initialization (`rho === 0` at `t = 0`).
 * - WHEN multiple electron threads compete for the same empty bond slot `s`, `3x3` Fermi/core neighborhood, or host nucleus claim, THE stages/bonds module SHALL arbitrate ownership via `atomicMin(&claims[...], i)` so the lowest electron index `i` wins deterministically.
 * - WHEN `freeingChoose` / `freeingApply` evaluate a `dir == 4u` on-site orbital, THE stages/bonds module SHALL use `spotOrbitalParams` (live `matBondStiffness` / `matBindingEnergy` for intrinsic host orbitals, baked `spotStiffness` / `spotFreeingEnergy` for dopant spots), the Option S potential `orbitalPotential`, the local `3x3` Gaussian core potential `localCoreEnergy`, and the `rho[nRho .. 2 * nRho)` Fermi chemical potential `fermiDeltaFreeing`, then conserve exact total energy and relativistic electron-plus-nucleus momentum in the 4-step Newton recoil solve.
 * - WHEN `captureChoose` / `captureApply` capture a free electron, THE stages/bonds module SHALL use the dampedWall `r = 1` 3x3 stencil, block cross-interface valence transfer with `blocksCrossInterfaceValence`, require `dot(dVec, dv) <= 0` with `electronKe(dv) + orbitalPotential(...) < 0` except for the `isOhmicCondToP` post-reflection bypass, require the universal `dErelease >= 0` gate, subtract the capturing electron's own pre-push snapped CIC weights plus `fermiNodeDeficit` (`fermiDeltaCapture`), and deposit the exact released energy as momentum-free pair kicks.
 * - WHEN `hopChoose` / `hopApply` move a bound electron to a vacant adjacent slot, THE stages/bonds module SHALL require the heterogeneous host-aware Option S potential not to increase (`uNew <= uCurr`) with the Wigner reactive-flux gate `dot(e.vel - 0.5 * (currAnc.vel + vacAnc.vel), hopAxis) >= 0`, skip the electron's own nucleus, and deposit the released `dEhop` as a momentum-free pair kick between claimed nuclei without modifying `e.pos` or `e.vel`.
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import type { GpuState } from '../state.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_SITES,
  WGSL_SLOT_ANCHOR,
} from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_BOND_HELPERS = `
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
    return 0;
  }
  let code = siteAt(i, j).x;
  if (!isIntrinsicHostCode(code)) {
    return code;
  }
  var nSparse = 0;
  var pSparse = 0;
  for (var dj = -1; dj <= 1; dj = dj + 1) {
    for (var di = -1; di <= 1; di = di + 1) {
      if (di == 0 && dj == 0) { continue; }
      let sd = isSparseDopantIon(i + di, j + dj);
      if (sd > 0) { nSparse = nSparse + 1; }
      else if (sd < 0) { pSparse = pSparse + 1; }
    }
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

fn orbitalPotential(k: f32, Eb: f32, distSq: f32) -> f32 {
  return select(-Eb * exp(-(0.5 * k * distSq) / Eb), 0.0, k <= 0.0 || Eb <= 0.0);
}

fn velFromMom(p: vec2<f32>) -> vec2<f32> {
  if (params.electronMass <= 0.0) {
    return vec2<f32>(0.0, 0.0);
  }
  if (params.c <= 0.0) {
    return p / params.electronMass;
  }
  let mc = params.electronMass * params.c;
  return p / (params.electronMass * sqrt(1.0 + dot(p, p) / (mc * mc)));
}

fn electronMom(v: vec2<f32>) -> vec2<f32> {
  let invG = sqrt(max(1e-7, 1.0 - dot(v, v) / (params.c * params.c)));
  return (params.electronMass / invG) * v;
}

fn electronKe(v: vec2<f32>) -> f32 {
  let v2 = dot(v, v);
  let g = 1.0 / sqrt(max(1e-7, 1.0 - v2 / (params.c * params.c)));
  return (g * g * params.electronMass * v2) / (g + 1.0);
}

fn localCoreEnergy(pos: vec2<f32>) -> f32 {
  let U0 = params.coreRepulsion;
  let sigma = params.coreRadius;
  if (!(U0 > 0.0) || !(sigma > 0.0)) {
    return 0.0;
  }
  let invSigma2 = 1.0 / (sigma * sigma);
  let mirrorBoundaryCore = paramMirrorBoundaryCore() && (params.latticeMode == 0u);
  let siteI = i32(floor(pos.x));
  let siteJ = i32(floor(pos.y));
  let startI = max(0, siteI - 1);
  let endI = min(i32(params.sceneW) - 1, siteI + 1);
  let startJ = max(0, siteJ - 1);
  let endJ = min(i32(params.sceneH) - 1, siteJ + 1);
  var total = 0.0;
  for (var sj = startJ; sj <= endJ; sj = sj + 1) {
    for (var si = startI; si <= endI; si = si + 1) {
      let k = siteAt(si, sj).y;
      if (k >= 0) {
        let nuc = nuclei[u32(k)];
        let shielded = nuc.contactShielded != 0u;
        let dR = pos - nuc.pos;
        let r2R = dot(dR, dR);
        if (r2R <= 1e-24) {
          if (!shielded || mirrorBoundaryCore) {
            total += select(U0, 0.0, params.latticeMode == 1u);
          }
          continue;
        }
        if (shielded && mirrorBoundaryCore) {
          total += U0 * exp(-r2R * invSigma2);
          continue;
        }
        if (shielded) {
          continue;
        }
        let uR = U0 * exp(-r2R * invSigma2);
        if (params.latticeMode == 1u) {
          let dS = pos - nuc.site;
          let r2S = dot(dS, dS);
          let uS = U0 * exp(-r2S * invSigma2);
          total += uR - uS;
        } else {
          total += uR;
        }
      }
    }
  }
  return total;
}

fn siteStepOffset(i: i32, j: i32) -> f32 {
  let code = effectiveHostCode(i, j);
  if (code <= 0) {
    return 0.0;
  }
  if (code == 8) {
    return select(0.0, 6.0, params.switchOpen != 0u);
  }
  if (code == 9) {
    return 0.5 * (matEnergyOffset(4u) + matEnergyOffset(5u));
  }
  return matEnergyOffset(u32(code));
}

fn posBandOffset(pos: vec2<f32>) -> f32 {
  return siteStepOffset(i32(floor(pos.x)), i32(floor(pos.y)));
}

fn nucBandOffset(nA: i32) -> f32 {
  if (nA < 0) {
    return 0.0;
  }
  let host = nuclei[u32(nA)].siteIndex;
  return siteStepOffset(i32(host % params.sceneW), i32(host / params.sceneW)) + max(0.0, params.fermiPressure);
}

fn semiContactDoping(si: i32, sj: i32) -> i32 {
  let hc = effectiveHostCode(si, sj);
  if (isNDopedCode(hc)) { return 1; }
  if (isPAcceptorCode(hc)) { return -1; }
  return 0;
}

fn blocksCrossInterfaceValence(ei: i32, ej: i32, ni: i32, nj: i32) -> bool {
  if (
    ei < 0 || ei >= i32(params.sceneW) || ej < 0 || ej >= i32(params.sceneH) ||
    ni < 0 || ni >= i32(params.sceneW) || nj < 0 || nj >= i32(params.sceneH)
  ) {
    return false;
  }
  let me = effectiveHostCode(ei, ej);
  let mn = effectiveHostCode(ni, nj);
  let ce = me >= 0 && me <= 8 && isConductorCode(me);
  let cn = mn >= 0 && mn <= 8 && isConductorCode(mn);
  if (ce || cn) {
    if ((ce && !cn && semiContactDoping(ni, nj) == -1) || (cn && !ce && semiContactDoping(ei, ej) == -1)) {
      return false;
    }
    return true;
  }
  return abs(siteStepOffset(ei, ej) - siteStepOffset(ni, nj)) > 1e-4;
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

fn fermiSitePass(i: i32, j: i32) -> f32 {
  let code = siteAt(i, j).x;
  return select(0.0, 1.0, isConductorCode(code) || isSemiconductorCode(code));
}

fn fermiNodeInvA(gi: i32, gj: i32) -> f32 {
  let kN = max(2, i32(round(1.0 / params.dx)));
  let L = select(-1, (gi - 1) / kN, gi > 0);
  let R = gi / kN;
  let B = select(-1, (gj - 1) / kN, gj > 0);
  let T = gj / kN;
  let m = i32(fermiSitePass(L, B)) + i32(fermiSitePass(R, B)) +
    i32(fermiSitePass(L, T)) + i32(fermiSitePass(R, T));
  if (m <= 0) {
    return 0.0;
  }
  let invQ = 4.0 * f32(kN) * f32(kN);
  return invQ / f32(m);
}

fn fermiNodeDeficit(gi: i32, gj: i32) -> f32 {
  let kN = max(2, i32(round(1.0 / params.dx)));
  let L = select(-1, (gi - 1) / kN, gi > 0);
  let R = gi / kN;
  let B = select(-1, (gj - 1) / kN, gj > 0);
  let T = gj / kN;
  let pLB = fermiSitePass(L, B);
  let pRB = fermiSitePass(R, B);
  let pLT = fermiSitePass(L, T);
  let pRT = fermiSitePass(R, T);
  let m = pLB + pRB + pLT + pRT;
  if (m <= 0.0) {
    return 0.0;
  }
  let dSum = pLB * fermiSiteDeficit(L, B) + pRB * fermiSiteDeficit(R, B) +
    pLT * fermiSiteDeficit(L, T) + pRT * fermiSiteDeficit(R, T);
  return dSum / m;
}

fn snappedNodeWeight(c: u32, sfx: f32, sfy: f32) -> f32 {
  let wx = select(1.0 - sfx, sfx, (c & 1u) == 1u);
  let wy = select(1.0 - sfy, sfy, (c >> 1u) == 1u);
  return wx * wy;
}

fn snapSelfWeight(gi: i32, gj: i32, oldPos: vec2<f32>) -> f32 {
  let fk = f32(max(2, i32(round(1.0 / params.dx))));
  let ou = oldPos.x * fk;
  let ov = oldPos.y * fk;
  let oi0 = clamp(i32(floor(ou)), 0, i32(params.nx) - 1);
  let oj0 = clamp(i32(floor(ov)), 0, i32(params.ny) - 1);
  let ofx = ou - f32(oi0);
  let ofy = ov - f32(oj0);
  let osfx = round(ofx * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let osfy = round(ofy * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  var selfW = 0.0;
  if (gi == oi0 && gj == oj0) {
    selfW += (1.0 - osfx) * (1.0 - osfy);
  }
  if (gi == oi0 + 1 && gj == oj0) {
    selfW += osfx * (1.0 - osfy);
  }
  if (gi == oi0 && gj == oj0 + 1) {
    selfW += (1.0 - osfx) * osfy;
  }
  if (gi == oi0 + 1 && gj == oj0 + 1) {
    selfW += osfx * osfy;
  }
  return selfW;
}

fn fermiDeltaFreeing(pos: vec2<f32>) -> f32 {
  if (!(params.fermiPressure > 0.0)) {
    return 0.0;
  }
  let fk = f32(max(2, i32(round(1.0 / params.dx))));
  let u = pos.x * fk;
  let v = pos.y * fk;
  let i0 = clamp(i32(floor(u)), 0, i32(params.nx) - 1);
  let j0 = clamp(i32(floor(v)), 0, i32(params.ny) - 1);
  let sfx = round((u - f32(i0)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let sfy = round((v - f32(j0)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let fStride = params.nx + 1u;
  let fBase = (params.nx + 1u) * (params.ny + 1u);
  var accFree = 0.0;
  for (var c = 0u; c < 4u; c = c + 1u) {
    let gi = i0 + i32(c & 1u);
    let gj = j0 + i32(c >> 1u);
    let w = snappedNodeWeight(c, sfx, sfy);
    let g = u32(gj) * fStride + u32(gi);
    accFree += w * (fermiNodeInvA(gi, gj) * rho[fBase + g] + fermiNodeDeficit(gi, gj));
  }
  return params.fermiPressure * accFree;
}

fn fermiDeltaCapture(pos: vec2<f32>, oldPos: vec2<f32>) -> f32 {
  if (!(params.fermiPressure > 0.0)) {
    return 0.0;
  }
  let fk = f32(max(2, i32(round(1.0 / params.dx))));
  let u = pos.x * fk;
  let v = pos.y * fk;
  let i0 = clamp(i32(floor(u)), 0, i32(params.nx) - 1);
  let j0 = clamp(i32(floor(v)), 0, i32(params.ny) - 1);
  let sfx = round((u - f32(i0)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let sfy = round((v - f32(j0)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let fStride = params.nx + 1u;
  let fBase = (params.nx + 1u) * (params.ny + 1u);
  var accCap = 0.0;
  for (var c = 0u; c < 4u; c = c + 1u) {
    let gi = i0 + i32(c & 1u);
    let gj = j0 + i32(c >> 1u);
    let w = snappedNodeWeight(c, sfx, sfy);
    let g = u32(gj) * fStride + u32(gi);
    let selfW = snapSelfWeight(gi, gj, oldPos);
    let qOther = max(0.0, rho[fBase + g] - selfW);
    accCap += -w * (fermiNodeInvA(gi, gj) * qOther + fermiNodeDeficit(gi, gj));
  }
  return params.fermiPressure * accCap;
}

const FREEING_FLAG: u32 = 0x80000000u;

fn claimNucleus(k: i32, i: u32) {
  if (k >= 0) {
    atomicMin(&claims[2u * params.spotCount + u32(k)], i);
  }
}

fn claimFreeingNucleus(k: i32, i: u32) {
  if (k >= 0) {
    atomicMin(&claims[2u * params.spotCount + u32(k)], i | FREEING_FLAG);
  }
}

fn wonNucleus(k: i32, i: u32) -> bool {
  return k < 0 ||
    (atomicLoad(&claims[2u * params.spotCount + u32(k)]) & 0x7FFFFFFFu) == i;
}

fn claimNeighborhood3x3(pos: vec2<f32>, idx: u32) {
  let si = i32(floor(pos.x));
  let sj = i32(floor(pos.y));
  let startI = max(0, si - 1);
  let endI = min(i32(params.sceneW) - 1, si + 1);
  let startJ = max(0, sj - 1);
  let endJ = min(i32(params.sceneH) - 1, sj + 1);
  for (var j = startJ; j <= endJ; j = j + 1) {
    for (var i = startI; i <= endI; i = i + 1) {
      claimNucleus(siteAt(i, j).y, idx);
    }
  }
}

fn claimFreeingNeighborhood3x3(pos: vec2<f32>, idx: u32) {
  let si = i32(floor(pos.x));
  let sj = i32(floor(pos.y));
  let startI = max(0, si - 1);
  let endI = min(i32(params.sceneW) - 1, si + 1);
  let startJ = max(0, sj - 1);
  let endJ = min(i32(params.sceneH) - 1, sj + 1);
  for (var j = startJ; j <= endJ; j = j + 1) {
    for (var i = startI; i <= endI; i = i + 1) {
      claimFreeingNucleus(siteAt(i, j).y, idx);
    }
  }
}

fn freeingNeighborhoodFlagged(pos: vec2<f32>) -> bool {
  let si = i32(floor(pos.x));
  let sj = i32(floor(pos.y));
  let startI = max(0, si - 1);
  let endI = min(i32(params.sceneW) - 1, si + 1);
  let startJ = max(0, sj - 1);
  let endJ = min(i32(params.sceneH) - 1, sj + 1);
  for (var j = startJ; j <= endJ; j = j + 1) {
    for (var i = startI; i <= endI; i = i + 1) {
      let k = siteAt(i, j).y;
      if (k >= 0) {
        let claim = atomicLoad(&claims[2u * params.spotCount + u32(k)]);
        if (claim != NO_CLAIM && (claim & FREEING_FLAG) != 0u) {
          return true;
        }
      }
    }
  }
  return false;
}

fn wonNeighborhood3x3(pos: vec2<f32>, idx: u32) -> bool {
  let si = i32(floor(pos.x));
  let sj = i32(floor(pos.y));
  let startI = max(0, si - 1);
  let endI = min(i32(params.sceneW) - 1, si + 1);
  let startJ = max(0, sj - 1);
  let endJ = min(i32(params.sceneH) - 1, sj + 1);
  for (var j = startJ; j <= endJ; j = j + 1) {
    for (var i = startI; i <= endI; i = i + 1) {
      if (!wonNucleus(siteAt(i, j).y, idx)) {
        return false;
      }
    }
  }
  return true;
}

fn capturePartnerOf(nA: i32, off: vec2<f32>) -> i32 {
  let host = nuclei[u32(nA)].siteIndex;
  let hi = i32(host % params.sceneW);
  let hj = i32(host / params.sceneW);
  let sx = select(-1, 1, off.x >= 0.0);
  let sy = select(-1, 1, off.y >= 0.0);
  let xMajor = abs(off.x) >= abs(off.y);
  let p = select(vec2<i32>(0, sy), vec2<i32>(sx, 0), xMajor);
  let q = select(vec2<i32>(sx, 0), vec2<i32>(0, sy), xMajor);
  for (var d = 0; d < 4; d = d + 1) {
    var dv = p;
    if (d == 1) {
      dv = q;
    } else if (d == 2) {
      dv = -q;
    } else if (d == 3) {
      dv = -p;
    }
    let k = siteAt(hi + dv.x, hj + dv.y).y;
    if (k >= 0 && k != nA) {
      return k;
    }
  }
  return -1;
}

fn findKickPartner(nA: i32) -> i32 {
  if (nA < 0) {
    return -1;
  }
  let host = nuclei[u32(nA)].siteIndex;
  let hi = i32(host % params.sceneW);
  let hj = i32(host / params.sceneW);
  let left = siteAt(hi - 1, hj).y;
  if (left >= 0 && left != nA) {
    return left;
  }
  let right = siteAt(hi + 1, hj).y;
  if (right >= 0 && right != nA) {
    return right;
  }
  let down = siteAt(hi, hj - 1).y;
  if (down >= 0 && down != nA) {
    return down;
  }
  let up = siteAt(hi, hj + 1).y;
  if (up >= 0 && up != nA) {
    return up;
  }
  return -1;
}

fn latticeSinkPairs(nA: i32, off: vec2<f32>) -> vec4<i32> {
  let host = nuclei[u32(nA)].siteIndex;
  let hi = i32(host % params.sceneW);
  let hj = i32(host / params.sceneW);
  var out = vec4<i32>(-1, -1, -1, -1);
  var pairs = 0;
  let l = siteAt(hi - 1, hj).y;
  let r = siteAt(hi + 1, hj).y;
  if (l >= 0 && r >= 0) {
    out.x = l;
    out.y = r;
    pairs = 1;
  }
  let dn = siteAt(hi, hj - 1).y;
  let up = siteAt(hi, hj + 1).y;
  if (dn >= 0 && up >= 0) {
    if (pairs == 0) {
      out.x = dn;
      out.y = up;
    } else {
      out.z = dn;
      out.w = up;
    }
    pairs = pairs + 1;
  }
  if (pairs > 0) {
    return out;
  }
  let partner = capturePartnerOf(nA, off);
  if (partner < 0) {
    return out;
  }
  return vec4<i32>(nA, partner, -1, -1);
}

fn pairKickNuclei(a: i32, b: i32, E: f32) {
  var nucA = nuclei[u32(a)];
  var nucB = nuclei[u32(b)];
  var u = nucB.pos - nucA.pos;
  var len = length(u);
  if (len < 1e-9) {
    u = nucB.site - nucA.site;
    len = length(u);
    if (len < 1e-9) {
      u = vec2<f32>(1.0, 0.0);
      len = 1.0;
    }
  }
  u = u / len;
  let MA = nucA.mass;
  let MB = nucB.mass;
  let qa = 0.5 * (1.0 / MA + 1.0 / MB);
  let qb = dot(nucA.vel - nucB.vel, u);
  let dP = (-qb + sqrt(max(0.0, qb * qb + 4.0 * qa * E))) / (2.0 * qa);
  nucA.vel = nucA.vel + (dP / MA) * u;
  nucB.vel = nucB.vel - (dP / MB) * u;
  nuclei[u32(a)] = nucA;
  nuclei[u32(b)] = nucB;
}

fn solveCmVel(P0: vec2<f32>, M: f32) -> vec2<f32> {
  let me = params.electronMass;
  if (params.c <= 0.0) {
    return P0 / (me + M);
  }
  let pMag = length(P0);
  if (pMag <= 0.0) {
    return vec2<f32>(0.0, 0.0);
  }
  var v = pMag / (me + M);
  for (var it = 0; it < 4; it = it + 1) {
    let g = 1.0 / sqrt(max(1e-7, 1.0 - (v * v) / (params.c * params.c)));
    let f = (g * me + M) * v - pMag;
    let df = g * me + M + (me * v * v * g * g * g) / (params.c * params.c);
    v = v - f / df;
  }
  v = clamp(v, 0.0, params.c * 0.999999);
  return (P0 / pMag) * v;
}
`;

export const WGSL_BONDS = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> spots: array<Spot>;
@group(1) @binding(3) var<storage, read_write> slotOccupant: array<i32>;
@group(1) @binding(4) var<storage, read_write> claims: array<atomic<u32>>;
@group(1) @binding(5) var<storage, read_write> bondChoice: array<i32>;
@group(1) @binding(6) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(7) var<storage, read> rho: array<f32>;

${WGSL_SITES}
${WGSL_SLOT_ANCHOR}
${WGSL_BOND_HELPERS}

@compute @workgroup_size(64)
fn resetClaims(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let totalClaims = 2u * params.spotCount + params.nucleusCount;
  if (idx >= totalClaims) {
    return;
  }
  atomicStore(&claims[idx], NO_CLAIM);
}

@compute @workgroup_size(64)
fn freeingChoose(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  if (idx >= params.electronCount) {
    return;
  }
  bondChoice[idx] = -1;
  let e = electrons[idx];
  if (e.bound != 1u || e.slot < 0) {
    return;
  }
  let slot = e.slot;
  let sp = spots[u32(slot / 2)];
  let orb = spotOrbitalParams(sp);
  let k = orb.x;
  let Eb = orb.y;
  if (Eb <= 0.0 || k <= 0.0) {
    bondChoice[idx] = -3;
    return;
  }
  let nA = sp.a;
  if (nA < 0) {
    return;
  }
  let M = nuclei[u32(nA)].mass;
  if (!(M > 0.0)) {
    return;
  }
  let hostSite = nuclei[u32(nA)].siteIndex;
  let hostI = i32(hostSite % params.sceneW);
  let hostJ = i32(hostSite / params.sceneW);
  if (blocksCrossInterfaceValence(i32(floor(e.pos.x)), i32(floor(e.pos.y)), hostI, hostJ)) {
    return;
  }
  let anc = slotAnchor(slot);
  let d = e.pos - anc.pos;
  let distSq = dot(d, d);
  let dv = e.vel - nuclei[u32(nA)].vel;
  if (!(distSq <= 1e-10 || dot(d, dv) >= 0.0)) {
    return;
  }
  let uOrb = orbitalPotential(k, Eb, distSq);
  let rawDelta = (posBandOffset(e.pos) - nucBandOffset(nA)) + localCoreEnergy(e.pos) + fermiDeltaFreeing(e.pos) - uOrb;
  let dEneed = max(0.0, rawDelta);
  let P0 = electronMom(e.vel) + M * nuclei[u32(nA)].vel;
  let vCm = solveCmVel(P0, M);
  let ke0 = electronKe(e.vel) + 0.5 * M * dot(nuclei[u32(nA)].vel, nuclei[u32(nA)].vel);
  let keCm = electronKe(vCm) + 0.5 * M * dot(vCm, vCm);
  let keAvail = max(0.0, ke0 - keCm);
  if (keAvail >= dEneed) {
    bondChoice[idx] = slot;
    claimFreeingNucleus(nA, idx);
    claimFreeingNeighborhood3x3(e.pos, idx);
  }
}

@compute @workgroup_size(64)
fn freeingApply(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  if (idx >= params.electronCount) {
    return;
  }
  let choice = bondChoice[idx];
  if (choice == -2) {
    bondChoice[idx] = -1;
    return;
  }
  if (choice == -1) {
    return;
  }
  var e = electrons[idx];
  if (e.bound != 1u || e.slot < 0) {
    return;
  }
  let slot = e.slot;
  let sp = spots[u32(slot / 2)];
  if (choice == -3) {
    e.bound = 0u;
    e.slot = -1;
    electrons[idx] = e;
    slotOccupant[u32(slot)] = -1;
    bondChoice[idx] = -2;
    return;
  }
  let nA = sp.a;
  if (!wonNucleus(nA, idx) || !wonNeighborhood3x3(e.pos, idx)) {
    bondChoice[idx] = -1;
    return;
  }
  let M = nuclei[u32(nA)].mass;
  if (!(M > 0.0)) {
    bondChoice[idx] = -1;
    return;
  }
  let anc = slotAnchor(slot);
  let d = e.pos - anc.pos;
  let distSq = dot(d, d);
  let orb = spotOrbitalParams(sp);
  let k = orb.x;
  let Eb = orb.y;
  let uOrb = orbitalPotential(k, Eb, distSq);
  let uFree = localCoreEnergy(e.pos) + fermiDeltaFreeing(e.pos);
  let rawDelta = (posBandOffset(e.pos) - nucBandOffset(nA)) + uFree - uOrb;
  let p0 = electronMom(e.vel);
  let P0 = p0 + M * nuclei[u32(nA)].vel;
  let vCm = solveCmVel(P0, M);
  let pCm = electronMom(vCm);
  let dp = p0 - pCm;
  let ke0 = electronKe(e.vel) + 0.5 * M * dot(nuclei[u32(nA)].vel, nuclei[u32(nA)].vel);
  let keCm = electronKe(vCm) + 0.5 * M * dot(vCm, vCm);
  let keTarget = max(keCm, ke0 - rawDelta);
  var pFinal = pCm;
  if (rawDelta >= 0.0) {
    var lam = 0.5;
    for (var it = 0; it < 4; it = it + 1) {
      let pTry = pCm + lam * dp;
      let vTry = velFromMom(pTry);
      let vNTry = (P0 - pTry) / M;
      let keTry = electronKe(vTry) + 0.5 * M * dot(vNTry, vNTry);
      let fTry = keTry - keTarget;
      let dfTry = dot(vTry - vNTry, dp);
      let denom = select(dfTry, 1e-6, abs(dfTry) < 1e-12);
      lam = clamp(lam - fTry / denom, 0.0, 1.0);
    }
    pFinal = pCm + lam * dp;
  } else {
    let dpLen = length(dp);
    let dLen = length(d);
    let uDir = select(select(vec2<f32>(1.0, 0.0), d / max(dLen, 1e-12), dLen > 1e-6), dp / max(dpLen, 1e-12), dpLen > 1e-6);
    var s = dpLen + sqrt(max(0.0, -2.0 * params.electronMass * rawDelta));
    for (var it = 0; it < 4; it = it + 1) {
      let pTry = pCm + s * uDir;
      let vTry = velFromMom(pTry);
      let vNTry = (P0 - pTry) / M;
      let keTry = electronKe(vTry) + 0.5 * M * dot(vNTry, vNTry);
      let fTry = keTry - keTarget;
      let dfTry = dot(vTry - vNTry, uDir);
      let denom = select(dfTry, 1e-6, abs(dfTry) < 1e-12);
      s = max(0.0, s - fTry / denom);
    }
    pFinal = pCm + s * uDir;
  }
  var nucA = nuclei[u32(nA)];
  if (nA >= 0) {
    e.vel = velFromMom(pFinal);
    nucA.vel = (P0 - pFinal) / M;
  }
  e.bound = 0u;
  e.slot = -1;
  electrons[idx] = e;
  slotOccupant[u32(slot)] = -1;
  nuclei[u32(nA)] = nucA;
  bondChoice[idx] = -2;
}

@compute @workgroup_size(64)
fn captureChoose(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  let prior = bondChoice[i];
  bondChoice[i] = -1;
  if (prior == -2) {
    return;
  }
  let e = electrons[i];
  if (e.bound != 0u) {
    return;
  }
  let dampedWall = paramDampedWall();
  let siteI = i32(floor(e.pos.x));
  let siteJ = i32(floor(e.pos.y));
  let r = select(i32(params.captureRadius), 1, dampedWall);

  let startJ = max(0, siteJ - r);
  let endJ = min(i32(params.sceneH) - 1, siteJ + r);
  let startI = max(0, siteI - r);
  let endI = min(i32(params.sceneW) - 1, siteI + r);

  var bestDist: f32 = 1e30;
  var bestSlot: i32 = -1;
  var bestAncPos = vec2<f32>(0.0, 0.0);
  var bestSink = vec4<i32>(-1, -1, -1, -1);
  var bestPartner: i32 = -1;

  for (var sj = startJ; sj <= endJ; sj = sj + 1) {
    for (var si = startI; si <= endI; si = si + 1) {
      let k = siteAt(si, sj).y;
      if (k < 0) {
        continue;
      }
      let nuc = nuclei[u32(k)];
      for (var dir = 0; dir < 4; dir = dir + 1) {
        let s = nuc.spots[dir];
        if (s < 0) {
          continue;
        }
        let sp = spots[u32(s)];
        let orb = spotOrbitalParams(sp);
        let spK = orb.x;
        let spEb = orb.y;
        if (!(spK > 0.0) || !(spEb > 0.0)) {
          continue;
        }
        let nA = sp.a;
        if (nA < 0) {
          continue;
        }
        let nucCand = nuclei[u32(nA)];
        if (!(nucCand.mass > 0.0)) {
          continue;
        }
        let candHostI = i32(nucCand.siteIndex % params.sceneW);
        let candHostJ = i32(nucCand.siteIndex / params.sceneW);
        if (blocksCrossInterfaceValence(siteI, siteJ, candHostI, candHostJ)) {
          continue;
        }
        let isOhmicCondToP = dampedWall &&
          isConductorCode(siteAt(siteI, siteJ).x) &&
          semiContactDoping(candHostI, candHostJ) == -1;
        let rCap = select(
          sqrt((2.0 * spEb) / spK),
          select(min(0.70710678, sqrt(spEb / spK)), min(1.05, sqrt((2.0 * spEb) / spK)), isOhmicCondToP),
          dampedWall,
        );
        for (var sub = 0u; sub < sp.capacity; sub = sub + 1u) {
          let cand = 2 * s + i32(sub);
          if (slotOccupant[u32(cand)] != -1) {
            continue;
          }
          let anc = slotAnchor(cand);
          let dVec = e.pos - anc.pos;
          let d = length(dVec);
          if (!(d < rCap)) {
            continue;
          }
          let dv = e.vel - anc.vel;
          if (dampedWall && !isOhmicCondToP) {
            if (!(dot(dVec, dv) <= 0.0)) {
              continue;
            }
            if (!(electronKe(dv) + orbitalPotential(spK, spEb, d * d) < 0.0)) {
              continue;
            }
          }
          let uOrbCand = orbitalPotential(spK, spEb, d * d);
          let uFreeCand = (posBandOffset(e.pos) - nucBandOffset(nA)) + localCoreEnergy(e.pos) - fermiDeltaCapture(e.pos, e.oldPos);
          let vAfterCand = select(anc.vel, anc.vel + 0.2 * (e.vel - anc.vel), dampedWall);
          let vNucAfterCand = nucCand.vel + (electronMom(e.vel) - electronMom(vAfterCand)) / nucCand.mass;
          let keBeforeCand = electronKe(e.vel) + 0.5 * nucCand.mass * dot(nucCand.vel, nucCand.vel);
          let keAfterCand = electronKe(vAfterCand) + 0.5 * nucCand.mass * dot(vNucAfterCand, vNucAfterCand);
          if (keBeforeCand - keAfterCand + (uFreeCand - uOrbCand) < 0.0) {
            continue;
          }
          var sink = vec4<i32>(-1, -1, -1, -1);
          var partner: i32 = -1;
          if (dampedWall) {
            sink = latticeSinkPairs(nA, dVec);
            if (sink.x < 0) {
              continue;
            }
          } else {
            partner = findKickPartner(nA);
            if (partner < 0) {
              continue;
            }
          }
          if (d < bestDist || (d == bestDist && cand < bestSlot)) {
            bestDist = d;
            bestSlot = cand;
            bestAncPos = anc.pos;
            bestSink = sink;
            bestPartner = partner;
          }
        }
      }
    }
  }

  if (bestSlot >= 0) {
    if (freeingNeighborhoodFlagged(e.pos) || freeingNeighborhoodFlagged(bestAncPos)) {
      return;
    }
    let sp = spots[u32(bestSlot / 2)];
    let nA = sp.a;
    bondChoice[i] = bestSlot;
    atomicMin(&claims[u32(bestSlot)], i);
    claimNucleus(nA, i);
    if (sp.b >= 0) {
      claimNucleus(sp.b, i);
    }
    claimNucleus(bestSink.x, i);
    claimNucleus(bestSink.y, i);
    claimNucleus(bestSink.z, i);
    claimNucleus(bestSink.w, i);
    claimNucleus(bestPartner, i);
    claimNeighborhood3x3(e.pos, i);
  }
}

@compute @workgroup_size(64)
fn captureApply(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  let bestSlot = bondChoice[i];
  if (bestSlot < 0) {
    return;
  }
  let sp = spots[u32(bestSlot / 2)];
  let nA = sp.a;
  let anc = slotAnchor(bestSlot);
  let eBefore = electrons[i];
  let dVec = eBefore.pos - anc.pos;
  let dampedWall = paramDampedWall();
  var sink = vec4<i32>(-1, -1, -1, -1);
  var partner: i32 = -1;
  if (dampedWall) {
    sink = latticeSinkPairs(nA, dVec);
  } else {
    partner = findKickPartner(nA);
  }
  let wonSlot = atomicLoad(&claims[u32(bestSlot)]) == i;
  let wonA = wonNucleus(nA, i);
  var wonP = false;
  if (dampedWall) {
    wonP = sink.x >= 0 && wonNucleus(sink.x, i) && wonNucleus(sink.y, i) &&
      wonNucleus(sink.z, i) && wonNucleus(sink.w, i);
  } else {
    wonP = partner >= 0 && wonNucleus(partner, i);
  }
  if (!(wonSlot && wonA && wonP && wonNeighborhood3x3(eBefore.pos, i))) {
    bondChoice[i] = -1;
    return;
  }
  let nucA = nuclei[u32(nA)];
  let M = nucA.mass;
  if (!(M > 0.0)) {
    bondChoice[i] = -1;
    return;
  }
  let e = electrons[i];
  let d = length(dVec);
  let orb = spotOrbitalParams(sp);
  let spK = orb.x;
  let spEb = orb.y;
  let uOrbCap = orbitalPotential(spK, spEb, d * d);
  let uFreeCap = (posBandOffset(e.pos) - nucBandOffset(nA)) + localCoreEnergy(e.pos) - fermiDeltaCapture(e.pos, e.oldPos);
  let vAfter = select(anc.vel, anc.vel + 0.2 * (e.vel - anc.vel), dampedWall);
  let vNucAfter = nucA.vel + (electronMom(e.vel) - electronMom(vAfter)) / M;
  let keBefore = electronKe(e.vel) + 0.5 * M * dot(nucA.vel, nucA.vel);
  let keAfter = electronKe(vAfter) + 0.5 * M * dot(vNucAfter, vNucAfter);
  let dErelease = keBefore - keAfter + (uFreeCap - uOrbCap);

  var eOut = e;
  eOut.bound = 1u;
  eOut.slot = bestSlot;
  eOut.vel = vAfter;
  electrons[i] = eOut;
  slotOccupant[u32(bestSlot)] = i32(i);
  var nucOut = nucA;
  nucOut.vel = vNucAfter;
  nuclei[u32(nA)] = nucOut;

  let dE = max(0.0, dErelease);
  if (dampedWall) {
    let share = select(dE, 0.5 * dE, sink.z >= 0);
    pairKickNuclei(sink.x, sink.y, share);
    if (sink.z >= 0) {
      pairKickNuclei(sink.z, sink.w, share);
    }
  } else {
    pairKickNuclei(nA, partner, dE);
  }
}

@compute @workgroup_size(64)
fn hopChoose(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  bondChoice[i] = -1;
  let e = electrons[i];
  if (e.bound != 1u || e.slot < 0) {
    return;
  }
  let dampedWall = paramDampedWall();
  let currentSlot = e.slot;
  let currSp = spots[u32(currentSlot / 2)];
  let currOrb = spotOrbitalParams(currSp);
  let kCurr = currOrb.x;
  let ebCurr = currOrb.y;
  if (!(kCurr > 0.0) || !(ebCurr > 0.0)) {
    return;
  }
  let nA = currSp.a;
  if (nA < 0) {
    return;
  }
  let currAnc = slotAnchor(currentSlot);
  let dCurr = e.pos - currAnc.pos;
  let uCurr = nucBandOffset(nA) + orbitalPotential(kCurr, ebCurr, dot(dCurr, dCurr));
  var bestSlot: i32 = -1;
  var bestDrop: f32 = 0.0;
  var bestSink = vec4<i32>(-1, -1, -1, -1);
  var bestPartner: i32 = -1;
  let nuc = nuclei[u32(nA)];
  for (var dir = 0; dir < 4; dir = dir + 1) {
    let adjSpot = nuc.spots[dir];
    if (adjSpot < 0 || adjSpot == i32(currentSlot / 2)) {
      continue;
    }
    let adjSp = spots[u32(adjSpot)];
    if (dampedWall && adjSp.a == nA) {
      continue;
    }
    let adjOrb = spotOrbitalParams(adjSp);
    let kVac = adjOrb.x;
    let ebVac = adjOrb.y;
    if (!(kVac > 0.0) || !(ebVac > 0.0)) {
      continue;
    }
    let rCap = sqrt((2.0 * ebVac) / kVac);
    for (var sub = 0u; sub < adjSp.capacity; sub = sub + 1u) {
      let cand = 2 * adjSpot + i32(sub);
      if (slotOccupant[u32(cand)] != -1) {
        continue;
      }
      let vacAnc = slotAnchor(cand);
      let hopAxis = vacAnc.pos - currAnc.pos;
      let hopVel = e.vel - 0.5 * (currAnc.vel + vacAnc.vel);
      if (dot(hopVel, hopAxis) < 0.0) {
        continue;
      }
      let dNew = e.pos - vacAnc.pos;
      let distNew = length(dNew);
      if (distNew > rCap) {
        continue;
      }
      let uNew = nucBandOffset(adjSp.a) + orbitalPotential(kVac, ebVac, distNew * distNew);
      if (!(uNew <= uCurr)) {
        continue;
      }
      let drop = uCurr - uNew;
      var sink = vec4<i32>(-1, -1, -1, -1);
      var partner: i32 = -1;
      if (dampedWall) {
        sink = latticeSinkPairs(nA, dNew);
        if (sink.x < 0) {
          continue;
        }
      } else {
        partner = findKickPartner(nA);
        if (partner < 0) {
          continue;
        }
      }
      if (bestSlot < 0 || drop > bestDrop || (drop == bestDrop && cand < bestSlot)) {
        bestSlot = cand;
        bestDrop = drop;
        bestSink = sink;
        bestPartner = partner;
      }
    }
  }
  if (bestSlot >= 0) {
    bondChoice[i] = bestSlot;
    atomicMin(&claims[u32(bestSlot)], i);
    claimNucleus(nA, i);
    claimNucleus(bestSink.x, i);
    claimNucleus(bestSink.y, i);
    claimNucleus(bestSink.z, i);
    claimNucleus(bestSink.w, i);
    claimNucleus(bestPartner, i);
  }
}

@compute @workgroup_size(64)
fn hopApply(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  let bestSlot = bondChoice[i];
  if (bestSlot < 0) {
    return;
  }
  var e = electrons[i];
  if (e.bound != 1u || e.slot < 0) {
    return;
  }
  let currentSlot = e.slot;
  if (atomicLoad(&claims[u32(bestSlot)]) != i) {
    bondChoice[i] = -1;
    return;
  }
  let currSp = spots[u32(currentSlot / 2)];
  let newSp = spots[u32(bestSlot / 2)];
  let nA = currSp.a;
  let dampedWall = paramDampedWall();
  let vacAnc = slotAnchor(bestSlot);
  var sink = vec4<i32>(-1, -1, -1, -1);
  var partner: i32 = -1;
  if (dampedWall) {
    sink = latticeSinkPairs(nA, e.pos - vacAnc.pos);
    if (!(sink.x >= 0 && wonNucleus(sink.x, i) && wonNucleus(sink.y, i) &&
      wonNucleus(sink.z, i) && wonNucleus(sink.w, i))) {
      bondChoice[i] = -1;
      return;
    }
  } else {
    partner = findKickPartner(nA);
    if (!(partner >= 0 && wonNucleus(partner, i))) {
      bondChoice[i] = -1;
      return;
    }
  }
  if (!wonNucleus(nA, i)) {
    bondChoice[i] = -1;
    return;
  }
  let currOrb = spotOrbitalParams(currSp);
  let newOrb = spotOrbitalParams(newSp);
  let currAnc = slotAnchor(currentSlot);
  let dCurrHop = e.pos - currAnc.pos;
  let dNewHop = e.pos - vacAnc.pos;
  let uCurrHop = nucBandOffset(nA) + orbitalPotential(
    currOrb.x,
    currOrb.y,
    dot(dCurrHop, dCurrHop),
  );
  let uNewHop = nucBandOffset(newSp.a) + orbitalPotential(
    newOrb.x,
    newOrb.y,
    dot(dNewHop, dNewHop),
  );
  let dEhop = max(0.0, uCurrHop - uNewHop);
  slotOccupant[u32(currentSlot)] = -1;
  slotOccupant[u32(bestSlot)] = i32(i);
  e.slot = bestSlot;
  electrons[i] = e;
  if (dampedWall) {
    let share = select(dEhop, 0.5 * dEhop, sink.z >= 0);
    pairKickNuclei(sink.x, sink.y, share);
    if (sink.z >= 0) {
      pairKickNuclei(sink.z, sink.w, share);
    }
  } else {
    pairKickNuclei(nA, partner, dEhop);
  }
}


`;

export class BondStage {
  static async create(state: GpuState): Promise<BondStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'bondGroup1Layout',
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
          buffer: { type: 'storage' },
        },
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 6,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 7,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'bondGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.spots } },
        { binding: 3, resource: { buffer: state.buffers.slotOccupant } },
        { binding: 4, resource: { buffer: state.buffers.claims } },
        { binding: 5, resource: { buffer: state.buffers.bondChoice } },
        { binding: 6, resource: { buffer: state.buffers.sites } },
        { binding: 7, resource: { buffer: state.buffers.rho } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'bondPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'bonds',
      WGSL_BONDS,
      pipelineLayout,
      [
        'resetClaims',
        'freeingChoose',
        'freeingApply',
        'captureChoose',
        'captureApply',
        'hopChoose',
        'hopApply',
      ],
    );

    return new BondStage(
      state,
      group1,
      pipelines.resetClaims,
      pipelines.freeingChoose,
      pipelines.freeingApply,
      pipelines.captureChoose,
      pipelines.captureApply,
      pipelines.hopChoose,
      pipelines.hopApply,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineResetClaims: GPUComputePipeline;
  readonly pipelineFreeingChoose: GPUComputePipeline;
  readonly pipelineFreeingApply: GPUComputePipeline;
  readonly pipelineCaptureChoose: GPUComputePipeline;
  readonly pipelineCaptureApply: GPUComputePipeline;
  readonly pipelineHopChoose: GPUComputePipeline;
  readonly pipelineHopApply: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineResetClaims: GPUComputePipeline,
    pipelineFreeingChoose: GPUComputePipeline,
    pipelineFreeingApply: GPUComputePipeline,
    pipelineCaptureChoose: GPUComputePipeline,
    pipelineCaptureApply: GPUComputePipeline,
    pipelineHopChoose: GPUComputePipeline,
    pipelineHopApply: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineResetClaims = pipelineResetClaims;
    this.pipelineFreeingChoose = pipelineFreeingChoose;
    this.pipelineFreeingApply = pipelineFreeingApply;
    this.pipelineCaptureChoose = pipelineCaptureChoose;
    this.pipelineCaptureApply = pipelineCaptureApply;
    this.pipelineHopChoose = pipelineHopChoose;
    this.pipelineHopApply = pipelineHopApply;
  }

  private encodeDispatch(
    pass: GPUComputePassEncoder,
    pipeline: GPUComputePipeline,
    count: number,
  ): void {
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeResetClaims(pass: GPUComputePassEncoder): void {
    const count =
      2 * this.state.params.spotCount + this.state.params.nucleusCount;
    this.encodeDispatch(pass, this.pipelineResetClaims, count);
  }

  encodeFreeingChoose(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineFreeingChoose, this.state.params.electronCount);
  }

  encodeFreeingApply(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineFreeingApply, this.state.params.electronCount);
  }

  encodeCaptureChoose(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineCaptureChoose, this.state.params.electronCount);
  }

  encodeCaptureApply(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineCaptureApply, this.state.params.electronCount);
  }

  encodeHopChoose(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineHopChoose, this.state.params.electronCount);
  }

  encodeHopApply(pass: GPUComputePassEncoder): void {
    this.encodeDispatch(pass, this.pipelineHopApply, this.state.params.electronCount);
  }

  encode(pass: GPUComputePassEncoder): void {
    this.encodeResetClaims(pass);
    this.encodeFreeingChoose(pass);
    this.encodeFreeingApply(pass);
    this.encodeCaptureChoose(pass);
    this.encodeCaptureApply(pass);
    this.encodeResetClaims(pass);
    this.encodeHopChoose(pass);
    this.encodeHopApply(pass);
  }
}
