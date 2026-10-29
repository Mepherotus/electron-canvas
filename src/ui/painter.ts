/**
 * @module src/ui/painter.ts — Grid-paint brush engine, Bresenham stroke interpolation, material/doping placement, and interactive switch/electrode hit-testing.
 * @scope
 * - `BrushTool`, `PaintOptions`, `SwitchHit`, and `ElectrodeHit` definitions for material and component placement.
 * - `applyBrushAtSite`, `paintCell`, `paintStroke`, and `paintBox` (Bresenham line and rectangular bounding box rasterization across `Scene.materials` cells, returning a `boolean` `changed` flag).
 * - `hitTestSwitch` and `hitTestElectrode` for interactive circuit switch and electrode selection on the simulation grid.
 * @anti-scope
 * - Must never execute physics time-stepping or GPU command encoding directly; mutations return `boolean` `changed` so the host session (`SimulationSession`) can rebuild topology and synchronize GPU buffers.
 * - Must never mutate particle or bond arrays directly inside `painter.ts`; particle/bond reconciliation is delegated to the host session after `Scene.materials` updates.
 * @invariants
 * - THE painter module SHALL interpolate pointer drag paths using Bresenham line rasterization (`paintStroke`) so fast pointer strokes leave no unpainted gaps between sampled frames.
 * - WHEN a cell's material or doping is modified by a brush stroke THE painter module SHALL return `true` (`changed`) so the caller can rebuild bond/electrode topology and re-equilibrate electrostatics.
 * - WHEN `hitTestSwitch` or `hitTestElectrode` is queried THE painter module SHALL discover contiguous 4-connected switch or electrode islands around the target grid cell.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import {
  MaterialCode,
  siteMaterial,
  type Scene,
} from '../sim/scene.js';
import { discoverElectrodes } from '../sim/psu.js';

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

/**
 * Returns the 1-based contiguous electrode ID (1..K) if (round(i), round(j)) or a 4-neighbor
 * is a PSU electrode cell (ContactPlus or ContactMinus), or 0 if none.
 */
export function hitTestElectrode(scene: Scene, i: number, j: number): number {
  const ci = Math.round(i);
  const cj = Math.round(j);
  const candidates: readonly [number, number][] = [
    [ci, cj],
    [ci + 1, cj],
    [ci - 1, cj],
    [ci, cj + 1],
    [ci, cj - 1],
  ];

  // Quick check: does any candidate site have contact material?
  let hasContact = false;
  for (const [x, y] of candidates) {
    const m = siteMaterial(scene, x, y);
    if (m === MaterialCode.ContactPlus || m === MaterialCode.ContactMinus) {
      hasContact = true;
      break;
    }
  }
  if (!hasContact) {
    return 0;
  }

  const { electrodeIdOfSite } = discoverElectrodes(scene);
  for (const [x, y] of candidates) {
    if (x >= 0 && x < scene.width && y >= 0 && y < scene.height) {
      const id = electrodeIdOfSite[y * scene.width + x];
      if (id > 0) {
        return id;
      }
    }
  }

  return 0;
}
