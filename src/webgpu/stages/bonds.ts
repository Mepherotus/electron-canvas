/**
 * @module src/webgpu/stages/bonds.ts — Executes GPU compute passes for valence bond freeing, deterministic `atomicMin` slot capture, and vacancy hopping with subluminal proper-velocity kicks and relativistic electron momentum recoil.
 * @scope Owns `WGSL_BOND_HELPERS` (including `electronMom`, `electronKe`, `properSpeedFromKe`, `addProperVelKick`), `WGSL_BONDS` (`freeing`, `resetClaims`, `captureChoose`, `captureApply`, `hopChoose`, `hopApply`, `capturePartnerOf`, `latticeSinkPairs`, `pairKickNuclei`) and `BondStage`.
 * @anti-scope Must never resolve concurrent slot claims using non-deterministic `atomicExchange`; must never snap electron positions (`e.pos`) onto target anchors or across cells during hopping, freeing, or capture; must never bind more than 8 storage buffers.
 * @invariants
 * - THE stages/bonds module SHALL initialize all entries in `claims` to `NO_CLAIM` (`0xFFFFFFFFu`) via `resetClaims` prior to `captureChoose` and `hopChoose`.
 * - THE stages/bonds module SHALL maintain continuous phase-space coordinates without snapping `e.pos` across grid cells during bond events, compatible with cell-centered `(i + 0.5, j + 0.5)` neutral initialization (`rho === 0` at `t = 0`).
 * - WHEN multiple electron threads compete for the same empty bond slot `s` or host nucleus claim, THE stages/bonds module SHALL arbitrate ownership via `atomicMin(&claims[...], i)` so the lowest electron index `i` wins deterministically.
 * - THE stages/bonds module SHALL restrict capture searches to within `captureRadius` lattice sites, apply proper-velocity kicks (`addProperVelKick`, `properSpeedFromKe`) keeping `|e.vel| < params.c`, and conserve relativistic electron-plus-nuclear momentum (`electronMom(v) + M * v_nuc`) across `captureApply`, P-contact/conductor `freeing`, and `hopChoose`.
 * - THE stages/bonds module SHALL deposit capture binding and lab-frame kinetic energy (`electronKe`) into the lattice via `latticeSinkPairs` (breathing mode of opposite neighbors or `(nA, capturePartnerOf)` fallback) and `pairKickNuclei`, and SHALL only hop to slots whose bond potential is not higher (`uNew <= uCurr`), depositing the released energy as a pair kick between the two claimed host nuclei.
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import type { GpuState } from '../state.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_SITES,
  WGSL_SLOT_ANCHOR,
  WGSL_FIELD_SAMPLE,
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

fn isNDonorCode(code: i32) -> bool {
  if (code <= 0) {
    return false;
  }
  let u = u32(code);
  return matBondSlots(u) > 0u && matBondStiffness(u) > 0.0 && matValenceElectrons(u) > matBondSlots(u);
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

fn isNDopedSite(i: i32, j: i32) -> bool {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return false;
  }
  let code = siteAt(i, j).x;
  if (isNDonorCode(code)) {
    return true;
  }
  if (isIntrinsicSemiconductorCode(code)) {
    for (var dj = -2; dj <= 2; dj = dj + 1) {
      for (var di = -2; di <= 2; di = di + 1) {
        if (di == 0 && dj == 0) {
          continue;
        }
        let ni = i + di;
        let nj = j + dj;
        if (ni >= 0 && ni < i32(params.sceneW) && nj >= 0 && nj < i32(params.sceneH)) {
          if (isNDonorCode(siteAt(ni, nj).x)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

fn spotEffectiveFreeingEnergy(sp: Spot) -> f32 {
  if (sp.dir == 4u && sp.a >= 0 && sp.freeingEnergy < 5.5) {
    let siteIdx = nuclei[u32(sp.a)].siteIndex;
    let code = u32(max(sites[siteIdx].x, 0));
    return matBindingEnergy(code);
  }
  return sp.freeingEnergy;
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

fn properSpeedFromKe(ke: f32) -> f32 {
  let mc2 = params.electronMass * params.c * params.c;
  if (mc2 <= 0.0) {
    return sqrt((2.0 * max(0.0, ke)) / max(1e-7, params.electronMass));
  }
  let t = max(0.0, ke) / mc2;
  return params.c * sqrt(t * (t + 2.0));
}

fn addProperVelKick(v: vec2<f32>, du: vec2<f32>) -> vec2<f32> {
  let invC2 = 1.0 / (params.c * params.c);
  let g = 1.0 / sqrt(max(1e-7, 1.0 - dot(v, v) * invC2));
  let uNew = g * v + du;
  return uNew / sqrt(1.0 + dot(uNew, uNew) * invC2);
}
`;

export const WGSL_FREEING = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> spots: array<Spot>;
@group(1) @binding(3) var<storage, read_write> slotOccupant: array<i32>;
@group(1) @binding(4) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(5) var<storage, read> fieldPhi: array<f32>;
@group(1) @binding(6) var<storage, read> fieldEB: array<f32>;

${WGSL_SITES}
${WGSL_SLOT_ANCHOR}
${WGSL_FIELD_SAMPLE}
${WGSL_BOND_HELPERS}

fn samplePhi(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let u = p.x / dx;
  let v = p.y / dx;
  var i0: u32 = 0u;
  var i1: u32 = 0u;
  var fx: f32 = 0.0;
  if (nx > 0u) {
    let clamped = clamp(i32(floor(u)), 0, i32(nx - 1u));
    i0 = u32(clamped);
    i1 = min(nx, i0 + 1u);
    fx = u - f32(i0);
  }
  var j0: u32 = 0u;
  var j1: u32 = 0u;
  var fy: f32 = 0.0;
  if (ny > 0u) {
    let clamped = clamp(i32(floor(v)), 0, i32(ny - 1u));
    j0 = u32(clamped);
    j1 = min(ny, j0 + 1u);
    fy = v - f32(j0);
  }
  let stride = nx + 1u;
  let p00 = fieldPhi[j0 * stride + i0];
  let p10 = fieldPhi[j0 * stride + i1];
  let p01 = fieldPhi[j1 * stride + i0];
  let p11 = fieldPhi[j1 * stride + i1];
  return (1.0 - fx) * (1.0 - fy) * p00 +
         fx * (1.0 - fy) * p10 +
         (1.0 - fx) * fy * p01 +
         fx * fy * p11;
}

@compute @workgroup_size(64)
fn freeing(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  if (idx >= params.electronCount) {
    return;
  }
  var e = electrons[idx];
  if (e.bound != 1u || e.slot < 0) {
    return;
  }
  let slot = e.slot;
  let spot = u32(slot / 2);
  let sp = spots[spot];
  let k = sp.stiffness;
  let Ef = spotEffectiveFreeingEnergy(sp);

  let anc = slotAnchor(slot);
  let d = e.pos - anc.pos;
  let distSq = dot(d, d);

  if (paramDampedWall()) {
    let si = i32(floor(anc.pos.x));
    let sj = i32(floor(anc.pos.y));
    let inDoped = isNDopedSite(si, sj) || isPDopedSite(si, sj);

    let springU = 0.5 * k * distSq;
    if (!inDoped && springU >= Ef) {
      e.bound = 0u;
      e.slot = -1;
      electrons[idx] = e;
      slotOccupant[u32(slot)] = -1;
      return;
    }

    let dv = e.vel - anc.vel;
    let dotAdv = dot(d, dv);
    if (dotAdv >= 0.0 && distSq < 0.36) {
      let nA = sp.a;
      var freed = false;

      // 1. Endothermic thermal lattice excitation (Ef < 3.0: intrinsic Silicon valence electron)
      if (!inDoped && Ef < 3.0) {
        var nuc = nuclei[u32(nA)];
        let Knuc = 0.5 * nuc.mass * dot(nuc.vel, nuc.vel);
        let thermoScale = clamp((params.surroundingsT - 0.25) * 4.0, 0.0, 1.0);
        let dEneed = Ef - springU;
        let dEneedThr = Ef - thermoScale * springU;
        if (springU >= select(0.65, 0.25, thermoScale > 0.0) * Ef && Knuc > dEneedThr) {
          let scale = sqrt(max(0.0, (Knuc - dEneed) / Knuc));
          nuc.vel = nuc.vel * scale;
          nuclei[u32(nA)] = nuc;

          let dist = sqrt(distSq);
          var uNorm = vec2<f32>(1.0, 0.0);
          if (dist > 1e-4) {
            uNorm = d / dist;
          }
          let uOut = max(0.5, properSpeedFromKe(dEneed));
          e.vel = addProperVelKick(e.vel, uNorm * uOut);
          freed = true;
        }
      }

      // 2. P-Contact Hole Injection at P-doped Semiconductor <-> Conductor Interface
      if (!freed) {
        if (
          i32(floor(e.pos.x)) == si &&
          i32(floor(e.pos.y)) == sj &&
          isPDopedSite(si, sj) &&
          !isNDopedSite(si, sj)
        ) {
          let dirs = array<vec2<i32>, 4>(
            vec2<i32>(1, 0),
            vec2<i32>(-1, 0),
            vec2<i32>(0, 1),
            vec2<i32>(0, -1)
          );
          let eField = sampleE(e.pos);
          for (var dIdx = 0u; dIdx < 4u; dIdx = dIdx + 1u) {
            let dir = dirs[dIdx];
            let ni = si + dir.x;
            let nj = sj + dir.y;
            let code = siteAt(ni, nj).x;
            let isCond = isConductorCode(code);
            let dirF = vec2<f32>(f32(dir.x), f32(dir.y));
            let cellOff = e.pos - vec2<f32>(f32(si) + 0.5, f32(sj) + 0.5);
            let fieldOk = -dot(eField, dirF) >= 0.01 &&
              samplePhi(vec2<f32>(f32(ni) + 0.5, f32(nj) + 0.5)) > 0.05;
            if (isCond && fieldOk && dot(dirF, cellOff) > 0.08 && dot(dirF, d) > 0.08 && dot(dirF, dv) >= 0.0) {
              let deltaPhi = siteOffset(si, sj) - siteOffset(ni, nj);
              let uInject = properSpeedFromKe(max(0.0, deltaPhi));
              let vBefore = e.vel;
              e.vel = addProperVelKick(vBefore, dirF * uInject);
              var nuc = nuclei[u32(nA)];
              nuc.vel = nuc.vel - (electronMom(e.vel) - electronMom(vBefore)) / nuc.mass;
              nuclei[u32(nA)] = nuc;
              freed = true;
              break;
            }
          }
        }
      }

      if (freed) {
        e.bound = 0u;
        e.slot = -1;
        electrons[idx] = e;
        slotOccupant[u32(slot)] = -1;
      }
    }
  } else {
    var intoConductor = false;
    var condDir = vec2<i32>(0, 0);
    var condI = 0;
    var condJ = 0;
    let si = i32(floor(anc.pos.x));
    let sj = i32(floor(anc.pos.y));
    let hostCode = u32(max(siteAt(si, sj).x, 0));
    if (matBondSlots(hostCode) > 0u && matValenceElectrons(hostCode) < matBondSlots(hostCode)) {
      let dirs = array<vec2<i32>, 4>(
        vec2<i32>(-1, 0),
        vec2<i32>(1, 0),
        vec2<i32>(0, -1),
        vec2<i32>(0, 1)
      );
      for (var dIdx = 0u; dIdx < 4u; dIdx = dIdx + 1u) {
        let dir = dirs[dIdx];
        let ni = si + dir.x;
        let nj = sj + dir.y;
        let code = siteAt(ni, nj).x;
        let isCond = isConductorCode(code);
        if (isCond && (f32(dir.x) * d.x + f32(dir.y) * d.y > 0.12)) {
          intoConductor = true;
          condDir = dir;
          condI = ni;
          condJ = nj;
          break;
        }
      }
    }

    if (intoConductor || 0.5 * k * distSq >= Ef) {
      e.bound = 0u;
      e.slot = -1;
      if (intoConductor) {
        let deltaPhi = siteOffset(si, sj) - siteOffset(condI, condJ);
        let uInject = properSpeedFromKe(max(0.0, deltaPhi));
        let dirVec = vec2<f32>(f32(condDir.x), f32(condDir.y));
        let vBefore = e.vel;
        e.vel = addProperVelKick(vBefore, dirVec * uInject);
        let nA = sp.a;
        if (nA >= 0) {
          var nuc = nuclei[u32(nA)];
          nuc.vel = nuc.vel - (electronMom(e.vel) - electronMom(vBefore)) / nuc.mass;
          nuclei[u32(nA)] = nuc;
        }
      }
      electrons[idx] = e;
      slotOccupant[u32(slot)] = -1;
    }
  }
}
`;

export const WGSL_BONDS = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> spots: array<Spot>;
@group(1) @binding(3) var<storage, read_write> slotOccupant: array<i32>;
@group(1) @binding(4) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(5) var<storage, read_write> claims: array<atomic<u32>>;
@group(1) @binding(6) var<storage, read_write> bondChoice: array<i32>;
@group(1) @binding(7) var<storage, read> fieldEB: array<f32>;

${WGSL_SITES}
${WGSL_SLOT_ANCHOR}
${WGSL_FIELD_SAMPLE}
${WGSL_BOND_HELPERS}


// Lattice neighbour of nucleus nA that absorbs capture binding energy (mirrors
// capturePartner in src/sim/bondDynamics.ts): the four neighbouring sites in
// order dominant offset axis, other axis, opposite other axis, opposite
// dominant axis. Returns -1 when nA has no neighbouring nucleus.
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

// Nuclei absorbing capture binding energy as two kick pairs (a0, b0, a1, b1),
// -1 = unused (mirrors latticeSinkPairs on the CPU): opposite neighbour pairs
// of nA (breathing mode) if any exist, else (nA, capturePartnerOf).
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

fn claimNucleus(k: i32, i: u32) {
  if (k >= 0) {
    atomicMin(&claims[2u * params.spotCount + u32(k)], i);
  }
}

fn wonNucleus(k: i32, i: u32) -> bool {
  return k < 0 || atomicLoad(&claims[2u * params.spotCount + u32(k)]) == i;
}

// Momentum-free pair kick depositing energy E > 0 into the relative motion of
// nuclei a and b along their separation axis (mirrors pairKick on the CPU).
// Caller must hold claims on both nuclei.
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
fn captureChoose(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  bondChoice[i] = -1;

  let e = electrons[i];
  if (e.bound != 0u) {
    return;
  }

  let dampedWall = paramDampedWall();
  let fromConductor = !isBondedAt(e.pos);
  var eFieldCap = vec2<f32>(0.0, 0.0);
  var eMatCode: i32 = 0;
  if (fromConductor) {
    if (!dampedWall) {
      return;
    }
    eMatCode = siteAt(i32(floor(e.pos.x)), i32(floor(e.pos.y))).x;
    if (!isConductorCode(eMatCode)) {
      return;
    }
    eFieldCap = sampleE(e.pos);
  }
  let maxDotDv = select(0.0, -0.10, fromConductor);

  let siteI = i32(floor(e.pos.x));
  let siteJ = i32(floor(e.pos.y));
  let r = i32(params.captureRadius);

  let startJ = max(0, siteJ - r);
  let endJ = min(i32(params.sceneH) - 1, siteJ + r);
  let startI = max(0, siteI - r);
  let endI = min(i32(params.sceneW) - 1, siteI + r);

  var bestDist: f32 = 1e30;
  var bestSlot: i32 = -1;

  for (var sj = startJ; sj <= endJ; sj = sj + 1) {
    for (var si = startI; si <= endI; si = si + 1) {
      let siteInfo = siteAt(si, sj);
      let k = siteInfo.y;
      if (k >= 0) {
        let blockCondSite = fromConductor && (
          isNDopedSite(si, sj) ||
          (eMatCode == 1 && isPDopedSite(si, sj) && (paramJunctionBarriers() || isIntrinsicSemiconductorCode(siteInfo.x)))
        );
        if (blockCondSite) {
          continue;
        }
        let nuc = nuclei[u32(k)];
        for (var dir = 0; dir < 4; dir = dir + 1) {
          let s = nuc.spots[dir];
          if (s >= 0) {
            let sp = spots[u32(s)];
            let spEf = spotEffectiveFreeingEnergy(sp);
            if (sp.stiffness > 0.0 && spEf > 0.0) {
              let rCap = sqrt((2.0 * spEf) / sp.stiffness);
              let isSemiSpot = spEf < 3.0;
              let efScale = select(1.0, 0.55, !isSemiSpot || fromConductor);

              // Check slot 0
              let slot0 = 2 * s;
              if (slotOccupant[u32(slot0)] == -1) {
                let anc0 = slotAnchor(slot0);
                let d0 = distance(e.pos, anc0.pos);
                var canCap0 = (d0 < rCap);
                if (canCap0 && dampedWall) {
                  let dotDv0 = dot(e.pos - anc0.pos, e.vel - anc0.vel);
                  if (dotDv0 > maxDotDv || (fromConductor && (d0 >= 0.54 || (isSemiSpot && dot(eFieldCap, e.pos - anc0.pos) <= 0.005)))) {
                    canCap0 = false;
                  }
                  let dv0 = e.vel - anc0.vel;
                  if (0.5 * params.electronMass * dot(dv0, dv0) + 0.5 * sp.stiffness * d0 * d0 >= efScale * spEf) {
                    canCap0 = false;
                  }
                }
                if (canCap0 && (d0 < bestDist || (d0 == bestDist && slot0 < bestSlot))) {
                  bestDist = d0;
                  bestSlot = slot0;
                }
              }

              // Check slot 1 if capacity is 2
              if (sp.capacity == 2u) {
                let slot1 = 2 * s + 1;
                if (slotOccupant[u32(slot1)] == -1) {
                  let anc1 = slotAnchor(slot1);
                  let d1 = distance(e.pos, anc1.pos);
                  var canCap1 = (d1 < rCap);
                  if (canCap1 && dampedWall) {
                    let dotDv1 = dot(e.pos - anc1.pos, e.vel - anc1.vel);
                    if (dotDv1 > maxDotDv || (fromConductor && (d1 >= 0.54 || (isSemiSpot && dot(eFieldCap, e.pos - anc1.pos) <= 0.005)))) {
                      canCap1 = false;
                    }
                    let dv1 = e.vel - anc1.vel;
                    if (0.5 * params.electronMass * dot(dv1, dv1) + 0.5 * sp.stiffness * d1 * d1 >= efScale * spEf) {
                      canCap1 = false;
                    }
                  }
                  if (canCap1 && (d1 < bestDist || (d1 == bestDist && slot1 < bestSlot))) {
                    bestDist = d1;
                    bestSlot = slot1;
                  }
                }
              }
            }
          }
        }

        // In dampedWall on-site spot mode: also check k's own spot if k < params.spotCount and spots[k].a == k
        if (dampedWall && u32(k) < params.spotCount) {
          let spK = spots[u32(k)];
          let spKEf = spotEffectiveFreeingEnergy(spK);
          if (spK.a == k && spK.stiffness > 0.0 && spKEf > 0.0) {
            let isSemiK = spKEf < 3.0;
            let efScaleK = select(1.0, 0.55, !isSemiK || fromConductor);
            let slotK = 2 * k;
            if (slotOccupant[u32(slotK)] == -1) {
              let ancK = slotAnchor(slotK);
              let dK = distance(e.pos, ancK.pos);
              let rCapK = sqrt((2.0 * spKEf) / spK.stiffness);
              var canCapK = (dK < rCapK);
              if (canCapK) {
                let dotDvK = dot(e.pos - ancK.pos, e.vel - ancK.vel);
                if (dotDvK > maxDotDv || (fromConductor && (dK >= 0.54 || (isSemiK && dot(eFieldCap, e.pos - ancK.pos) <= 0.005)))) {
                  canCapK = false;
                }
                let dvK = e.vel - ancK.vel;
                if (0.5 * params.electronMass * dot(dvK, dvK) + 0.5 * spK.stiffness * dK * dK >= efScaleK * spKEf) {
                  canCapK = false;
                }
              }
              if (canCapK && (dK < bestDist || (dK == bestDist && slotK < bestSlot))) {
                bestDist = dK;
                bestSlot = slotK;
              }
            }
          }
        }
      }
    }
  }

  if (bestSlot >= 0) {
    let bestSpot = u32(bestSlot / 2);
    let sp = spots[bestSpot];
    var sink = vec4<i32>(-1, -1, -1, -1);
    if (dampedWall) {
      // No momentum- and energy-conserving phonon channel -> stay free.
      sink = latticeSinkPairs(sp.a, e.pos - slotAnchor(bestSlot).pos);
      if (sink.x < 0) {
        return;
      }
    }
    bondChoice[i] = bestSlot;
    atomicMin(&claims[u32(bestSlot)], i);
    atomicMin(&claims[2u * params.spotCount + u32(sp.a)], i);
    if (sp.b >= 0) {
      atomicMin(&claims[2u * params.spotCount + u32(sp.b)], i);
    }
    claimNucleus(sink.x, i);
    claimNucleus(sink.y, i);
    claimNucleus(sink.z, i);
    claimNucleus(sink.w, i);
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
  let bestSpot = u32(bestSlot / 2);
  let sp = spots[bestSpot];

  let wonSlot = atomicLoad(&claims[u32(bestSlot)]) == i;
  let wonA = atomicLoad(&claims[2u * params.spotCount + u32(sp.a)]) == i;
  let wonB = (sp.b < 0) || (atomicLoad(&claims[2u * params.spotCount + u32(sp.b)]) == i);
  var sink = vec4<i32>(-1, -1, -1, -1);
  var wonP = true;
  if (paramDampedWall()) {
    sink = latticeSinkPairs(sp.a, electrons[i].pos - slotAnchor(bestSlot).pos);
    wonP = sink.x >= 0 && wonNucleus(sink.x, i) && wonNucleus(sink.y, i) &&
      wonNucleus(sink.z, i) && wonNucleus(sink.w, i);
  }

  if (wonSlot && wonA && wonB && wonP) {
    let anc = slotAnchor(bestSlot);
    let k = sp.stiffness;
    let Ef = spotEffectiveFreeingEnergy(sp);
    var e = electrons[i];
    let d = distance(e.pos, anc.pos);

    let nA = sp.a;
    let nB = sp.b;

    let vBefore = e.vel;
    let dPe = electronMom(anc.vel) - electronMom(vBefore);

    if (paramDampedWall()) {
      // Continuous coordinates: NO position snapping!
      e.bound = 1u;
      e.slot = bestSlot;
      e.vel = anc.vel;
      electrons[i] = e;
      slotOccupant[u32(bestSlot)] = i32(i);

      // Electron momentum change is absorbed by the host nucleus.
      var nucA = nuclei[u32(nA)];
      let MA = nucA.mass;
      let vNucBefore = nucA.vel;
      nucA.vel = vNucBefore - dPe / MA;
      nuclei[u32(nA)] = nucA;

      // Released binding energy -> momentum-free pair kicks into lattice
      // (optical-phonon) modes, conserving energy and momentum.
      // Conductor-side capture = reverse of ohmic hole injection: release only
      // the lab-frame kinetic energy change (detailed balance).
      let bindingTerm = select(Ef - 0.5 * k * d * d, 0.0, !isBondedAt(e.pos));
      let keRelease =
        (electronKe(vBefore) + 0.5 * MA * dot(vNucBefore, vNucBefore)) -
        (electronKe(anc.vel) + 0.5 * MA * dot(nucA.vel, nucA.vel));
      let dErec = max(0.0, bindingTerm + keRelease);
      if (dErec > 0.0) {
        let share = select(dErec, 0.5 * dErec, sink.z >= 0);
        pairKickNuclei(sink.x, sink.y, share);
        if (sink.z >= 0) {
          pairKickNuclei(sink.z, sink.w, share);
        }
      }
    } else {
      // Reassign electron to bound state
      e.bound = 1u;
      e.slot = bestSlot;
      e.vel = anc.vel;
      electrons[i] = e;
      slotOccupant[u32(bestSlot)] = i32(i);

      if (nB >= 0) {
        var nucA = nuclei[u32(nA)];
        var nucB = nuclei[u32(nB)];
        let MA = nucA.mass;
        let MB = nucB.mass;

        let Ebefore =
          0.5 * MA * (nucA.vel.x * nucA.vel.x + nucA.vel.y * nucA.vel.y) +
          0.5 * MB * (nucB.vel.x * nucB.vel.x + nucB.vel.y * nucB.vel.y) +
          electronKe(vBefore) +
          Ef;

        // Give momentum change equally
        nucA.vel.x -= (0.5 * dPe.x) / MA;
        nucA.vel.y -= (0.5 * dPe.y) / MA;
        nucB.vel.x -= (0.5 * dPe.x) / MB;
        nucB.vel.y -= (0.5 * dPe.y) / MB;

        let Estep1 =
          0.5 * MA * (nucA.vel.x * nucA.vel.x + nucA.vel.y * nucA.vel.y) +
          0.5 * MB * (nucB.vel.x * nucB.vel.x + nucB.vel.y * nucB.vel.y) +
          electronKe(anc.vel) +
          0.5 * k * d * d;

        let Erem = Ebefore - Estep1;

        var bx = nucB.pos.x - nucA.pos.x;
        var by = nucB.pos.y - nucA.pos.y;
        var blen = length(vec2<f32>(bx, by));
        if (blen < 1e-9) {
          let dir = sp.dir;
          if (dir == 0u) {
            bx = 1.0;
            by = 0.0;
          } else if (dir == 1u) {
            bx = 0.0;
            by = 1.0;
          } else if (dir == 2u) {
            bx = -1.0;
            by = 0.0;
          } else {
            bx = 0.0;
            by = -1.0;
          }
          blen = 1.0;
        }
        let ux = bx / blen;
        let uy = by / blen;

        if (Erem > 0.0) {
          let a = 0.5 * (1.0 / MA + 1.0 / MB);
          let vAdotU = nucA.vel.x * ux + nucA.vel.y * uy;
          let vBdotU = nucB.vel.x * ux + nucB.vel.y * uy;
          let b = vAdotU - vBdotU;
          let D = b * b + 4.0 * a * Erem;
          let deltaP = (-b + sqrt(max(0.0, D))) / (2.0 * a);

          nucA.vel.x += (deltaP / MA) * ux;
          nucA.vel.y += (deltaP / MA) * uy;
          nucB.vel.x -= (deltaP / MB) * ux;
          nucB.vel.y -= (deltaP / MB) * uy;
        }

        nuclei[u32(nA)] = nucA;
        nuclei[u32(nB)] = nucB;
      } else {
        var nucA = nuclei[u32(nA)];
        let MA = nucA.mass;
        nucA.vel.x -= dPe.x / MA;
        nucA.vel.y -= dPe.y / MA;
        nuclei[u32(nA)] = nucA;
      }
    }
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

  let currentSlot = e.slot;
  let currentSpot = u32(currentSlot / 2);
  let currSp = spots[currentSpot];
  let currentStiffness = currSp.stiffness;

  let anc = slotAnchor(currentSlot);
  let dCurr = distance(e.pos, anc.pos);

  let dampedWall = paramDampedWall();

  if (dampedWall) {
    if (currentStiffness >= 2.5) {
      return;
    }

    // Energy-conserving vacancy hop (mirrors applyHopping): only to a vacant
    // adjacent slot whose bond potential is not higher than the current one;
    // the released energy is deposited as a pair kick in hopApply.
    let uCurr = 0.5 * currentStiffness * dCurr * dCurr;
    let nA = currSp.a;
    var nuc = nuclei[u32(nA)];
    var bestScore: f32 = 0.0;
    var bestSlot: i32 = -1;

    let eField = sampleE(e.pos);
    var bestVacFEdotU: f32 = 0.0;
    var bestVacU = vec2<f32>(0.0, 0.0);
    var bestVacProj: f32 = 0.0;

    for (var dir = 0; dir < 4; dir = dir + 1) {
      let adjSpot = nuc.spots[dir];
      if (adjSpot >= 0 && adjSpot != i32(currentSpot)) {
        let adjSp = spots[u32(adjSpot)];
        if (adjSp.stiffness < 2.5) {
          let candSlot = 2 * adjSpot;
          if (slotOccupant[u32(candSlot)] == -1) {
            let candAnc = slotAnchor(candSlot);
            let u = candAnc.pos - anc.pos;
            let dist = length(u);
            if (dist >= 1e-6) {
              let uNorm = u / dist;
              let dNew = distance(e.pos, candAnc.pos);
              let uNew = 0.5 * adjSp.stiffness * dNew * dNew;
              if (uNew <= uCurr && dNew <= 0.55) {
                let vRel = dot(e.vel - anc.vel, uNorm);
                let score = dot(e.pos - anc.pos, uNorm) + 0.18 * vRel;
                if (vRel >= -0.02 && score > 0.012 && score > bestScore) {
                  bestScore = score;
                  bestSlot = candSlot;
                }
              } else {
                var fEdotU = -dot(eField, uNorm);
                let nAdj = adjSp.a;
                if (nAdj >= 0) {
                  let adjNuc = nuclei[u32(nAdj)];
                  if (abs(uNorm.y) > 0.5) {
                    let adjX0 = adjNuc.spots[0];
                    let adjX2 = adjNuc.spots[2];
                    let adjBlockedX =
                      (adjX0 >= 0 && spots[u32(adjX0)].stiffness >= 2.5) ||
                      (adjX2 >= 0 && spots[u32(adjX2)].stiffness >= 2.5);
                    let currX0 = nuc.spots[0];
                    let currX2 = nuc.spots[2];
                    let currOpenX =
                      (currX0 < 0 || spots[u32(currX0)].stiffness < 2.5) &&
                      (currX2 < 0 || spots[u32(currX2)].stiffness < 2.5);
                    if (adjBlockedX && currOpenX) {
                      fEdotU = max(fEdotU, 0.7 * abs(eField.x));
                    }
                  } else if (abs(uNorm.x) > 0.5) {
                    let adjY1 = adjNuc.spots[1];
                    let adjY3 = adjNuc.spots[3];
                    let adjBlockedY =
                      (adjY1 >= 0 && spots[u32(adjY1)].stiffness >= 2.5) ||
                      (adjY3 >= 0 && spots[u32(adjY3)].stiffness >= 2.5);
                    let currY1 = nuc.spots[1];
                    let currY3 = nuc.spots[3];
                    let currOpenY =
                      (currY1 < 0 || spots[u32(currY1)].stiffness < 2.5) &&
                      (currY3 < 0 || spots[u32(currY3)].stiffness < 2.5);
                    if (adjBlockedY && currOpenY) {
                      fEdotU = max(fEdotU, 0.7 * abs(eField.y));
                    }
                  }
                }
                let proj = dot(e.pos - anc.pos, uNorm);
                if (fEdotU > 0.005 && proj > -0.25 && proj < 0.55 && fEdotU > bestVacFEdotU) {
                  bestVacFEdotU = fEdotU;
                  bestVacU = uNorm;
                  bestVacProj = proj;
                }
              }
            }
          }
        }
      }
    }

    if (bestSlot < 0) {
      let si = i32(floor(anc.pos.x));
      let sj = i32(floor(anc.pos.y));
      if (isPDopedSite(si, sj) && !isNDopedSite(si, sj)) {
        let dirs = array<vec2<i32>, 4>(
          vec2<i32>(1, 0),
          vec2<i32>(-1, 0),
          vec2<i32>(0, 1),
          vec2<i32>(0, -1)
        );
        for (var dIdx = 0u; dIdx < 4u; dIdx = dIdx + 1u) {
          let dir = dirs[dIdx];
          if (isConductorCode(siteAt(si + dir.x, sj + dir.y).x)) {
            let dirF = vec2<f32>(f32(dir.x), f32(dir.y));
            let fEdotDir = -dot(eField, dirF);
            let proj = dot(e.pos - anc.pos, dirF);
            if (fEdotDir > 0.015 && proj > -0.15 && proj < 0.25 && fEdotDir > bestVacFEdotU) {
              bestVacFEdotU = fEdotDir;
              bestVacU = dirF;
              bestVacProj = proj;
            }
          }
        }
      }
    }

    if (bestSlot >= 0) {
      bondChoice[i] = bestSlot;
      atomicMin(&claims[u32(bestSlot)], i);
      atomicMin(&claims[2u * params.spotCount + u32(nA)], i);
      let nNew = spots[u32(bestSlot / 2)].a;
      if (nNew >= 0 && nNew != nA) {
        atomicMin(&claims[2u * params.spotCount + u32(nNew)], i);
      }
    } else if (bestVacFEdotU > 0.005) {
      let vRelU = dot(e.vel - anc.vel, bestVacU);
      let vSpringCancel = ((currentStiffness * max(0.0, bestVacProj)) / params.electronMass) * params.dt;
      let vTarget = vSpringCancel + min(0.35, 2.0 * bestVacFEdotU + 0.08);
      if (vRelU < vTarget) {
        let dv = vTarget - vRelU;
        let vBefore = e.vel;
        var eMut = e;
        eMut.vel = addProperVelKick(vBefore, dv * bestVacU);
        electrons[i] = eMut;
        nuc.vel = nuc.vel - (electronMom(eMut.vel) - electronMom(vBefore)) / nuc.mass;
        nuclei[u32(nA)] = nuc;
      }
    }
  } else {
    var bestDist = dCurr;
    var bestSlot: i32 = -1;
    let nA = currSp.a;
    let nB = currSp.b;

    var numNuc: u32 = 1u;
    if (nB >= 0) {
      numNuc = 2u;
    }
    for (var nIdx = 0u; nIdx < numNuc; nIdx = nIdx + 1u) {
      let nucId = select(u32(nA), u32(nB), nIdx == 1u);
      let nuc = nuclei[nucId];
      for (var dir = 0; dir < 4; dir = dir + 1) {
        let adjSpot = nuc.spots[dir];
        if (adjSpot >= 0 && adjSpot != i32(currentSpot)) {
          let adjSp = spots[u32(adjSpot)];
          if (adjSp.stiffness == currentStiffness) {
            let cap = adjSp.capacity;
            for (var sub = 0u; sub < cap; sub = sub + 1u) {
              let candSlot = 2 * adjSpot + i32(sub);
              if (slotOccupant[u32(candSlot)] == -1) {
                let candAnc = slotAnchor(candSlot);
                let dCand = distance(e.pos, candAnc.pos);
                if (dCand < bestDist) {
                  bestDist = dCand;
                  bestSlot = candSlot;
                }
              }
            }
          }
        }
      }
    }

    if (bestSlot >= 0) {
      bondChoice[i] = bestSlot;
      atomicMin(&claims[u32(bestSlot)], i);
    }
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
  if (atomicLoad(&claims[u32(bestSlot)]) == i) {
    var e = electrons[i];
    let currentSlot = e.slot;
    if (paramDampedWall()) {
      let curSp = spots[u32(currentSlot / 2)];
      let newSp = spots[u32(bestSlot / 2)];
      let nA = curSp.a;
      let nNew = newSp.a;
      let wonA = atomicLoad(&claims[2u * params.spotCount + u32(nA)]) == i;
      let wonNew = nNew < 0 || nNew == nA || atomicLoad(&claims[2u * params.spotCount + u32(nNew)]) == i;
      if (!(wonA && wonNew)) {
        return;
      }
      let dCurr = distance(e.pos, slotAnchor(currentSlot).pos);
      let dNew = distance(e.pos, slotAnchor(bestSlot).pos);
      let released = 0.5 * curSp.stiffness * dCurr * dCurr - 0.5 * newSp.stiffness * dNew * dNew;
      slotOccupant[u32(currentSlot)] = -1;
      slotOccupant[u32(bestSlot)] = i32(i);
      e.slot = bestSlot;
      electrons[i] = e;
      if (released > 0.0 && nNew >= 0 && nNew != nA) {
        pairKickNuclei(nA, nNew, released);
      }
      return;
    }
    slotOccupant[u32(currentSlot)] = -1;
    slotOccupant[u32(bestSlot)] = i32(i);
    e.slot = bestSlot;
    electrons[i] = e;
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
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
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
      label: 'bondGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.spots } },
        { binding: 3, resource: { buffer: state.buffers.slotOccupant } },
        { binding: 4, resource: { buffer: state.buffers.sites } },
        { binding: 5, resource: { buffer: state.buffers.claims } },
        { binding: 6, resource: { buffer: state.buffers.bondChoice } },
        { binding: 7, resource: { buffer: state.buffers.fieldEB } },
      ],
    });

    const freeingGroup1Layout = device.createBindGroupLayout({
      label: 'bondFreeingGroup1Layout',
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
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    const freeingGroup1 = device.createBindGroup({
      label: 'bondFreeingGroup1',
      layout: freeingGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.spots } },
        { binding: 3, resource: { buffer: state.buffers.slotOccupant } },
        { binding: 4, resource: { buffer: state.buffers.sites } },
        { binding: 5, resource: { buffer: state.buffers.phi } },
        { binding: 6, resource: { buffer: state.buffers.fieldEB } },
      ],
    });

    const freeingPipelineLayout = device.createPipelineLayout({
      label: 'bondFreeingPipelineLayout',
      bindGroupLayouts: [state.group0Layout, freeingGroup1Layout],
    });

    const freeingPipelines = await createComputePipelines(
      device,
      'bondsFreeing',
      WGSL_FREEING,
      freeingPipelineLayout,
      ['freeing'],
    );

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
        'captureChoose',
        'captureApply',
        'hopChoose',
        'hopApply',
      ],
    );

    return new BondStage(
      state,
      group1,
      freeingGroup1,
      freeingPipelines.freeing,
      pipelines.resetClaims,
      pipelines.captureChoose,
      pipelines.captureApply,
      pipelines.hopChoose,
      pipelines.hopApply,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly freeingGroup1: GPUBindGroup;
  readonly pipelineFreeing: GPUComputePipeline;
  readonly pipelineResetClaims: GPUComputePipeline;
  readonly pipelineCaptureChoose: GPUComputePipeline;
  readonly pipelineCaptureApply: GPUComputePipeline;
  readonly pipelineHopChoose: GPUComputePipeline;
  readonly pipelineHopApply: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    freeingGroup1: GPUBindGroup,
    pipelineFreeing: GPUComputePipeline,
    pipelineResetClaims: GPUComputePipeline,
    pipelineCaptureChoose: GPUComputePipeline,
    pipelineCaptureApply: GPUComputePipeline,
    pipelineHopChoose: GPUComputePipeline,
    pipelineHopApply: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.freeingGroup1 = freeingGroup1;
    this.pipelineFreeing = pipelineFreeing;
    this.pipelineResetClaims = pipelineResetClaims;
    this.pipelineCaptureChoose = pipelineCaptureChoose;
    this.pipelineCaptureApply = pipelineCaptureApply;
    this.pipelineHopChoose = pipelineHopChoose;
    this.pipelineHopApply = pipelineHopApply;
  }

  encodeFreeing(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineFreeing);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.freeingGroup1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeResetClaims(pass: GPUComputePassEncoder): void {
    const count =
      2 * this.state.params.spotCount + this.state.params.nucleusCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineResetClaims);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeCaptureChoose(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineCaptureChoose);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeCaptureApply(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineCaptureApply);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeHopChoose(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineHopChoose);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeHopApply(pass: GPUComputePassEncoder): void {
    const count = this.state.params.electronCount;
    const workgroups = Math.ceil(count / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineHopApply);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encode(pass: GPUComputePassEncoder): void {
    this.encodeFreeing(pass);
    this.encodeResetClaims(pass);
    this.encodeCaptureChoose(pass);
    this.encodeCaptureApply(pass);
    this.encodeResetClaims(pass);
    this.encodeHopChoose(pass);
    this.encodeHopApply(pass);
  }
}
