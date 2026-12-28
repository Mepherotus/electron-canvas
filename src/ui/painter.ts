// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/painter.ts — Grid-paint brush engine, Bresenham stroke interpolation, CAD box/wire/loop/stamp rasterization, material/doping placement, and interactive switch/electrode hit-testing.
 * @scope
 * - `BrushTool`, `BrushId`, `PaintMode`, `StampId`, `PaintOptions`, `BrushFootprint`, `StampCell`, the brush lists (`STAGE1_BRUSHES`, `ALL_BRUSHES`, `ALL_STAMP_IDS`), `brushToMaterial`, `computeBrushFootprint`, and `BRUSH_OVERLAY_STYLES` for material and component placement.
 * - `applyBrushAtSite`, `paintCell`, `paintStroke`, `paintBox`, `computeManhattanWireCells`, `paintWire`, `computeHollowCoilCells`, `paintLoop`, `computeStampCells`, and `paintStamp` (rasterization across `Scene.materials` cells, returning a `boolean` `changed` flag).
 * - `hitTestSwitch` and `hitTestElectrode` for interactive circuit switch and electrode selection on the simulation grid.
 * - Re-exports `UndoRedoStack` from `./history.js`.
 * @anti-scope
 * - Must never execute physics time-stepping or GPU command encoding directly; mutations return `boolean` `changed` so the host session (`SimulationSession`) can rebuild topology and synchronize GPU buffers.
 * - Must never mutate particle or bond arrays directly inside `painter.ts`; particle/bond reconciliation is delegated to the host session after `Scene.materials` updates.
 * @invariants
 * - THE painter module SHALL interpolate pointer drag paths using Bresenham line rasterization (`paintStroke`) so fast pointer strokes leave no unpainted gaps between sampled frames.
 * - WHEN a cell's material or doping is modified by a brush stroke, box, wire, loop, or stamp, THE painter module SHALL return `true` (`changed`) so the caller can rebuild bond/electrode topology and re-equilibrate electrostatics.
 * - WHEN `donor` or `acceptor` is painted with `dopantStride > 1` across `paintStroke`, `paintBox`, `paintWire`, `paintLoop`, or `paintStamp` (except the fixed-geometry `mosfet` stamp, which places dense N+ Donor wells and 8 fixed-offset P-Well Acceptor ions regardless of `dopantStride`), THE painter module SHALL place the dopant on `(x % stride === 0 && y % stride === 0)` and fill non-dopant parity sites with host `MaterialCode.Silicon`.
 * - WHEN `paintLoop` or the `hollow-coil` stamp is applied, THE painter module SHALL force the interior core cells to `MaterialCode.Vacuum` so magnetic flux `Bz` can build without conductor or terminal interference.
 * - WHEN the `mosfet` stamp is applied, THE painter module SHALL paint the locked `26x13` `G0_planar_8ion` device core (dense N+ Donor wells, 8 fixed-offset P-Well Acceptor ions, `2`-cell surface `Silicon` channel, `2`-cell `Insulator` gate oxide, and isolated `psu` Gate) and clear every non-material cell inside the `26x13` stamp footprint to `MaterialCode.Vacuum`.
 * - WHEN `hitTestSwitch` or `hitTestElectrode` is queried THE painter module SHALL discover contiguous 4-connected switch or electrode islands around the target grid cell; WHEN `hitTestElectrode(scene, i, j, electrodeIdOfSite)` receives a valid cached site map matching `scene.width * scene.height`, THE painter module SHALL index it directly without calling `discoverElectrodes(scene)`.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import {
  MaterialCode,
  siteMaterial,
  type Scene,
} from '../sim/scene.js';
import { discoverElectrodes } from '../sim/psu.js';
import { UndoRedoStack } from './history.js';

export { UndoRedoStack };

export type PaintMode = 'pen' | 'box' | 'wire' | 'loop' | 'stamp';

export type StampId =
  | 'pn-diode'
  | 'capacitor'
  | 'hollow-coil'
  | 'mosfet'
  | 'npn-bjt'
  | 'jfet';

export const ALL_STAMP_IDS: readonly StampId[] = [
  'pn-diode',
  'capacitor',
  'hollow-coil',
  'mosfet',
  'npn-bjt',
  'jfet',
];

export type BrushTool =
  | 'metal'
  | 'insulator'
  | 'contactPlus'
  | 'contactMinus'
  | 'switch'
  | 'eraser'
  | 'silicon'
  | 'donor'
  | 'acceptor'
  | 'psu';

export type BrushId = BrushTool;

export const STAGE1_BRUSHES: readonly BrushTool[] = [
  'metal',
  'insulator',
  'contactPlus',
  'contactMinus',
  'switch',
  'eraser',
  'psu',
];

export const ALL_BRUSHES: readonly BrushId[] = [
  'metal',
  'silicon',
  'donor',
  'acceptor',
  'insulator',
  'contactPlus',
  'contactMinus',
  'switch',
  'eraser',
  'psu',
];

/**
 * Maps a brush tool name to its underlying simulation MaterialCode.
 * 'eraser' maps to MaterialCode.Vacuum.
 */
export function brushToMaterial(brush: BrushTool): MaterialCode {
  switch (brush) {
    case 'metal':
      return MaterialCode.Metal;
    case 'insulator':
      return MaterialCode.Insulator;
    case 'contactPlus':
      return MaterialCode.ContactPlus;
    case 'contactMinus':
      return MaterialCode.ContactMinus;
    case 'switch':
      return MaterialCode.Switch;
    case 'eraser':
      return MaterialCode.Vacuum;
    case 'silicon':
      return MaterialCode.Silicon;
    case 'donor':
      return MaterialCode.Donor;
    case 'acceptor':
      return MaterialCode.Acceptor;
    case 'psu':
      return MaterialCode.Contact;
  }
}

export interface BrushFootprint {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  clippedX0: number;
  clippedY0: number;
  clippedX1: number;
  clippedY1: number;
}

export function computeBrushFootprint(
  i: number,
  j: number,
  brushSize: number = 2,
  sceneWidth?: number,
  sceneHeight?: number,
): BrushFootprint {
  const size = Math.max(1, Math.min(8, Math.round(brushSize)));
  const half = Math.floor((size - 1) / 2);
  const ci = Math.round(i);
  const cj = Math.round(j);
  const x0 = ci - half;
  const x1 = x0 + size;
  const y0 = cj - half;
  const y1 = y0 + size;

  const clippedX0 = sceneWidth !== undefined ? Math.max(0, Math.min(sceneWidth, x0)) : x0;
  const clippedX1 = sceneWidth !== undefined ? Math.max(0, Math.min(sceneWidth, x1)) : x1;
  const clippedY0 = sceneHeight !== undefined ? Math.max(0, Math.min(sceneHeight, y0)) : y0;
  const clippedY1 = sceneHeight !== undefined ? Math.max(0, Math.min(sceneHeight, y1)) : y1;

  return {
    x0,
    y0,
    x1,
    y1,
    clippedX0,
    clippedY0,
    clippedX1,
    clippedY1,
  };
}

export const BRUSH_OVERLAY_STYLES: Record<BrushTool, { fill: string; stroke: string; label: string }> = {
  metal: { fill: 'rgba(148, 163, 184, 0.25)', stroke: '#94a3b8', label: 'Metal' },
  insulator: { fill: 'rgba(71, 85, 105, 0.25)', stroke: '#64748b', label: 'Insulator' },
  contactPlus: { fill: 'rgba(239, 68, 68, 0.25)', stroke: '#ef4444', label: '+ Contact' },
  contactMinus: { fill: 'rgba(59, 130, 246, 0.25)', stroke: '#3b82f6', label: '- Contact' },
  switch: { fill: 'rgba(245, 158, 11, 0.25)', stroke: '#f59e0b', label: 'Switch' },
  eraser: { fill: 'rgba(239, 68, 68, 0.15)', stroke: '#f87171', label: 'Eraser' },
  silicon: { fill: 'rgba(99, 102, 241, 0.25)', stroke: '#6366f1', label: 'Silicon' },
  donor: { fill: 'rgba(14, 165, 233, 0.25)', stroke: '#0ea5e9', label: 'N-Dopant' },
  acceptor: { fill: 'rgba(244, 63, 94, 0.25)', stroke: '#f43f5e', label: 'P-Dopant' },
  psu: { fill: 'rgba(234, 179, 8, 0.25)', stroke: '#eab308', label: 'PSU Electrode' },
};

export const BRUSH_OVERLAY_COLORS = BRUSH_OVERLAY_STYLES;

export interface PaintOptions {
  dopantStride?: 1 | 2 | 3;
  autoInsulate?: boolean;
}

/**
 * Applies a brush centered at lattice site (i, j).
 * brushSize defaults to 2 sites (clamped to 1..8):
 * centered as x0 = i - Math.floor((size - 1) / 2), x1 = x0 + size,
 *             y0 = j - Math.floor((size - 1) / 2), y1 = y0 + size.
 *
 * Clips safely to scene boundaries [0, width) x [0, height) without throwing.
 * Returns true if at least one site in scene.materials actually changed value.
 */
export function applyBrushAtSite(
  scene: Scene,
  i: number,
  j: number,
  brush: BrushTool,
  brushSize: number = 2,
  options?: PaintOptions,
): boolean {
  const fp = computeBrushFootprint(i, j, brushSize, scene.width, scene.height);
  const targetMat = brushToMaterial(brush);
  let changed = false;

  const isDopant = brush === 'donor' || brush === 'acceptor';
  const stride = options?.dopantStride ?? 1;

  for (let y = fp.clippedY0; y < fp.clippedY1; y++) {
    const rowOffset = y * scene.width;
    for (let x = fp.clippedX0; x < fp.clippedX1; x++) {
      const idx = rowOffset + x;
      const currentMat = scene.materials[idx];

      if (isDopant && stride > 1) {
        if ((x % stride === 0) && (y % stride === 0)) {
          if (currentMat !== targetMat) {
            scene.materials[idx] = targetMat;
            changed = true;
          }
        } else {
          if (
            currentMat === MaterialCode.Vacuum ||
            currentMat === MaterialCode.Silicon ||
            currentMat === MaterialCode.Donor ||
            currentMat === MaterialCode.Acceptor
          ) {
            if (currentMat !== MaterialCode.Silicon) {
              scene.materials[idx] = MaterialCode.Silicon;
              changed = true;
            }
          }
        }
      } else {
        if (currentMat !== targetMat) {
          scene.materials[idx] = targetMat;
          changed = true;
        }
      }
    }
  }

  if (options?.autoInsulate && brush === 'metal') {
    const ringX0 = Math.max(0, fp.x0 - 1);
    const ringX1 = Math.min(scene.width, fp.x1 + 1);
    const ringY0 = Math.max(0, fp.y0 - 1);
    const ringY1 = Math.min(scene.height, fp.y1 + 1);

    for (let y = ringY0; y < ringY1; y++) {
      const rowOffset = y * scene.width;
      for (let x = ringX0; x < ringX1; x++) {
        const idx = rowOffset + x;
        if (scene.materials[idx] === MaterialCode.Vacuum) {
          scene.materials[idx] = MaterialCode.Insulator;
          changed = true;
        }
      }
    }
  }

  return changed;
}

/**
 * Convenience alias for applying a brush cell at (i, j).
 * Default brushSize is 1.
 */
export function paintCell(
  scene: Scene,
  i: number,
  j: number,
  brush: BrushTool,
  brushSize: number = 1,
  options?: PaintOptions,
): boolean {
  return applyBrushAtSite(scene, i, j, brush, brushSize, options);
}

/**
 * Walks a 2D Bresenham integer line from (round(i0), round(j0)) to (round(i1), round(j1))
 * and calls applyBrushAtSite at every step so fast pointer movement never leaves gaps.
 *
 * Clips safely to scene boundaries without throwing.
 * Returns true if at least one site in scene.materials actually changed value.
 */
export function paintStroke(
  scene: Scene,
  i0: number,
  j0: number,
  i1: number,
  j1: number,
  brush: BrushTool,
  brushSize: number = 2,
  options?: PaintOptions,
): boolean {
  let x0 = Math.round(i0);
  let y0 = Math.round(j0);
  const x1 = Math.round(i1);
  const y1 = Math.round(j1);

  const dx = Math.abs(x1 - x0);
  const sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0);
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;

  let changed = false;

  while (true) {
    if (applyBrushAtSite(scene, x0, y0, brush, brushSize, options)) {
      changed = true;
    }
    if (x0 === x1 && y0 === y1) {
      break;
    }
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }

  return changed;
}

/**
 * Paints a filled rectangular bounding box from (i0, j0) to (i1, j1) inclusive.
 * Handles inverted coordinate drags (i1 < i0 or j1 < j0).
 * Supports dopant stride and perimeter auto-insulate wrapping for metal.
 * Safely clips coordinates to scene boundaries [0, width - 1] x [0, height - 1] without throwing.
 * Returns true if at least one site in scene.materials actually changed value.
 */
export function paintBox(
  scene: Scene,
  i0: number,
  j0: number,
  i1: number,
  j1: number,
  brush: BrushTool,
  options?: PaintOptions,
): boolean {
  if (scene.width <= 0 || scene.height <= 0) {
    return false;
  }

  const rawMinX = Math.min(Math.round(i0), Math.round(i1));
  const rawMaxX = Math.max(Math.round(i0), Math.round(i1));
  const rawMinY = Math.min(Math.round(j0), Math.round(j1));
  const rawMaxY = Math.max(Math.round(j0), Math.round(j1));

  // If the bounding box is completely out of scene bounds, nothing to paint
  if (rawMaxX < 0 || rawMinX >= scene.width || rawMaxY < 0 || rawMinY >= scene.height) {
    return false;
  }

  const minX = Math.max(0, Math.min(scene.width - 1, rawMinX));
  const maxX = Math.max(0, Math.min(scene.width - 1, rawMaxX));
  const minY = Math.max(0, Math.min(scene.height - 1, rawMinY));
  const maxY = Math.max(0, Math.min(scene.height - 1, rawMaxY));
  let changed = false;

  // 1. Fill rectangle interior with brush tool and dopant stride (without per-cell autoInsulate)
  const baseOptions: PaintOptions = {
    dopantStride: options?.dopantStride ?? 1,
    autoInsulate: false,
  };
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (applyBrushAtSite(scene, x, y, brush, 1, baseOptions)) {
        changed = true;
      }
    }
  }

  // 2. If autoInsulate enabled for metal, insulate the outer perimeter ring of the bounding box
  if (options?.autoInsulate && brush === 'metal') {
    const ringX0 = Math.max(0, minX - 1);
    const ringX1 = Math.min(scene.width - 1, maxX + 1);
    const ringY0 = Math.max(0, minY - 1);
    const ringY1 = Math.min(scene.height - 1, maxY + 1);

    for (let y = ringY0; y <= ringY1; y++) {
      const rowOffset = y * scene.width;
      for (let x = ringX0; x <= ringX1; x++) {
        // Only insulate outer perimeter boundary cells that are Vacuum
        if (x < minX || x > maxX || y < minY || y > maxY) {
          const idx = rowOffset + x;
          if (scene.materials[idx] === MaterialCode.Vacuum) {
            scene.materials[idx] = MaterialCode.Insulator;
            changed = true;
          }
        }
      }
    }
  }

  return changed;
}

/**
 * Computes the discrete lattice cells along a Manhattan L-wire from `(x0, y0)` to `(x1, y1)`
 * with cross-section `width` (`1..8` sites) and elbow orientation `elbowFirst` (`'x'` or `'y'`).
 */
export function computeManhattanWireCells(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number = 2,
  elbowFirst: 'x' | 'y' = 'x',
): Array<{ i: number; j: number }> {
  const i0 = Math.round(x0);
  const j0 = Math.round(y0);
  const i1 = Math.round(x1);
  const j1 = Math.round(y1);
  const w = Math.max(1, Math.min(8, Math.round(width)));
  const half = Math.floor((w - 1) / 2);

  const cells: Array<{ i: number; j: number }> = [];
  const seen = new Set<string>();
  const add = (i: number, j: number): void => {
    const key = `${i},${j}`;
    if (!seen.has(key)) {
      seen.add(key);
      cells.push({ i, j });
    }
  };

  const addHSeg = (xa: number, xb: number, y: number): void => {
    const lo = Math.min(xa, xb) - half;
    const hi = Math.max(xa, xb) - half + w - 1;
    for (let x = lo; x <= hi; x++) {
      for (let yy = y - half; yy < y - half + w; yy++) {
        add(x, yy);
      }
    }
  };

  const addVSeg = (x: number, ya: number, yb: number): void => {
    const lo = Math.min(ya, yb) - half;
    const hi = Math.max(ya, yb) - half + w - 1;
    for (let y = lo; y <= hi; y++) {
      for (let xx = x - half; xx < x - half + w; xx++) {
        add(xx, y);
      }
    }
  };

  if (elbowFirst === 'x') {
    addHSeg(i0, i1, j0);
    addVSeg(i1, j0, j1);
  } else {
    addVSeg(i0, j0, j1);
    addHSeg(i0, i1, j1);
  }

  return cells;
}

/**
 * Paints a Manhattan L-wire from `(x0, y0)` to `(x1, y1)` with cross-section `width`.
 * Supports `dopantStride` (filling non-dopant parity sites with host `MaterialCode.Silicon`)
 * and `autoInsulate` perimeter cladding for `metal`.
 */
export function paintWire(
  scene: Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  brush: BrushTool,
  width: number = 2,
  elbowFirst: 'x' | 'y' = 'x',
  options?: PaintOptions,
): boolean {
  if (scene.width <= 0 || scene.height <= 0) {
    return false;
  }

  const cells = computeManhattanWireCells(x0, y0, x1, y1, width, elbowFirst);
  const baseOptions: PaintOptions = {
    dopantStride: options?.dopantStride ?? 1,
    autoInsulate: false,
  };
  let changed = false;

  for (const c of cells) {
    if (c.i >= 0 && c.i < scene.width && c.j >= 0 && c.j < scene.height) {
      if (applyBrushAtSite(scene, c.i, c.j, brush, 1, baseOptions)) {
        changed = true;
      }
    }
  }

  if (options?.autoInsulate && brush === 'metal') {
    const wireSet = new Set<string>(cells.map((c) => `${c.i},${c.j}`));
    for (const c of cells) {
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const ni = c.i + di;
          const nj = c.j + dj;
          if (
            ni >= 0 &&
            ni < scene.width &&
            nj >= 0 &&
            nj < scene.height &&
            !wireSet.has(`${ni},${nj}`)
          ) {
            const idx = nj * scene.width + ni;
            if (scene.materials[idx] === MaterialCode.Vacuum) {
              scene.materials[idx] = MaterialCode.Insulator;
              changed = true;
            }
          }
        }
      }
    }
  }

  return changed;
}

/**
 * Computes the outer conductor `ring` and hollow `core` cells for an inductor loop
 * spanning `(x0, y0)` to `(x1, y1)` with ring thickness `ringWidth`.
 */
export function computeHollowCoilCells(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ringWidth: number = 2,
): { ring: Array<{ i: number; j: number }>; core: Array<{ i: number; j: number }> } {
  const minX = Math.min(Math.round(x0), Math.round(x1));
  const maxX = Math.max(Math.round(x0), Math.round(x1));
  const minY = Math.min(Math.round(y0), Math.round(y1));
  const maxY = Math.max(Math.round(y0), Math.round(y1));
  const rw = Math.max(1, Math.min(8, Math.round(ringWidth)));

  const ring: Array<{ i: number; j: number }> = [];
  const core: Array<{ i: number; j: number }> = [];

  for (let j = minY; j <= maxY; j++) {
    for (let i = minX; i <= maxX; i++) {
      const inCore =
        i >= minX + rw && i <= maxX - rw && j >= minY + rw && j <= maxY - rw;
      if (inCore) {
        core.push({ i, j });
      } else {
        ring.push({ i, j });
      }
    }
  }

  return { ring, core };
}

/**
 * Paints a hollow-core coil/loop from `(x0, y0)` to `(x1, y1)` with ring thickness `ringWidth`.
 * Forces interior `core` cells to `MaterialCode.Vacuum` so magnetic flux `Bz` can build freely.
 */
export function paintLoop(
  scene: Scene,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  brush: BrushTool = 'metal',
  ringWidth: number = 2,
  options?: PaintOptions,
): boolean {
  if (scene.width <= 0 || scene.height <= 0) {
    return false;
  }

  const { ring, core } = computeHollowCoilCells(x0, y0, x1, y1, ringWidth);
  const baseOptions: PaintOptions = {
    dopantStride: options?.dopantStride ?? 1,
    autoInsulate: false,
  };
  let changed = false;

  for (const c of ring) {
    if (c.i >= 0 && c.i < scene.width && c.j >= 0 && c.j < scene.height) {
      if (applyBrushAtSite(scene, c.i, c.j, brush, 1, baseOptions)) {
        changed = true;
      }
    }
  }

  for (const c of core) {
    if (c.i >= 0 && c.i < scene.width && c.j >= 0 && c.j < scene.height) {
      const idx = c.j * scene.width + c.i;
      if (scene.materials[idx] !== MaterialCode.Vacuum) {
        scene.materials[idx] = MaterialCode.Vacuum;
        changed = true;
      }
    }
  }

  if (options?.autoInsulate && brush === 'metal') {
    const minX = Math.min(Math.round(x0), Math.round(x1));
    const maxX = Math.max(Math.round(x0), Math.round(x1));
    const minY = Math.min(Math.round(y0), Math.round(y1));
    const maxY = Math.max(Math.round(y0), Math.round(y1));
    const ringX0 = Math.max(0, minX - 1);
    const ringX1 = Math.min(scene.width - 1, maxX + 1);
    const ringY0 = Math.max(0, minY - 1);
    const ringY1 = Math.min(scene.height - 1, maxY + 1);

    for (let y = ringY0; y <= ringY1; y++) {
      const rowOffset = y * scene.width;
      for (let x = ringX0; x <= ringX1; x++) {
        if (x < minX || x > maxX || y < minY || y > maxY) {
          const idx = rowOffset + x;
          if (scene.materials[idx] === MaterialCode.Vacuum) {
            scene.materials[idx] = MaterialCode.Insulator;
            changed = true;
          }
        }
      }
    }
  }

  return changed;
}

export interface StampCell {
  i: number;
  j: number;
  brush: BrushTool;
  mat: MaterialCode;
}

function resolveDopantCell(
  x: number,
  y: number,
  dopantBrush: 'donor' | 'acceptor',
  stride: 1 | 2 | 3,
): { brush: BrushTool; mat: MaterialCode } {
  const isParity =
    stride <= 1 ||
    (((x % stride) + stride) % stride === 0 && ((y % stride) + stride) % stride === 0);
  if (isParity) {
    return {
      brush: dopantBrush,
      mat: dopantBrush === 'donor' ? MaterialCode.Donor : MaterialCode.Acceptor,
    };
  }
  return {
    brush: 'silicon',
    mat: MaterialCode.Silicon,
  };
}

/**
 * Computes the cell list for one of the 6 component stamp prefabs centered at `(i, j)`.
 * Automatically fills host `Silicon` on non-dopant parity sites when `stride > 1`
 * (except the fixed-geometry `mosfet` stamp, which places dense N+ Donor wells and 8
 * fixed-offset P-Well Acceptor ions regardless of `dopantStride`), and clears every
 * non-material cell of the `26x13` `G0_planar_8ion` `mosfet` stamp to `Vacuum`.
 */
export function computeStampCells(
  stampId: StampId,
  i: number,
  j: number,
  stride: 1 | 2 | 3 = 2,
): StampCell[] {
  const ci = Math.round(i);
  const cj = Math.round(j);
  const cells: StampCell[] = [];
  const pushCell = (x: number, y: number, brush: BrushTool): void => {
    cells.push({ i: x, j: y, brush, mat: brushToMaterial(brush) });
  };
  const pushDoped = (x: number, y: number, dopantBrush: 'donor' | 'acceptor'): void => {
    const resolved = resolveDopantCell(x, y, dopantBrush, stride);
    cells.push({ i: x, j: y, brush: resolved.brush, mat: resolved.mat });
  };

  if (stampId === 'pn-diode') {
    const w = 16;
    const h = 8;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        if (dx < 2 || dx >= w - 2) {
          pushCell(x, y, 'metal');
        } else if (dx < Math.floor(w / 2)) {
          pushDoped(x, y, 'acceptor');
        } else {
          pushDoped(x, y, 'donor');
        }
      }
    }
  } else if (stampId === 'capacitor') {
    const w = 14;
    const h = 10;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        if ((dx < 2 || dx >= w - 2) && dy >= 3 && dy <= 6) {
          pushCell(x, y, 'metal');
        } else if ((dx >= 2 && dx <= 4) || (dx >= 9 && dx <= 11)) {
          pushCell(x, y, 'metal');
        } else if (dx >= 5 && dx <= 8) {
          pushCell(x, y, 'insulator');
        }
      }
    }
  } else if (stampId === 'hollow-coil') {
    const w = 16;
    const h = 12;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    const { ring, core } = computeHollowCoilCells(i0, j0, i0 + w - 1, j0 + h - 1, 2);
    for (const c of ring) {
      pushCell(c.i, c.j, 'metal');
    }
    for (const c of core) {
      pushCell(c.i, c.j, 'eraser');
    }
  } else if (stampId === 'mosfet') {
    const w = 26;
    const h = 13;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        if ((dx < 2 && dy < 8) || (dx >= 2 && dx < 13 && dy < 2)) {
          pushCell(x, y, 'metal');
        } else if (dy >= 2 && dy < 4 && ((dx >= 2 && dx < 8) || (dx >= 18 && dx < 24))) {
          pushCell(x, y, 'eraser');
        } else if (dy >= 2 && dy < 6 && dx >= 8 && dx < 18) {
          const isPWellIon =
            (dy === 2 || dy === 4) &&
            (dx === 9 || dx === 12 || dx === 15 || dx === 17);
          pushCell(x, y, isPWellIon ? 'acceptor' : 'silicon');
        } else if (dy >= 4 && dy < 8 && ((dx >= 2 && dx < 8) || (dx >= 18 && dx < 24))) {
          pushCell(x, y, 'donor');
        } else if (dy >= 6 && dy < 8 && dx >= 8 && dx < 18) {
          pushCell(x, y, 'silicon');
        } else if (dy >= 4 && dy < 8 && dx >= 24) {
          pushCell(x, y, 'metal');
        } else if (dy >= 8 && dy < 10 && dx >= 6 && dx < 20) {
          pushCell(x, y, 'insulator');
        } else if (dy >= 10 && dx >= 7 && dx < 19) {
          pushCell(x, y, 'psu');
        } else {
          pushCell(x, y, 'eraser');
        }
      }
    }
  } else if (stampId === 'npn-bjt') {
    const w = 18;
    const h = 10;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        if (dy <= 6) {
          if (dx < 2 || dx >= 16) {
            pushCell(x, y, 'metal');
          } else if (dx >= 2 && dx <= 6) {
            pushDoped(x, y, 'donor');
          } else if (dx >= 7 && dx <= 10) {
            pushDoped(x, y, 'acceptor');
          } else {
            pushDoped(x, y, 'donor');
          }
        } else if (dy >= 7 && dy <= 9 && dx >= 8 && dx <= 9) {
          pushCell(x, y, 'metal');
        }
      }
    }
  } else if (stampId === 'jfet') {
    const w = 18;
    const h = 12;
    const i0 = ci - Math.floor(w / 2);
    const j0 = cj - Math.floor(h / 2);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        if (dy >= 2 && dy <= 9) {
          if ((dx < 2 || dx > 15) && dy >= 4 && dy <= 7) {
            pushCell(x, y, 'metal');
          } else if (dx >= 6 && dx <= 11 && (dy <= 3 || dy >= 8)) {
            pushDoped(x, y, 'acceptor');
          } else if (dx >= 2 && dx <= 15 && dy >= 4 && dy <= 7) {
            pushDoped(x, y, 'donor');
          }
        } else if (dx >= 7 && dx <= 10 && (dy <= 1 || dy >= 10)) {
          pushCell(x, y, 'psu');
        }
      }
    }
  }

  return cells;
}

/**
 * Stamps a prefab device centered at `(i, j)` onto `scene`.
 */
export function paintStamp(
  scene: Scene,
  i: number,
  j: number,
  stampId: StampId,
  options?: PaintOptions,
): boolean {
  if (scene.width <= 0 || scene.height <= 0) {
    return false;
  }

  const stride = options?.dopantStride ?? 2;
  const cells = computeStampCells(stampId, i, j, stride);
  let changed = false;

  for (const c of cells) {
    if (c.i >= 0 && c.i < scene.width && c.j >= 0 && c.j < scene.height) {
      const idx = c.j * scene.width + c.i;
      if (scene.materials[idx] !== c.mat) {
        scene.materials[idx] = c.mat;
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * Returns true if site (i, j) or any of its 4-connected neighbors within radius 1 is MaterialCode.Switch.
 * Checks (i, j), (i+1, j), (i-1, j), (i, j+1), and (i, j-1) safely without throwing on out-of-bounds.
 */
export function hitTestSwitch(scene: Scene, i: number, j: number): boolean {
  const ci = Math.round(i);
  const cj = Math.round(j);
  const candidates: readonly [number, number][] = [
    [ci, cj],
    [ci + 1, cj],
    [ci - 1, cj],
    [ci, cj + 1],
    [ci, cj - 1],
  ];

  for (const [x, y] of candidates) {
    if (siteMaterial(scene, x, y) === MaterialCode.Switch) {
      return true;
    }
  }

  return false;
}

const ELECTRODE_HIT_OFFSETS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Returns the 1-based contiguous electrode ID (1..K) if (round(i), round(j)) or a 4-neighbor
 * is a PSU electrode cell (ContactPlus or ContactMinus), or 0 if none.
 * When a cached `electrodeIdOfSite` map matches the scene grid size, indexes it directly
 * without calling `discoverElectrodes(scene)`.
 */
export function hitTestElectrode(
  scene: Scene,
  i: number,
  j: number,
  electrodeIdOfSite?: Int32Array,
): number {
  const ci = Math.round(i);
  const cj = Math.round(j);
  const width = scene.width;
  const height = scene.height;

  if (electrodeIdOfSite && electrodeIdOfSite.length === width * height) {
    for (let k = 0; k < ELECTRODE_HIT_OFFSETS.length; k++) {
      const off = ELECTRODE_HIT_OFFSETS[k];
      const x = ci + off[0];
      const y = cj + off[1];
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const id = electrodeIdOfSite[y * width + x];
        if (id > 0) {
          return id;
        }
      }
    }
    return 0;
  }

  // Quick check: does any candidate site have contact material?
  let hasContact = false;
  for (let k = 0; k < ELECTRODE_HIT_OFFSETS.length; k++) {
    const off = ELECTRODE_HIT_OFFSETS[k];
    const m = siteMaterial(scene, ci + off[0], cj + off[1]);
    if (m === MaterialCode.ContactPlus || m === MaterialCode.ContactMinus) {
      hasContact = true;
      break;
    }
  }
  if (!hasContact) {
    return 0;
  }

  const discovered = discoverElectrodes(scene);
  const discoveredMap = discovered.electrodeIdOfSite;
  for (let k = 0; k < ELECTRODE_HIT_OFFSETS.length; k++) {
    const off = ELECTRODE_HIT_OFFSETS[k];
    const x = ci + off[0];
    const y = cj + off[1];
    if (x >= 0 && x < width && y >= 0 && y < height) {
      const id = discoveredMap[y * width + x];
      if (id > 0) {
        return id;
      }
    }
  }

  return 0;
}
