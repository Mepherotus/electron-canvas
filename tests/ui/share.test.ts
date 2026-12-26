/**
 * @module tests/ui/share.test.ts — Share hash/storage codec, scene serialization, and serialized-state schema validation tests.
 * @scope Covers RLE Base64Url, URL hash codec, storage keys, preset hash, `parseExperimentJson`, and `validateSerializedExperimentState` including Phase 6B `voltageMapMode` enum, Phase 6D `scopeAvgSteps`/`scopeTimePerDiv` bound validation, PHYS-4 `uiProfile.voltageRange` bounds/round-trip validation, and SEC-1 payload caps (grid 140x80, pre-allocation RLE bounds, pre-parse JSON/hash caps, array/string/numeric-DoS bounds, step probes, step material/electrode overrides, and copy-on-change callout sanitization).
 * @anti-scope Must never mutate simulation state or perform GPU stepping.
 * @invariants
 * - THE share tests SHALL accept `undefined`, `'potential'`, and `'rho'` on top-level `voltageMapMode` and per-step `step.voltageMapMode`, and return `null` for unknown strings or non-string values.
 * - THE share tests SHALL accept `undefined` or positive integer `scopeAvgSteps` up to `65_536` and `undefined` or finite positive `scopeTimePerDiv` up to `1e6` on both top-level state and per-step descriptors, and return `null` for out-of-bounds or wrong-type values on either level (D4).
 * - THE share tests SHALL verify `exportLessonPresetToJson(f8-pn-diode)` exports `voltageRange: { min: -8, max: 15 }` that round-trips through validation and `SimulationSession.fromSerializedState`, while non-object, array, non-finite, inverted, or out-of-`[-20, 20]` ranges return `null`.
 * - THE share tests SHALL verify SEC-1 bounds: `decodeRleBase64Url` rejects `expectedLength > MAX_SCENE_CELLS` before allocation (S4), top-level `probes` above `MAX_PROBES` returns `null` (S5), `decodeExperimentHash` rejects hashes above `MAX_SHARE_HASH_CHARS` (S6), `parseExperimentJson` rejects JSON above `MAX_EXPERIMENT_JSON_BYTES` (S7), and `validateSerializedExperimentState` sanitizes callout `bodyHtml` without mutating input (S8).
 * @see ../../src/ui/share.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { MaterialCode, createScene, paintRect } from '../../src/sim/scene.js';
import { STAGE1_EXPERIMENTS, getExperimentById } from '../../src/ui/experiments.js';
import { exportLessonPresetToJson } from '../../src/ui/lessonExport.js';
import { SimulationSession } from '../../src/ui/sessionController.js';
import {
  STORAGE_KEY,
  LAST_PRESET_KEY,
  MAX_SCENE_WIDTH,
  MAX_SCENE_HEIGHT,
  MAX_SCENE_CELLS,
  MAX_RLE_BASE64_CHARS,
  MAX_SHARE_HASH_CHARS,
  MAX_EXPERIMENT_JSON_BYTES,
  MAX_PROBES,
  MAX_SHARE_ELECTRODES,
  MAX_STEPS,
  MAX_CALLOUTS_PER_STEP,
  MAX_CELL_PATCHES_PER_STEP,
  MAX_PROTECT_RECTS_PER_STEP,
  MAX_PREDICTION_OPTIONS,
  MAX_WARMUP_STEPS,
  MAX_TEXT_FIELD_CHARS,
  MAX_LABEL_CHARS,
  encodeRleBase64Url,
  decodeRleBase64Url,
  encodeExperimentHash,
  decodeExperimentHash,
  parseExperimentJson,
  validateSerializedExperimentState,
  saveStorageState,
  loadStorageState,
  clearStorageState,
  saveLastPresetId,
  loadLastPresetId,
  computePresetHash,
  KNOWN_LEGACY_WORLD_KEYS,
  serializeScene,
  deserializeScene,
  type SerializedExperimentState,
} from '../../src/ui/share.js';
import type { Probe, ThermometerProbe } from '../../src/ui/probes.js';

describe('Experiment Share & Storage Codec', () => {
  describe('encodeRleBase64Url & decodeRleBase64Url', () => {
    it('round-trips an empty Uint8Array', () => {
      const original = new Uint8Array(0);
      const encoded = encodeRleBase64Url(original);
      expect(encoded).toBe('');
      const decoded = decodeRleBase64Url(encoded, 0);
      expect(decoded).toEqual(original);
    });

    it('round-trips large uniform runs exceeding 255 bytes', () => {
      const original = new Uint8Array(750);
      original.fill(MaterialCode.Metal);
      const encoded = encodeRleBase64Url(original);
      expect(typeof encoded).toBe('string');
      expect(encoded.length).toBeGreaterThan(0);
      const decoded = decodeRleBase64Url(encoded, 750);
      expect(decoded).toEqual(original);
    });

    it('round-trips alternating single-byte patterns', () => {
      const original = new Uint8Array([0, 1, 0, 1, 2, 3, 4, 5, 0, 0, 1, 1]);
      const encoded = encodeRleBase64Url(original);
      const decoded = decodeRleBase64Url(encoded, original.length);
      expect(decoded).toEqual(original);
    });

    it('round-trips materials for all 8 classroom presets losslessly', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const scene = preset.buildScene();
        const encoded = encodeRleBase64Url(scene.materials);
        const decoded = decodeRleBase64Url(encoded, scene.materials.length);
        expect(decoded).toEqual(scene.materials);
      }
    });

    it('throws when expectedLength does not match decoded length', () => {
      const original = new Uint8Array([1, 1, 1, 2, 2]);
      const encoded = encodeRleBase64Url(original);
      expect(() => decodeRleBase64Url(encoded, 4)).toThrow(/mismatch|underflow|overflow/i);
      expect(() => decodeRleBase64Url(encoded, 6)).toThrow(/mismatch|underflow|overflow/i);
    });

    it('throws when given invalid base64url characters', () => {
      expect(() => decodeRleBase64Url('invalid!@#$', 10)).toThrow();
    });
  });

  describe('serializeScene & deserializeScene', () => {
    it('accurately serializes and deserializes a Scene', () => {
      const scene = createScene(40, 25, 42);
      paintRect(scene, 5, 5, 20, 10, MaterialCode.Metal);
      paintRect(scene, 20, 5, 22, 10, MaterialCode.Switch);
      scene.source = { voltage: 3.5, on: true };
      scene.switchOpen = true;
      scene.fieldBoundary = 'conducting';

      const serialized = serializeScene(scene);
      expect(serialized.w).toBe(40);
      expect(serialized.h).toBe(25);
      expect(serialized.seed).toBe(42);
      expect(serialized.vSrc).toBe(3.5);
      expect(serialized.on).toBe(true);
      expect(serialized.sw).toBe(true);
      expect(serialized.fb).toBe('conducting');
      expect(typeof serialized.m).toBe('string');

      const restored = deserializeScene(serialized);
      expect(restored.width).toBe(scene.width);
      expect(restored.height).toBe(scene.height);
      expect(restored.seed).toBe(scene.seed);
      expect(restored.source.voltage).toBe(scene.source.voltage);
      expect(restored.source.on).toBe(scene.source.on);
      expect(restored.switchOpen).toBe(scene.switchOpen);
      expect(restored.fieldBoundary).toBe(scene.fieldBoundary);
      expect(restored.materials).toEqual(scene.materials);
    });
  });

  describe('encodeExperimentHash & decodeExperimentHash', () => {
    it('round-trips SerializedExperimentState for all 8 classroom presets', () => {
      for (const preset of STAGE1_EXPERIMENTS) {
        const scene = preset.buildScene();
        const state: SerializedExperimentState = {
          v: 1,
          presetId: preset.id,
          scene: serializeScene(scene),
          layers: 0b10101010,
          probes: preset.defaultProbes,
          guidance: preset.guidance,
        };

        const hash = encodeExperimentHash(state);
        expect(hash.startsWith('#e=')).toBe(true);

        const decoded = decodeExperimentHash(hash);
        expect(decoded).not.toBeNull();
        expect(decoded).toEqual(state);
      }
    });

    it('round-trips custom modifications including probes, unlockAll and painted edits', () => {
      const scene = createScene(50, 30, 99);
      paintRect(scene, 10, 10, 40, 20, MaterialCode.Metal);
      const probes: Probe[] = [
        { id: 'v1', type: 'voltmeter', label: 'V1', ax: 5, ay: 10, bx: 45, by: 10 },
        { id: 'a1', type: 'ammeter', label: 'I1', x0: 25, y0: 10, x1: 25, y1: 20 },
        { id: 't1', type: 'thermometer', label: 'T1', x: 25, y: 15, radius: 3 },
      ];
      const state: SerializedExperimentState = {
        v: 1,
        presetId: 'custom-experiment',
        scene: serializeScene(scene),
        layers: 255,
        probes,
        guidance: 'Custom teacher test note',
        unlockAll: true,
      };

      const hash = encodeExperimentHash(state);
      // Works with full URLs containing the hash
      const fullUrl = `https://example.com/app/${hash}`;
      const decodedFromUrl = decodeExperimentHash(fullUrl);
      expect(decodedFromUrl).toEqual(state);

      // Works with naked hash or e= prefix
      const decodedNaked = decodeExperimentHash(hash.slice(1));
      expect(decodedNaked).toEqual(state);
    });

    it('never throws on malformed input and returns null cleanly', () => {
      expect(decodeExperimentHash('')).toBeNull();
      expect(decodeExperimentHash('#')).toBeNull();
      expect(decodeExperimentHash('#other=123')).toBeNull();
      expect(decodeExperimentHash('#e=')).toBeNull();
      expect(decodeExperimentHash('#e=!!!corrupted!!!')).toBeNull();
      expect(decodeExperimentHash('#e=not_valid_base64url')).toBeNull();
    });

    it('returns null on invalid schema, wrong version, or corrupted scene data', () => {
      // 1. v: 2 is valid; wrong version v === 3 is rejected
      const v2State = {
        v: 2,
        presetId: 'f1-wide-vs-narrow',
        presetHash: 'a1b2c3d4',
        stepIndex: 0,
        scene: { w: 10, h: 10, seed: 1, vSrc: 1, on: true, sw: false, fb: 'absorbing', m: encodeRleBase64Url(new Uint8Array(100)) },
        layers: 1,
        probes: [],
      };
      const hashV2 = '#e=' + btoa(JSON.stringify(v2State)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashV2)).not.toBeNull();

      const wrongVersionState = {
        v: 3,
        presetId: 'f1-wide-vs-narrow',
        scene: { w: 10, h: 10, seed: 1, vSrc: 1, on: true, sw: false, fb: 'absorbing', m: encodeRleBase64Url(new Uint8Array(100)) },
        layers: 1,
        probes: [],
      };
      const hashWrongVer = '#e=' + btoa(JSON.stringify(wrongVersionState)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashWrongVer)).toBeNull();

      // 2. Negative or invalid dimensions
      const negativeDimState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: { w: -10, h: 10, seed: 1, vSrc: 1, on: true, sw: false, fb: 'absorbing', m: '' },
        layers: 1,
        probes: [],
      };
      const hashNegDim = '#e=' + btoa(JSON.stringify(negativeDimState)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashNegDim)).toBeNull();

      // 3. Huge dimensions (> 4096)
      const hugeDimState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: { w: 100000, h: 100000, seed: 1, vSrc: 1, on: true, sw: false, fb: 'absorbing', m: '' },
        layers: 1,
        probes: [],
      };
      const hashHugeDim = '#e=' + btoa(JSON.stringify(hugeDimState)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashHugeDim)).toBeNull();

      // 4. RLE length mismatch with w * h
      const rleMismatchState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: {
          w: 10,
          h: 10,
          seed: 1,
          vSrc: 1,
          on: true,
          sw: false,
          fb: 'absorbing',
          m: encodeRleBase64Url(new Uint8Array(50)), // 50 !== 100
        },
        layers: 1,
        probes: [],
      };
      const hashRleMismatch = '#e=' + btoa(JSON.stringify(rleMismatchState)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashRleMismatch)).toBeNull();

      // 5. Invalid probes
      const badProbeState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: {
          w: 10,
          h: 10,
          seed: 1,
          vSrc: 1,
          on: true,
          sw: false,
          fb: 'absorbing',
          m: encodeRleBase64Url(new Uint8Array(100)),
        },
        layers: 1,
        probes: [{ id: 'bad', type: 'unknown_type' }],
      };
      const hashBadProbe = '#e=' + btoa(JSON.stringify(badProbeState)).replace(/\+/g, '-').replace(/\//g, '_');
      expect(decodeExperimentHash(hashBadProbe)).toBeNull();
    });
  });

  describe('saveStorageState & loadStorageState', () => {
    it('uses the v2 storage key', () => {
      expect(STORAGE_KEY).toBe('electron-canvas:experiment-state:v2');
    });

    it('saves and loads experiment state cleanly using storage interface', () => {
      const store = new Map<string, string>();
      const mockStorage = {
        setItem(key: string, value: string) {
          store.set(key, value);
        },
        getItem(key: string) {
          return store.get(key) ?? null;
        },
      };

      const scene = createScene(30, 20, 1);
      const state: SerializedExperimentState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: serializeScene(scene),
        layers: 15,
        probes: [],
      };

      saveStorageState(state, mockStorage as any);
      const loaded = loadStorageState(mockStorage as any);
      expect(loaded).toEqual(state);
    });

    it('returns null when storage has no state or corrupt data', () => {
      const emptyStorage = {
        getItem() {
          return null;
        },
        setItem() {},
      };
      expect(loadStorageState(emptyStorage)).toBeNull();

      const corruptStorage = {
        getItem() {
          return 'not json';
        },
        setItem() {},
      };
      expect(loadStorageState(corruptStorage)).toBeNull();
    });

    it('handles undefined or missing storage safely without throwing', () => {
      const state: SerializedExperimentState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: serializeScene(createScene(10, 10, 1)),
        layers: 0,
        probes: [],
      };
      expect(() => saveStorageState(state, undefined)).not.toThrow();
      expect(loadStorageState(undefined)).toBeNull();
    });

    it('serializes and deserializes custom AC/DC electrode configs accurately', () => {
      const scene = createScene(40, 20, 123);
      paintRect(scene, 5, 5, 10, 10, MaterialCode.ContactPlus);
      paintRect(scene, 25, 5, 30, 10, MaterialCode.ContactMinus);
      scene.electrodes = [
        {
          id: 1,
          label: 'PSU #1 (Anode)',
          mode: 'ac',
          dcVoltage: 1.0,
          acAmplitude: 4.5,
          frequency: 0.25,
          phase: 1.57,
          workFunction: 0.12,
        },
        {
          id: 2,
          label: 'PSU #2 (Cathode)',
          mode: 'dc',
          dcVoltage: -3.0,
          acAmplitude: 0,
          frequency: 0.15,
          phase: 0,
          workFunction: 0.08,
        },
      ];

      const serialized = serializeScene(scene);
      expect(serialized.electrodes).toBeDefined();
      expect(serialized.electrodes).toHaveLength(2);
      expect(serialized.electrodes![0].mode).toBe('ac');
      expect(serialized.electrodes![0].acAmplitude).toBe(4.5);
      expect(serialized.electrodes![1].dcVoltage).toBe(-3.0);

      const deserialized = deserializeScene(serialized);
      expect(deserialized.electrodes).toBeDefined();
      expect(deserialized.electrodes).toEqual(scene.electrodes);

      // Verify round-trip via URL hash
      const expState: SerializedExperimentState = {
        v: 1,
        presetId: 'custom-psu-exp',
        scene: serialized,
        layers: 255,
        probes: [],
      };
      const hash = encodeExperimentHash(expState);
      const decoded = decodeExperimentHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded!.scene.electrodes).toEqual(scene.electrodes);
    });

    it('round-trips custom lesson authoring fields (title, guidance, prediction, uiProfile) via #e= and JSON', () => {
      const scene = createScene(30, 20, 7);
      const authorState: SerializedExperimentState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        title: 'Custom Wire Lab: Investigating Drift Resistance',
        guidance: 'Observe electron velocities and probe the voltage drop across the narrow bottleneck.',
        prediction: {
          prompt: 'What happens to drift velocity when width drops from 6 to 3 sites?',
          options: [
            'Drift velocity doubles because current is constrained',
            'Drift velocity halves because electrons collide more',
            'Drift velocity stays completely unchanged',
          ],
          correctIndex: 0,
          explanation: 'Conservation of current requires electrons to drift faster through narrower cross sections.',
        },
        uiProfile: {
          showVoltageSlider: true,
          showGateVoltageSlider: false,
          showTempSlider: true,
          showSwitchToggle: false,
          showProbes: true,
          allowedBrushes: ['metal', 'eraser'],
          allowedLayers: ['freeElectrons', 'electricField', 'voltageMap'],
        },
        scene: serializeScene(scene),
        layers: 0b00000101,
        probes: [
          { id: 'v1', type: 'voltmeter', label: 'V_test', ax: 5, ay: 10, bx: 25, by: 10 },
        ],
        unlockAll: false,
      };

      // 1. Round-trip through URL hash #e=
      const hash = encodeExperimentHash(authorState);
      expect(hash.startsWith('#e=')).toBe(true);
      const decodedFromHash = decodeExperimentHash(hash);
      expect(decodedFromHash).not.toBeNull();
      expect(decodedFromHash).toEqual(authorState);

      // 2. Round-trip through JSON storage / export
      const store = new Map<string, string>();
      const mockStorage = {
        setItem(k: string, v: string) { store.set(k, v); },
        getItem(k: string) { return store.get(k) ?? null; },
      };
      saveStorageState(authorState, mockStorage as any);
      const loaded = loadStorageState(mockStorage as any);
      expect(loaded).toEqual(authorState);
    });

    it('validates custom authoring metadata and rejects malformed values', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const baseState: SerializedExperimentState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: baseScene,
        layers: 1,
        probes: [],
      };

      function encodeAndDecode(obj: unknown): SerializedExperimentState | null {
        return decodeExperimentHash(encodeExperimentHash(obj as SerializedExperimentState));
      }

      // Valid without optional fields
      expect(encodeAndDecode(baseState)).not.toBeNull();

      // Invalid title type
      expect(encodeAndDecode({ ...baseState, title: 12345 })).toBeNull();

      // Invalid prediction: not an object
      expect(encodeAndDecode({ ...baseState, prediction: 'not an object' })).toBeNull();

      // Invalid prediction: options length < 2
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['only one option'], correctIndex: 0, explanation: 'exp' },
        }),
      ).toBeNull();

      // Invalid prediction: options not strings
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['opt 1', 123], correctIndex: 0, explanation: 'exp' },
        }),
      ).toBeNull();

      // Invalid prediction: correctIndex out of range or not an integer
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['A', 'B'], correctIndex: 5, explanation: 'exp' },
        }),
      ).toBeNull();
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['A', 'B'], correctIndex: -1, explanation: 'exp' },
        }),
      ).toBeNull();
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['A', 'B'], correctIndex: 0.5, explanation: 'exp' },
        }),
      ).toBeNull();

      // Invalid prediction: missing or non-string explanation
      expect(
        encodeAndDecode({
          ...baseState,
          prediction: { prompt: 'Q', options: ['A', 'B'], correctIndex: 0, explanation: null },
        }),
      ).toBeNull();

      // Invalid uiProfile: not an object
      expect(encodeAndDecode({ ...baseState, uiProfile: 42 })).toBeNull();

      // Invalid uiProfile: non-boolean toggle
      expect(
        encodeAndDecode({
          ...baseState,
          uiProfile: { showVoltageSlider: 'yes' },
        }),
      ).toBeNull();

      // Invalid uiProfile: allowedBrushes contains non-strings
      expect(
        encodeAndDecode({
          ...baseState,
          uiProfile: { allowedBrushes: [1, 2, 3] },
        }),
      ).toBeNull();
    });

    it('D7: validates uiProfile.voltageRange bounds and round-trips the exported f8-pn-diode range', () => {
      const exported = exportLessonPresetToJson(getExperimentById('f8-pn-diode'));
      expect(exported.uiProfile?.voltageRange).toEqual({ min: -8, max: 15 });
      const validated = validateSerializedExperimentState(exported);
      expect(validated).not.toBeNull();
      const restored = SimulationSession.fromSerializedState(validated!);
      expect(restored.getEffectiveUIProfile().voltageRange).toEqual({
        min: -8,
        max: 15,
      });
      expect(restored.getEffectiveVoltageRange()).toEqual({ min: -8, max: 15 });
      expect(restored.toSerializedState().uiProfile?.voltageRange).toEqual({
        min: -8,
        max: 15,
      });

      const baseScene = serializeScene(createScene(10, 10, 1));
      const baseState: SerializedExperimentState = {
        v: 1,
        presetId: 'f8-pn-diode',
        scene: baseScene,
        layers: 1,
        probes: [],
      };
      const badRanges: unknown[] = [
        { min: -25, max: 15 },
        { min: -8, max: 25 },
        { min: 5, max: 5 },
        { min: 10, max: -2 },
        { min: Number.NaN, max: 15 },
        { min: -8, max: Number.POSITIVE_INFINITY },
        { min: '-8', max: 15 },
        { min: -8 },
        null,
        [],
        42,
      ];
      for (const voltageRange of badRanges) {
        expect(
          validateSerializedExperimentState({
            ...baseState,
            uiProfile: { voltageRange },
          }),
          `voltageRange ${JSON.stringify(voltageRange)}`,
        ).toBeNull();
      }
      expect(
        validateSerializedExperimentState({
          ...baseState,
          uiProfile: { voltageRange: { min: -8, max: 15 } },
        }),
      ).not.toBeNull();
    });

    it('round-trips thermometer probe with rectangular extents rx and ry and rejects invalid extents', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const baseState: SerializedExperimentState = {
        v: 1,
        presetId: 'f1-wide-vs-narrow',
        scene: baseScene,
        layers: 1,
        probes: [],
      };
      function encodeAndDecode(obj: unknown): SerializedExperimentState | null {
        return decodeExperimentHash(encodeExperimentHash(obj as SerializedExperimentState));
      }

      const probeWithRxRy: Probe = {
        id: 't1',
        type: 'thermometer',
        label: 'T_wire',
        x: 35,
        y: 26.5,
        rx: 18,
        ry: 2,
      };
      const validState: SerializedExperimentState = {
        ...baseState,
        probes: [probeWithRxRy],
      };
      const decoded = encodeAndDecode(validState);
      expect(decoded).not.toBeNull();
      expect(decoded!.probes).toHaveLength(1);
      const probeOut = decoded!.probes[0] as ThermometerProbe;
      expect(probeOut.rx).toBe(18);
      expect(probeOut.ry).toBe(2);

      // Rejects non-number rx
      const invalidRxState = {
        ...baseState,
        probes: [{ ...probeWithRxRy, rx: '18' }],
      };
      expect(encodeAndDecode(invalidRxState as unknown as SerializedExperimentState)).toBeNull();

      // Rejects non-number ry
      const invalidRyState = {
        ...baseState,
        probes: [{ ...probeWithRxRy, ry: '2' }],
      };
      expect(encodeAndDecode(invalidRyState as unknown as SerializedExperimentState)).toBeNull();
    });

    it('supports clearStorageState, saveLastPresetId, loadLastPresetId, and computePresetHash', () => {
      const store = new Map<string, string>();
      const mockStorage = {
        setItem(key: string, value: string) {
          store.set(key, value);
        },
        getItem(key: string) {
          return store.get(key) ?? null;
        },
        removeItem(key: string) {
          store.delete(key);
        },
      };

      const scene = createScene(20, 20, 1);
      const state: SerializedExperimentState = {
        v: 2,
        presetId: 'f2-field-before-flow',
        presetHash: '12345678',
        stepIndex: 0,
        materialOverrides: { [MaterialCode.Silicon]: { bindingEnergy: 2.1 } },
        scene: serializeScene(scene),
        layers: 3,
        probes: [],
      };

      saveStorageState(state, mockStorage);
      expect(loadStorageState(mockStorage)).toEqual(state);
      clearStorageState(mockStorage);
      expect(loadStorageState(mockStorage)).toBeNull();

      expect(LAST_PRESET_KEY).toBe('electron-canvas:last-preset');
      saveLastPresetId('f4-capacitor', mockStorage);
      expect(loadLastPresetId(mockStorage)).toBe('f4-capacitor');

      for (const preset of STAGE1_EXPERIMENTS) {
        const h1 = computePresetHash(preset);
        const h2 = computePresetHash(preset);
        expect(h1).toBe(h2);
        expect(h1).toMatch(/^[0-9a-f]{8}$/);
      }
    });

    it('validates HOTFIX-2 step state fields (surroundingsTemperature, activeDockTab, scopeMode, spotlightRect) and accepts all lessons/*.json', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const baseState: SerializedExperimentState = {
        v: 2,
        presetId: 'f1-wide-vs-narrow',
        scene: baseScene,
        layers: 1,
        probes: [],
      };

      // Valid values for the four optional fields
      expect(
        validateSerializedExperimentState({
          ...baseState,
          surroundingsTemperature: 0.15,
          activeDockTab: 'band',
          scopeMode: 'xy',
          spotlightRect: { x0: 1, y0: 2, x1: 8, y1: 9 },
        }),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          spotlightRect: null,
        }),
      ).not.toBeNull();

      // Reject non-finite or non-number surroundingsTemperature
      expect(
        validateSerializedExperimentState({
          ...baseState,
          surroundingsTemperature: '0.15',
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          surroundingsTemperature: Number.NaN,
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          surroundingsTemperature: Number.POSITIVE_INFINITY,
        }),
      ).toBeNull();

      // Reject activeDockTab outside union
      expect(
        validateSerializedExperimentState({
          ...baseState,
          activeDockTab: 'invalid',
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          activeDockTab: 123,
        }),
      ).toBeNull();

      // Reject scopeMode outside union
      expect(
        validateSerializedExperimentState({
          ...baseState,
          scopeMode: 'polar',
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          scopeMode: true,
        }),
      ).toBeNull();

      // Reject spotlightRect that is neither null nor a valid rectangle
      expect(
        validateSerializedExperimentState({
          ...baseState,
          spotlightRect: 'none',
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          spotlightRect: { x0: 0, y0: 0, x1: 5 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          spotlightRect: { x0: 0, y0: 0, x1: 5, y1: Number.NaN },
        }),
      ).toBeNull();

      // Every file in lessons/*.json (except index.json) still passes validateSerializedExperimentState
      const lessonsDir = path.resolve(process.cwd(), 'lessons');
      const files = fs.readdirSync(lessonsDir).filter((f) => f.endsWith('.json') && f !== 'index.json');
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        const raw = fs.readFileSync(path.join(lessonsDir, file), 'utf-8');
        const parsed = JSON.parse(raw);
        expect(validateSerializedExperimentState(parsed), `lesson file ${file}`).not.toBeNull();
      }
    });

    it('validates optional step.shortLabel as a string when present', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const base = {
        v: 2 as const,
        presetId: 'f10-rc-lowpass',
        scene: baseScene,
        layers: 1,
        probes: [],
      };
      const valid = validateSerializedExperimentState({
        ...base,
        steps: [
          { id: 'step-1', label: '1. Full Label', shortLabel: '1. Short', callouts: [] },
        ],
      });
      expect(valid).not.toBeNull();
      expect(validateSerializedExperimentState({
        ...base,
        steps: [
          { id: 'step-1', label: '1. Full Label', shortLabel: 42, callouts: [] },
        ],
      })).toBeNull();
      expect(validateSerializedExperimentState({
        ...base,
        steps: [
          { id: 'step-1', label: '1. Full Label', shortLabel: null, callouts: [] },
        ],
      })).toBeNull();
    });

    it('validates voltageMapMode enum on top-level state and per-step descriptors (B3)', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const base = {
        v: 2 as const,
        presetId: 'f7b-extrinsic-doping',
        scene: baseScene,
        layers: 1,
        probes: [],
      };

      for (const mode of [undefined, 'potential', 'rho'] as const) {
        expect(validateSerializedExperimentState({ ...base, voltageMapMode: mode })).not.toBeNull();
        expect(
          validateSerializedExperimentState({
            ...base,
            steps: [{ id: 'step-1', label: 'Step 1', callouts: [], voltageMapMode: mode }],
          }),
        ).not.toBeNull();
      }

      expect(
        validateSerializedExperimentState({ ...base, voltageMapMode: 'invalid-mode' }),
      ).toBeNull();
      expect(validateSerializedExperimentState({ ...base, voltageMapMode: 1 })).toBeNull();
      expect(validateSerializedExperimentState({ ...base, voltageMapMode: null })).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...base,
          steps: [{ id: 'step-1', label: 'Step 1', callouts: [], voltageMapMode: 'invalid-mode' }],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...base,
          steps: [{ id: 'step-1', label: 'Step 1', callouts: [], voltageMapMode: true }],
        }),
      ).toBeNull();
    });

    it('validates scopeAvgSteps and scopeTimePerDiv bounds on top-level state and per-step descriptors (D4)', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      const base = {
        v: 2 as const,
        presetId: 'f4-capacitor',
        scene: baseScene,
        layers: 1,
        probes: [],
      };

      for (const avg of [undefined, 1, 64, 512] as const) {
        for (const tpd of [undefined, 0.5, 1.5, 50] as const) {
          expect(
            validateSerializedExperimentState({
              ...base,
              scopeAvgSteps: avg,
              scopeTimePerDiv: tpd,
            }),
          ).not.toBeNull();
          expect(
            validateSerializedExperimentState({
              ...base,
              steps: [
                {
                  id: 'step-1',
                  label: 'Step 1',
                  callouts: [],
                  scopeAvgSteps: avg,
                  scopeTimePerDiv: tpd,
                },
              ],
            }),
          ).not.toBeNull();
        }
      }

      for (const badAvg of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '64', null] as const) {
        expect(
          validateSerializedExperimentState({ ...base, scopeAvgSteps: badAvg }),
        ).toBeNull();
        expect(
          validateSerializedExperimentState({
            ...base,
            steps: [
              { id: 'step-1', label: 'Step 1', callouts: [], scopeAvgSteps: badAvg },
            ],
          }),
        ).toBeNull();
      }

      for (const badTpd of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '50', null] as const) {
        expect(
          validateSerializedExperimentState({ ...base, scopeTimePerDiv: badTpd }),
        ).toBeNull();
        expect(
          validateSerializedExperimentState({
            ...base,
            steps: [
              { id: 'step-1', label: 'Step 1', callouts: [], scopeTimePerDiv: badTpd },
            ],
          }),
        ).toBeNull();
      }
    });

    it('strips every KNOWN_LEGACY_WORLD_KEYS entry from v: 1 and v: 2 hash round-trips', () => {
      const baseScene = serializeScene(createScene(10, 10, 1));
      for (const v of [1, 2] as const) {
        const legacyOverrides: Record<string, unknown> = { fermiPressure: 0.6 };
        for (const key of KNOWN_LEGACY_WORLD_KEYS) {
          legacyOverrides[key] = key === 'relaxCoupling' ? 0.02 : true;
        }
        const state = {
          v,
          presetId: 'f1-wide-vs-narrow',
          scene: baseScene,
          layers: 1,
          probes: [],
          worldOverrides: legacyOverrides,
        } as unknown as SerializedExperimentState;

        const decoded = decodeExperimentHash(encodeExperimentHash(state));
        expect(decoded).not.toBeNull();
        expect(decoded!.v).toBe(v);
        expect(decoded!.worldOverrides?.fermiPressure).toBe(0.6);
        for (const key of KNOWN_LEGACY_WORLD_KEYS) {
          expect(key in decoded!.worldOverrides!).toBe(false);
        }
      }
    });
  });

  describe('SEC-1 payload bounds, RLE caps & callout sanitization', () => {
    const baseScene = serializeScene(createScene(10, 10, 1));
    const baseState = {
      v: 2 as const,
      presetId: 'f1-wide-vs-narrow',
      scene: baseScene,
      layers: 1,
      probes: [],
    };
    const makeVoltmeter = (id: string) => ({
      id,
      type: 'voltmeter',
      label: id,
      ax: 0,
      ay: 0,
      bx: 1,
      by: 1,
    });

    it('S4: rejects expectedLength outside [0, MAX_SCENE_CELLS] before allocating', () => {
      const tooLarge = new Uint8Array(MAX_SCENE_CELLS + 1);
      const encodedTooLarge = encodeRleBase64Url(tooLarge);
      expect(() =>
        decodeRleBase64Url(encodedTooLarge, MAX_SCENE_CELLS + 1),
      ).toThrow(/Invalid expectedLength/);
      expect(() => decodeRleBase64Url('AA', -1)).toThrow(/Invalid expectedLength/);
      expect(() => decodeRleBase64Url('AA', 1.5)).toThrow(/Invalid expectedLength/);
      expect(() => decodeRleBase64Url('AA', Number.NaN)).toThrow(/Invalid expectedLength/);

      const maxBytes = new Uint8Array(MAX_SCENE_CELLS);
      const encodedMax = encodeRleBase64Url(maxBytes);
      expect(decodeRleBase64Url(encodedMax, MAX_SCENE_CELLS).length).toBe(MAX_SCENE_CELLS);

      const alternating = new Uint8Array(MAX_SCENE_CELLS);
      for (let i = 0; i < alternating.length; i++) alternating[i] = i % 2;
      const encodedWorst = encodeRleBase64Url(alternating);
      expect(encodedWorst.length).toBeLessThanOrEqual(MAX_RLE_BASE64_CHARS);
      expect(decodeRleBase64Url(encodedWorst, MAX_SCENE_CELLS)).toEqual(alternating);

      expect(() =>
        decodeRleBase64Url('A'.repeat(MAX_RLE_BASE64_CHARS + 1), 1),
      ).toThrow(/too large/);
    });

    it('S6: decodeExperimentHash rejects hashes above MAX_SHARE_HASH_CHARS before decoding', () => {
      const oversizedState = {
        ...baseState,
        padding: ' '.repeat(MAX_SHARE_HASH_CHARS),
      } as unknown as SerializedExperimentState;
      const oversizedHash = encodeExperimentHash(oversizedState);
      expect(oversizedHash.length).toBeGreaterThan(MAX_SHARE_HASH_CHARS);
      expect(decodeExperimentHash(oversizedHash)).toBeNull();
    });

    it('S7: parseExperimentJson rejects JSON above MAX_EXPERIMENT_JSON_BYTES before JSON.parse', () => {
      const validRaw = JSON.stringify(baseState);
      expect(parseExperimentJson(validRaw)).not.toBeNull();
      const oversizedRaw = validRaw.padEnd(MAX_EXPERIMENT_JSON_BYTES + 1, ' ');
      expect(oversizedRaw.length).toBeGreaterThan(MAX_EXPERIMENT_JSON_BYTES);
      expect(parseExperimentJson(oversizedRaw)).toBeNull();

      const store = new Map<string, string>([[STORAGE_KEY, oversizedRaw]]);
      const mockStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      };
      expect(loadStorageState(mockStorage as any)).toBeNull();
    });

    it('S5: caps top-level and per-step probes at MAX_PROBES with bounded numeric fields', () => {
      const validProbes = Array.from({ length: MAX_PROBES }, (_, i) => makeVoltmeter(`v${i}`));
      expect(validateSerializedExperimentState({ ...baseState, probes: validProbes })).not.toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [...validProbes, makeVoltmeter('v_extra')],
        }),
      ).toBeNull();

      const stepWithProbes = (probes: unknown[]) => ({
        ...baseState,
        steps: [
          {
            id: 'step-1',
            label: 'Step 1',
            callouts: [],
            probes,
          },
        ],
      });
      expect(
        validateSerializedExperimentState(stepWithProbes([makeVoltmeter('step-v')])),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState(
          stepWithProbes([...validProbes, makeVoltmeter('extra')]),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [{ ...makeVoltmeter('bad'), ax: 1e9 }],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [{ ...makeVoltmeter('bad'), ay: 1e9 }],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [
            { id: 'a', type: 'ammeter', label: 'A', x0: 0, y0: 0, x1: 1e9, y1: 1 },
          ],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [{ ...makeVoltmeter('s'), samples: 1290 }],
        }),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [{ ...makeVoltmeter('s'), samples: 5000 }],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [
            { id: 't', type: 'thermometer', label: 'T', x: 5, y: 5, radius: 0 },
          ],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          probes: [
            { id: 't', type: 'thermometer', label: 'T', x: 5, y: 5, rx: MAX_SCENE_WIDTH + 1 },
          ],
        }),
      ).toBeNull();
    });

    it('enforces grid caps 140x80 and permits micro 1x1 fixtures', () => {
      const gridState = (w: number, h: number) => ({
        ...baseState,
        scene: {
          ...baseScene,
          w,
          h,
          m: encodeRleBase64Url(new Uint8Array(w * h)),
        },
      });
      expect(validateSerializedExperimentState(gridState(140, 80))).not.toBeNull();
      expect(validateSerializedExperimentState(gridState(1, 1))).not.toBeNull();
      expect(validateSerializedExperimentState(gridState(141, 80))).toBeNull();
      expect(validateSerializedExperimentState(gridState(140, 81))).toBeNull();
    });

    it('S8: sanitizes callout bodyHtml copy-on-change and checks raw/sanitized cap', () => {
      const maliciousBody =
        '<b onclick="alert(1)">Bold</b><script>alert(1)</script><img src=x onerror=alert(1)>Safe';
      const inputState = {
        ...baseState,
        steps: [
          {
            id: 'step-1',
            label: 'Step 1',
            callouts: [{ id: 'c1', title: 'Callout', bodyHtml: maliciousBody }],
          },
        ],
      };
      const validated = validateSerializedExperimentState(inputState);
      expect(validated).not.toBeNull();
      expect(validated!.steps![0].callouts[0].bodyHtml).toBe('<b>Bold</b>Safe');
      expect(validated!.steps![0].callouts[0].bodyHtml).not.toContain('onclick');
      expect(validated!.steps![0].callouts[0].bodyHtml).not.toContain('<script');
      expect(inputState.steps[0].callouts[0].bodyHtml).toBe(maliciousBody);

      const expansionBody = '<'.repeat(4096);
      expect(expansionBody.length).toBeLessThanOrEqual(MAX_TEXT_FIELD_CHARS);
      expect(
        validateSerializedExperimentState({
          ...baseState,
          steps: [
            {
              id: 'step-1',
              label: 'Step 1',
              callouts: [{ id: 'c1', title: 'Callout', bodyHtml: expansionBody }],
            },
          ],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          steps: [
            {
              id: 'step-1',
              label: 'Step 1',
              callouts: [
                {
                  id: 'c1',
                  title: 'Callout',
                  bodyHtml: 'a'.repeat(MAX_TEXT_FIELD_CHARS + 1),
                },
              ],
            },
          ],
        }),
      ).toBeNull();
    });

    it('enforces materialOverrides, electrodeOverrides, worldOverrides, and step numeric caps', () => {
      const step = (extra: Record<string, unknown>) => ({
        ...baseState,
        steps: [{ id: 'step-1', label: 'Step 1', callouts: [], ...extra }],
      });

      expect(
        validateSerializedExperimentState({
          ...baseState,
          materialOverrides: { 3: { bindingEnergy: 2.7, bondSlots: 1, valenceElectrons: 2 } },
        }),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          materialOverrides: { 3: { valenceElectrons: 1e6 } },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(step({ materialOverrides: { 3: { valenceElectrons: 1e6 } } })),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(step({ materialOverrides: { 3: { bondSlots: 5 } } })),
      ).toBeNull();

      expect(
        validateSerializedExperimentState(
          step({
            electrodeOverrides: [
              { role: 'plus', mode: 'ac', dcOffset: 0, acAmp: 4, acFreq: 0.05, acPhaseDeg: 180 },
            ],
          }),
        ),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ role: 'plus', acPhaseDeg: 999 }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ role: 'plus', dcOffset: 101 }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ role: 'plus', acAmp: 101 }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ role: 'plus', acFreq: 11 }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ dcVoltage: 101 }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ electrodeIndex: MAX_SHARE_ELECTRODES }] }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({ electrodeOverrides: [{ role: 'plus', mode: 'ac', frequency: 0.5 }] }),
        ),
      ).not.toBeNull();

      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { electronMass: 1e9 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { epsilon0: 1e-5 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { c: 0 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { dt: 2 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { nucleusMass: 0 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { nucleusSpring: 1e7 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { coreRadius: 11 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { surroundingsTemperature: 51 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { heatExchangeRate: 11 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { pumpRate: 101 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { fermiPressure: 101 },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          worldOverrides: { epsilon0: 1, electronMass: 1, dx: 1e-5 },
        }),
      ).not.toBeNull();

      expect(validateSerializedExperimentState(step({ warmupSteps: 120 }))).not.toBeNull();
      expect(validateSerializedExperimentState(step({ warmupSteps: MAX_WARMUP_STEPS }))).not.toBeNull();
      expect(validateSerializedExperimentState(step({ warmupSteps: MAX_WARMUP_STEPS + 1 }))).toBeNull();
      expect(validateSerializedExperimentState(step({ warmupSteps: 1e7 }))).toBeNull();
      expect(validateSerializedExperimentState(step({ warmupSteps: -1 }))).toBeNull();
    });

    it('enforces scope window, array, and string-length caps', () => {
      const step = (extra: Record<string, unknown>) => ({
        ...baseState,
        steps: [{ id: 'step-1', label: 'Step 1', callouts: [], ...extra }],
      });

      expect(
        validateSerializedExperimentState({
          ...baseState,
          scopeAvgSteps: 65_536,
          scopeTimePerDiv: 1e6,
        }),
      ).not.toBeNull();
      expect(
        validateSerializedExperimentState({ ...baseState, scopeAvgSteps: 65_537 }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({ ...baseState, scopeTimePerDiv: 1e6 + 1 }),
      ).toBeNull();
      expect(validateSerializedExperimentState(step({ scopeAvgSteps: 65_536 }))).not.toBeNull();
      expect(validateSerializedExperimentState(step({ scopeAvgSteps: 65_537 }))).toBeNull();
      expect(validateSerializedExperimentState(step({ scopeTimePerDiv: 1e6 }))).not.toBeNull();
      expect(validateSerializedExperimentState(step({ scopeTimePerDiv: 1e6 + 1 }))).toBeNull();

      const callouts = Array.from({ length: MAX_CALLOUTS_PER_STEP + 1 }, (_, i) => ({
        id: `c${i}`,
        title: 'C',
        bodyHtml: 'Body',
      }));
      expect(
        validateSerializedExperimentState({
          ...baseState,
          steps: [{ id: 'step-1', label: 'Step 1', callouts }],
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          steps: Array.from({ length: MAX_STEPS + 1 }, (_, i) => ({
            id: `step-${i}`,
            label: 'Step',
            callouts: [],
          })),
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({
            protectRects: Array.from({ length: MAX_PROTECT_RECTS_PER_STEP + 1 }, () => ({
              x0: 0,
              y0: 0,
              x1: 1,
              y1: 1,
            })),
          }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({
            cellPatches: Array.from({ length: MAX_CELL_PATCHES_PER_STEP + 1 }, () => ({
              x0: 0,
              y0: 0,
              x1: 1,
              y1: 1,
              material: 'metal',
            })),
          }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          prediction: {
            prompt: 'Q',
            options: Array.from({ length: MAX_PREDICTION_OPTIONS + 1 }, (_, i) => `O${i}`),
            correctIndex: 0,
            explanation: 'E',
          },
        }),
      ).toBeNull();

      expect(
        validateSerializedExperimentState({
          ...baseState,
          title: 't'.repeat(MAX_LABEL_CHARS + 1),
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          guidance: 'g'.repeat(MAX_TEXT_FIELD_CHARS + 1),
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          scene: { ...baseScene, electrodes: [
            {
              id: 1,
              label: 'e'.repeat(MAX_LABEL_CHARS + 1),
              mode: 'dc',
              dcVoltage: 1,
              acAmplitude: 0,
              frequency: 0,
              phase: 0,
              workFunction: 0.08,
            },
          ] },
        }),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({
            callouts: [{ id: 'c', title: 't'.repeat(MAX_LABEL_CHARS + 1), bodyHtml: 'Body' }],
          }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState(
          step({
            cellPatches: [{ x0: 0, y0: 0, x1: 1, y1: 1, material: 'm'.repeat(MAX_LABEL_CHARS + 1) }],
          }),
        ),
      ).toBeNull();
      expect(
        validateSerializedExperimentState({
          ...baseState,
          title: 't'.repeat(MAX_LABEL_CHARS),
          guidance: 'g'.repeat(MAX_TEXT_FIELD_CHARS),
        }),
      ).not.toBeNull();
    });
  });

});

