/**
 * @module src/ui/share.ts — Experiment state serialization, Base64Url run-length encoding (RLE) codec, URL hash sharing, and localStorage persistence.
 * @scope
 * - `SerializedExperimentState`, `SerializedSceneData`, and RLE grid compression (`encodeRleBase64Url`, `decodeRleBase64Url`, `serializeScene`, `deserializeScene`, `validateSerializedExperimentState`).
 * - URL `#e=` hash encoding/decoding (`encodeExperimentHash`, `decodeExperimentHash`, `readHashState`, `writeHashState`) and browser `localStorage` persistence (`saveStorageState`, `loadStorageState`, `clearStorageState`).
 * @anti-scope
 * - Must never rely on external backend servers or network APIs for state persistence; all sharing and storage must operate offline-first via URL hashes and `localStorage`.
 * - Must never mutate active simulation state when decoding fails; validation must reject malformed payloads before scene reconstruction.
 * @invariants
 * - THE share module SHALL compress `Scene.materials` (including unified material and dopant codes) via run-length encoding (RLE) and URL-safe Base64 encoding (`encodeRleBase64Url`) so complete custom scenes fit within standard browser `#e=` URL hash limits.
 * - WHEN reconstructing a `Scene` via `deserializeScene` THE share module SHALL decode the RLE material grid, electrode configurations, and switch states deterministically.
 * - IF a `#e=` URL hash or `localStorage` payload is malformed or fails `validateSerializedExperimentState` THEN THE share module SHALL return `null` gracefully without throwing unhandled exceptions or corrupting the active simulation.
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { Scene, ElectrodeConfig } from '../sim/scene.js';
import type { WorldSettings } from '../sim/world.js';
import type { LessonStep } from './experiments.js';
import type { Probe } from './probes.js';

export { packLayerFlags } from './layers.js';

export const STORAGE_KEY = 'electron-canvas:experiment-state:v2';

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
}

export interface SerializedExperimentState {
  v: 1;
  presetId: string;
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
  if (expectedLength === 0) {
    if (encoded.length === 0) return new Uint8Array(0);
    throw new Error(`Expected 0 bytes, but encoded string was non-empty`);
  }
  if (encoded.length === 0 && expectedLength > 0) {
    throw new Error(`Expected ${expectedLength} bytes, but encoded string was empty`);
  }
  const rleBytes = base64UrlToUint8Array(encoded);
  if (rleBytes.length % 2 !== 0) {
    throw new Error(`Invalid RLE byte stream: odd length ${rleBytes.length}`);
  }
  const out = new Uint8Array(expectedLength);
  let outIdx = 0;
  for (let i = 0; i < rleBytes.length; i += 2) {
    const count = rleBytes[i];
    const val = rleBytes[i + 1];
    if (count === 0) {
      throw new Error('Invalid RLE run length 0');
    }
    if (outIdx + count > expectedLength) {
      throw new Error(`RLE decode overflow: expected ${expectedLength}, got at least ${outIdx + count}`);
    }
    out.fill(val, outIdx, outIdx + count);
    outIdx += count;
  }
  if (outIdx !== expectedLength) {
    throw new Error(`RLE decode underflow: expected ${expectedLength}, got ${outIdx}`);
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
 * Validates a parsed JSON object against the SerializedExperimentState schema (supporting all grid sizes including `w in [16, 200]` and `h in [12, 120]`).
 * Returns the typed state if valid, or null if invalid or corrupt.
 */
export function validateSerializedExperimentState(data: unknown): SerializedExperimentState | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const s = data as Partial<SerializedExperimentState>;
  if (s.v !== 1) return null;
  if (typeof s.presetId !== 'string' || !s.presetId) return null;
  if (!s.scene || typeof s.scene !== 'object') return null;

  const sc = s.scene;
  if (
    typeof sc.w !== 'number' ||
    typeof sc.h !== 'number' ||
    !Number.isInteger(sc.w) ||
    !Number.isInteger(sc.h) ||
    sc.w <= 0 ||
    sc.h <= 0 ||
    sc.w > 4096 ||
    sc.h > 4096
  ) {
    return null;
  }
  if (typeof sc.seed !== 'number' || !Number.isFinite(sc.seed)) return null;
  if (typeof sc.vSrc !== 'number' || !Number.isFinite(sc.vSrc)) return null;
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
    for (const e of sc.electrodes) {
      if (!e || typeof e !== 'object') return null;
      if (typeof e.id !== 'number' || !Number.isInteger(e.id) || e.id <= 0) return null;
      if (typeof e.label !== 'string') return null;
      if (e.mode !== 'dc' && e.mode !== 'ac') return null;
      if (typeof e.dcVoltage !== 'number' || !Number.isFinite(e.dcVoltage)) return null;
      if (typeof e.acAmplitude !== 'number' || !Number.isFinite(e.acAmplitude)) return null;
      if (typeof e.frequency !== 'number' || !Number.isFinite(e.frequency)) return null;
      if (typeof e.phase !== 'number' || !Number.isFinite(e.phase)) return null;
      if (typeof e.workFunction !== 'number' || !Number.isFinite(e.workFunction)) return null;
    }
  }

  if (typeof s.layers !== 'number' || !Number.isFinite(s.layers)) return null;
  if (!Array.isArray(s.probes)) return null;

  for (const p of s.probes) {
    if (!p || typeof p !== 'object') return null;
    if (typeof p.id !== 'string' || typeof p.label !== 'string') return null;
    if (p.type === 'voltmeter') {
      if (
        typeof p.ax !== 'number' ||
        typeof p.ay !== 'number' ||
        typeof p.bx !== 'number' ||
        typeof p.by !== 'number'
      ) {
        return null;
      }
    } else if (p.type === 'ammeter') {
      if (
        typeof p.x0 !== 'number' ||
        typeof p.y0 !== 'number' ||
        typeof p.x1 !== 'number' ||
        typeof p.y1 !== 'number'
      ) {
        return null;
      }
    } else if (p.type === 'thermometer') {
      if (typeof p.x !== 'number' || typeof p.y !== 'number') {
        return null;
      }
      if (p.radius !== undefined && typeof p.radius !== 'number') {
        return null;
      }
      if (p.rx !== undefined && typeof p.rx !== 'number') {
        return null;
      }
      if (p.ry !== undefined && typeof p.ry !== 'number') {
        return null;
      }
    } else {
      return null;
    }
  }

  if (s.title !== undefined && typeof s.title !== 'string') return null;
  if (s.subtitle !== undefined && typeof s.subtitle !== 'string') return null;
  if (s.guidance !== undefined && typeof s.guidance !== 'string') return null;
  if (s.unlockAll !== undefined && typeof s.unlockAll !== 'boolean') return null;
  if (
    s.defaultGateVoltage !== undefined &&
    (typeof s.defaultGateVoltage !== 'number' || !Number.isFinite(s.defaultGateVoltage))
  ) {
    return null;
  }

  if (s.worldOverrides !== undefined) {
    if (!s.worldOverrides || typeof s.worldOverrides !== 'object' || Array.isArray(s.worldOverrides)) {
      return null;
    }
    const wo = s.worldOverrides as Record<string, unknown>;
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
      'relaxCoupling',
      'fermiPressure',
    ];
    for (const key of numericKeys) {
      if (wo[key] !== undefined && (typeof wo[key] !== 'number' || !Number.isFinite(wo[key]))) {
        return null;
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
    if (typeof pred.prompt !== 'string') return null;
    if (
      !Array.isArray(pred.options) ||
      pred.options.length < 2 ||
      !pred.options.every((opt) => typeof opt === 'string')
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
    if (typeof pred.explanation !== 'string') return null;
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
  }

  if (s.steps !== undefined) {
    if (!Array.isArray(s.steps)) return null;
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
    for (const st of s.steps) {
      if (!st || typeof st !== 'object') return null;
      const step = st as Partial<LessonStep>;
      if (typeof step.id !== 'string' || typeof step.label !== 'string') return null;
      if (!Array.isArray(step.callouts)) return null;
      for (const c of step.callouts) {
        if (!c || typeof c !== 'object') return null;
        if (typeof c.id !== 'string' || typeof c.title !== 'string' || typeof c.bodyHtml !== 'string') {
          return null;
        }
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
      }
      if (step.cameraRect !== undefined && !isRect(step.cameraRect)) return null;
      if (step.spotlightRect !== undefined && step.spotlightRect !== null && !isRect(step.spotlightRect)) {
        return null;
      }
      if (step.protectRects !== undefined) {
        if (!Array.isArray(step.protectRects) || !step.protectRects.every(isRect)) return null;
      }
      if (step.sourceVoltage !== undefined && (typeof step.sourceVoltage !== 'number' || !Number.isFinite(step.sourceVoltage))) {
        return null;
      }
      if (step.gateVoltage !== undefined && (typeof step.gateVoltage !== 'number' || !Number.isFinite(step.gateVoltage))) {
        return null;
      }
      if (step.temperature !== undefined && (typeof step.temperature !== 'number' || !Number.isFinite(step.temperature))) {
        return null;
      }
      if (step.switchClosed !== undefined && typeof step.switchClosed !== 'boolean') return null;
      if (step.showPrediction !== undefined && typeof step.showPrediction !== 'boolean') return null;
      if (step.warmupSteps !== undefined && (typeof step.warmupSteps !== 'number' || !Number.isFinite(step.warmupSteps))) {
        return null;
      }
      if (step.activeDockTab !== undefined && step.activeDockTab !== 'scope' && step.activeDockTab !== 'band') {
        return null;
      }
      if (step.scopeMode !== undefined && step.scopeMode !== 'yt' && step.scopeMode !== 'xy') {
        return null;
      }
      if (step.cellPatches !== undefined) {
        if (!Array.isArray(step.cellPatches)) return null;
        for (const cp of step.cellPatches) {
          if (!isRect(cp)) return null;
          if (typeof cp.material !== 'string' && typeof cp.material !== 'number') return null;
        }
      }
    }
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
  if (typeof hash !== 'string' || hash.length === 0) {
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
    const parsed = JSON.parse(raw);
    return validateSerializedExperimentState(parsed);
  } catch {
    return null;
  }
}
