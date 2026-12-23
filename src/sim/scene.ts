// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/scene.ts — Defines the 2D lattice scene grid, material painting primitives, switch barrier offsets, and PSU electrode configurations.
 * @scope Owns `Scene`, `ElectrodeConfig`, `createScene`, `paintRect`, `siteMaterial`, `materialAt`, `computeMaxFreeDensity`, and `effectiveOffset`.
 * @anti-scope Must never import simulation engines, UI controllers, or WebGPU modules; must never mutate particle or field arrays.
 * @invariants
 * - THE scene module SHALL allocate a flat `Uint8Array` of length `width * height` initialized to `MaterialCode.Vacuum`.
 * - IF out-of-bounds site coordinates `(i, j)` are passed to `siteMaterial` or `paintRect`, THEN THE scene module SHALL treat out-of-bounds sites as `MaterialCode.Vacuum` and clip painted rectangles to `[0, width) x [0, height)`.
 * - WHEN `computeMaxFreeDensity(scene)` executes, THE scene module SHALL return the maximum per-site free-carrier capacity from `MATERIALS`, using `valenceElectrons - bondSlots` for bonded materials and `valenceElectrons` otherwise, without consulting resolved world settings.
 * - WHILE `scene.switchOpen === true`, THE scene module SHALL return `6.0` from `effectiveOffset(scene, MaterialCode.Switch)` so an open switch acts as an insulating barrier.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 */

import {
  MaterialCode,
  type Material,
  MATERIALS,
  isBonded,
} from './materials.js';

export {
  MaterialCode,
  type Material,
  MATERIALS,
  isBonded,
};

export interface ElectrodeConfig {
  id: number;            // 1-based contiguous region index (1, 2, ...)
  label: string;         // e.g. 'PSU #1', 'PSU #2'
  mode: 'dc' | 'ac';     // default 'dc'
  dcVoltage: number;     // V_DC in [-10, +10] V
  acAmplitude: number;   // V_AC in [0, 10] V
  frequency: number;     // f in [0, 2.0] cycles / sim-time unit
  phase: number;         // phi in [-Math.PI, Math.PI] radians
  workFunction: number;  // E_wf threshold for field emission (default 0.08)
}

export interface Scene {
  width: number;
  height: number;
  materials: Uint8Array;
  seed: number;
  source: {
    voltage: number;
    on: boolean;
  };
  switchOpen: boolean;
  fieldBoundary: 'absorbing' | 'conducting';
  electrodes?: ElectrodeConfig[];
}

/**
 * Creates an initial scene filled with vacuum.
 */
export function createScene(width: number, height: number, seed: number): Scene {
  return {
    width,
    height,
    materials: new Uint8Array(width * height),
    seed,
    source: {
      voltage: 0,
      on: false,
    },
    switchOpen: false,
    fieldBoundary: 'absorbing',
  };
}

/**
 * Paints a half-open rectangle [x0, x1) × [y0, y1) with the given material code,
 * clipped to scene boundaries.
 */
export function paintRect(
  scene: Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  m: MaterialCode,
): void {
  const startX = Math.max(0, Math.min(scene.width, Math.floor(x0)));
  const endX = Math.max(0, Math.min(scene.width, Math.floor(x1)));
  const startY = Math.max(0, Math.min(scene.height, Math.floor(y0)));
  const endY = Math.max(0, Math.min(scene.height, Math.floor(y1)));

  for (let y = startY; y < endY; y++) {
    const rowOffset = y * scene.width;
    for (let x = startX; x < endX; x++) {
      scene.materials[rowOffset + x] = m;
    }
  }
}

/**
 * Returns the material code at lattice site (i, j).
 * Out-of-bounds coordinates return MaterialCode.Vacuum.
 */
export function siteMaterial(scene: Scene, i: number, j: number): MaterialCode {
  const x = Math.floor(i);
  const y = Math.floor(j);
  if (x < 0 || x >= scene.width || y < 0 || y >= scene.height) {
    return MaterialCode.Vacuum;
  }
  return scene.materials[y * scene.width + x] as MaterialCode;
}

/**
 * Returns the material code of the site containing the continuous world coordinates (x, y).
 */
export function materialAt(scene: Scene, x: number, y: number): MaterialCode {
  return siteMaterial(scene, Math.floor(x), Math.floor(y));
}

/**
 * Returns the maximum per-site free-carrier capacity across the scene.
 *
 * Bonded materials only contribute carriers in excess of their covalent
 * `bondSlots` (Donor `1`, Silicon/Acceptor/Insulator `0`); unbonded materials
 * contribute their full `valenceElectrons` (Metal/Contact `1`).
 */
export function computeMaxFreeDensity(scene: Scene): number {
  let maxDensity = 0;
  const totalSites = scene.width * scene.height;
  for (let idx = 0; idx < totalSites; idx++) {
    const m = scene.materials[idx] as MaterialCode;
    const mat = MATERIALS[m];
    if (mat) {
      const freeCapable = isBonded(m) ? Math.max(0, mat.valenceElectrons - mat.bondSlots) : mat.valenceElectrons;
      if (freeCapable > maxDensity) {
        maxDensity = freeCapable;
      }
    }
  }
  return maxDensity;
}

/**
 * Computes the effective potential energy offset for a material in the given scene.
 * Switch material has offset 6.0 when switchOpen is true, else 0.
 */
export function effectiveOffset(scene: Scene, m: MaterialCode): number {
  if (m === MaterialCode.Switch) {
    return scene.switchOpen ? 6.0 : 0;
  }
  return MATERIALS[m]?.energyOffset ?? 0;
}
