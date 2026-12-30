// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/experiments.ts — Defines the curated classroom experiment presets (`f1` through `f11` plus `sandbox`), progressive disclosure profiles, multi-step `LessonStep` storyboards, prediction questions, and locked `6.0` RC filter scene metadata/builders.
 * @scope Owns `PredictionQuestion`, `ExperimentUIProfile`, `LessonCallout`, `ElectrodeStepOverride`, `CellPatch`, `LessonStep`, `ExperimentPreset`, `ExperimentDefinition`, `CANONICAL_LESSON_WORLD`, locked RC scene constants/types (`RcSceneId`, `RcDriveSpec`, `RcRect`, `RcSceneMetadata`, `RcSceneBuild`, `RC_GRID`, `RC_SCENE_IDS`, `RC_AC_FREQUENCIES`, `RC_DC_VOLTAGE`, `RC_AC_PEAK_VOLTAGE`, `RC_LOWPASS_RECTS`, `RC_HIGHPASS_RECTS`, `rcBreakdownVoltage`, `rcAmmeterBandPure`), RC drive/scene builders (`buildRcDcOverrides`, `buildRcAcOverrides`, `buildF10RcLowPassScene`, `buildF11RcHighPassScene`), scene builders (`buildF1Scene`..`buildF9MosfetScene`), `STAGE1_EXPERIMENTS`, and `getExperimentById`.
 * @anti-scope Must never instantiate simulation engines or WebGPU contexts; must never specify `worldOverrides` that violate `checkStability(world)`; RC scene builders (`buildF10RcLowPassScene`, `buildF11RcHighPassScene`) must never call `validateRcScene`/`rcAmmeterBandPure` (collector wrapper owns validation).
 * @invariants
 * - THE ui/experiments module SHALL ensure every preset's `worldOverrides` merged with `DEFAULT_WORLD` passes `checkStability` (`surroundingsTemperature >= 0.25` at `dx = 0.5`) and specifies explicit `heatExchangeRate` and `fermiPressure: DEFAULT_FERMI_PRESSURE` (`0.60`) via `CANONICAL_LESSON_WORLD` to damp macroscopic Langmuir plasma oscillations.
 * - THE ui/experiments module SHALL standardize interactive presets (`STAGE1_EXPERIMENTS`) onto `CANONICAL_LESSON_WORLD` (`latticeScattering: 'displacementOnly'`, `coreRepulsion: 0.45`, `coreRadius: 0.50`, `heatExchangeRate: 0.10`) so `>98%` of conduction electrons delocalize with zero static core barrier between contacts and wires, while `f1-wide-vs-narrow` uses `latticeScattering: 'full'` (`coreRepulsion: 0.55`, `nucleusMass: 0.9`, `nucleusSpring: 25`, `heatExchangeRate: 0.01`) for constriction Joule heating and `f5-inductor` uses `CANONICAL_LESSON_WORLD` with a 1-turn `45°`-chamfered hollow-core C-loop whose contacts sit outside the `258`-site Vacuum core.
 * - THE ui/experiments module SHALL set `L01` `stepIndex: 0` `temperature` to `0.25` eV, `L01` `stepIndex: 0..3` `cellPatches` to inclusive `{ x0: 22, y0: 24, x1: 46, y1: 28 }` matching the half-open `[22, 47) x [24, 29)` body, `L02` `stepIndex: 3` `sourceVoltage` to `-14.0`, `L03` `stepIndex: 3` label/title to `"4. Ohm's Law & Wire Cross-Section"`, `L04` `stepIndex: 3` to zero-DC anti-phase AC (`dcOffset: 0`, `acAmp: 4.0`, `acFreq: 0.05`, `acPhaseDeg: 0 / 180`), and describe `f6-metal-temperature` as `displacementOnly` thermal nuclear-dipole / classical effusion scattering with `correctIndex: 0`.
 * - THE ui/experiments module SHALL author the locked `70x40` Block B (`L06`–`L08`) storyboards: `L06` `16x8` Silicon rail `[27, 43) x [22, 30)` at canonical `E_b = 2.70 eV` on `stepIndex 0..2` with `T = 0.25/0.45/0.65/0.25 eV` and `stepIndex 3` `bindingEnergy = 0.02 eV`; `L07` dual `13x7` pure-Silicon bars `[29, 42) x [27, 34)` and `[29, 42) x [16, 23)` with inclusive stride-2 `cellPatches` (`18` Donors top vs `24` Acceptors bottom, disclosed in guidance/callouts without "equally doped") and explicit per-step `probes`/`layers`; `L08` bottom-loop `+13 V`/`-6 V` geometry preserved with `voltageMapMode: 'rho'` on `L07` `stepIndex 3` and `L08` `stepIndex 0`/`3` omitted elsewhere so `applyLessonStep` resets to `'potential'`.
 * - THE ui/experiments module SHALL set `f8-pn-diode.uiProfile.voltageRange` to `{ min: -8, max: 15 }` so Student Mode stays inside the blocking reverse-bias regime, while guidance and the Step 4 callout direct sweeping voltage from `+13 V` to `-8 V` to observe `Charge rho` and `Band` `W_dep` widening and Teacher Unlock (`🔓 Teacher`) Zener breakdown beyond `-8 V`.
 * - THE ui/experiments module SHALL author the locked `112x64` Block D (`L12`–`L13`) storyboards: `L12` (`f10-rc-lowpass`, `lp-zsym-L16-d8W12`) `stepIndex 0..3` with `scopeAvgSteps: 64`, `scopeTimePerDiv` `[20, 50, 5, 20]`, DC `+8 V` on `stepIndex 0`, anti-phase AC `f = 0.005/0.05/0.01` on `stepIndex 1..3`, and `L13` (`f11-rc-highpass`, `hp-W2-L12-d14H10`) `stepIndex 0..3` with `scopeTimePerDiv` `[10, 10, 5, 50]`, `stepIndex 0` `warmupSteps: 160` DC `+8 V`, `stepIndex 1` DC `-8 V`, anti-phase AC `f = 0.05/0.005` on `stepIndex 2..3`, explicit 10-key `layers`, and populated `shortLabel` (`<= 24` chars) on all 44 storyboard steps.
 * - THE ui/experiments module SHALL author the locked `70x40` Block C (`L10` `f9-mosfet-transistor`) `G0_planar_8ion` storyboard with `worldOverrides: { ...CANONICAL_LESSON_WORLD }` (no `pumpRate` override), `8` sparse `Acceptor` ions at `j in {19, 21}` x `i in {31, 34, 37, 39}`, `Vacuum` isolation flanks `[24, 30) x [19, 21)` / `[40, 46) x [19, 21)`, `2`-cell surface `Silicon` channel `[30, 40) x [23, 25)`, `2`-cell `Insulator` gate oxide `[28, 42) x [25, 27)`, insulated `ContactPlus` Gate `[29, 41) x [27, 30)`, `defaultProbes` ordered `[V_channel, V_gs, I_DS]`, and `4` steps at `V_DS = 6.0`, `V_GS = [0.0, 2.0, 7.0, 7.0]`, `activeDockTab` `['band', 'scope', 'scope', 'scope']`, `scopeMode` `['yt', 'yt', 'yt', 'xy']`, and explicit 10-key `layers`.
 * - THE ui/experiments module SHALL keep `RC_LOWPASS_RECTS` Insulator at `[53, 65) x [28, 36)` (`96` sites, `d = 8`), `RC_HIGHPASS_RECTS` Insulator at `[41, 55) x [27, 37)` (`140` sites, `d = 14`), drive anti-phase `acPhaseDeg` `0/180` with `dcOffset: 0` and `acAmp: peakVoltage / 2` in `buildRcAcOverrides`, explicit `+voltage/2`/`-voltage/2` DC configs in `buildRcDcOverrides`, and configure `scene.source`/`scene.switchOpen = false`/explicit `scene.electrodes` in `buildF10RcLowPassScene`/`buildF11RcHighPassScene` without calling scene validation.
 * - IF `getExperimentById(id)` is called with an unknown preset ID, THEN THE ui/experiments module SHALL throw an `Error` identifying the unknown preset ID.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 */

import {
  createScene,
  paintRect,
  MaterialCode,
  siteMaterial,
  computeMaxFreeDensity,
  type Scene,
} from '../sim/scene.js';
import { DEFAULT_MATERIALS } from '../sim/materials.js';
import { discoverElectrodes } from '../sim/psu.js';
import {
  CANONICAL_LESSON_WORLD,
  DEFAULT_WORLD,
  DEFAULT_FERMI_PRESSURE,
  checkStability,
  type WorldSettings,
} from '../sim/world.js';
import { DEFAULT_LAYERS, type LayerVisibility, type VoltageMapMode } from './layers.js';
import type { BrushTool } from './painter.js';
import type { Probe } from './probes.js';

export interface PredictionQuestion {
  prompt: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
}

export interface ExperimentUIProfile {
  visibleBrushes: readonly BrushTool[];
  showVoltageSlider: boolean;
  showTemperatureSlider: boolean;
  showSwitchToggle: boolean;
  showWorldSettings: boolean;
  visibleLayers: ReadonlyArray<keyof LayerVisibility>;
  allowProbes: boolean;
  readonly showGateVoltageSlider?: boolean;
  readonly voltageRange?: { readonly min: number; readonly max: number };
}

export interface LessonCallout {
  id: string;
  title: string;
  bodyHtml: string;
  cardPos?: { x: number; y: number }; // normalized [0, 1] inside safeRect
  cardWidth?: number; // clamped [220, 360] CSS px
  targetCell?: { x: number; y: number }; // y-up grid cell (i, j)
}

export interface ElectrodeStepOverride {
  electrodeIndex?: number;
  role?: 'plus' | 'minus' | 'gate';
  mode?: 'dc' | 'ac';
  dcOffset?: number;
  acAmp?: number;
  acFreq?: number;
  acPhaseDeg?: number;
  workFunction?: number;
}

export interface CellPatch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  material: MaterialCode | BrushTool | string;
  stride?: 1 | 2 | 3;
}

export interface LessonStep {
  id: string;
  label: string;
  shortLabel?: string;
  cameraRect?: { x0: number; y0: number; x1: number; y1: number };
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  protectRects?: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  sourceVoltage?: number;
  gateVoltage?: number;
  temperature?: number;
  switchClosed?: boolean;
  materialOverrides?: Partial<
    Record<
      MaterialCode,
      Partial<{
        valenceElectrons: number;
        bondSlots: number;
        bindingEnergy: number;
        bondStiffness: number;
        energyOffset: number;
      }>
    >
  >;
  electrodeOverrides?: ElectrodeStepOverride[];
  probes?: Probe[];
  layers?: Partial<LayerVisibility>;
  activeDockTab?: 'scope' | 'band';
  scopeMode?: 'yt' | 'xy';
  voltageMapMode?: VoltageMapMode;
  scopeAvgSteps?: number;
  scopeTimePerDiv?: number;
  ghostTraceId?: string | null;
  cellPatches?: CellPatch[];
  warmupSteps?: number;
  callouts: LessonCallout[];
  showPrediction?: boolean;
}

export interface ExperimentPreset {
  id: string;
  title: string;
  subtitle: string;
  guidance: string;
  prediction?: PredictionQuestion;
  buildScene(): Scene;
  worldOverrides?: Partial<WorldSettings>;
  defaultLayers: LayerVisibility;
  uiProfile: ExperimentUIProfile;
  defaultProbes: Probe[];
  readonly defaultGateVoltage?: number;
  steps?: LessonStep[];
}

export type ExperimentDefinition = ExperimentPreset;

export { CANONICAL_LESSON_WORLD };

export type RcSceneId = 'f10-rc-lowpass' | 'f11-rc-highpass';

export type RcDriveSpec =
  | { mode: 'dc'; voltage: number }
  | { mode: 'ac'; peakVoltage: number; frequency: number };

export interface RcRect {
  name: string;
  material: MaterialCode;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RcSceneMetadata {
  scene: RcSceneId;
  geometry: string;
  width: number;
  height: number;
  minVac: readonly [number, number];
  insulatorThickness: number;
  drive: RcDriveSpec;
}

export interface RcSceneBuild {
  scene: Scene;
  probes: Probe[];
  metadata: RcSceneMetadata;
}

export const RC_GRID = { width: 112, height: 64 } as const;
export const RC_SCENE_IDS = ['f10-rc-lowpass', 'f11-rc-highpass'] as const;
export const RC_AC_FREQUENCIES = [0.005, 0.05] as const;
export const RC_DC_VOLTAGE = 8.0;
export const RC_AC_PEAK_VOLTAGE = 8.0;

/** Locked `lp-zsym-L16-d8W12` orthogonal vertical-gap shunt-C geometry. */
export const RC_LOWPASS_RECTS: readonly RcRect[] = [
  { name: 'ContactMinus', material: MaterialCode.ContactMinus, x0: 25, y0: 27, x1: 31, y1: 37 },
  { name: 'leadL', material: MaterialCode.Metal, x0: 31, y0: 28, x1: 37, y1: 38 },
  { name: 'neck', material: MaterialCode.Metal, x0: 37, y0: 36, x1: 53, y1: 38 },
  { name: 'topPlate', material: MaterialCode.Metal, x0: 53, y0: 36, x1: 65, y1: 40 },
  { name: 'Insulator', material: MaterialCode.Insulator, x0: 53, y0: 28, x1: 65, y1: 36 },
  { name: 'botPlate', material: MaterialCode.Metal, x0: 53, y0: 24, x1: 65, y1: 28 },
  { name: 'botBus', material: MaterialCode.Metal, x0: 65, y0: 22, x1: 75, y1: 28 },
  { name: 'leadR', material: MaterialCode.Metal, x0: 75, y0: 22, x1: 81, y1: 36 },
  { name: 'ContactPlus', material: MaterialCode.ContactPlus, x0: 81, y0: 27, x1: 87, y1: 37 },
];

/** Locked `hp-W2-L12-d14H10` 1D series-C + series-R geometry. */
export const RC_HIGHPASS_RECTS: readonly RcRect[] = [
  { name: 'ContactMinus', material: MaterialCode.ContactMinus, x0: 27, y0: 27, x1: 33, y1: 37 },
  { name: 'leadL', material: MaterialCode.Metal, x0: 33, y0: 28, x1: 39, y1: 36 },
  { name: 'plateL', material: MaterialCode.Metal, x0: 39, y0: 27, x1: 41, y1: 37 },
  { name: 'Insulator', material: MaterialCode.Insulator, x0: 41, y0: 27, x1: 55, y1: 37 },
  { name: 'plateR', material: MaterialCode.Metal, x0: 55, y0: 27, x1: 57, y1: 37 },
  { name: 'mid', material: MaterialCode.Metal, x0: 57, y0: 28, x1: 61, y1: 36 },
  { name: 'neck', material: MaterialCode.Metal, x0: 61, y0: 31, x1: 73, y1: 33 },
  { name: 'leadR', material: MaterialCode.Metal, x0: 73, y0: 28, x1: 79, y1: 36 },
  { name: 'ContactPlus', material: MaterialCode.ContactPlus, x0: 79, y0: 27, x1: 85, y1: 37 },
];

export function rcBreakdownVoltage(insulatorThickness: number): number {
  const ins = DEFAULT_MATERIALS[MaterialCode.Insulator];
  return (
    insulatorThickness *
    Math.sqrt(ins.bondStiffness * ins.freeingEnergy) *
    Math.exp(-0.5)
  );
}

export function rcAmmeterBandPure(
  scene: Scene,
  probe: Probe,
  material: MaterialCode,
): boolean {
  if (probe.type !== 'ammeter') return false;
  const isVertical = probe.x0 === probe.x1;
  const fixed = Math.round(isVertical ? probe.x0 : probe.y0);
  const lo = Math.min(isVertical ? probe.y0 : probe.x0, isVertical ? probe.y1 : probe.x1);
  const hi = Math.max(isVertical ? probe.y0 : probe.x0, isVertical ? probe.y1 : probe.x1);
  for (let along = Math.round(lo); along < Math.round(hi); along++) {
    for (let offset = -2; offset <= 2; offset++) {
      const i = isVertical ? fixed + offset : along;
      const j = isVertical ? along : fixed + offset;
      if (siteMaterial(scene, i, j) !== material) return false;
    }
  }
  return true;
}

function paintRcRects(scene: Scene, rects: readonly RcRect[]): void {
  for (const rect of rects) {
    paintRect(scene, rect.x0, rect.y0, rect.x1, rect.y1, rect.material);
  }
}

function configureRcDrive(scene: Scene, drive: RcDriveSpec): void {
  scene.source =
    drive.mode === 'dc'
      ? { voltage: drive.voltage, on: true }
      : { voltage: 0, on: true };
  scene.switchOpen = false;
  const discovery = discoverElectrodes(scene);
  if (
    discovery.electrodes.length !== 2 ||
    discovery.electrodes.filter((e) => e.isPlusSeed).length !== 1
  ) {
    throw new Error(
      `RC scene must discover exactly one ContactPlus and one ContactMinus electrode, got ${discovery.electrodes.length}`,
    );
  }
  for (const electrode of discovery.electrodes) {
    const cfg = electrode.config;
    if (drive.mode === 'dc') {
      cfg.mode = 'dc';
      cfg.dcVoltage = (electrode.isPlusSeed ? 1 : -1) * (drive.voltage / 2);
      cfg.acAmplitude = 0;
      cfg.frequency = 0;
      cfg.phase = 0;
    } else {
      cfg.mode = 'ac';
      cfg.dcVoltage = 0;
      cfg.acAmplitude = drive.peakVoltage / 2;
      cfg.frequency = drive.frequency;
      cfg.phase = electrode.isPlusSeed ? 0 : Math.PI;
    }
  }
  scene.electrodes = discovery.electrodes.map((e) => e.config);
}

export function buildRcDcOverrides(voltage: number): ElectrodeStepOverride[] {
  return [
    { role: 'plus', mode: 'dc', dcOffset: voltage / 2, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
    { role: 'minus', mode: 'dc', dcOffset: -voltage / 2, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
  ];
}

export function buildRcAcOverrides(
  acFreq: number,
  peakVoltage: number = RC_AC_PEAK_VOLTAGE,
): ElectrodeStepOverride[] {
  const halfPeak = peakVoltage / 2;
  return [
    { role: 'plus', mode: 'ac', dcOffset: 0, acAmp: halfPeak, acFreq, acPhaseDeg: 0 },
    { role: 'minus', mode: 'ac', dcOffset: 0, acAmp: halfPeak, acFreq, acPhaseDeg: 180 },
  ];
}

export function buildF10RcLowPassScene(
  seed = 1,
  drive: RcDriveSpec = { mode: 'dc', voltage: RC_DC_VOLTAGE },
): Scene {
  const scene = createScene(RC_GRID.width, RC_GRID.height, seed);
  paintRcRects(scene, RC_LOWPASS_RECTS);
  configureRcDrive(scene, drive);
  return scene;
}

export function buildF11RcHighPassScene(
  seed = 1,
  drive: RcDriveSpec = { mode: 'dc', voltage: RC_DC_VOLTAGE },
): Scene {
  const scene = createScene(RC_GRID.width, RC_GRID.height, seed);
  paintRcRects(scene, RC_HIGHPASS_RECTS);
  configureRcDrive(scene, drive);
  return scene;
}

export function validateRcScene(scene: Scene, probes: Probe[]): void {
  const stability = checkStability(DEFAULT_WORLD, computeMaxFreeDensity(scene));
  if (!stability.ok) {
    throw new Error(`RC scene stability violated: ${stability.violations.join('; ')}`);
  }
  const inProbe = probes.find((p) => p.label === 'I_in');
  const midProbe = probes.find((p) => p.label === 'I_mid');
  if (
    !inProbe ||
    !midProbe ||
    !rcAmmeterBandPure(scene, inProbe, MaterialCode.Metal) ||
    !rcAmmeterBandPure(scene, midProbe, MaterialCode.Insulator)
  ) {
    throw new Error('RC scene ammeter [-2..+2] pure-material clearance check failed');
  }
}

/**
 * Builds L01 first-principles materials bar scene (70x40, left-to-right rail):
 * ContactMinus on the left [6..14) x [23..30), Metal leads [14..22) & [47..56) x [24..29),
 * central test bar [22..47) x [24..29) (Metal by default), and ContactPlus on the right [56..64) x [23..30).
 */
function buildL01MaterialsScene(seed = 1, voltage = 6.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  paintRect(scene, 6, 23, 14, 30, MaterialCode.ContactMinus);
  paintRect(scene, 14, 24, 22, 29, MaterialCode.Metal);
  paintRect(scene, 22, 24, 47, 29, MaterialCode.Metal);
  paintRect(scene, 47, 24, 56, 29, MaterialCode.Metal);
  paintRect(scene, 56, 23, 64, 30, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F1-style wide-vs-narrow constriction scene (70x40, left-to-right rail):
 * ContactMinus on the left [4..12) x [23..29), wide Metal wire [12..32) x [23..29) (width 6),
 * narrow Metal neck [32..52) x [25..25+segmentWidth) (width 3), right Metal shoulder [52..58) x [23..29),
 * and ContactPlus on the right [58..66) x [23..29).
 */
function buildF1Scene(segmentWidth: number, seed = 1, voltage = 4.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  paintRect(scene, 4, 23, 12, 29, MaterialCode.ContactMinus);
  paintRect(scene, 12, 23, 32, 29, MaterialCode.Metal);

  const segY0 = 25;
  const segY1 = segY0 + segmentWidth;
  paintRect(scene, 32, segY0, 52, segY1, MaterialCode.Metal);

  paintRect(scene, 52, 23, 58, 29, MaterialCode.Metal);
  paintRect(scene, 58, 23, 66, 29, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds closed-loop F1 circuit scene for Poynting energy-flow (`f3`) and classical temperature (`f6`):
 * length 40 test wire of specified width at y in [25, 25+segmentWidth), returning through bottom battery.
 */
function buildF1LoopScene(segmentWidth: number, seed = 1, voltage = 1.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  const segY0 = 25;
  const segY1 = segY0 + segmentWidth;
  paintRect(scene, 15, segY0, 55, segY1, MaterialCode.Metal);

  // Left lead (width 10): x in [5, 15), y in [5, 31)
  paintRect(scene, 5, 5, 15, 31, MaterialCode.Metal);

  // Right lead (width 10): x in [55, 65), y in [5, 31)
  paintRect(scene, 55, 5, 65, 31, MaterialCode.Metal);

  // Bottom lead with battery:
  paintRect(scene, 5, 5, 25, 15, MaterialCode.Metal);
  paintRect(scene, 25, 5, 34, 15, MaterialCode.ContactMinus);
  paintRect(scene, 34, 5, 36, 15, MaterialCode.Insulator);
  paintRect(scene, 36, 5, 45, 15, MaterialCode.ContactPlus);
  paintRect(scene, 45, 5, 65, 15, MaterialCode.Metal);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F2-style straight horizontal conduction rail (70x40, left-to-right):
 * ContactMinus on the left [4..15) x [19..28) (99 sites), straight Metal wire [15..55) x [21..25) (length 40, width 4),
 * and ContactPlus on the right [55..66) x [19..28) (99 sites).
 */
function buildF2Scene(seed = 1, voltage = 4.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  paintRect(scene, 4, 19, 15, 28, MaterialCode.ContactMinus);
  paintRect(scene, 15, 21, 55, 25, MaterialCode.Metal);
  paintRect(scene, 55, 19, 66, 28, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F4-style parallel-plate capacitor scene (70x40, left-to-right rail):
 * Left ContactMinus [20..28) x [18..22), short left Metal lead [28..32) x [19..21),
 * vertical left Metal plate [32..33) x [15..25), dielectric Insulator gap [33..37) x [15..25),
 * vertical right Metal plate [37..38) x [15..25), short right Metal lead [38..42) x [19..21),
 * and right ContactPlus [42..50) x [18..22).
 */
function buildF4Scene(hasDielectric: boolean, seed = 1, voltage = 4.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  paintRect(scene, 20, 18, 28, 22, MaterialCode.ContactMinus);
  paintRect(scene, 28, 19, 32, 21, MaterialCode.Metal);
  paintRect(scene, 32, 15, 33, 25, MaterialCode.Metal);

  if (hasDielectric) {
    paintRect(scene, 33, 15, 37, 25, MaterialCode.Insulator);
  }

  paintRect(scene, 37, 15, 38, 25, MaterialCode.Metal);
  paintRect(scene, 38, 19, 42, 21, MaterialCode.Metal);
  paintRect(scene, 42, 18, 50, 22, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds the F5 hollow-core inductor: a 1-turn symmetric 8-site-wide 45°-chamfered C-loop
 * on 70x40 enclosing 258 pure Vacuum core sites in [24, 46) x [14, 26), driven by exterior
 * ContactMinus [14, 24) x [6, 19) and ContactPlus [14, 24) x [21, 34) pads separated by a
 * 2-site Vacuum bridge, with a 2x8 Switch [30, 32) x [6, 14) in the bottom arm.
 */
export function buildF5SpiralScene(seed = 1, voltage = 8.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  // Exterior left pads (130 sites each) separated by the 2-site Vacuum bridge [14, 24) x [19, 21):
  paintRect(scene, 14, 6, 24, 19, MaterialCode.ContactMinus);
  paintRect(scene, 14, 21, 24, 34, MaterialCode.ContactPlus);

  // Bottom 8-wide arm: 6-site pre-switch Metal, 2x8 Switch, 14-site post-switch Metal:
  paintRect(scene, 24, 6, 30, 14, MaterialCode.Metal);
  paintRect(scene, 30, 6, 32, 14, MaterialCode.Switch);
  paintRect(scene, 32, 6, 54, 14, MaterialCode.Metal);

  // Right 8-wide vertical arm and top 8-wide return arm:
  paintRect(scene, 46, 6, 54, 34, MaterialCode.Metal);
  paintRect(scene, 24, 26, 54, 34, MaterialCode.Metal);

  // 45° right-side chamfers: 7-step outer miter plus 2-step inner fillet leave
  // 258 pure Vacuum core sites inside [24, 46) x [14, 26):
  for (let b = 0; b <= 6; b++) {
    for (let d = 0; d <= 6 - b; d++) {
      scene.materials[(6 + b) * width + (53 - d)] = MaterialCode.Vacuum;
      scene.materials[(33 - b) * width + (53 - d)] = MaterialCode.Vacuum;
    }
  }
  for (let b = 0; b <= 1; b++) {
    for (let d = 0; d <= 1 - b; d++) {
      scene.materials[(14 + b) * width + (45 - d)] = MaterialCode.Metal;
      scene.materials[(25 - b) * width + (45 - d)] = MaterialCode.Metal;
    }
  }

  scene.source = { voltage, on: true };
  scene.switchOpen = false;
  return scene;
}

/**
 * Builds the locked L06 (`f7-silicon-temperature`) 70x40 left-to-right rail:
 * ContactMinus [6, 14) x [22, 30), Metal [14, 27), Silicon [27, 43) x [22, 30) (16x8),
 * Metal [43, 56), and ContactPlus [56, 64) x [22, 30), with zero non-Vacuum sites at y < 14.
 */
function buildF7Scene(seed = 1, voltage = 6.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  paintRect(scene, 6, 22, 14, 30, MaterialCode.ContactMinus);
  paintRect(scene, 14, 22, 27, 30, MaterialCode.Metal);
  paintRect(scene, 27, 22, 43, 30, MaterialCode.Silicon);
  paintRect(scene, 43, 22, 56, 30, MaterialCode.Metal);
  paintRect(scene, 56, 22, 64, 30, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds open sandbox editor canvas with a bottom battery.
 */
function buildSandboxScene(seed = 1): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  // Left and right Metal vertical leads (width 9):
  paintRect(scene, 6, 6, 15, 30, MaterialCode.Metal);
  paintRect(scene, 55, 6, 64, 30, MaterialCode.Metal);

  // Bottom return path with PSU electrodes:
  paintRect(scene, 6, 6, 25, 14, MaterialCode.Metal);
  paintRect(scene, 25, 6, 34, 14, MaterialCode.ContactMinus);
  paintRect(scene, 34, 6, 36, 14, MaterialCode.Insulator);
  paintRect(scene, 36, 6, 45, 14, MaterialCode.ContactPlus);
  paintRect(scene, 45, 6, 64, 14, MaterialCode.Metal);

  scene.source = { voltage: 1.0, on: true };
  return scene;
}

/**
 * Builds F8-style PN junction diode: a compact 20-cell host Silicon crystal bar [25..45) x [23..30)
 * doped with sparse P-type Acceptor ions on the left [25..35) and sparse N-type Donor ions
 * on the right [35..45), fed by Metal wire leads connected to compact bottom battery pads.
 */
function buildF8DiodeScene(seed: number = 1, voltage: number = 6.0): Scene {
  const s = createScene(70, 40, seed);
  s.fieldBoundary = 'absorbing';

  // 1. Compact 20-cell host Silicon semiconductor bar: [25..45) x [23..30)
  paintRect(s, 25, 23, 45, 30, MaterialCode.Silicon);

  // 2. Sparse P-type Acceptor dopant ions in P-region [25..35) x [23..30)
  // Placed at i = 26, 28, 30, 32, 34 so all x = 25 (y = 23..29) interface cells are within
  // isPDopedSite radius and no immobilized (-1, +1) dipole sits on the x = 25 anode contact.
  for (let j = 23; j < 30; j += 2) {
    for (let i = 26; i < 35; i += 2) {
      s.materials[j * s.width + i] = MaterialCode.Acceptor;
    }
  }

  // 3. Sparse N-type Donor dopant ions in N-region [35..45) x [23..30)
  // Placed at i = 36, 38, 40, 42, 44 so all x = 44 (y = 23..29) interface cells are within
  // isNDopedSite radius right up to the x = 45 Metal cathode contact.
  for (let j = 23; j < 30; j += 2) {
    for (let i = 36; i < 45; i += 2) {
      s.materials[j * s.width + i] = MaterialCode.Donor;
    }
  }

  // 4. Real Metal wire leads connecting bottom battery pads to the top diode bar
  // Left vertical leg and top-left horizontal lead:
  paintRect(s, 8, 6, 18, 13, MaterialCode.Metal);
  paintRect(s, 8, 13, 15, 30, MaterialCode.Metal);
  paintRect(s, 15, 23, 25, 30, MaterialCode.Metal);

  // Right vertical leg and top-right horizontal lead:
  paintRect(s, 52, 6, 62, 13, MaterialCode.Metal);
  paintRect(s, 55, 13, 62, 30, MaterialCode.Metal);
  paintRect(s, 45, 23, 55, 30, MaterialCode.Metal);

  // 5. Compact bottom battery contacts (9x7 = 63 sites each) with wide 16-cell separation [27..43)
  paintRect(s, 18, 6, 27, 13, MaterialCode.ContactPlus);
  paintRect(s, 43, 6, 52, 13, MaterialCode.ContactMinus);

  s.source = { voltage, on: true };
  return s;
}

/**
 * Builds the locked L07 (`f7b-extrinsic-doping`) 70x40 dual-bar scene:
 * ContactMinus [6, 14) x [16, 34) and ContactPlus [56, 64) x [16, 34);
 * top branch y in [27, 34) and bottom branch y in [16, 23) each carry
 * Metal [14, 29), a pure intrinsic Silicon bar [29, 42), and Metal [42, 56).
 */
function buildF7bScene(seed: number = 1, voltage: number = 6.0): Scene {
  const scene = createScene(70, 40, seed);

  paintRect(scene, 6, 16, 14, 34, MaterialCode.ContactMinus);
  paintRect(scene, 56, 16, 64, 34, MaterialCode.ContactPlus);

  // Top branch (y in [27, 34)): 13x7 intrinsic Silicon bar [29, 42)
  paintRect(scene, 14, 27, 29, 34, MaterialCode.Metal);
  paintRect(scene, 29, 27, 42, 34, MaterialCode.Silicon);
  paintRect(scene, 42, 27, 56, 34, MaterialCode.Metal);

  // Bottom branch (y in [16, 23)): 13x7 intrinsic Silicon bar [29, 42)
  paintRect(scene, 14, 16, 29, 23, MaterialCode.Metal);
  paintRect(scene, 29, 16, 42, 23, MaterialCode.Silicon);
  paintRect(scene, 42, 16, 56, 23, MaterialCode.Metal);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds the locked L10 (`f9-mosfet-transistor`) `70x40` `G0_planar_8ion` N-channel MOSFET scene:
 * - Vacuum isolation flanks [24, 30) x [19, 21) and [40, 46) x [19, 21)
 * - Source ContactMinus [6, 14) x [17, 25)
 * - Source Metal lead + Ohmic P-body tie [14, 24) x [17, 25) and [24, 35) x [17, 19)
 * - Planar 10x4 P-Well Silicon [30, 40) x [19, 23) with 8 sparse Acceptor ions
 * - N+ Source Donor [24, 30) x [21, 25) and N+ Drain Donor [40, 46) x [21, 25)
 * - 2-cell surface Silicon inversion channel [30, 40) x [23, 25)
 * - Drain Metal lead [46, 56) x [21, 25) and Drain ContactPlus [56, 64) x [17, 25)
 * - 2-cell Gate Oxide Insulator [28, 42) x [25, 27)
 * - Insulated Gate ContactPlus [29, 41) x [27, 30)
 */
export function buildF9MosfetScene(seed: number = 1, voltage: number = 6.0): Scene {
  const scene = createScene(70, 40, seed);
  paintRect(scene, 24, 19, 30, 21, MaterialCode.Vacuum);
  paintRect(scene, 40, 19, 46, 21, MaterialCode.Vacuum);
  paintRect(scene, 6, 17, 14, 25, MaterialCode.ContactMinus);
  paintRect(scene, 14, 17, 24, 25, MaterialCode.Metal);
  paintRect(scene, 24, 17, 35, 19, MaterialCode.Metal);
  paintRect(scene, 30, 19, 40, 23, MaterialCode.Silicon);
  for (const j of [19, 21]) {
    for (const i of [31, 34, 37, 39]) {
      scene.materials[j * scene.width + i] = MaterialCode.Acceptor;
    }
  }
  paintRect(scene, 24, 21, 30, 25, MaterialCode.Donor);
  paintRect(scene, 40, 21, 46, 25, MaterialCode.Donor);
  paintRect(scene, 30, 23, 40, 25, MaterialCode.Silicon);
  paintRect(scene, 46, 21, 56, 25, MaterialCode.Metal);
  paintRect(scene, 56, 17, 64, 25, MaterialCode.ContactPlus);
  paintRect(scene, 28, 25, 42, 27, MaterialCode.Insulator);
  paintRect(scene, 29, 27, 41, 30, MaterialCode.ContactPlus);
  scene.source = { voltage, on: true };
  return scene;
}

export const STAGE1_EXPERIMENTS: readonly ExperimentPreset[] = [
  {
    id: 'f1-materials-first-principles',
    title: '0. Conductors, Insulators, Semiconductors & Semimetals',
    subtitle: 'How covalent bond slots, binding energy, lattice scattering, carrier density, and temperature co-govern electrical conduction',
    guidance:
      'At fixed temperature and lattice geometry, compare how two microscopic bond parameters — covalent bond slots (bondSlots) and binding energy (E_b = E_C − E_V) — govern conduction alongside lattice scattering, carrier density, and temperature. In a Metal (bondSlots = 0, E_b = 0), unbound conduction electrons roam freely. In an Insulator (bondSlots = 1, E_b = 4.50 eV), electrons are locked in deep smooth Gaussian covalent orbital wells across a wide energy gap. In a Semimetal (E_b = 0.04 eV), conduction and valence bands nearly touch so mobile electrons and holes coexist at the simulated temperature T = 0.25 eV. Because the simulation compresses energies onto a coarse scale, the thermal ratio E_b / k_B T is tiny here (0.04 / 0.25 ≈ 0.16) at the same T = 0.25 eV where a Semiconductor (E_b = 1.10 eV) remains nearly frozen out (E_b / k_B T ≈ 4.4).',
    prediction: {
      prompt:
        'What distinguishes a semimetal (E_b → 0 with covalent bond slots) from both a wide-gap insulator and an ordinary-gap semiconductor at the same temperature?',
      options: [
        'Its covalent bond energy gap is much smaller than k_B T, so thermal excitation creates mobile free electrons and mobile bond vacancies (holes) at the same simulated temperature where an ordinary semiconductor stays mostly frozen out',
        'Its atomic nuclei become mobile and carry the electric current',
        'It blocks all electric current until the voltage exceeds 100 V',
      ],
      correctIndex: 0,
      explanation:
        'When a crystal has covalent bond slots (bondSlots > 0) with a tiny binding energy (E_b = 0.04 eV), the conduction band (E_C) and valence band (E_V) nearly touch. In the simulation’s compressed energy scale, E_b / k_B T = 0.04 / 0.25 ≈ 0.16 is far below 1 at the standard T = 0.25 eV, so thermal lattice fluctuations readily excite electrons out of bond slots and create coexisting mobile electrons and holes, whereas an ordinary semiconductor with E_b = 1.10 eV has E_b / k_B T ≈ 4.4 and stays mostly frozen out at the same temperature.',
    },
    buildScene: () => buildL01MaterialsScene(1, 6.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: true,
      nucleiVibration: true,
      electricField: true,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['metal', 'insulator', 'silicon', 'eraser'],
      showVoltageSlider: true,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'vacancies',
        'nucleiVibration',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 21, ay: 26.5, bx: 48, by: 26.5 },
      { id: 'a1', type: 'ammeter', label: 'I_bar', x0: 35, y0: 23, x1: 35, y1: 30 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Inside a Conductor (Metal)',
        shortLabel: '1. Conductor (Metal)',
        cameraRect: { x0: 20, y0: 20, x1: 50, y1: 33 },
        spotlightRect: { x0: 22, y0: 24, x1: 47, y1: 29 },
        protectRects: [{ x0: 22, y0: 24, x1: 47, y1: 29 }],
        cellPatches: [{ x0: 22, y0: 24, x1: 46, y1: 28, material: 'metal' }],
        sourceVoltage: 0.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: true,
          electricField: false,
          voltageMap: false,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c1-metal',
            title: '1. Inside a Conductor (Metal)',
            bodyHtml:
              'In a <b>Metal</b> (<code>bondSlots = 0, E<sub>b</sub> = 0.0 eV</code>), valence electrons are unbound and roam freely in a gapless conduction sea even at <b>0 V</b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Inside an Insulator (Wide Bandgap)',
        shortLabel: '2. Insulator Bandgap',
        cameraRect: { x0: 20, y0: 20, x1: 50, y1: 33 },
        spotlightRect: { x0: 22, y0: 24, x1: 47, y1: 29 },
        protectRects: [{ x0: 22, y0: 24, x1: 47, y1: 29 }],
        cellPatches: [{ x0: 22, y0: 24, x1: 46, y1: 28, material: 'insulator' }],
        materialOverrides: {
          [MaterialCode.Insulator]: {
            bondSlots: 1,
            bindingEnergy: 4.5,
          },
        },
        sourceVoltage: 6.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          electricField: true,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c2-insulator',
            title: '2. Inside an Insulator (Wide Bandgap)',
            bodyHtml:
              'Morphing the bar to an <b>Insulator</b> (<code>bondSlots = 1, E<sub>b</sub> = 4.50 eV</code>) locks electrons into deep smooth Gaussian covalent orbital wells across a wide <b>4.50 eV</b> energy gap, blocking steady current (<b>I ≈ 0.00 A</b>).',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Semiconductor vs. Semimetal (Closing the Gap)',
        shortLabel: '3. Semimetal vs. Semi',
        cameraRect: { x0: 20, y0: 20, x1: 50, y1: 33 },
        spotlightRect: { x0: 22, y0: 24, x1: 47, y1: 29 },
        protectRects: [{ x0: 22, y0: 24, x1: 47, y1: 29 }],
        cellPatches: [{ x0: 22, y0: 24, x1: 46, y1: 28, material: 'silicon' }],
        materialOverrides: {
          [MaterialCode.Silicon]: {
            bindingEnergy: 0.04,
          },
        },
        sourceVoltage: 4.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          vacancies: true,
          bondingElectrons: true,
          electricField: true,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c3-semimetal',
            title: '3. Semiconductor vs. Semimetal (Closing the Gap)',
            bodyHtml:
              'Collapsing the Silicon bandgap to <code>E<sub>b</sub> = 0.04 eV</code> creates a <b>semimetal</b>: conduction and valence bands nearly touch, so the compressed thermal ratio <code>E<sub>b</sub> / k<sub>B</sub>T ≈ 0.16</code> at <code>T = 0.25 eV</code> lets mobile <b>Free e⁻</b> and <b>Holes</b> coexist.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Interactive Bandgap Explorer',
        shortLabel: '4. Bandgap Explorer',
        cameraRect: { x0: 4, y0: 21, x1: 66, y1: 32 },
        spotlightRect: null,
        cellPatches: [{ x0: 22, y0: 24, x1: 46, y1: 28, material: 'silicon' }],
        materialOverrides: {
          [MaterialCode.Silicon]: {
            bindingEnergy: 1.1,
          },
        },
        sourceVoltage: 6.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          vacancies: true,
          bondingElectrons: true,
          electricField: true,
        },
        activeDockTab: 'band',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-explorer',
            title: '4. Interactive Bandgap Explorer',
            bodyHtml:
              'At <code>E<sub>b</sub> = 1.10 eV</code> (Silicon), thermal vibrations excite moderate carrier pairs. Open the <b>Material</b> editor to sweep <code>E<sub>b</sub></code> live between semimetal (<code>0.00 eV</code>), semiconductor (<code>1.10 eV</code>), and insulator (<code>4.00 eV</code>).',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
    ],
  },

  {
    id: 'f2-field-before-flow',
    title: '1. Field Before Flow (First Lesson)',
    subtitle: 'Electromagnetic waves propagate much faster than electron drift',
    guidance:
      'Switch the voltage source on and watch the electromagnetic field wave establish a potential gradient across the circuit at light speed (c = 5). The E-field overlay shows the field in gaps, insulators, semiconductors, and surrounding space; the free-electron and current-density (J) overlays show the conduction response along the straight horizontal wire, where electrons everywhere begin drifting smoothly from left (−) to right (+) simultaneously—without waiting for electrons behind them to push them forward, and without sloshing into transverse wall waves.',
    prediction: {
      prompt: 'When the battery is switched on, which electrons in the circuit start moving first?',
      options: [
        'Electrons nearest to the negative terminal push the ones ahead of them like dominos',
        'Electrons begin drifting almost simultaneously all along the wire as the electromagnetic field front reaches them',
        'Electrons at the positive terminal get sucked in first',
      ],
      correctIndex: 1,
      explanation:
        'An electric circuit is driven by the electromagnetic field, not mechanical domino collisions. The field wave propagates along the wire at the speed of light and exerts an immediate longitudinal force on the degenerate electron sea at every location it reaches, initiating smooth collective drift across the entire wire while individual electrons drift at a fraction of the wave speed.',
    },
    buildScene: () => buildF2Scene(1, 4.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      electricField: true,
      bondingElectrons: false,
      vacancies: false,
      nucleiVibration: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: [],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
        'energyFlow',
      ],
      allowProbes: false,
    },
    defaultProbes: [],
    steps: [
      {
        id: 'step-1',
        label: '1. Thermal Motion vs. Net Current (0 V)',
        shortLabel: '1. Thermal vs. Drift',
        cameraRect: { x0: 19, y0: 16, x1: 51, y1: 32 },
        spotlightRect: { x0: 15, y0: 21, x1: 55, y1: 25 },
        protectRects: [{ x0: 15, y0: 21, x1: 55, y1: 25 }],
        sourceVoltage: 0.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          currentDensity: true,
          nucleiVibration: true,
          electricField: false,
          surfaceCharge: false,
          voltageMap: false,
          energyFlow: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-thermal',
            title: '1. Thermal Motion vs. Net Current (0 V)',
            bodyHtml:
              'At <b>0 V</b>, conduction electrons zip around at high random thermal speed (<code>v<sub>th</sub></code>). Short time windows show random zero-bias Johnson–Nyquist thermal fluctuations, while leftward and rightward motions cancel so the long-time average net current approaches zero (<b>⟨I⟩ → 0</b>).',
            targetCell: { x: 35, y: 23 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Surface Charges Steer the Interior Field',
        shortLabel: '2. Surface Charges',
        cameraRect: { x0: 2, y0: 17, x1: 68, y1: 30 },
        spotlightRect: { x0: 15, y0: 21, x1: 55, y1: 25 },
        protectRects: [{ x0: 15, y0: 21, x1: 55, y1: 25 }],
        sourceVoltage: 8.0,
        temperature: 0.25,
        layers: {
          surfaceCharge: true,
          electricField: true,
          voltageMap: true,
          freeElectrons: false,
          currentDensity: false,
          energyFlow: false,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c2-surface',
            title: '2. Surface Charges Steer the Interior Field',
            bodyHtml:
              'Applying <b>+8 V</b> establishes a spatial gradient of <b>Surface +/−</b> charges along the conductor boundaries at light speed (<code>c</code>), setting up the potential slope <b>E = −∇φ</b> shown by E-field arrows in gaps, insulators, semiconductors, and surrounding space while electrons and <b>J</b> show the wire response.',
            targetCell: { x: 35, y: 23 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Slow Electron Drift Inside a Fast Field',
        shortLabel: '3. Slow Drift, Fast E',
        cameraRect: { x0: 2, y0: 17, x1: 68, y1: 30 },
        spotlightRect: null,
        protectRects: [{ x0: 15, y0: 21, x1: 55, y1: 25 }],
        sourceVoltage: 8.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          currentDensity: true,
          electricField: true,
          energyFlow: true,
          surfaceCharge: false,
          voltageMap: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-drift',
            title: '3. Slow Electron Drift Inside a Fast Field',
            bodyHtml:
              'While electromagnetic energy (<b>Poynting S = (E × B) / μ₀</b>) races through the field at speed <code>c</code>, <b>E</b> arrows show fields in gaps, insulators, semiconductors, and surrounding space while <b>J</b> streamlines and free electrons show the wire response: smooth drift from <b>left (−) to right (+)</b> at a much slower drift speed <code>v<sub>d</sub></code>.',
            targetCell: { x: 35, y: 23 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Scaling Voltage & Reversing Polarity',
        shortLabel: '4. Voltage & Polarity',
        cameraRect: { x0: 2, y0: 17, x1: 68, y1: 30 },
        spotlightRect: null,
        sourceVoltage: -14.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          currentDensity: true,
          electricField: true,
          surfaceCharge: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        ghostTraceId: 'step-3',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-scale',
            title: '4. Scaling Voltage & Reversing Polarity',
            bodyHtml:
              'Reversing the source polarity to <b>−14 V</b> flips the longitudinal field and reverses the drift current relative to the <b>Ghost Trace</b>, while the larger voltage magnitude boosts the reversed current well beyond the <b>+8 V</b> Step 3 magnitude; E-field arrows in the gaps and surrounding space show the reversed field while electrons and <b>J</b> show the wire response.',
            targetCell: { x: 35, y: 23 },
          },
        ],
      },
    ],
  },

  {
    id: 'f1-wide-vs-narrow',
    title: '2. Wide vs. Narrow Wire (Resistance & Heating)',
    subtitle: 'Current capacity and resistance scale with conductor cross-section',
    guidance:
      'Observe how the narrow 3-site test wire bottlenecks conduction electrons drifting from left (−) to right (+), concentrating the electric field and heating the atomic lattice via electron-nucleus collisions. Pause the simulation and paint with the Metal brush to widen the bottleneck from 3 to 6 sites: watch the parallel conduction channels boost the ammeter current while reducing local Joule heating.',
    prediction: {
      prompt:
        'If you double the width of the conducting wire while keeping the voltage fixed, what happens to the total electric current?',
      options: [
        'Current halves because more electrons get stuck',
        'Current stays the same because electron speed does not change',
        'Current roughly doubles because more parallel conduction channels are available',
      ],
      correctIndex: 2,
      explanation:
        'Doubling the conductor cross-section provides twice as many parallel atomic lanes for the Fermi electron sea to drift through under the same electric field. Because electrical conductance scales with cross-sectional area (G ∝ A / L), total current roughly doubles while the resistance halves.',
    },
    buildScene: () => buildF1Scene(3, 1, 4.0),
    worldOverrides: {
      ...CANONICAL_LESSON_WORLD,
      latticeScattering: 'full',
      coreRepulsion: 0.55,
      nucleusMass: 0.9,
      nucleusSpring: 25,
      heatExchangeRate: 0.01,
    },
    defaultLayers: {
      freeElectrons: true,
      nucleiVibration: true,
      electricField: true,
      bondingElectrons: false,
      vacancies: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['metal', 'eraser'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'nucleiVibration',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_wire', ax: 18, ay: 26.5, bx: 52, by: 26.5 },
      { id: 'a1', type: 'ammeter', label: 'I_wide', x0: 22, y0: 22, x1: 22, y1: 30 },
      { id: 'a2', type: 'ammeter', label: 'I_narrow', x0: 42, y0: 24, x1: 42, y1: 29 },
      { id: 't1', type: 'thermometer', label: 'T_wire', x: 42, y: 26.5, rx: 8, ry: 1.5 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Current Continuity: Wide vs. Narrow',
        shortLabel: '1. Current Continuity',
        cameraRect: { x0: 10, y0: 16, x1: 60, y1: 36 },
        spotlightRect: { x0: 12, y0: 23, x1: 52, y1: 29 },
        protectRects: [{ x0: 12, y0: 23, x1: 52, y1: 29 }],
        sourceVoltage: 8.0,
        layers: {
          freeElectrons: true,
          currentDensity: true,
          nucleiVibration: false,
          electricField: false,
          voltageMap: false,
          surfaceCharge: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-continuity',
            title: '1. Current Continuity: Wide vs. Narrow',
            bodyHtml:
              'By charge conservation, total steady current entering the wide rail (<b>I<sub>wide</sub></b>) equals total current through the narrow neck (<b>I<sub>narrow</sub></b>), forcing electrons to drift faster inside the constriction.',
            targetCell: { x: 32, y: 26 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Concentration of Voltage Drop & Electric Field',
        shortLabel: '2. Narrow-Neck Field',
        cameraRect: { x0: 10, y0: 16, x1: 60, y1: 36 },
        spotlightRect: { x0: 32, y0: 25, x1: 52, y1: 28 },
        protectRects: [{ x0: 32, y0: 25, x1: 52, y1: 28 }],
        sourceVoltage: 8.0,
        layers: {
          voltageMap: true,
          electricField: true,
          surfaceCharge: true,
          freeElectrons: false,
          currentDensity: false,
          nucleiVibration: false,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c2-field-drop',
            title: '2. Concentration of Voltage Drop & Electric Field',
            bodyHtml:
              'Inspect the <b>1D Band &amp; Potential Profile</b>: because resistance scales inversely with width (<code>R ∝ L / A</code>), the potential slope and electric field <b>E</b> are steepest inside the narrow bottleneck.',
            targetCell: { x: 42, y: 26 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Microscopic Collisions & Joule Heating',
        shortLabel: '3. Joule Heating',
        cameraRect: { x0: 28, y0: 20, x1: 56, y1: 33 },
        spotlightRect: { x0: 32, y0: 25, x1: 52, y1: 28 },
        protectRects: [{ x0: 32, y0: 25, x1: 52, y1: 28 }],
        sourceVoltage: 8.0,
        layers: {
          freeElectrons: true,
          nucleiVibration: true,
          electricField: true,
          voltageMap: false,
          surfaceCharge: false,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-joule',
            title: '3. Microscopic Collisions & Joule Heating',
            bodyHtml:
              'Accelerated electrons scatter off atomic cores inside the narrow neck, transferring kinetic energy into lattice vibrations and raising neck temperature <b>T<sub>wire</sub></b> via Joule heating (<b>J · E</b>).',
            targetCell: { x: 42, y: 26 },
          },
        ],
      },
      {
        id: 'step-4',
        label: "4. Ohm's Law & Wire Cross-Section",
        shortLabel: "4. Ohm's Law & Width",
        cameraRect: { x0: 2, y0: 21, x1: 68, y1: 31 },
        spotlightRect: null,
        sourceVoltage: 8.0,
        layers: {
          freeElectrons: true,
          nucleiVibration: true,
          electricField: true,
          currentDensity: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'xy',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-ohm',
            title: "4. Ohm's Law & Wire Cross-Section",
            bodyHtml:
              'Switch to <b>X-Y (I-V)</b> scope mode or paint with the <b>Metal</b> brush to widen the constriction and watch how doubling the cross-section doubles conductance.',
            targetCell: { x: 42, y: 26 },
          },
        ],
      },
    ],
  },

  {
    id: 'f3-energy-through-field',
    title: '3. Energy Travels Through the Field (Poynting Flow)',
    subtitle: 'Energy flows through the surrounding electromagnetic field into the conductor',
    guidance:
      'Follow the glowing Poynting flux arrows (S = (E × B) / μ₀, with 1 / μ₀ = ε₀ c²) between the battery and the top resistor. Electromagnetic energy flows outward from the battery through the exterior electromagnetic fields in the empty space between the leads—guided by surface charges and the magnetic field—and enters radially inward across the conductor surfaces to supply interior J · E Joule dissipation where lattice scattering converts it into thermal vibration.',
    prediction: {
      prompt: 'Where does electrical energy travel from the battery to the resistive wire?',
      options: [
        'Inside the wire carried inside moving electrons like water in a pipe',
        'Through the surrounding electromagnetic field outside the wire, then diving into the wire where it converts to heat',
        'It stays inside the battery until the circuit heats up',
      ],
      correctIndex: 1,
      explanation:
        'By Maxwell’s equations, electromagnetic power flux is given by the Poynting vector S = (E × B) / μ₀. Surface charges on the conductors establish E in the surrounding space while the current creates B; their cross product channels energy through the field outside the wires and radially inward across the resistor surface where it becomes Joule heat.',
    },
    buildScene: () => buildF1LoopScene(3, 1, 4.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      energyFlow: true,
      electricField: true,
      magneticField: true,
      nucleiVibration: true,
      freeElectrons: true,
      bondingElectrons: false,
      vacancies: false,
      voltageMap: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['metal', 'eraser'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: ['freeElectrons', 'electricField', 'magneticField', 'energyFlow', 'nucleiVibration'],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'a1', type: 'ammeter', label: 'I_wire', x0: 35, y0: 25, x1: 35, y1: 28 },
      { id: 't1', type: 'thermometer', label: 'T_wire', x: 35, y: 26.5, radius: 2 },
    ],
  },

  {
    id: 'f4-capacitor',
    title: '4. Capacitor & Dielectric Polarization',
    subtitle: 'Charge separation on parallel plates and dielectric bound charge shift',
    guidance:
      'Watch conduction electrons surge onto the left negative plate while leaving uncompensated positive nuclei on the right positive plate, building a strong horizontal electric field across the gap. Inside the insulating dielectric slab, bound electrons displace toward the positive plate in the small-displacement linear limit (|d| ≪ √(2 E_b / k), acting like harmonic springs) of smooth saturating Gaussian valence-bond orbital wells (bulk zero-field permittivity ε_r(0) = 1 + q² / (ε₀ k) = 1.741). Use the Eraser or Insulator brushes to remove or restore the dielectric and compare the stored plate charge and gap voltage (V_cap).',
    prediction: {
      prompt:
        'What happens to the stored charge on the plates when an insulating dielectric slab is placed in the gap?',
      options: [
        'Stored charge decreases because the insulator blocks the field',
        'Stored charge increases because dielectric polarization partially cancels the internal field, allowing more charge to enter',
        'Stored charge remains completely unchanged',
      ],
      correctIndex: 1,
      explanation:
        'When the electric field polarizes the dielectric, bound electrons shift slightly toward the positive plate without breaking free. This induced dipole layer creates an internal counter-field that lowers the voltage for a given plate charge, allowing the battery to pump additional charge onto the plates (increasing capacitance C = Q / V).',
    },
    buildScene: () => buildF4Scene(true, 1, 4.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      electricField: true,
      vacancies: false,
      nucleiVibration: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['insulator', 'eraser'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_cap', ax: 32.5, ay: 20, bx: 37.5, by: 20 },
      { id: 'a1', type: 'ammeter', label: 'I_in', x0: 30, y0: 18, x1: 30, y1: 22 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Transient Charging Surge (RC Exponential)',
        shortLabel: '1. RC Charging Surge',
        cameraRect: { x0: 16, y0: 10, x1: 54, y1: 30 },
        spotlightRect: { x0: 32, y0: 15, x1: 38, y1: 25 },
        protectRects: [{ x0: 32, y0: 15, x1: 38, y1: 25 }],
        sourceVoltage: 4.0,
        electrodeOverrides: [
          { role: 'plus', mode: 'dc' },
          { role: 'minus', mode: 'dc' },
        ],
        layers: {
          freeElectrons: true,
          surfaceCharge: true,
          electricField: true,
          bondingElectrons: false,
          voltageMap: false,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-rc-charge',
            title: '1. Transient Charging Surge (RC Exponential)',
            bodyHtml:
              'Under DC bias, electrons pile onto the left negative plate while depleting the right positive plate until gap voltage <b>V<sub>cap</sub></b> balances the source and charging current <b>I<sub>in</sub></b> decays toward zero.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Electrostatic Energy Stored in the Gap',
        shortLabel: '2. Stored Gap Energy',
        cameraRect: { x0: 24, y0: 12, x1: 46, y1: 28 },
        spotlightRect: { x0: 32, y0: 15, x1: 38, y1: 25 },
        protectRects: [{ x0: 32, y0: 15, x1: 38, y1: 25 }],
        sourceVoltage: 4.0,
        electrodeOverrides: [
          { role: 'plus', mode: 'dc' },
          { role: 'minus', mode: 'dc' },
        ],
        layers: {
          electricField: true,
          voltageMap: true,
          bondingElectrons: true,
          freeElectrons: true,
          surfaceCharge: false,
          currentDensity: false,
        },
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c2-gap-energy',
            title: '2. Electrostatic Energy Stored in the Gap',
            bodyHtml:
              'Inside the insulating dielectric gap, bound valence electrons stretch rightward toward the positive plate, polarizing the crystal and storing electrostatic energy across the potential drop in the <b>1D Band Profile</b>.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Discharging & Polarity Reversal',
        shortLabel: '3. Reverse Discharge',
        cameraRect: { x0: 16, y0: 10, x1: 54, y1: 30 },
        spotlightRect: null,
        protectRects: [{ x0: 32, y0: 15, x1: 38, y1: 25 }],
        sourceVoltage: -4.0,
        electrodeOverrides: [
          { role: 'plus', mode: 'dc' },
          { role: 'minus', mode: 'dc' },
        ],
        layers: {
          freeElectrons: true,
          surfaceCharge: true,
          electricField: true,
          bondingElectrons: true,
          currentDensity: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        ghostTraceId: 'step-1',
        callouts: [
          {
            id: 'c3-discharge',
            title: '3. Discharging & Polarity Reversal',
            bodyHtml:
              'Flipping source polarity reverses the electric field and drives a transient discharge/recharge current surge compared against the <b>Ghost Trace</b>.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. AC Displacement Current Across an Insulator',
        shortLabel: '4. AC Displacement I',
        cameraRect: { x0: 16, y0: 10, x1: 54, y1: 30 },
        spotlightRect: null,
        protectRects: [{ x0: 32, y0: 15, x1: 38, y1: 25 }],
        sourceVoltage: 8.0,
        electrodeOverrides: [
          { role: 'plus', mode: 'ac', dcOffset: 0, acAmp: 4.0, acFreq: 0.05, acPhaseDeg: 0 },
          { role: 'minus', mode: 'ac', dcOffset: 0, acAmp: 4.0, acFreq: 0.05, acPhaseDeg: 180 },
        ],
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          electricField: true,
          currentDensity: true,
          surfaceCharge: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-ac-displacement',
            title: '4. AC Displacement Current Across an Insulator',
            bodyHtml:
              'Driving the two plates with anti-phase <b>AC Sine Waves</b> (<code>V_peak = 8 V, f = 0.05</code>, <code>180°</code> out of phase) makes the differential voltage oscillate symmetrically about zero, continuously sloshing charge onto and off the plates so alternating current flows via Maxwell displacement current (<b>ε₀ ∂E/∂t</b>) without electrons crossing the insulator.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
    ],
  },

  {
    id: 'f5-inductor',
    title: '5. Hollow-Core Coil Inductor & Magnetic Kick',
    subtitle: 'Magnetic induction opposes current changes and produces an inductive kick',
    guidance:
      'As current circulates around the wide chamfered 1-turn coil, out-of-plane magnetic flux (Bz) builds up inside the hollow core. By Faraday’s law (∇ × E = −∂B/∂t), the rising magnetic flux induces a rotational back-EMF that opposes sudden current changes. Once coil current (I_coil) is established, flip the Switch toggle open to interrupt the path and watch the collapsing magnetic field reverse the coil polarity and drive V_switch above the 8 V supply!',
    prediction: {
      prompt: 'What happens when you open the switch while current is flowing through the hollow-core coil loop?',
      options: [
        'Current stops instantly with zero voltage across the switch',
        'The collapsing magnetic field induces a large voltage spike (inductive kick) across the opening switch gap',
        'Current reverses direction and flows backwards forever',
      ],
      correctIndex: 1,
      explanation:
        'An inductor stores energy in its magnetic field (B). Opening the switch forces the current to drop rapidly; by Faraday’s law of induction (∇ × E = −∂B/∂t), the rapidly collapsing magnetic flux induces a strong rotational electric field that tries to keep electrons moving, piling up charge and creating a high-voltage flyback spike across the open switch.',
    },
    buildScene: () => buildF5SpiralScene(1, 8.0),
    worldOverrides: {
      ...CANONICAL_LESSON_WORLD,
    },
    defaultLayers: {
      freeElectrons: true,
      magneticField: true,
      electricField: true,
      bondingElectrons: false,
      vacancies: false,
      nucleiVibration: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['metal', 'eraser', 'switch'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: true,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'electricField',
        'magneticField',
        'energyFlow',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'a1', type: 'ammeter', label: 'I_coil', x0: 36, y0: 26, x1: 36, y1: 34 },
      { id: 'v1', type: 'voltmeter', label: 'V_switch', ax: 28.0, ay: 10.0, bx: 34.0, by: 10.0 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Ramping Current & Building Magnetic Flux (B_z)',
        shortLabel: '1. Building B_z Flux',
        cameraRect: { x0: 8, y0: 2, x1: 60, y1: 38 },
        spotlightRect: { x0: 14, y0: 6, x1: 54, y1: 34 },
        protectRects: [{ x0: 14, y0: 6, x1: 54, y1: 34 }],
        sourceVoltage: 8.0,
        switchClosed: true,
        layers: {
          magneticField: true,
          currentDensity: true,
          freeElectrons: true,
          electricField: false,
          energyFlow: false,
          voltageMap: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-ramp',
            title: '1. Ramping Current & Building Magnetic Flux (B_z)',
            bodyHtml:
              'With the <b>Switch CLOSED</b>, electrons enter at the bottom-left, pass the switch, and circulate around the wide chamfered coil, building out-of-plane magnetic flux <b>B<sub>z</sub></b> inside the hollow vacuum core.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Steady-State Magnetic Energy Storage',
        shortLabel: '2. Steady B_z Energy',
        cameraRect: { x0: 12, y0: 4, x1: 58, y1: 36 },
        spotlightRect: { x0: 24, y0: 14, x1: 46, y1: 26 },
        protectRects: [{ x0: 14, y0: 6, x1: 54, y1: 34 }],
        sourceVoltage: 8.0,
        switchClosed: true,
        warmupSteps: 220,
        layers: {
          magneticField: true,
          energyFlow: true,
          freeElectrons: true,
          electricField: false,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-storage',
            title: '2. Steady-State Magnetic Energy Storage',
            bodyHtml:
              'In steady state, dense magnetic flux <b>B<sub>z</sub></b> fills the hollow core (storing magnetic energy <code>B² / 2μ₀</code>) while the closed switch drops little voltage.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Opening the Switch: Faraday Flyback Spike',
        shortLabel: '3. Flyback Kick Spike',
        cameraRect: { x0: 12, y0: 2, x1: 56, y1: 32 },
        spotlightRect: { x0: 27, y0: 5, x1: 35, y1: 15 },
        protectRects: [
          { x0: 27, y0: 5, x1: 35, y1: 15 },
          { x0: 14, y0: 6, x1: 54, y1: 34 },
        ],
        sourceVoltage: 8.0,
        switchClosed: false,
        layers: {
          electricField: true,
          magneticField: true,
          voltageMap: true,
          freeElectrons: true,
          energyFlow: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-flyback',
            title: '3. Opening the Switch: Faraday Flyback Spike',
            bodyHtml:
              'Opening the switch interrupts coil current; the rapidly collapsing core flux (<b>−∂B<sub>z</sub>/∂t</b>) induces a rotational Faraday EMF (<b>∇ × E = −∂B/∂t</b>) that reverses the coil polarity and fires a flyback voltage spike across <b>V<sub>switch</sub></b> above the 8 V supply!',
            targetCell: { x: 31, y: 10 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Prediction: Inductive Kick & Snubbing',
        shortLabel: '4. Kick & Snubbing',
        cameraRect: { x0: 0, y0: 0, x1: 70, y1: 40 },
        spotlightRect: null,
        protectRects: [{ x0: 14, y0: 6, x1: 54, y1: 34 }],
        sourceVoltage: 8.0,
        switchClosed: false,
        layers: {
          freeElectrons: true,
          magneticField: true,
          electricField: true,
          energyFlow: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-kick-predict',
            title: '4. Prediction: Inductive Kick & Snubbing',
            bodyHtml:
              'Toggle the <b>Switch</b> open and closed to observe repeated magnetic charging and Faraday flyback spikes, then test your understanding in the prediction challenge.',
            targetCell: { x: 35, y: 20 },
          },
        ],
      },
    ],
  },

  {
    id: 'f6-metal-temperature',
    title: '6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals)',
    subtitle: 'Classical thermal speed and nuclear-dipole scattering in the displacementOnly regime',
    guidance:
      'Raise the surroundings temperature slider and observe both the vibrating atomic nuclei and the conduction electrons. In this classical displacementOnly crystal, thermal lattice vibrations (⟨u²⟩ ∝ T) create oscillating nuclear-dipole scattering centers while higher classical thermal speed (v_th ∝ √T) shortens each electron’s deflection interaction time, so classical effusion and ballistic throughput rise and current on I_metal increases—an illuminating contrast with quantum metals where electrons are already pinned at the Fermi speed.',
    prediction: {
      prompt: 'When temperature increases in this classical particle simulation, what happens to the electric current flow?',
      options: [
        'Current increases because higher classical thermal speed (v_th ∝ √T) shortens deflection interaction time and raises ballistic effusion throughput past the vibrating nuclear dipoles',
        'Current decreases because vibrating lattice nuclei scatter conduction electrons more frequently',
        'Current stays constant because electron density does not change',
      ],
      correctIndex: 0,
      explanation:
        'In this classical displacementOnly simulation, electrons interact with oscillating thermal nuclear dipoles rather than a fixed periodic core potential: lattice vibrations (⟨u²⟩ ∝ T) provide the scattering and higher temperature raises the classical electron thermal speed v_th ∝ √T. Faster classical electrons spend less time inside each nuclear dipole’s interaction range, so classical effusion/ballistic throughput increases and drift current rises. In real quantum metals, Pauli exclusion already pins conduction electrons at the huge Fermi velocity (~10⁶ m/s) regardless of temperature, so heating only amplifies lattice phonon vibrations and increases resistance.',
    },
    buildScene: () => buildF1LoopScene(3, 1, 3.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      nucleiVibration: true,
      electricField: true,
      bondingElectrons: false,
      vacancies: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['metal', 'eraser'],
      showVoltageSlider: true,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: ['freeElectrons', 'nucleiVibration', 'electricField'],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'a1', type: 'ammeter', label: 'I_metal', x0: 35, y0: 25, x1: 35, y1: 28 },
      { id: 't1', type: 'thermometer', label: 'T_wire', x: 35, y: 26.5, rx: 18, ry: 2 },
    ],
  },

  {
    id: 'f7-silicon-temperature',
    title: '7. Intrinsic Silicon & Temperature (Thermistor)',
    subtitle: 'Thermal energy breaks valence bonds to generate electron-hole carrier pairs',
    guidance:
      'In this reduced 1-active-shell 2D model (1 active-shell valence electron per atom standing in for Silicon’s four bonding valence electrons), cold pure intrinsic Silicon keeps its active-shell valence electrons locked inside deep smooth Gaussian orbital wells, leaving almost no free carriers to conduct current. Slide the temperature up to heat the Silicon bar: watch thermal lattice vibrations supply enough energy to liberate electrons from these orbital wells, releasing mobile conduction electrons and leaving behind empty bond vacancies (holes) that dramatically boost current (I_silicon).',
    prediction: {
      prompt:
        'When semiconductor silicon is heated, how does its electrical conductivity behave compared to a metal?',
      options: [
        'Conductivity increases dramatically because thermal energy excites bonding electrons into conduction states',
        'Conductivity decreases just like a metal due to lattice scattering',
        'Silicon turns into an insulator at high temperature',
      ],
      correctIndex: 0,
      explanation:
        'In an intrinsic semiconductor, charge carriers must be thermally excited across the bond ionization threshold. Raising the temperature exponentially increases the rate at which covalent bonds break into free electron–hole pairs, multiplying mobile carrier density and turning the semiconductor into a much better conductor (negative temperature coefficient thermistor).',
    },
    buildScene: () => buildF7Scene(1, 6.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: true,
      nucleiVibration: true,
      electricField: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['silicon', 'metal', 'eraser'],
      showVoltageSlider: true,
      showGateVoltageSlider: false,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: ['freeElectrons', 'bondingElectrons', 'vacancies', 'nucleiVibration'],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_silicon', ax: 25, ay: 26, bx: 45, by: 26 },
      { id: 'a1', type: 'ammeter', label: 'I_silicon', x0: 18, y0: 22, x1: 18, y1: 30 },
      { id: 't1', type: 'thermometer', label: 'T_silicon', x: 35, y: 26, rx: 6, ry: 3 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Cold Silicon: Few Free Carriers (T = 0.25 eV)',
        shortLabel: '1. Cold Si (0.25 eV)',
        cameraRect: { x0: 20, y0: 19, x1: 50, y1: 33 },
        spotlightRect: { x0: 27, y0: 22, x1: 43, y1: 30 },
        protectRects: [{ x0: 27, y0: 22, x1: 43, y1: 30 }],
        sourceVoltage: 6.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          nucleiVibration: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-cold-si',
            title: '1. Cold Silicon: Few Free Carriers (T = 0.25 eV)',
            bodyHtml:
              'At <b>T = 0.25 eV</b> (the Debye stability floor on the simulation’s compressed energy scale, <code>E<sub>b</sub> / k<sub>B</sub>T = 10.8</code> at <code>E<sub>b</sub> = 2.70 eV</code>), almost all active-shell valence electrons remain locked in smooth Gaussian orbital wells, leaving virtually no free carriers and a tiny <b>I<sub>silicon</sub></b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Thermal Bond Breaking & Electron-Hole Pairs (T = 0.45 eV)',
        shortLabel: '2. Warm Pairs (0.45)',
        cameraRect: { x0: 18, y0: 18, x1: 52, y1: 34 },
        spotlightRect: { x0: 27, y0: 22, x1: 43, y1: 30 },
        protectRects: [{ x0: 27, y0: 22, x1: 43, y1: 30 }],
        sourceVoltage: 6.0,
        temperature: 0.45,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          nucleiVibration: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-warm-si',
            title: '2. Thermal Bond Breaking & Electron-Hole Pairs (T = 0.45 eV)',
            bodyHtml:
              'Warmer lattice vibrations increase the Arrhenius/Boltzmann thermal bond-breaking rate across the <b>2.70 eV</b> gap, generating mobile free electron–hole pairs in equal numbers (<code>n = p</code>) and lifting <b>I<sub>silicon</sub></b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Hot Silicon: Exponential NTC Conduction (T = 0.65 eV)',
        shortLabel: '3. Hot NTC (0.65 eV)',
        cameraRect: { x0: 4, y0: 14, x1: 66, y1: 38 },
        spotlightRect: null,
        sourceVoltage: 6.0,
        temperature: 0.65,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          nucleiVibration: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-hot-si',
            title: '3. Hot Silicon: Exponential NTC Conduction (T = 0.65 eV)',
            bodyHtml:
              'At <b>T = 0.65 eV</b> the compressed thermal ratio drops to <code>E<sub>b</sub> / k<sub>B</sub>T = 4.15</code>, so exponential NTC conduction raises <code>|I<sub>silicon</sub>|</code> to <b>&gt;= 5x</b> the <code>T = 0.25 eV</code> baseline on the scope trace.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Semiconductor vs. Semimetal Threshold',
        shortLabel: '4. Semimetal Collapse',
        cameraRect: { x0: 18, y0: 18, x1: 52, y1: 34 },
        spotlightRect: { x0: 27, y0: 22, x1: 43, y1: 30 },
        protectRects: [{ x0: 27, y0: 22, x1: 43, y1: 30 }],
        materialOverrides: {
          [MaterialCode.Silicon]: { bindingEnergy: 0.02 },
        },
        sourceVoltage: 6.0,
        temperature: 0.25,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          nucleiVibration: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-semimetal',
            title: '4. Semiconductor vs. Semimetal Threshold',
            bodyHtml:
              'Collapsing <code>E<sub>b</sub></code> to <b>0.02 eV</b> at <code>T = 0.25 eV</code> floods the Silicon bar with free carriers like a <b>semimetal</b>, contrasting a bandgap semiconductor against gapless metals.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
    ],
  },

  {
    id: 'f7b-extrinsic-doping',
    title: '8. N-Type vs. P-Type Doping (Majority Carriers)',
    subtitle: 'Donor impurities contribute mobile electrons; acceptor impurities create mobile bond vacancies (holes)',
    guidance:
      'Both parallel silicon bars begin as pure intrinsic Silicon on Step 1. On Step 2 the top bar is surgically doped to N-type with 18 active-shell Donor dopant ions (stride-2 on 3 even rows; reduced 1-active-shell stand-ins for pentavalent Group-V atoms, each supplying 1 bound plus 1 donated free electron) that release abundant free conduction electrons, while the bottom bar remains intrinsic. On Step 3 the bottom bar is doped to P-type with 24 active-shell Acceptor dopant ions (stride-2 on 4 even rows; reduced 1-active-shell stand-ins for trivalent Group-III atoms, each leaving an unfilled orbital slot that captures a neighbor Silicon valence electron to form a mobile hole) alongside the 18-Donor top bar—the two bars intentionally carry different dopant site counts (18 Donors vs 24 Acceptors). Watch how free electrons drift directly through the N-bar (I_n), whereas in the P-bar (I_p) bound valence electrons hop from orbital slot to orbital slot into adjacent vacancies—making the empty holes propagate in the opposite direction!',
    prediction: {
      prompt:
        'In the bottom P-type semiconductor bar, positive "holes" carry electric current. How does current flow through the crystal without positive nuclei moving?',
      options: [
        'Valence electrons hop into adjacent empty bond slots, shifting the empty slot (hole) in the opposite direction',
        'Positive atomic nuclei break off their lattice springs and drift along the wire',
        'Current is carried by positive ions pumped out of the battery contacts',
      ],
      correctIndex: 0,
      explanation:
        'In solid-state physics, a hole is a collective quasiparticle describing the absence of a valence electron in a nearly filled band; in this 2D model it is represented directly as an empty on-site covalent valence orbital slot in the crystal lattice. Under the +6 V bias from the right (+ Contact) to the left (− Contact), a neighboring bound valence electron steps rightward into the vacant slot, filling it and leaving a new vacancy behind at its previous site. As valence electrons step rightward from slot to slot toward the positive contact, the empty slot (hole) propagates leftward toward the negative contact just like a positive charge carrier.',
    },
    buildScene: () => buildF7bScene(1, 6.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: true,
      nucleiVibration: false,
      electricField: true,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['silicon', 'donor', 'acceptor', 'metal', 'eraser', 'psu'],
      showVoltageSlider: true,
      showGateVoltageSlider: false,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'vacancies',
        'electricField',
        'voltageMap',
        'nucleiVibration',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 30.5, bx: 44, by: 30.5 },
      { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
      { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Intrinsic Silicon Baseline (+6 V)',
        shortLabel: '1. Intrinsic Si (+6 V)',
        cameraRect: { x0: 20, y0: 14, x1: 50, y1: 36 },
        spotlightRect: { x0: 29, y0: 16, x1: 42, y1: 34 },
        protectRects: [
          { x0: 29, y0: 27, x1: 42, y1: 34 },
          { x0: 29, y0: 16, x1: 42, y1: 23 },
        ],
        cellPatches: [
          { x0: 29, y0: 27, x1: 41, y1: 33, material: 'silicon' },
          { x0: 29, y0: 16, x1: 41, y1: 22, material: 'silicon' },
        ],
        sourceVoltage: 6.0,
        temperature: 0.25,
        probes: [
          { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 30.5, bx: 44, by: 30.5 },
          { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
          { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
        ],
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-intrinsic',
            title: '1. Intrinsic Silicon Baseline (+6 V)',
            bodyHtml:
              'With both bars undoped Silicon at <b>T = 0.25 eV</b> and <b>+6 V</b>, only a few thermally excited electron–hole pairs exist, so both <b>I<sub>n</sub></b> and <b>I<sub>p</sub></b> stay near zero.',
            targetCell: { x: 35, y: 25 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. N-Type Doping: Donor Ions (+) & Majority Electrons',
        shortLabel: '2. N-Type Donors (+)',
        cameraRect: { x0: 21, y0: 23, x1: 49, y1: 37 },
        spotlightRect: { x0: 29, y0: 27, x1: 42, y1: 34 },
        protectRects: [
          { x0: 29, y0: 27, x1: 42, y1: 34 },
          { x0: 29, y0: 16, x1: 42, y1: 23 },
        ],
        cellPatches: [
          { x0: 29, y0: 27, x1: 41, y1: 33, material: 'donor', stride: 2 },
          { x0: 29, y0: 16, x1: 41, y1: 22, material: 'silicon' },
        ],
        sourceVoltage: 6.0,
        temperature: 0.25,
        probes: [
          { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 30.5, bx: 44, by: 30.5 },
          { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
          { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
        ],
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-ntype',
            title: '2. N-Type Doping: Donor Ions (+) & Majority Electrons',
            bodyHtml:
              'Substituting <b>18</b> Group-V <b>Donor</b> ions (modeled with 1 bound + 1 donated free electron each in our reduced 1-active-shell lattice) into the top bar releases mobile free electrons and drives a large <b>I<sub>n</sub></b> surge, while the undoped bottom Silicon bar remains insulating.',
            targetCell: { x: 35, y: 30 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. P-Type Doping: Acceptor Ions (-) & Majority Holes',
        shortLabel: '3. P-Type Acceptors',
        cameraRect: { x0: 21, y0: 13, x1: 49, y1: 27 },
        spotlightRect: { x0: 29, y0: 16, x1: 42, y1: 23 },
        protectRects: [
          { x0: 29, y0: 27, x1: 42, y1: 34 },
          { x0: 29, y0: 16, x1: 42, y1: 23 },
        ],
        cellPatches: [
          { x0: 29, y0: 27, x1: 41, y1: 33, material: 'donor', stride: 2 },
          { x0: 29, y0: 16, x1: 41, y1: 22, material: 'acceptor', stride: 2 },
        ],
        sourceVoltage: 6.0,
        temperature: 0.25,
        probes: [
          { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 19.5, bx: 44, by: 19.5 },
          { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
          { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
        ],
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-ptype',
            title: '3. P-Type Doping: Acceptor Ions (-) & Majority Holes',
            bodyHtml:
              'Substituting <b>24</b> Group-III <b>Acceptor</b> ions (modeled as empty active-shell orbital slots capturing a neighbor electron) into the bottom bar creates mobile covalent-bond vacancies (holes) carrying <b>I<sub>p</sub></b> alongside the <b>18</b>-Donor N-bar (<b>I<sub>n</sub></b>).',
            targetCell: { x: 35, y: 19 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Macroscopic Charge Neutrality (rho = 0)',
        shortLabel: '4. Charge Neutrality',
        cameraRect: { x0: 12, y0: 14, x1: 58, y1: 36 },
        spotlightRect: null,
        protectRects: [
          { x0: 29, y0: 27, x1: 42, y1: 34 },
          { x0: 29, y0: 16, x1: 42, y1: 23 },
        ],
        cellPatches: [
          { x0: 29, y0: 27, x1: 41, y1: 33, material: 'donor', stride: 2 },
          { x0: 29, y0: 16, x1: 41, y1: 22, material: 'acceptor', stride: 2 },
        ],
        sourceVoltage: 0.0,
        temperature: 0.25,
        probes: [
          { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 30.5, bx: 44, by: 30.5 },
          { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
          { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
        ],
        layers: {
          freeElectrons: true,
          bondingElectrons: false,
          vacancies: true,
          electricField: true,
          voltageMap: true,
        },
        voltageMapMode: 'rho',
        activeDockTab: 'band',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-neutrality',
            title: '4. Macroscopic Charge Neutrality (rho = 0)',
            bodyHtml:
              'At <b>0 V</b> in <b>Charge rho</b> mode, each doped bar (<b>18</b> Donors top, <b>24</b> Acceptors bottom) stays macroscopically neutral in bulk (<code>rho ≈ 0</code>), with only a thin contact dipole visible at the <code>Metal | P</code> ends of the short <b>13</b>-cell bar.',
            targetCell: { x: 35, y: 25 },
          },
        ],
      },
    ],
  },

  {
    id: 'f8-pn-diode',
    title: '9. PN Junction & Diode (Depletion & Rectification)',
    subtitle: 'Carrier diffusion forms a built-in depletion barrier that conducts in forward bias and blocks in reverse bias',
    guidance:
      'Examine the continuous Silicon crystal bar at the top, doped with P-type Acceptor ions on the left (creating mobile bond vacancies) and N-type Donor ions on the right (donating free electrons). Sweep Voltage from +13 V (forward bias: + on P, − on N) down to -8 V (reverse bias) and watch Charge rho alongside the Band dock: forward bias compresses the central depletion zone and drives electrons and holes together across the junction to sustain steady current (I_diode), while reverse bias pulls mobile carriers away from the interface, widening the insulating depletion barrier (W_dep) and shutting off steady current. Click "⇄ Flip Polarity (+ / −)" for an instant polarity flip, or unlock Teacher Mode (🔓 Teacher) to sweep beyond -8 V and observe Zener breakdown. You can also click a battery contact with the ⚡ PSU tool to switch to AC mode and watch half-wave rectification in action.',
    prediction: {
      prompt:
        'What happens when you flip the battery polarity on a P-N junction from forward bias (+ on P, − on N) to reverse bias (− on P, + on N)?',
      options: [
        'Mobile electrons and holes are pulled away from the junction, widening the insulating depletion region and blocking steady current flow',
        'Current flows equally well in the opposite direction just like a metal resistor',
        'All covalent bonds in the semiconductor immediately break',
      ],
      correctIndex: 0,
      explanation:
        'In reverse bias, the positive terminal attracts free electrons away from the junction on the N-side while the negative terminal fills vacancies near the contact on the P-side. Uncovered donor and acceptor ions left behind at the junction widen the carrier-free depletion zone and reinforce the internal electrostatic barrier, blocking steady current so the P-N diode acts as a one-way electronic valve.',
    },
    buildScene: () => buildF8DiodeScene(1, 6.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 4 },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: false,
      vacancies: true,
      nucleiVibration: false,
      electricField: true,
      magneticField: false,
      voltageMap: true,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['donor', 'acceptor', 'silicon', 'metal', 'eraser'],
      showVoltageSlider: true,
      showGateVoltageSlider: false,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'vacancies',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
      voltageRange: { min: -8, max: 15 },
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_diode', ax: 24, ay: 26, bx: 46, by: 26 },
      { id: 'a1', type: 'ammeter', label: 'I_diode', x0: 35, y0: 22, x1: 35, y1: 31 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Diffusion & Depletion Dipole (0 V)',
        shortLabel: '1. Depletion Dipole',
        cameraRect: { x0: 20, y0: 19, x1: 50, y1: 34 },
        spotlightRect: { x0: 25, y0: 23, x1: 45, y1: 30 },
        sourceVoltage: 0.0,
        warmupSteps: 120,
        layers: {
          freeElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: true,
        },
        voltageMapMode: 'rho',
        activeDockTab: 'scope',
        callouts: [
          {
            id: 'c1-depletion',
            title: '1. Diffusion & Depletion Dipole (0 V)',
            bodyHtml:
              'At zero bias (<b>0 V</b>), majority electrons from N-type silicon diffuse left across <code>x = 35</code> to fill holes in P-type silicon, leaving behind uncovered fixed <b>Acceptor (−)</b> and <b>Donor (+)</b> ions that form a carrier-free <b>depletion zone</b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Built-In Potential Hill & Band Bending (qV_bi)',
        shortLabel: '2. Band Bending qV_bi',
        cameraRect: { x0: 20, y0: 19, x1: 50, y1: 34 },
        sourceVoltage: 0.0,
        activeDockTab: 'band',
        callouts: [
          {
            id: 'c2-band',
            title: '2. Built-In Potential Hill & Band Bending (qV_bi)',
            bodyHtml:
              'Inspect the <b>1D Band &amp; Potential Profile</b> in the bottom dock: the uncovered space-charge dipole creates a built-in electric field pointing from N to P and bends the conduction and valence bands into an equilibrium potential hill <b>qV<sub>bi</sub></b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Forward Bias (+13 V): Collapsing the Depletion Zone',
        shortLabel: '3. Forward Bias (+13V)',
        cameraRect: { x0: 6, y0: 4, x1: 64, y1: 32 },
        spotlightRect: null,
        sourceVoltage: 13.0,
        layers: {
          freeElectrons: true,
          vacancies: true,
          currentDensity: true,
          electricField: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-forward',
            title: '3. Forward Bias (+13 V): Collapsing the Depletion Zone',
            bodyHtml:
              'Applying <b>+13 V</b> (+ on P, − on N) opposes the built-in field, compresses the depletion barrier, and continuously drives electrons and holes into the junction where they recombine to sustain steady forward current <b>I<sub>diode</sub></b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Reverse Bias (-6 V): Widening the Depletion Barrier',
        shortLabel: '4. Reverse Bias (-6V)',
        cameraRect: { x0: 16, y0: 16, x1: 54, y1: 36 },
        sourceVoltage: -6.0,
        layers: {
          freeElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: true,
        },
        voltageMapMode: 'rho',
        activeDockTab: 'scope',
        scopeMode: 'xy',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-reverse',
            title: '4. Reverse Bias (-6 V): Widening the Depletion Barrier',
            bodyHtml:
              'Reversing polarity to <b>−6 V</b> (sweep Voltage from <b>+13 V</b> to <b>-8 V</b>) pulls free electrons and holes away from <code>x = 35</code>, widening the insulating depletion zone <b>W_dep</b> in the <b>Band</b> dock as the <b>Charge rho</b> overlay shows uncovered Acceptor (−) and Donor (+) ions, and shutting off steady current on the <b>X-Y (I-V)</b> curve. Unlock <b>Teacher Mode (🔓 Teacher)</b> to sweep beyond -8 V and observe Zener breakdown.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
    ],
  },

  {
    id: 'f9-mosfet-transistor',
    title: '10. Field-Effect Transistor (N-Channel MOSFET)',
    subtitle: 'Gate electrostatic field creates an electron inversion channel to control Source–Drain current',
    guidance:
      'Explore the 70x40 3-terminal N-channel MOSFET: an N+ Source on the left tied to the planar P-Well body underneath, an N+ Drain on the right at V_DS = +6.0 V, and an insulated Gate on top separated from the channel by a 2-cell Insulator gate oxide with I_G = 0.00 A. Step V_GS from 0.0 V (blocking P-Well barrier) through +2.0 V (oxide polarization and hole depletion) to +7.0 V (or sweep Gate V_G across [-4 V, +8 V]) to form the 2-cell surface electron inversion channel and switch on I_DS.',
    prediction: {
      prompt:
        'What happens when Gate Voltage (V_GS) is raised to +7.0 V across the 2-cell Insulator gate oxide?',
      options: [
        'The Gate electric field penetrates the insulator and attracts a conducting surface inversion channel of electrons underneath the oxide, turning on Source–Drain current (I_DS) with zero Gate current (I_G = 0)',
        'Conduction electrons jump across the gate oxide like a spark gap, so Gate current equals Source–Drain current (I_G = I_DS)',
        'The gate oxide melts from heat and shorts the Gate to the Source',
      ],
      correctIndex: 0,
      explanation:
        'No electrons cross the insulating 2-cell gate oxide, so Gate current stays I_G = 0. The positive Gate potential projects a vertical electric field across the oxide that repels valence holes deeper into the P-Well and attracts a dense 2-cell surface inversion layer of mobile electrons beneath the oxide, bridging N+ Source to N+ Drain and switching I_DS ON.',
    },
    defaultGateVoltage: 0.0,
    buildScene: () => buildF9MosfetScene(1, 6.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: false,
      vacancies: true,
      nucleiVibration: false,
      electricField: true,
      magneticField: false,
      voltageMap: true,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: [
        'silicon',
        'donor',
        'acceptor',
        'insulator',
        'metal',
        'contactPlus',
        'contactMinus',
        'eraser',
        'psu',
      ],
      showVoltageSlider: true,
      showGateVoltageSlider: true,
      showTemperatureSlider: true,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'vacancies',
        'electricField',
        'voltageMap',
        'nucleiVibration',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v-channel', type: 'voltmeter', label: 'V_channel', ax: 26, ay: 24, bx: 44, by: 24 },
      { id: 'v-gs', type: 'voltmeter', label: 'V_gs', ax: 10, ay: 21, bx: 35, by: 28.5 },
      { id: 'i-ds', type: 'ammeter', label: 'I_DS', x0: 51, y0: 25, x1: 51, y1: 21 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Normally-Off Blocking State (V_GS = 0 V)',
        shortLabel: '1. Cutoff (V_GS = 0 V)',
        cameraRect: { x0: 17, y0: 14, x1: 53, y1: 34 },
        spotlightRect: { x0: 24, y0: 19, x1: 45, y1: 26 },
        protectRects: [
          { x0: 24, y0: 17, x1: 45, y1: 24 },
          { x0: 28, y0: 25, x1: 41, y1: 29 },
        ],
        sourceVoltage: 6.0,
        gateVoltage: 0.0,
        layers: {
          freeElectrons: true,
          bondingElectrons: false,
          vacancies: true,
          nucleiVibration: false,
          electricField: false,
          magneticField: false,
          voltageMap: true,
          energyFlow: false,
          surfaceCharge: false,
          currentDensity: false,
        },
        activeDockTab: 'band',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-cutoff',
            title: '1. Normally-Off Blocking State (V_GS = 0 V)',
            bodyHtml:
              'At <b>V_DS = +6.0 V</b> and <b>V_GS = 0.0 V</b>, the <b>Band</b> profile shows a conduction-band barrier along the un-inverted surface <b>Silicon</b> channel (<code>y = 23..25</code>, directly above the <b>P-Well</b> body) that blocks electron flow between <b>N+ Source</b> and <b>N+ Drain</b>, while the <code>2</code>-cell <b>Insulator</b> gate oxide blocks any Gate current (<b>I_G = 0.00 A</b>).',
            cardPos: { x: 0, y: 0 },
            cardWidth: 220,
            targetCell: { x: 35, y: 24 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Capacitive Field & Hole Depletion Beneath the Oxide (V_GS = +2.0 V)',
        shortLabel: '2. Depletion (+2.0 V)',
        cameraRect: { x0: 21, y0: 16, x1: 49, y1: 32 },
        spotlightRect: { x0: 28, y0: 19, x1: 41, y1: 29 },
        protectRects: [
          { x0: 24, y0: 17, x1: 45, y1: 24 },
          { x0: 28, y0: 25, x1: 41, y1: 29 },
        ],
        sourceVoltage: 6.0,
        gateVoltage: 2.0,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: true,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-depletion',
            title: '2. Capacitive Field & Hole Depletion Beneath the Oxide (V_GS = +2.0 V)',
            bodyHtml:
              'Raising <b>V_GS</b> to <b>+2.0 V</b> deposits positive surface charge on the <b>Gate</b>, polarizes bound charges across the <code>2</code>-cell <b>Insulator</b> oxide, and projects a vertical <b>E-field</b> across the oxide that pushes valence holes deeper into the <b>P-Well</b> while Drain current stays near cutoff (<b>I_DS ≈ 0 A</b>).',
            targetCell: { x: 35, y: 25 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. Surface Inversion & Channel Conduction (V_GS = +7.0 V)',
        shortLabel: '3. Inversion (+7.0 V)',
        cameraRect: { x0: 19, y0: 15, x1: 52, y1: 33 },
        spotlightRect: { x0: 24, y0: 21, x1: 45, y1: 26 },
        protectRects: [
          { x0: 24, y0: 17, x1: 51, y1: 24 },
          { x0: 28, y0: 25, x1: 41, y1: 29 },
        ],
        sourceVoltage: 6.0,
        gateVoltage: 7.0,
        layers: {
          freeElectrons: true,
          bondingElectrons: false,
          vacancies: true,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-inversion',
            title: '3. Surface Inversion & Channel Conduction (V_GS = +7.0 V)',
            bodyHtml:
              'At <b>V_GS = +7.0 V</b>, the transverse oxide electric field pulls a dense <code>2</code>-cell surface <b>N-type inversion layer</b> of free electrons right beneath the oxide (<code>y = 23..25</code>), bridging <b>N+ Source</b> to <b>N+ Drain</b> and switching <b>I_DS</b> ON with zero carriers crossing the oxide (<b>I_G = 0.00 A</b>).',
            targetCell: { x: 35, y: 24 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. MOSFET I-V Output Characteristics',
        shortLabel: '4. MOSFET I-V Curves',
        cameraRect: { x0: 0, y0: 0, x1: 70, y1: 40 },
        spotlightRect: null,
        protectRects: [
          { x0: 6, y0: 17, x1: 63, y1: 24 },
          { x0: 28, y0: 25, x1: 41, y1: 29 },
        ],
        sourceVoltage: 6.0,
        gateVoltage: 7.0,
        layers: {
          freeElectrons: true,
          bondingElectrons: false,
          vacancies: true,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: true,
          energyFlow: false,
          surfaceCharge: false,
          currentDensity: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'xy',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-iv-curves',
            title: '4. MOSFET I-V Output Characteristics',
            bodyHtml:
              'In <b>X-Y (I-V)</b> mode the cyan disc marks <b>I_DS</b> versus <b>V_channel</b> at the active DC operating point. Sweep the <b>Source Voltage</b> slider to trace the horizontal Drain output curve, or sweep <b>Gate V_G</b> across <code>[-4 V, +8 V]</code> to shift channel conductance between cutoff and strong inversion while Gate current stays zero (<b>I_G = 0.00 A</b>).',
            targetCell: { x: 35, y: 24 },
          },
        ],
      },
    ],
  },

  {
    id: 'f10-rc-lowpass',
    title: '11. RC Low-Pass Filter',
    subtitle: 'Series resistor + shunt capacitor passing DC and slow AC while attenuating fast AC',
    guidance:
      'Explore the 112x64 RC low-pass filter: a series resistive neck in the Metal lead feeds a vertical-gap parallel-plate shunt capacitor (Insulator gap). Under steady DC the capacitor charges until V_out approaches V_in and current stops; low-frequency AC below the corner frequency (f < f_c) passes to V_out, while high-frequency AC above f_c (f > f_c) is attenuated by the resistive neck before the capacitor can charge. Use the oscilloscope to compare V_in and V_out across steps, and open the PSU electrode popover to tune the AC frequency.',
    prediction: {
      prompt:
        'What happens to V_out across the capacitor as the AC drive frequency is raised well above the corner frequency f_c?',
      options: [
        'V_out rises above V_in because higher frequency pushes more charge through the resistor',
        'V_out is strongly attenuated because the resistive neck cannot supply charge fast enough to keep the capacitor voltage in step with V_in',
        'V_out stays equal to V_in at all frequencies because a capacitor is a short circuit to AC',
      ],
      correctIndex: 1,
      explanation:
        'Above the corner frequency the capacitor charging time constant is much longer than the AC period. The series resistive neck throttles charge flow before the shunt capacitor voltage can build, so most of the input voltage drops across the resistor and V_out is strongly attenuated; below the corner frequency the capacitor has time to track V_in.',
    },
    buildScene: () => buildF10RcLowPassScene(1),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: false,
      nucleiVibration: false,
      electricField: true,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: true,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['insulator', 'eraser', 'psu'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v_in', type: 'voltmeter', label: 'V_in', ax: 28, ay: 32, bx: 84, by: 32 },
      { id: 'v_out', type: 'voltmeter', label: 'V_out', ax: 59, ay: 38, bx: 59, by: 26 },
      { id: 'i_in', type: 'ammeter', label: 'I_in', x0: 34, y0: 28, x1: 34, y1: 38 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Series R + Capacitor Topology & DC Pass-Through',
        shortLabel: '1. DC Pass-Through',
        cameraRect: { x0: 15, y0: 12, x1: 97, y1: 50 },
        spotlightRect: null,
        protectRects: [{ x0: 25, y0: 22, x1: 87, y1: 40 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcDcOverrides(8.0),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 20,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-lp-dc',
            title: '1. Series R + Capacitor Topology & DC Pass-Through',
            bodyHtml:
              'The <b>112x64</b> circuit is a series resistive <b>Metal</b> neck feeding a vertical-gap parallel-plate shunt capacitor (<code>Insulator</code> gap between the top and bottom plates). Under steady <b>+8 V DC</b>, charging stops once the capacitor fills: <b>V_out</b> approaches <b>V_in</b> while <b>I_in</b> drops toward zero.',
            targetCell: { x: 59, y: 32 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Low-Frequency AC Passband (f < f_c)',
        shortLabel: '2. Low-f Passband',
        cameraRect: { x0: 15, y0: 12, x1: 97, y1: 50 },
        spotlightRect: null,
        protectRects: [{ x0: 25, y0: 22, x1: 87, y1: 40 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcAcOverrides(0.005),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 50,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-lp-slow',
            title: '2. Low-Frequency AC Passband (f < f_c)',
            bodyHtml:
              'Below the corner frequency at <code>f = 0.005</code> (<code>T = 200</code>), the capacitor has time to charge and discharge on each half-cycle, so <b>V_out</b> closely tracks <b>V_in</b> (<code>|H| >= 0.70</code>).',
            targetCell: { x: 59, y: 32 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. High-Frequency AC Attenuation (f > f_c)',
        shortLabel: '3. High-f Attenuation',
        cameraRect: { x0: 16, y0: 10, x1: 96, y1: 56 },
        spotlightRect: { x0: 37, y0: 24, x1: 65, y1: 40 },
        protectRects: [{ x0: 37, y0: 24, x1: 65, y1: 40 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcAcOverrides(0.05),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 5,
        ghostTraceId: 'step-2',
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-lp-fast',
            title: '3. High-Frequency AC Attenuation (f > f_c)',
            bodyHtml:
              'Above the corner frequency at <code>f = 0.05</code> (<code>T = 20</code>), the resistive neck throttles charge flow before the capacitor voltage can build, attenuating <b>V_out</b> strongly relative to <b>V_in</b> (at least 3x separation versus Step 2).',
            targetCell: { x: 45, y: 37 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Interactive Corner Frequency Explorer',
        shortLabel: '4. Corner f_c Explorer',
        cameraRect: { x0: 15, y0: 12, x1: 97, y1: 50 },
        spotlightRect: null,
        protectRects: [{ x0: 25, y0: 22, x1: 87, y1: 40 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcAcOverrides(0.01),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 20,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-lp-corner',
            title: '4. Interactive Corner Frequency Explorer',
            bodyHtml:
              'This near-corner drive at <code>f = 0.01</code> (<code>T = 100</code>) sits between the slow passband of Step 2 and the fast attenuation of Step 3. To sweep manually while keeping a pure differential sine wave, click each PSU electrode and set <b>both</b> to the same AC frequency between <code>0.005</code> and <code>0.05 Hz</code> (use keyboard arrow keys on the frequency slider for <code>0.001 Hz</code> precision).',
            targetCell: { x: 59, y: 32 },
          },
        ],
      },
    ],
  },

  {
    id: 'f11-rc-highpass',
    title: '12. RC High-Pass Filter & Edge Detector',
    subtitle: 'Series capacitor + resistive divider blocking steady DC while passing edges and fast AC',
    guidance:
      'Explore the 112x64 RC high-pass filter and edge detector: a 1D series parallel-plate capacitor (Insulator gap) followed by a downstream resistive neck in the Metal lead. Steady DC and low-frequency waves below the corner frequency (f < f_c) are blocked by the dielectric so V_out settles near 0 V, while rapid polarity steps and high-frequency AC above f_c (f > f_c) transmit across the resistive neck via displacement current. Use the oscilloscope to compare the DC-blocked trace, the negative edge pulse, and the f < f_c / f > f_c passbands.',
    prediction: {
      prompt:
        'How does this series-capacitor RC network respond to steady DC versus a rapid voltage step?',
      options: [
        'Both steady DC and rapid steps pass equally across the resistor',
        'Steady DC is blocked as the capacitor charges and holds the drop, while a rapid step briefly drives displacement current across the resistor',
        'Steady DC passes freely and rapid steps are completely blocked',
      ],
      correctIndex: 1,
      explanation:
        'A series capacitor blocks steady current once it charges to the applied DC voltage, leaving V_out near 0 V across the downstream resistor. A sudden voltage step changes the capacitor voltage rapidly, driving a transient displacement current through the dielectric that flows across the resistive neck and produces a sharp output pulse before decaying back to zero.',
    },
    buildScene: () => buildF11RcHighPassScene(1),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: {
      freeElectrons: true,
      bondingElectrons: true,
      vacancies: false,
      nucleiVibration: false,
      electricField: true,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: true,
      currentDensity: false,
    },
    uiProfile: {
      visibleBrushes: ['insulator', 'eraser', 'psu'],
      showVoltageSlider: true,
      showTemperatureSlider: false,
      showSwitchToggle: false,
      showWorldSettings: false,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'electricField',
        'voltageMap',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [
      { id: 'v_in', type: 'voltmeter', label: 'V_in', ax: 30, ay: 32, bx: 82, by: 32 },
      { id: 'v_out', type: 'voltmeter', label: 'V_out', ax: 59, ay: 32, bx: 76, by: 32 },
      { id: 'i_in', type: 'ammeter', label: 'I_in', x0: 36, y0: 28, x1: 36, y1: 36 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Series Capacitor Blocks Steady DC',
        shortLabel: '1. Series C Blocks DC',
        cameraRect: { x0: 23, y0: 23, x1: 89, y1: 41 },
        spotlightRect: null,
        protectRects: [{ x0: 27, y0: 27, x1: 85, y1: 37 }],
        sourceVoltage: 8.0,
        warmupSteps: 160,
        electrodeOverrides: buildRcDcOverrides(8.0),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 10,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c1-hp-dc',
            title: '1. Series Capacitor Blocks Steady DC',
            bodyHtml:
              'After an initial charging pulse across the resistor, the series <code>Insulator</code> capacitor blocks steady DC current and holds the voltage drop across the dielectric, so <b>V_out</b> settles near <b>0 V</b> (<code>|V_out(DC)| &lt; 0.4 V</code>).',
            targetCell: { x: 48, y: 32 },
          },
        ],
      },
      {
        id: 'step-2',
        label: '2. Edge Detection: Differentiating a Voltage Step',
        shortLabel: '2. Step Edge Spike',
        cameraRect: { x0: 10, y0: 6, x1: 102, y1: 58 },
        spotlightRect: { x0: 39, y0: 27, x1: 75, y1: 37 },
        protectRects: [{ x0: 39, y0: 27, x1: 75, y1: 37 }],
        sourceVoltage: -8.0,
        electrodeOverrides: buildRcDcOverrides(-8.0),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 10,
        ghostTraceId: 'step-1',
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c2-hp-edge',
            title: '2. Edge Detection: Differentiating a Voltage Step',
            bodyHtml:
              'Flipping the battery from <b>+8 V</b> to <b>−8 V</b> drives a sharp negative displacement-current pulse across the resistive neck: <b>V_out</b> spikes negative, then decays back toward <b>0 V</b> — this RC high-pass network differentiates sudden edges.',
            targetCell: { x: 67, y: 32 },
          },
        ],
      },
      {
        id: 'step-3',
        label: '3. High-Frequency AC Passband (f > f_c)',
        shortLabel: '3. High-f Passband',
        cameraRect: { x0: 23, y0: 23, x1: 89, y1: 41 },
        spotlightRect: null,
        protectRects: [{ x0: 27, y0: 27, x1: 85, y1: 37 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcAcOverrides(0.05),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 5,
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        callouts: [
          {
            id: 'c3-hp-fast',
            title: '3. High-Frequency AC Passband (f > f_c)',
            bodyHtml:
              'Above the corner frequency at <code>f = 0.05</code> (<code>T = 20</code>), rapid reversals continuously couple displacement current across the dielectric gap, so a strong AC signal passes across the output resistor.',
            targetCell: { x: 67, y: 32 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Low-Frequency Roll-Off & Filter Comparison (f < f_c)',
        shortLabel: '4. Low-f Roll-Off',
        cameraRect: { x0: 23, y0: 23, x1: 89, y1: 41 },
        spotlightRect: null,
        protectRects: [{ x0: 27, y0: 27, x1: 85, y1: 37 }],
        sourceVoltage: 8.0,
        electrodeOverrides: buildRcAcOverrides(0.005),
        scopeAvgSteps: 64,
        scopeTimePerDiv: 50,
        ghostTraceId: 'step-3',
        layers: {
          freeElectrons: true,
          bondingElectrons: true,
          vacancies: false,
          nucleiVibration: false,
          electricField: true,
          magneticField: false,
          voltageMap: false,
          energyFlow: false,
          surfaceCharge: true,
          currentDensity: false,
        },
        activeDockTab: 'scope',
        scopeMode: 'yt',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-hp-slow',
            title: '4. Low-Frequency Roll-Off & Filter Comparison (f < f_c)',
            bodyHtml:
              'Slowing the wave below the corner frequency to <code>f = 0.005</code> (<code>T = 200</code>) gives the capacitor time to charge and absorb most of <b>V_in</b>, rolling off <b>V_out</b> (roughly 3x smaller than at <code>f = 0.05</code>) — the mirror image of L12.',
            targetCell: { x: 48, y: 32 },
          },
        ],
      },
    ],
  },

  {
    id: 'sandbox-editor',
    title: '13. Open Sandbox Editor (Teacher / Authoring Mode)',
    subtitle: 'Full unconstrained editor with all materials, layers, probes, and world settings',
    guidance:
      'Paint, probe, and test custom circuits and semiconductor devices with every brush, field visualization layer, and physics parameter unlocked. Combine Metal leads, Insulator dielectrics, Switches, and Silicon/Donor/Acceptor regions, place Voltmeters, Ammeters, and Thermometers anywhere on the canvas, and export or share your custom lesson via URL or JSON.',
    buildScene: () => buildSandboxScene(1),
    worldOverrides: { ...CANONICAL_LESSON_WORLD },
    defaultLayers: DEFAULT_LAYERS,
    uiProfile: {
      visibleBrushes: [
        'metal',
        'insulator',
        'contactPlus',
        'contactMinus',
        'switch',
        'eraser',
        'silicon',
        'donor',
        'acceptor',
        'psu',
      ],
      showVoltageSlider: true,
      showGateVoltageSlider: false,
      showTemperatureSlider: true,
      showSwitchToggle: true,
      showWorldSettings: true,
      visibleLayers: [
        'freeElectrons',
        'bondingElectrons',
        'vacancies',
        'nucleiVibration',
        'electricField',
        'magneticField',
        'voltageMap',
        'energyFlow',
        'surfaceCharge',
        'currentDensity',
      ],
      allowProbes: true,
    },
    defaultProbes: [],
  },
];

/**
 * Looks up an experiment preset by ID.
 * Throws an Error if the ID does not match any known preset.
 */
export function getExperimentById(id: string): ExperimentPreset {
  const normalizedId = id === 'f1-thick-thin' ? 'f1-wide-vs-narrow' : id;
  const match = STAGE1_EXPERIMENTS.find((e) => e.id === normalizedId);
  if (!match) {
    throw new Error(`Unknown experiment preset: "${id}"`);
  }
  return match;
}
