/**
 * @module src/webgpu/layout.ts — Packs and unpacks host TypedArrays to and from 16-byte aligned std430/std140 WebGPU buffer layouts.
 * @scope Owns byte stride constants (`ELECTRON_STRIDE = 32`, `NUCLEUS_STRIDE = 64`, `SPOT_STRIDE = 32`, `SIM_PARAMS_SIZE = 144`, `STEP_STATE_SIZE = 32`, `MAX_PROBES = 16`, `PROBE_DEF_STRIDE = 32`, `PROBE_DEFS_SIZE = 512`, `PROBE_RESULTS_SIZE = 512`, `DIAGNOSTIC_STAGING_SIZE = 544`), `fieldLayout`, and binary packing/unpacking functions.
 * @anti-scope Must never allocate WebGPU device objects (`GPUBuffer`, `GPUDevice`); must never import UI or DOM modules; must never define struct strides that are not exact multiples of 16 bytes.
 * @invariants
 * - THE layout module SHALL align every struct stride (`ELECTRON_STRIDE`, `NUCLEUS_STRIDE`, `SPOT_STRIDE`, `SIM_PARAMS_SIZE`, `COUNTER_LINES_SIZE`, `MATERIAL_TABLE_SIZE`, `STEP_STATE_SIZE`, `PROBE_DEF_STRIDE`) to an exact multiple of 16 bytes matching `WGSL_STRUCTS`.
 * - WHEN `packElectrons`, `packNuclei`, `packSimParams`, `packStepState`, or `packProbeDefs` is followed by its corresponding `unpack*` function, THE layout module SHALL round-trip all `f32`, `i32`, and `u32` fields losslessly in little-endian byte order.
 * - WHEN `unpackDiagnostics` is called with a 544-byte staging buffer (or legacy 288-byte buffer), THE layout module SHALL unpack the 16 scalar probe readings (`probeResults`), the raw `vec4<f32>` array (`rawResults`), the 8 `i32` counter accumulators (`counters`), and the 32-point spatial `(phi, eTangential)` band profile (`bandProfile`, length 64).
 * - THE layout module SHALL pack `SimParams._pad0` as the flag word defined by `packSimFlags` (bit 0 `usePinnedPhi`, bits 1-5 regime overrides relative to `coreRadius > 0.3001`, bit 6 + bits 8-23 `wallRestitution`, bit 7 `pumpReverseRegulation`, bit 24 `hasElectrodes`, bit 25 `contactUnsticking`, bit 26 `pumpInteriorReplenish`), so params whose regime equals the default and whose absolute bits 0, 7, 24, 25 and 26 are clear pack as `0`, and WHEN `packProbeDefs` packs a voltmeter without an explicit `samples` count, SHALL default `samples` to `voltmeterSampleCount(segmentLength)`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0007-fixed-point-atomic-accumulation-in-wgsl.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { Electrons, Nuclei } from '../sim/particles.js';
import type { BondTopology } from '../sim/bonds.js';
import { MATERIALS, type MaterialCode } from '../sim/materials.js';
import { voltmeterSampleCount } from '../sim/diagnostics.js';

export const ELECTRON_STRIDE = 32;
export const NUCLEUS_STRIDE = 64;
export const SPOT_STRIDE = 32;
export const SIM_PARAMS_SIZE = 144;
export const SIM_PARAMS_USE_PINNED_PHI_OFFSET = 136;
export const COUNTER_LINES_SIZE = 128;
export const MATERIAL_TABLE_SIZE = 144;
export const STEP_STATE_SIZE = 32;
export const MAX_PROBES = 16;
export const PROBE_DEF_STRIDE = 32;
export const PROBE_DEFS_SIZE = MAX_PROBES * PROBE_DEF_STRIDE; // 512 bytes
export const PROBE_RESULTS_SIZE = 512; // 32 vec4<f32> slots * 16 bytes = 512 bytes (slots 0..15: probes, slots 16..31: 32-pt band profile)
export const COUNTER_ACC_SIZE = 32; // 8 counters * 4 bytes = 32 bytes
export const DIAGNOSTIC_STAGING_SIZE = PROBE_RESULTS_SIZE + COUNTER_ACC_SIZE; // 544 bytes

export const PROBE_KIND_NONE = 0;
export const PROBE_KIND_VOLTMETER = 1;
export const PROBE_KIND_AMMETER = 2;
export const PROBE_KIND_THERMOMETER = 3;

export interface FieldLayout {
  nx: number;
  ny: number;
  nEx: number;
  nEy: number;
  nBz: number;
  nRho: number;
}

export function fieldLayout(nx: number, ny: number): FieldLayout {
  return {
    nx,
    ny,
    nEx: nx * (ny + 1),
    nEy: (nx + 1) * ny,
    nBz: nx * ny,
    nRho: (nx + 1) * (ny + 1),
  };
}

export interface SimParamsValues {
  sceneW: number;
  sceneH: number;
  nx: number;
  ny: number;
  electronCount: number;
  nucleusCount: number;
  spotCount: number;
  seed: number;
  dx: number;
  dt: number;
  c: number;
  eps0: number;
  electronMass: number;
  nucleusSpring: number;
  coreRepulsion: number;
  coreRadius: number;
  latticeMode: number;
  boundary: number;
  sourceOn: number;
  switchOpen: number;
  surroundingsT: number;
  heatExchangeRate: number;
  sourceVoltage: number;
  pumpRate: number;
  externalEx: number;
  externalEy: number;
  captureRadius: number;
  counterCount: number;
  minusCentroid: readonly [number, number] | [number, number];
  plusCentroid: readonly [number, number] | [number, number];
  minusSiteCount: number;
  plusSiteCount: number;
  usePinnedPhi?: number;
  fermiPressure?: number;
  dampedWall?: boolean;
  mirrorBoundaryCore?: boolean;
  wallRestitution?: number;
  ribbonTransfer?: boolean;
  dirichletRelaxation?: boolean;
  junctionBarriers?: boolean;
  /** PSU pump: reverse-biased p-n junction target regulation (flag bit 7). */
  pumpReverseRegulation?: boolean;
  /** Whether the scene has any electrodes (flag bit 24). */
  hasElectrodes?: boolean;
  /** Contact-edge localRho unsticking boost (flag bit 25; defaults from fermiPressure > 0). */
  contactUnsticking?: boolean;
  /** PSU pump minus-pad interior replenishment (flag bit 26; defaults from fermiPressure > 0). */
  pumpInteriorReplenish?: boolean;
}

/**
 * Bit layout of the `SimParams._pad0` word (byte offset 136), a.k.a. the
 * regime/pin flag word. Regime bits are stored as OVERRIDES relative to the
 * legacy default regime `coreRadius > 0.3001`, so a params block whose regime
 * flags all equal that default packs as `0` (plus any absolute bit that is set:
 * 0, 7, 24, 25 or 26).
 * - bit 0: `usePinnedPhi` (electrode Dirichlet targets come from `pinPhi`).
 * - bit 1..5: `dampedWall`, `mirrorBoundaryCore`, `ribbonTransfer`,
 *   `dirichletRelaxation`, `junctionBarriers` differ from the default regime.
 * - bit 6: custom `wallRestitution` present; bits 8..23 hold it as
 *   `round(clamp(r, 0, 1) * 65535)`.
 * - bit 7: `pumpReverseRegulation` (absolute, not an override).
 * - bit 24: `hasElectrodes` (absolute, not an override; scene has at least one electrode).
 * - bit 25: `contactUnsticking` (absolute, not an override; defaults from `fermiPressure > 0`).
 * - bit 26: `pumpInteriorReplenish` (absolute, not an override; defaults from `fermiPressure > 0`).
 * Mirrored by the `param*()` WGSL helpers in `WGSL_GROUP0`.
 */
export const SIM_FLAG_PINNED_PHI = 1 << 0;
export const SIM_FLAG_DAMPED_WALL = 1 << 1;
export const SIM_FLAG_MIRROR_BOUNDARY_CORE = 1 << 2;
export const SIM_FLAG_RIBBON_TRANSFER = 1 << 3;
export const SIM_FLAG_DIRICHLET_RELAXATION = 1 << 4;
export const SIM_FLAG_JUNCTION_BARRIERS = 1 << 5;
export const SIM_FLAG_WALL_RESTITUTION = 1 << 6;
export const SIM_FLAG_PUMP_REVERSE_REGULATION = 1 << 7;
export const SIM_FLAG_WALL_RESTITUTION_SHIFT = 8;
export const SIM_FLAG_HAS_ELECTRODES = 1 << 24;
export const SIM_FLAG_CONTACT_UNSTICKING = 1 << 25;
export const SIM_FLAG_PUMP_INTERIOR_REPLENISH = 1 << 26;

function defaultRegimeOf(coreRadius: number): boolean {
  return Math.fround(coreRadius) > 0.3001;
}

export function packSimFlags(v: SimParamsValues): number {
  const def = defaultRegimeOf(v.coreRadius);
  let flags = v.usePinnedPhi ? SIM_FLAG_PINNED_PHI : 0;
  const damped = v.dampedWall ?? def;
  if (damped !== def) flags |= SIM_FLAG_DAMPED_WALL;
  if ((v.mirrorBoundaryCore ?? def) !== def) flags |= SIM_FLAG_MIRROR_BOUNDARY_CORE;
  if ((v.ribbonTransfer ?? def) !== def) flags |= SIM_FLAG_RIBBON_TRANSFER;
  if ((v.dirichletRelaxation ?? def) !== def) flags |= SIM_FLAG_DIRICHLET_RELAXATION;
  if ((v.junctionBarriers ?? def) !== def) flags |= SIM_FLAG_JUNCTION_BARRIERS;
  const defaultRestitution = damped ? 0.35 : 1.0;
  if (v.wallRestitution !== undefined && v.wallRestitution !== defaultRestitution) {
    const q = Math.round(Math.min(1, Math.max(0, v.wallRestitution)) * 65535);
    flags |= SIM_FLAG_WALL_RESTITUTION | (q << SIM_FLAG_WALL_RESTITUTION_SHIFT);
  }
  if (v.pumpReverseRegulation) flags |= SIM_FLAG_PUMP_REVERSE_REGULATION;
  if (v.hasElectrodes) flags |= SIM_FLAG_HAS_ELECTRODES;
  const fermiOn = (v.fermiPressure ?? 0) > 0;
  if (v.contactUnsticking ?? fermiOn) flags |= SIM_FLAG_CONTACT_UNSTICKING;
  if (v.pumpInteriorReplenish ?? fermiOn) flags |= SIM_FLAG_PUMP_INTERIOR_REPLENISH;
  return flags >>> 0;
}

export function packSimParams(v: SimParamsValues): ArrayBuffer {
  const buf = new ArrayBuffer(SIM_PARAMS_SIZE);
  const dv = new DataView(buf);
  dv.setUint32(0, v.sceneW, true);
  dv.setUint32(4, v.sceneH, true);
  dv.setUint32(8, v.nx, true);
  dv.setUint32(12, v.ny, true);
  dv.setUint32(16, v.electronCount, true);
  dv.setUint32(20, v.nucleusCount, true);
  dv.setUint32(24, v.spotCount, true);
  dv.setUint32(28, v.seed >>> 0, true);
  dv.setFloat32(32, v.dx, true);
  dv.setFloat32(36, v.dt, true);
  dv.setFloat32(40, v.c, true);
  dv.setFloat32(44, v.eps0, true);
  dv.setFloat32(48, v.electronMass, true);
  dv.setFloat32(52, v.nucleusSpring, true);
  dv.setFloat32(56, v.coreRepulsion, true);
  dv.setFloat32(60, v.coreRadius, true);
  dv.setUint32(64, v.latticeMode, true);
  dv.setUint32(68, v.boundary, true);
  dv.setUint32(72, v.sourceOn, true);
  dv.setUint32(76, v.switchOpen, true);
  dv.setFloat32(80, v.surroundingsT, true);
  dv.setFloat32(84, v.heatExchangeRate, true);
  dv.setFloat32(88, v.sourceVoltage, true);
  dv.setUint32(92, v.pumpRate, true);
  dv.setFloat32(96, v.externalEx, true);
  dv.setFloat32(100, v.externalEy, true);
  dv.setUint32(104, v.captureRadius, true);
  dv.setUint32(108, v.counterCount, true);
  dv.setFloat32(112, v.minusCentroid[0], true);
  dv.setFloat32(116, v.minusCentroid[1], true);
  dv.setFloat32(120, v.plusCentroid[0], true);
  dv.setFloat32(124, v.plusCentroid[1], true);
  dv.setUint32(128, v.minusSiteCount, true);
  dv.setUint32(132, v.plusSiteCount, true);
  dv.setUint32(SIM_PARAMS_USE_PINNED_PHI_OFFSET, packSimFlags(v), true); // _pad0: pin + regime flag word
  dv.setFloat32(140, v.fermiPressure ?? 0, true);
  return buf;
}

export function unpackSimParams(b: ArrayBuffer): SimParamsValues {
  const dv = new DataView(b);
  const flags = dv.getUint32(SIM_PARAMS_USE_PINNED_PHI_OFFSET, true);
  const usePinnedPhi = flags & SIM_FLAG_PINNED_PHI;
  const fermiPressure = dv.getFloat32(140, true);
  const coreRadius = dv.getFloat32(60, true);
  const def = coreRadius > 0.3001;
  const flag = (bit: number): boolean => def !== ((flags & bit) !== 0);
  const dampedWall = flag(SIM_FLAG_DAMPED_WALL);
  const wallRestitution =
    (flags & SIM_FLAG_WALL_RESTITUTION) !== 0
      ? ((flags >>> SIM_FLAG_WALL_RESTITUTION_SHIFT) & 0xffff) / 65535
      : dampedWall
        ? 0.35
        : 1.0;
  const result: SimParamsValues = {
    sceneW: dv.getUint32(0, true),
    sceneH: dv.getUint32(4, true),
    nx: dv.getUint32(8, true),
    ny: dv.getUint32(12, true),
    electronCount: dv.getUint32(16, true),
    nucleusCount: dv.getUint32(20, true),
    spotCount: dv.getUint32(24, true),
    seed: dv.getUint32(28, true),
    dx: dv.getFloat32(32, true),
    dt: dv.getFloat32(36, true),
    c: dv.getFloat32(40, true),
    eps0: dv.getFloat32(44, true),
    electronMass: dv.getFloat32(48, true),
    nucleusSpring: dv.getFloat32(52, true),
    coreRepulsion: dv.getFloat32(56, true),
    coreRadius: dv.getFloat32(60, true),
    latticeMode: dv.getUint32(64, true),
    boundary: dv.getUint32(68, true),
    sourceOn: dv.getUint32(72, true),
    switchOpen: dv.getUint32(76, true),
    surroundingsT: dv.getFloat32(80, true),
    heatExchangeRate: dv.getFloat32(84, true),
    sourceVoltage: dv.getFloat32(88, true),
    pumpRate: dv.getUint32(92, true),
    externalEx: dv.getFloat32(96, true),
    externalEy: dv.getFloat32(100, true),
    captureRadius: dv.getUint32(104, true),
    counterCount: dv.getUint32(108, true),
    minusCentroid: [dv.getFloat32(112, true), dv.getFloat32(116, true)],
    plusCentroid: [dv.getFloat32(120, true), dv.getFloat32(124, true)],
    minusSiteCount: dv.getUint32(128, true),
    plusSiteCount: dv.getUint32(132, true),
    fermiPressure,
    dampedWall,
    mirrorBoundaryCore: flag(SIM_FLAG_MIRROR_BOUNDARY_CORE),
    wallRestitution,
    ribbonTransfer: flag(SIM_FLAG_RIBBON_TRANSFER),
    dirichletRelaxation: flag(SIM_FLAG_DIRICHLET_RELAXATION),
    junctionBarriers: flag(SIM_FLAG_JUNCTION_BARRIERS),
    contactUnsticking: (flags & SIM_FLAG_CONTACT_UNSTICKING) !== 0,
    pumpInteriorReplenish: (flags & SIM_FLAG_PUMP_INTERIOR_REPLENISH) !== 0,
  };
  if (usePinnedPhi !== 0) {
    result.usePinnedPhi = usePinnedPhi;
  }
  if ((flags & SIM_FLAG_PUMP_REVERSE_REGULATION) !== 0) {
    result.pumpReverseRegulation = true;
  }
  if ((flags & SIM_FLAG_HAS_ELECTRODES) !== 0) {
    result.hasElectrodes = true;
  }
  return result;
}

export interface ElectronArrays {
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  oldX: Float32Array;
  oldY: Float32Array;
  bound: Uint32Array;
  slot: Int32Array;
}

export function packElectrons(
  e: Electrons,
  oldX?: ArrayLike<number>,
  oldY?: ArrayLike<number>,
): ArrayBuffer {
  const count = e.count;
  const buf = new ArrayBuffer(count * ELECTRON_STRIDE);
  const dv = new DataView(buf);
  for (let i = 0; i < count; i++) {
    const offset = i * ELECTRON_STRIDE;
    dv.setFloat32(offset + 0, e.x[i], true);
    dv.setFloat32(offset + 4, e.y[i], true);
    dv.setFloat32(offset + 8, e.vx[i], true);
    dv.setFloat32(offset + 12, e.vy[i], true);
    dv.setFloat32(offset + 16, oldX !== undefined ? oldX[i] : e.x[i], true);
    dv.setFloat32(offset + 20, oldY !== undefined ? oldY[i] : e.y[i], true);
    dv.setUint32(offset + 24, e.bound[i], true);
    dv.setInt32(offset + 28, e.slot[i], true);
  }
  return buf;
}

export function unpackElectrons(b: ArrayBuffer, count: number): ElectronArrays {
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const oldX = new Float32Array(count);
  const oldY = new Float32Array(count);
  const bound = new Uint32Array(count);
  const slot = new Int32Array(count);

  const dv = new DataView(b);
  for (let i = 0; i < count; i++) {
    const offset = i * ELECTRON_STRIDE;
    x[i] = dv.getFloat32(offset + 0, true);
    y[i] = dv.getFloat32(offset + 4, true);
    vx[i] = dv.getFloat32(offset + 8, true);
    vy[i] = dv.getFloat32(offset + 12, true);
    oldX[i] = dv.getFloat32(offset + 16, true);
    oldY[i] = dv.getFloat32(offset + 20, true);
    bound[i] = dv.getUint32(offset + 24, true);
    slot[i] = dv.getInt32(offset + 28, true);
  }

  return { x, y, vx, vy, oldX, oldY, bound, slot };
}

export interface NucleusArrays {
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  siteX: Float32Array;
  siteY: Float32Array;
  oldX: Float32Array;
  oldY: Float32Array;
  charge: Float32Array;
  mass: Float32Array;
  siteIndex: Uint32Array;
  contactShielded?: Uint32Array;
  spots: Int32Array;
}

export function packNuclei(
  n: Nuclei,
  spotsOfNucleus: Int32Array,
  oldX?: ArrayLike<number>,
  oldY?: ArrayLike<number>,
): ArrayBuffer {
  const count = n.count;
  const buf = new ArrayBuffer(count * NUCLEUS_STRIDE);
  const dv = new DataView(buf);
  const shielded = n.contactShielded;
  for (let k = 0; k < count; k++) {
    const offset = k * NUCLEUS_STRIDE;
    dv.setFloat32(offset + 0, n.x[k], true);
    dv.setFloat32(offset + 4, n.y[k], true);
    dv.setFloat32(offset + 8, n.vx[k], true);
    dv.setFloat32(offset + 12, n.vy[k], true);
    dv.setFloat32(offset + 16, n.siteX[k], true);
    dv.setFloat32(offset + 20, n.siteY[k], true);
    dv.setFloat32(offset + 24, oldX !== undefined ? oldX[k] : n.x[k], true);
    dv.setFloat32(offset + 28, oldY !== undefined ? oldY[k] : n.y[k], true);
    dv.setFloat32(offset + 32, n.charge[k], true);
    dv.setFloat32(offset + 36, n.mass[k], true);
    dv.setUint32(offset + 40, n.site[k] >>> 0, true);
    dv.setUint32(offset + 44, shielded && shielded[k] ? 1 : 0, true); // contactShielded
    dv.setInt32(offset + 48, spotsOfNucleus[4 * k + 0], true);
    dv.setInt32(offset + 52, spotsOfNucleus[4 * k + 1], true);
    dv.setInt32(offset + 56, spotsOfNucleus[4 * k + 2], true);
    dv.setInt32(offset + 60, spotsOfNucleus[4 * k + 3], true);
  }
  return buf;
}

export function unpackNuclei(b: ArrayBuffer, count: number): NucleusArrays {
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const siteX = new Float32Array(count);
  const siteY = new Float32Array(count);
  const oldX = new Float32Array(count);
  const oldY = new Float32Array(count);
  const charge = new Float32Array(count);
  const mass = new Float32Array(count);
  const siteIndex = new Uint32Array(count);
  const contactShielded = new Uint32Array(count);
  const spots = new Int32Array(count * 4);

  const dv = new DataView(b);
  for (let k = 0; k < count; k++) {
    const offset = k * NUCLEUS_STRIDE;
    x[k] = dv.getFloat32(offset + 0, true);
    y[k] = dv.getFloat32(offset + 4, true);
    vx[k] = dv.getFloat32(offset + 8, true);
    vy[k] = dv.getFloat32(offset + 12, true);
    siteX[k] = dv.getFloat32(offset + 16, true);
    siteY[k] = dv.getFloat32(offset + 20, true);
    oldX[k] = dv.getFloat32(offset + 24, true);
    oldY[k] = dv.getFloat32(offset + 28, true);
    charge[k] = dv.getFloat32(offset + 32, true);
    mass[k] = dv.getFloat32(offset + 36, true);
    siteIndex[k] = dv.getUint32(offset + 40, true);
    contactShielded[k] = dv.getUint32(offset + 44, true);
    spots[4 * k + 0] = dv.getInt32(offset + 48, true);
    spots[4 * k + 1] = dv.getInt32(offset + 52, true);
    spots[4 * k + 2] = dv.getInt32(offset + 56, true);
    spots[4 * k + 3] = dv.getInt32(offset + 60, true);
  }

  return { x, y, vx, vy, siteX, siteY, oldX, oldY, charge, mass, siteIndex, contactShielded, spots };
}

export function packSpots(t: BondTopology): ArrayBuffer {
  const count = t.spotCount;
  const buf = new ArrayBuffer(count * SPOT_STRIDE);
  const dv = new DataView(buf);
  for (let s = 0; s < count; s++) {
    const offset = s * SPOT_STRIDE;
    dv.setInt32(offset + 0, t.spotA[s], true);
    dv.setInt32(offset + 4, t.spotB[s], true);
    dv.setUint32(offset + 8, t.spotDir[s], true);
    dv.setUint32(offset + 12, t.spotCapacity[s], true);
    dv.setFloat32(offset + 16, t.spotStiffness[s], true);
    dv.setFloat32(offset + 20, t.spotFreeingEnergy[s], true);
    dv.setUint32(offset + 24, 0, true); // _pad0
    dv.setUint32(offset + 28, 0, true); // _pad1
  }
  return buf;
}

export interface UnpackedMaterialSpec {
  energyOffset: number;
  bondStiffness: number;
  bindingEnergy: number;
  hasNucleus: boolean;
  bondSlots: number;
  valenceElectrons: number;
}

export function packMaterialFlagsAndValence(
  hasNucleus: boolean,
  bondSlots: number,
  valenceElectrons: number,
): number {
  const nucBit = hasNucleus ? 1 : 0;
  const slotsBits = Math.max(0, Math.min(7, Math.round(bondSlots))) & 0x7;
  const valBits = Math.max(0, Math.min(7, Math.round(valenceElectrons))) & 0x7;
  return nucBit | (slotsBits << 1) | (valBits << 4);
}

export function unpackMaterialFlagsAndValence(packed: number): {
  hasNucleus: boolean;
  bondSlots: number;
  valenceElectrons: number;
} {
  const word = Math.round(packed) >>> 0;
  return {
    hasNucleus: (word & 1) !== 0,
    bondSlots: (word >>> 1) & 0x7,
    valenceElectrons: (word >>> 4) & 0x7,
  };
}

export function packMaterialTable(): ArrayBuffer {
  const buf = new ArrayBuffer(MATERIAL_TABLE_SIZE);
  const dv = new DataView(buf);
  for (let code = 0; code < 9; code++) {
    const mat = MATERIALS[code as MaterialCode];
    const offset = code * 16;
    const energyOffset = mat?.energyOffset ?? 0;
    const bondStiffness = (mat?.bondSlots ?? 0) > 0 ? (mat?.bondStiffness ?? 0) : 0;
    const bindingEnergy = mat?.bindingEnergy ?? 0;
    const packedFlagsAndValence = packMaterialFlagsAndValence(
      Boolean(mat?.hasNucleus),
      mat?.bondSlots ?? 0,
      mat?.valenceElectrons ?? 0,
    );

    dv.setFloat32(offset + 0, energyOffset, true);
    dv.setFloat32(offset + 4, bondStiffness, true);
    dv.setFloat32(offset + 8, bindingEnergy, true);
    dv.setFloat32(offset + 12, packedFlagsAndValence, true);
  }
  return buf;
}

export function unpackMaterialTable(b: ArrayBuffer): UnpackedMaterialSpec[] {
  const dv = new DataView(b);
  const out: UnpackedMaterialSpec[] = [];
  for (let code = 0; code < 9; code++) {
    const offset = code * 16;
    const energyOffset = dv.getFloat32(offset + 0, true);
    const bondStiffness = dv.getFloat32(offset + 4, true);
    const bindingEnergy = dv.getFloat32(offset + 8, true);
    const packed = dv.getFloat32(offset + 12, true);
    const flags = unpackMaterialFlagsAndValence(packed);
    out.push({
      energyOffset,
      bondStiffness,
      bindingEnergy,
      ...flags,
    });
  }
  return out;
}

export function packCounterLines(
  lines: ReadonlyArray<readonly [number, number, number, number]>,
): ArrayBuffer {
  if (lines.length > 8) {
    throw new Error(`packCounterLines supports at most 8 lines, received ${lines.length}`);
  }
  const buf = new ArrayBuffer(COUNTER_LINES_SIZE);
  const dv = new DataView(buf);
  for (let i = 0; i < lines.length; i++) {
    const offset = i * 16;
    const line = lines[i];
    dv.setFloat32(offset + 0, line[0], true);
    dv.setFloat32(offset + 4, line[1], true);
    dv.setFloat32(offset + 8, line[2], true);
    dv.setFloat32(offset + 12, line[3], true);
  }
  return buf;
}

export interface StepStateValues {
  step: number;
  transfers: number;
  lastTransferStep: number;
  hasSmoothed: number;
  smoothedVoltage: number;
  lastVMeas: number;
}

export function packStepState(v: StepStateValues): ArrayBuffer {
  const buf = new ArrayBuffer(STEP_STATE_SIZE);
  const dv = new DataView(buf);
  dv.setUint32(0, v.step, true);
  dv.setUint32(4, v.transfers, true);
  dv.setInt32(8, v.lastTransferStep, true);
  dv.setUint32(12, v.hasSmoothed, true);
  dv.setFloat32(16, v.smoothedVoltage, true);
  dv.setFloat32(20, v.lastVMeas, true);
  dv.setUint32(24, 0, true); // _pad0
  dv.setUint32(28, 0, true); // _pad1
  return buf;
}

export function unpackStepState(b: ArrayBuffer): StepStateValues {
  const dv = new DataView(b);
  return {
    step: dv.getUint32(0, true),
    transfers: dv.getUint32(4, true),
    lastTransferStep: dv.getInt32(8, true),
    hasSmoothed: dv.getUint32(12, true),
    smoothedVoltage: dv.getFloat32(16, true),
    lastVMeas: dv.getFloat32(20, true),
  };
}

export interface GpuProbeDef {
  type: 'voltmeter' | 'ammeter' | 'thermometer' | number;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  ax?: number;
  ay?: number;
  bx?: number;
  by?: number;
  x?: number;
  y?: number;
  rx?: number;
  ry?: number;
  radius?: number;
  counterIndex?: number;
  samples?: number;
}

export function packProbeDefs(
  probes: ReadonlyArray<GpuProbeDef>,
): ArrayBuffer {
  const buf = new ArrayBuffer(PROBE_DEFS_SIZE);
  const dv = new DataView(buf);

  const count = Math.min(probes.length, MAX_PROBES);
  for (let i = 0; i < count; i++) {
    const p = probes[i];
    const offset = i * PROBE_DEF_STRIDE;

    let kind = PROBE_KIND_NONE;
    let x0 = 0;
    let y0 = 0;
    let x1 = 0;
    let y1 = 0;
    let counterIdx = p.counterIndex ?? 0;
    let samples = p.samples ?? 200;

    const typeStr = typeof p.type === 'string' ? p.type.toLowerCase() : '';
    if (p.type === PROBE_KIND_VOLTMETER || typeStr === 'voltmeter') {
      kind = PROBE_KIND_VOLTMETER;
      x0 = p.ax ?? p.x0 ?? 0;
      y0 = p.ay ?? p.y0 ?? 0;
      x1 = p.bx ?? p.x1 ?? 0;
      y1 = p.by ?? p.y1 ?? 0;
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      samples = p.samples ?? voltmeterSampleCount(segLen);
    } else if (p.type === PROBE_KIND_AMMETER || typeStr === 'ammeter') {
      kind = PROBE_KIND_AMMETER;
      x0 = p.x0 ?? 0;
      y0 = p.y0 ?? 0;
      x1 = p.x1 ?? 0;
      y1 = p.y1 ?? 0;
      let sx1 = x1;
      let sy1 = y1;
      if (x0 !== sx1 && y0 !== sy1) {
        if (Math.abs(sx1 - x0) >= Math.abs(sy1 - y0)) {
          sy1 = y0;
        } else {
          sx1 = x0;
        }
      }
      const segLen = Math.hypot(sx1 - x0, sy1 - y0);
      samples = p.samples ?? Math.max(8, Math.ceil(2 * segLen));
    } else if (p.type === PROBE_KIND_THERMOMETER || typeStr === 'thermometer') {
      kind = PROBE_KIND_THERMOMETER;
      if (p.x !== undefined && p.y !== undefined) {
        const rx = p.rx ?? p.radius ?? 2;
        const ry = p.ry ?? p.radius ?? 2;
        x0 = p.x - rx;
        y0 = p.y - ry;
        x1 = p.x + rx;
        y1 = p.y + ry;
      } else {
        x0 = p.x0 ?? 0;
        y0 = p.y0 ?? 0;
        x1 = p.x1 ?? 0;
        y1 = p.y1 ?? 0;
      }
    }

    dv.setFloat32(offset + 0, x0, true);
    dv.setFloat32(offset + 4, y0, true);
    dv.setFloat32(offset + 8, x1, true);
    dv.setFloat32(offset + 12, y1, true);
    dv.setUint32(offset + 16, kind, true);
    dv.setUint32(offset + 20, counterIdx, true);
    dv.setUint32(offset + 24, samples, true);
    dv.setUint32(offset + 28, 0, true); // _pad1
  }

  return buf;
}

export function unpackProbeDefs(b: ArrayBuffer): GpuProbeDef[] {
  const dv = new DataView(b);
  const result: GpuProbeDef[] = [];
  for (let i = 0; i < MAX_PROBES; i++) {
    const offset = i * PROBE_DEF_STRIDE;
    const x0 = dv.getFloat32(offset + 0, true);
    const y0 = dv.getFloat32(offset + 4, true);
    const x1 = dv.getFloat32(offset + 8, true);
    const y1 = dv.getFloat32(offset + 12, true);
    const kind = dv.getUint32(offset + 16, true);
    const counterIdx = dv.getUint32(offset + 20, true);
    const samples = dv.getUint32(offset + 24, true);
    result.push({
      type: kind,
      x0,
      y0,
      x1,
      y1,
      counterIndex: counterIdx,
      samples,
    });
  }
  return result;
}

export interface DecodedDiagnostics {
  probeResults: Float32Array;
  rawResults: Float32Array;
  counters: Int32Array;
  bandProfile?: Float32Array;
  seq?: number;
}

export function unpackDiagnostics(b: ArrayBuffer): DecodedDiagnostics {
  const resultsByteLen =
    b.byteLength >= DIAGNOSTIC_STAGING_SIZE ? PROBE_RESULTS_SIZE : 256;
  const rawResults = new Float32Array(b.slice(0, resultsByteLen));
  const counters = new Int32Array(
    b.slice(resultsByteLen, resultsByteLen + COUNTER_ACC_SIZE),
  );
  const probeResults = new Float32Array(MAX_PROBES);
  for (let i = 0; i < MAX_PROBES; i++) {
    probeResults[i] = rawResults[i * 4];
  }
  const bandProfile = new Float32Array(64);
  if (rawResults.length >= 128) {
    bandProfile.set(rawResults.subarray(64, 128));
  }
  return { probeResults, rawResults, counters, bandProfile };
}

