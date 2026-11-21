/**
 * @module src/sim/morph.ts — Surgical charge-neutral cell morphing (`morphSceneCells`) and patch painting (`applyPatchMaterials`) for live multi-step storyboards.
 * @scope Owns `MorphPatch`, `MorphSceneResult`, `applyPatchMaterials(scene, patches)`, and `morphSceneCells(state, patches)`.
 * @anti-scope Must never import DOM, UI, or WebGPU APIs; must never disturb exterior particles outside `patchSites = changedSites U haloSites`.
 * @invariants
 * - WHEN `applyPatchMaterials` paints `patches` onto `scene.materials`, THE morph module SHALL clamp patch coordinates to `[0, width - 1] × [0, height - 1]` and apply the same stride and material resolution rules used by `morphSceneCells`.
 * - WHEN `morphSceneCells` applies `patches` to `state.scene.materials` and `changedSites` is empty, THE morph module SHALL return immediately without modifying particles or bonds.
 * - WHEN `material` is `'donor'`/`MaterialCode.Donor` or `'acceptor'`/`MaterialCode.Acceptor` with `stride > 1`, THE morph module SHALL place the dopant on `(i % stride === 0 && j % stride === 0)` and fill non-dopant parity sites with `MaterialCode.Silicon`.
 * - THE morph module SHALL preserve all exterior nuclei and free electrons outside `patchSites` with their exact continuous positions `(x, y)` and velocities `(vx, vy)`.
 * - THE morph module SHALL re-populate nuclei and electrons inside `patchSites` using the local charge-neutral `dampedWall` rules from `populate()` and sample repopulated bound-orbital velocities via `sampleBoundOrbitalVel` + `addProperVel2D` (`ke < 0.92 * Eb`), rebuild `state.bonds = buildBondTopology(state.scene, state.nuclei, state.world)` while remapping surviving exterior bound electron `slot` / `slotOccupant` indices, re-deposit `state.grid.rho`, call `refreshElectrodes(state, false)`, prune `state.padRho` outside current `padOverlapWeights` while folding surviving `state.padRho` into `state.grid.rho`, and top up `Inactive` reservoir slots to `128 * conductionCount` when `dampedWall` is active and a contact site was touched.
 * @see ../../docs/UI-UX-SPEC.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import {
  MaterialCode,
  MATERIALS,
  isBonded,
  siteMaterial,
  type Scene,
} from './scene.js';
import {
  ElectronBoundState,
} from './particles.js';
import {
  isDopantIon,
  isHostSilicon,
  hasHostSiliconNeighbor8,
  buildBondTopology,
  slotAnchor,
  addProperVel2D,
  sampleBoundOrbitalVel,
} from './bonds.js';
import { depositCharge } from './deposit.js';
import { padOverlapWeights } from './psu.js';
import { resolveWorldSettings } from './world.js';
import { refreshElectrodes, type SimState } from './simState.js';

export interface MorphPatch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  material: MaterialCode | string;
  stride?: 1 | 2 | 3;
}

export interface MorphSceneResult {
  changedSites: Set<number>;
  patchSites: Set<number>;
}

const DIRS_8: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

function resolvePatchMaterial(material: MaterialCode | string): MaterialCode {
  if (typeof material === 'number') {
    return material as MaterialCode;
  }
  switch (material) {
    case 'vacuum':
    case 'eraser':
      return MaterialCode.Vacuum;
    case 'metal':
      return MaterialCode.Metal;
    case 'insulator':
      return MaterialCode.Insulator;
    case 'silicon':
      return MaterialCode.Silicon;
    case 'donor':
      return MaterialCode.Donor;
    case 'acceptor':
      return MaterialCode.Acceptor;
    case 'contactPlus':
    case 'contact_plus':
      return MaterialCode.ContactPlus;
    case 'contactMinus':
    case 'contact_minus':
      return MaterialCode.ContactMinus;
    case 'switch':
      return MaterialCode.Switch;
    default:
      return MaterialCode.Silicon;
  }
}

interface PreservedNucleus {
  x: number;
  y: number;
  vx: number;
  vy: number;
  siteX: number;
  siteY: number;
  charge: number;
  mass: number;
  site: number;
  contactShielded: number;
}

interface PreservedElectron {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bound: number;
  siteA: number;
  siteB: number;
  dir: number;
  slotOffset: number;
}

/**
 * Paints `patches` onto `scene.materials` in-place using the exact coordinate clamping,
 * material string/code resolution, and dopant stride rules of `morphSceneCells`.
 * Returns the set of touched bonded site indices.
 */
export function applyPatchMaterials(
  scene: Scene,
  patches: ReadonlyArray<MorphPatch>,
): Set<number> {
  const width = scene.width;
  const height = scene.height;
  const touchedBondedSites = new Set<number>();

  for (const patch of patches) {
    if (width <= 0 || height <= 0) continue;
    const minX = Math.max(0, Math.min(width - 1, Math.floor(Math.min(patch.x0, patch.x1))));
    const maxX = Math.max(0, Math.min(width - 1, Math.floor(Math.max(patch.x0, patch.x1))));
    const minY = Math.max(0, Math.min(height - 1, Math.floor(Math.min(patch.y0, patch.y1))));
    const maxY = Math.max(0, Math.min(height - 1, Math.floor(Math.max(patch.y0, patch.y1))));
    const baseMat = resolvePatchMaterial(patch.material);
    const stride = patch.stride && patch.stride > 1 ? patch.stride : 1;

    for (let j = minY; j <= maxY; j++) {
      for (let i = minX; i <= maxX; i++) {
        let targetMat = baseMat;
        if (
          stride > 1 &&
          (baseMat === MaterialCode.Donor || baseMat === MaterialCode.Acceptor)
        ) {
          targetMat =
            i % stride === 0 && j % stride === 0 ? baseMat : MaterialCode.Silicon;
        }
        const site = j * width + i;
        const prevMat = scene.materials[site];
        scene.materials[site] = targetMat;
        if (isBonded(prevMat) || isBonded(targetMat)) {
          touchedBondedSites.add(site);
        }
      }
    }
  }

  return touchedBondedSites;
}

/**
 * Surgically morphs scene cells in-place while preserving exterior particles
 * and maintaining local charge neutrality (`rho = 0`) inside the patched region.
 */
export function morphSceneCells(
  state: SimState,
  patches: ReadonlyArray<MorphPatch>,
): MorphSceneResult {
  const scene = state.scene;
  const w = state.world;
  const rng = state.rng;
  const width = scene.width;
  const height = scene.height;
  const totalSites = width * height;

  const oldMaterials = new Uint8Array(scene.materials);
  const changedSites = new Set<number>();
  const touchedBondedSites = applyPatchMaterials(scene, patches);

  for (let s = 0; s < totalSites; s++) {
    if (scene.materials[s] !== oldMaterials[s]) {
      changedSites.add(s);
    }
  }

  const patchSites = new Set<number>();
  if (changedSites.size === 0) {
    return { changedSites, patchSites };
  }

  for (const s of changedSites) {
    patchSites.add(s);
    const i = s % width;
    const j = Math.floor(s / width);
    for (const [di, dj] of DIRS_8) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || ni >= width || nj < 0 || nj >= height) continue;
      const ns = nj * width + ni;
      if (isBonded(oldMaterials[ns]) || isBonded(scene.materials[ns])) {
        patchSites.add(ns);
      }
    }
  }

  for (const s of touchedBondedSites) {
    patchSites.add(s);
  }

  // Ensure any Acceptor near the patch boundary includes its 8-connected Silicon neighbors
  // so no Acceptor-Silicon pair straddles patchSites.
  const currentPatch = Array.from(patchSites);
  for (const s of currentPatch) {
    const i = s % width;
    const j = Math.floor(s / width);
    for (const [di, dj] of DIRS_8) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || ni >= width || nj < 0 || nj >= height) continue;
      const ns = nj * width + ni;
      if (
        oldMaterials[ns] === MaterialCode.Acceptor ||
        scene.materials[ns] === MaterialCode.Acceptor ||
        oldMaterials[s] === MaterialCode.Acceptor ||
        scene.materials[s] === MaterialCode.Acceptor
      ) {
        if (isBonded(oldMaterials[ns]) || isBonded(scene.materials[ns])) {
          patchSites.add(ns);
          for (const [ddi, ddj] of DIRS_8) {
            const nni = ni + ddi;
            const nnj = nj + ddj;
            if (nni < 0 || nni >= width || nnj < 0 || nnj >= height) continue;
            const nns = nnj * width + nni;
            if (isBonded(oldMaterials[nns]) || isBonded(scene.materials[nns])) {
              patchSites.add(nns);
            }
          }
        }
      }
    }
  }

  // 1. Preserve exterior nuclei
  const oldNuclei = state.nuclei;
  const oldBonds = state.bonds;
  const oldElectrons = state.electrons;

  const exteriorNucleusBySite = new Map<number, PreservedNucleus>();
  for (let k = 0; k < oldNuclei.count; k++) {
    const site = oldNuclei.site[k];
    if (!patchSites.has(site)) {
      exteriorNucleusBySite.set(site, {
        x: oldNuclei.x[k],
        y: oldNuclei.y[k],
        vx: oldNuclei.vx[k],
        vy: oldNuclei.vy[k],
        siteX: oldNuclei.siteX[k],
        siteY: oldNuclei.siteY[k],
        charge: oldNuclei.charge[k],
        mass: oldNuclei.mass[k],
        site,
        contactShielded: oldNuclei.contactShielded[k],
      });
    }
  }

  // 2. Preserve exterior electrons in their exact original sequence
  const preservedElectrons: PreservedElectron[] = [];

  for (let e = 0; e < oldElectrons.count; e++) {
    const bState = oldElectrons.bound[e];
    if (bState === ElectronBoundState.Free || bState === ElectronBoundState.Inactive) {
      const ci = Math.max(0, Math.min(width - 1, Math.floor(oldElectrons.x[e])));
      const cj = Math.max(0, Math.min(height - 1, Math.floor(oldElectrons.y[e])));
      const cSite = cj * width + ci;
      if (!patchSites.has(cSite)) {
        preservedElectrons.push({
          x: oldElectrons.x[e],
          y: oldElectrons.y[e],
          vx: oldElectrons.vx[e],
          vy: oldElectrons.vy[e],
          bound: bState,
          siteA: -1,
          siteB: -1,
          dir: 0,
          slotOffset: 0,
        });
      }
    } else if (bState === ElectronBoundState.Bound) {
      const oldSlot = oldElectrons.slot[e];
      if (oldSlot >= 0) {
        const oldSpot = Math.floor(oldSlot / 2);
        if (oldSpot >= 0 && oldSpot < oldBonds.spotCount) {
          const nucA = oldBonds.spotA[oldSpot];
          const nucB = oldBonds.spotB[oldSpot];
          const siteA = nucA >= 0 ? oldNuclei.site[nucA] : -1;
          const siteB = nucB >= 0 ? oldNuclei.site[nucB] : -1;
          if (
            siteA >= 0 &&
            !patchSites.has(siteA) &&
            (siteB < 0 || !patchSites.has(siteB))
          ) {
            preservedElectrons.push({
              x: oldElectrons.x[e],
              y: oldElectrons.y[e],
              vx: oldElectrons.vx[e],
              vy: oldElectrons.vy[e],
              bound: ElectronBoundState.Bound,
              siteA,
              siteB,
              dir: oldBonds.spotDir[oldSpot],
              slotOffset: oldSlot % 2,
            });
          }
        }
      }
    }
  }

  // 3. Rebuild nuclei in row-major site order
  const neutralInit = !!(w.dampedWall ?? resolveWorldSettings(w).dampedWall);
  const T = w.surroundingsTemperature;
  const sigmaN = T > 0 ? Math.sqrt(T / w.nucleusMass) : 0;
  oldNuclei.count = 0;

  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const site = j * width + i;
      if (!patchSites.has(site)) {
        const ext = exteriorNucleusBySite.get(site);
        if (ext) {
          const idx = oldNuclei.add(
            i,
            j,
            ext.charge,
            ext.mass,
            width,
          );
          oldNuclei.x[idx] = ext.x;
          oldNuclei.y[idx] = ext.y;
          oldNuclei.vx[idx] = ext.vx;
          oldNuclei.vy[idx] = ext.vy;
          oldNuclei.siteX[idx] = ext.siteX;
          oldNuclei.siteY[idx] = ext.siteY;
          oldNuclei.contactShielded[idx] = ext.contactShielded;
        }
        continue;
      }

      const m = siteMaterial(scene, i, j);
      if (
        m === MaterialCode.Vacuum ||
        (m === MaterialCode.Switch && scene.switchOpen)
      ) {
        continue;
      }

      const mat = MATERIALS[m];
      if (!mat || !mat.hasNucleus) continue;

      let coreCharge: number;
      if (neutralInit) {
        if (isBonded(m)) {
          coreCharge = mat.bondSlots;
          const dopant = isDopantIon(scene, i, j, m);
          if (dopant && mat.valenceElectrons > mat.bondSlots) {
            coreCharge = mat.valenceElectrons;
          } else if (dopant && mat.valenceElectrons < mat.bondSlots) {
            coreCharge = hasHostSiliconNeighbor8(scene, i, j)
              ? mat.valenceElectrons
              : mat.bondSlots;
          }
        } else {
          coreCharge = mat.valenceElectrons;
        }
      } else {
        coreCharge = mat.coreCharge;
      }

      const siteX = i + 0.5;
      const siteY = j + 0.5;
      const idx = oldNuclei.add(i, j, coreCharge, w.nucleusMass, width);

      const vx = sigmaN > 0 ? rng.normal() * sigmaN : 0;
      const vy = sigmaN > 0 ? rng.normal() * sigmaN : 0;

      oldNuclei.x[idx] = siteX;
      oldNuclei.y[idx] = siteY;
      oldNuclei.vx[idx] = vx;
      oldNuclei.vy[idx] = vy;
    }
  }

  // 4. Rebuild siteToNucleus & BondTopology
  state.siteToNucleus.fill(-1);
  for (let k = 0; k < oldNuclei.count; k++) {
    state.siteToNucleus[oldNuclei.site[k]] = k;
  }

  const newBonds = buildBondTopology(scene, oldNuclei, w);
  newBonds.nucleusOfSite = state.siteToNucleus;
  state.bonds = newBonds;

  // Build spot lookup map for remapping exterior bound electrons
  const spotLookup = new Map<string, number>();
  for (let s = 0; s < newBonds.spotCount; s++) {
    const nA = newBonds.spotA[s];
    const nB = newBonds.spotB[s];
    const sA = nA >= 0 ? oldNuclei.site[nA] : -1;
    const sB = nB >= 0 ? oldNuclei.site[nB] : -1;
    const dir = newBonds.spotDir[s];
    spotLookup.set(`${sA}:${sB}:${dir}`, s);
  }

  // 5. Rebuild electrons: exterior first (in original sequence), then newly populated patchSites electrons
  oldElectrons.count = 0;
  newBonds.slotOccupant.fill(-1);

  for (const pe of preservedElectrons) {
    if (pe.bound === ElectronBoundState.Bound) {
      const newSpot = spotLookup.get(`${pe.siteA}:${pe.siteB}:${pe.dir}`);
      if (newSpot !== undefined) {
        const newSlot = 2 * newSpot + pe.slotOffset;
        const eIdx = oldElectrons.add(pe.x, pe.y, pe.vx, pe.vy);
        oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
        oldElectrons.slot[eIdx] = newSlot;
        newBonds.slotOccupant[newSlot] = eIdx;
      }
    } else {
      const eIdx = oldElectrons.add(pe.x, pe.y, pe.vx, pe.vy);
      oldElectrons.bound[eIdx] = pe.bound;
      oldElectrons.slot[eIdx] = -1;
    }
  }

  // 6. Populate bound and free electrons inside patchSites matching populate() in bonds.ts
  const sigmaE = T > 0 ? Math.sqrt(T / w.electronMass) : 0;
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };

  if (neutralInit) {
    const absorbedByAcceptor = new Uint8Array(width * height);
    for (const site of patchSites) {
      const i = site % width;
      const j = Math.floor(site / width);
      const m = siteMaterial(scene, i, j);
      const mat = MATERIALS[m];
      const k = state.siteToNucleus[site];
      if (
        k >= 0 &&
        mat &&
        isBonded(m) &&
        mat.valenceElectrons < mat.bondSlots &&
        isDopantIon(scene, i, j, m) &&
        oldNuclei.charge[k] === 0
      ) {
        const orthoDirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const;
        const diagDirs = [
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
        ] as const;
        let found = false;
        for (const [di, dj] of orthoDirs) {
          const ni = i + di;
          const nj = j + dj;
          const nSite = nj * width + ni;
          if (
            patchSites.has(nSite) &&
            isHostSilicon(scene, ni, nj) &&
            absorbedByAcceptor[nSite] === 0
          ) {
            absorbedByAcceptor[nSite] = 1;
            found = true;
            break;
          }
        }
        if (!found) {
          for (const [di, dj] of diagDirs) {
            const ni = i + di;
            const nj = j + dj;
            const nSite = nj * width + ni;
            if (
              patchSites.has(nSite) &&
              isHostSilicon(scene, ni, nj) &&
              absorbedByAcceptor[nSite] === 0
            ) {
              absorbedByAcceptor[nSite] = 1;
              found = true;
              break;
            }
          }
        }
      }
    }

    // Process bonded sites in patchSites
    for (let s = 0; s < newBonds.spotCount; s++) {
      const k = newBonds.spotA[s];
      if (k < 0) continue;
      const site = oldNuclei.site[k];
      if (!patchSites.has(site)) continue;
      const i = site % width;
      const j = Math.floor(site / width);
      const m = siteMaterial(scene, i, j);
      if (!isBonded(m)) continue;
      const mat = MATERIALS[m];
      const targetSlot = 2 * s;
      slotAnchor(newBonds, oldNuclei, targetSlot, anc);
      const [dux, duy] = sampleBoundOrbitalVel(
        rng,
        T,
        w.electronMass,
        w.c,
        newBonds.spotFreeingEnergy[s],
      );
      const [bvx, bvy] =
        T > 0 ? addProperVel2D(anc.vx, anc.vy, dux, duy, w.c) : [anc.vx, anc.vy];

      const dopant = isDopantIon(scene, i, j, m);
      if (mat.bindingEnergy >= 3.5 && !dopant) {
        const eIdx = oldElectrons.add(anc.x, anc.y, bvx, bvy);
        oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
        oldElectrons.slot[eIdx] = targetSlot;
        newBonds.slotOccupant[targetSlot] = eIdx;
      } else if (isHostSilicon(scene, i, j)) {
        if (absorbedByAcceptor[site] === 1) {
          newBonds.slotOccupant[targetSlot] = -1; // mobile hole
        } else {
          const eIdx = oldElectrons.add(anc.x, anc.y, bvx, bvy);
          oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
          oldElectrons.slot[eIdx] = targetSlot;
          newBonds.slotOccupant[targetSlot] = eIdx;
        }
      } else if (dopant && mat.valenceElectrons > mat.bondSlots) {
        const eIdx = oldElectrons.add(anc.x, anc.y, bvx, bvy);
        oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
        oldElectrons.slot[eIdx] = targetSlot;
        newBonds.slotOccupant[targetSlot] = eIdx;

        const extraFree = mat.valenceElectrons - mat.bondSlots;
        for (let l = 0; l < extraFree; l++) {
          const vx = rng.normal() * sigmaE;
          const vy = rng.normal() * sigmaE;
          oldElectrons.add(i + 0.5, j + 0.5, vx, vy);
        }
      } else if (dopant && mat.valenceElectrons < mat.bondSlots) {
        if (oldNuclei.charge[k] === 0) {
          const eIdx = oldElectrons.add(anc.x, anc.y, bvx, bvy);
          oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
          oldElectrons.slot[eIdx] = targetSlot;
          newBonds.slotOccupant[targetSlot] = eIdx;
        } else {
          newBonds.slotOccupant[targetSlot] = -1;
        }
      }
    }

    // Process non-bonded sites with nuclei inside patchSites
    for (const site of patchSites) {
      const i = site % width;
      const j = Math.floor(site / width);
      const m = siteMaterial(scene, i, j);
      if (isBonded(m) || (m === MaterialCode.Switch && scene.switchOpen)) continue;
      const mat = MATERIALS[m];
      if (mat && mat.hasNucleus && mat.valenceElectrons > 0) {
        for (let l = 0; l < mat.valenceElectrons; l++) {
          const posX = i + 0.5 + (rng.next() - 0.5) * 0.15;
          const posY = j + 0.5 + (rng.next() - 0.5) * 0.15;
          const vx = rng.normal() * sigmaE;
          const vy = rng.normal() * sigmaE;
          oldElectrons.add(posX, posY, vx, vy);
        }
      }
    }
  } else {
    for (const site of patchSites) {
      const i = site % width;
      const j = Math.floor(site / width);
      const m = siteMaterial(scene, i, j);
      if (!isBonded(m)) continue;
      const mat = MATERIALS[m];
      const k = state.siteToNucleus[site];
      if (k < 0) continue;

      const existingSpots: number[] = [];
      for (let dir = 0; dir < 4; dir++) {
        const sp = newBonds.spotsOfNucleus[k * 4 + dir];
        if (sp >= 0) existingSpots.push(sp);
      }

      let spotsToContribute: number[] = existingSpots;
      if (mat.valence < existingSpots.length) {
        spotsToContribute = existingSpots.slice(1);
      }

      let contributedCount = 0;
      for (const sp of spotsToContribute) {
        let targetSlot = -1;
        if (newBonds.slotOccupant[2 * sp] === -1) {
          targetSlot = 2 * sp;
        } else if (
          newBonds.spotCapacity[sp] === 2 &&
          newBonds.slotOccupant[2 * sp + 1] === -1
        ) {
          targetSlot = 2 * sp + 1;
        }
        if (targetSlot >= 0) {
          slotAnchor(newBonds, oldNuclei, targetSlot, anc);
          const eIdx = oldElectrons.add(anc.x, anc.y, anc.vx, anc.vy);
          oldElectrons.bound[eIdx] = ElectronBoundState.Bound;
          oldElectrons.slot[eIdx] = targetSlot;
          newBonds.slotOccupant[targetSlot] = eIdx;
          contributedCount++;
        }
      }

      const leftover = mat.valence - contributedCount;
      for (let l = 0; l < leftover; l++) {
        const vx = rng.normal() * sigmaE;
        const vy = rng.normal() * sigmaE;
        oldElectrons.add(i + 0.5, j + 0.5, vx, vy);
      }
    }

    for (const site of patchSites) {
      const i = site % width;
      const j = Math.floor(site / width);
      const m = siteMaterial(scene, i, j);
      if (isBonded(m) || (m === MaterialCode.Switch && scene.switchOpen)) continue;
      const mat = MATERIALS[m];
      if (mat && mat.hasNucleus && mat.valence > 0) {
        for (let l = 0; l < mat.valence; l++) {
          const vx = rng.normal() * sigmaE;
          const vy = rng.normal() * sigmaE;
          oldElectrons.add(i + 0.5, j + 0.5, vx, vy);
        }
      }
    }
  }

  // Re-deposit rho so grid charge density reflects the morphed state immediately
  state.grid.rho.fill(0);
  for (let k = 0; k < oldNuclei.count; k++) {
    depositCharge(
      state.grid,
      oldNuclei.x[k],
      oldNuclei.y[k],
      oldNuclei.charge[k],
    );
  }
  for (let e = 0; e < oldElectrons.count; e++) {
    if (oldElectrons.bound[e] === ElectronBoundState.Inactive) continue;
    depositCharge(state.grid, oldElectrons.x[e], oldElectrons.y[e], -1);
  }

  refreshElectrodes(state, false);

  const wSumAll = padOverlapWeights(scene, state.grid.dx, state.pump.electrodes);
  for (let idx = 0; idx < state.padRho.length; idx++) {
    if (wSumAll[idx] === 0) {
      state.padRho[idx] = 0;
    }
    state.grid.rho[idx] += state.padRho[idx];
  }

  if (neutralInit) {
    const conductionElectrodes = state.pump.electrodes.filter(
      (e) => !e.isInsulatedGate && e.sites.length > 0,
    );
    const conductionCount = conductionElectrodes.length;
    if (conductionCount > 0) {
      let touchedContact = false;
      for (const s of patchSites) {
        const prevM = oldMaterials[s];
        const nextM = scene.materials[s];
        if (
          prevM === MaterialCode.ContactPlus ||
          prevM === MaterialCode.ContactMinus ||
          nextM === MaterialCode.ContactPlus ||
          nextM === MaterialCode.ContactMinus
        ) {
          touchedContact = true;
          break;
        }
      }
      if (touchedContact) {
        let inactiveCount = 0;
        for (let e = 0; e < oldElectrons.count; e++) {
          if (oldElectrons.bound[e] === ElectronBoundState.Inactive) {
            inactiveCount++;
          }
        }
        const targetInactive = 128 * conductionCount;
        for (let r = inactiveCount; r < targetInactive; r++) {
          const elec = conductionElectrodes[Math.floor(r / 128) % conductionCount]!;
          const site = elec.sites[r % elec.sites.length]!;
          const eIdx = oldElectrons.add(site.i + 0.5, site.j + 0.5, 0, 0);
          oldElectrons.bound[eIdx] = ElectronBoundState.Inactive;
          oldElectrons.slot[eIdx] = -1;
        }
      }
    }
  }

  return { changedSites, patchSites };
}
