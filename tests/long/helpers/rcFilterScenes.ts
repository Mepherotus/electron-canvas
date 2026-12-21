/**
 * @module tests/long/helpers/rcFilterScenes.ts — Thin browser-safe collector wrapper over the single-source locked `112x64` RC low-pass (`f10-rc-lowpass`) and high-pass (`f11-rc-highpass`) scene builders in `src/ui/experiments.ts`.
 * @scope Re-exports `RcSceneId`, `RcDriveSpec`, `RcRect`, `RcSceneMetadata`, `RcSceneBuild`, `RC_GRID`, `RC_SCENE_IDS`, `RC_AC_FREQUENCIES`, `RC_DC_VOLTAGE`, `RC_AC_PEAK_VOLTAGE`, `RC_LOWPASS_RECTS`, `RC_HIGHPASS_RECTS`, `rcBreakdownVoltage`, and `rcAmmeterBandPure` from `src/ui/experiments.ts`, and keeps `buildRcLowPassScene(seed, drive)` / `buildRcHighPassScene(seed, drive)` attaching collector probes (`I_mid` on LP; `V_cap`, `I_mid` on HP), running `validateScene` (`checkStability` + `[-2..+2]` `I_in` Metal / `I_mid` Insulator clearance), and returning `{ scene, probes, metadata }`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `vitest`, the `webgpu` package, `tests/gpu/helpers/device.ts`, or reference `process`; must never import lesson presets (`STAGE1_EXPERIMENTS`/`getExperimentById`); must never store measured coupled-run outputs; must never retune the locked geometry, probe endpoints, or drive amplitudes.
 * @invariants
 * - WHEN `buildRcLowPassScene(seed, drive)` or `buildRcHighPassScene(seed, drive)` is called, THE rcFilterScenes helper SHALL delegate scene construction to `buildF10RcLowPassScene(seed, drive)` / `buildF11RcHighPassScene(seed, drive)`, attach the locked collector probes, validate stability and `[-2..+2]` pure-material ammeter clearance via `validateRcScene`, and return fresh probe objects alongside the locked metadata.
 * - THE rcFilterScenes helper SHALL preserve the exact exported constants/types/helpers of the extracted `src/ui/experiments.ts` RC block and never mutate locked geometry, probe endpoints, or drive amplitudes.
 * @see ../../../src/ui/experiments.ts
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../../docs/CURRICULUM-GEOMETRIES.md
 */

import {
  RC_GRID,
  buildF10RcLowPassScene,
  buildF11RcHighPassScene,
  validateRcScene,
  type RcDriveSpec,
  type RcSceneBuild,
} from '../../../src/ui/experiments.js';
import type { Probe } from '../../../src/ui/probes.js';

export {
  RC_AC_FREQUENCIES,
  RC_AC_PEAK_VOLTAGE,
  RC_DC_VOLTAGE,
  RC_GRID,
  RC_HIGHPASS_RECTS,
  RC_LOWPASS_RECTS,
  RC_SCENE_IDS,
  rcAmmeterBandPure,
  rcBreakdownVoltage,
  type RcDriveSpec,
  type RcRect,
  type RcSceneBuild,
  type RcSceneId,
  type RcSceneMetadata,
} from '../../../src/ui/experiments.js';

function validateScene(scene: RcSceneBuild['scene'], probes: Probe[]): void {
  validateRcScene(scene, probes);
}

export function buildRcLowPassScene(seed: number, drive: RcDriveSpec): RcSceneBuild {
  const scene = buildF10RcLowPassScene(seed, drive);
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
  const scene = buildF11RcHighPassScene(seed, drive);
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
