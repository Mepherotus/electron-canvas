/**
 * @module tests/long/helpers/rcFilterScenes.ts — Browser-safe locked `112x64` RC low-pass (`f10-rc-lowpass`) and high-pass (`f11-rc-highpass`) scene builders for Phase `6.0` feasibility and `6D` promotion.
 * @scope Owns `RcSceneId`, `RcDriveSpec`, `RcRect`, `RcSceneMetadata`, `RcSceneBuild`, `RC_GRID`, `RC_SCENE_IDS`, `RC_AC_FREQUENCIES`, `RC_DC_VOLTAGE`, `RC_AC_PEAK_VOLTAGE`, `RC_LOWPASS_RECTS`, `RC_HIGHPASS_RECTS`, `rcBreakdownVoltage`, `rcAmmeterBandPure`, `buildRcLowPassScene`, and `buildRcHighPassScene`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, the `webgpu` package, `tests/gpu/helpers/device.ts`, or reference `process`; must never store measured coupled-run outputs; must never retune the locked geometry, probe endpoints, or drive amplitudes.
 * @invariants
 * - WHEN `buildRcLowPassScene(seed, drive)` or `buildRcHighPassScene(seed, drive)` is called, THE rcFilterScenes helper SHALL paint the locked half-open `112x64` rects, set `scene.source.on = true`, configure `ContactPlus`/`ContactMinus` electrode configs explicitly for the drive (`dcVoltage = ±voltage/2` with `acAmplitude = 0` for `dc`; `dcVoltage = 0`, anti-phase `acAmplitude = peakVoltage/2` with `phase = 0 / Math.PI` for `ac`), verify `checkStability(DEFAULT_WORLD, computeMaxFreeDensity(scene))`, verify static `[-2..+2]` pure-material ammeter clearance (`I_in` in `Metal`, `I_mid` in `Insulator`), and return `{ scene, probes, metadata }`.
 * - THE rcFilterScenes helper SHALL return fresh probe objects whose endpoints match the locked low-pass (`V_in`, `V_out`, `I_in`, `I_mid`) and high-pass (`V_in`, `V_out`, `V_cap`, `I_in`, `I_mid`) probes.
 * - WHEN `rcBreakdownVoltage(d)` is called, THE rcFilterScenes helper SHALL compute `d * Math.sqrt(ins.bondStiffness * ins.freeingEnergy) * Math.exp(-0.5)` from `DEFAULT_MATERIALS[MaterialCode.Insulator]`.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../../docs/CURRICULUM-GEOMETRIES.md
 */

import { DEFAULT_MATERIALS, MaterialCode } from '../../../src/sim/materials.js';
import {
  createScene,
  paintRect,
  siteMaterial,
  computeMaxFreeDensity,
  type Scene,
} from '../../../src/sim/scene.js';
import { discoverElectrodes } from '../../../src/sim/psu.js';
import { DEFAULT_WORLD, checkStability } from '../../../src/sim/world.js';
import type { Probe } from '../../../src/ui/probes.js';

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

function paintRects(scene: Scene, rects: readonly RcRect[]): void {
  for (const rect of rects) {
    paintRect(scene, rect.x0, rect.y0, rect.x1, rect.y1, rect.material);
  }
}

function configureDrive(scene: Scene, drive: RcDriveSpec): void {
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

function validateScene(
  scene: Scene,
  probes: Probe[],
): void {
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

export function buildRcLowPassScene(seed: number, drive: RcDriveSpec): RcSceneBuild {
  const scene = createScene(RC_GRID.width, RC_GRID.height, seed);
  paintRects(scene, RC_LOWPASS_RECTS);
  configureDrive(scene, drive);
  const probes: Probe[] = [
    { id: 'v_in', type: 'voltmeter', label: 'V_in', ax: 28, ay: 32, bx: 84, by: 32 },
    { id: 'v_out', type: 'voltmeter', label: 'V_out', ax: 59, ay: 38, bx: 59, by: 26 },
    { id: 'i_in', type: 'ammeter', label: 'I_in', x0: 34, y0: 28, x1: 34, y1: 38 },
    { id: 'i_mid', type: 'ammeter', label: 'I_mid', x0: 53, y0: 32, x1: 65, y1: 32 },
  ];
  validateScene(scene, probes);
  return {
    scene,
    probes,
    metadata: {
      scene: 'f10-rc-lowpass',
      geometry: 'lp-zsym-L16-d8W12',
      width: RC_GRID.width,
      height: RC_GRID.height,
      minVac: [25, 22],
      insulatorThickness: 8,
      drive: { ...drive },
    },
  };
}

export function buildRcHighPassScene(seed: number, drive: RcDriveSpec): RcSceneBuild {
  const scene = createScene(RC_GRID.width, RC_GRID.height, seed);
  paintRects(scene, RC_HIGHPASS_RECTS);
  configureDrive(scene, drive);
  const probes: Probe[] = [
    { id: 'v_in', type: 'voltmeter', label: 'V_in', ax: 30, ay: 32, bx: 82, by: 32 },
    { id: 'v_out', type: 'voltmeter', label: 'V_out', ax: 59, ay: 32, bx: 76, by: 32 },
    { id: 'v_cap', type: 'voltmeter', label: 'V_cap', ax: 40, ay: 32, bx: 56, by: 32 },
    { id: 'i_in', type: 'ammeter', label: 'I_in', x0: 36, y0: 28, x1: 36, y1: 36 },
    { id: 'i_mid', type: 'ammeter', label: 'I_mid', x0: 48, y0: 27, x1: 48, y1: 37 },
  ];
  validateScene(scene, probes);
  return {
    scene,
    probes,
    metadata: {
      scene: 'f11-rc-highpass',
      geometry: 'hp-W2-L12-d14H10',
      width: RC_GRID.width,
      height: RC_GRID.height,
      minVac: [27, 27],
      insulatorThickness: 14,
      drive: { ...drive },
    },
  };
}
