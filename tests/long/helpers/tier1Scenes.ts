/**
 * @module tests/long/helpers/tier1Scenes.ts — Browser-safe pure `Scene` builders for relocated Tier 1 and Tier 2 RTX contract jobs.
 * @scope Owns `Tier1BondsGeometry`, `makeTier1BondsScene`, `makeTier1BondsF4Scene`, `makeTier1BondsF7Scene`, `uniformStripScene`, `resistiveLoopScene`, and `closedBoxScene`.
 * @anti-scope Must never import `vitest`, `node:*`, `tests/gpu/helpers/*`, lesson presets, or solver modules; must never mutate shared scene state.
 * @invariants
 * - THE tier1Scenes helper SHALL build fresh deterministic `Scene` objects using only `src/sim/scene.ts` (`createScene`, `paintRect`, `MaterialCode`).
 * - WHEN `makeTier1BondsScene(geometry, seed)` is called, THE helper SHALL return a `16x8` conducting closed box with Vacuum `[2,14) x [1,7)` and the exact `Metal|Si`, `MADM`, `NP`, or `Si|Ins` heterojunction paint.
 * - WHEN `makeTier1BondsF4Scene(gapMaterial, seed)` is called, THE helper SHALL return the `56x38` absorbing `8 V` parallel-plate capacitor with the requested gap material and exact source pads.
 * - WHEN `uniformStripScene`, `resistiveLoopScene`, or `closedBoxScene` is called, THE helper SHALL match the geometry-minimal `tests/gpu/helpers/microScenes.ts` definitions without importing that vitest-touching module.
 * @see ../../../src/sim/scene.ts
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import {
  createScene,
  paintRect,
  MaterialCode,
  type Scene,
} from '../../../src/sim/scene.js';

export type Tier1BondsGeometry = 'Metal|Si' | 'MADM' | 'NP' | 'Si|Ins';

export function makeTier1BondsScene(geometry: Tier1BondsGeometry, seed: number): Scene {
  const scene = createScene(16, 8, seed);
  scene.fieldBoundary = 'conducting';
  paintRect(scene, 2, 1, 14, 7, MaterialCode.Vacuum);
  if (geometry === 'Metal|Si') {
    paintRect(scene, 2, 1, 8, 7, MaterialCode.Metal);
    paintRect(scene, 8, 1, 14, 7, MaterialCode.Silicon);
  } else if (geometry === 'MADM') {
    paintRect(scene, 2, 1, 5, 7, MaterialCode.Metal);
    paintRect(scene, 5, 1, 8, 7, MaterialCode.Acceptor);
    paintRect(scene, 8, 1, 11, 7, MaterialCode.Donor);
    paintRect(scene, 11, 1, 14, 7, MaterialCode.Metal);
  } else if (geometry === 'NP') {
    paintRect(scene, 2, 1, 8, 7, MaterialCode.Donor);
    paintRect(scene, 8, 1, 14, 7, MaterialCode.Acceptor);
  } else {
    paintRect(scene, 2, 1, 8, 7, MaterialCode.Silicon);
    paintRect(scene, 8, 1, 14, 7, MaterialCode.Insulator);
  }
  return scene;
}

export function makeTier1BondsF4Scene(gapMaterial: MaterialCode, seed: number): Scene {
  const scene = createScene(56, 38, seed);
  scene.fieldBoundary = 'absorbing';
  scene.source = { voltage: 8.0, on: true };
  scene.switchOpen = false;
  paintRect(scene, 4, 11, 12, 27, MaterialCode.ContactMinus);
  paintRect(scene, 12, 4, 18, 34, MaterialCode.Metal);
  paintRect(scene, 18, 4, 28, 34, gapMaterial);
  paintRect(scene, 28, 4, 34, 34, MaterialCode.Metal);
  paintRect(scene, 34, 11, 42, 27, MaterialCode.ContactPlus);
  return scene;
}

export function makeTier1BondsF7Scene(seed = 42): Scene {
  const scene = createScene(20, 20, seed);
  scene.fieldBoundary = 'absorbing';
  paintRect(scene, 3, 3, 17, 17, MaterialCode.Silicon);
  return scene;
}

export function uniformStripScene(
  L: number,
  H: number,
  V: number,
  seed: number,
): Scene {
  const scene = createScene(L + 12, H + 8, seed);
  paintRect(scene, 6, 4, L + 6, H + 4, MaterialCode.Metal);
  paintRect(scene, 2, 4, 6, H + 4, MaterialCode.ContactMinus);
  paintRect(scene, L + 6, 4, L + 10, H + 4, MaterialCode.ContactPlus);
  scene.source = { voltage: V, on: true };
  scene.switchOpen = false;
  return scene;
}

export function resistiveLoopScene(seed: number, voltage: number): Scene {
  const scene = createScene(40, 24, seed);
  scene.fieldBoundary = 'absorbing';
  scene.source = { voltage, on: true };
  scene.switchOpen = false;
  paintRect(scene, 12, 16, 28, 19, MaterialCode.Metal);
  paintRect(scene, 6, 5, 12, 19, MaterialCode.Metal);
  paintRect(scene, 28, 5, 34, 19, MaterialCode.Metal);
  paintRect(scene, 6, 5, 14, 10, MaterialCode.Metal);
  paintRect(scene, 14, 5, 19, 10, MaterialCode.ContactMinus);
  paintRect(scene, 19, 5, 21, 10, MaterialCode.Insulator);
  paintRect(scene, 21, 5, 26, 10, MaterialCode.ContactPlus);
  paintRect(scene, 26, 5, 34, 10, MaterialCode.Metal);
  return scene;
}

export function closedBoxScene(w: number, h: number, seed: number): Scene {
  const scene = createScene(w, h, seed);
  paintRect(scene, 4, 4, w - 4, h - 4, MaterialCode.Metal);
  scene.fieldBoundary = 'conducting';
  return scene;
}
