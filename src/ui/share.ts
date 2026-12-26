// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/share.ts — Experiment state serialization (`v: 1 | 2`), preset FNV-1a fingerprinting (`computePresetHash`), Base64Url run-length encoding (RLE) codec, URL hash sharing, and localStorage persistence.
 * @scope
 * - `SerializedExperimentState`, `SerializedPredictionQuestion`, `SerializedUIProfileOverride`, `STORAGE_KEY`, `LAST_PRESET_KEY`, `KNOWN_LEGACY_WORLD_KEYS`, payload cap constants (`MAX_SCENE_WIDTH`, `MAX_SCENE_HEIGHT`, `MAX_SCENE_CELLS`, `MAX_RLE_RUNS`, `MAX_RLE_BASE64_CHARS`, `MAX_SHARE_HASH_CHARS`, `MAX_EXPERIMENT_JSON_BYTES`, `SHARE_URL_WARN_CHARS`, `MAX_PROBES`, `MAX_SHARE_ELECTRODES`, `MAX_STEPS`, `MAX_CALLOUTS_PER_STEP`, `MAX_CELL_PATCHES_PER_STEP`, `MAX_PROTECT_RECTS_PER_STEP`, `MAX_PREDICTION_OPTIONS`, `MAX_WARMUP_STEPS`, `MAX_TEXT_FIELD_CHARS`, `MAX_LABEL_CHARS`), `sortKeysDeep`, `computePresetHash`, `parseExperimentJson`, and RLE grid compression (`encodeRleBase64Url`, `decodeRleBase64Url`, `serializeScene`, `deserializeScene`, `validateSerializedExperimentState`).
 * - URL `#e=` hash encoding/decoding (`encodeExperimentHash`, `decodeExperimentHash`) and browser `localStorage` persistence (`StorageLike`, `saveStorageState`, `loadStorageState`, `clearStorageState`, `saveLastPresetId`, `loadLastPresetId`).
 * @anti-scope
 * - Must never rely on external backend servers or network APIs for state persistence; all sharing and storage must operate offline-first via URL hashes and `localStorage`.
 * - Must never mutate active simulation state when decoding fails; validation must reject malformed payloads before scene reconstruction.
 * @invariants
 * - THE share module SHALL compress `Scene.materials` (including unified material and dopant codes) via run-length encoding (RLE) and URL-safe Base64 encoding (`encodeRleBase64Url`) so complete custom scenes fit within standard browser `#e=` URL hash limits.
 * - WHEN reconstructing a `Scene` via `deserializeScene` THE share module SHALL decode the RLE material grid, electrode configurations, and switch states deterministically.
 * - WHEN `decodeRleBase64Url(encoded, expectedLength)` runs, THE share module SHALL reject non-integer or out-of-range `expectedLength` (`< 0` or `> MAX_SCENE_CELLS`), reject `encoded.length > MAX_RLE_BASE64_CHARS` and `runCount > MAX_RLE_RUNS`, and pre-scan cumulative run counts (rejecting count `0`, overflow, and underflow) before allocating `new Uint8Array(expectedLength)`.
 * - WHEN `validateSerializedExperimentState` validates a payload, THE share module SHALL accept schema versions `v: 1` and `v: 2` (with optional `presetHash`, `stepIndex`, `materialOverrides`, `surroundingsTemperature`, `activeDockTab`, `scopeMode`, `voltageMapMode`, `scopeAvgSteps`, `scopeTimePerDiv`, and `spotlightRect`), require any top-level or per-step `voltageMapMode` to be `undefined | 'potential' | 'rho'`, validate optional `step.shortLabel` as a string when present (returning `null` for invalid strings/types), require any top-level or per-step `scopeAvgSteps` to be `undefined` or an integer in `[1, 65_536]` and any top-level or per-step `scopeTimePerDiv` to be `undefined` or finite in `(0, 1e6]`, validate optional `uiProfile.voltageRange` as a non-array object with finite `-20 <= min < max <= 20` (returning `null` otherwise), coerce non-finite `worldOverrides.dx` values (`null`, `NaN`, `Infinity`, strings) to `NaN` so `fromSerializedState` can sanitize stale `dx` payloads without dropping the saved canvas, and strip every `KNOWN_LEGACY_WORLD_KEYS` entry from `worldOverrides` before validating it, and reject any other version or malformed field.
 * - WHEN `validateSerializedExperimentState` validates grid, array, string-length, numeric-range, or callout payloads, THE share module SHALL enforce `MAX_SCENE_WIDTH` (`140`), `MAX_SCENE_HEIGHT` (`80`), `MAX_SCENE_CELLS` (`11_200`), array caps (`MAX_PROBES`, `MAX_SHARE_ELECTRODES`, `MAX_STEPS`, `MAX_CALLOUTS_PER_STEP`, `MAX_CELL_PATCHES_PER_STEP`, `MAX_PROTECT_RECTS_PER_STEP`, `MAX_PREDICTION_OPTIONS`), `MAX_LABEL_CHARS`/`MAX_TEXT_FIELD_CHARS` string bounds, finite numeric DoS bounds across probes, electrodes, `materialOverrides`, `worldOverrides`, `warmupSteps`, and scope windows, and SHALL sanitize every step `callout.bodyHtml` copy-on-change with `sanitizeInlineHtml` while verifying its length before and after sanitization without mutating caller input.
 * - WHEN `parseExperimentJson(raw)` or `decodeExperimentHash(hash)` decodes an untrusted payload, THE share module SHALL reject `raw` above `MAX_EXPERIMENT_JSON_BYTES` bytes before `JSON.parse` and reject `hash` lengths above `MAX_SHARE_HASH_CHARS` before slicing or Base64Url decoding.
 * - WHEN `computePresetHash(preset)` is called, THE share module SHALL return a deterministic 8-character lowercase hex 32-bit FNV-1a hash over the recursively key-sorted JSON of the preset's scene, probes, steps, guidance, prediction, UI profile, `worldOverrides`, title, and subtitle.
 * - IF a `#e=` URL hash or `localStorage` payload is malformed or fails `validateSerializedExperimentState` THEN THE share module SHALL return `null` gracefully without throwing unhandled exceptions or corrupting the active simulation.
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { Scene, ElectrodeConfig, MaterialCode } from '../sim/scene.js';
import { sanitizeInlineHtml } from './sanitizeHtml.js';
import type { MaterialPatch } from '../sim/materials.js';
import type { WorldSettings } from '../sim/world.js';
import type { ExperimentPreset, LessonStep } from './experiments.js';
import type { VoltageMapMode } from './layers.js';
import type { Probe } from './probes.js';

export { packLayerFlags } from './layers.js';

export const STORAGE_KEY = 'electron-canvas:experiment-state:v2';
export const LAST_PRESET_KEY = 'electron-canvas:last-preset';

export const MAX_SCENE_WIDTH = 140;
export const MAX_SCENE_HEIGHT = 80;
export const MAX_SCENE_CELLS = MAX_SCENE_WIDTH * MAX_SCENE_HEIGHT;
export const MAX_RLE_RUNS = MAX_SCENE_CELLS;
export const MAX_RLE_BASE64_CHARS = 30_000;
export const MAX_SHARE_HASH_CHARS = 65_536;
export const MAX_EXPERIMENT_JSON_BYTES = 262_144;
export const SHARE_URL_WARN_CHARS = 8_192;
export const MAX_PROBES = 16;
export const MAX_SHARE_ELECTRODES = 15;
export const MAX_STEPS = 64;
export const MAX_CALLOUTS_PER_STEP = 16;
export const MAX_CELL_PATCHES_PER_STEP = 64;
export const MAX_PROTECT_RECTS_PER_STEP = 64;
export const MAX_PREDICTION_OPTIONS = 8;
export const MAX_WARMUP_STEPS = 4_000;
export const MAX_TEXT_FIELD_CHARS = 8_192;
export const MAX_LABEL_CHARS = 256;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface SerializedPredictionQuestion {
  prompt: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
}

export interface SerializedUIProfileOverride {
  showVoltageSlider?: boolean;
  showGateVoltageSlider?: boolean;
  showTempSlider?: boolean;
  showSwitchToggle?: boolean;
  showWorldSettings?: boolean;
  showProbes?: boolean;
  allowedBrushes?: readonly string[];
  allowedLayers?: readonly string[];
  voltageRange?: { min: number; max: number };
}

export interface SerializedExperimentState {
  v: 1 | 2;
  presetId: string;
  presetHash?: string;
  stepIndex?: number | null;
  materialOverrides?: Partial<Record<MaterialCode, MaterialPatch>>;
  surroundingsTemperature?: number;
  activeDockTab?: 'scope' | 'band';
  scopeMode?: 'yt' | 'xy';
  voltageMapMode?: VoltageMapMode;
  scopeAvgSteps?: number;
  scopeTimePerDiv?: number;
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  title?: string;
  subtitle?: string;
  scene: {
    w: number;
    h: number;
    seed: number;
    vSrc: number;
    on: boolean;
    sw: boolean;
    fb: 'absorbing' | 'conducting';
    /** RLE + base64url encoded materials Uint8Array */
    m: string;
    electrodes?: ElectrodeConfig[];
  };
  layers: number; // bitmask
  probes: Probe[];
  guidance?: string;
  prediction?: SerializedPredictionQuestion | null;
  uiProfile?: SerializedUIProfileOverride;
  unlockAll?: boolean;
  worldOverrides?: Partial<WorldSettings>;
  defaultGateVoltage?: number;
  steps?: LessonStep[];
}

/**
 * Converts a Uint8Array into a URL-safe Base64 string without padding.
 * Compatible with both Node.js and browser environments using standard btoa.
 */
function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let binary = '';
  const len = bytes.length;
  const CHUNK_SIZE = 4096;
  for (let i = 0; i < len; i += CHUNK_SIZE) {
    const end = Math.min(len, i + CHUNK_SIZE);
    const chunk = bytes.subarray(i, end);
    binary += String.fromCharCode(...chunk);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Converts a URL-safe Base64 string into a Uint8Array.
 * Compatible with both Node.js and browser environments using standard atob.
 */
function base64UrlToUint8Array(base64Url: string): Uint8Array {
  if (!base64Url) return new Uint8Array(0);
  if (!/^[A-Za-z0-9_-]*$/.test(base64Url)) {
    throw new Error('Invalid base64url character sequence');
  }
  let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const mod4 = base64.length % 4;
  if (mod4 === 2) {
    base64 += '==';
  } else if (mod4 === 3) {
    base64 += '=';
  } else if (mod4 === 1) {
    throw new Error('Invalid base64 string length');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Run-length encodes a Uint8Array and converts the result to a base64url string.
 * Consecutive identical bytes (up to 255) are packed into pairs of [count, value].
 */
export function encodeRleBase64Url(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const rle: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const val = bytes[i];
    let run = 1;
    while (i + run < bytes.length && bytes[i + run] === val && run < 255) {
      run++;
    }
    rle.push(run, val);
    i += run;
  }
  return uint8ArrayToBase64Url(new Uint8Array(rle));
}

/**
 * Decodes a base64url-encoded run-length byte stream back into a Uint8Array of expectedLength bytes.
 * Throws an Error if the decoded length does not match expectedLength or if the stream is malformed.
 */
export function decodeRleBase64Url(encoded: string, expectedLength: number): Uint8Array {
  if (
    !Number.isInteger(expectedLength) ||
    expectedLength < 0 ||
    expectedLength > MAX_SCENE_CELLS
  ) {
    throw new Error(
      `Invalid expectedLength ${expectedLength}: must be an integer in [0, ${MAX_SCENE_CELLS}]`,
    );
  }
  if (expectedLength === 0) {
    if (encoded.length === 0) return new Uint8Array(0);
    throw new Error(`Expected 0 bytes, but encoded string was non-empty`);
  }
  if (encoded.length === 0 && expectedLength > 0) {
    throw new Error(`Expected ${expectedLength} bytes, but encoded string was empty`);
  }
  if (encoded.length > MAX_RLE_BASE64_CHARS) {
    throw new Error(
      `Encoded RLE payload too large: ${encoded.length} chars exceeds ${MAX_RLE_BASE64_CHARS}`,
    );
  }
  const rleBytes = base64UrlToUint8Array(encoded);
  if (rleBytes.length % 2 !== 0) {
    throw new Error(`Invalid RLE byte stream: odd length ${rleBytes.length}`);
  }
  const runCount = rleBytes.length / 2;
  if (runCount > MAX_RLE_RUNS) {
    throw new Error(`Invalid RLE run count ${runCount}: exceeds ${MAX_RLE_RUNS}`);
  }
  let totalDecoded = 0;
  for (let i = 0; i < rleBytes.length; i += 2) {
    const count = rleBytes[i];
    if (count === 0) {
      throw new Error('Invalid RLE run length 0');
    }
    totalDecoded += count;
    if (totalDecoded > expectedLength) {
      throw new Error(`RLE decode overflow: expected ${expectedLength}, got at least ${totalDecoded}`);
    }
  }
  if (totalDecoded !== expectedLength) {
    throw new Error(`RLE decode underflow: expected ${expectedLength}, got ${totalDecoded}`);
  }
  const out = new Uint8Array(expectedLength);
  let outIdx = 0;
  for (let i = 0; i < rleBytes.length; i += 2) {
    const count = rleBytes[i];
    const val = rleBytes[i + 1];
    out.fill(val, outIdx, outIdx + count);
    outIdx += count;
  }
  return out;
}

/**
 * Helper to serialize a Scene object into its serialized compact representation.
 */
export function serializeScene(scene: Scene): SerializedExperimentState['scene'] {
  const s: SerializedExperimentState['scene'] = {
    w: scene.width,
    h: scene.height,
    seed: scene.seed,
    vSrc: scene.source.voltage,
    on: scene.source.on,
    sw: scene.switchOpen,
    fb: scene.fieldBoundary,
    m: encodeRleBase64Url(scene.materials),
  };
  if (scene.electrodes && scene.electrodes.length > 0) {
    s.electrodes = scene.electrodes.map((e) => ({ ...e }));
  }
  return s;
}

/**
 * Helper to deserialize a Scene object from its serialized representation.
 */
export function deserializeScene(serialized: SerializedExperimentState['scene']): Scene {
  const materials = decodeRleBase64Url(serialized.m, serialized.w * serialized.h);
  const sc: Scene = {
    width: serialized.w,
    height: serialized.h,
    materials,
    seed: serialized.seed,
    source: {
      voltage: serialized.vSrc,
      on: serialized.on,
    },
    switchOpen: serialized.sw,
    fieldBoundary: serialized.fb,
  };
  if (serialized.electrodes && Array.isArray(serialized.electrodes)) {
    sc.electrodes = serialized.electrodes.map((e) => ({ ...e }));
  }
  return sc;
}

/**
 * Validates a parsed JSON object against the SerializedExperimentState schema (supporting grids up to `MAX_SCENE_WIDTH` x `MAX_SCENE_HEIGHT`, i.e. `w <= 140` and `h <= 80` with `w * h <= 11_200`).
 * Returns the typed state if valid, or null if invalid or corrupt.
 */
export const KNOWN_LEGACY_WORLD_KEYS = [
  'relaxCoupling',
  'ribbonTransfer',
  'dirichletRelaxation',
  'junctionBarriers',
  'contactUnsticking',
  'pumpInteriorReplenish',
] as const;

const PROBE_X_MIN = -MAX_SCENE_WIDTH;
const PROBE_X_MAX = 2 * MAX_SCENE_WIDTH;
const PROBE_Y_MIN = -MAX_SCENE_HEIGHT;
const PROBE_Y_MAX = 2 * MAX_SCENE_HEIGHT;

function isFiniteNumberInRange(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isPositiveFiniteNumberAtMost(value: unknown, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max;
}

function validateProbeEntry(input: unknown): boolean {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const probe = input as Record<string, unknown>;
  if (typeof probe.id !== 'string' || probe.id.length > MAX_LABEL_CHARS) return false;
  if (typeof probe.label !== 'string' || probe.label.length > MAX_LABEL_CHARS) return false;
  if (probe.samples !== undefined) {
    if (
      typeof probe.samples !== 'number' ||
      !Number.isInteger(probe.samples) ||
      probe.samples < 1 ||
      probe.samples > 4096
    ) {
      return false;
    }
  }
  if (probe.type === 'voltmeter') {
    if (
      !isFiniteNumberInRange(probe.ax, PROBE_X_MIN, PROBE_X_MAX) ||
      !isFiniteNumberInRange(probe.bx, PROBE_X_MIN, PROBE_X_MAX) ||
      !isFiniteNumberInRange(probe.ay, PROBE_Y_MIN, PROBE_Y_MAX) ||
      !isFiniteNumberInRange(probe.by, PROBE_Y_MIN, PROBE_Y_MAX)
    ) {
      return false;
    }
  } else if (probe.type === 'ammeter') {
    if (
      !isFiniteNumberInRange(probe.x0, PROBE_X_MIN, PROBE_X_MAX) ||
      !isFiniteNumberInRange(probe.x1, PROBE_X_MIN, PROBE_X_MAX) ||
      !isFiniteNumberInRange(probe.y0, PROBE_Y_MIN, PROBE_Y_MAX) ||
      !isFiniteNumberInRange(probe.y1, PROBE_Y_MIN, PROBE_Y_MAX)
    ) {
      return false;
    }
  } else if (probe.type === 'thermometer') {
    if (
      !isFiniteNumberInRange(probe.x, PROBE_X_MIN, PROBE_X_MAX) ||
      !isFiniteNumberInRange(probe.y, PROBE_Y_MIN, PROBE_Y_MAX)
    ) {
      return false;
    }
    for (const key of ['radius', 'rx', 'ry'] as const) {
      const value = probe[key];
      if (value !== undefined && !isPositiveFiniteNumberAtMost(value, MAX_SCENE_WIDTH)) {
        return false;
      }
    }
  } else {
    return false;
  }
  return true;
}

function validateProbeList(probes: ReadonlyArray<unknown>): boolean {
  for (const p of probes) {
    if (!validateProbeEntry(p)) return false;
  }
  return true;
}

function validateMaterialOverridesMap(map: unknown): boolean {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  for (const [k, patch] of Object.entries(map as Record<string, unknown>)) {
    const code = Number(k);
    if (!Number.isInteger(code) || code < 0 || code > 8) return false;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
    const p = patch as Record<string, unknown>;
    if (p.hasNucleus !== undefined && typeof p.hasNucleus !== 'boolean') return false;
    const intRanges: Record<string, [number, number]> = {
      valenceElectrons: [0, 8],
      bondSlots: [0, 4],
    };
    for (const [key, [min, max]] of Object.entries(intRanges)) {
      const value = p[key];
      if (value !== undefined) {
        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < min ||
          value > max
        ) {
          return false;
        }
      }
    }
    const numberRanges: Record<string, [number, number]> = {
      coreCharge: [-8, 8],
      valence: [-8, 8],
      bondStiffness: [0, 200],
      freeingEnergy: [0, 200],
      bindingEnergy: [0, 200],
      energyOffset: [-200, 200],
    };
    for (const [key, [min, max]] of Object.entries(numberRanges)) {
      const value = p[key];
      if (value !== undefined) {
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < min ||
          value > max
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

function validateElectrodeOverride(input: unknown): boolean {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const e = input as Record<string, unknown>;
  if (e.electrodeIndex !== undefined) {
    if (
      typeof e.electrodeIndex !== 'number' ||
      !Number.isInteger(e.electrodeIndex) ||
      e.electrodeIndex < 0 ||
      e.electrodeIndex > MAX_SHARE_ELECTRODES - 1
    ) {
      return false;
    }
  }
  if (
    e.role !== undefined &&
    e.role !== 'plus' &&
    e.role !== 'minus' &&
    e.role !== 'gate'
  ) {
    return false;
  }
  if (e.mode !== undefined && e.mode !== 'dc' && e.mode !== 'ac') return false;
  const bounds: Array<[string, number, number]> = [
    ['dcOffset', -100, 100],
    ['acAmp', -100, 100],
    ['acFreq', 0, 10],
    ['acPhaseDeg', -360, 360],
    ['workFunction', -100, 100],
    ['dcVoltage', -100, 100],
    ['acAmplitude', -100, 100],
    ['frequency', 0, 10],
    ['phase', -360, 360],
  ];
  for (const [key, min, max] of bounds) {
    const value = e[key];
    if (value !== undefined) {
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < min ||
        value > max
      ) {
        return false;
      }
    }
  }
  return true;
}

function isWorldOverrideInRange(key: keyof WorldSettings, value: number): boolean {
  switch (key) {
    case 'c':
      return value > 0 && value <= 100;
    case 'dt':
      return value > 0 && value <= 1;
    case 'epsilon0':
      return value >= 1e-4 && value <= 1000;
    case 'electronMass':
      return value >= 1e-4 && value <= 1000;
    case 'nucleusMass':
      return value > 0 && value <= 1e9;
    case 'nucleusSpring':
      return value >= 0 && value <= 1e6;
    case 'coreRepulsion':
      return value >= 0 && value <= 100;
    case 'coreRadius':
      return value > 0 && value <= 10;
    case 'surroundingsTemperature':
      return value >= 0 && value <= 50;
    case 'heatExchangeRate':
      return value >= 0 && value <= 10;
    case 'pumpRate':
      return value >= 0 && value <= 100;
    case 'fermiPressure':
      return value >= 0 && value <= 100;
    default:
      return true;
  }
}

export function validateSerializedExperimentState(data: unknown): SerializedExperimentState | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const s = data as Partial<SerializedExperimentState>;
  if (s.v !== 1 && s.v !== 2) return null;
  if (typeof s.presetId !== 'string' || !s.presetId || s.presetId.length > MAX_LABEL_CHARS) {
    return null;
  }
  if (
    s.presetHash !== undefined &&
    (typeof s.presetHash !== 'string' || s.presetHash.length > MAX_LABEL_CHARS)
  ) {
    return null;
  }
  if (
    s.stepIndex !== undefined &&
    s.stepIndex !== null &&
    (typeof s.stepIndex !== 'number' || !Number.isInteger(s.stepIndex) || s.stepIndex < 0)
  ) {
    return null;
  }
  if (s.materialOverrides !== undefined) {
    if (!validateMaterialOverridesMap(s.materialOverrides)) return null;
  }
  if (!s.scene || typeof s.scene !== 'object') return null;

  const sc = s.scene;
  if (
    typeof sc.w !== 'number' ||
    typeof sc.h !== 'number' ||
    !Number.isInteger(sc.w) ||
    !Number.isInteger(sc.h) ||
    sc.w <= 0 ||
    sc.h <= 0 ||
    sc.w > MAX_SCENE_WIDTH ||
    sc.h > MAX_SCENE_HEIGHT ||
    sc.w * sc.h > MAX_SCENE_CELLS
  ) {
    return null;
  }
  if (typeof sc.seed !== 'number' || !Number.isFinite(sc.seed)) return null;
  if (
    typeof sc.vSrc !== 'number' ||
    !Number.isFinite(sc.vSrc) ||
    Math.abs(sc.vSrc) > 100
  ) {
    return null;
  }
  if (typeof sc.on !== 'boolean') return null;
  if (typeof sc.sw !== 'boolean') return null;
  if (sc.fb !== 'absorbing' && sc.fb !== 'conducting') return null;
  if (typeof sc.m !== 'string') return null;

  // Validate that RLE payload successfully unpacks to w * h bytes
  try {
    const expectedLen = sc.w * sc.h;
    decodeRleBase64Url(sc.m, expectedLen);
  } catch {
    return null;
  }

  if (sc.electrodes !== undefined) {
    if (!Array.isArray(sc.electrodes)) return null;
    if (sc.electrodes.length > MAX_SHARE_ELECTRODES) return null;
    for (const e of sc.electrodes) {
      if (!e || typeof e !== 'object') return null;
      if (typeof e.id !== 'number' || !Number.isInteger(e.id) || e.id <= 0) return null;
      if (typeof e.label !== 'string' || e.label.length > MAX_LABEL_CHARS) return null;
      if (e.mode !== 'dc' && e.mode !== 'ac') return null;
      if (
        typeof e.dcVoltage !== 'number' ||
        !Number.isFinite(e.dcVoltage) ||
        Math.abs(e.dcVoltage) > 100
      ) {
        return null;
      }
      if (
        typeof e.acAmplitude !== 'number' ||
        !Number.isFinite(e.acAmplitude) ||
        Math.abs(e.acAmplitude) > 100
      ) {
        return null;
      }
      if (
        typeof e.frequency !== 'number' ||
        !Number.isFinite(e.frequency) ||
        e.frequency < 0 ||
        e.frequency > 10
      ) {
        return null;
      }
      if (
        typeof e.phase !== 'number' ||
        !Number.isFinite(e.phase) ||
        Math.abs(e.phase) > 360
      ) {
        return null;
      }
      if (
        typeof e.workFunction !== 'number' ||
        !Number.isFinite(e.workFunction) ||
        Math.abs(e.workFunction) > 100
      ) {
        return null;
      }
    }
  }

  if (typeof s.layers !== 'number' || !Number.isFinite(s.layers)) return null;
  if (!Array.isArray(s.probes) || s.probes.length > MAX_PROBES) return null;
  if (!validateProbeList(s.probes)) return null;

  if (
    s.title !== undefined &&
    (typeof s.title !== 'string' || s.title.length > MAX_LABEL_CHARS)
  ) {
    return null;
  }
  if (
    s.subtitle !== undefined &&
    (typeof s.subtitle !== 'string' || s.subtitle.length > MAX_LABEL_CHARS)
  ) {
    return null;
  }
  if (
    s.guidance !== undefined &&
    (typeof s.guidance !== 'string' || s.guidance.length > MAX_TEXT_FIELD_CHARS)
  ) {
    return null;
  }
  if (s.unlockAll !== undefined && typeof s.unlockAll !== 'boolean') return null;
  if (
    s.defaultGateVoltage !== undefined &&
    (typeof s.defaultGateVoltage !== 'number' || !Number.isFinite(s.defaultGateVoltage))
  ) {
    return null;
  }
  if (s.defaultGateVoltage !== undefined && Math.abs(s.defaultGateVoltage) > 100) {
    return null;
  }

  const isRect = (r: unknown): boolean => {
    if (!r || typeof r !== 'object') return false;
    const rect = r as Record<string, unknown>;
    return (
      typeof rect.x0 === 'number' &&
      Number.isFinite(rect.x0) &&
      typeof rect.y0 === 'number' &&
      Number.isFinite(rect.y0) &&
      typeof rect.x1 === 'number' &&
      Number.isFinite(rect.x1) &&
      typeof rect.y1 === 'number' &&
      Number.isFinite(rect.y1)
    );
  };

  if (
    s.surroundingsTemperature !== undefined &&
    (typeof s.surroundingsTemperature !== 'number' || !Number.isFinite(s.surroundingsTemperature))
  ) {
    return null;
  }
  if (
    s.activeDockTab !== undefined &&
    s.activeDockTab !== 'scope' &&
    s.activeDockTab !== 'band'
  ) {
    return null;
  }
  if (s.scopeMode !== undefined && s.scopeMode !== 'yt' && s.scopeMode !== 'xy') {
    return null;
  }
  if (
    s.voltageMapMode !== undefined &&
    s.voltageMapMode !== 'potential' &&
    s.voltageMapMode !== 'rho'
  ) {
    return null;
  }
  if (s.scopeAvgSteps !== undefined) {
    if (
      typeof s.scopeAvgSteps !== 'number' ||
      !Number.isInteger(s.scopeAvgSteps) ||
      s.scopeAvgSteps < 1
    ) {
      return null;
    }
  }
  if (s.scopeAvgSteps !== undefined && s.scopeAvgSteps > 65_536) {
    return null;
  }
  if (s.scopeTimePerDiv !== undefined) {
    if (
      typeof s.scopeTimePerDiv !== 'number' ||
      !Number.isFinite(s.scopeTimePerDiv) ||
      s.scopeTimePerDiv <= 0
    ) {
      return null;
    }
  }
  if (s.scopeTimePerDiv !== undefined && s.scopeTimePerDiv > 1e6) {
    return null;
  }
  if (s.spotlightRect !== undefined && s.spotlightRect !== null && !isRect(s.spotlightRect)) {
    return null;
  }

  let coerceDxToNaN = false;
  if (s.worldOverrides !== undefined) {
    if (!s.worldOverrides || typeof s.worldOverrides !== 'object' || Array.isArray(s.worldOverrides)) {
      return null;
    }
    const wo = s.worldOverrides as Record<string, unknown>;
    for (const legacyKey of KNOWN_LEGACY_WORLD_KEYS) {
      if (legacyKey in wo) {
        delete wo[legacyKey];
      }
    }
    const numericKeys: Array<keyof WorldSettings> = [
      'c',
      'dx',
      'dt',
      'epsilon0',
      'electronMass',
      'nucleusMass',
      'nucleusSpring',
      'coreRepulsion',
      'coreRadius',
      'surroundingsTemperature',
      'heatExchangeRate',
      'pumpRate',
      'fermiPressure',
    ];
    for (const key of numericKeys) {
      if (wo[key] !== undefined) {
        if (typeof wo[key] !== 'number' || !Number.isFinite(wo[key])) {
          if (key === 'dx') {
            coerceDxToNaN = true;
            continue;
          }
          return null;
        }
        if (!isWorldOverrideInRange(key, wo[key] as number)) {
          return null;
        }
      }
    }
    if (
      wo.latticeScattering !== undefined &&
      wo.latticeScattering !== 'full' &&
      wo.latticeScattering !== 'displacementOnly'
    ) {
      return null;
    }
  }

  if (s.prediction !== undefined && s.prediction !== null) {
    if (typeof s.prediction !== 'object') return null;
    const pred = s.prediction as Partial<SerializedPredictionQuestion>;
    if (typeof pred.prompt !== 'string' || pred.prompt.length > MAX_TEXT_FIELD_CHARS) return null;
    if (
      !Array.isArray(pred.options) ||
      pred.options.length < 2 ||
      pred.options.length > MAX_PREDICTION_OPTIONS ||
      !pred.options.every(
        (opt) => typeof opt === 'string' && opt.length <= MAX_TEXT_FIELD_CHARS,
      )
    ) {
      return null;
    }
    if (
      typeof pred.correctIndex !== 'number' ||
      !Number.isInteger(pred.correctIndex) ||
      pred.correctIndex < 0 ||
      pred.correctIndex >= pred.options.length
    ) {
      return null;
    }
    if (
      typeof pred.explanation !== 'string' ||
      pred.explanation.length > MAX_TEXT_FIELD_CHARS
    ) {
      return null;
    }
  }

  if (s.uiProfile !== undefined) {
    if (!s.uiProfile || typeof s.uiProfile !== 'object' || Array.isArray(s.uiProfile)) {
      return null;
    }
    const prof = s.uiProfile as Partial<SerializedUIProfileOverride>;
    if (prof.showVoltageSlider !== undefined && typeof prof.showVoltageSlider !== 'boolean') {
      return null;
    }
    if (
      prof.showGateVoltageSlider !== undefined &&
      typeof prof.showGateVoltageSlider !== 'boolean'
    ) {
      return null;
    }
    if (prof.showTempSlider !== undefined && typeof prof.showTempSlider !== 'boolean') {
      return null;
    }
    if (prof.showSwitchToggle !== undefined && typeof prof.showSwitchToggle !== 'boolean') {
      return null;
    }
    if (prof.showWorldSettings !== undefined && typeof prof.showWorldSettings !== 'boolean') {
      return null;
    }
    if (prof.showProbes !== undefined && typeof prof.showProbes !== 'boolean') {
      return null;
    }
    if (
      prof.allowedBrushes !== undefined &&
      (!Array.isArray(prof.allowedBrushes) ||
        !prof.allowedBrushes.every((b) => typeof b === 'string'))
    ) {
      return null;
    }
    if (
      prof.allowedLayers !== undefined &&
      (!Array.isArray(prof.allowedLayers) ||
        !prof.allowedLayers.every((l) => typeof l === 'string'))
    ) {
      return null;
    }
    if (prof.voltageRange !== undefined) {
      const rawRange: unknown = prof.voltageRange;
      if (
        !rawRange ||
        typeof rawRange !== 'object' ||
        Array.isArray(rawRange)
      ) {
        return null;
      }
      const { min, max } = rawRange as { min?: unknown; max?: unknown };
      if (
        typeof min !== 'number' ||
        typeof max !== 'number' ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        min < -20 ||
        max > 20 ||
        min >= max
      ) {
        return null;
      }
    }
  }

  const sanitizedSteps: LessonStep[] = [];
  let calloutSanitized = false;
  if (s.steps !== undefined) {
    if (!Array.isArray(s.steps) || s.steps.length > MAX_STEPS) return null;
    for (const st of s.steps) {
      if (!st || typeof st !== 'object') return null;
      const step = st as Partial<LessonStep>;
      if (
        typeof step.id !== 'string' ||
        typeof step.label !== 'string' ||
        step.id.length > MAX_LABEL_CHARS ||
        step.label.length > MAX_LABEL_CHARS
      ) {
        return null;
      }
      if (
        step.shortLabel !== undefined &&
        (typeof step.shortLabel !== 'string' || step.shortLabel.length > MAX_LABEL_CHARS)
      ) {
        return null;
      }
      if (!Array.isArray(step.callouts) || step.callouts.length > MAX_CALLOUTS_PER_STEP) {
        return null;
      }
      let calloutsChanged = false;
      const sanitizedCallouts: LessonStep['callouts'] = [];
      for (const c of step.callouts) {
        if (!c || typeof c !== 'object') return null;
        if (typeof c.id !== 'string' || typeof c.title !== 'string' || typeof c.bodyHtml !== 'string') {
          return null;
        }
        if (c.id.length > MAX_LABEL_CHARS || c.title.length > MAX_LABEL_CHARS) return null;
        if (c.bodyHtml.length > MAX_TEXT_FIELD_CHARS) return null;
        if (c.cardPos !== undefined) {
          if (
            !c.cardPos ||
            typeof c.cardPos.x !== 'number' ||
            !Number.isFinite(c.cardPos.x) ||
            typeof c.cardPos.y !== 'number' ||
            !Number.isFinite(c.cardPos.y)
          ) {
            return null;
          }
        }
        if (c.cardWidth !== undefined && (typeof c.cardWidth !== 'number' || !Number.isFinite(c.cardWidth))) {
          return null;
        }
        if (c.targetCell !== undefined) {
          if (
            !c.targetCell ||
            typeof c.targetCell.x !== 'number' ||
            !Number.isFinite(c.targetCell.x) ||
            typeof c.targetCell.y !== 'number' ||
            !Number.isFinite(c.targetCell.y)
          ) {
            return null;
          }
        }
        const cleanBody = sanitizeInlineHtml(c.bodyHtml);
        if (cleanBody.length > MAX_TEXT_FIELD_CHARS) return null;
        if (cleanBody !== c.bodyHtml) {
          calloutsChanged = true;
          calloutSanitized = true;
          sanitizedCallouts.push({ ...c, bodyHtml: cleanBody });
        } else {
          sanitizedCallouts.push(c);
        }
      }
      if (step.cameraRect !== undefined && !isRect(step.cameraRect)) return null;
      if (step.spotlightRect !== undefined && step.spotlightRect !== null && !isRect(step.spotlightRect)) {
        return null;
      }
      if (step.protectRects !== undefined) {
        if (!Array.isArray(step.protectRects) || !step.protectRects.every(isRect)) return null;
      }
      if (
        step.protectRects !== undefined &&
        step.protectRects.length > MAX_PROTECT_RECTS_PER_STEP
      ) {
        return null;
      }
      if (step.sourceVoltage !== undefined && (typeof step.sourceVoltage !== 'number' || !Number.isFinite(step.sourceVoltage))) {
        return null;
      }
      if (step.sourceVoltage !== undefined && Math.abs(step.sourceVoltage) > 100) return null;
      if (step.gateVoltage !== undefined && (typeof step.gateVoltage !== 'number' || !Number.isFinite(step.gateVoltage))) {
        return null;
      }
      if (step.gateVoltage !== undefined && Math.abs(step.gateVoltage) > 100) return null;
      if (step.temperature !== undefined && (typeof step.temperature !== 'number' || !Number.isFinite(step.temperature))) {
        return null;
      }
      if (
        step.temperature !== undefined &&
        (step.temperature < 0 || step.temperature > 50)
      ) {
        return null;
      }
      if (step.switchClosed !== undefined && typeof step.switchClosed !== 'boolean') return null;
      if (step.showPrediction !== undefined && typeof step.showPrediction !== 'boolean') return null;
      if (step.warmupSteps !== undefined && (typeof step.warmupSteps !== 'number' || !Number.isFinite(step.warmupSteps))) {
        return null;
      }
      if (
        step.warmupSteps !== undefined &&
        (step.warmupSteps < 0 || step.warmupSteps > MAX_WARMUP_STEPS)
      ) {
        return null;
      }
      if (step.activeDockTab !== undefined && step.activeDockTab !== 'scope' && step.activeDockTab !== 'band') {
        return null;
      }
      if (step.scopeMode !== undefined && step.scopeMode !== 'yt' && step.scopeMode !== 'xy') {
        return null;
      }
      if (
        step.voltageMapMode !== undefined &&
        step.voltageMapMode !== 'potential' &&
        step.voltageMapMode !== 'rho'
      ) {
        return null;
      }
      if (
        step.scopeAvgSteps !== undefined &&
        (typeof step.scopeAvgSteps !== 'number' ||
          !Number.isInteger(step.scopeAvgSteps) ||
          step.scopeAvgSteps < 1)
      ) {
        return null;
      }
      if (
        step.scopeTimePerDiv !== undefined &&
        (typeof step.scopeTimePerDiv !== 'number' ||
          !Number.isFinite(step.scopeTimePerDiv) ||
          step.scopeTimePerDiv <= 0)
      ) {
        return null;
      }
      if (step.scopeAvgSteps !== undefined && step.scopeAvgSteps > 65_536) {
        return null;
      }
      if (step.scopeTimePerDiv !== undefined && step.scopeTimePerDiv > 1e6) {
        return null;
      }
      if (step.electrodeOverrides !== undefined) {
        if (!Array.isArray(step.electrodeOverrides)) return null;
        if (step.electrodeOverrides.length > MAX_SHARE_ELECTRODES) return null;
        for (const eo of step.electrodeOverrides) {
          if (!validateElectrodeOverride(eo)) return null;
        }
      }
      if (step.probes !== undefined) {
        if (!Array.isArray(step.probes) || step.probes.length > MAX_PROBES) return null;
        if (!validateProbeList(step.probes)) return null;
      }
      if (step.materialOverrides !== undefined) {
        if (!validateMaterialOverridesMap(step.materialOverrides)) return null;
      }
      if (step.cellPatches !== undefined) {
        if (!Array.isArray(step.cellPatches)) return null;
        if (step.cellPatches.length > MAX_CELL_PATCHES_PER_STEP) return null;
        for (const cp of step.cellPatches) {
          if (!isRect(cp)) return null;
          if (typeof cp.material !== 'string' && typeof cp.material !== 'number') return null;
          if (typeof cp.material === 'string' && cp.material.length > MAX_LABEL_CHARS) {
            return null;
          }
        }
      }
      if (calloutsChanged) {
        sanitizedSteps.push({ ...(step as LessonStep), callouts: sanitizedCallouts });
      } else {
        sanitizedSteps.push(step as LessonStep);
      }
    }
  }

  if (coerceDxToNaN || calloutSanitized) {
    return {
      ...(data as SerializedExperimentState),
      ...(calloutSanitized ? { steps: sanitizedSteps } : {}),
      ...(coerceDxToNaN
        ? {
            worldOverrides: {
              ...((s.worldOverrides as Partial<WorldSettings>) ?? {}),
              dx: Number.NaN,
            },
          }
        : {}),
    };
  }

  return data as SerializedExperimentState;
}

export const deserializeExperimentState = validateSerializedExperimentState;

/**
 * Encodes a SerializedExperimentState into a URL hash string starting with `#e=`.
 */
export function encodeExperimentHash(state: SerializedExperimentState): string {
  const jsonStr = JSON.stringify(state);
  const jsonBytes = new TextEncoder().encode(jsonStr);
  const base64Url = uint8ArrayToBase64Url(jsonBytes);
  return `#e=${base64Url}`;
}

/**
 * Decodes a URL hash string (#e=...) back into a SerializedExperimentState.
 * Never throws on malformed input; returns null cleanly.
 */
export function decodeExperimentHash(hash: string): SerializedExperimentState | null {
  if (typeof hash !== 'string' || hash.length === 0 || hash.length > MAX_SHARE_HASH_CHARS) {
    return null;
  }
  let payload = '';
  const hashIdx = hash.indexOf('#e=');
  if (hashIdx !== -1) {
    payload = hash.slice(hashIdx + 3);
  } else if (hash.startsWith('e=')) {
    payload = hash.slice(2);
  } else {
    return null;
  }
  payload = payload.split('&')[0].trim();
  if (!payload) {
    return null;
  }
  try {
    const jsonBytes = base64UrlToUint8Array(payload);
    const jsonStr = new TextDecoder('utf-8', { fatal: true }).decode(jsonBytes);
    const parsed = JSON.parse(jsonStr);
    return validateSerializedExperimentState(parsed);
  } catch {
    return null;
  }
}

/**
 * Parses raw experiment JSON after enforcing the pre-parse UTF-8 byte cap, then validates the schema.
 */
export function parseExperimentJson(raw: string): SerializedExperimentState | null {
  if (typeof raw !== 'string') return null;
  const rawBytes = raw.length > MAX_EXPERIMENT_JSON_BYTES ? raw.length : new TextEncoder().encode(raw).byteLength;
  if (rawBytes > MAX_EXPERIMENT_JSON_BYTES) return null;
  try {
    const parsed = JSON.parse(raw);
    return validateSerializedExperimentState(parsed);
  } catch {
    return null;
  }
}

export function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(sortKeysDeep);
  }
  if (val !== null && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      if (obj[k] !== undefined) {
        sorted[k] = sortKeysDeep(obj[k]);
      }
    }
    return sorted;
  }
  return val;
}

/**
 * Computes a deterministic 32-bit FNV-1a 8-character lowercase hex hash over the
 * recursively key-sorted JSON of `serializeScene(preset.buildScene())` plus
 * defaultProbes, steps, guidance, prediction, uiProfile, worldOverrides, title, and subtitle.
 */
export function computePresetHash(preset: ExperimentPreset): string {
  const payload = sortKeysDeep({
    scene: serializeScene(preset.buildScene()),
    defaultProbes: preset.defaultProbes,
    steps: preset.steps ?? [],
    guidance: preset.guidance,
    prediction: preset.prediction ?? null,
    uiProfile: preset.uiProfile,
    worldOverrides: preset.worldOverrides ?? {},
    title: preset.title,
    subtitle: preset.subtitle,
  });
  const json = JSON.stringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toLowerCase();
}

/**
 * Saves experiment state into localStorage or a provided Storage-like store.
 */
export function saveStorageState(
  state: SerializedExperimentState,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or disabled storage errors
  }
}

/**
 * Loads experiment state from localStorage or a provided Storage-like store.
 * Returns null if no state is saved or if stored data is corrupted.
 */
export function loadStorageState(
  storage?: Pick<Storage, 'getItem'>,
): SerializedExperimentState | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseExperimentJson(raw);
  } catch {
    return null;
  }
}

/**
 * Removes the saved experiment state from localStorage or a provided Storage-like store.
 */
export function clearStorageState(
  storage?: Pick<Storage, 'removeItem'> | { removeItem?: (key: string) => void },
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store || typeof store.removeItem !== 'function') return;
    store.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Saves the selected preset ID under `LAST_PRESET_KEY` so a pristine lesson choice survives reload.
 */
export function saveLastPresetId(
  presetId: string,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store || typeof store.setItem !== 'function') return;
    store.setItem(LAST_PRESET_KEY, presetId);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Loads the last selected preset ID from `LAST_PRESET_KEY`, or null if none is stored.
 */
export function loadLastPresetId(
  storage?: Pick<Storage, 'getItem'>,
): string | null {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store || typeof store.getItem !== 'function') return null;
    const val = store.getItem(LAST_PRESET_KEY);
    return typeof val === 'string' && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}
