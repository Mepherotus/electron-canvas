/**
 * @module src/sim/bonds.ts — Constructs valence bond slot topology, evaluates dynamic slot anchors, and populates initial lattice nuclei and subluminal Maxwell–Jüttner electrons.
 * @scope Owns `BondTopology`, `buildBondTopology`, `slotAnchor`, `sampleThermalElectronVel`, `addProperVel2D`, `sampleBoundOrbitalVel`, `populate`, `vacancySlots`, `isDopantIon`, `isHostSilicon`, `isSparseDopantSite`, `resolveSparseHostCode`, and `hasHostSiliconNeighbor8` initialization routines for `Scene` materials.
 * @anti-scope Must never import UI or WebGPU rendering modules; must never create mobile positive carrier particles for Acceptor sites; must never snap or teleport particle coordinates (`e.pos`) across grid cells during bond events; must never allocate heap objects inside `slotAnchor` when an `out` receiver is supplied.
 * @invariants
 * - THE bonds module SHALL allocate exactly 2 occupant slots per bond spot (`slotOccupant.length === 2 * spotCount`) initialized to `-1` when empty.
 * - THE bonds module SHALL keep host orbital `spotStiffness` equal to the live `MATERIALS[code].bondStiffness` with no `0.75` multiplier.
 * - THE bonds module SHALL enforce cell-centered `(i + 0.5, j + 0.5)` neutral initialization (`rho === 0` at `t = 0`) across all lattice sites.
 * - THE bonds module SHALL maintain continuous phase-space coordinates without `e.pos` snapping across grid cells during bond freeing, hopping, or interface transfer.
 * - WHEN `buildBondTopology` builds the dampedWall on-site topology, THE bonds module SHALL resolve each intrinsic host's sparse-dopant neighbourhood to `Donor` / `Acceptor` / virtual code `9` via `resolveSparseHostCode`, average donor/acceptor stiffness and binding energy for code `9`, and SHALL store every boundary nucleus's own `dir == 4` spot in its first unused `spotsOfNucleus[k * 4 + selfDir]` slot when it has fewer than four bonded cardinal neighbours.
 * - WHEN `slotAnchor` is called with structural `spotA` / `spotB` / `spotDir` and nucleus `x` / `y` / `vx` / `vy` arrays, THE bonds module SHALL write the anchor position and velocity into `out` without allocating heap objects.
 * - WHEN `populate` initializes a scene, THE bonds module SHALL sample free-electron velocities from the exact 2D Maxwell–Jüttner distribution via `sampleThermalElectronVel` (`|v| < c` when `c > 0`) and bound-electron thermal offsets via `addProperVel2D`, place `Donor` free electrons at the exact site center `(i + 0.5, j + 0.5)` matching host nuclei while metallic conduction electrons (`Metal`, `ContactPlus`, `ContactMinus`, `Switch`) sample a compact jittered offset `i + 0.5 + (rng.next() - 0.5) * 0.15` around `(i + 0.5, j + 0.5)` when `dampedWall` is true (or `[i, i + 1) x [j, j + 1)` when `dampedWall` is false) so `t = 0` starts near local charge neutrality without launching a step-0 Langmuir shockwave, and append 128 dormant reservoir electrons (`bound = ElectronBoundState.Inactive`, `slot = -1`, zero RNG draws) per conduction electrode (`!isInsulatedGate`, `0` on insulated gates) when `dampedWall` is true.
 * - WHEN `populate` or `morphSceneCells` initializes a bonded site, THE bonds module SHALL sample anchor-frame bound-electron proper velocities from the truncated relativistic Boltzmann distribution via `sampleBoundOrbitalVel` (`ke < 0.92 * Eb`, `0` `rng` draws when `T <= 0 || m <= 0 || Eb <= 0`) and add them with `addProperVel2D` so bound electrons carry no spurious $t = 0$ cold escapes.
 * - WHEN `populate` initializes a scene, THE bonds module SHALL run its bonded-site pass before its non-bonded pass, so `electrons[0]` is bound in a scene with both and a `Donor` site's free electron sits in the bonded pass (a stage test that needs a free electron must set `bound` and `slot` itself).
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

import {
  type Scene,
  siteMaterial,
  MATERIALS,
  isBonded,
  MaterialCode,
} from './scene.js';
import { discoverElectrodes } from './psu.js';
import { Electrons, Nuclei, ElectronBoundState } from './particles.js';
import { resolveWorldSettings, type WorldSettings } from './world.js';
import { Rng } from './rng.js';

export interface BondTopology {
  spotCount: number;
  spotA: Int32Array;
  spotB: Int32Array; /* −1 dangling */
  spotDir: Uint8Array; /* 0:+x 1:+y 2:−x 3:−y relative to A */
  spotCapacity: Uint8Array;
  spotStiffness: Float64Array;
  spotFreeingEnergy: Float64Array;
  slotOccupant: Int32Array; /* 2 per spot, −1 empty */
  spotsOfNucleus: Int32Array; /* 4 per nucleus, −1 none */
  /**
   * Optional site -> nucleus index map (−1 none), populated by `populate` and
   * lazily rebuilt by `applyCapture` when absent. Used to find the lattice
   * partner that absorbs capture binding energy as a momentum-free pair kick.
   */
  nucleusOfSite?: Int32Array;
}

/**
 * Distinguishes host Silicon vs. embedded static dopant ions.
 * Isolated dopant atoms (sameNeighbors < 2) are dopant ions.
 * Painted regions (sameNeighbors >= 2) have a 25% sparse sub-lattice
 * (i % 2 === 0 && j % 2 === 0) of static dopant ions, while the other 75%
 * of sites are host Silicon atoms, forming a 100% 4-connected percolating network.
 */
export function isDopantIon(
  scene: Scene,
  i: number,
  j: number,
  m: MaterialCode,
): boolean {
  const mat = MATERIALS[m];
  if (!mat || !isBonded(m) || mat.valenceElectrons === mat.bondSlots) {
    return false;
  }
  let sameNeighbors = 0;
  if (siteMaterial(scene, i + 1, j) === m) sameNeighbors++;
  if (siteMaterial(scene, i - 1, j) === m) sameNeighbors++;
  if (siteMaterial(scene, i, j + 1) === m) sameNeighbors++;
  if (siteMaterial(scene, i, j - 1) === m) sameNeighbors++;
  if (sameNeighbors < 2) {
    return true;
  }
  return i % 2 === 0 && j % 2 === 0;
}

export function isHostSilicon(
  scene: Scene,
  i: number,
  j: number,
): boolean {
  if (i < 0 || i >= scene.width || j < 0 || j >= scene.height) return false;
  const m = siteMaterial(scene, i, j);
  const mat = MATERIALS[m];
  if (!mat || !isBonded(m) || mat.bindingEnergy >= 3.5) return false;
  return !isDopantIon(scene, i, j, m);
}

/**
 * Returns `+1` for a sparse donor, `-1` for a sparse acceptor, and `0` for a
 * non-dopant site or a dopant embedded in a contiguous painted region
 * (`>= 2` orthogonal same-material neighbours).
 */
export function isSparseDopantSite(
  scene: Scene,
  i: number,
  j: number,
): number {
  if (i < 0 || i >= scene.width || j < 0 || j >= scene.height) return 0;
  const mc = siteMaterial(scene, i, j);
  const mat = MATERIALS[mc];
  if (!mat || !isBonded(mc) || mat.bindingEnergy >= 3.5 || mat.valenceElectrons === mat.bondSlots) {
    return 0;
  }
  let same = 0;
  if (siteMaterial(scene, i + 1, j) === mc) same++;
  if (siteMaterial(scene, i - 1, j) === mc) same++;
  if (siteMaterial(scene, i, j + 1) === mc) same++;
  if (siteMaterial(scene, i, j - 1) === mc) same++;
  if (same >= 2) return 0;
  return mat.valenceElectrons > mat.bondSlots ? 1 : -1;
}

/**
 * Resolves an intrinsic semiconductor host's effective material code from its
 * eight sparse-dopant neighbours: `Donor`, `Acceptor`, virtual code `9` when
 * both are present in equal number, or the original host code when undoped.
 */
export function resolveSparseHostCode(
  scene: Scene,
  i: number,
  j: number,
  m: MaterialCode,
): number {
  const base = MATERIALS[m];
  if (
    !base ||
    !isBonded(m) ||
    base.bindingEnergy >= 3.5 ||
    base.valenceElectrons !== base.bondSlots
  ) {
    return m;
  }
  let nSparse = 0;
  let pSparse = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      if (di === 0 && dj === 0) continue;
      const sd = isSparseDopantSite(scene, i + di, j + dj);
      if (sd > 0) nSparse++;
      else if (sd < 0) pSparse++;
    }
  }
  if (nSparse > pSparse) return MaterialCode.Donor;
  if (pSparse > nSparse) return MaterialCode.Acceptor;
  if (nSparse > 0) return 9;
  return m;
}

export function hasHostSiliconNeighbor8(
  scene: Scene,
  i: number,
  j: number,
): boolean {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (const [di, dj] of dirs) {
    if (isHostSilicon(scene, i + di, j + dj)) {
      return true;
    }
  }
  return false;
}

/**
 * Builds the bond topology for the given scene and nuclei.
 * When w.dampedWall is enabled, builds a 1-valence on-site orbital topology (dir = 4).
 * Otherwise builds the legacy 4-valence shared/dangling topology.
 */
export function buildBondTopology(
  scene: Scene,
  nuclei: Nuclei,
  w?: WorldSettings,
): BondTopology {
  const width = scene.width;
  const height = scene.height;

  // Map site index to nucleus index (-1 if none)
  const nucleusAtSite = new Int32Array(width * height).fill(-1);
  for (let k = 0; k < nuclei.count; k++) {
    nucleusAtSite[nuclei.site[k]] = k;
  }

  if (w && (w.dampedWall ?? resolveWorldSettings(w).dampedWall)) {
    let spotCount = 0;
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const mat = siteMaterial(scene, i, j);
        if (isBonded(mat)) {
          spotCount++;
        }
      }
    }

    const spotA = new Int32Array(spotCount);
    const spotB = new Int32Array(spotCount).fill(-1);
    const spotDir = new Uint8Array(spotCount);
    const spotCapacity = new Uint8Array(spotCount);
    const spotStiffness = new Float64Array(spotCount);
    const spotFreeingEnergy = new Float64Array(spotCount);
    const slotOccupant = new Int32Array(2 * spotCount).fill(-1);
    const spotsOfNucleus = new Int32Array(4 * nuclei.count).fill(-1);
    const siteToSpot = new Int32Array(width * height).fill(-1);

    let currentSpot = 0;
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (!isBonded(m)) continue;

        const hostCode = resolveSparseHostCode(scene, i, j, m);
        const mat =
          hostCode === 9
            ? {
                ...MATERIALS[m],
                bondStiffness:
                  0.5 *
                  (MATERIALS[MaterialCode.Donor].bondStiffness +
                    MATERIALS[MaterialCode.Acceptor].bondStiffness),
                bindingEnergy:
                  0.5 *
                  (MATERIALS[MaterialCode.Donor].bindingEnergy +
                    MATERIALS[MaterialCode.Acceptor].bindingEnergy),
              }
            : MATERIALS[hostCode as MaterialCode];
        const k = nucleusAtSite[j * width + i];
        const s = currentSpot++;
        siteToSpot[j * width + i] = s;
        spotA[s] = k;
        spotB[s] = -1;
        spotDir[s] = 4;
        spotCapacity[s] = Math.max(1, mat.bondSlots);

        const hostStiffness = mat.bondStiffness;
        const hostFreeing = mat.bindingEnergy;
        const dopant = isDopantIon(scene, i, j, m);
        if (dopant && mat.valenceElectrons > mat.bondSlots) {
          spotStiffness[s] = 3.0;
          spotFreeingEnergy[s] = Math.max(6.0, hostFreeing);
        } else if (dopant && mat.valenceElectrons < mat.bondSlots) {
          if (hasHostSiliconNeighbor8(scene, i, j)) {
            spotStiffness[s] = 3.0;
            spotFreeingEnergy[s] = Math.max(6.0, hostFreeing);
          } else {
            spotStiffness[s] = hostStiffness;
            spotFreeingEnergy[s] = hostFreeing;
          }
        } else {
          spotStiffness[s] = hostStiffness;
          spotFreeingEnergy[s] = hostFreeing;
        }
      }
    }

    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (!isBonded(m)) continue;
        const k = nucleusAtSite[j * width + i];
        const s = siteToSpot[j * width + i];
        const dirs = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ] as const;
        let selfDir = -1;
        for (let dir = 0; dir < 4; dir++) {
          const ni = i + dirs[dir][0];
          const nj = j + dirs[dir][1];
          if (ni >= 0 && ni < width && nj >= 0 && nj < height) {
            const nm = siteMaterial(scene, ni, nj);
            if (isBonded(nm)) {
              const sNbr = siteToSpot[nj * width + ni];
              if (sNbr >= 0) {
                spotsOfNucleus[k * 4 + dir] = sNbr;
                continue;
              }
            }
          }
          if (selfDir < 0) {
            selfDir = dir;
          }
        }
        if (selfDir >= 0) {
          spotsOfNucleus[k * 4 + selfDir] = s;
        }
      }
    }

    return {
      spotCount,
      spotA,
      spotB,
      spotDir,
      spotCapacity,
      spotStiffness,
      spotFreeingEnergy,
      slotOccupant,
      spotsOfNucleus,
    };
  }

  // Pass 1: count total unique spots
  let spotCount = 0;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const mat = siteMaterial(scene, i, j);
      if (!isBonded(mat)) continue;

      // Direction 0: +x (neighbor i + 1, j)
      const matR = siteMaterial(scene, i + 1, j);
      if (i + 1 < width && isBonded(matR)) {
        spotCount++; // shared spot
      } else {
        spotCount++; // dangling spot
      }

      // Direction 1: +y (neighbor i, j + 1)
      const matT = siteMaterial(scene, i, j + 1);
      if (j + 1 < height && isBonded(matT)) {
        spotCount++; // shared spot
      } else {
        spotCount++; // dangling spot
      }

      // Direction 2: -x (neighbor i - 1, j)
      const matL = siteMaterial(scene, i - 1, j);
      if (!(i > 0 && isBonded(matL))) {
        spotCount++; // dangling spot
      }

      // Direction 3: -y (neighbor i, j - 1)
      const matB = siteMaterial(scene, i, j - 1);
      if (!(j > 0 && isBonded(matB))) {
        spotCount++; // dangling spot
      }
    }
  }

  // Allocate bond topology arrays
  const spotA = new Int32Array(spotCount);
  const spotB = new Int32Array(spotCount);
  const spotDir = new Uint8Array(spotCount);
  const spotCapacity = new Uint8Array(spotCount);
  const spotStiffness = new Float64Array(spotCount);
  const spotFreeingEnergy = new Float64Array(spotCount);
  const slotOccupant = new Int32Array(2 * spotCount).fill(-1);
  const spotsOfNucleus = new Int32Array(4 * nuclei.count).fill(-1);

  // Pass 2: populate bond topology
  let currentSpot = 0;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const matA = siteMaterial(scene, i, j);
      if (!isBonded(matA)) continue;

      const nA = nucleusAtSite[j * width + i];
      const mA = MATERIALS[matA];

      // Direction 0: +x
      const matR = siteMaterial(scene, i + 1, j);
      if (i + 1 < width && isBonded(matR)) {
        const nB = nucleusAtSite[j * width + (i + 1)];
        const mB = MATERIALS[matR];
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = nB;
        spotDir[s] = 0;
        spotCapacity[s] = 2;
        if (mB.freeingEnergy > mA.freeingEnergy) {
          spotStiffness[s] = mB.bondStiffness;
          spotFreeingEnergy[s] = mB.freeingEnergy;
        } else {
          spotStiffness[s] = mA.bondStiffness;
          spotFreeingEnergy[s] = mA.freeingEnergy;
        }
        spotsOfNucleus[nA * 4 + 0] = s;
        spotsOfNucleus[nB * 4 + 2] = s;
      } else {
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = -1;
        spotDir[s] = 0;
        spotCapacity[s] = 1;
        spotStiffness[s] = mA.bondStiffness;
        spotFreeingEnergy[s] = mA.freeingEnergy;
        spotsOfNucleus[nA * 4 + 0] = s;
      }

      // Direction 1: +y
      const matT = siteMaterial(scene, i, j + 1);
      if (j + 1 < height && isBonded(matT)) {
        const nB = nucleusAtSite[(j + 1) * width + i];
        const mB = MATERIALS[matT];
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = nB;
        spotDir[s] = 1;
        spotCapacity[s] = 2;
        if (mB.freeingEnergy > mA.freeingEnergy) {
          spotStiffness[s] = mB.bondStiffness;
          spotFreeingEnergy[s] = mB.freeingEnergy;
        } else {
          spotStiffness[s] = mA.bondStiffness;
          spotFreeingEnergy[s] = mA.freeingEnergy;
        }
        spotsOfNucleus[nA * 4 + 1] = s;
        spotsOfNucleus[nB * 4 + 3] = s;
      } else {
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = -1;
        spotDir[s] = 1;
        spotCapacity[s] = 1;
        spotStiffness[s] = mA.bondStiffness;
        spotFreeingEnergy[s] = mA.freeingEnergy;
        spotsOfNucleus[nA * 4 + 1] = s;
      }

      // Direction 2: -x
      const matL = siteMaterial(scene, i - 1, j);
      if (!(i > 0 && isBonded(matL))) {
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = -1;
        spotDir[s] = 2;
        spotCapacity[s] = 1;
        spotStiffness[s] = mA.bondStiffness;
        spotFreeingEnergy[s] = mA.freeingEnergy;
        spotsOfNucleus[nA * 4 + 2] = s;
      }

      // Direction 3: -y
      const matB = siteMaterial(scene, i, j - 1);
      if (!(j > 0 && isBonded(matB))) {
        const s = currentSpot++;
        spotA[s] = nA;
        spotB[s] = -1;
        spotDir[s] = 3;
        spotCapacity[s] = 1;
        spotStiffness[s] = mA.bondStiffness;
        spotFreeingEnergy[s] = mA.freeingEnergy;
        spotsOfNucleus[nA * 4 + 3] = s;
      }
    }
  }

  return {
    spotCount,
    spotA,
    spotB,
    spotDir,
    spotCapacity,
    spotStiffness,
    spotFreeingEnergy,
    slotOccupant,
    spotsOfNucleus,
  };
}

/**
 * Computes position and velocity of a slot anchor.
 * A shared spot has two slots at the midpoint of its two nuclei's current positions,
 * offset ±0.12 perpendicular to the bond.
 * A dangling spot has one slot at R_owner + 0.35·direction.
 */
export function slotAnchor(
  t: Pick<BondTopology, 'spotA' | 'spotB' | 'spotDir'>,
  n: { x: ArrayLike<number>; y: ArrayLike<number>; vx: ArrayLike<number>; vy: ArrayLike<number> },
  slot: number,
  out: { x: number; y: number; vx: number; vy: number },
): void {
  const spot = Math.floor(slot / 2);
  const slotInSpot = slot % 2;
  const nA = t.spotA[spot];
  const nB = t.spotB[spot];
  const dir = t.spotDir[spot];

  if (nB >= 0) {
    const midX = 0.5 * (n.x[nA] + n.x[nB]);
    const midY = 0.5 * (n.y[nA] + n.y[nB]);
    const midVx = 0.5 * (n.vx[nA] + n.vx[nB]);
    const midVy = 0.5 * (n.vy[nA] + n.vy[nB]);

    // Offset ±0.12 perpendicular to bond
    if (dir === 0 || dir === 2) {
      // Horizontal bond: perpendicular along y
      out.x = midX;
      out.y = midY + (slotInSpot === 0 ? 0.12 : -0.12);
    } else {
      // Vertical bond: perpendicular along x
      out.x = midX + (slotInSpot === 0 ? -0.12 : 0.12);
      out.y = midY;
    }
    out.vx = midVx;
    out.vy = midVy;
  } else {
    let dx = 0;
    let dy = 0;
    if (dir === 0) dx = 1;
    else if (dir === 1) dy = 1;
    else if (dir === 2) dx = -1;
    else if (dir === 3) dy = -1;

    out.x = n.x[nA] + (dir === 4 ? 0 : 0.35 * dx);
    out.y = n.y[nA] + (dir === 4 ? 0 : 0.35 * dy);
    out.vx = n.vx[nA];
    out.vy = n.vy[nA];
  }
}

/**
 * Returns list of empty slot indices:
 * empty slots of capacity-2 spots plus empty slot 0 of dangling spots.
 */
export function vacancySlots(t: BondTopology): number[] {
  const vacancies: number[] = [];
  for (let s = 0; s < t.spotCount; s++) {
    if (t.spotCapacity[s] === 2) {
      if (t.slotOccupant[2 * s] === -1) {
        vacancies.push(2 * s);
      }
      if (t.slotOccupant[2 * s + 1] === -1) {
        vacancies.push(2 * s + 1);
      }
    } else if (t.spotCapacity[s] === 1) {
      if (t.slotOccupant[2 * s] === -1) {
        vacancies.push(2 * s);
      }
    }
  }
  return vacancies;
}

/**
 * Samples a 2D thermal electron coordinate velocity from the exact relativistic
 * Maxwell–Jüttner distribution (reducing smoothly to Maxwell–Boltzmann as c -> inf).
 * Always consumes two standard normal draws from `rng` to preserve stream alignment.
 */
export function sampleThermalElectronVel(
  rng: Rng,
  T: number,
  mass: number,
  c: number,
): [number, number] {
  const zx = rng.normal();
  const zy = rng.normal();
  if (!(T > 0) || !(mass > 0)) return [0, 0];
  const s = 0.5 * (zx * zx + zy * zy);
  if (!(s > 0)) return [0, 0];
  const sigmaE = Math.sqrt(T / mass);
  const tau = c > 0 && Number.isFinite(c) ? T / (mass * c * c) : 0;
  const a = tau > 0 ? tau / (1 + tau) : 0;
  let y = s + Math.log(1 + a * s);
  if (a > 0) {
    for (let iter = 0; iter < 4; iter++) {
      const denom = 1 + a * y;
      const f = y - Math.log(denom) - s;
      const fp = (1 - a + a * y) / denom;
      y = Math.max(0, y - f / fp);
    }
  }
  const gamma = 1 + tau * y;
  const scale = (sigmaE * Math.sqrt(y * (1 + 0.5 * tau * y))) / (Math.sqrt(s) * gamma);
  return [scale * zx, scale * zy];
}

/**
 * Samples a bound-orbital anchor-frame proper-velocity offset from the truncated
 * Boltzmann kinetic-energy distribution `ke < 0.92 * Eb` (`U_orb < 0` in the
 * saturating Gaussian orbital well), returning `[0, 0]` without consuming `rng`
 * draws when `T <= 0`, `m <= 0` or `Eb <= 0`.
 */
export function sampleBoundOrbitalVel(
  rng: Rng,
  T: number,
  m: number,
  c: number,
  Eb: number,
): [number, number] {
  if (!(T > 0) || !(m > 0) || !(Eb > 0)) return [0, 0];
  const u1 = rng.next();
  const u2 = rng.next();
  const eCap = 0.92 * Eb;
  const uMax = 1 - Math.exp(-Math.min(80, eCap / T));
  const ke = -T * Math.log(1 - u1 * uMax);
  const theta = 2 * Math.PI * u2;
  const gamma = 1 + ke / (m * c * c);
  const uMag = c > 0 ? c * Math.sqrt(Math.max(0, gamma * gamma - 1)) : Math.sqrt((2 * ke) / m);
  return [uMag * Math.cos(theta), uMag * Math.sin(theta)];
}

/**
 * Adds a 2D proper-velocity offset `(dux, duy)` to coordinate velocity `(vx, vy)`,
 * returning a strictly subluminal coordinate velocity when `c > 0`.
 */
export function addProperVel2D(
  vx: number,
  vy: number,
  dux: number,
  duy: number,
  c: number,
): [number, number] {
  if (!(c > 0 && Number.isFinite(c))) {
    return [vx + dux, vy + duy];
  }
  const invC2 = 1 / (c * c);
  const g = 1 / Math.sqrt(Math.max(1e-7, 1 - (vx * vx + vy * vy) * invC2));
  const ux = g * vx + dux;
  const uy = g * vy + duy;
  const invGNew = 1 / Math.sqrt(1 + (ux * ux + uy * uy) * invC2);
  return [ux * invGNew, uy * invGNew];
}

/**
 * Populates nuclei, bond slots, and free electrons for the given scene and world settings.
 */
export function populate(
  scene: Scene,
  w: WorldSettings,
  rng: Rng,
): { nuclei: Nuclei; electrons: Electrons; bonds: BondTopology } {
  const width = scene.width;
  const height = scene.height;

  const nuclei = new Nuclei(width * height);
  const siteToNucleus = new Int32Array(width * height).fill(-1);

  const dampedWall = !!(w.dampedWall ?? resolveWorldSettings(w).dampedWall);

  if (dampedWall) {
    // 1. Create nuclei for dampedWall (active-shell valence and embedded static dopants)
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        const mat = MATERIALS[m];
        if (!mat || !mat.hasNucleus) continue;
        if (isBonded(m)) {
          let coreCharge = mat.bondSlots;
          const dopant = isDopantIon(scene, i, j, m);
          if (dopant && mat.valenceElectrons > mat.bondSlots) {
            coreCharge = mat.valenceElectrons;
          } else if (dopant && mat.valenceElectrons < mat.bondSlots) {
            coreCharge = hasHostSiliconNeighbor8(scene, i, j) ? mat.valenceElectrons : mat.bondSlots;
          }
          const k = nuclei.add(i, j, coreCharge, w.nucleusMass, width);
          siteToNucleus[j * width + i] = k;
        } else {
          const k = nuclei.add(i, j, mat.valenceElectrons, w.nucleusMass, width);
          siteToNucleus[j * width + i] = k;
        }
      }
    }
  } else {
    // 1. Legacy nuclei creation
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        const mat = MATERIALS[m];
        if (mat.hasNucleus) {
          const k = nuclei.add(i, j, mat.coreCharge, w.nucleusMass, width);
          siteToNucleus[j * width + i] = k;
        }
      }
    }
  }

  // 2. Assign initial Maxwellian velocities and equipartition harmonic displacements to nuclei
  const T = w.surroundingsTemperature;
  if (T > 0) {
    for (let k = 0; k < nuclei.count; k++) {
      const sigma = Math.sqrt(T / nuclei.mass[k]);
      nuclei.vx[k] = rng.normal() * sigma;
      nuclei.vy[k] = rng.normal() * sigma;
    }
    const kSpring = w.nucleusSpring;
    if (kSpring > 0 && w.heatExchangeRate > 0) {
      const sigmaPos = Math.sqrt(T / kSpring);
      const displRng = new Rng((scene.seed ^ 0x9e3779b9) >>> 0);
      for (let k = 0; k < nuclei.count; k++) {
        const s = nuclei.site[k];
        const si = s % width;
        const sj = Math.floor(s / width);
        const m = siteMaterial(scene, si, sj);
        if (
          m === MaterialCode.ContactPlus ||
          m === MaterialCode.ContactMinus ||
          m === MaterialCode.Switch ||
          m === MaterialCode.Insulator
        ) {
          continue;
        }
        nuclei.x[k] = nuclei.siteX[k] + displRng.normal() * sigmaPos;
        nuclei.y[k] = nuclei.siteY[k] + displRng.normal() * sigmaPos;
      }
    }
  }

  // 3. Build bond topology
  const bonds = buildBondTopology(scene, nuclei, w);
  bonds.nucleusOfSite = siteToNucleus;

  // 4. Populate electrons: slots and free electrons
  const electrons = new Electrons(width * height * 5);
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };

  if (dampedWall) {
    // Mark host semiconductor sites that have their valence electron absorbed by an adjacent P-type dopant ion
    const absorbedByAcceptor = new Uint8Array(width * height);
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        const mat = MATERIALS[m];
        const k = siteToNucleus[j * width + i];
        if (
          k >= 0 &&
          mat &&
          isBonded(m) &&
          mat.valenceElectrons < mat.bondSlots &&
          isDopantIon(scene, i, j, m) &&
          nuclei.charge[k] === 0
        ) {
          const orthoDirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          const diagDirs = [
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1],
          ];
          let found = false;
          for (let d = 0; d < 4; d++) {
            const [di, dj] = orthoDirs[d];
            const ni = i + di;
            const nj = j + dj;
            if (isHostSilicon(scene, ni, nj) && absorbedByAcceptor[nj * width + ni] === 0) {
              absorbedByAcceptor[nj * width + ni] = 1;
              found = true;
              break;
            }
          }
          if (!found) {
            for (let d = 0; d < 4; d++) {
              const [di, dj] = diagDirs[d];
              const ni = i + di;
              const nj = j + dj;
              if (isHostSilicon(scene, ni, nj) && absorbedByAcceptor[nj * width + ni] === 0) {
                absorbedByAcceptor[nj * width + ni] = 1;
                found = true;
                break;
              }
            }
          }
        }
      }
    }

    // Process bonded sites
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (!isBonded(m)) continue;
        const mat = MATERIALS[m];
        const k = siteToNucleus[j * width + i];
        let s = -1;
        for (let sp = 0; sp < bonds.spotCount; sp++) {
          if (bonds.spotA[sp] === k) {
            s = sp;
            break;
          }
        }
        if (s < 0) continue;
        const targetSlot = 2 * s;
        slotAnchor(bonds, nuclei, targetSlot, anc);
        const [dux, duy] = sampleBoundOrbitalVel(
          rng,
          T,
          w.electronMass,
          w.c,
          bonds.spotFreeingEnergy[s],
        );
        const [bvx, bvy] =
          T > 0 ? addProperVel2D(anc.vx, anc.vy, dux, duy, w.c) : [anc.vx, anc.vy];

        const dopant = isDopantIon(scene, i, j, m);
        if (mat.bindingEnergy >= 3.5 && !dopant) {
          const eIdx = electrons.add(anc.x, anc.y, bvx, bvy);
          electrons.bound[eIdx] = 1;
          electrons.slot[eIdx] = targetSlot;
          bonds.slotOccupant[targetSlot] = eIdx;
        } else if (isHostSilicon(scene, i, j)) {
          if (absorbedByAcceptor[j * width + i] === 1) {
            bonds.slotOccupant[targetSlot] = -1; // mobile hole
          } else {
            const eIdx = electrons.add(anc.x, anc.y, bvx, bvy);
            electrons.bound[eIdx] = 1;
            electrons.slot[eIdx] = targetSlot;
            bonds.slotOccupant[targetSlot] = eIdx;
          }
        } else if (dopant && mat.valenceElectrons > mat.bondSlots) {
          const eIdx = electrons.add(anc.x, anc.y, bvx, bvy);
          electrons.bound[eIdx] = 1;
          electrons.slot[eIdx] = targetSlot;
          bonds.slotOccupant[targetSlot] = eIdx;

          const extraFree = mat.valenceElectrons - mat.bondSlots;
          for (let l = 0; l < extraFree; l++) {
            const posX = i + 0.5;
            const posY = j + 0.5;
            const [vx, vy] = sampleThermalElectronVel(rng, T, w.electronMass, w.c);
            electrons.add(posX, posY, vx, vy);
          }
        } else if (dopant && mat.valenceElectrons < mat.bondSlots) {
          if (nuclei.charge[k] === 0) {
            const eIdx = electrons.add(anc.x, anc.y, bvx, bvy);
            electrons.bound[eIdx] = 1;
            electrons.slot[eIdx] = targetSlot;
            bonds.slotOccupant[targetSlot] = eIdx;
          } else {
            bonds.slotOccupant[targetSlot] = -1;
          }
        }
      }
    }

    // Process non-bonded sites with nuclei (metal, contacts, switch, or custom 0-slot materials)
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (isBonded(m)) continue;

        const mat = MATERIALS[m];
        if (mat.hasNucleus && mat.valenceElectrons > 0) {
          for (let l = 0; l < mat.valenceElectrons; l++) {
            const posX = i + 0.5 + (rng.next() - 0.5) * 0.15;
            const posY = j + 0.5 + (rng.next() - 0.5) * 0.15;
            const [vx, vy] = sampleThermalElectronVel(rng, T, w.electronMass, w.c);
            electrons.add(posX, posY, vx, vy);
          }
        }
      }
    }
  } else {
    // Process bonded sites
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (!isBonded(m)) continue;

        const mat = MATERIALS[m];
        const k = siteToNucleus[j * width + i];

        // Collect existing spots for this site in +x, +y, -x, -y order
        const existingSpots: number[] = [];
        for (let dir = 0; dir < 4; dir++) {
          const sp = bonds.spotsOfNucleus[k * 4 + dir];
          if (sp >= 0) {
            existingSpots.push(sp);
          }
        }

        // Check for deficit (acceptor: valence 3 with 4 spots -> 1 deficit)
        let spotsToContribute: number[] = existingSpots;
        if (mat.valence < existingSpots.length) {
          spotsToContribute = existingSpots.slice(1);
        }

        let contributedCount = 0;
        for (const sp of spotsToContribute) {
          let targetSlot = -1;
          if (bonds.slotOccupant[2 * sp] === -1) {
            targetSlot = 2 * sp;
          } else if (
            bonds.spotCapacity[sp] === 2 &&
            bonds.slotOccupant[2 * sp + 1] === -1
          ) {
            targetSlot = 2 * sp + 1;
          }

          if (targetSlot >= 0) {
            slotAnchor(bonds, nuclei, targetSlot, anc);
            const bvx = anc.vx;
            const bvy = anc.vy;
            const eIdx = electrons.add(anc.x, anc.y, bvx, bvy);
            electrons.bound[eIdx] = 1;
            electrons.slot[eIdx] = targetSlot;
            bonds.slotOccupant[targetSlot] = eIdx;
            contributedCount++;
          }
        }

        // Leftover valence electrons become free electrons in the site (e.g. donor)
        const leftover = mat.valence - contributedCount;
        for (let l = 0; l < leftover; l++) {
          const posX = i + 0.5;
          const posY = j + 0.5;
          const [vx, vy] = sampleThermalElectronVel(rng, T, w.electronMass, w.c);
          electrons.add(posX, posY, vx, vy);
        }
      }
    }

    // Process non-bonded sites with nuclei (metal, contacts, switch)
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        const m = siteMaterial(scene, i, j);
        if (isBonded(m)) continue;

        const mat = MATERIALS[m];
        if (mat.hasNucleus && mat.valence > 0) {
          for (let l = 0; l < mat.valence; l++) {
            const posX = i + rng.next();
            const posY = j + rng.next();
            const [vx, vy] = sampleThermalElectronVel(rng, T, w.electronMass, w.c);
            electrons.add(posX, posY, vx, vy);
          }
        }
      }
    }
  }

  if (dampedWall) {
    const prevElectrodes = scene.electrodes ? [...scene.electrodes] : undefined;
    const discovery = discoverElectrodes(scene);
    if (prevElectrodes !== undefined) {
      scene.electrodes = prevElectrodes;
    } else {
      delete scene.electrodes;
    }
    for (const elec of discovery.electrodes) {
      if (elec.isInsulatedGate || elec.sites.length === 0) continue;
      for (let r = 0; r < 128; r++) {
        const site = elec.sites[r % elec.sites.length]!;
        const eIdx = electrons.add(site.i + 0.5, site.j + 0.5, 0, 0);
        electrons.bound[eIdx] = ElectronBoundState.Inactive;
        electrons.slot[eIdx] = -1;
      }
    }
  }

  // Trim electrons arrays to exact count
  electrons.x = electrons.x.slice(0, electrons.count);
  electrons.y = electrons.y.slice(0, electrons.count);
  electrons.vx = electrons.vx.slice(0, electrons.count);
  electrons.vy = electrons.vy.slice(0, electrons.count);
  electrons.bound = electrons.bound.slice(0, electrons.count);
  electrons.slot = electrons.slot.slice(0, electrons.count);

  // Trim nuclei arrays to exact count
  nuclei.x = nuclei.x.slice(0, nuclei.count);
  nuclei.y = nuclei.y.slice(0, nuclei.count);
  nuclei.vx = nuclei.vx.slice(0, nuclei.count);
  nuclei.vy = nuclei.vy.slice(0, nuclei.count);
  nuclei.siteX = nuclei.siteX.slice(0, nuclei.count);
  nuclei.siteY = nuclei.siteY.slice(0, nuclei.count);
  nuclei.charge = nuclei.charge.slice(0, nuclei.count);
  nuclei.mass = nuclei.mass.slice(0, nuclei.count);
  nuclei.site = nuclei.site.slice(0, nuclei.count);
  nuclei.contactShielded = nuclei.contactShielded.slice(0, nuclei.count);

  return { nuclei, electrons, bonds };
}

export { morphSceneCells, type MorphPatch, type MorphSceneResult } from './morph.js';


