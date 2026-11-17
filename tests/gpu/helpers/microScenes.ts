/**
 * @module tests/gpu/helpers/microScenes.ts — Minimal geometry-primitive `Scene` builders (`vacuumBox`, `dirichletBox`, `closedBox`, `uniformStrip`, `resistiveLoop`) for ADR-0021 Tier 1 first-principles GPU verification.
 * @scope Owns `vacuumBox`, `dirichletBox`, `closedBox`, `uniformStrip`, `resistiveLoop`, and `uniformStripCounter`.
 * @anti-scope Must never import lesson presets (`src/ui/experiments.ts`, `lessons/`) or solver modules (`src/sim/engine.ts`).
 * @invariants
 * - WHEN `vacuumBox(w, h, boundary, seed)` is called, THE microScenes helper module SHALL return an empty vacuum `Scene` of size `w x h` with `fieldBoundary = boundary` (default `'conducting'`).
 * - WHEN `dirichletBox(w, h, voltage, seed)` is called, THE microScenes helper module SHALL paint `ContactPlus` at `[1, 3) x [1, h - 1)` and `ContactMinus` at `[w - 3, w - 1) x [1, h - 1)` with `source = { voltage, on: true }` and `switchOpen = false`.
 * - WHEN `closedBox(w, h, seed)` is called, THE microScenes helper module SHALL paint `Metal` at `[4, w - 4) x [4, h - 4)` inside a conducting vacuum box with `source = { voltage: 0, on: false }`.
 * - WHEN `uniformStrip(L, H, V, seed)` is called, THE microScenes helper module SHALL return a `(L + 12) x (H + 8)` scene with `ContactMinus` at `[2, 6) x [4, H + 4)`, `Metal` at `[6, L + 6) x [4, H + 4)`, and `ContactPlus` at `[L + 6, L + 10) x [4, H + 4)`.
 * - WHEN `resistiveLoop(seed, voltage)` is called, THE microScenes helper module SHALL return a `40 x 24` absorbing scene whose Metal loop `[6, 34) x [5, 19)` carries a top resistor `[12, 28) x [16, 19)` and a `ContactMinus`/`ContactPlus` bottom gap `[14, 19) x [5, 10)` / `[21, 26) x [5, 10)` split by `Insulator`.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { CrossingCounter } from '../../../src/sim/diagnostics.js';
import {
  createScene,
  MaterialCode,
  paintRect,
  type Scene,
} from '../../../src/sim/scene.js';

export function vacuumBox(
  w: number,
  h: number,
  boundary: 'absorbing' | 'conducting' = 'conducting',
  seed = 1,
): Scene {
  const scene = createScene(w, h, seed);
  scene.fieldBoundary = boundary;
  return scene;
}

export function dirichletBox(
  w: number,
  h: number,
  voltage: number,
  seed = 1,
): Scene {
  const scene = createScene(w, h, seed);
  paintRect(scene, 1, 1, 3, h - 1, MaterialCode.ContactPlus);
  paintRect(scene, w - 3, 1, w - 1, h - 1, MaterialCode.ContactMinus);
  scene.source = { voltage, on: true };
  scene.switchOpen = false;
  return scene;
}

export function closedBox(w: number, h: number, seed = 1): Scene {
  const scene = createScene(w, h, seed);
  paintRect(scene, 4, 4, w - 4, h - 4, MaterialCode.Metal);
  scene.fieldBoundary = 'conducting';
  return scene;
}

export function uniformStrip(
  L: number,
  H: number,
  V: number,
  seed = 1,
): Scene {
  const scene = createScene(L + 12, H + 8, seed);
  paintRect(scene, 6, 4, L + 6, H + 4, MaterialCode.Metal);
  paintRect(scene, 2, 4, 6, H + 4, MaterialCode.ContactMinus);
  paintRect(scene, L + 6, 4, L + 10, H + 4, MaterialCode.ContactPlus);
  scene.source = { voltage: V, on: true };
  scene.switchOpen = false;
  return scene;
}

export function uniformStripCounter(L: number, H: number): CrossingCounter {
  return new CrossingCounter(6 + L / 2, 4, 6 + L / 2, 4 + H);
}

export function resistiveLoop(seed = 1, voltage = 6.0): Scene {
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
