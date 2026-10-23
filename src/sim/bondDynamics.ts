/**
 * @module src/sim/bondDynamics.ts — Evaluates valence bond harmonic spring forces, thermal ionization freeing, empty-slot capture, and hole-vacancy electron hopping.
 * @scope Owns `bondForces`, `applyFreeing`, `applyCapture`, and `applyHopping` lifecycle transitions over `BondTopology`, `Electrons`, and `Nuclei`.
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never instantiate autonomous positive hole particles; must never snap or teleport electron coordinates during slot hopping.
 * @invariants
 * - THE bondDynamics module SHALL represent holes strictly as unoccupied bond slots (`slotOccupant[slot] === -1`).
 * - WHEN a bound electron's total energy (`0.5 * m * v^2 + 0.5 * k * d^2`) exceeds `spotFreeingEnergy`, THE bondDynamics module SHALL release the electron (`bound = 0`, `slot = -1`) and vacate the slot.
 * - WHEN a bound electron hops into an adjacent vacant slot, THE bondDynamics module SHALL preserve the electron's continuous `(x, y, vx, vy)` state so it glides smoothly toward the new slot anchor via harmonic attraction.
 * - IF multiple candidates compete for a vacant slot on the CPU, THEN THE bondDynamics module SHALL resolve ownership deterministically in sequential index order.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import {
  type Scene,
  siteMaterial,
  MaterialCode,
  materialAt,
  isBonded,
  effectiveOffset,
} from './scene.js';
import type { Electrons, Nuclei } from './particles.js';
import type { WorldSettings } from './world.js';
import { type BondTopology, slotAnchor } from './bonds.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

let vacantSpotIndices = new Int32Array(256);
let vacantSpotX = new Float64Array(256);
let vacantSpotY = new Float64Array(256);
let vacantSpotRCap = new Float64Array(256);
let vacantSpotRCapSq = new Float64Array(256);
const captureAnc = { x: 0, y: 0, vx: 0, vy: 0 };

function ensureVacantSpotCapacity(capacity: number): void {
  if (vacantSpotIndices.length < capacity) {
    const nextCap = Math.max(vacantSpotIndices.length * 2, capacity);
    vacantSpotIndices = new Int32Array(nextCap);
    vacantSpotX = new Float64Array(nextCap);
    vacantSpotY = new Float64Array(nextCap);
    vacantSpotRCap = new Float64Array(nextCap);
    vacantSpotRCapSq = new Float64Array(nextCap);
  }
}

/**
 * Computes spring forces on bound electrons towards their slot anchors
 * and applies reaction forces to spot nuclei.
 *
 * Bound potential: U(d) = min(1/2 * k * d^2, Ef).
 * For d < sqrt(2 * Ef / k): Fe = -k * (r_e - r_anchor).
 * Reaction force is split equally between the spot's nuclei (all to owner if dangling).
 *
 * Returns the total bond potential energy.
 */
export function bondForces(
  t: BondTopology,
  e: Electrons,
  n: Nuclei,
  fe: Float64Array,
  fn: Float64Array,
): number {
  let totalBondPotential = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };

  for (let i = 0; i < e.count; i++) {
    if (e.bound[i] !== 1) continue;
    const slot = e.slot[i];
    if (slot < 0) continue;
    const spot = Math.floor(slot / 2);
    const k = t.spotStiffness[spot];
    const Ef = t.spotFreeingEnergy[spot];

    slotAnchor(t, n, slot, anc);
    const dx = e.x[i] - anc.x;
    const dy = e.y[i] - anc.y;
    const distSq = dx * dx + dy * dy;
    const springU = 0.5 * k * distSq;

    if (t.spotDir[spot] === 4) {
      if (distSq < 1.6 * 1.6) {
        totalBondPotential += springU;
        const fx = -k * dx;
        const fy = -k * dy;
        fe[2 * i] += fx;
        fe[2 * i + 1] += fy;
        const nA = t.spotA[spot];
        fn[2 * nA] -= fx;
        fn[2 * nA + 1] -= fy;
      } else {
        totalBondPotential += Ef;
      }
    } else if (springU < Ef) {
      totalBondPotential += springU;
      const fx = -k * dx;
      const fy = -k * dy;

      fe[2 * i] += fx;
      fe[2 * i + 1] += fy;

      const nA = t.spotA[spot];
      const nB = t.spotB[spot];
      if (nB >= 0) {
        // Shared spot: split reaction force equally
        const rx = -0.5 * fx;
        const ry = -0.5 * fy;
        fn[2 * nA] += rx;
        fn[2 * nA + 1] += ry;
        fn[2 * nB] += rx;
        fn[2 * nB + 1] += ry;
      } else {
        // Dangling spot: all reaction force goes to owner
        fn[2 * nA] += -fx;
        fn[2 * nA + 1] += -fy;
      }
    } else {
      // Potential saturates at Ef; force is zero
      totalBondPotential += Ef;
    }
  }

  return totalBondPotential;
}

/**
 * Frees bound electrons whose spring energy reaches or exceeds Ef.
 * When 1/2 * k * d^2 >= Ef, electron becomes free.
 * Kinetic energy is unchanged (energy is continuous because U saturates).
 *
 * Returns the count of freed electrons.
 */
export function applyFreeing(
  t: BondTopology,
  e: Electrons,
  n: Nuclei,
  scene?: Scene,
  w?: WorldSettings,
): number {
  let freedCount = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  const dampedWall = w !== undefined && w.coreRadius > 0.3001;

  for (let i = 0; i < e.count; i++) {
    if (e.bound[i] !== 1) continue;
    const slot = e.slot[i];
    if (slot < 0) continue;
    const spot = Math.floor(slot / 2);
    const k = t.spotStiffness[spot];
    const Ef = t.spotFreeingEnergy[spot];

    slotAnchor(t, n, slot, anc);
    const dx = e.x[i] - anc.x;
    const dy = e.y[i] - anc.y;
    const distSq = dx * dx + dy * dy;

    if (dampedWall) {
      if (Ef >= 3.0) {
        if (0.5 * k * distSq >= Ef) {
          e.bound[i] = 0;
          e.slot[i] = -1;
          t.slotOccupant[slot] = -1;
          freedCount++;
        }
        continue;
      }

      // Ef < 3.0: Silicon valence electron
      const dvx = e.vx[i] - anc.vx;
      const dvy = e.vy[i] - anc.vy;
      const dotAdv = dx * dvx + dy * dvy;

      if (dotAdv >= 0 && distSq < 0.36) {
        const springU = 0.5 * k * distSq;
        const nA = t.spotA[spot];
        let freed = false;

        // 1. Direct spring stretch
        if (springU >= Ef) {
          freed = true;
        } else {
          // 2. Endothermic thermal lattice excitation
          const MA = n.mass[nA];
          const Knuc = 0.5 * MA * (n.vx[nA] * n.vx[nA] + n.vy[nA] * n.vy[nA]);
          const dEneed = Ef - springU;
          if (springU >= 0.25 * Ef && Knuc > dEneed) {
            const scale = Math.sqrt(Math.max(0, (Knuc - dEneed) / Knuc));
            n.vx[nA] *= scale;
            n.vy[nA] *= scale;
            const dist = Math.sqrt(distSq);
            const ux = dist > 1e-4 ? dx / dist : 1;
            const uy = dist > 1e-4 ? dy / dist : 0;
            const m = w ? w.electronMass : 1.0;
            const vOut = Math.max(0.5, Math.sqrt((2 * dEneed) / m));
            e.vx[i] += ux * vOut;
            e.vy[i] += uy * vOut;
            freed = true;
          } else if (scene) {
            // 3. P-Contact Hole Injection at Silicon/Dopant <-> Conductor Interface
            const si = Math.floor(anc.x);
            const sj = Math.floor(anc.y);
            for (const [di, dj] of DIRS) {
              const ni = si + di;
              const nj = sj + dj;
              const nm = siteMaterial(scene, ni, nj);
              const isCond =
                nm === MaterialCode.Metal ||
                nm === MaterialCode.ContactPlus ||
                nm === MaterialCode.ContactMinus ||
                (nm === MaterialCode.Switch && !scene.switchOpen);
              if (isCond && di * dx + dj * dy > 0.08) {
                const hostMat = siteMaterial(scene, si, sj);
                const deltaPhi =
                  effectiveOffset(scene, hostMat) -
                  effectiveOffset(scene, nm);
                const m = w ? w.electronMass : 1.0;
                const vInject = Math.sqrt((2 * Math.max(0, deltaPhi)) / m);
                e.vx[i] += vInject * di;
                e.vy[i] += vInject * dj;
                const MA = n.mass[nA];
                n.vx[nA] -= (m * vInject * di) / MA;
                n.vy[nA] -= (m * vInject * dj) / MA;
                freed = true;
                break;
              }
            }
          }
        }

        if (freed) {
          e.bound[i] = 0;
          e.slot[i] = -1;
          t.slotOccupant[slot] = -1;
          freedCount++;
        }
      }
    } else {
      let intoConductor = false;
      let condDi = 0;
      let condDj = 0;
      let condMat = MaterialCode.Metal;
      let hostMat = MaterialCode.Acceptor;
      let nA = -1;
      if (scene) {
        const si = Math.floor(anc.x);
        const sj = Math.floor(anc.y);
        hostMat = siteMaterial(scene, si, sj);
        if (hostMat === MaterialCode.Acceptor) {
          for (const [di, dj] of DIRS) {
            const ni = si + di;
            const nj = sj + dj;
            const nm = siteMaterial(scene, ni, nj);
            const isCond =
              nm === MaterialCode.Metal ||
              nm === MaterialCode.ContactPlus ||
              nm === MaterialCode.ContactMinus ||
              (nm === MaterialCode.Switch && !scene.switchOpen);
            if (isCond && di * dx + dj * dy > 0.12) {
              intoConductor = true;
              condDi = di;
              condDj = dj;
              condMat = nm;
              nA = t.spotA[spot];
              break;
            }
          }
        }
      }

      if (intoConductor || 0.5 * k * distSq >= Ef) {
        e.bound[i] = 0;
        e.slot[i] = -1;
        t.slotOccupant[slot] = -1;
        if (intoConductor) {
          const m = w ? w.electronMass : 1.0;
          const deltaPhi =
            effectiveOffset(scene!, hostMat) -
            effectiveOffset(scene!, condMat);
          const vInject = Math.sqrt((2 * Math.max(0, deltaPhi)) / m);
          e.vx[i] += vInject * condDi;
          e.vy[i] += vInject * condDj;
          if (nA >= 0) {
            const MA = n.mass[nA];
            n.vx[nA] -= (m * vInject * condDi) / MA;
            n.vy[nA] -= (m * vInject * condDj) / MA;
          }
        }
        freedCount++;
      }
    }
  }

  return freedCount;
}

/**
 * Captures free electrons near empty bond slots inside bonded materials.
 * A free electron within d < sqrt(2 * Ef / k) of an empty slot becomes bound to it.
 * Velocity is set to anchor velocity.
 * Total energy and total momentum are conserved via kicks on the spot's nuclei.
 *
 * Returns the count of captured electrons.
 */
export function applyCapture(
  scene: Scene,
  t: BondTopology,
  e: Electrons,
  n: Nuclei,
  w: WorldSettings,
): number {
  if (t.spotCount === 0 || e.count === 0) return 0;

  ensureVacantSpotCapacity(t.spotCount);

  let vacantCount = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const spotCount = t.spotCount;
  const occ = t.slotOccupant;
  const cap = t.spotCapacity;
  const stiff = t.spotStiffness;
  const freeing = t.spotFreeingEnergy;
  const spotA = t.spotA;
  const spotB = t.spotB;
  const spotDir = t.spotDir;
  const nx = n.x;
  const ny = n.y;

  for (let s = 0; s < spotCount; s++) {
    const slot0 = 2 * s;
    const slot0Vacant = occ[slot0] === -1;
    const slot1Vacant = cap[s] === 2 && occ[slot0 + 1] === -1;
    if (!slot0Vacant && !slot1Vacant) continue;

    const k = stiff[s];
    const Ef = freeing[s];
    if (k <= 0 || Ef <= 0) continue;

    const nA = spotA[s];
    const nB = spotB[s];
    let sx: number;
    let sy: number;
    if (nB >= 0) {
      sx = 0.5 * (nx[nA] + nx[nB]);
      sy = 0.5 * (ny[nA] + ny[nB]);
    } else {
      const dir = spotDir[s];
      let dx = 0;
      let dy = 0;
      if (dir === 0) dx = 1;
      else if (dir === 1) dy = 1;
      else if (dir === 2) dx = -1;
      else if (dir === 3) dy = -1;
      sx = nx[nA] + (dir === 4 ? 0 : 0.35 * dx);
      sy = ny[nA] + (dir === 4 ? 0 : 0.35 * dy);
    }

    const rCap = Math.sqrt((2 * Ef) / k);
    const rCapSq = rCap * rCap;

    vacantSpotIndices[vacantCount] = s;
    vacantSpotX[vacantCount] = sx;
    vacantSpotY[vacantCount] = sy;
    vacantSpotRCap[vacantCount] = rCap;
    vacantSpotRCapSq[vacantCount] = rCapSq;
    vacantCount++;

    const margin = rCap + (nB >= 0 ? 0.15 : 0.05);
    const xLo = sx - margin;
    const xHi = sx + margin;
    const yLo = sy - margin;
    const yHi = sy + margin;
    if (xLo < minX) minX = xLo;
    if (xHi > maxX) maxX = xHi;
    if (yLo < minY) minY = yLo;
    if (yHi > maxY) maxY = yHi;
  }

  if (vacantCount === 0) return 0;

  let capturedCount = 0;
  const m = w.electronMass;
  const dampedWall = w.coreRadius > 0.3001;

  for (let i = 0; i < e.count; i++) {
    if (e.bound[i] !== 0) continue;
    const ex = e.x[i];
    const ey = e.y[i];
    if (ex < minX || ex > maxX || ey < minY || ey > maxY) continue;

    const mat = materialAt(scene, ex, ey);
    const isCond =
      mat === MaterialCode.Metal ||
      mat === MaterialCode.ContactPlus ||
      mat === MaterialCode.ContactMinus ||
      (mat === MaterialCode.Switch && !scene.switchOpen);
    if (!isBonded(mat)) {
      if (!dampedWall || !isCond) continue;
    }

    let bestDist = Infinity;
    let bestSlot = -1;
    let bestSpot = -1;

    for (let v = 0; v < vacantCount; v++) {
      const s = vacantSpotIndices[v];
      const slot0Vacant = t.slotOccupant[2 * s] === -1;
      const slot1Vacant = t.spotCapacity[s] === 2 && t.slotOccupant[2 * s + 1] === -1;
      if (!slot0Vacant && !slot1Vacant) continue;

      const rCapSq = vacantSpotRCapSq[v];

      // Quick bounding distance to spot center
      const dsx = ex - vacantSpotX[v];
      const dsy = ey - vacantSpotY[v];
      const maxSpotR = vacantSpotRCap[v] + 0.15;
      if (dsx * dsx + dsy * dsy > maxSpotR * maxSpotR) continue;

      // Check slot 0
      if (slot0Vacant) {
        slotAnchor(t, n, 2 * s, captureAnc);
        const dx = ex - captureAnc.x;
        const dy = ey - captureAnc.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < rCapSq) {
          let canCapture = true;
          if (dampedWall) {
            const dotDv = dx * (e.vx[i] - captureAnc.vx) + dy * (e.vy[i] - captureAnc.vy);
            if (dotDv > 0.05) {
              canCapture = false;
            }
          }
          if (canCapture) {
            const d = Math.sqrt(distSq);
            if (d < bestDist) {
              bestDist = d;
              bestSlot = 2 * s;
              bestSpot = s;
            }
          }
        }
      }

      // Check slot 1 if capacity is 2
      if (slot1Vacant) {
        slotAnchor(t, n, 2 * s + 1, captureAnc);
        const dx = ex - captureAnc.x;
        const dy = ey - captureAnc.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < rCapSq) {
          let canCapture = true;
          if (dampedWall) {
            const dotDv = dx * (e.vx[i] - captureAnc.vx) + dy * (e.vy[i] - captureAnc.vy);
            if (dotDv > 0.05) {
              canCapture = false;
            }
          }
          if (canCapture) {
            const d = Math.sqrt(distSq);
            if (d < bestDist) {
              bestDist = d;
              bestSlot = 2 * s + 1;
              bestSpot = s;
            }
          }
        }
      }
    }

    if (bestSlot >= 0) {
      slotAnchor(t, n, bestSlot, captureAnc);
      const k = t.spotStiffness[bestSpot];
      const Ef = t.spotFreeingEnergy[bestSpot];
      const d = bestDist;

      const nA = t.spotA[bestSpot];
      const nB = t.spotB[bestSpot];

      const vEx = e.vx[i];
      const vEy = e.vy[i];
      const vAncX = captureAnc.vx;
      const vAncY = captureAnc.vy;

      // Momentum change of electron: Delta p_e = m * (v_anchor - v_e)
      const dPex = m * (vAncX - vEx);
      const dPey = m * (vAncY - vEy);

      if (dampedWall) {
        // Continuous coordinates: NO position snapping!
        e.bound[i] = 1;
        e.slot[i] = bestSlot;
        e.vx[i] = vAncX;
        e.vy[i] = vAncY;
        t.slotOccupant[bestSlot] = i;
        capturedCount++;

        const MA = n.mass[nA];
        n.vx[nA] -= dPex / MA;
        n.vy[nA] -= dPey / MA;

        const dRelVx = vEx - vAncX;
        const dRelVy = vEy - vAncY;
        const dErec = Math.max(
          0,
          Ef - 0.5 * k * d * d + 0.5 * m * (dRelVx * dRelVx + dRelVy * dRelVy),
        );
        const Knuc = 0.5 * MA * (n.vx[nA] ** 2 + n.vy[nA] ** 2);
        if (Knuc > 1e-12) {
          const scale = Math.sqrt((Knuc + dErec) / Knuc);
          n.vx[nA] *= scale;
          n.vy[nA] *= scale;
        } else if (dErec > 0) {
          const vAdd = Math.sqrt((2 * dErec) / MA);
          let dirX = captureAnc.x - e.x[i];
          let dirY = captureAnc.y - e.y[i];
          const dirLen = Math.hypot(dirX, dirY);
          if (dirLen > 1e-6) {
            dirX /= dirLen;
            dirY /= dirLen;
          } else {
            dirX = 1;
            dirY = 0;
          }
          n.vx[nA] += vAdd * dirX;
          n.vy[nA] += vAdd * dirY;
        }
      } else {
        // Legacy capture branch
        e.bound[i] = 1;
        e.slot[i] = bestSlot;
        e.vx[i] = vAncX;
        e.vy[i] = vAncY;
        t.slotOccupant[bestSlot] = i;
        capturedCount++;

        if (nB >= 0) {
          // Shared spot: two nuclei conserve momentum and energy
          const MA = n.mass[nA];
          const MB = n.mass[nB];

          const Ebefore =
            0.5 * MA * (n.vx[nA] ** 2 + n.vy[nA] ** 2) +
            0.5 * MB * (n.vx[nB] ** 2 + n.vy[nB] ** 2) +
            0.5 * m * (vEx ** 2 + vEy ** 2) +
            Ef;

          // Give momentum change equally
          n.vx[nA] -= (0.5 * dPex) / MA;
          n.vy[nA] -= (0.5 * dPey) / MA;
          n.vx[nB] -= (0.5 * dPex) / MB;
          n.vy[nB] -= (0.5 * dPey) / MB;

          const Estep1 =
            0.5 * MA * (n.vx[nA] ** 2 + n.vy[nA] ** 2) +
            0.5 * MB * (n.vx[nB] ** 2 + n.vy[nB] ** 2) +
            0.5 * m * (vAncX ** 2 + vAncY ** 2) +
            0.5 * k * d * d;

          const Erem = Ebefore - Estep1;

          // Equal-and-opposite kicks along the bond axis
          let bx = n.x[nB] - n.x[nA];
          let by = n.y[nB] - n.y[nA];
          let blen = Math.hypot(bx, by);
          if (blen < 1e-9) {
            const dir = t.spotDir[bestSpot];
            bx = dir === 0 ? 1 : dir === 2 ? -1 : 0;
            by = dir === 1 ? 1 : dir === 3 ? -1 : 0;
            blen = 1;
          }
          const ux = bx / blen;
          const uy = by / blen;

          if (Erem > 0) {
            const a = 0.5 * (1 / MA + 1 / MB);
            const vAdotU = n.vx[nA] * ux + n.vy[nA] * uy;
            const vBdotU = n.vx[nB] * ux + n.vy[nB] * uy;
            const b = vAdotU - vBdotU;
            const D = b * b + 4 * a * Erem;
            const deltaP = (-b + Math.sqrt(Math.max(0, D))) / (2 * a);

            n.vx[nA] += (deltaP / MA) * ux;
            n.vy[nA] += (deltaP / MA) * uy;
            n.vx[nB] -= (deltaP / MB) * ux;
            n.vy[nB] -= (deltaP / MB) * uy;
          }
        } else {
          // Dangling spot: single nucleus takes momentum change
          const MA = n.mass[nA];
          n.vx[nA] -= dPex / MA;
          n.vy[nA] -= dPey / MA;
        }
      }
    }
  }

  return capturedCount;
}

/**
 * Reassigns bound electrons closer to an empty slot of an adjacent spot
 * (one sharing a nucleus, same stiffness) than to their own anchor.
 *
 * Returns count of hops performed.
 */
export function applyHopping(
  t: BondTopology,
  e: Electrons,
  n: Nuclei,
  w?: WorldSettings,
): number {
  let hoppedCount = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  const candAnc = { x: 0, y: 0, vx: 0, vy: 0 };
  const dampedWall = w !== undefined && w.coreRadius > 0.3001;

  for (let i = 0; i < e.count; i++) {
    if (e.bound[i] !== 1) continue;
    const currentSlot = e.slot[i];
    if (currentSlot < 0) continue;
    const currentSpot = Math.floor(currentSlot / 2);

    slotAnchor(t, n, currentSlot, anc);
    const dCurr = Math.hypot(e.x[i] - anc.x, e.y[i] - anc.y);

    const nA = t.spotA[currentSpot];
    const nB = t.spotB[currentSpot];
    const currentStiffness = t.spotStiffness[currentSpot];

    if (dampedWall) {
      if (t.spotFreeingEnergy[currentSpot] >= 3.0) continue;
      if (dCurr >= 0.45) continue;

      let bestScore = 0;
      let bestSlot = -1;

      for (let dir = 0; dir < 4; dir++) {
        const adjSpot = t.spotsOfNucleus[nA * 4 + dir];
        if (adjSpot < 0 || adjSpot === currentSpot) continue;
        if (t.spotFreeingEnergy[adjSpot] >= 3.0) continue;

        const sl = 2 * adjSpot;
        if (t.slotOccupant[sl] === -1) {
          slotAnchor(t, n, sl, candAnc);
          const uxRaw = candAnc.x - anc.x;
          const uyRaw = candAnc.y - anc.y;
          const dist = Math.hypot(uxRaw, uyRaw);
          if (dist < 1e-6) continue;
          const ux = uxRaw / dist;
          const uy = uyRaw / dist;
          const score =
            (e.x[i] - anc.x) * ux +
            (e.y[i] - anc.y) * uy +
            0.18 * ((e.vx[i] - anc.vx) * ux + (e.vy[i] - anc.vy) * uy);
          if (score > 0.012 && score > bestScore) {
            bestScore = score;
            bestSlot = sl;
          }
        }
      }

      if (bestSlot >= 0) {
        t.slotOccupant[currentSlot] = -1;
        t.slotOccupant[bestSlot] = i;
        e.slot[i] = bestSlot;
        // DO NOT modify e.x[i] or e.y[i]! Continuous non-teleporting gliding!
        hoppedCount++;
      }
    } else {
      const nucleiToCheck = nB >= 0 ? [nA, nB] : [nA];
      let bestDist = dCurr;
      let bestSlot = -1;

      for (const nucleus of nucleiToCheck) {
        for (let dir = 0; dir < 4; dir++) {
          const adjSpot = t.spotsOfNucleus[nucleus * 4 + dir];
          if (adjSpot < 0 || adjSpot === currentSpot) continue;
          if (t.spotStiffness[adjSpot] !== currentStiffness) continue;

          // Check empty slots in adjSpot
          const slot0 = 2 * adjSpot;
          if (t.slotOccupant[slot0] === -1) {
            slotAnchor(t, n, slot0, candAnc);
            const dCand = Math.hypot(e.x[i] - candAnc.x, e.y[i] - candAnc.y);
            if (dCand < bestDist) {
              bestDist = dCand;
              bestSlot = slot0;
            }
          }

          if (t.spotCapacity[adjSpot] === 2) {
            const slot1 = 2 * adjSpot + 1;
            if (t.slotOccupant[slot1] === -1) {
              slotAnchor(t, n, slot1, candAnc);
              const dCand = Math.hypot(e.x[i] - candAnc.x, e.y[i] - candAnc.y);
              if (dCand < bestDist) {
                bestDist = dCand;
                bestSlot = slot1;
              }
            }
          }
        }
      }

      if (bestSlot >= 0) {
        t.slotOccupant[currentSlot] = -1;
        t.slotOccupant[bestSlot] = i;
        e.slot[i] = bestSlot;
        hoppedCount++;
      }
    }
  }

  return hoppedCount;
}
