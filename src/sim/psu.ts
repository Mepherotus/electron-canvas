// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/psu.ts — Discovers contiguous power supply unit (PSU) electrode regions via flood-fill, evaluates terminal waveforms, and builds exact dual-cell CIC overlap weights and sponge-disjoint Thevenin bridge operators.
 * @scope Owns `MAX_ELECTRODES`, `MAX_BRANCHES`, `BoundaryEdge`, `DiscoveredElectrode`, `ElectrodeDiscoveryResult`, `BranchDescriptorInfo`, `ElectrodeDriveData`, `discoverElectrodes`, `syncElectrodesFromSourceVoltage`, `evaluateElectrodeVoltage`, `padOverlapWeights`, and `buildElectrodeDriveData`.
 * @anti-scope Must never mutate particle positions or field arrays directly; must never import UI, DOM, or WebGPU modules; must never discover more than 15 electrodes (`id` in `1..15`) to fit within fixed 16-slot GPU tables.
 * @invariants
 * - THE psu module SHALL assign 1-based contiguous IDs (`1..15`) via 4-connected flood-fill of `Contact`, `ContactPlus`, and `ContactMinus` sites.
 * - IF `scene.source.on === false`, THEN THE psu module SHALL return `0` from `evaluateElectrodeVoltage` regardless of configured DC or AC amplitudes.
 * - WHEN `evaluateElectrodeVoltage` is called with `sourceOn === true`, THE psu module SHALL return the instantaneous un-ramped DC or AC terminal potential `dcVoltage + acAmplitude * sin(2 * pi * frequency * time + phase)`.
 * - WHEN `padOverlapWeights` or `buildElectrodeDriveData` computes `w_pad` for an electrode, THE psu module SHALL evaluate the exact 4-quadrant dual-cell CIC overlap `0.25 * (q00 + q10 + q01 + q11)` without spatial insets so `sum(w_pad) * dx^2 == sites.length`, solve sponge-disjoint (with perimeter fallback) Float64 CG bridge basis fields `g_b`, and assemble zero-`rInt` step elastance `M_ab = (dt / eps0) * A_ab` plus CSR GPU tables.
 * - WHEN `solveBranchElliptic` solves a branch field, THE psu module SHALL preserve the exact `!grounded` zero-mean projection on `r` (before each residual check and at `(iter & 31) === 31`) and `z`, stop only at `maxR <= 1e-12` after recomputing the true residual `<= 1e-12`, and scatter compact free-node potentials back to grid indices `u[freeIdx[k]]`.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0011-mur-absorbing-boundary-conditions-with-perimeter-sponge.md
 */

import {
  type Scene,
  type ElectrodeConfig,
  MaterialCode,
  siteMaterial,
} from './scene.js';
import type { WorldSettings } from './world.js';

export const MAX_ELECTRODES = 16;
export const MAX_BRANCHES = 8;

export interface BoundaryEdge {
  i: number;
  j: number;
  nx: number;
  ny: number;
  nbrI: number;
  nbrJ: number;
}

export interface DiscoveredElectrode {
  config: ElectrodeConfig;
  sites: Array<{ i: number; j: number }>;
  boundaryEdges: BoundaryEdge[];
  centroid: { x: number; y: number };
  isPlusSeed: boolean;
  readonly isInsulatedGate: boolean;
}

export interface ElectrodeDiscoveryResult {
  electrodeIdOfSite: Int32Array;
  electrodes: DiscoveredElectrode[];
}

export function isConductionNeighbor(m: MaterialCode, switchOpen: boolean): boolean {
  if (
    m === MaterialCode.Metal ||
    m === MaterialCode.Silicon ||
    m === MaterialCode.Donor ||
    m === MaterialCode.Acceptor
  ) {
    return true;
  }
  if (m === MaterialCode.Switch && !switchOpen) {
    return true;
  }
  return false;
}

/**
 * Discovers contiguous PSU electrodes in the scene using 4-connected flood-fill.
 */
export function discoverElectrodes(scene: Scene): ElectrodeDiscoveryResult {
  const width = scene.width;
  const height = scene.height;
  const totalSites = width * height;
  const electrodeIdOfSite = new Int32Array(totalSites);
  const electrodes: DiscoveredElectrode[] = [];
  const visited = new Uint8Array(totalSites);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const idx = j * width + i;
      if (visited[idx]) continue;

      const m = siteMaterial(scene, i, j);
      if (m !== MaterialCode.ContactPlus && m !== MaterialCode.ContactMinus) {
        continue;
      }

      if (electrodes.length >= 15) {
        break;
      }

      const id = electrodes.length + 1;
      const isPlusSeed = m === MaterialCode.ContactPlus;
      const sites: Array<{ i: number; j: number }> = [];

      // 4-connected flood-fill of contiguous identical contact material
      const queue: number[] = [idx];
      visited[idx] = 1;

      let sumX = 0;
      let sumY = 0;

      while (queue.length > 0) {
        const curIdx = queue.shift()!;
        const curI = curIdx % width;
        const curJ = Math.floor(curIdx / width);

        sites.push({ i: curI, j: curJ });
        electrodeIdOfSite[curIdx] = id;
        sumX += curI + 0.5;
        sumY += curJ + 0.5;

        for (const [di, dj] of dirs) {
          const ni = curI + di;
          const nj = curJ + dj;
          if (ni >= 0 && ni < width && nj >= 0 && nj < height) {
            const nIdx = nj * width + ni;
            if (!visited[nIdx] && siteMaterial(scene, ni, nj) === m) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      sites.sort((a, b) => a.j - b.j || a.i - b.i);

      const centroid = {
        x: sumX / sites.length,
        y: sumY / sites.length,
      };

      // Detect boundary edges adjacent to conductors / semiconductors / closed switch,
      // and track conductor vs insulator neighbors for insulated gate identification
      const boundaryEdges: BoundaryEdge[] = [];
      let hasConductionNeighbor = false;
      let hasInsulatorNeighbor = false;

      for (const site of sites) {
        for (const [di, dj] of dirs) {
          const nbrI = site.i + di;
          const nbrJ = site.j + dj;
          if (nbrI >= 0 && nbrI < width && nbrJ >= 0 && nbrJ < height) {
            const nbrMat = siteMaterial(scene, nbrI, nbrJ);
            if (isConductionNeighbor(nbrMat, scene.switchOpen)) {
              hasConductionNeighbor = true;
              boundaryEdges.push({
                i: site.i,
                j: site.j,
                nx: di,
                ny: dj,
                nbrI,
                nbrJ,
              });
            } else if (nbrMat === MaterialCode.Insulator) {
              hasInsulatorNeighbor = true;
            }
          }
        }
      }

      const isInsulatedGate = !hasConductionNeighbor && hasInsulatorNeighbor;

      // If isolated (e.g. vacuum boundaries), record all outer perimeter edges in bounds
      if (boundaryEdges.length === 0) {
        for (const site of sites) {
          for (const [di, dj] of dirs) {
            const nbrI = site.i + di;
            const nbrJ = site.j + dj;
            if (nbrI >= 0 && nbrI < width && nbrJ >= 0 && nbrJ < height) {
              const nbrMat = siteMaterial(scene, nbrI, nbrJ);
              if (nbrMat !== m) {
                boundaryEdges.push({
                  i: site.i,
                  j: site.j,
                  nx: di,
                  ny: dj,
                  nbrI,
                  nbrJ,
                });
              }
            }
          }
        }
      }

      electrodes.push({
        config: {
          id,
          label: isInsulatedGate ? `Gate #${id}` : `PSU #${id}`,
          mode: 'dc',
          dcVoltage: 0,
          acAmplitude: 0,
          frequency: 0.15,
          phase: 0,
          workFunction: 0.08,
        },
        sites,
        boundaryEdges,
        centroid,
        isPlusSeed,
        isInsulatedGate,
      });
    }
  }

  // Identify conduction electrodes
  const conductionElectrodes = electrodes.filter((e) => !e.isInsulatedGate);
  const allConductionSameSeed =
    conductionElectrodes.length >= 2 &&
    (conductionElectrodes.every((e) => e.isPlusSeed) ||
      conductionElectrodes.every((e) => !e.isPlusSeed));

  if (allConductionSameSeed) {
    // Normalizing first to ContactPlus (6)
    conductionElectrodes[0].isPlusSeed = true;
    for (const site of conductionElectrodes[0].sites) {
      scene.materials[site.j * width + site.i] = MaterialCode.ContactPlus;
    }

    // Normalizing second to ContactMinus (7)
    conductionElectrodes[1].isPlusSeed = false;
    for (const site of conductionElectrodes[1].sites) {
      scene.materials[site.j * width + site.i] = MaterialCode.ContactMinus;
    }
  }

  // Assign or preserve electrode configurations
  for (let k = 0; k < electrodes.length; k++) {
    const e = electrodes[k];
    const id = k + 1;
    const existing = scene.electrodes?.find((cfg) => cfg.id === id);

    if (existing) {
      e.config = { ...existing };
    } else {
      e.config = {
        id,
        label: e.isInsulatedGate ? `Gate #${id}` : `PSU #${id}`,
        mode: 'dc',
        dcVoltage: (e.isPlusSeed
          ? +0.5 * scene.source.voltage
          : -0.5 * scene.source.voltage) || 0,
        acAmplitude: 0,
        frequency: 0.15,
        phase: 0,
        workFunction: 0.08,
      };
    }
  }

  scene.electrodes = electrodes.map((e) => e.config);
  return { electrodeIdOfSite, electrodes };
}

/**
 * Updates scene.electrodes when legacy scene.source.voltage is modified.
 */
export function syncElectrodesFromSourceVoltage(scene: Scene): void {
  const result = discoverElectrodes(scene);
  const conduction = result.electrodes.filter((e) => !e.isInsulatedGate);

  if (conduction.length > 0) {
    for (const e of conduction) {
      if (e.config.mode === 'dc') {
        e.config.dcVoltage = (e.isPlusSeed
          ? +0.5 * scene.source.voltage
          : -0.5 * scene.source.voltage) || 0;
      }
    }
  } else {
    for (const e of result.electrodes) {
      if (e.config.mode === 'dc') {
        e.config.dcVoltage = (e.isPlusSeed
          ? +0.5 * scene.source.voltage
          : -0.5 * scene.source.voltage) || 0;
      }
    }
  }

  scene.electrodes = result.electrodes.map((e) => e.config);
}

/**
 * Evaluates the instantaneous terminal voltage of an electrode at a given simulation time.
 */
export function evaluateElectrodeVoltage(
  cfg: ElectrodeConfig,
  time: number,
  sourceOn: boolean,
  isInsulatedGate = false,
): number {
  void isInsulatedGate;
  if (!sourceOn) {
    return 0;
  }
  return (
    cfg.dcVoltage +
    (cfg.mode === 'ac'
      ? cfg.acAmplitude * Math.sin(2 * Math.PI * cfg.frequency * time + cfg.phase)
      : 0)
  );
}

export interface BranchDescriptorInfo {
  plusPadIdx: number;
  minusPadIdx: number;
  grounded: boolean;
  edges: Array<{ edgeIdx: number; gVal: number }>;
  nodes: Array<{ rhoNodeIdx: number; negDivG: number }>;
  mInvRow: Float64Array;
  maxResidual: number;
  avoidedSponge: boolean;
}

export interface ElectrodeDriveData {
  padCount: number;
  branchCount: number;
  uniqueEdgeCount: number;
  uniqueNodeCount: number;
  wPadByElectrode: Float64Array[];
  wSumAll: Float64Array;
  psiByElectrode: Float64Array[];
  branches: BranchDescriptorInfo[];
  mMatrix: Float64Array;
  mInvMatrix: Float64Array;
  driveWords: Uint32Array<ArrayBuffer>;
  padMetaWords: Uint32Array<ArrayBuffer>;
  padNodesWords: Uint32Array<ArrayBuffer>;
}

function computeElectrodeOverlap(
  scene: Scene,
  dx: number,
  sites: ReadonlyArray<{ i: number; j: number }>,
): Float64Array {
  const width = scene.width;
  const height = scene.height;
  const nx = Math.round(width / dx);
  const ny = Math.round(height / dx);
  const stride = nx + 1;
  const nRho = stride * (ny + 1);
  const wPad = new Float64Array(nRho);
  if (sites.length === 0) return wPad;

  const siteSet = new Set<number>();
  for (const s of sites) {
    siteSet.add(s.j * width + s.i);
  }
  const inPadSubcell = (ix: number, iy: number): 0 | 1 => {
    if (ix < 0 || ix >= nx || iy < 0 || iy >= ny) return 0;
    const si = Math.floor((ix + 0.5) * dx);
    const sj = Math.floor((iy + 0.5) * dx);
    if (si < 0 || si >= width || sj < 0 || sj >= height) return 0;
    return siteSet.has(sj * width + si) ? 1 : 0;
  };

  for (let j = 0; j <= ny; j++) {
    const row = j * stride;
    for (let i = 0; i <= nx; i++) {
      const q00 = inPadSubcell(i - 1, j - 1);
      const q10 = inPadSubcell(i, j - 1);
      const q01 = inPadSubcell(i - 1, j);
      const q11 = inPadSubcell(i, j);
      const w = 0.25 * (q00 + q10 + q01 + q11);
      wPad[row + i] = w;
    }
  }
  return wPad;
}

export function padOverlapWeights(
  scene: Scene,
  dx: number,
  electrodes?: ReadonlyArray<DiscoveredElectrode>,
): Float64Array {
  const nx = Math.round(scene.width / dx);
  const ny = Math.round(scene.height / dx);
  const nRho = (nx + 1) * (ny + 1);
  const wSumAll = new Float64Array(nRho);
  const list = electrodes ?? discoverElectrodes(scene).electrodes;
  const padCount = Math.min(list.length, MAX_ELECTRODES);
  for (let p = 0; p < padCount; p++) {
    const wPad = computeElectrodeOverlap(scene, dx, list[p]!.sites);
    for (let idx = 0; idx < nRho; idx++) {
      wSumAll[idx] += wPad[idx]!;
    }
  }
  return wSumAll;
}

function buildBranchWeights(
  scene: Scene,
  nx: number,
  ny: number,
  dx: number,
  branchSites: ReadonlySet<number>,
  grounded: boolean,
  avoidSponge: boolean,
): { wx: Float64Array; wy: Float64Array } {
  const width = scene.width;
  const height = scene.height;
  const materials = scene.materials;
  const stride = nx + 1;
  const wx = new Float64Array(nx * (ny + 1));
  const wy = new Float64Array(stride * ny);

  const subcellAllowed = (ix: number, iy: number): boolean => {
    const si = Math.floor((ix + 0.5) * dx);
    const sj = Math.floor((iy + 0.5) * dx);
    if (si < 0 || si >= width || sj < 0 || sj >= height) return false;
    const site = sj * width + si;
    return materials[site] === MaterialCode.Vacuum || branchSites.has(site);
  };

  const spongeActive =
    !grounded && avoidSponge && scene.fieldBoundary !== 'conducting' && nx > 10 && ny > 10;

  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (spongeActive) {
        if (i < 4 || i > nx - 5 || j <= 4 || j >= ny - 4) {
          wx[j * nx + i] = 0.0;
          continue;
        }
      } else if (!grounded && (j === 0 || j === ny)) {
        wx[j * nx + i] = 0.0;
        continue;
      }
      let ok = true;
      if (j > 0 && !subcellAllowed(i, j - 1)) ok = false;
      if (ok && j < ny && !subcellAllowed(i, j)) ok = false;
      wx[j * nx + i] = ok ? 1.0 : 1e-4;
    }
  }

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i <= nx; i++) {
      if (spongeActive) {
        if (i <= 4 || i >= nx - 4 || j < 4 || j > ny - 5) {
          wy[j * stride + i] = 0.0;
          continue;
        }
      } else if (!grounded && (i === 0 || i === nx)) {
        wy[j * stride + i] = 0.0;
        continue;
      }
      let ok = true;
      if (i > 0 && !subcellAllowed(i - 1, j)) ok = false;
      if (ok && i < nx && !subcellAllowed(i, j)) ok = false;
      wy[j * stride + i] = ok ? 1.0 : 1e-4;
    }
  }

  return { wx, wy };
}

function solveBranchElliptic(
  nx: number,
  ny: number,
  dx: number,
  wx: Float64Array,
  wy: Float64Array,
  rhsDiv: Float64Array,
  grounded: boolean,
): { u: Float64Array; gx: Float64Array; gy: Float64Array; maxResidual: number } {
  const stride = nx + 1;
  const nRho = stride * (ny + 1);
  const invDx = 1.0 / dx;
  const invDx2 = invDx * invDx;

  const u = new Float64Array(nRho);
  const gx = new Float64Array(nx * (ny + 1));
  const gy = new Float64Array(stride * ny);
  const diag = new Float64Array(nRho);
  const freeMask = new Uint8Array(nRho);

  for (let j = 0; j <= ny; j++) {
    const row = j * stride;
    const isOuter = j === 0 || j === ny;
    for (let i = 0; i <= nx; i++) {
      const idx = row + i;
      if (grounded && (isOuter || i === 0 || i === nx)) {
        continue;
      }
      let d = 0.0;
      if (i < nx) d += wx[j * nx + i]! * invDx2;
      if (i > 0) d += wx[j * nx + (i - 1)]! * invDx2;
      if (j < ny) d += wy[row + i]! * invDx2;
      if (j > 0) d += wy[(j - 1) * stride + i]! * invDx2;
      diag[idx] = d;
      if (d > 0) freeMask[idx] = 1;
    }
  }

  if (!grounded) {
    let strandedMax = 0.0;
    for (let idx = 0; idx < nRho; idx++) {
      if (!freeMask[idx]) {
        const absRhs = Math.abs(rhsDiv[idx]!);
        if (absRhs > strandedMax) strandedMax = absRhs;
      }
    }
    if (strandedMax > 1e-10) {
      return { u, gx, gy, maxResidual: strandedMax };
    }
  }

  let nFree = 0;
  for (let idx = 0; idx < nRho; idx++) {
    if (freeMask[idx]) nFree++;
  }
  const freeIdx = new Int32Array(nFree);
  const flatToFree = new Int32Array(nRho);
  flatToFree.fill(nFree);
  let freeCount = 0;
  for (let idx = 0; idx < nRho; idx++) {
    if (freeMask[idx]) {
      freeIdx[freeCount] = idx;
      flatToFree[idx] = freeCount;
      freeCount++;
    }
  }

  const pad = nFree + 1;
  const uF = new Float64Array(pad);
  const r = new Float64Array(pad);
  const z = new Float64Array(pad);
  const p = new Float64Array(pad);
  const ap = new Float64Array(pad);
  const rhsF = new Float64Array(nFree);
  const freeDiag = new Float64Array(nFree);
  const wE = new Float64Array(nFree);
  const wW = new Float64Array(nFree);
  const wN = new Float64Array(nFree);
  const wS = new Float64Array(nFree);
  const nE = new Int32Array(nFree);
  const nW = new Int32Array(nFree);
  const nN = new Int32Array(nFree);
  const nS = new Int32Array(nFree);
  for (let k = 0; k < nFree; k++) {
    const idx = freeIdx[k]!;
    const j = Math.floor(idx / stride);
    const i = idx - j * stride;
    rhsF[k] = rhsDiv[idx]!;
    freeDiag[k] = diag[idx]!;
    if (i < nx) {
      wE[k] = wx[j * nx + i]!;
      nE[k] = flatToFree[idx + 1]!;
    } else {
      nE[k] = nFree;
    }
    if (i > 0) {
      wW[k] = wx[j * nx + (i - 1)]!;
      nW[k] = flatToFree[idx - 1]!;
    } else {
      nW[k] = nFree;
    }
    if (j < ny) {
      wN[k] = wy[j * stride + i]!;
      nN[k] = flatToFree[idx + stride]!;
    } else {
      nN[k] = nFree;
    }
    if (j > 0) {
      wS[k] = wy[(j - 1) * stride + i]!;
      nS[k] = flatToFree[idx - stride]!;
    } else {
      nS[k] = nFree;
    }
  }

  const applyA = (vec: Float64Array, out: Float64Array): void => {
    for (let k = 0; k < nFree; k++) {
      const v = vec[k]!;
      out[k] =
        (wE[k]! * (v - vec[nE[k]!]!) +
          wW[k]! * (v - vec[nW[k]!]!) +
          wN[k]! * (v - vec[nN[k]!]!) +
          wS[k]! * (v - vec[nS[k]!]!)) *
        invDx2;
    }
  };

  const projectZeroMean = (vec: Float64Array): void => {
    let sum = 0.0;
    for (let k = 0; k < nFree; k++) {
      sum += vec[k]!;
    }
    if (nFree > 0) {
      const mean = sum / nFree;
      for (let k = 0; k < nFree; k++) {
        vec[k] = vec[k]! - mean;
      }
    }
  };

  for (let k = 0; k < nFree; k++) {
    r[k] = rhsF[k]!;
  }
  if (!grounded) projectZeroMean(r);

  let rz = 0.0;
  for (let k = 0; k < nFree; k++) {
    z[k] = r[k]! / freeDiag[k]!;
  }
  if (!grounded) projectZeroMean(z);
  for (let k = 0; k < nFree; k++) {
    p[k] = z[k]!;
    rz += r[k]! * z[k]!;
  }

  let maxR = 0.0;
  for (let k = 0; k < nFree; k++) {
    const a = Math.abs(r[k]!);
    if (a > maxR) maxR = a;
  }

  const maxIter = Math.max(4000, 4 * nRho);
  for (let iter = 0; iter < maxIter; iter++) {
    if (maxR <= 1e-12) {
      applyA(uF, ap);
      let trueMax = 0.0;
      for (let k = 0; k < nFree; k++) {
        const rv = rhsF[k]! - ap[k]!;
        r[k] = rv;
        const a = Math.abs(rv);
        if (a > trueMax) trueMax = a;
      }
      if (trueMax <= 1e-12) break;
      if (!grounded) projectZeroMean(r);
      rz = 0.0;
      for (let k = 0; k < nFree; k++) {
        z[k] = r[k]! / freeDiag[k]!;
      }
      if (!grounded) projectZeroMean(z);
      for (let k = 0; k < nFree; k++) {
        p[k] = z[k]!;
        rz += r[k]! * z[k]!;
      }
    }

    let pAp = 0.0;
    for (let k = 0; k < nFree; k++) {
      const v = p[k]!;
      const av =
        (wE[k]! * (v - p[nE[k]!]!) +
          wW[k]! * (v - p[nW[k]!]!) +
          wN[k]! * (v - p[nN[k]!]!) +
          wS[k]! * (v - p[nS[k]!]!)) *
        invDx2;
      ap[k] = av;
      pAp += v * av;
    }
    if (pAp <= 1e-30) break;
    const alpha = rz / pAp;
    const projectNow = !grounded && (iter & 31) === 31;
    let maxRNext = 0.0;
    if (projectNow) {
      for (let k = 0; k < nFree; k++) {
        uF[k] = uF[k]! + alpha * p[k]!;
        r[k] = r[k]! - alpha * ap[k]!;
      }
      projectZeroMean(r);
      for (let k = 0; k < nFree; k++) {
        const rk = r[k]!;
        const a = Math.abs(rk);
        if (a > maxRNext) maxRNext = a;
        z[k] = rk / freeDiag[k]!;
      }
    } else {
      for (let k = 0; k < nFree; k++) {
        uF[k] = uF[k]! + alpha * p[k]!;
        const rv = r[k]! - alpha * ap[k]!;
        r[k] = rv;
        const a = Math.abs(rv);
        if (a > maxRNext) maxRNext = a;
        z[k] = rv / freeDiag[k]!;
      }
    }
    if (!grounded) projectZeroMean(z);
    let rzNew = 0.0;
    for (let k = 0; k < nFree; k++) {
      rzNew += r[k]! * z[k]!;
    }
    if (rzNew <= 1e-30) break;
    const beta = rzNew / rz;
    for (let k = 0; k < nFree; k++) {
      p[k] = z[k]! + beta * p[k]!;
    }
    rz = rzNew;
    maxR = maxRNext;
  }

  for (let k = 0; k < nFree; k++) {
    u[freeIdx[k]!] = uF[k]!;
  }

  for (let j = 0; j <= ny; j++) {
    const row = j * stride;
    for (let i = 0; i < nx; i++) {
      gx[j * nx + i] = -wx[j * nx + i]! * (u[row + i + 1]! - u[row + i]!) * invDx;
    }
  }
  for (let j = 0; j < ny; j++) {
    const row = j * stride;
    for (let i = 0; i <= nx; i++) {
      gy[row + i] = -wy[row + i]! * (u[row + stride + i]! - u[row + i]!) * invDx;
    }
  }

  let maxResidual = 0.0;
  const jMin = grounded ? 1 : 0;
  const jMax = grounded ? ny - 1 : ny;
  const iMin = grounded ? 1 : 0;
  const iMax = grounded ? nx - 1 : nx;
  for (let j = jMin; j <= jMax; j++) {
    const row = j * stride;
    for (let i = iMin; i <= iMax; i++) {
      const idx = row + i;
      const gxEast = i < nx ? gx[j * nx + i]! : 0.0;
      const gxWest = i > 0 ? gx[j * nx + (i - 1)]! : 0.0;
      const gyNorth = j < ny ? gy[row + i]! : 0.0;
      const gySouth = j > 0 ? gy[(j - 1) * stride + i]! : 0.0;
      const divG = ((gxEast - gxWest) + (gyNorth - gySouth)) * invDx;
      const res = Math.abs(divG - rhsDiv[idx]!);
      if (res > maxResidual) maxResidual = res;
    }
  }

  return { u, gx, gy, maxResidual };
}

function solveGaussJordan(mat: Float64Array, n: number, diagGuard: number): Float64Array | null {
  const cols = 2 * n;
  const aug = new Float64Array(n * cols);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      aug[r * cols + c] = mat[r * n + c]! + (r === c ? diagGuard : 0.0);
    }
    aug[r * cols + n + r] = 1.0;
  }

  for (let col = 0; col < n; col++) {
    let piv = col;
    let maxAbs = Math.abs(aug[col * cols + col]!);
    for (let r = col + 1; r < n; r++) {
      const a = Math.abs(aug[r * cols + col]!);
      if (a > maxAbs) {
        maxAbs = a;
        piv = r;
      }
    }
    if (maxAbs < 1e-12 && diagGuard === 0.0) {
      return null;
    }
    if (piv !== col) {
      for (let c = 0; c < cols; c++) {
        const tmp = aug[col * cols + c]!;
        aug[col * cols + c] = aug[piv * cols + c]!;
        aug[piv * cols + c] = tmp;
      }
    }
    const pivVal = aug[col * cols + col]!;
    const invPiv = Math.abs(pivVal) > 0 ? 1.0 / pivVal : 0.0;
    for (let c = 0; c < cols; c++) {
      aug[col * cols + c] *= invPiv;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r * cols + col]!;
      if (factor === 0.0) continue;
      for (let c = 0; c < cols; c++) {
        aug[r * cols + c] -= factor * aug[col * cols + c]!;
      }
    }
  }

  const inv = new Float64Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      inv[r * n + c] = aug[r * cols + n + c]!;
    }
  }
  for (let r = 0; r < n; r++) {
    for (let c = r + 1; c < n; c++) {
      const avg = 0.5 * (inv[r * n + c]! + inv[c * n + r]!);
      inv[r * n + c] = avg;
      inv[c * n + r] = avg;
    }
  }
  return inv;
}

function invertSymmetricSmall(mat: Float64Array, n: number): Float64Array {
  if (n <= 0) return new Float64Array(0);
  return solveGaussJordan(mat, n, 0.0) ?? solveGaussJordan(mat, n, 1e-12)!;
}

export function buildElectrodeDriveData(
  scene: Scene,
  world: Pick<WorldSettings, 'dx' | 'dt' | 'epsilon0'>,
  electrodes?: ReadonlyArray<DiscoveredElectrode>,
): ElectrodeDriveData {
  const width = scene.width;
  const height = scene.height;
  const dx = world.dx;
  const dt = world.dt;
  const eps0 = world.epsilon0;
  const dx2 = dx * dx;
  const invDx = 1.0 / dx;
  const nx = Math.round(width / dx);
  const ny = Math.round(height / dx);
  const stride = nx + 1;
  const nEx = nx * (ny + 1);
  const nEy = stride * ny;
  const nRho = stride * (ny + 1);
  const totalSites = width * height;

  const list = electrodes ?? discoverElectrodes(scene).electrodes;
  const padCount = Math.min(list.length, MAX_ELECTRODES);

  const wPadByElectrode: Float64Array[] = [];
  const psiByElectrode: Float64Array[] = [];
  const wSumAll = new Float64Array(nRho);

  for (let p = 0; p < padCount; p++) {
    const wPad = computeElectrodeOverlap(scene, dx, list[p]!.sites);
    wPadByElectrode.push(wPad);
    let area = 0.0;
    for (let idx = 0; idx < nRho; idx++) {
      wSumAll[idx] += wPad[idx]!;
    }
    const isCornerVertex = (idx: number): boolean =>
      padCount >= 2 &&
      (idx === 0 ||
        idx === nx ||
        idx === ny * stride ||
        idx === ny * stride + nx);
    for (let idx = 0; idx < nRho; idx++) {
      if (isCornerVertex(idx)) continue;
      area += wPad[idx]! * dx2;
    }
    const psi = new Float64Array(nRho);
    const invArea = area > 0 ? 1.0 / area : 0.0;
    for (let idx = 0; idx < nRho; idx++) {
      psi[idx] = isCornerVertex(idx) ? 0.0 : wPad[idx]! * invArea;
    }
    psiByElectrode.push(psi);
  }

  // Pair electrodes into up to MAX_BRANCHES independent branches
  const branchSpecs: Array<{ plusPadIdx: number; minusPadIdx: number; grounded: boolean }> = [];
  if (padCount === 1) {
    branchSpecs.push({ plusPadIdx: 0, minusPadIdx: -1, grounded: true });
  } else if (padCount >= 2) {
    const plusPads: number[] = [];
    const minusPads: number[] = [];
    for (let p = 0; p < padCount; p++) {
      const e = list[p]!;
      if (e.isInsulatedGate) continue;
      if (e.isPlusSeed) plusPads.push(p);
      else minusPads.push(p);
    }
    const paired = new Uint8Array(padCount);
    const pairCount = Math.min(plusPads.length, minusPads.length);
    for (let k = 0; k < pairCount && branchSpecs.length < MAX_BRANCHES; k++) {
      const pIdx = plusPads[k]!;
      const mIdx = minusPads[k]!;
      branchSpecs.push({ plusPadIdx: pIdx, minusPadIdx: mIdx, grounded: false });
      paired[pIdx] = 1;
      paired[mIdx] = 1;
    }
    const refIdx = minusPads[0] ?? plusPads[0] ?? 0;
    paired[refIdx] = 1;
    for (let p = 0; p < padCount && branchSpecs.length < MAX_BRANCHES; p++) {
      if (paired[p]) continue;
      branchSpecs.push({ plusPadIdx: p, minusPadIdx: refIdx, grounded: false });
      paired[p] = 1;
    }
  }

  const branchCount = branchSpecs.length;
  const branches: BranchDescriptorInfo[] = [];
  const gDenseByBranch: Float64Array[] = [];

  for (let b = 0; b < branchCount; b++) {
    const spec = branchSpecs[b]!;
    const rhsDiv = new Float64Array(nRho);
    const psiPlus = psiByElectrode[spec.plusPadIdx]!;
    if (spec.grounded) {
      for (let idx = 0; idx < nRho; idx++) {
        rhsDiv[idx] = -psiPlus[idx]!;
      }
    } else {
      const psiMinus = psiByElectrode[spec.minusPadIdx]!;
      for (let idx = 0; idx < nRho; idx++) {
        rhsDiv[idx] = -psiPlus[idx]! + psiMinus[idx]!;
      }
    }

    const branchSites = new Set<number>();
    for (const s of list[spec.plusPadIdx]!.sites) {
      branchSites.add(s.j * width + s.i);
    }
    if (!spec.grounded && spec.minusPadIdx >= 0) {
      for (const s of list[spec.minusPadIdx]!.sites) {
        branchSites.add(s.j * width + s.i);
      }
    }

    let avoidedSponge =
      !spec.grounded && scene.fieldBoundary !== 'conducting' && nx > 10 && ny > 10;
    let weights = buildBranchWeights(
      scene,
      nx,
      ny,
      dx,
      branchSites,
      spec.grounded,
      avoidedSponge,
    );
    let sol = solveBranchElliptic(
      nx,
      ny,
      dx,
      weights.wx,
      weights.wy,
      rhsDiv,
      spec.grounded,
    );
    if (avoidedSponge && sol.maxResidual > 1e-10) {
      avoidedSponge = false;
      weights = buildBranchWeights(scene, nx, ny, dx, branchSites, spec.grounded, false);
      sol = solveBranchElliptic(nx, ny, dx, weights.wx, weights.wy, rhsDiv, spec.grounded);
    }

    const edges: Array<{ edgeIdx: number; gVal: number }> = [];
    const gxF32 = new Float32Array(nEx);
    const gyF32 = new Float32Array(nEy);
    const gDense = new Float64Array(nEx + nEy);

    for (let idx = 0; idx < nEx; idx++) {
      const g = sol.gx[idx]!;
      if (Math.abs(g) <= 1e-13) continue;
      const gVal = Math.fround(g);
      if (gVal === 0) continue;
      gxF32[idx] = gVal;
      gDense[idx] = gVal;
      edges.push({ edgeIdx: idx, gVal });
    }
    for (let idx = 0; idx < nEy; idx++) {
      const g = sol.gy[idx]!;
      if (Math.abs(g) <= 1e-13) continue;
      const gVal = Math.fround(g);
      if (gVal === 0) continue;
      gyF32[idx] = gVal;
      gDense[nEx + idx] = gVal;
      edges.push({ edgeIdx: nEx + idx, gVal });
    }
    gDenseByBranch.push(gDense);

    const nodes: Array<{ rhoNodeIdx: number; negDivG: number }> = [];
    const jMin = spec.grounded ? 1 : 0;
    const jMax = spec.grounded ? ny - 1 : ny;
    const iMin = spec.grounded ? 1 : 0;
    const iMax = spec.grounded ? nx - 1 : nx;
    for (let j = jMin; j <= jMax; j++) {
      const row = j * stride;
      for (let i = iMin; i <= iMax; i++) {
        const idx = row + i;
        const gxEast = i < nx ? gxF32[j * nx + i]! : 0.0;
        const gxWest = i > 0 ? gxF32[j * nx + (i - 1)]! : 0.0;
        const gyNorth = j < ny ? gyF32[row + i]! : 0.0;
        const gySouth = j > 0 ? gyF32[(j - 1) * stride + i]! : 0.0;
        const negDiv = -(((gxEast - gxWest) + (gyNorth - gySouth)) * invDx);
        if (Math.abs(negDiv) <= 1e-13) continue;
        const negDivG = Math.fround(negDiv);
        if (negDivG === 0) continue;
        nodes.push({ rhoNodeIdx: idx, negDivG });
      }
    }

    branches.push({
      plusPadIdx: spec.plusPadIdx,
      minusPadIdx: spec.minusPadIdx,
      grounded: spec.grounded,
      edges,
      nodes,
      mInvRow: new Float64Array(MAX_BRANCHES),
      maxResidual: sol.maxResidual,
      avoidedSponge,
    });
  }

  // Build M_ab = stepElastance * A_ab with R_int = 0
  const stepElastance = eps0 > 0 ? dt / eps0 : 0.0;
  const mMatrix = new Float64Array(branchCount * branchCount);
  for (let a = 0; a < branchCount; a++) {
    const edgesA = branches[a]!.edges;
    for (let b = a; b < branchCount; b++) {
      const denseB = gDenseByBranch[b]!;
      let dot = 0.0;
      for (let m = 0; m < edgesA.length; m++) {
        const term = edgesA[m]!;
        dot += term.gVal * denseB[term.edgeIdx]!;
      }
      const val = stepElastance * (dot * dx2);
      mMatrix[a * branchCount + b] = val;
      mMatrix[b * branchCount + a] = val;
    }
  }
  const mInvMatrix = invertSymmetricSmall(mMatrix, branchCount);
  for (let a = 0; a < branchCount; a++) {
    const row = branches[a]!.mInvRow;
    for (let b = 0; b < branchCount; b++) {
      row[b] = mInvMatrix[a * branchCount + b]!;
    }
  }

  // Assemble CSR tables for unique edges and unique nodes
  const edgeTermsMap = new Map<number, Array<{ branchIdx: number; gVal: number }>>();
  let totalBranchEdges = 0;
  for (let b = 0; b < branchCount; b++) {
    const bEdges = branches[b]!.edges;
    totalBranchEdges += bEdges.length;
    for (let m = 0; m < bEdges.length; m++) {
      const { edgeIdx, gVal } = bEdges[m]!;
      let arr = edgeTermsMap.get(edgeIdx);
      if (!arr) {
        arr = [];
        edgeTermsMap.set(edgeIdx, arr);
      }
      arr.push({ branchIdx: b, gVal });
    }
  }
  const uniqueEdgesSorted = Array.from(edgeTermsMap.keys()).sort((a, b) => a - b);
  const uniqueEdgeCount = uniqueEdgesSorted.length;
  let totalUniqueEdgeTerms = 0;
  for (const edgeIdx of uniqueEdgesSorted) {
    totalUniqueEdgeTerms += edgeTermsMap.get(edgeIdx)!.length;
  }

  const nodeTermsMap = new Map<number, Array<{ branchIdx: number; negDivG: number }>>();
  for (let b = 0; b < branchCount; b++) {
    const bNodes = branches[b]!.nodes;
    for (let m = 0; m < bNodes.length; m++) {
      const { rhoNodeIdx, negDivG } = bNodes[m]!;
      let arr = nodeTermsMap.get(rhoNodeIdx);
      if (!arr) {
        arr = [];
        nodeTermsMap.set(rhoNodeIdx, arr);
      }
      arr.push({ branchIdx: b, negDivG });
    }
  }
  const uniqueNodesSorted = Array.from(nodeTermsMap.keys()).sort((a, b) => a - b);
  const uniqueNodeCount = uniqueNodesSorted.length;
  let totalUniqueNodeTerms = 0;
  for (const rhoNodeIdx of uniqueNodesSorted) {
    totalUniqueNodeTerms += nodeTermsMap.get(rhoNodeIdx)!.length;
  }

  // Pack electrodeDrive words
  const branchEdgeOffset = 8 + MAX_ELECTRODES * 8 + MAX_BRANCHES * 16; // 264
  const uniqueEdgeDescOffset = branchEdgeOffset + 2 * totalBranchEdges;
  const uniqueEdgeTermOffset = uniqueEdgeDescOffset + 3 * uniqueEdgeCount;
  const uniqueNodeDescOffset = uniqueEdgeTermOffset + 2 * totalUniqueEdgeTerms;
  const uniqueNodeTermOffset = uniqueNodeDescOffset + 3 * uniqueNodeCount;
  const totalDriveWords = uniqueNodeTermOffset + 2 * totalUniqueNodeTerms;

  const driveWords = new Uint32Array(totalDriveWords);
  const driveDV = new DataView(driveWords.buffer, driveWords.byteOffset, driveWords.byteLength);

  driveWords[0] = padCount;
  driveWords[1] = branchCount;
  driveWords[2] = branchEdgeOffset;
  driveWords[3] = uniqueEdgeCount;
  driveWords[4] = uniqueEdgeDescOffset;
  driveWords[5] = uniqueEdgeTermOffset;
  driveWords[6] = uniqueNodeCount;
  driveWords[7] = uniqueNodeDescOffset;

  for (let p = 0; p < MAX_ELECTRODES; p++) {
    const base = 8 + p * 8;
    if (p >= padCount) continue;
    const e = list[p]!;
    const cfg = e.config;
    const modeCode = cfg.mode === 'ac' ? 1 : 0;
    const flags =
      1 | (e.isInsulatedGate ? 2 : 0) | (e.isPlusSeed ? 4 : 0);
    driveWords[base + 0] = modeCode;
    driveWords[base + 1] = flags;
    driveDV.setFloat32((base + 2) * 4, cfg.dcVoltage, true);
    driveDV.setFloat32((base + 3) * 4, cfg.acAmplitude, true);
    driveDV.setFloat32((base + 4) * 4, cfg.frequency, true);
    driveDV.setFloat32((base + 5) * 4, cfg.phase, true);
  }

  let runningBranchEdge = 0;
  for (let b = 0; b < MAX_BRANCHES; b++) {
    const base = 136 + b * 16;
    if (b >= branchCount) {
      driveDV.setInt32((base + 0) * 4, -1, true);
      driveDV.setInt32((base + 1) * 4, -1, true);
      continue;
    }
    const br = branches[b]!;
    driveDV.setInt32((base + 0) * 4, br.plusPadIdx, true);
    driveDV.setInt32((base + 1) * 4, br.minusPadIdx, true);
    driveWords[base + 2] = runningBranchEdge;
    driveWords[base + 3] = br.edges.length;
    driveWords[base + 4] = br.grounded ? 1 : 0;
    for (let c = 0; c < MAX_BRANCHES; c++) {
      driveDV.setFloat32((base + 8 + c) * 4, br.mInvRow[c]!, true);
    }
    for (let m = 0; m < br.edges.length; m++) {
      const pairWord = branchEdgeOffset + 2 * (runningBranchEdge + m);
      driveWords[pairWord + 0] = br.edges[m]!.edgeIdx;
      driveDV.setFloat32((pairWord + 1) * 4, br.edges[m]!.gVal, true);
    }
    runningBranchEdge += br.edges.length;
  }

  let runningEdgeTerm = 0;
  for (let u = 0; u < uniqueEdgeCount; u++) {
    const edgeIdx = uniqueEdgesSorted[u]!;
    const terms = edgeTermsMap.get(edgeIdx)!;
    const descWord = uniqueEdgeDescOffset + 3 * u;
    driveWords[descWord + 0] = edgeIdx;
    driveWords[descWord + 1] = runningEdgeTerm;
    driveWords[descWord + 2] = terms.length;
    for (let k = 0; k < terms.length; k++) {
      const termWord = uniqueEdgeTermOffset + 2 * (runningEdgeTerm + k);
      driveWords[termWord + 0] = terms[k]!.branchIdx;
      driveDV.setFloat32((termWord + 1) * 4, terms[k]!.gVal, true);
    }
    runningEdgeTerm += terms.length;
  }

  let runningNodeTerm = 0;
  for (let u = 0; u < uniqueNodeCount; u++) {
    const rhoNodeIdx = uniqueNodesSorted[u]!;
    const terms = nodeTermsMap.get(rhoNodeIdx)!;
    const descWord = uniqueNodeDescOffset + 3 * u;
    driveWords[descWord + 0] = rhoNodeIdx;
    driveWords[descWord + 1] = runningNodeTerm;
    driveWords[descWord + 2] = terms.length;
    for (let k = 0; k < terms.length; k++) {
      const termWord = uniqueNodeTermOffset + 2 * (runningNodeTerm + k);
      driveWords[termWord + 0] = terms[k]!.branchIdx;
      driveDV.setFloat32((termWord + 1) * 4, terms[k]!.negDivG, true);
    }
    runningNodeTerm += terms.length;
  }

  // Pack padMeta and padNodes
  const padMetaWords = new Uint32Array(4 + MAX_ELECTRODES * 8);
  padMetaWords[0] = padCount;
  padMetaWords[1] = width;
  padMetaWords[2] = height;
  padMetaWords[3] = 0;

  const padNodeLists: Array<Array<{ rhoNodeIdx: number; wFixed: number }>> = [];
  let totalPadNodesPairs = 0;
  let totalPadSiteWords = 0;
  for (let p = 0; p < padCount; p++) {
    const wPad = wPadByElectrode[p]!;
    const pNodes: Array<{ rhoNodeIdx: number; wFixed: number }> = [];
    for (let c = 0; c < nRho; c++) {
      const wf = Math.min(4, Math.max(0, Math.round(wPad[c]! * 4)));
      if (wf > 0) {
        pNodes.push({ rhoNodeIdx: c, wFixed: wf });
      }
    }
    padNodeLists.push(pNodes);
    totalPadNodesPairs += pNodes.length;
    totalPadSiteWords += list[p]!.sites.length;
  }

  const section0bOffset = totalSites;
  const section1Offset = section0bOffset + 2 * nRho;
  const section2Offset = section1Offset + 2 * totalPadNodesPairs;
  const padNodesWords = new Uint32Array(section2Offset + totalPadSiteWords);
  padNodesWords.fill(0xffffffff, 0, totalSites);

  for (let p = 0; p < padCount; p++) {
    const e = list[p]!;
    if (e.isInsulatedGate) continue;
    for (const s of e.sites) {
      padNodesWords[s.j * width + s.i] = p;
    }
  }

  for (let c = 0; c < nRho; c++) {
    let lo = 0;
    let hi = 0;
    for (let p = 0; p < padCount; p++) {
      const wf = Math.min(4, Math.max(0, Math.round(wPadByElectrode[p]![c]! * 4)));
      if (wf === 0) continue;
      if (p < 8) {
        lo = (lo | ((wf & 0xf) << (p * 4))) >>> 0;
      } else {
        hi = (hi | ((wf & 0xf) << ((p - 8) * 4))) >>> 0;
      }
    }
    padNodesWords[section0bOffset + 2 * c + 0] = lo;
    padNodesWords[section0bOffset + 2 * c + 1] = hi;
  }

  let curNodeWord = section1Offset;
  let curSiteWord = section2Offset;
  for (let p = 0; p < padCount; p++) {
    const e = list[p]!;
    const pNodes = padNodeLists[p]!;
    const metaBase = 4 + p * 8;
    const conductionActive = !e.isInsulatedGate && e.sites.length > 0 ? 1 : 0;
    padMetaWords[metaBase + 0] = conductionActive | (e.isInsulatedGate ? 2 : 0);
    padMetaWords[metaBase + 1] = e.config.id;
    padMetaWords[metaBase + 2] = curNodeWord;
    padMetaWords[metaBase + 3] = pNodes.length;
    padMetaWords[metaBase + 4] = curSiteWord;
    padMetaWords[metaBase + 5] = e.sites.length;

    for (let m = 0; m < pNodes.length; m++) {
      padNodesWords[curNodeWord + 2 * m + 0] = pNodes[m]!.rhoNodeIdx;
      padNodesWords[curNodeWord + 2 * m + 1] = pNodes[m]!.wFixed;
    }
    curNodeWord += 2 * pNodes.length;

    for (let s = 0; s < e.sites.length; s++) {
      const site = e.sites[s]!;
      padNodesWords[curSiteWord + s] = ((site.i & 0xffff) | ((site.j & 0xffff) << 16)) >>> 0;
    }
    curSiteWord += e.sites.length;
  }

  return {
    padCount,
    branchCount,
    uniqueEdgeCount,
    uniqueNodeCount,
    wPadByElectrode,
    wSumAll,
    psiByElectrode,
    branches,
    mMatrix,
    mInvMatrix,
    driveWords,
    padMetaWords,
    padNodesWords,
  };
}
