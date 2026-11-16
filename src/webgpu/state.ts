/**
 * @module src/webgpu/state.ts — Manages WebGPU uniform and storage buffer allocations, host-to-device state uploads, and sequential staging buffer readbacks.
 * @scope Owns `ELECTRODE_DRIVE_PAD_CONFIG_OFFSET`, `ELECTRODE_STATE_SIZE`, `ELECTRODE_TARGET_PHI_BYTES`, `GpuBuffers`, `GpuSnapshot`, `buildPumpAux`, `GpuState` (`create`, `writeParams`, `readBuffer`, `readSnapshot`, `uploadPhi`, `uploadElectrodePhi`, `syncUnpinnedSourceVoltage`, `updatePumpContacts`, `updateSiteMaterials`, `updateMaterialTable`, `syncMorphedState`, `destroy`), and `applySnapshot`.
 * @anti-scope Must never issue concurrent `mapAsync` calls via `Promise.all` on Dawn; must never import the CPU solver (`Engine`), UI DOM modules, or the Node-only `webgpu` npm package; must never allocate 0-byte `GPUBuffer` objects.
 * @invariants
 * - WHEN `readSnapshot()` reads back GPU buffers, THE state module SHALL await `readBuffer()` calls sequentially one by one to prevent native Dawn C++ mutex/staging corruption.
 * - IF a particle, spot, or contact array has length 0, THEN THE state module SHALL allocate a minimum dummy buffer size (`>= 4` bytes or 1 stride) so WebGPU bind group creation never fails on 0-byte bindings.
 * - THE state module SHALL manage a 2-buffer diagnostic staging ring (`diagnosticRing`) with `'free' | 'inFlight'` slot state tracking, releasing all staging buffers on `destroy()`.
 * - WHEN `destroy()` is called on `GpuState`, THE state module SHALL destroy all managed `GPUBuffer` instances.
 * - WHEN `uploadElectrodePhi` is called, THE state module SHALL write only the 16 per-electrode target potentials into `buffers.electrodeState[0 .. 16)` (`64` bytes) via `electrodeSampleNode` without touching `buffers.phi` or `buffers.electrodeState[16 .. 32)`; `uploadPhi` (cold start / tests) writes `buffers.phi` (reusing `phiStaging`) and delegates to `uploadElectrodePhi`.
 * - WHEN `updatePumpContacts` runs, THE state module SHALL synchronize `params.minusCentroid`, `plusCentroid`, `minusSiteCount`, `plusSiteCount`, and `hasElectrodes` from `pump` via `writeParams()`.
 * - THE state module SHALL allocate `buffers.rho` as `[rho_total | Q_f | rho_pad]` (`3 * nRho` floats) and `buffers.accum` as `[J | rho | free]` (`nEx + nEy + 2 * nRho` `i32`s), plus `electrodeDrive`, `electrodeState` (`128` bytes), `padMeta`, and `padNodes`; host uploads (`create`, `syncMorphedState`) write `rho[0 .. nRho)` and `rho[2 * nRho .. 3 * nRho)` (`readSnapshot` reads `rho` and `rhoPad`), and every `uploadParticles` call with `fermiPressure > 0` requires `WebGPUEngine.refreshFreeDensity()` before stepping.
 * - WHEN `syncMorphedState(engine)` is called and any morphed particle, bond, site, contact, or electrode drive/pad array exceeds its existing `GPUBuffer` capacity, THE state module SHALL return `true` (`needsRebuild`) immediately without mutating counts/params or reallocating/destroying any `GPUBuffer`.
 * - WHEN `applySnapshot(s, target)` restores a `GpuSnapshot` into a `SimState`, THE state module SHALL validate particle, bond slot, field, and crossing-counter counts (`s.counters.length >= target.crossingCounters.length`) and copy particle, slot, field, counter, pump, and clock state into `target`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { SimState } from '../sim/simState.js';
import type { ElectronPump, ContactSite } from '../sim/pump.js';
import type { Scene } from '../sim/scene.js';
import { DEFAULT_WORLD } from '../sim/world.js';
import {
  contactBoundaryEdges,
  buildElectrodeDriveData,
  MAX_ELECTRODES,
} from '../sim/psu.js';
import {
  fieldLayout,
  packSimParams,
  unpackSimParams,
  packCounterLines,
  packMaterialTable,
  packElectrons,
  unpackElectrons,
  packNuclei,
  unpackNuclei,
  packSpots,
  packStepState,
  unpackStepState,
  ELECTRON_STRIDE,
  NUCLEUS_STRIDE,
  SPOT_STRIDE,
  SIM_PARAMS_SIZE,
  COUNTER_LINES_SIZE,
  MATERIAL_TABLE_SIZE,
  STEP_STATE_SIZE,
  MAX_PROBES,
  PROBE_DEFS_SIZE,
  PROBE_RESULTS_SIZE,
  COUNTER_ACC_SIZE,
  DIAGNOSTIC_STAGING_SIZE,
  packProbeDefs,
  unpackProbeDefs,
  unpackDiagnostics,
  type FieldLayout,
  type SimParamsValues,
  type ElectronArrays,
  type NucleusArrays,
  type StepStateValues,
  type GpuProbeDef,
  type DecodedDiagnostics,
} from './layout.js';

export type CounterLine = readonly [number, number, number, number];

export type StagingSlotState = 'free' | 'inFlight';

export interface DiagnosticStagingSlot {
  buffer: GPUBuffer;
  state: StagingSlotState;
  pendingPromise?: Promise<void>;
}

export interface DiagnosticsStagingRing {
  slots: [DiagnosticStagingSlot, DiagnosticStagingSlot];
  nextSlotIndex: number;
}

export const ELECTRODE_DRIVE_PAD_CONFIG_OFFSET = 32;
export const ELECTRODE_STATE_SIZE = 128;
export const ELECTRODE_TARGET_PHI_BYTES = 64;

export interface GpuBuffers {
  params: GPUBuffer;
  counterLines: GPUBuffer;
  materials: GPUBuffer;
  electrons: GPUBuffer;
  nuclei: GPUBuffer;
  spots: GPUBuffer;
  sites: GPUBuffer;
  slotOccupant: GPUBuffer;
  claims: GPUBuffer;
  bondChoice: GPUBuffer;
  fieldEB: GPUBuffer;
  fieldJ: GPUBuffer;
  rho: GPUBuffer;
  accum: GPUBuffer;
  nucleusForce: GPUBuffer;
  murPrev: GPUBuffer;
  counterAcc: GPUBuffer;
  minusSites: GPUBuffer;
  stepState: GPUBuffer;
  phi: GPUBuffer;
  electrodeDrive: GPUBuffer;
  electrodeState: GPUBuffer;
  padMeta: GPUBuffer;
  padNodes: GPUBuffer;
  /**
   * Host-built pump topology (u32 words): header `[lowEdgeCount,
   * highEdgeCount, totalSites, 0]`, reserved per-site section, then
   * `(i, j, nx, ny)` boundary edges (low slice first).
   */
  pumpAux: GPUBuffer;
  probeDefs: GPUBuffer;
  probeResults: GPUBuffer;
}

export interface GpuSnapshot {
  electrons: ElectronArrays;
  nuclei: NucleusArrays;
  slotOccupant: Int32Array;
  ex: Float32Array;
  ey: Float32Array;
  bz: Float32Array;
  jx: Float32Array;
  jy: Float32Array;
  rho: Float32Array;
  rhoPad?: Float32Array;
  dx?: number;
  phi?: Float32Array;
  stepState: StepStateValues;
  counters: Int32Array;
}

const PUMP_AUX_HEADER = 4;

/**
 * Builds the `pumpAux` table for the given low/high contact slices. Host-side
 * (allocates); called on create and on every `updatePumpContacts`.
 */
export function buildPumpAux(
  scene: Scene,
  lowSites: ReadonlyArray<ContactSite>,
  highSites: ReadonlyArray<ContactSite>,
  edgeCapacity: number,
): Uint32Array {
  const totalSites = scene.width * scene.height;
  const lowEdges = contactBoundaryEdges(scene, lowSites);
  const highEdges = contactBoundaryEdges(scene, highSites);
  const lowCount = Math.min(lowEdges.length, edgeCapacity);
  const highCount = Math.min(highEdges.length, Math.max(0, edgeCapacity - lowCount));
  const words = new Uint32Array(PUMP_AUX_HEADER + totalSites + 4 * edgeCapacity);
  words[0] = lowCount;
  words[1] = highCount;
  words[2] = totalSites;
  const edgeWords = new Int32Array(words.buffer, (PUMP_AUX_HEADER + totalSites) * 4, 4 * edgeCapacity);
  for (let k = 0; k < lowCount + highCount; k++) {
    const e = k < lowCount ? lowEdges[k] : highEdges[k - lowCount];
    edgeWords[4 * k + 0] = e.i;
    edgeWords[4 * k + 1] = e.j;
    edgeWords[4 * k + 2] = e.nx;
    edgeWords[4 * k + 3] = e.ny;
  }
  return words;
}

export class GpuState {
  static create(device: GPUDevice, engine: SimState): GpuState {
    const totalSites = engine.scene.width * engine.scene.height;
    const usePinned = false;
    const lowSites =
      usePinned && engine.pump.activeLowSites.length > 0
        ? engine.pump.activeLowSites
        : engine.pump.minusSites;
    const highSites =
      usePinned && engine.pump.activeHighSites.length > 0
        ? engine.pump.activeHighSites
        : engine.pump.plusSites;
    const lowCentroid =
      usePinned && engine.pump.activeLowSites.length > 0
        ? engine.pump.activeLowCentroid
        : engine.pump.minusCentroid;
    const highCentroid =
      usePinned && engine.pump.activeHighSites.length > 0
        ? engine.pump.activeHighCentroid
        : engine.pump.plusCentroid;

    const counts = {
      electrons: engine.electrons.count,
      nuclei: engine.nuclei.count,
      spots: engine.bonds.spotCount,
      minusSites: lowSites.length,
      sites: totalSites,
    };

    const layout = fieldLayout(engine.grid.nx, engine.grid.ny);

    // Calculate capture radius: ceil(max over spots with stiffness > 0 of sqrt(2 * Ef / k) + 1.62)
    let maxR = 0;
    let hasStiff = false;
    for (let s = 0; s < counts.spots; s++) {
      const k = engine.bonds.spotStiffness[s];
      if (k > 0) {
        hasStiff = true;
        const Ef = engine.bonds.spotFreeingEnergy[s];
        const r = Math.sqrt((2 * Ef) / k);
        if (r > maxR) {
          maxR = r;
        }
      }
    }
    const captureRadius =
      counts.spots > 0 && hasStiff ? Math.ceil(maxR + 1.62) : 0;

    const counterCount = Math.min(8, engine.crossingCounters.length);
    const fermiPressure = engine.world.fermiPressure ?? DEFAULT_WORLD.fermiPressure ?? 0;

    const params: SimParamsValues = {
      sceneW: engine.scene.width,
      sceneH: engine.scene.height,
      nx: engine.grid.nx,
      ny: engine.grid.ny,
      electronCount: counts.electrons,
      nucleusCount: counts.nuclei,
      spotCount: counts.spots,
      seed: engine.scene.seed >>> 0,
      dx: engine.world.dx,
      dt: engine.world.dt,
      c: engine.world.c,
      eps0: engine.world.epsilon0,
      electronMass: engine.world.electronMass,
      nucleusSpring: engine.world.nucleusSpring,
      coreRepulsion: engine.world.coreRepulsion,
      coreRadius: engine.world.coreRadius,
      latticeMode: engine.world.latticeScattering === 'displacementOnly' ? 1 : 0,
      boundary: engine.scene.fieldBoundary === 'conducting' ? 1 : 0,
      sourceOn: engine.scene.source.on ? 1 : 0,
      switchOpen: engine.scene.switchOpen ? 1 : 0,
      surroundingsT: engine.world.surroundingsTemperature,
      heatExchangeRate: engine.world.heatExchangeRate,
      sourceVoltage: engine.scene.source.voltage,
      pumpRate: Math.max(0, Math.floor(engine.world.pumpRate)),
      externalEx: 0,
      externalEy: 0,
      captureRadius,
      counterCount,
      minusCentroid: [lowCentroid.x, lowCentroid.y],
      plusCentroid: [highCentroid.x, highCentroid.y],
      minusSiteCount: lowSites.length,
      plusSiteCount: highSites.length,
      fermiPressure,
      contactUnsticking: engine.world.contactUnsticking ?? (fermiPressure > 0),
      pumpInteriorReplenish:
        engine.world.pumpInteriorReplenish ?? (fermiPressure > 0),
      dampedWall: !!engine.world.dampedWall,
      mirrorBoundaryCore: !!engine.world.mirrorBoundaryCore,
      wallRestitution: engine.world.wallRestitution ?? (engine.world.dampedWall ? 1.0 : 1.0),
      ribbonTransfer: !!engine.world.ribbonTransfer,
      dirichletRelaxation: !!engine.world.dirichletRelaxation,
      junctionBarriers: !!engine.world.junctionBarriers,
      hasElectrodes: engine.pump.electrodes.length > 0,
    };

    const uniformUsage =
      GPUBufferUsage.UNIFORM |
      GPUBufferUsage.COPY_DST |
      GPUBufferUsage.COPY_SRC;
    const storageUsage =
      GPUBufferUsage.STORAGE |
      GPUBufferUsage.COPY_SRC |
      GPUBufferUsage.COPY_DST;

    // Buffer sizes: every buffer size MUST be Math.max(16, count * stride),
    // with morph headroom on non-empty scenes so live cellPatches write in-place.
    const hasParticles = counts.electrons > 0 || counts.nuclei > 0;
    const maxElectronsCap = hasParticles
      ? Math.max(counts.electrons, totalSites * 2 + 128)
      : counts.electrons;
    const maxNucleiCap = hasParticles
      ? Math.max(counts.nuclei, totalSites)
      : counts.nuclei;
    const maxSpotsCap = hasParticles
      ? Math.max(counts.spots, totalSites * 4)
      : counts.spots;

    const paramsBufSize = Math.max(16, SIM_PARAMS_SIZE);
    const counterLinesBufSize = Math.max(16, COUNTER_LINES_SIZE);
    const materialsBufSize = Math.max(16, MATERIAL_TABLE_SIZE);
    const electronsBufSize = Math.max(ELECTRON_STRIDE, maxElectronsCap * ELECTRON_STRIDE);
    const nucleiBufSize = Math.max(NUCLEUS_STRIDE, maxNucleiCap * NUCLEUS_STRIDE);
    const spotsBufSize = Math.max(SPOT_STRIDE, maxSpotsCap * SPOT_STRIDE);
    const sitesBufSize = Math.max(16, totalSites * 8); // vec2<i32> per site
    const slotOccupantBufSize = Math.max(16, 2 * maxSpotsCap * 4);
    const claimsBufSize = Math.max(
      16,
      (2 * maxSpotsCap + maxNucleiCap) * 4,
    );
    const bondChoiceBufSize = Math.max(16, maxElectronsCap * 4);
    const fieldEbBufSize = Math.max(
      16,
      (layout.nEx + layout.nEy + layout.nBz) * 4,
    );
    const fieldJBufSize = Math.max(16, (layout.nEx + layout.nEy) * 4);
    const rhoBufSize = Math.max(16, 3 * layout.nRho * 4);
    const accumBufSize = Math.max(
      16,
      (layout.nEx + layout.nEy + 2 * layout.nRho) * 4,
    );
    const nucleusForceBufSize = Math.max(16, 2 * maxNucleiCap * 4);
    const murPrevBufSize = Math.max(16, (4 * layout.ny + 4 * layout.nx) * 4);
    const counterAccBufSize = Math.max(16, 8 * 4);
    let totalAllContactSites = engine.pump.minusSites.length + engine.pump.plusSites.length;
    for (const el of engine.pump.conductionElectrodes) {
      totalAllContactSites = Math.max(totalAllContactSites, el.sites.length);
    }
    const minusSitesCapacity = Math.max(
      1,
      engine.pump.minusSites.length + engine.pump.plusSites.length + 16,
      totalAllContactSites * 2,
    );
    const minusSitesBufSize = Math.max(16, minusSitesCapacity * 8);
    const pumpAuxEdgeCapacity = 4 * minusSitesCapacity;
    const pumpAuxData = buildPumpAux(engine.scene, lowSites, highSites, pumpAuxEdgeCapacity);
    const stepStateBufSize = Math.max(16, STEP_STATE_SIZE);
    const phiBufSize = Math.max(16, layout.nRho * 4);
    const drivePack = buildElectrodeDriveData(
      engine.scene,
      engine.world,
      engine.pump.electrodes,
    );
    const electrodeDriveBufSize = Math.max(
      16,
      drivePack.driveWords.byteLength + (drivePack.padCount > 0 ? 16384 : 0),
    );
    const padMetaBufSize = Math.max(16, drivePack.padMetaWords.byteLength);
    const padNodesBufSize = Math.max(
      16,
      drivePack.padNodesWords.byteLength + (drivePack.padCount > 0 ? 4096 : 0),
    );

    const buffers: GpuBuffers = {
      params: device.createBuffer({
        label: 'params',
        size: paramsBufSize,
        usage: uniformUsage,
      }),
      counterLines: device.createBuffer({
        label: 'counterLines',
        size: counterLinesBufSize,
        usage: uniformUsage,
      }),
      materials: device.createBuffer({
        label: 'materials',
        size: materialsBufSize,
        usage: uniformUsage,
      }),
      electrons: device.createBuffer({
        label: 'electrons',
        size: electronsBufSize,
        usage: storageUsage,
      }),
      nuclei: device.createBuffer({
        label: 'nuclei',
        size: nucleiBufSize,
        usage: storageUsage,
      }),
      spots: device.createBuffer({
        label: 'spots',
        size: spotsBufSize,
        usage: storageUsage,
      }),
      sites: device.createBuffer({
        label: 'sites',
        size: sitesBufSize,
        usage: storageUsage,
      }),
      slotOccupant: device.createBuffer({
        label: 'slotOccupant',
        size: slotOccupantBufSize,
        usage: storageUsage,
      }),
      claims: device.createBuffer({
        label: 'claims',
        size: claimsBufSize,
        usage: storageUsage,
      }),
      bondChoice: device.createBuffer({
        label: 'bondChoice',
        size: bondChoiceBufSize,
        usage: storageUsage,
      }),
      fieldEB: device.createBuffer({
        label: 'fieldEB',
        size: fieldEbBufSize,
        usage: storageUsage,
      }),
      fieldJ: device.createBuffer({
        label: 'fieldJ',
        size: fieldJBufSize,
        usage: storageUsage,
      }),
      rho: device.createBuffer({
        label: 'rho',
        size: rhoBufSize,
        usage: storageUsage,
      }),
      accum: device.createBuffer({
        label: 'accum',
        size: accumBufSize,
        usage: storageUsage,
      }),
      nucleusForce: device.createBuffer({
        label: 'nucleusForce',
        size: nucleusForceBufSize,
        usage: storageUsage,
      }),
      murPrev: device.createBuffer({
        label: 'murPrev',
        size: murPrevBufSize,
        usage: storageUsage,
      }),
      counterAcc: device.createBuffer({
        label: 'counterAcc',
        size: counterAccBufSize,
        usage: storageUsage,
      }),
      minusSites: device.createBuffer({
        label: 'minusSites',
        size: minusSitesBufSize,
        usage: storageUsage,
      }),
      stepState: device.createBuffer({
        label: 'stepState',
        size: stepStateBufSize,
        usage: storageUsage,
      }),
      phi: device.createBuffer({
        label: 'phi',
        size: phiBufSize,
        usage: storageUsage,
      }),
      electrodeDrive: device.createBuffer({
        label: 'electrodeDrive',
        size: electrodeDriveBufSize,
        usage: storageUsage,
      }),
      electrodeState: device.createBuffer({
        label: 'electrodeState',
        size: ELECTRODE_STATE_SIZE,
        usage: storageUsage,
      }),
      padMeta: device.createBuffer({
        label: 'padMeta',
        size: padMetaBufSize,
        usage: storageUsage,
      }),
      padNodes: device.createBuffer({
        label: 'padNodes',
        size: padNodesBufSize,
        usage: storageUsage,
      }),
      pumpAux: device.createBuffer({
        label: 'pumpAux',
        size: Math.max(16, pumpAuxData.byteLength),
        usage: storageUsage,
      }),
      probeDefs: device.createBuffer({
        label: 'probeDefs',
        size: PROBE_DEFS_SIZE,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
      probeResults: device.createBuffer({
        label: 'probeResults',
        size: PROBE_RESULTS_SIZE,
        usage: storageUsage,
      }),
    };

    // Upload initial contents
    // 1. params
    device.queue.writeBuffer(buffers.params, 0, packSimParams(params));

    // 2. counterLines
    const lines = engine.crossingCounters
      .slice(0, 8)
      .map((c) => [c.x0, c.y0, c.x1, c.y1] as const);
    device.queue.writeBuffer(buffers.counterLines, 0, packCounterLines(lines));

    // 3. materials
    device.queue.writeBuffer(buffers.materials, 0, packMaterialTable());

    // 4. electrons
    if (counts.electrons > 0) {
      device.queue.writeBuffer(
        buffers.electrons,
        0,
        packElectrons(engine.electrons),
      );
    }

    // 5. nuclei
    if (counts.nuclei > 0) {
      if (engine.world.dampedWall) {
        engine.pump?.syncContactShielded?.(engine);
      }
      device.queue.writeBuffer(
        buffers.nuclei,
        0,
        packNuclei(engine.nuclei, engine.bonds.spotsOfNucleus),
      );
    }

    // 6. spots
    if (counts.spots > 0) {
      device.queue.writeBuffer(buffers.spots, 0, packSpots(engine.bonds));
    }

    // 7. sites (MaterialCode, nucleus index from nuclei.site)
    const siteToNucleus = new Int32Array(totalSites).fill(-1);
    for (let k = 0; k < counts.nuclei; k++) {
      siteToNucleus[engine.nuclei.site[k]] = k;
    }
    const sitesData = new Int32Array(Math.max(4, totalSites * 2));
    for (let idx = 0; idx < totalSites; idx++) {
      sitesData[2 * idx + 0] = engine.scene.materials[idx];
      sitesData[2 * idx + 1] = siteToNucleus[idx];
    }
    device.queue.writeBuffer(
      buffers.sites,
      0,
      sitesData.buffer,
      0,
      totalSites * 8,
    );

    // 8. slotOccupant
    if (counts.spots > 0) {
      device.queue.writeBuffer(
        buffers.slotOccupant,
        0,
        engine.bonds.slotOccupant.buffer,
        engine.bonds.slotOccupant.byteOffset,
        2 * counts.spots * 4,
      );
    }

    // 9. claims: initialized to 0xFFFFFFFF
    const claimsElements = Math.ceil(claimsBufSize / 4);
    const claimsData = new Uint32Array(claimsElements).fill(0xffffffff);
    device.queue.writeBuffer(buffers.claims, 0, claimsData.buffer);

    // 10. bondChoice: zero-filled scratch
    const bondChoiceData = new Int32Array(Math.ceil(bondChoiceBufSize / 4));
    device.queue.writeBuffer(buffers.bondChoice, 0, bondChoiceData.buffer);

    // 11. fieldEB
    const eb = new Float32Array(layout.nEx + layout.nEy + layout.nBz);
    eb.set(engine.grid.ex, 0);
    eb.set(engine.grid.ey, layout.nEx);
    eb.set(engine.grid.bz, layout.nEx + layout.nEy);
    device.queue.writeBuffer(buffers.fieldEB, 0, eb.buffer);

    // 12. fieldJ
    const j = new Float32Array(layout.nEx + layout.nEy);
    j.set(engine.grid.jx, 0);
    j.set(engine.grid.jy, layout.nEx);
    device.queue.writeBuffer(buffers.fieldJ, 0, j.buffer);

    // 13. rho ([rho_total | Q_f | rho_pad], 3 * nRho floats)
    const rhoData = new Float32Array(3 * layout.nRho);
    rhoData.set(engine.grid.rho, 0);
    if (engine.padRho && engine.padRho.length === layout.nRho) {
      rhoData.set(engine.padRho, 2 * layout.nRho);
    }
    device.queue.writeBuffer(buffers.rho, 0, rhoData.buffer);

    // 13b. phi
    if (layout.nRho > 0) {
      const phiData = new Float32Array(layout.nRho);
      phiData.set(engine.grid.phi, 0);
      device.queue.writeBuffer(buffers.phi, 0, phiData.buffer);
    }

    // 13c. electrodeDrive, electrodeState, padMeta, padNodes & electrodeSampleNode
    const electrodeSampleNode = new Int32Array(MAX_ELECTRODES).fill(-1);
    const nodeIds = engine.grid.nodeElectrodeId;
    for (let idx = 0; idx < nodeIds.length; idx++) {
      const eId = nodeIds[idx]!;
      if (eId >= 1 && eId <= MAX_ELECTRODES && electrodeSampleNode[eId - 1] < 0) {
        electrodeSampleNode[eId - 1] = idx;
      }
    }
    const drivePadConfigs = new Uint32Array(MAX_ELECTRODES * 8);
    if (drivePack.driveWords.length >= 8 + MAX_ELECTRODES * 8) {
      drivePadConfigs.set(drivePack.driveWords.subarray(8, 8 + MAX_ELECTRODES * 8));
    }
    if (drivePack.driveWords.byteLength > 0) {
      device.queue.writeBuffer(buffers.electrodeDrive, 0, drivePack.driveWords);
    }
    const initElectrodeState = new Float32Array(ELECTRODE_STATE_SIZE / 4);
    for (let p = 0; p < MAX_ELECTRODES; p++) {
      const sNode = electrodeSampleNode[p]!;
      if (sNode >= 0 && sNode < engine.grid.phi.length) {
        initElectrodeState[p] = engine.grid.phi[sNode]!;
      }
    }
    device.queue.writeBuffer(buffers.electrodeState, 0, initElectrodeState);
    if (drivePack.padMetaWords.byteLength > 0) {
      device.queue.writeBuffer(buffers.padMeta, 0, drivePack.padMetaWords);
    }
    if (drivePack.padNodesWords.byteLength > 0) {
      device.queue.writeBuffer(buffers.padNodes, 0, drivePack.padNodesWords);
    }

    // 14. accum: zero-filled scratch
    const accumData = new Int32Array(Math.ceil(accumBufSize / 4));
    device.queue.writeBuffer(buffers.accum, 0, accumData.buffer);

    // 15. nucleusForce: zero-filled scratch
    const nForceData = new Int32Array(Math.ceil(nucleusForceBufSize / 4));
    device.queue.writeBuffer(buffers.nucleusForce, 0, nForceData.buffer);

    // 16. murPrev: zero-filled scratch
    const murPrevData = new Float32Array(Math.ceil(murPrevBufSize / 4));
    device.queue.writeBuffer(buffers.murPrev, 0, murPrevData.buffer);

    // 17. counterAcc: zero-filled scratch
    const counterAccData = new Int32Array(8);
    device.queue.writeBuffer(buffers.counterAcc, 0, counterAccData.buffer);

    // 18. minusSites (packed: lowSites [0..minus-1], highSites [minus..total-1])
    const totalContactSites = lowSites.length + highSites.length;
    if (totalContactSites > 0) {
      const contactSitesData = new Uint32Array(totalContactSites * 2);
      for (let i = 0; i < lowSites.length; i++) {
        contactSitesData[2 * i + 0] = lowSites[i].i;
        contactSitesData[2 * i + 1] = lowSites[i].j;
      }
      for (let i = 0; i < highSites.length; i++) {
        const dst = lowSites.length + i;
        contactSitesData[2 * dst + 0] = highSites[i].i;
        contactSitesData[2 * dst + 1] = highSites[i].j;
      }
      device.queue.writeBuffer(buffers.minusSites, 0, contactSitesData.buffer);
    }

    // 18b. pump topology (boundary edges + lead reachability)
    device.queue.writeBuffer(buffers.pumpAux, 0, pumpAuxData.buffer);

    // 19. stepState
    const pumpState = engine.pump.getState();
    const stepStateVal: StepStateValues = {
      step: engine.stepCount,
      transfers: pumpState.transfers,
      lastTransferStep: pumpState.lastTransferStep,
      hasSmoothed: pumpState.hasSmoothed ? 1 : 0,
      smoothedVoltage: pumpState.smoothedVoltage,
      lastVMeas: 0,
    };
    device.queue.writeBuffer(
      buffers.stepState,
      0,
      packStepState(stepStateVal),
    );

    // 20. probeDefs and probeResults: zero-filled
    device.queue.writeBuffer(buffers.probeDefs, 0, new Uint8Array(PROBE_DEFS_SIZE));
    device.queue.writeBuffer(buffers.probeResults, 0, new Uint8Array(PROBE_RESULTS_SIZE));

    // Staging ring for non-blocking diagnostics readbacks
    const stagingSlot0: DiagnosticStagingSlot = {
      buffer: device.createBuffer({
        label: 'diagnosticStaging0',
        size: DIAGNOSTIC_STAGING_SIZE,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
      state: 'free',
    };
    const stagingSlot1: DiagnosticStagingSlot = {
      buffer: device.createBuffer({
        label: 'diagnosticStaging1',
        size: DIAGNOSTIC_STAGING_SIZE,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
      state: 'free',
    };
    const diagnosticRing: DiagnosticsStagingRing = {
      slots: [stagingSlot0, stagingSlot1],
      nextSlotIndex: 0,
    };

    // Bind Group 0
    const group0Layout = device.createBindGroupLayout({
      label: 'group0Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
      ],
    });

    const group0 = device.createBindGroup({
      label: 'group0',
      layout: group0Layout,
      entries: [
        { binding: 0, resource: { buffer: buffers.params } },
        { binding: 1, resource: { buffer: buffers.counterLines } },
        { binding: 2, resource: { buffer: buffers.materials } },
      ],
    });

    return new GpuState(
      device,
      buffers,
      layout,
      counts,
      params,
      group0Layout,
      group0,
      siteToNucleus,
      diagnosticRing,
      lines,
      engine,
      pumpAuxEdgeCapacity,
      drivePack.padCount,
      drivePack.branchCount,
      drivePack.uniqueEdgeCount,
      drivePack.uniqueNodeCount,
      electrodeSampleNode,
      drivePadConfigs,
    );
  }

  readonly device: GPUDevice;
  readonly buffers: GpuBuffers;
  readonly layout: FieldLayout;
  readonly counts: {
    electrons: number;
    nuclei: number;
    spots: number;
    minusSites: number;
    sites: number;
  };
  readonly params: SimParamsValues;
  readonly group0Layout: GPUBindGroupLayout;
  readonly group0: GPUBindGroup;
  readonly siteToNucleus: Int32Array;
  readonly phiStaging: Float32Array;
  readonly electrodePhiStaging: Float32Array;
  readonly diagnosticRing: DiagnosticsStagingRing;
  counterLines: Array<readonly [number, number, number, number]>;
  /** Host setup state this state was created from (scene + electrode voltages). */
  readonly sourceEngine: SimState | undefined;
  readonly pumpAuxEdgeCapacity: number;
  padCount: number;
  driveBranchCount: number;
  uniqueEdgeCount: number;
  uniqueNodeCount: number;
  readonly electrodeSampleNode: Int32Array;
  readonly drivePadConfigs: Uint32Array<ArrayBuffer>;

  constructor(
    device: GPUDevice,
    buffers: GpuBuffers,
    layout: FieldLayout,
    counts: {
      electrons: number;
      nuclei: number;
      spots: number;
      minusSites: number;
      sites: number;
    },
    params: SimParamsValues,
    group0Layout: GPUBindGroupLayout,
    group0: GPUBindGroup,
    siteToNucleus: Int32Array,
    diagnosticRing: DiagnosticsStagingRing,
    counterLines: Array<readonly [number, number, number, number]> = [],
    sourceEngine?: SimState,
    pumpAuxEdgeCapacity = 0,
    padCount = 0,
    driveBranchCount = 0,
    uniqueEdgeCount = 0,
    uniqueNodeCount = 0,
    electrodeSampleNode = new Int32Array(MAX_ELECTRODES).fill(-1),
    drivePadConfigs: Uint32Array<ArrayBuffer> = new Uint32Array(MAX_ELECTRODES * 8),
  ) {
    this.device = device;
    this.buffers = buffers;
    this.layout = layout;
    this.counts = counts;
    this.params = params;
    this.group0Layout = group0Layout;
    this.group0 = group0;
    this.siteToNucleus = siteToNucleus;
    this.phiStaging = new Float32Array(layout.nRho);
    this.electrodePhiStaging = new Float32Array(MAX_ELECTRODES);
    this.diagnosticRing = diagnosticRing;
    this.counterLines = [...counterLines];
    this.sourceEngine = sourceEngine;
    this.pumpAuxEdgeCapacity = pumpAuxEdgeCapacity;
    this.padCount = padCount;
    this.driveBranchCount = driveBranchCount;
    this.uniqueEdgeCount = uniqueEdgeCount;
    this.uniqueNodeCount = uniqueNodeCount;
    this.electrodeSampleNode = electrodeSampleNode;
    this.drivePadConfigs = drivePadConfigs;
  }

  updateSiteMaterials(materials: ArrayLike<number>): void {
    const totalSites = this.counts.sites;
    const sitesData = new Int32Array(Math.max(4, totalSites * 2));
    for (let idx = 0; idx < totalSites; idx++) {
      sitesData[2 * idx + 0] = materials[idx];
      sitesData[2 * idx + 1] = this.siteToNucleus[idx];
    }
    this.device.queue.writeBuffer(
      this.buffers.sites,
      0,
      sitesData.buffer,
      0,
      totalSites * 8,
    );
  }

  /**
   * Cold-start / test upload: overwrites the live diagnostic `phi` buffer and
   * updates the 16 electrode target potentials in `electrodeState[0 .. 16)`.
   * Must NOT be called per frame while the GPU is stepping; use `uploadElectrodePhi`.
   */
  uploadPhi(phi: ArrayLike<number>): void {
    this.phiStaging.set(phi, 0);
    this.device.queue.writeBuffer(this.buffers.phi, 0, this.phiStaging.buffer);
    this.uploadElectrodePhi(phi);
  }

  /**
   * Per-frame upload of electrode target potentials only (`electrodeState[0 .. 16)`).
   * Never touches `buffers.phi` or `electrodeState[16 .. 32)`.
   */
  uploadElectrodePhi(phi: ArrayLike<number>): void {
    this.electrodePhiStaging.fill(0);
    if (phi.length <= MAX_ELECTRODES) {
      for (let p = 0; p < phi.length; p++) {
        this.electrodePhiStaging[p] = phi[p]!;
      }
    } else {
      for (let p = 0; p < MAX_ELECTRODES; p++) {
        const sNode = this.electrodeSampleNode[p]!;
        if (sNode >= 0 && sNode < phi.length) {
          this.electrodePhiStaging[p] = phi[sNode]!;
        }
      }
    }
    this.device.queue.writeBuffer(
      this.buffers.electrodeState,
      0,
      this.electrodePhiStaging.buffer,
      this.electrodePhiStaging.byteOffset,
      ELECTRODE_TARGET_PHI_BYTES,
    );
  }

  updatePumpContacts(pump: ElectronPump): void {
    const usePinned = this.params.usePinnedPhi === 1;
    const lowSites =
      usePinned && pump.activeLowSites.length > 0
        ? pump.activeLowSites
        : pump.minusSites;
    const highSites =
      usePinned && pump.activeHighSites.length > 0
        ? pump.activeHighSites
        : pump.plusSites;
    const lowCentroid =
      usePinned && pump.activeLowSites.length > 0
        ? pump.activeLowCentroid
        : pump.minusCentroid;
    const highCentroid =
      usePinned && pump.activeHighSites.length > 0
        ? pump.activeHighCentroid
        : pump.plusCentroid;

    this.params.minusCentroid = [lowCentroid.x, lowCentroid.y];
    this.params.plusCentroid = [highCentroid.x, highCentroid.y];
    this.params.minusSiteCount = lowSites.length;
    this.params.plusSiteCount = highSites.length;
    this.params.hasElectrodes = pump.electrodes.length > 0;
    this.counts.minusSites = lowSites.length;
    this.writeParams();
  }

  writeParams(): void {
    const buf = packSimParams(this.params);
    this.device.queue.writeBuffer(this.buffers.params, 0, buf);
  }

  updateMaterialTable(): void {
    this.device.queue.writeBuffer(this.buffers.materials, 0, packMaterialTable());
    if (this.sourceEngine && this.counts.spots > 0) {
      const spotsBuf = packSpots(this.sourceEngine.bonds);
      if (spotsBuf.byteLength <= this.buffers.spots.size) {
        this.device.queue.writeBuffer(this.buffers.spots, 0, spotsBuf);
      }
    }
  }

  uploadParticles(
    engine: SimState,
    old?: {
      electronX: ArrayLike<number>;
      electronY: ArrayLike<number>;
      nucleusX: ArrayLike<number>;
      nucleusY: ArrayLike<number>;
    },
  ): void {
    if (this.counts.electrons > 0) {
      const buf = packElectrons(
        engine.electrons,
        old?.electronX,
        old?.electronY,
      );
      this.device.queue.writeBuffer(this.buffers.electrons, 0, buf);
    }
    if (this.counts.nuclei > 0) {
      if (engine.world.dampedWall) {
        engine.pump?.syncContactShielded?.(engine);
      }
      const buf = packNuclei(
        engine.nuclei,
        engine.bonds.spotsOfNucleus,
        old?.nucleusX,
        old?.nucleusY,
      );
      this.device.queue.writeBuffer(this.buffers.nuclei, 0, buf);
    }
  }

  syncUnpinnedSourceVoltage(v: number): void {
    const dv = new DataView(
      this.drivePadConfigs.buffer,
      this.drivePadConfigs.byteOffset,
      this.drivePadConfigs.byteLength,
    );
    for (let p = 0; p < MAX_ELECTRODES; p++) {
      const base = p * 8;
      const modeCode = this.drivePadConfigs[base + 0]!;
      const flags = this.drivePadConfigs[base + 1]!;
      const active = (flags & 1) !== 0;
      const isInsulatedGate = (flags & 2) !== 0;
      if (active && !isInsulatedGate && modeCode === 0) {
        const isPlusSeed = (flags & 4) !== 0;
        const dcVoltage = (isPlusSeed ? 0.5 * v : -0.5 * v) || 0;
        dv.setFloat32((base + 2) * 4, dcVoltage, true);
      }
    }
    if (this.buffers.electrodeDrive.size >= ELECTRODE_DRIVE_PAD_CONFIG_OFFSET + this.drivePadConfigs.byteLength) {
      this.device.queue.writeBuffer(
        this.buffers.electrodeDrive,
        ELECTRODE_DRIVE_PAD_CONFIG_OFFSET,
        this.drivePadConfigs,
      );
    }
  }

  /**
   * Synchronizes morphed scene cells, particles, bonds, and site mappings to GPU buffers.
   * If any buffer is too small for the morphed counts or contacts, changes nothing and returns `true` (`needsRebuild`).
   */
  syncMorphedState(engine: SimState): boolean {
    const totalSites = engine.scene.width * engine.scene.height;
    const reqElectrons = Math.max(ELECTRON_STRIDE, engine.electrons.count * ELECTRON_STRIDE);
    const reqNuclei = Math.max(NUCLEUS_STRIDE, engine.nuclei.count * NUCLEUS_STRIDE);
    const reqSpots = Math.max(SPOT_STRIDE, engine.bonds.spotCount * SPOT_STRIDE);
    const reqSites = Math.max(16, totalSites * 8);
    const reqSlotOccupant = Math.max(16, 2 * engine.bonds.spotCount * 4);
    const reqClaims = Math.max(16, (2 * engine.bonds.spotCount + engine.nuclei.count) * 4);
    const reqBondChoice = Math.max(16, engine.electrons.count * 4);
    const reqNucleusForce = Math.max(16, 2 * engine.nuclei.count * 4);
    const usePinned = this.params.usePinnedPhi === 1;
    const lowSites =
      usePinned && engine.pump.activeLowSites.length > 0
        ? engine.pump.activeLowSites
        : engine.pump.minusSites;
    const highSites =
      usePinned && engine.pump.activeHighSites.length > 0
        ? engine.pump.activeHighSites
        : engine.pump.plusSites;
    const reqMinusSites = Math.max(16, (lowSites.length + highSites.length) * 8);
    const reqEdges =
      contactBoundaryEdges(engine.scene, lowSites).length +
      contactBoundaryEdges(engine.scene, highSites).length;
    const drivePack = buildElectrodeDriveData(
      engine.scene,
      engine.world,
      engine.pump.electrodes,
    );

    if (
      totalSites > this.siteToNucleus.length ||
      this.buffers.electrons.size < reqElectrons ||
      this.buffers.nuclei.size < reqNuclei ||
      this.buffers.spots.size < reqSpots ||
      this.buffers.sites.size < reqSites ||
      this.buffers.slotOccupant.size < reqSlotOccupant ||
      this.buffers.claims.size < reqClaims ||
      this.buffers.bondChoice.size < reqBondChoice ||
      this.buffers.nucleusForce.size < reqNucleusForce ||
      this.buffers.minusSites.size < reqMinusSites ||
      reqEdges > this.pumpAuxEdgeCapacity ||
      drivePack.driveWords.byteLength > this.buffers.electrodeDrive.size ||
      drivePack.padMetaWords.byteLength > this.buffers.padMeta.size ||
      drivePack.padNodesWords.byteLength > this.buffers.padNodes.size
    ) {
      return true;
    }

    this.counts.electrons = engine.electrons.count;
    this.counts.nuclei = engine.nuclei.count;
    this.counts.spots = engine.bonds.spotCount;

    this.siteToNucleus.fill(-1);
    for (let k = 0; k < engine.nuclei.count; k++) {
      this.siteToNucleus[engine.nuclei.site[k]] = k;
    }

    let maxMargin = 0;
    for (let s = 0; s < engine.bonds.spotCount; s++) {
      const k = engine.bonds.spotStiffness[s];
      const Ef = engine.bonds.spotFreeingEnergy[s];
      if (k > 0) {
        const dMax = Math.sqrt((2 * Ef) / k);
        if (dMax > maxMargin) {
          maxMargin = dMax;
        }
      }
    }
    this.params.captureRadius = Math.max(1, Math.ceil(maxMargin + 1.62));
    this.params.electronCount = engine.electrons.count;
    this.params.nucleusCount = engine.nuclei.count;
    this.params.spotCount = engine.bonds.spotCount;

    this.device.queue.writeBuffer(this.buffers.materials, 0, packMaterialTable());
    this.updateSiteMaterials(engine.scene.materials);
    this.uploadParticles(engine);

    if (this.counts.spots > 0) {
      this.device.queue.writeBuffer(
        this.buffers.spots,
        0,
        packSpots(engine.bonds),
      );
      this.device.queue.writeBuffer(
        this.buffers.slotOccupant,
        0,
        engine.bonds.slotOccupant.buffer,
        engine.bonds.slotOccupant.byteOffset,
        2 * this.counts.spots * 4,
      );
    }

    const claimsCount = Math.max(4, 2 * this.counts.spots + this.counts.nuclei);
    const claimsData = new Uint32Array(claimsCount).fill(0xffffffff);
    this.device.queue.writeBuffer(this.buffers.claims, 0, claimsData.buffer);

    const bondChoiceCount = Math.max(4, this.counts.electrons);
    const bondChoiceData = new Int32Array(bondChoiceCount);
    this.device.queue.writeBuffer(this.buffers.bondChoice, 0, bondChoiceData.buffer);

    if (this.layout.nRho > 0) {
      const rhoData = new Float32Array(3 * this.layout.nRho);
      rhoData.set(engine.grid.rho, 0);
      if (engine.padRho && engine.padRho.length === this.layout.nRho) {
        rhoData.set(engine.padRho, 2 * this.layout.nRho);
      }
      this.device.queue.writeBuffer(this.buffers.rho, 0, rhoData.buffer);
    }

    this.padCount = drivePack.padCount;
    this.driveBranchCount = drivePack.branchCount;
    this.uniqueEdgeCount = drivePack.uniqueEdgeCount;
    this.uniqueNodeCount = drivePack.uniqueNodeCount;
    this.electrodeSampleNode.fill(-1);
    const nodeIds = engine.grid.nodeElectrodeId;
    for (let idx = 0; idx < nodeIds.length; idx++) {
      const eId = nodeIds[idx]!;
      if (eId >= 1 && eId <= MAX_ELECTRODES && this.electrodeSampleNode[eId - 1] < 0) {
        this.electrodeSampleNode[eId - 1] = idx;
      }
    }
    this.drivePadConfigs.fill(0);
    if (drivePack.driveWords.length >= 8 + MAX_ELECTRODES * 8) {
      this.drivePadConfigs.set(drivePack.driveWords.subarray(8, 8 + MAX_ELECTRODES * 8));
    }
    if (drivePack.driveWords.byteLength > 0) {
      this.device.queue.writeBuffer(this.buffers.electrodeDrive, 0, drivePack.driveWords);
    }
    if (drivePack.padMetaWords.byteLength > 0) {
      this.device.queue.writeBuffer(this.buffers.padMeta, 0, drivePack.padMetaWords);
    }
    if (drivePack.padNodesWords.byteLength > 0) {
      this.device.queue.writeBuffer(this.buffers.padNodes, 0, drivePack.padNodesWords);
    }

    this.updatePumpContacts(engine.pump);
    return false;
  }

  runPass(encode: (pass: GPUComputePassEncoder) => void): void {
    const enc = this.device.createCommandEncoder();
    const pass = enc.beginComputePass();
    encode(pass);
    pass.end();
    this.device.queue.submit([enc.finish()]);
  }

  clearBuffer(b: GPUBuffer): void {
    const enc = this.device.createCommandEncoder();
    enc.clearBuffer(b, 0, b.size);
    this.device.queue.submit([enc.finish()]);
  }

  async readBuffer(b: GPUBuffer): Promise<ArrayBuffer> {
    const staging = this.device.createBuffer({
      size: b.size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const enc = this.device.createCommandEncoder();
    enc.copyBufferToBuffer(b, 0, staging, 0, b.size);
    this.device.queue.submit([enc.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const copy = staging.getMappedRange().slice(0);
    staging.unmap();
    staging.destroy();
    return copy;
  }

  async readSnapshot(): Promise<GpuSnapshot> {
    const electronBuf = await this.readBuffer(this.buffers.electrons);
    const nucleusBuf = await this.readBuffer(this.buffers.nuclei);
    const slotOccBuf = await this.readBuffer(this.buffers.slotOccupant);
    const fieldEbBuf = await this.readBuffer(this.buffers.fieldEB);
    const fieldJBuf = await this.readBuffer(this.buffers.fieldJ);
    const rhoBuf = await this.readBuffer(this.buffers.rho);
    const phiBuf = await this.readBuffer(this.buffers.phi);
    const stepStateBuf = await this.readBuffer(this.buffers.stepState);
    const counterBuf = await this.readBuffer(this.buffers.counterAcc);


    const electrons = unpackElectrons(electronBuf, this.counts.electrons);
    const nuclei = unpackNuclei(nucleusBuf, this.counts.nuclei);
    const slotOccupant = new Int32Array(
      slotOccBuf,
      0,
      2 * this.counts.spots,
    ).slice();

    const eb = new Float32Array(fieldEbBuf);
    const ex = eb.slice(0, this.layout.nEx);
    const ey = eb.slice(this.layout.nEx, this.layout.nEx + this.layout.nEy);
    const bz = eb.slice(
      this.layout.nEx + this.layout.nEy,
      this.layout.nEx + this.layout.nEy + this.layout.nBz,
    );

    const j = new Float32Array(fieldJBuf);
    const jx = j.slice(0, this.layout.nEx);
    const jy = j.slice(this.layout.nEx, this.layout.nEx + this.layout.nEy);

    const r = new Float32Array(rhoBuf);
    const rho = r.slice(0, this.layout.nRho);
    const rhoPad = r.slice(2 * this.layout.nRho, 3 * this.layout.nRho);

    const p = new Float32Array(phiBuf);
    const phi = p.slice(0, this.layout.nRho);

    const stepState = unpackStepState(stepStateBuf);
    const counters = new Int32Array(
      counterBuf,
      0,
      this.params.counterCount,
    ).slice();

    return {
      electrons,
      nuclei,
      slotOccupant,
      ex,
      ey,
      bz,
      jx,
      jy,
      rho,
      rhoPad,
      dx: this.params.dx,
      phi,
      stepState,
      counters,
    };
  }

  destroy(): void {
    for (const buffer of Object.values(this.buffers)) {
      buffer.destroy();
    }
    for (const slot of this.diagnosticRing.slots) {
      slot.buffer.destroy();
    }
  }
}

export function applySnapshot(s: GpuSnapshot, target: SimState): void {
  if (s.electrons.x.length !== target.electrons.count) {
    throw new Error(
      `Electron count mismatch: snapshot has ${s.electrons.x.length}, target has ${target.electrons.count}`,
    );
  }
  if (s.nuclei.x.length !== target.nuclei.count) {
    throw new Error(
      `Nucleus count mismatch: snapshot has ${s.nuclei.x.length}, target has ${target.nuclei.count}`,
    );
  }
  if (s.slotOccupant.length !== target.bonds.slotOccupant.length) {
    throw new Error(
      `Slot count mismatch: snapshot has ${s.slotOccupant.length}, target has ${target.bonds.slotOccupant.length}`,
    );
  }
  if (
    s.ex.length !== target.grid.ex.length ||
    s.ey.length !== target.grid.ey.length ||
    s.bz.length !== target.grid.bz.length ||
    s.jx.length !== target.grid.jx.length ||
    s.jy.length !== target.grid.jy.length ||
    s.rho.length !== target.grid.rho.length
  ) {
    throw new Error('Grid field dimension mismatch');
  }
  if (s.counters.length < target.crossingCounters.length) {
    throw new Error(
      `Crossing counter count mismatch: snapshot has ${s.counters.length}, target has ${target.crossingCounters.length}`,
    );
  }

  // Restore electron arrays
  for (let i = 0; i < target.electrons.count; i++) {
    target.electrons.x[i] = s.electrons.x[i];
    target.electrons.y[i] = s.electrons.y[i];
    target.electrons.vx[i] = s.electrons.vx[i];
    target.electrons.vy[i] = s.electrons.vy[i];
    target.electrons.bound[i] = s.electrons.bound[i];
    target.electrons.slot[i] = s.electrons.slot[i];
  }

  // Restore nucleus arrays
  for (let k = 0; k < target.nuclei.count; k++) {
    target.nuclei.x[k] = s.nuclei.x[k];
    target.nuclei.y[k] = s.nuclei.y[k];
    target.nuclei.vx[k] = s.nuclei.vx[k];
    target.nuclei.vy[k] = s.nuclei.vy[k];
  }

  // Restore slot occupant
  target.bonds.slotOccupant.set(s.slotOccupant);

  // Restore fields
  target.grid.ex.set(s.ex);
  target.grid.ey.set(s.ey);
  target.grid.bz.set(s.bz);
  target.grid.jx.set(s.jx);
  target.grid.jy.set(s.jy);
  target.grid.rho.set(s.rho);
  if (target.padRho) {
    if (s.rhoPad && s.rhoPad.length === target.padRho.length) {
      target.padRho.set(s.rhoPad);
    } else {
      target.padRho.fill(0);
    }
  }
  if (s.phi && s.phi.length === target.grid.phi.length) {
    target.grid.phi.set(s.phi);
  }

  // Restore crossing counters
  for (let k = 0; k < target.crossingCounters.length; k++) {
    target.crossingCounters[k].electronCount = s.counters[k];
  }

  // Restore pump state
  target.pump.setState({
    smoothedVoltage: s.stepState.smoothedVoltage,
    hasSmoothed: s.stepState.hasSmoothed !== 0,
    lastTransferStep: s.stepState.lastTransferStep,
    transfers: s.stepState.transfers,
  });

  // Restore step count and simulation time
  target.stepCount = s.stepState.step;
  target.time = s.stepState.step * target.world.dt;
}
