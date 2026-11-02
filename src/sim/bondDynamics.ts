/**
 * @module src/sim/bondDynamics.ts — Evaluates valence bond harmonic spring forces, thermal ionization freeing, empty-slot capture, and hole-vacancy electron hopping.
 * @scope Owns `bondForces`, `applyFreeing`, `applyCapture`, and `applyHopping` lifecycle transitions over `BondTopology`, `Electrons`, and `Nuclei`.
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never instantiate autonomous positive hole particles; must never snap or teleport electron coordinates (`e.pos`) during slot hopping, freeing, or capture.
 * @invariants
 * - THE bondDynamics module SHALL represent holes strictly as unoccupied bond slots (`slotOccupant[slot] === -1`).
 * - THE bondDynamics module SHALL preserve continuous phase-space coordinates without `e.pos` snapping across grid cells, compatible with cell-centered `(i + 0.5, j + 0.5)` neutral initialization (`rho === 0` at `t = 0`).
 * - WHEN a bound electron's total energy (`0.5 * m * v^2 + 0.5 * k * d^2`) exceeds `spotFreeingEnergy`, THE bondDynamics module SHALL release the electron (`bound = 0`, `slot = -1`) and vacate the slot without positional snapping.
 * - WHEN a bound electron hops into an adjacent vacant slot, THE bondDynamics module SHALL preserve the electron's continuous `(x, y, vx, vy)` state so it glides smoothly toward the new slot anchor via harmonic attraction.
 * - IF multiple candidates compete for a vacant slot on the CPU, THEN THE bondDynamics module SHALL resolve ownership deterministically in sequential index order.
 * - WHEN an electron is captured, THE bondDynamics module SHALL only capture an approaching electron whose energy in the well frame (`0.5 * m * |v - v_anchor|^2 + 0.5 * k * d^2`) is below `Ef` (the same bound-state criterion used for freeing), giving the electron momentum change to the host nucleus and depositing the released binding energy as momentum-free pair kicks: the breathing mode of up to two opposite-neighbour pairs (`latticeSinkPairs`), falling back to the `(host, capturePartner)` pair at interfaces (`pairKick`).
 * - WHEN a bound electron hops, THE bondDynamics module SHALL only hop to a vacant adjacent slot whose bond potential does not exceed the current one and SHALL deposit the released potential energy as a pair kick between the two host nuclei.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0008-deterministic-atomic-min-arbitration-for-bond-events.md
 */

import {
  type Scene,
  siteMaterial,
  MaterialCode,
  MATERIALS,
  materialAt,
  isBonded,
  effectiveOffset,
} from './scene.js';
import type { Electrons, Nuclei } from './particles.js';
import type { FieldGrid } from './field.js';
import { resolveWorldSettings, type WorldSettings } from './world.js';
import { type BondTopology, slotAnchor } from './bonds.js';
import { isPDopedSite, isNDopedSite } from './forces.js';

function isConductorMaterial(scene: Scene | undefined, m: MaterialCode): boolean {
  if (m === MaterialCode.Vacuum || (m === MaterialCode.Switch && scene?.switchOpen)) {
    return false;
  }
  const mat = MATERIALS[m];
  return Boolean(mat && mat.hasNucleus && !isBonded(m) && mat.valenceElectrons > 0);
}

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

/**
 * Site -> nucleus map for capture partner lookup; cached on the topology so
 * `applyCapture` stays allocation-free after the first call.
 */
function nucleusOfSiteMap(t: BondTopology, n: Nuclei, scene: Scene): Int32Array {
  const total = scene.width * scene.height;
  let map = t.nucleusOfSite;
  if (map === undefined || map.length !== total) {
    map = new Int32Array(total).fill(-1);
    for (let k = 0; k < n.count; k++) {
      const site = n.site[k];
      if (site >= 0 && site < total) map[site] = k;
    }
    t.nucleusOfSite = map;
  }
  return map;
}

/**
 * Lattice neighbour of nucleus `nA` that absorbs the binding energy released
 * by a capture. Candidates are the four neighbouring sites ordered by
 * alignment with the electron's offset `(offX, offY)` from its anchor:
 * dominant axis, other axis, opposite other axis, opposite dominant axis.
 * Returns −1 when `nA` has no neighbouring nucleus. Mirrored by
 * `capturePartner` in `src/webgpu/stages/bonds.ts`.
 */
export function capturePartner(
  scene: Scene,
  t: BondTopology,
  n: Nuclei,
  nA: number,
  offX: number,
  offY: number,
): number {
  const map = nucleusOfSiteMap(t, n, scene);
  const width = scene.width;
  const height = scene.height;
  const host = n.site[nA];
  const hi = host % width;
  const hj = Math.floor(host / width);
  const sx = offX >= 0 ? 1 : -1;
  const sy = offY >= 0 ? 1 : -1;
  const xMajor = Math.abs(offX) >= Math.abs(offY);
  const pX = xMajor ? sx : 0;
  const pY = xMajor ? 0 : sy;
  const qX = xMajor ? 0 : sx;
  const qY = xMajor ? sy : 0;
  for (let d = 0; d < 4; d++) {
    const dX = d === 0 ? pX : d === 1 ? qX : d === 2 ? -qX : -pX;
    const dY = d === 0 ? pY : d === 1 ? qY : d === 2 ? -qY : -pY;
    const ni = hi + dX;
    const nj = hj + dY;
    if (ni < 0 || ni >= width || nj < 0 || nj >= height) continue;
    const k = map[nj * width + ni];
    if (k >= 0 && k !== nA) return k;
  }
  return -1;
}

/**
 * Deposits energy `E > 0` into the relative motion of nuclei `a` and `b` with
 * equal-and-opposite impulses along their separation axis, conserving total
 * momentum exactly: solves `0.5 (1/Ma + 1/Mb) dP^2 + (va - vb).u dP = E`.
 */
function pairKick(n: Nuclei, a: number, b: number, E: number): void {
  const MA = n.mass[a];
  const MB = n.mass[b];
  let ux = n.x[b] - n.x[a];
  let uy = n.y[b] - n.y[a];
  let len = Math.hypot(ux, uy);
  if (len < 1e-9) {
    ux = n.siteX[b] - n.siteX[a];
    uy = n.siteY[b] - n.siteY[a];
    len = Math.hypot(ux, uy);
    if (len < 1e-9) {
      ux = 1;
      uy = 0;
      len = 1;
    }
  }
  ux /= len;
  uy /= len;
  const qa = 0.5 * (1 / MA + 1 / MB);
  const qb = (n.vx[a] - n.vx[b]) * ux + (n.vy[a] - n.vy[b]) * uy;
  const dP = (-qb + Math.sqrt(Math.max(0, qb * qb + 4 * qa * E))) / (2 * qa);
  n.vx[a] += (dP / MA) * ux;
  n.vy[a] += (dP / MA) * uy;
  n.vx[b] -= (dP / MB) * ux;
  n.vy[b] -= (dP / MB) * uy;
}

const latticeSinkScratch = new Int32Array(4);

/**
 * Chooses the nuclei that absorb a capture's binding energy and writes them as
 * two kick pairs `(a0, b0, a1, b1)` into `out` (−1 = unused):
 * - breathing mode: each opposite neighbour pair of `nA` (left/right,
 *   down/up) that both exist is one pair, so the host itself is not kicked and
 *   the energy is spread over up to four neighbours;
 * - otherwise a single pair `(nA, capturePartner)`.
 * Returns the number of pairs (0 when `nA` has no neighbouring nucleus).
 * Mirrored by `latticeSinkPairs` in `src/webgpu/stages/bonds.ts`.
 */
export function latticeSinkPairs(
  scene: Scene,
  t: BondTopology,
  n: Nuclei,
  nA: number,
  offX: number,
  offY: number,
  out: Int32Array,
): number {
  const map = nucleusOfSiteMap(t, n, scene);
  const width = scene.width;
  const height = scene.height;
  const host = n.site[nA];
  const hi = host % width;
  const hj = Math.floor(host / width);
  const at = (i: number, j: number): number =>
    i < 0 || i >= width || j < 0 || j >= height ? -1 : map[j * width + i];
  out.fill(-1);
  let pairs = 0;
  const l = at(hi - 1, hj);
  const r = at(hi + 1, hj);
  if (l >= 0 && r >= 0) {
    out[0] = l;
    out[1] = r;
    pairs++;
  }
  const dn = at(hi, hj - 1);
  const up = at(hi, hj + 1);
  if (dn >= 0 && up >= 0) {
    out[2 * pairs] = dn;
    out[2 * pairs + 1] = up;
    pairs++;
  }
  if (pairs > 0) return pairs;
  const partner = capturePartner(scene, t, n, nA, offX, offY);
  if (partner < 0) return 0;
  out[0] = nA;
  out[1] = partner;
  return 1;
}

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
      if (k < 3.5) {
        totalBondPotential += springU + 2 * k * distSq * distSq * distSq;
        const kEff = k * (1 + 12 * distSq * distSq);
        const fx = -kEff * dx;
        const fy = -kEff * dy;
        fe[2 * i] += fx;
        fe[2 * i + 1] += fy;
        const nA = t.spotA[spot];
        fn[2 * nA] -= fx;
        fn[2 * nA + 1] -= fy;
      } else if (distSq < 1.6 * 1.6) {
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
  grid?: FieldGrid,
): number {
  let freedCount = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  const eSample = { x: 0, y: 0 };
  const dampedWall = w !== undefined && !!(w.dampedWall ?? resolveWorldSettings(w).dampedWall);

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
      const si = Math.floor(anc.x);
      const sj = Math.floor(anc.y);
      const inDoped =
        scene !== undefined &&
        (isNDopedSite(scene, si, sj) || isPDopedSite(scene, si, sj));

      const springU = 0.5 * k * distSq;
      if (!inDoped && springU >= Ef) {
        e.bound[i] = 0;
        e.slot[i] = -1;
        t.slotOccupant[slot] = -1;
        freedCount++;
        continue;
      }

      const dvx = e.vx[i] - anc.vx;
      const dvy = e.vy[i] - anc.vy;
      const dotAdv = dx * dvx + dy * dvy;

      if (dotAdv >= 0 && distSq < 0.36) {
        const nA = t.spotA[spot];
        let freed = false;

        // 1. Endothermic thermal lattice excitation (Ef < 3.0: intrinsic Silicon valence electron)
        if (!inDoped && Ef < 3.0) {
          const MA = n.mass[nA];
          const Knuc = 0.5 * MA * (n.vx[nA] * n.vx[nA] + n.vy[nA] * n.vy[nA]);
          const T = w ? w.surroundingsTemperature : 0.5;
          const thermoScale = Math.min(1.0, Math.max(0.0, (T - 0.25) * 4.0));
          const dEneed = Ef - springU;
          const dEneedThr = Ef - thermoScale * springU;
          if (springU >= (thermoScale > 0 ? 0.25 : 0.65) * Ef && Knuc > dEneedThr) {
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
          }
        }

        // 2. P-Contact Hole Injection at P-doped Semiconductor <-> Conductor Interface
        if (!freed && scene) {
          const hostMat = siteMaterial(scene, si, sj);
          if (
            Math.floor(e.x[i]) === si &&
            Math.floor(e.y[i]) === sj &&
            (isPDopedSite(scene, si, sj) ||
              (!grid && hostMat === MaterialCode.Silicon)) &&
            !isNDopedSite(scene, si, sj)
          ) {
            if (grid) {
              grid.sampleE(e.x[i], e.y[i], eSample);
            }
            for (const [di, dj] of DIRS) {
              const ni = si + di;
              const nj = sj + dj;
              const nm = siteMaterial(scene, ni, nj);
              const isCond = isConductorMaterial(scene, nm);
              const cellDx = e.x[i] - (si + 0.5);
              const cellDy = e.y[i] - (sj + 0.5);
              const fieldOk =
                !grid ||
                (-(eSample.x * di + eSample.y * dj) >= 0.01 &&
                  grid.samplePhi(ni + 0.5, nj + 0.5) > 0.05);
              if (
                isCond &&
                fieldOk &&
                di * cellDx + dj * cellDy > 0.08 &&
                di * dx + dj * dy > 0.08 &&
                di * dvx + dj * dvy >= 0
              ) {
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
        const hDesc = MATERIALS[hostMat];
        if (hDesc && isBonded(hostMat) && hDesc.valenceElectrons < hDesc.bondSlots) {
          for (const [di, dj] of DIRS) {
            const ni = si + di;
            const nj = sj + dj;
            const nm = siteMaterial(scene, ni, nj);
            const isCond = isConductorMaterial(scene, nm);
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
  grid?: FieldGrid,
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
  const dampedWall = !!(w.dampedWall ?? resolveWorldSettings(w).dampedWall);
  const eSample = { x: 0, y: 0 };

  for (let i = 0; i < e.count; i++) {
    if (e.bound[i] !== 0) continue;
    const ex = e.x[i];
    const ey = e.y[i];
    if (ex < minX || ex > maxX || ey < minY || ey > maxY) continue;

    const mat = materialAt(scene, ex, ey);
    const isCond = isConductorMaterial(scene, mat);
    const fromConductor = !isBonded(mat);
    if (fromConductor) {
      if (!dampedWall || !isCond) continue;
      if (grid) {
        grid.sampleE(ex, ey, eSample);
      }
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
            const dvx = e.vx[i] - captureAnc.vx;
            const dvy = e.vy[i] - captureAnc.vy;
            const dotDv = dx * dvx + dy * dvy;
            if (dotDv > (fromConductor ? -0.10 : 0.0)) {
              canCapture = false;
            }
            const isSemiSpot = freeing[s] < 3.0;
            const ancSi = Math.floor(captureAnc.x);
            const ancSj = Math.floor(captureAnc.y);
            const blockConductorCapture =
              fromConductor &&
              (isNDopedSite(scene, ancSi, ancSj) ||
                (mat === MaterialCode.Metal &&
                  isPDopedSite(scene, ancSi, ancSj) &&
                  (Boolean(w.junctionBarriers) ||
                    siteMaterial(scene, ancSi, ancSj) === MaterialCode.Silicon)));
            if (
              fromConductor &&
              (blockConductorCapture ||
                distSq >= 0.54 * 0.54 ||
                (isSemiSpot && grid && eSample.x * dx + eSample.y * dy <= 0.005))
            ) {
              canCapture = false;
            }
            const efScale = !isSemiSpot || fromConductor ? 0.55 : 1.0;
            if (0.5 * m * (dvx * dvx + dvy * dvy) + 0.5 * stiff[s] * distSq >= efScale * freeing[s]) {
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
            const dvx = e.vx[i] - captureAnc.vx;
            const dvy = e.vy[i] - captureAnc.vy;
            const dotDv = dx * dvx + dy * dvy;
            if (dotDv > (fromConductor ? -0.10 : 0.0)) {
              canCapture = false;
            }
            const isSemiSpot = freeing[s] < 3.0;
            const ancSi = Math.floor(captureAnc.x);
            const ancSj = Math.floor(captureAnc.y);
            const blockConductorCapture =
              fromConductor &&
              (isNDopedSite(scene, ancSi, ancSj) ||
                (mat === MaterialCode.Metal &&
                  isPDopedSite(scene, ancSi, ancSj) &&
                  (Boolean(w.junctionBarriers) ||
                    siteMaterial(scene, ancSi, ancSj) === MaterialCode.Silicon)));
            if (
              fromConductor &&
              (blockConductorCapture ||
                distSq >= 0.54 * 0.54 ||
                (isSemiSpot && grid && eSample.x * dx + eSample.y * dy <= 0.005))
            ) {
              canCapture = false;
            }
            const efScale = !isSemiSpot || fromConductor ? 0.55 : 1.0;
            if (0.5 * m * (dvx * dvx + dvy * dvy) + 0.5 * stiff[s] * distSq >= efScale * freeing[s]) {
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
        // The released binding energy goes into lattice (optical-phonon) modes
        // via momentum-free pair kicks: the breathing mode of nA's opposite
        // neighbour pairs, or the (nA, neighbour) pair at interfaces. Without a
        // neighbouring nucleus there is no channel that conserves both energy
        // and momentum, so the electron stays free.
        const sinkPairs = latticeSinkPairs(
          scene,
          t,
          n,
          nA,
          e.x[i] - captureAnc.x,
          e.y[i] - captureAnc.y,
          latticeSinkScratch,
        );
        if (sinkPairs === 0) continue;

        // Continuous coordinates: NO position snapping!
        e.bound[i] = 1;
        e.slot[i] = bestSlot;
        e.vx[i] = vAncX;
        e.vy[i] = vAncY;
        t.slotOccupant[bestSlot] = i;
        capturedCount++;

        // Electron momentum change is absorbed by the host nucleus.
        const MA = n.mass[nA];
        n.vx[nA] -= dPex / MA;
        n.vy[nA] -= dPey / MA;

        const dRelVx = vEx - vAncX;
        const dRelVy = vEy - vAncY;
        // A conductor electron captured by an adjacent dopant/host slot is the
        // reverse of ohmic P-contact hole injection (applyFreeing), which
        // releases the electron into the conductor without charging the
        // binding energy. Detailed balance therefore releases only the
        // relative kinetic energy for conductor-side captures; otherwise each
        // inject/capture cycle would create Ef - k d^2 / 2 of lattice heat.
        const bindingTerm = fromConductor ? 0 : Ef - 0.5 * k * d * d;
        const dErec = Math.max(
          0,
          bindingTerm + 0.5 * m * (dRelVx * dRelVx + dRelVy * dRelVy),
        );
        if (dErec > 0) {
          const share = dErec / sinkPairs;
          for (let p = 0; p < sinkPairs; p++) {
            pairKick(n, latticeSinkScratch[2 * p], latticeSinkScratch[2 * p + 1], share);
          }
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
  grid?: FieldGrid,
  scene?: Scene,
): number {
  let hoppedCount = 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  const candAnc = { x: 0, y: 0, vx: 0, vy: 0 };
  const eSample = { x: 0, y: 0 };
  const dampedWall = w !== undefined && !!(w.dampedWall ?? resolveWorldSettings(w).dampedWall);
  const dt = w ? w.dt : 0.025;
  const m = w ? w.electronMass : 1.0;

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
      if (currentStiffness >= 2.5) continue;

      // Energy-conserving vacancy hop: the bound electron keeps its continuous
      // (x, y, vx, vy) and is reassigned to an adjacent vacant on-site slot only
      // once it is at least as close to that slot's anchor as to its own, so
      // the bond potential 0.5 k d^2 never increases. The released potential
      // energy goes into the two host nuclei as a momentum-free pair kick.
      // (Hopping to a farther anchor would create up to Ef from nothing and
      // drive a hop -> free -> capture heating loop that ejects nuclei.)
      const uCurr = 0.5 * currentStiffness * dCurr * dCurr;
      let bestScore = 0;
      let bestSlot = -1;
      let bestU = 0;
      let bestNucleus = -1;

      let Ex = 0;
      let Ey = 0;
      if (grid) {
        grid.sampleE(e.x[i], e.y[i], eSample);
        Ex = eSample.x;
        Ey = eSample.y;
      }
      let bestVacFEdotU = 0;
      let bestVacUx = 0;
      let bestVacUy = 0;
      let bestVacProj = 0;

      for (let dir = 0; dir < 4; dir++) {
        const adjSpot = t.spotsOfNucleus[nA * 4 + dir];
        if (adjSpot < 0 || adjSpot === currentSpot) continue;
        if (t.spotStiffness[adjSpot] >= 2.5) continue;

        const sl = 2 * adjSpot;
        if (t.slotOccupant[sl] === -1) {
          slotAnchor(t, n, sl, candAnc);
          const uxRaw = candAnc.x - anc.x;
          const uyRaw = candAnc.y - anc.y;
          const dist = Math.hypot(uxRaw, uyRaw);
          if (dist < 1e-6) continue;
          const ux = uxRaw / dist;
          const uy = uyRaw / dist;
          const dxN = e.x[i] - candAnc.x;
          const dyN = e.y[i] - candAnc.y;
          const dNew = Math.hypot(dxN, dyN);
          const uNew = 0.5 * t.spotStiffness[adjSpot] * (dxN * dxN + dyN * dyN);
          if (uNew <= uCurr && dNew <= 0.55) {
            const vRel = (e.vx[i] - anc.vx) * ux + (e.vy[i] - anc.vy) * uy;
            const score =
              (e.x[i] - anc.x) * ux +
              (e.y[i] - anc.y) * uy +
              0.18 * vRel;
            if (vRel >= -0.02 && score > 0.012 && score > bestScore) {
              bestScore = score;
              bestSlot = sl;
              bestU = uNew;
              bestNucleus = t.spotA[adjSpot];
            }
          } else if (grid) {
            let fEdotU = -(Ex * ux + Ey * uy);
            const nCand = t.spotA[adjSpot];
            if (nCand >= 0) {
              if (Math.abs(uy) > 0.5) {
                const sC0 = t.spotsOfNucleus[nCand * 4 + 0];
                const sC2 = t.spotsOfNucleus[nCand * 4 + 2];
                const candBlockedX =
                  (sC0 >= 0 && t.spotStiffness[sC0] >= 2.5) ||
                  (sC2 >= 0 && t.spotStiffness[sC2] >= 2.5);
                const sA0 = t.spotsOfNucleus[nA * 4 + 0];
                const sA2 = t.spotsOfNucleus[nA * 4 + 2];
                const currOpenX =
                  (sA0 < 0 || t.spotStiffness[sA0] < 2.5) &&
                  (sA2 < 0 || t.spotStiffness[sA2] < 2.5);
                if (candBlockedX && currOpenX) {
                  fEdotU = Math.max(fEdotU, 0.7 * Math.abs(Ex));
                }
              } else if (Math.abs(ux) > 0.5) {
                const sC1 = t.spotsOfNucleus[nCand * 4 + 1];
                const sC3 = t.spotsOfNucleus[nCand * 4 + 3];
                const candBlockedY =
                  (sC1 >= 0 && t.spotStiffness[sC1] >= 2.5) ||
                  (sC3 >= 0 && t.spotStiffness[sC3] >= 2.5);
                const sA1 = t.spotsOfNucleus[nA * 4 + 1];
                const sA3 = t.spotsOfNucleus[nA * 4 + 3];
                const currOpenY =
                  (sA1 < 0 || t.spotStiffness[sA1] < 2.5) &&
                  (sA3 < 0 || t.spotStiffness[sA3] < 2.5);
                if (candBlockedY && currOpenY) {
                  fEdotU = Math.max(fEdotU, 0.7 * Math.abs(Ey));
                }
              }
            }
            const proj = (e.x[i] - anc.x) * ux + (e.y[i] - anc.y) * uy;
            if (fEdotU > 0.005 && proj > -0.25 && proj < 0.55 && fEdotU > bestVacFEdotU) {
              bestVacFEdotU = fEdotU;
              bestVacUx = ux;
              bestVacUy = uy;
              bestVacProj = proj;
            }
          }
        }
      }

      if (bestSlot < 0 && grid && scene) {
        const si = Math.floor(anc.x);
        const sj = Math.floor(anc.y);
        if (
          isPDopedSite(scene, si, sj) &&
          !isNDopedSite(scene, si, sj)
        ) {
          for (const [di, dj] of DIRS) {
            const nm = siteMaterial(scene, si + di, sj + dj);
            if (isConductorMaterial(scene, nm)) {
              const fEdotDir = -(Ex * di + Ey * dj);
              const proj = (e.x[i] - anc.x) * di + (e.y[i] - anc.y) * dj;
              if (fEdotDir > 0.015 && proj > -0.15 && proj < 0.25 && fEdotDir > bestVacFEdotU) {
                bestVacFEdotU = fEdotDir;
                bestVacUx = di;
                bestVacUy = dj;
                bestVacProj = proj;
              }
            }
          }
        }
      }

      if (bestSlot >= 0) {
        t.slotOccupant[currentSlot] = -1;
        t.slotOccupant[bestSlot] = i;
        e.slot[i] = bestSlot;
        // DO NOT modify e.x[i] or e.y[i]! Continuous non-teleporting gliding!
        const released = uCurr - bestU;
        if (released > 0 && bestNucleus >= 0 && bestNucleus !== nA) {
          pairKick(n, nA, bestNucleus, released);
        }
        hoppedCount++;
      } else if (bestVacFEdotU > 0.005) {
        // Double-well saddle lowering: adjacent vacant orbital attracts the bound
        // electron along the bond axis when driven by the local electric field (-E · u > 0),
        // counteracting the single-well harmonic restoring barrier so stagePush moves
        // the electron smoothly across the midpoint.
        const vRelU = (e.vx[i] - anc.vx) * bestVacUx + (e.vy[i] - anc.vy) * bestVacUy;
        const vSpringCancel = ((currentStiffness * Math.max(0, bestVacProj)) / m) * dt;
        const vTarget = vSpringCancel + Math.min(0.35, 2.0 * bestVacFEdotU + 0.08);
        if (vRelU < vTarget) {
          const dv = vTarget - vRelU;
          e.vx[i] += dv * bestVacUx;
          e.vy[i] += dv * bestVacUy;
          const MA = n.mass[nA];
          n.vx[nA] -= (m * dv * bestVacUx) / MA;
          n.vy[nA] -= (m * dv * bestVacUy) / MA;
        }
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
