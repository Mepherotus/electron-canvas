/**
 * @module src/ui/experiments.ts — Defines the curated classroom experiment presets (`f1` through `f9` plus `sandbox`), progressive disclosure profiles, multi-step `LessonStep` storyboards, and prediction questions.
 * @scope Owns `PredictionQuestion`, `ExperimentUIProfile`, `LessonCallout`, `ElectrodeStepOverride`, `CellPatch`, `LessonStep`, `ExperimentPreset`, `ExperimentDefinition`, `CANONICAL_LESSON_WORLD`, scene builders (`buildF1Scene`..`buildF9MosfetScene`), `STAGE1_EXPERIMENTS`, and `getExperimentById`.
 * @anti-scope Must never instantiate simulation engines or WebGPU contexts; must never specify `worldOverrides` that violate `checkStability(world)`.
 * @invariants
 * - THE ui/experiments module SHALL ensure every preset's `worldOverrides` merged with `DEFAULT_WORLD` passes `checkStability` (`surroundingsTemperature >= 0.25` at `dx = 0.5`) and specifies explicit `heatExchangeRate` (`0.08`–`0.15`, canonical `0.10`) and `fermiPressure: DEFAULT_FERMI_PRESSURE` (`0.60`) via `CANONICAL_LESSON_WORLD` to damp macroscopic Langmuir plasma oscillations.
 * - THE ui/experiments module SHALL standardize interactive presets (`STAGE1_EXPERIMENTS`) onto `CANONICAL_LESSON_WORLD` (`latticeScattering: 'displacementOnly'`, `coreRepulsion: 0.45`, `coreRadius: 0.50`, `heatExchangeRate: 0.10`) so `>98%` of conduction electrons delocalize with zero static core barrier between contacts and wires, while `f5-inductor` uses `coreRepulsion: 0.20` for low-resistance solenoidal coil current buildup.
 * - IF `getExperimentById(id)` is called with an unknown preset ID, THEN THE ui/experiments module SHALL fall back deterministically to `STAGE1_EXPERIMENTS[0]` (`f2-field-before-flow`).
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 */

import {
  createScene,
  paintRect,
  MaterialCode,
  type Scene,
} from '../sim/scene.js';
import {
  DEFAULT_FERMI_PRESSURE,
  type WorldSettings,
} from '../sim/world.js';
import { DEFAULT_LAYERS, type LayerVisibility } from './layers.js';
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

export const CANONICAL_LESSON_WORLD: Partial<WorldSettings> = {
  c: 5,
  epsilon0: 1.0,
  latticeScattering: 'displacementOnly',
  coreRepulsion: 0.45,
  coreRadius: 0.5,
  surroundingsTemperature: 0.25,
  pumpRate: 8,
  heatExchangeRate: 0.1,
  fermiPressure: DEFAULT_FERMI_PRESSURE,
};

/**
 * Builds F1-style circuit scene: length 40 test wire of specified width,
 * with leads (width 10) connecting through a DC pump battery.
 */
function buildF1Scene(segmentWidth: number, seed = 1, voltage = 1.0): Scene {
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
 * Builds F2-style long straight run scene: 80-long wire run along top,
 * returning through a DC pump battery along bottom.
 */
function buildF2Scene(seed = 1, voltage = 4.0): Scene {
  const width = 100;
  const height = 32;
  const scene = createScene(width, height, seed);

  // Top straight run: x in [14, 86), y in [22, 26) (length 72, width 4)
  paintRect(scene, 14, 22, 86, 26, MaterialCode.Metal);

  // Left lead (width 8): x in [6, 14), y in [5, 26)
  paintRect(scene, 6, 5, 14, 26, MaterialCode.Metal);

  // Right lead (width 8): x in [86, 94), y in [5, 26)
  paintRect(scene, 86, 5, 94, 26, MaterialCode.Metal);

  // Bottom lead with high-capacity battery (height 9: y in [5, 14)):
  paintRect(scene, 6, 5, 38, 14, MaterialCode.Metal);
  paintRect(scene, 38, 5, 49, 14, MaterialCode.ContactMinus);
  paintRect(scene, 49, 5, 51, 14, MaterialCode.Insulator);
  paintRect(scene, 51, 5, 62, 14, MaterialCode.ContactPlus);
  paintRect(scene, 62, 5, 94, 14, MaterialCode.Metal);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F4-style parallel-plate capacitor scene.
 */
function buildF4Scene(hasDielectric: boolean, seed = 1, voltage = 1.0): Scene {
  const width = 60;
  const height = 36;
  const scene = createScene(width, height, seed);

  // Top plate (+ plate): y in [21, 23) (thickness 2)
  paintRect(scene, 20, 21, 40, 23, MaterialCode.Metal);

  // Dielectric slab in gap if requested: y in [18, 21)
  if (hasDielectric) {
    paintRect(scene, 20, 18, 40, 21, MaterialCode.Insulator);
  }

  // Bottom plate (- plate): y in [16, 18) (thickness 2)
  paintRect(scene, 20, 16, 40, 18, MaterialCode.Metal);

  // Symmetrically centered bottom PSU electrodes: y in [6, 10)
  paintRect(scene, 21, 6, 29, 10, MaterialCode.ContactMinus);
  paintRect(scene, 29, 6, 31, 10, MaterialCode.Insulator);
  paintRect(scene, 31, 6, 39, 10, MaterialCode.ContactPlus);

  // Symmetric lead to bottom plate (- plate):
  paintRect(scene, 12, 6, 21, 10, MaterialCode.Metal);
  paintRect(scene, 12, 10, 16, 18, MaterialCode.Metal);
  paintRect(scene, 16, 16, 20, 18, MaterialCode.Metal);

  // Symmetric lead to top plate (+ plate):
  paintRect(scene, 39, 6, 48, 10, MaterialCode.Metal);
  paintRect(scene, 44, 10, 48, 23, MaterialCode.Metal);
  paintRect(scene, 40, 21, 44, 23, MaterialCode.Metal);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F5-style 3-turn square spiral coil inductor with switch and battery.
 * Configured with a hollow Vacuum magnetic core (not covered by ContactPlus)
 * where Bz builds freely to produce a strong inductive kick when switch opens.
 */
export function buildF5SpiralScene(seed = 1, voltage = 8.0): Scene {
  const width = 60;
  const height = 60;
  const scene = createScene(width, height, seed);

  // ContactMinus pad [4..9) x [13..18) and Metal lead [9..10) x [14..17):
  paintRect(scene, 4, 13, 9, 18, MaterialCode.ContactMinus);
  paintRect(scene, 9, 14, 10, 17, MaterialCode.Metal);
  // Switch (2 sites long) [10..12) x [14..17) and Metal entrance [12..14) x [14..17):
  paintRect(scene, 10, 14, 12, 17, MaterialCode.Switch);
  paintRect(scene, 12, 14, 14, 17, MaterialCode.Metal);

  // Turn 1 (outermost, bounds [14, 50) x [14, 50), width 3):
  paintRect(scene, 14, 14, 50, 17, MaterialCode.Metal);
  paintRect(scene, 47, 17, 50, 50, MaterialCode.Metal);
  paintRect(scene, 14, 47, 47, 50, MaterialCode.Metal);
  paintRect(scene, 14, 19, 17, 47, MaterialCode.Metal);

  // Turn 2 (bounds [19, 45) x [19, 45), width 3):
  paintRect(scene, 17, 19, 45, 22, MaterialCode.Metal);
  paintRect(scene, 42, 22, 45, 45, MaterialCode.Metal);
  paintRect(scene, 19, 42, 42, 45, MaterialCode.Metal);
  paintRect(scene, 19, 24, 22, 42, MaterialCode.Metal);

  // Turn 3 (bounds [24, 40) x [24, 40), width 3):
  paintRect(scene, 22, 24, 40, 27, MaterialCode.Metal);
  paintRect(scene, 37, 27, 40, 40, MaterialCode.Metal);
  paintRect(scene, 24, 37, 37, 40, MaterialCode.Metal);
  // Turn 3 Left side lead into ContactPlus:
  paintRect(scene, 24, 34, 27, 37, MaterialCode.Metal);
  // Innermost terminal connects to ContactPlus pad [24..27) x [29..34),
  // leaving the central magnetic core [27..37) x [27..37) as pure Vacuum:
  paintRect(scene, 24, 29, 27, 34, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  scene.switchOpen = false;
  return scene;
}

/**
 * Builds F7-style intrinsic Silicon thermal carrier generation circuit.
 */
function buildF7Scene(seed = 1, voltage = 3.0): Scene {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  // Top intrinsic Silicon bar: x in [15, 55), y in [22, 30)
  paintRect(scene, 15, 22, 55, 30, MaterialCode.Silicon);

  // Left and right Metal vertical leads:
  paintRect(scene, 6, 6, 15, 30, MaterialCode.Metal);
  paintRect(scene, 55, 6, 64, 30, MaterialCode.Metal);

  // Bottom return path with PSU electrodes:
  paintRect(scene, 6, 6, 25, 14, MaterialCode.Metal);
  paintRect(scene, 25, 6, 34, 14, MaterialCode.ContactMinus);
  paintRect(scene, 34, 6, 36, 14, MaterialCode.Insulator);
  paintRect(scene, 36, 6, 45, 14, MaterialCode.ContactPlus);
  paintRect(scene, 45, 6, 64, 14, MaterialCode.Metal);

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
 * Builds F7b-style extrinsic semiconductor doping comparison scene (32 x 20):
 * Left ContactMinus [3..5) x [4..16), right ContactPlus [27..29) x [4..16).
 * Top branch (y: 5..8): Metal leads [5..8) and [24..27) with Donor bar [8..24) in between.
 * Bottom branch (y: 12..15): Metal leads [5..8) and [24..27) with Acceptor bar [8..24) in between.
 */
function buildF7bScene(seed: number = 1, voltage: number = 2.0): Scene {
  const scene = createScene(32, 20, seed);

  // Left ContactMinus (x: 3..4, y: 4..15 -> [3, 5) x [4, 16))
  paintRect(scene, 3, 4, 5, 16, MaterialCode.ContactMinus);

  // Right ContactPlus (x: 27..28, y: 4..15 -> [27, 29) x [4, 16))
  paintRect(scene, 27, 4, 29, 16, MaterialCode.ContactPlus);

  // Top branch (y: 5..7 -> [5, 8)):
  // Left and right Metal leads: x in [5, 8) and [24, 27)
  paintRect(scene, 5, 5, 8, 8, MaterialCode.Metal);
  paintRect(scene, 24, 5, 27, 8, MaterialCode.Metal);
  // N-type Donor bar: x in [8, 24)
  paintRect(scene, 8, 5, 24, 8, MaterialCode.Donor);

  // Bottom branch (y: 12..14 -> [12, 15)):
  // Left and right Metal leads: x in [5, 8) and [24, 27)
  paintRect(scene, 5, 12, 8, 15, MaterialCode.Metal);
  paintRect(scene, 24, 12, 27, 15, MaterialCode.Metal);
  // P-type Acceptor bar: x in [8, 24)
  paintRect(scene, 8, 12, 24, 15, MaterialCode.Acceptor);

  scene.source = { voltage, on: true };
  return scene;
}

/**
 * Builds F9-style 3-terminal N-channel MOSFET transistor scene (32 x 20):
 * - Source terminal on left: ContactMinus at [4..6) x [9..14)
 * - N+ Source well: Donor at [6..11) x [9..14)
 * - Lightly doped / intrinsic Silicon channel under oxide: Silicon at [11..21) x [9..11)
 * - Central P-body substrate beneath channel: Acceptor at [11..21) x [11..15)
 * - N+ Drain well: Donor at [21..26) x [9..14)
 * - Drain terminal: ContactPlus at [26..28) x [9..14)
 * - Gate Oxide (Insulator, SiO2): [10..22) x [7..9)
 * - Insulated Gate Electrode: ContactPlus at [11..21) x [5..7)
 */
function buildF9MosfetScene(seed: number = 1, voltage: number = 2.0): Scene {
  const scene = createScene(32, 20, seed);

  // Source terminal: ContactMinus at x in [4..6), y in [9..14)
  paintRect(scene, 4, 9, 6, 14, MaterialCode.ContactMinus);

  // N+ Source well: Donor at x in [6..11), y in [9..14)
  paintRect(scene, 6, 9, 11, 14, MaterialCode.Donor);

  // Lightly doped / intrinsic Silicon channel immediately under gate oxide: x in [11..21), y in [9..11)
  paintRect(scene, 11, 9, 21, 11, MaterialCode.Silicon);

  // Central P-body substrate beneath channel: Acceptor at x in [11..21), y in [11..15)
  paintRect(scene, 11, 11, 21, 15, MaterialCode.Acceptor);

  // N+ Drain well: Donor at x in [21..26), y in [9..14)
  paintRect(scene, 21, 9, 26, 14, MaterialCode.Donor);

  // Drain terminal: ContactPlus at x in [26..28), y in [9..14)
  paintRect(scene, 26, 9, 28, 14, MaterialCode.ContactPlus);

  // Gate Oxide (Insulator, SiO2): x in [10..22), y in [7..9)
  // Completely insulates the Gate from the channel and N+ wells
  paintRect(scene, 10, 7, 22, 9, MaterialCode.Insulator);

  // Insulated Gate Electrode: ContactPlus at x in [11..21), y in [5..7)
  // Touches only Insulator at y=7 and Vacuum elsewhere (top, left, right)
  paintRect(scene, 11, 5, 21, 7, MaterialCode.ContactPlus);

  scene.source = { voltage, on: true };
  return scene;
}

export const STAGE1_EXPERIMENTS: readonly ExperimentPreset[] = [
  {
    id: 'f2-field-before-flow',
    title: '1. Field Before Flow (First Lesson)',
    subtitle: 'Electromagnetic waves propagate much faster than electron drift',
    guidance:
      'Switch the voltage source on and watch the electric field wave race through the circuit at light speed (c = 5). As the field front arrives at each point along the top wire, conduction electrons everywhere begin drifting smoothly and simultaneously—without waiting for electrons behind them to push them forward, and without sloshing into transverse wall waves.',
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
    worldOverrides: { ...CANONICAL_LESSON_WORLD, fermiPressure: 0 },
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
      visibleLayers: ['freeElectrons', 'electricField', 'voltageMap', 'surfaceCharge', 'currentDensity'],
      allowProbes: false,
    },
    defaultProbes: [],
  },

  {
    id: 'f1-wide-vs-narrow',
    title: '2. Wide vs. Narrow Wire (Resistance & Heating)',
    subtitle: 'Current capacity and resistance scale with conductor cross-section',
    guidance:
      'Observe how the narrow 3-site test wire bottlenecks conduction electrons, concentrating the electric field and heating the atomic lattice via electron-nucleus collisions. Pause the simulation and paint with the Metal brush to widen the bottleneck from 3 to 6 sites: watch the parallel conduction channels double the ammeter current (I_wire) while reducing local Joule heating.',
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
      { id: 'v1', type: 'voltmeter', label: 'V_wire', ax: 15, ay: 26.5, bx: 55, by: 26.5 },
      { id: 'a1', type: 'ammeter', label: 'I_wire', x0: 35, y0: 25, x1: 35, y1: 28 },
      { id: 't1', type: 'thermometer', label: 'T_wire', x: 35, y: 26.5, rx: 18, ry: 2 },
    ],
  },

  {
    id: 'f3-energy-through-field',
    title: '3. Energy Travels Through the Field (Poynting Flow)',
    subtitle: 'Energy flows through the surrounding electromagnetic field into the conductor',
    guidance:
      'Follow the glowing Poynting flux arrows (S = E × B) between the battery and the top resistor. Electromagnetic energy flows outward from the battery through the empty space between the leads—guided by the surface charges and magnetic field—and dives radially inward through the wire walls where lattice scattering converts it into thermal vibration.',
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
    buildScene: () => buildF1Scene(3, 1, 4.0),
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
      'Watch conduction electrons surge onto the bottom negative plate while leaving uncompensated positive nuclei on the top plate, building a strong vertical electric field across the gap. Inside the insulating dielectric slab, bound electrons stretch on their harmonic springs toward the positive plate. Use the Eraser or Insulator brushes to remove or restore the dielectric and compare the stored plate charge and gap voltage (V_cap).',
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
      { id: 'v1', type: 'voltmeter', label: 'V_cap', ax: 30, ay: 17, bx: 30, by: 22 },
      { id: 'a1', type: 'ammeter', label: 'I_in', x0: 41, y0: 21, x1: 41, y1: 23 },
    ],
  },

  {
    id: 'f5-inductor',
    title: '5. Spiral Coil Inductor & Magnetic Kick',
    subtitle: 'Magnetic induction opposes current changes and produces an inductive kick',
    guidance:
      'As current spirals through the 3-turn coil, out-of-plane magnetic flux (Bz) builds up inside the hollow core. By Faraday’s law (∇ × E = −∂B/∂t), the rising magnetic flux induces a rotational back-EMF that opposes sudden current changes. Once coil current (I_coil) is established, flip the Switch toggle open to interrupt the path and watch the collapsing magnetic field generate a sharp inductive voltage spike on V_switch!',
    prediction: {
      prompt: 'What happens when you open the switch while current is flowing through the spiral coil?',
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
      coreRepulsion: 0.20,
      relaxCoupling: 0.05,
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
      { id: 'a1', type: 'ammeter', label: 'I_coil', x0: 32, y0: 17, x1: 32, y1: 14 },
      { id: 'v1', type: 'voltmeter', label: 'V_switch', ax: 9.5, ay: 15.5, bx: 12.5, by: 15.5 },
    ],
  },

  {
    id: 'f6-metal-temperature',
    title: '6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals)',
    subtitle: 'Thermal energy accelerates classical conduction electrons across lattice potential barriers',
    guidance:
      'Raise the surroundings temperature slider and observe both the vibrating atomic nuclei and the conduction electrons. In this classical particle-in-cell crystal, higher thermal speed (v_th ∝ √T) helps electrons skim smoothly over the periodic Gaussian core potential hills with smaller deflection angles, increasing current on I_metal—an illuminating contrast with quantum metals where electrons are already pinned at the Fermi speed.',
    prediction: {
      prompt: 'When temperature increases in this classical particle simulation, what happens to the electric current flow?',
      options: [
        'Current increases because thermal kinetic energy accelerates classical electrons across lattice potential barriers',
        'Current decreases because vibrating lattice nuclei scatter conduction electrons more frequently',
        'Current stays constant because electron density does not change',
      ],
      correctIndex: 0,
      explanation:
        'In a classical plasma/lattice simulation, electrons move at thermal speeds v_th ∝ √T. Heating the wire gives classical electrons higher kinetic energy relative to the fixed Gaussian core potential hills, reducing large-angle Rutherford/core deflections and increasing drift current. In real quantum metals, Pauli exclusion already locks conduction electrons at the huge Fermi velocity (~10⁶ m/s) regardless of temperature, so heating only amplifies lattice phonon vibrations and increases resistance.',
    },
    buildScene: () => buildF1Scene(3, 1, 3.0),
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
      'At low temperature, pure intrinsic Silicon has all four valence electrons per atom locked inside covalent bond springs, leaving almost no free carriers to conduct current. Slide the temperature up to heat the Silicon bar: watch thermal lattice vibrations stretch and snap covalent bonds, releasing mobile conduction electrons and leaving behind empty bond vacancies (holes) that dramatically boost current (I_silicon).',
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
    buildScene: () => buildF7Scene(1, 3.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 6 },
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
      { id: 't1', type: 'thermometer', label: 'T_silicon', x: 35, y: 26, radius: 3 },
      { id: 'a1', type: 'ammeter', label: 'I_silicon', x0: 18, y0: 6, x1: 18, y1: 14 },
    ],
  },

  {
    id: 'f7b-extrinsic-doping',
    title: '8. N-Type vs. P-Type Doping (Majority Carriers)',
    subtitle: 'Donor impurities contribute mobile electrons; acceptor impurities create mobile bond vacancies (holes)',
    guidance:
      'Compare the two parallel semiconductor bars connected across the same voltage source: the top N-type bar is doped with 5-valence Donor atoms that release abundant free conduction electrons, while the bottom P-type bar is doped with 3-valence Acceptor atoms that create unfilled covalent bond slots (holes). Watch how free electrons drift directly through the N-bar (I_n), whereas in the P-bar (I_p) bound valence electrons hop from bond to bond into adjacent vacancies—making the empty holes migrate in the opposite direction!',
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
        'A hole is not a separate positive particle—it is an empty covalent bond slot in the crystal lattice. Under an electric field, a neighboring bound valence electron hops into the vacant slot, filling it and leaving a new vacancy behind at its previous bond site. As electrons step leftward from bond to bond, the vacancy propagates rightward just like a positive charge carrier.',
    },
    buildScene: () => buildF7bScene(1, 2.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 4 },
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
      { id: 'a1', type: 'ammeter', label: 'I_n', x0: 16, y0: 4, x1: 16, y1: 8 },
      { id: 'a2', type: 'ammeter', label: 'I_p', x0: 16, y0: 11, x1: 16, y1: 15 },
    ],
  },

  {
    id: 'f8-pn-diode',
    title: '9. PN Junction & Diode (Depletion & Rectification)',
    subtitle: 'Carrier diffusion forms a built-in depletion barrier that conducts in forward bias and blocks in reverse bias',
    guidance:
      'Examine the continuous Silicon crystal bar at the top, doped with P-type Acceptor ions on the left (creating mobile bond vacancies) and N-type Donor ions on the right (donating free electrons). In Forward Bias (+ on P, − on N), the external voltage compresses the central depletion zone and drives electrons and holes together across the junction where they recombine to sustain steady current (I_diode). Click "⇄ Flip Polarity (+ / −)" (or drag voltage negative) for Reverse Bias: mobile carriers are pulled away from the interface, widening the insulating depletion barrier and shutting off steady current! You can also click a battery contact with the ⚡ PSU tool to switch to AC mode and watch half-wave rectification in action.',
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
    worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 4, junctionBarriers: true },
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
    },
    defaultProbes: [
      { id: 'v1', type: 'voltmeter', label: 'V_diode', ax: 24, ay: 26, bx: 46, by: 26 },
      { id: 'a1', type: 'ammeter', label: 'I_diode', x0: 35, y0: 22, x1: 35, y1: 31 },
    ],
    steps: [
      {
        id: 'step-1',
        label: '1. Diffusion & Depletion Dipole (0 V)',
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
        label: '3. Forward Bias (+6 V): Collapsing the Depletion Zone',
        cameraRect: { x0: 0, y0: 0, x1: 70, y1: 40 },
        spotlightRect: null,
        sourceVoltage: 6.0,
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
            title: '3. Forward Bias (+6 V): Collapsing the Depletion Zone',
            bodyHtml:
              'Applying <b>+6 V</b> (+ on P, − on N) opposes the built-in field, compresses the depletion barrier, and continuously drives electrons and holes into the junction where they recombine to sustain steady forward current <b>I<sub>diode</sub></b>.',
            targetCell: { x: 35, y: 26 },
          },
        ],
      },
      {
        id: 'step-4',
        label: '4. Reverse Bias (-6 V): Widening the Depletion Barrier',
        cameraRect: { x0: 16, y0: 16, x1: 54, y1: 36 },
        sourceVoltage: -6.0,
        layers: {
          freeElectrons: true,
          vacancies: true,
          electricField: true,
          voltageMap: true,
        },
        activeDockTab: 'scope',
        scopeMode: 'xy',
        showPrediction: true,
        callouts: [
          {
            id: 'c4-reverse',
            title: '4. Reverse Bias (-6 V): Widening the Depletion Barrier',
            bodyHtml:
              'Reversing polarity to <b>−6 V</b> pulls free electrons and holes away from <code>x = 35</code>, widening the insulating depletion zone and shutting off steady current on the <b>X-Y (I-V)</b> curve.',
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
      'Explore the 3-terminal N-channel MOSFET: an N+ Source well on the left, an N+ Drain well on the right, a P-type Acceptor body underneath, and an insulated Gate electrode on top separated by a thin SiO₂ dielectric oxide. At Gate Voltage VG = 0 V, the P-body and reverse-biased Drain junction block electron flow from Source to Drain. Raise the Gate VG slider to +4 V or +5 V: the vertical electric field penetrates the oxide, pushes vacancies away from the interface, and pulls a dense ribbon of free electrons (an inversion channel) right under the oxide—switching on Drain current (I_drain) with zero Gate leakage!',
    prediction: {
      prompt:
        'What happens when Gate Voltage (VG) is raised to +4.0 V while the Gate electrode is separated from the semiconductor by an insulator?',
      options: [
        'The Gate electric field penetrates the insulator and attracts a conducting inversion channel of electrons underneath the oxide, turning on Source–Drain current with zero Gate current',
        'Conduction electrons jump through the oxide insulator like a spark gap to complete the circuit',
        'The insulator melts from heat and welds the Gate to the Source',
      ],
      correctIndex: 0,
      explanation:
        'Although no electrons can cross the insulating SiO₂ gate oxide (IG = 0), the positive Gate potential establishes a strong vertical electric field across the dielectric. This field repels holes deeper into the P-body and attracts mobile conduction electrons into a thin surface layer directly beneath the oxide, bridging the N+ Source and N+ Drain with a voltage-controlled conduction channel.',
    },
    defaultGateVoltage: 0.0,
    buildScene: () => buildF9MosfetScene(1, 2.0),
    worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 2 },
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
      { id: 'a1', type: 'ammeter', label: 'I_drain', x0: 24, y0: 8, x1: 24, y1: 14 },
      { id: 'v1', type: 'voltmeter', label: 'V_gs', ax: 5, ay: 11, bx: 15, by: 5 },
    ],
  },

  {
    id: 'sandbox-editor',
    title: '11. Open Sandbox Editor (Teacher / Authoring Mode)',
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
