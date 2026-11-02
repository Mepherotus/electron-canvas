/**
 * @module feasibility/scenes.ts — Scene generators for feasibility cases F1 through F8.
 * @scope Owns `createF1Scene`, `createF2Scene`, `createF3Scene`, `createF4Scene`, `createF5SpiralScene`, `createF5HairpinScene`, `createF6Scene`, `createF7Scene`, and `createF8Scene`.
 * @anti-scope Must never step engines or evaluate pass criteria; generators only paint scenes and return measurement rectangles.
 * @invariants
 * - THE scenes module SHALL be deterministic: the same arguments and seed SHALL produce the same scene.
 */

import {
  createScene,
  paintRect,
  MaterialCode,
  type Scene,
} from '../src/sim/scene.js';
import type { Rect } from '../src/sim/diagnostics.js';

/**
 * F1 & F3: Ohmic width and energy through field scene.
 * Test segment 40 long with specified width W (e.g. 3 or 6).
 * Wide leads (width 10) connecting through a DC pump battery.
 */
export function createF1Scene(
  segmentWidth: number,
  seed = 1,
): {
  scene: Scene;
  testSegmentRect: Rect;
  counterLine: [number, number, number, number];
} {
  const width = 70;
  const height = 40;
  const scene = createScene(width, height, seed);

  // Top test segment: length 40, width segmentWidth, y in [25, 25 + segmentWidth)
  const segY0 = 25;
  const segY1 = segY0 + segmentWidth;
  paintRect(scene, 15, segY0, 55, segY1, MaterialCode.Metal);

  // Left lead (width 10): x in [5, 15), y in [5, 31)
  paintRect(scene, 5, 5, 15, 31, MaterialCode.Metal);

  // Right lead (width 10): x in [55, 65), y in [5, 31)
  paintRect(scene, 55, 5, 65, 31, MaterialCode.Metal);

  // Bottom lead (width 10): x in [5, 65), y in [5, 15)
  // Battery layout in bottom lead:
  // Metal lead left: [5, 25)
  paintRect(scene, 5, 5, 25, 15, MaterialCode.Metal);
  // ContactMinus: [25, 34)
  paintRect(scene, 25, 5, 34, 15, MaterialCode.ContactMinus);
  // Insulator barrier: [34, 36)
  paintRect(scene, 34, 5, 36, 15, MaterialCode.Insulator);
  // ContactPlus: [36, 45)
  paintRect(scene, 36, 5, 45, 15, MaterialCode.ContactPlus);
  // Metal lead right: [45, 65)
  paintRect(scene, 45, 5, 65, 15, MaterialCode.Metal);

  const testSegmentRect: Rect = {
    x0: 15,
    y0: segY0,
    x1: 55,
    y1: segY1,
  };

  // Vertical line at x=35 across test segment, left normal points in +x (electron drift direction)
  const counterLine: [number, number, number, number] = [35, segY1, 35, segY0];

  return { scene, testSegmentRect, counterLine };
}

/**
 * F2: Field before flow scene.
 * Loop with an 80-long straight run of width 4 along the top,
 * and a battery at the bottom.
 */
export function createF2Scene(seed = 1): {
  scene: Scene;
  runRect: Rect;
  farEndWindow: Rect;
  nearBatteryRect: Rect;
  counterLine: [number, number, number, number];
} {
  const width = 100;
  const height = 32;
  const scene = createScene(width, height, seed);

  // Top straight run: x in [10, 90), y in [22, 26) (length 80, width 4)
  paintRect(scene, 10, 22, 90, 26, MaterialCode.Metal);

  // Left lead: x in [6, 10), y in [6, 26) (width 4)
  paintRect(scene, 6, 6, 10, 26, MaterialCode.Metal);

  // Right lead: x in [90, 94), y in [6, 26) (width 4)
  paintRect(scene, 90, 6, 94, 26, MaterialCode.Metal);

  // Bottom lead with battery:
  paintRect(scene, 6, 6, 20, 10, MaterialCode.Metal);
  paintRect(scene, 20, 6, 26, 10, MaterialCode.ContactMinus);
  paintRect(scene, 26, 6, 28, 10, MaterialCode.Insulator);
  paintRect(scene, 28, 6, 34, 10, MaterialCode.ContactPlus);
  paintRect(scene, 34, 6, 94, 10, MaterialCode.Metal);

  const runRect: Rect = { x0: 10, y0: 22, x1: 90, y1: 26 };
  // Far end 4x4 window at the end of the 80-long run:
  const farEndWindow: Rect = { x0: 86, y0: 22, x1: 90, y1: 26 };
  // Near battery region:
  const nearBatteryRect: Rect = { x0: 6, y0: 6, x1: 22, y1: 14 };
  const counterLine: [number, number, number, number] = [88, 26, 88, 22];

  return { scene, runRect, farEndWindow, nearBatteryRect, counterLine };
}

/**
 * F3: Uses F1 narrow scene (segmentWidth 3).
 */
export function createF3Scene(seed = 1) {
  return createF1Scene(3, seed);
}

/**
 * F4: Capacitor scene.
 * Two plates: length 20, thickness 2, gap 3.
 * Vacuum gap vs Insulator dielectric gap.
 */
export function createF4Scene(
  hasDielectric: boolean,
  seed = 1,
): {
  scene: Scene;
  plusPlateRect: Rect;
  minusPlateRect: Rect;
  counterLine: [number, number, number, number];
} {
  const width = 60;
  const height = 36;
  const scene = createScene(width, height, seed);

  // Plates: x in [20, 40)
  // Top plate (+ plate): y in [21, 23) (thickness 2)
  paintRect(scene, 20, 21, 40, 23, MaterialCode.Metal);

  // Gap: y in [18, 21) (gap 3)
  if (hasDielectric) {
    paintRect(scene, 20, 18, 40, 21, MaterialCode.Insulator);
  }

  // Bottom plate (- plate): y in [16, 18) (thickness 2)
  paintRect(scene, 20, 16, 40, 18, MaterialCode.Metal);

  // Battery at bottom: y in [6, 10)
  paintRect(scene, 16, 6, 22, 10, MaterialCode.ContactMinus);
  paintRect(scene, 22, 6, 24, 10, MaterialCode.Insulator);
  paintRect(scene, 24, 6, 30, 10, MaterialCode.ContactPlus);

  // Lead to bottom plate (- plate):
  paintRect(scene, 10, 6, 16, 10, MaterialCode.Metal);
  paintRect(scene, 10, 10, 14, 18, MaterialCode.Metal);
  paintRect(scene, 14, 16, 20, 18, MaterialCode.Metal);

  // Lead to top plate (+ plate):
  paintRect(scene, 30, 6, 46, 10, MaterialCode.Metal);
  paintRect(scene, 42, 10, 46, 23, MaterialCode.Metal);
  paintRect(scene, 40, 21, 42, 23, MaterialCode.Metal);

  const plusPlateRect: Rect = { x0: 20, y0: 21, x1: 40, y1: 23 };
  const minusPlateRect: Rect = { x0: 20, y0: 16, x1: 40, y1: 18 };
  // Crossing line on lead entering + plate:
  const counterLine: [number, number, number, number] = [41, 23, 41, 21];

  return { scene, plusPlateRect, minusPlateRect, counterLine };
}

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
 * F5: Bifilar hairpin inductor scene of equal metal length.
 * Anti-parallel straight wire pairs where out-of-plane B-fields cancel.
 */
export function createF5HairpinScene(
  targetMetalSites: number,
  seed = 1,
): {
  scene: Scene;
  switchRect: Rect;
  metalSitesCount: number;
  counterLine: [number, number, number, number];
} {
  const width = 60;
  const height = 60;
  const scene = createScene(width, height, seed);

  // Battery and switch at top left:
  paintRect(scene, 4, 48, 8, 50, MaterialCode.ContactMinus);
  paintRect(scene, 8, 48, 10, 50, MaterialCode.Switch);

  // Serpentine / hairpin runs of width 2:
  // Each back-and-forth pair cancels B:
  let sitesRemaining = targetMetalSites;
  let curY = 48;
  let goingRight = true;
  let endX0 = 10;
  let endX1 = 10;
  let endY = 48;
  let finalGoingRight = true;

  while (sitesRemaining > 0 && curY >= 8) {
    const runSites = Math.min(sitesRemaining, 80);
    const runLen = Math.floor(runSites / 2);
    if (runLen <= 0) break;

    const x0 = goingRight ? 10 : 50 - runLen;
    const x1 = goingRight ? 10 + runLen : 50;

    paintRect(scene, x0, curY, x1, curY + 2, MaterialCode.Metal);
    sitesRemaining -= (x1 - x0) * 2;

    endX0 = x0;
    endX1 = x1;
    endY = curY;
    finalGoingRight = goingRight;

    if (sitesRemaining >= 2) {
      // 1-row vertical bridge at turn (leaves 1 site gap between parallel runs)
      const turnX = goingRight ? x1 - 2 : x0;
      paintRect(scene, turnX, curY - 1, turnX + 2, curY, MaterialCode.Metal);
      sitesRemaining -= 2;
      curY -= 3;
      goingRight = !goingRight;
    } else {
      break;
    }
  }

  // End terminal: ContactPlus placed directly at the terminal end of the metal run
  if (finalGoingRight && endY === curY) {
    // Wire ended at endX1, moving right:
    paintRect(scene, endX1, curY, Math.min(width, endX1 + 4), curY + 2, MaterialCode.ContactPlus);
  } else if (!finalGoingRight && endY === curY) {
    // Wire ended at endX0, moving left:
    paintRect(scene, Math.max(0, endX0 - 4), curY, endX0, curY + 2, MaterialCode.ContactPlus);
  } else {
    // Wire ended vertically at turn
    paintRect(scene, endX0, Math.max(0, endY - 2), endX1, endY, MaterialCode.ContactPlus);
  }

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
 * F6: Resistance vs temperature scene.
 * Test segment 40 long, width 4; leads width 10.
 */
export function createF6Scene(seed = 1) {
  return createF1Scene(4, seed);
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

/**
 * F8: Vacancy drift scene.
 * 60x10 Silicon strip surrounded by a 3-site vacuum margin (scene 66x16)
 * with 4 Acceptors centered at {32, 7, 34, 9}.
 */
export function createF8Scene(seed = 1): {
  scene: Scene;
  acceptorRect: Rect;
} {
  const width = 66;
  const height = 16;
  const scene = createScene(width, height, seed);
  paintRect(scene, 3, 3, 63, 13, MaterialCode.Silicon);
  paintRect(scene, 32, 7, 34, 9, MaterialCode.Acceptor);
  const acceptorRect: Rect = { x0: 32, y0: 7, x1: 34, y1: 9 };
  return { scene, acceptorRect };
}
