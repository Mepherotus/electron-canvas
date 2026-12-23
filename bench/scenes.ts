// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module bench/scenes.ts — Deterministic benchmark scene builders for `bench/run.ts` (`createF5SpiralScene` and `createF7Scene`).
 * @scope Owns `createF5SpiralScene` and `createF7Scene`.
 * @anti-scope Must never step engines or evaluate pass criteria; builders only paint benchmark scenes and return measurement rectangles.
 * @invariants
 * - WHEN invoked with the same seed, THE bench/scenes module SHALL produce an identical `Scene` and metadata record.
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import {
  createScene,
  paintRect,
  MaterialCode,
  type Scene,
} from '../src/sim/scene.js';
import type { Rect } from '../src/sim/diagnostics.js';

/**
 * F5: Square spiral inductor scene.
 * 3 turns, width 2, spacing 2.
 * Switch next to battery; V = 2.
 */
export function createF5SpiralScene(seed = 1): {
  scene: Scene;
  switchRect: Rect;
  metalSitesCount: number;
  counterLine: [number, number, number, number];
} {
  const width = 60;
  const height = 60;
  const scene = createScene(width, height, seed);

  // Turn 1 (outermost):
  paintRect(scene, 10, 48, 50, 50, MaterialCode.Metal); // Top (40x2)
  paintRect(scene, 48, 10, 50, 48, MaterialCode.Metal); // Right (2x38)
  paintRect(scene, 14, 10, 48, 12, MaterialCode.Metal); // Bottom (34x2)
  paintRect(scene, 14, 12, 16, 46, MaterialCode.Metal); // Left (2x34)

  // Turn 2:
  paintRect(scene, 16, 44, 46, 46, MaterialCode.Metal); // Top (30x2)
  paintRect(scene, 44, 14, 46, 44, MaterialCode.Metal); // Right (2x30)
  paintRect(scene, 18, 14, 44, 16, MaterialCode.Metal); // Bottom (26x2)
  paintRect(scene, 18, 16, 20, 42, MaterialCode.Metal); // Left (2x26)

  // Turn 3:
  paintRect(scene, 20, 40, 42, 42, MaterialCode.Metal); // Top (22x2)
  paintRect(scene, 40, 18, 42, 40, MaterialCode.Metal); // Right (2x22)
  paintRect(scene, 22, 18, 40, 20, MaterialCode.Metal); // Bottom (18x2)
  paintRect(scene, 22, 20, 24, 38, MaterialCode.Metal); // Left (2x18)

  // Innermost terminal connects to ContactPlus:
  paintRect(scene, 24, 34, 30, 36, MaterialCode.Metal);
  paintRect(scene, 30, 32, 34, 36, MaterialCode.ContactPlus);

  // Lead from outer Turn 1:
  // Switch (2 sites long next to battery):
  paintRect(scene, 8, 48, 10, 50, MaterialCode.Switch);
  // ContactMinus:
  paintRect(scene, 4, 48, 8, 50, MaterialCode.ContactMinus);

  // Count metal sites
  let metalCount = 0;
  for (let idx = 0; idx < width * height; idx++) {
    if (scene.materials[idx] === MaterialCode.Metal) {
      metalCount++;
    }
  }

  const switchRect: Rect = { x0: 8, y0: 48, x1: 10, y1: 50 };
  const counterLine: [number, number, number, number] = [10.5, 50, 10.5, 48];

  return { scene, switchRect, metalSitesCount: metalCount, counterLine };
}

/**
 * F7: Silicon temperature scene.
 * 30x20 Silicon block surrounded by a 5-site vacuum margin (scene 40x30).
 */
export function createF7Scene(seed = 1): { scene: Scene; siliconRect: Rect } {
  const width = 40;
  const height = 30;
  const scene = createScene(width, height, seed);
  paintRect(scene, 5, 5, 35, 25, MaterialCode.Silicon);
  const siliconRect: Rect = { x0: 5, y0: 5, x1: 35, y1: 25 };
  return { scene, siliconRect };
}
