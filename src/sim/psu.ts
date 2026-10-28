/**
 * @module src/sim/psu.ts — Discovers contiguous power supply unit (PSU) electrode regions via flood-fill, detects conduction boundary edges, and evaluates instantaneous DC/AC terminal waveforms.
 * @scope Owns `BoundaryEdge`, `DiscoveredElectrode`, `ElectrodeDiscoveryResult`, `discoverElectrodes`, `syncElectrodesFromSourceVoltage`, `evaluateElectrodeVoltage`, `contactBoundaryEdges`, and `markLeadReachable`.
 * @anti-scope Must never mutate particle positions or field arrays directly; must never import UI, DOM, or WebGPU modules; must never discover more than 15 electrodes (`id` in `1..15`) to fit within fixed GPU uniform arrays.
 * @invariants
 * - THE psu module SHALL assign 1-based contiguous IDs (`1..15`) via 4-connected flood-fill of `Contact`, `ContactPlus`, and `ContactMinus` sites.
 * - IF `scene.source.on === false`, THEN THE psu module SHALL return `0` from `evaluateElectrodeVoltage` regardless of configured DC or AC amplitudes.
 * - WHEN `evaluateElectrodeVoltage` is called with `sourceOn === true`, THE psu module SHALL apply soft startup ramp `min(1.0, 0.35 + 0.65 * (time / 1.5))` to prevent turn-on electromagnetic shockwaves.
 * - WHEN `markLeadReachable` runs, THE psu module SHALL mark only conduction sites 4-connected to a contact's conduction boundary neighbours and within `d^2 <= 9` of a boundary edge site, without allocating.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 */

import {
  type Scene,
  type ElectrodeConfig,
  MaterialCode,
  siteMaterial,
} from './scene.js';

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
  if (!sourceOn) {
    return 0;
  }
  const ramp = isInsulatedGate ? 1.0 : Math.min(1.0, 0.35 + 0.65 * (time / 1.5));
  const vBase =
    cfg.dcVoltage +
    (cfg.mode === 'ac'
      ? cfg.acAmplitude * Math.sin(2 * Math.PI * cfg.frequency * time + cfg.phase)
      : 0);
  return ramp * vBase;
}

const EDGE_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Boundary edges of an arbitrary contact site set using the same rule as
 * `discoverElectrodes`: edges to conduction neighbors, or, when there are
 * none (insulated gates, capacitor plates), edges to any differing material.
 * Host-side only (allocates); used to build GPU pump topology tables.
 */
export function contactBoundaryEdges(
  scene: Scene,
  sites: ReadonlyArray<{ i: number; j: number }>,
): BoundaryEdge[] {
  const { width, height } = scene;
  const edges: BoundaryEdge[] = [];
  for (const site of sites) {
    for (const [di, dj] of EDGE_DIRS) {
      const nbrI = site.i + di;
      const nbrJ = site.j + dj;
      if (nbrI < 0 || nbrI >= width || nbrJ < 0 || nbrJ >= height) continue;
      if (isConductionNeighbor(siteMaterial(scene, nbrI, nbrJ), scene.switchOpen)) {
        edges.push({ i: site.i, j: site.j, nx: di, ny: dj, nbrI, nbrJ });
      }
    }
  }
  if (edges.length > 0) return edges;
  for (const site of sites) {
    const m = siteMaterial(scene, site.i, site.j);
    for (const [di, dj] of EDGE_DIRS) {
      const nbrI = site.i + di;
      const nbrJ = site.j + dj;
      if (nbrI < 0 || nbrI >= width || nbrJ < 0 || nbrJ >= height) continue;
      if (siteMaterial(scene, nbrI, nbrJ) !== m) {
        edges.push({ i: site.i, j: site.j, nx: di, ny: dj, nbrI, nbrJ });
      }
    }
  }
  return edges;
}

/**
 * Marks (with `bit`) every conduction site reachable from the conduction
 * neighbors of `edges` through 4-connected conduction sites while staying
 * within 2 sites (`d^2 <= 4`) of some edge site. This is the immediate lead
 * interface from which a depleted source contact may be replenished
 * (non-stalling PSU, ADR-0006) without teleporting charge across insulators or
 * open switches or draining carriers from upstream wire segments.
 *
 * Zero-allocation: `mask` and `queue` must hold `scene.width * scene.height`
 * entries. Bits other than `bit` in `mask` are preserved; the caller clears.
 * Returns the number of marked sites.
 */
export function markLeadReachable(
  scene: Scene,
  edges: ReadonlyArray<BoundaryEdge>,
  mask: Uint8Array | Uint32Array,
  bit: number,
  queue: Int32Array,
): number {
  const width = scene.width;
  const height = scene.height;
  const switchOpen = scene.switchOpen;
  let qTail = 0;
  for (let b = 0; b < edges.length; b++) {
    const edge = edges[b];
    const ni = edge.nbrI;
    const nj = edge.nbrJ;
    if (ni >= 0 && ni < width && nj >= 0 && nj < height) {
      if (isConductionNeighbor(siteMaterial(scene, ni, nj), switchOpen)) {
        const idx = nj * width + ni;
        if ((mask[idx] & bit) === 0) {
          mask[idx] |= bit;
          queue[qTail++] = idx;
        }
      }
    }
  }

  let qHead = 0;
  while (qHead < qTail) {
    const curr = queue[qHead++];
    const ci = curr % width;
    const cj = Math.floor(curr / width);
    for (let d = 0; d < 4; d++) {
      const nidx =
        d === 0
          ? ci > 0 ? curr - 1 : -1
          : d === 1
            ? ci < width - 1 ? curr + 1 : -1
            : d === 2
              ? cj > 0 ? curr - width : -1
              : cj < height - 1 ? curr + width : -1;
      if (nidx < 0 || (mask[nidx] & bit) !== 0) continue;
      const ni = nidx % width;
      const nj = Math.floor(nidx / width);
      if (!isConductionNeighbor(siteMaterial(scene, ni, nj), switchOpen)) continue;
      let inRange = false;
      for (let b = 0; b < edges.length; b++) {
        const edge = edges[b];
        const dx = ni - edge.i;
        const dy = nj - edge.j;
        if (dx * dx + dy * dy <= 9) {
          inRange = true;
          break;
        }
      }
      if (inRange) {
        mask[nidx] |= bit;
        queue[qTail++] = nidx;
      }
    }
  }
  return qTail;
}
