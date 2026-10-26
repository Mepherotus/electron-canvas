/**
 * @module src/webgpu/stages/bonds.ts — Executes GPU compute passes for valence bond freeing, deterministic `atomicMin` slot capture, and vacancy hopping.
 * @scope Owns `WGSL_BONDS` (`freeElectrons`, `clearClaims`, `proposeCapture`, `commitCapture`, `proposeHop`, `commitHop`, `ohmicContactInjection`) and `BondStage`.
 * @anti-scope Must never resolve concurrent slot claims using non-deterministic `atomicExchange`; must never snap electron positions onto target anchors during hopping; must never bind more than 8 storage buffers.
 * @invariants
 * - THE stages/bonds module SHALL initialize all entries in `claims` to `NO_CLAIM` (`0xFFFFFFFFu`) prior to `proposeCapture` and `proposeHop`.
 * - WHEN multiple electron threads compete for the same empty bond slot `s`, THE stages/bonds module SHALL arbitrate ownership via `atomicMin(&claims[s], i)` so the lowest electron index `i` wins deterministically.
 * - WHILE `params.coreRadius > 0.3001` (1-valence host-silicon mode), THE stages/bonds module SHALL restrict capture searches to within `captureRadius` lattice sites and execute `ohmicContactInjection` at semiconductor-contact interfaces.
 * @see ../../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import type { GpuState } from '../state.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_SITES,
  WGSL_SLOT_ANCHOR,
} from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

const WGSL_BONDS = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> spots: array<Spot>;
@group(1) @binding(3) var<storage, read_write> slotOccupant: array<i32>;
@group(1) @binding(4) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(5) var<storage, read_write> claims: array<atomic<u32>>;
@group(1) @binding(6) var<storage, read_write> bondChoice: array<i32>;

${WGSL_SITES}
${WGSL_SLOT_ANCHOR}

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
  let Ef = sp.freeingEnergy;

  let anc = slotAnchor(slot);
  let d = e.pos - anc.pos;
  let distSq = dot(d, d);

  if (params.coreRadius > 0.3001) {
    let springU = 0.5 * k * distSq;
    if (springU >= Ef) {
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

      // 1. Endothermic thermal lattice excitation (Ef < 3.0: Silicon valence electron)
      if (Ef < 3.0) {
        var nuc = nuclei[u32(nA)];
        let Knuc = 0.5 * nuc.mass * dot(nuc.vel, nuc.vel);
        let dEneed = Ef - springU;
        if (springU >= 0.25 * Ef && Knuc > dEneed) {
          let scale = sqrt(max(0.0, (Knuc - dEneed) / Knuc));
          nuc.vel = nuc.vel * scale;
          nuclei[u32(nA)] = nuc;

          let dist = sqrt(distSq);
          var uNorm = vec2<f32>(1.0, 0.0);
          if (dist > 1e-4) {
            uNorm = d / dist;
          }
          let vOut = max(0.5, sqrt(2.0 * dEneed / params.electronMass));
          e.vel = e.vel + uNorm * vOut;
          freed = true;
        }
      }

      // 2. P-Contact Hole Injection at Silicon/Dopant <-> Conductor Interface
      if (!freed) {
        let si = i32(floor(anc.pos.x));
        let sj = i32(floor(anc.pos.y));
        let hostCode = siteAt(si, sj).x;
        if (hostCode == 3 || hostCode == 5) { // Silicon (3) or Acceptor (5)
          let dirs = array<vec2<i32>, 4>(
            vec2<i32>(1, 0),
            vec2<i32>(-1, 0),
            vec2<i32>(0, 1),
            vec2<i32>(0, -1)
          );
          for (var dIdx = 0u; dIdx < 4u; dIdx = dIdx + 1u) {
            let dir = dirs[dIdx];
            let ni = si + dir.x;
            let nj = sj + dir.y;
            let code = siteAt(ni, nj).x;
            let isCond = (code == 1 || code == 6 || code == 7 || (code == 8 && params.switchOpen == 0u));
            if (isCond && (f32(dir.x) * d.x + f32(dir.y) * d.y > 0.08)) {
              let deltaPhi = siteOffset(si, sj) - siteOffset(ni, nj);
              let vInject = sqrt((2.0 * max(0.0, deltaPhi)) / params.electronMass);
              let vVec = vec2<f32>(vInject * f32(dir.x), vInject * f32(dir.y));
              e.vel = e.vel + vVec;
              var nuc = nuclei[u32(nA)];
              nuc.vel = nuc.vel - (params.electronMass * vVec) / nuc.mass;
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
    var condI = 0;
    var condJ = 0;
    let si = i32(floor(anc.pos.x));
    let sj = i32(floor(anc.pos.y));
    if (siteAt(si, sj).x == 5) {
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
        let isCond = (code == 1 || code == 6 || code == 7 || (code == 8 && params.switchOpen == 0u));
        if (isCond && (f32(dir.x) * d.x + f32(dir.y) * d.y > 0.12)) {
          intoConductor = true;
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
        e.pos = vec2<f32>(f32(condI) + 0.5, clamp(e.pos.y, f32(condJ) + 0.1, f32(condJ) + 0.9));
      }
      electrons[idx] = e;
      slotOccupant[u32(slot)] = -1;
    }
  }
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

  let dampedWall = params.coreRadius > 0.3001;
  if (!isBondedAt(e.pos)) {
    if (!dampedWall) {
      return;
    }
    let code = siteAt(i32(floor(e.pos.x)), i32(floor(e.pos.y))).x;
    let isCond = (code == 1 || code == 6 || code == 7 || (code == 8 && params.switchOpen == 0u));
    if (!isCond) {
      return;
    }
  }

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
        let nuc = nuclei[u32(k)];
        for (var dir = 0; dir < 4; dir = dir + 1) {
          let s = nuc.spots[dir];
          if (s >= 0) {
            let sp = spots[u32(s)];
            if (sp.stiffness > 0.0) {
              let rCap = sqrt((2.0 * sp.freeingEnergy) / sp.stiffness);

              // Check slot 0
              let slot0 = 2 * s;
              if (slotOccupant[u32(slot0)] == -1) {
                let anc0 = slotAnchor(slot0);
                let d0 = distance(e.pos, anc0.pos);
                var canCap0 = (d0 < rCap);
                if (canCap0 && dampedWall) {
                  let dotDv0 = dot(e.pos - anc0.pos, e.vel - anc0.vel);
                  if (dotDv0 > 0.05) {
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
                    if (dotDv1 > 0.05) {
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
          if (spK.a == k && spK.stiffness > 0.0) {
            let slotK = 2 * k;
            if (slotOccupant[u32(slotK)] == -1) {
              let ancK = slotAnchor(slotK);
              let dK = distance(e.pos, ancK.pos);
              let rCapK = sqrt((2.0 * spK.freeingEnergy) / spK.stiffness);
              var canCapK = (dK < rCapK);
              if (canCapK) {
                let dotDvK = dot(e.pos - ancK.pos, e.vel - ancK.vel);
                if (dotDvK > 0.05) {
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
    bondChoice[i] = bestSlot;
    let bestSpot = u32(bestSlot / 2);
    let sp = spots[bestSpot];
    atomicMin(&claims[u32(bestSlot)], i);
    atomicMin(&claims[2u * params.spotCount + u32(sp.a)], i);
    if (sp.b >= 0) {
      atomicMin(&claims[2u * params.spotCount + u32(sp.b)], i);
    }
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

  if (wonSlot && wonA && wonB) {
    let anc = slotAnchor(bestSlot);
    let k = sp.stiffness;
    let Ef = sp.freeingEnergy;
    var e = electrons[i];
    let d = distance(e.pos, anc.pos);

    let nA = sp.a;
    let nB = sp.b;
    let m = params.electronMass;

    let vEx = e.vel.x;
    let vEy = e.vel.y;
    let vAncX = anc.vel.x;
    let vAncY = anc.vel.y;

    let dPex = m * (vAncX - vEx);
    let dPey = m * (vAncY - vEy);

    if (params.coreRadius > 0.3001) {
      // Continuous coordinates: NO position snapping!
      e.bound = 1u;
      e.slot = bestSlot;
      e.vel = anc.vel;
      electrons[i] = e;
      slotOccupant[u32(bestSlot)] = i32(i);

      var nucA = nuclei[u32(nA)];
      let MA = nucA.mass;
      nucA.vel.x -= dPex / MA;
      nucA.vel.y -= dPey / MA;

      let dRelVx = vEx - vAncX;
      let dRelVy = vEy - vAncY;
      let dErec = max(0.0, Ef - 0.5 * k * d * d + 0.5 * m * (dRelVx * dRelVx + dRelVy * dRelVy));
      let Knuc = 0.5 * MA * dot(nucA.vel, nucA.vel);
      if (Knuc > 1e-12) {
        let scale = sqrt((Knuc + dErec) / Knuc);
        nucA.vel = nucA.vel * scale;
      } else if (dErec > 0.0) {
        let vAdd = sqrt((2.0 * dErec) / MA);
        var dirV = anc.pos - e.pos;
        let lenD = length(dirV);
        if (lenD > 1e-6) {
          dirV = dirV / lenD;
        } else {
          dirV = vec2<f32>(1.0, 0.0);
        }
        nucA.vel = nucA.vel + vAdd * dirV;
      }
      nuclei[u32(nA)] = nucA;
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
          0.5 * m * (vEx * vEx + vEy * vEy) +
          Ef;

        // Give momentum change equally
        nucA.vel.x -= (0.5 * dPex) / MA;
        nucA.vel.y -= (0.5 * dPey) / MA;
        nucB.vel.x -= (0.5 * dPex) / MB;
        nucB.vel.y -= (0.5 * dPey) / MB;

        let Estep1 =
          0.5 * MA * (nucA.vel.x * nucA.vel.x + nucA.vel.y * nucA.vel.y) +
          0.5 * MB * (nucB.vel.x * nucB.vel.x + nucB.vel.y * nucB.vel.y) +
          0.5 * m * (vAncX * vAncX + vAncY * vAncY) +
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
        nucA.vel.x -= dPex / MA;
        nucA.vel.y -= dPey / MA;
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

  let dampedWall = params.coreRadius > 0.3001;

  if (dampedWall) {
    if (currSp.freeingEnergy >= 3.0) {
      return;
    }
    if (dCurr >= 0.45) {
      return;
    }

    let nA = currSp.a;
    let nuc = nuclei[u32(nA)];
    var bestScore: f32 = 0.0;
    var bestSlot: i32 = -1;

    for (var dir = 0; dir < 4; dir = dir + 1) {
      let adjSpot = nuc.spots[dir];
      if (adjSpot >= 0 && adjSpot != i32(currentSpot)) {
        let adjSp = spots[u32(adjSpot)];
        if (adjSp.freeingEnergy < 3.0) {
          let candSlot = 2 * adjSpot;
          if (slotOccupant[u32(candSlot)] == -1) {
            let candAnc = slotAnchor(candSlot);
            let u = candAnc.pos - anc.pos;
            let dist = length(u);
            if (dist >= 1e-6) {
              let uNorm = u / dist;
              let score = dot(e.pos - anc.pos, uNorm) + 0.18 * dot(e.vel - anc.vel, uNorm);
              if (score > 0.012 && score > bestScore) {
                bestScore = score;
                bestSlot = candSlot;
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
    slotOccupant[u32(currentSlot)] = -1;
    slotOccupant[u32(bestSlot)] = i32(i);
    e.slot = bestSlot;
    if (params.coreRadius <= 0.3001) {
      let candAnc = slotAnchor(bestSlot);
      e.pos = candAnc.pos;
    }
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
        'freeing',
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
      pipelines.freeing,
      pipelines.resetClaims,
      pipelines.captureChoose,
      pipelines.captureApply,
      pipelines.hopChoose,
      pipelines.hopApply,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineFreeing: GPUComputePipeline;
  readonly pipelineResetClaims: GPUComputePipeline;
  readonly pipelineCaptureChoose: GPUComputePipeline;
  readonly pipelineCaptureApply: GPUComputePipeline;
  readonly pipelineHopChoose: GPUComputePipeline;
  readonly pipelineHopApply: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineFreeing: GPUComputePipeline,
    pipelineResetClaims: GPUComputePipeline,
    pipelineCaptureChoose: GPUComputePipeline,
    pipelineCaptureApply: GPUComputePipeline,
    pipelineHopChoose: GPUComputePipeline,
    pipelineHopApply: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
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
      pass.setBindGroup(1, this.group1);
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
