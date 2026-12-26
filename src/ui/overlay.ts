// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/overlay.ts — Renders the high-DPI 2D Canvas HUD overlay for interactive voltmeter/ammeter/thermometer probes, PSU badges, and grid-snapped brush footprints.
 * @scope Owns `OverlayRenderState`, `renderCanvasOverlay`, `discoverElectrodesCached`, and `resolveCanvasCursor`.
 * @anti-scope Must never mutate `Scene` materials, `Probe` coordinates, or simulation engine state; must never import WebGPU modules.
 * @invariants
 * - THE ui/overlay module SHALL scale all 2D canvas drawing coordinates by `camera.dpr` (`<= 2.0`) after clearing the full physical buffer (`ctx.canvas.width x ctx.canvas.height`).
 * - WHEN rendering a brush preview at `(hoverSite.i, hoverSite.j)`, THE ui/overlay module SHALL floor-quantize `state.hoverWorld` (`Math.floor`) before calling `computeBrushFootprint`, `hitTestSwitch`, and `hitTestElectrode` so the Ghost Brush preview matches `PointerArbiter` (`screenToGrid().cell`) and `paintStroke` 1-for-1, and SHALL pass the memoized `discoverElectrodesCached(...).electrodeIdOfSite` map to `hitTestElectrode` so hovering an electrode never rescans the grid.
 * - WHEN `layoutProbeBadges` positions probe and PSU badges, THE ui/overlay module SHALL offset voltmeter badges `18 * dpr` px normal to the `(-)->(+)` line, anchor ammeter badges `16 * dpr` px below the lower endpoint, anchor thermometer badges `12 * dpr` px above the sampling box, resolve overlaps via a 1-pass AABB repulsion pass, and clamp every badge inside `safeRect`.
 * - WHEN `resolveCanvasCursor` evaluates pointer state, THE ui/overlay module SHALL prioritize `'grabbing'` (active handle) > `'grab'` (hovered handle) > `'pointer'` (clickable switch/PSU) > `'crosshair'` (paintable site).
 * - WHEN discovering PSU electrodes for HUD badges, THE ui/overlay module SHALL memoize electrode discovery on sceneVersion so that the full material grid is not re-scanned when the scene is unchanged.
 * - WHEN rendering PSU electrode badges, THE ui/overlay module SHALL suppress electrodes whose sites lie outside `camera.visibleGridRect(cssSafe)` via `isElectrodeVisibleInRect`, and format AC badge frequencies via `formatAcFrequencyLabel` with a space before `Hz`.
 * - WHEN `boxPreview` is active, THE ui/overlay module SHALL render a semi-transparent dashed rectangle preview with dimension badge and suppress the freehand brush hover footprint.
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import { computeSafeRect, type ViewportCamera, type ScreenRect, type GridRect } from './camera.js';
import { formatAcFrequencyLabel } from './format.js';
import { resolveProbeColors, type Probe } from './probes.js';
import { MaterialCode, siteMaterial, type Scene } from '../sim/scene.js';
import {
  type BrushTool,
  type PaintMode,
  type StampId,
  computeBrushFootprint,
  computeManhattanWireCells,
  computeHollowCoilCells,
  computeStampCells,
  BRUSH_OVERLAY_STYLES,
  hitTestSwitch,
  hitTestElectrode,
} from './painter.js';
import * as psu from '../sim/psu.js';
import { discoverElectrodes, type ElectrodeDiscoveryResult } from '../sim/psu.js';

export interface OverlayRenderState {
  scene: Scene;
  sceneVersion?: number;
  running: boolean;
  allowProbes: boolean;
  probes: ReadonlyArray<Probe>;
  probeValues: ReadonlyMap<string, number>;
  probeColors: ReadonlyArray<string>;
  hoveredHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  activeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  hoverWorld: { x: number; y: number } | null;
  selectedBrush: BrushTool;
  brushSize: number;
  brushVisible: boolean;
  paintMode?: PaintMode;
  wireElbow?: 'x' | 'y';
  selectedStamp?: StampId;
  dopantStride?: 1 | 2 | 3;
  boxPreview?: { x0: number; y0: number; x1: number; y1: number; brush?: BrushTool } | null;
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
}

interface ElectrodeCacheEntry {
  version: number;
  result: ElectrodeDiscoveryResult;
}

let electrodeCache = new WeakMap<Scene, ElectrodeCacheEntry>();

/**
 * Resets the memoized electrode discovery cache (primarily used in tests).
 */
export function clearElectrodeCache(): void {
  electrodeCache = new WeakMap();
}

/**
 * Memoized wrapper around `psu.discoverElectrodes` keyed on `(scene, sceneVersion)`.
 * Avoids expensive full-grid flood fill scans on every animation frame when the scene is unchanged.
 */
export function discoverElectrodesCached(
  scene: Scene,
  sceneVersion?: number,
): ElectrodeDiscoveryResult {
  if (typeof sceneVersion !== 'number') {
    return psu.discoverElectrodes(scene);
  }
  const cached = electrodeCache.get(scene);
  if (cached && cached.version === sceneVersion) {
    return cached.result;
  }
  const result = psu.discoverElectrodes(scene);
  electrodeCache.set(scene, { version: sceneVersion, result });
  return result;
}

export const getCachedElectrodes = discoverElectrodesCached;

/**
 * Returns whether any site of an electrode intersects the visible grid rectangle.
 * Returns false for an electrode with zero sites.
 */
export function isElectrodeVisibleInRect(
  sites: ReadonlyArray<{ i: number; j: number }>,
  vis: GridRect,
): boolean {
  if (sites.length === 0) return false;
  let minI = Infinity;
  let maxI = -Infinity;
  let minJ = Infinity;
  let maxJ = -Infinity;
  for (const site of sites) {
    if (site.i < minI) minI = site.i;
    if (site.i > maxI) maxI = site.i;
    if (site.j < minJ) minJ = site.j;
    if (site.j > maxJ) maxJ = site.j;
  }
  return maxI + 1 > vis.x0 && minI < vis.x1 && maxJ + 1 > vis.y0 && minJ < vis.y1;
}

function worldToCanvas(camera: ViewportCamera, wx: number, wy: number): [number, number] {
  const dpr = camera.dpr || 1;
  const s = camera.worldToScreen(wx, wy);
  return [s.x * dpr, s.y * dpr];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else if (typeof ctx.arcTo === 'function') {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  color: string,
  dpr: number,
  isHighlighted: boolean = false,
): void {
  ctx.save();
  ctx.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
  const textW = ctx.measureText ? (ctx.measureText(text)?.width || 60) : 60;
  const padX = 8 * dpr;
  const pillW = textW + padX * 2;
  const pillH = 18 * dpr;
  const px = cx - pillW / 2;
  const py = cy - pillH / 2;
  const radius = 4 * dpr;

  ctx.beginPath();
  drawRoundedRect(ctx, px, py, pillW, pillH, radius);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fill();

  ctx.strokeStyle = isHighlighted ? '#ffffff' : color;
  ctx.lineWidth = (isHighlighted ? 2 : 1) * dpr;
  ctx.stroke();

  if (isHighlighted) {
    ctx.beginPath();
    drawRoundedRect(
      ctx,
      px - 2 * dpr,
      py - 2 * dpr,
      pillW + 4 * dpr,
      pillH + 4 * dpr,
      radius + 2 * dpr,
    );
    ctx.strokeStyle = color;
    ctx.lineWidth = 1 * dpr;
    ctx.stroke();
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy);
  ctx.restore();
}

export interface PositionedBadge {
  id: string;
  kind: 'voltmeter' | 'ammeter' | 'thermometer' | 'electrode';
  cx: number;
  cy: number;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  text: string;
  color: string;
  isHighlighted: boolean;
}

export interface LayoutProbeBadgesOptions {
  probeValues?: ReadonlyMap<string, number>;
  probeColors?: ReadonlyArray<string>;
  electrodes?: ReadonlyArray<{
    id: number;
    cx: number;
    cy: number;
    text: string;
    color?: string;
    isHovered?: boolean;
  }>;
  hoveredProbeId?: string | null;
  teacherMode?: boolean;
  safeRect?: ScreenRect;
  measureTextWidth?: (text: string) => number;
}

function clampBadgeToSafeRect(
  badge: { cx: number; cy: number; width: number; height: number },
  safeLeft: number,
  safeTop: number,
  safeRight: number,
  safeBottom: number,
): void {
  const halfW = badge.width * 0.5;
  const halfH = badge.height * 0.5;
  const minX = safeLeft + halfW;
  const maxX = Math.max(minX, safeRight - halfW);
  const minY = safeTop + halfH;
  const maxY = Math.max(minY, safeBottom - halfH);
  badge.cx = Math.max(minX, Math.min(maxX, badge.cx));
  badge.cy = Math.max(minY, Math.min(maxY, badge.cy));
}

function clampPillCenter(
  cx: number,
  cy: number,
  text: string,
  dpr: number,
  safeLeft: number,
  safeTop: number,
  safeRight: number,
  safeBottom: number,
  measureTextWidth?: (text: string) => number,
): [number, number] {
  const textW = measureTextWidth ? measureTextWidth(text) : text.length * 6.5 * dpr;
  const width = textW + 16 * dpr;
  const height = 18 * dpr;
  const b = { cx, cy, width, height };
  clampBadgeToSafeRect(b, safeLeft, safeTop, safeRight, safeBottom);
  return [b.cx, b.cy];
}

/**
 * Computes screen-space anchors for voltmeter, ammeter, thermometer, and optional PSU electrode badges,
 * runs a 1-pass AABB repulsion pass across all badges, and clamps every badge bounding box inside `safeRect`.
 */
export function layoutProbeBadges(
  camera: ViewportCamera,
  probes: ReadonlyArray<Probe>,
  options?: LayoutProbeBadgesOptions,
): PositionedBadge[] {
  const dpr = camera.dpr || 1;
  const cssSafe =
    options?.safeRect ??
    computeSafeRect(
      camera.viewportWidth,
      camera.viewportHeight,
      options?.teacherMode ?? false,
    );
  const safeLeft = cssSafe.left * dpr;
  const safeTop = cssSafe.top * dpr;
  const safeRight = cssSafe.right * dpr;
  const safeBottom = cssSafe.bottom * dpr;

  const colors =
    options?.probeColors && options.probeColors.length > 0
      ? options.probeColors
      : resolveProbeColors(probes);
  const defaultPalette = resolveProbeColors(probes);

  const measureW =
    options?.measureTextWidth ?? ((text: string) => Math.max(40 * dpr, text.length * 6.5 * dpr));
  const padX = 8 * dpr;
  const pillH = 18 * dpr;

  const badges: PositionedBadge[] = [];

  for (let idx = 0; idx < probes.length; idx++) {
    const probe = probes[idx];
    const color = defaultPalette[idx] || colors[idx % colors.length] || '#38bdf8';
    const isHighlighted = options?.hoveredProbeId === probe.id;

    if (probe.type === 'voltmeter') {
      const [sax, say] = worldToCanvas(camera, probe.ax, probe.ay);
      const [sbx, sby] = worldToCanvas(camera, probe.bx, probe.by);
      const scx = (sax + sbx) * 0.5;
      const scy = (say + sby) * 0.5;
      const dx = sbx - sax;
      const dy = sby - say;
      const len = Math.hypot(dx, dy);
      let nx = 0;
      let ny = -1;
      if (len > 1e-3) {
        nx = -dy / len;
        ny = dx / len;
        if (ny > 0 || (Math.abs(ny) < 1e-6 && nx < 0)) {
          nx = -nx;
          ny = -ny;
        }
      }
      const cx = scx + nx * 18 * dpr;
      const cy = scy + ny * 18 * dpr;

      const val = options?.probeValues?.get(probe.id);
      let valStr = '--';
      if (val !== undefined && Number.isFinite(val)) {
        const sign = val > 0 ? '+' : '';
        valStr = sign + (Number.isInteger(val) ? val.toString() : val.toFixed(2));
      }
      const text = `${probe.label || `V_${idx + 1}`}: ${valStr} V`;
      const pillW = measureW(text) + padX * 2;
      badges.push({
        id: probe.id,
        kind: 'voltmeter',
        cx,
        cy,
        width: pillW,
        height: pillH,
        left: cx - pillW * 0.5,
        right: cx + pillW * 0.5,
        top: cy - pillH * 0.5,
        bottom: cy + pillH * 0.5,
        text,
        color,
        isHighlighted,
      });
    } else if (probe.type === 'ammeter') {
      const [sax, say] = worldToCanvas(camera, probe.x0, probe.y0);
      const [sbx, sby] = worldToCanvas(camera, probe.x1, probe.y1);
      const cx = (sax + sbx) * 0.5;
      const cy = Math.max(say, sby) + 16 * dpr;

      const val = options?.probeValues?.get(probe.id);
      let valStr = '--';
      if (val !== undefined && Number.isFinite(val)) {
        const sign = val > 0 ? '+' : '';
        valStr = sign + (Number.isInteger(val) ? val.toString() : val.toFixed(2));
      }
      const text = `${probe.label || `I_${idx + 1}`}: ${valStr} A`;
      const pillW = measureW(text) + padX * 2;
      badges.push({
        id: probe.id,
        kind: 'ammeter',
        cx,
        cy,
        width: pillW,
        height: pillH,
        left: cx - pillW * 0.5,
        right: cx + pillW * 0.5,
        top: cy - pillH * 0.5,
        bottom: cy + pillH * 0.5,
        text,
        color,
        isHighlighted,
      });
    } else {
      const rx = probe.rx ?? probe.radius ?? 2;
      const ry = probe.ry ?? probe.radius ?? 2;
      const [, sby0] = worldToCanvas(camera, probe.x - rx, probe.y + ry);
      const [scx] = worldToCanvas(camera, probe.x, probe.y);
      const cx = scx;
      const cy = sby0 - 12 * dpr;

      const val = options?.probeValues?.get(probe.id);
      let valStr = '--';
      if (val !== undefined && Number.isFinite(val)) {
        valStr = Number.isInteger(val) ? val.toString() : val.toFixed(2);
      }
      const text = `${probe.label || `T_${idx + 1}`}: ${valStr} °`;
      const pillW = measureW(text) + padX * 2;
      badges.push({
        id: probe.id,
        kind: 'thermometer',
        cx,
        cy,
        width: pillW,
        height: pillH,
        left: cx - pillW * 0.5,
        right: cx + pillW * 0.5,
        top: cy - pillH * 0.5,
        bottom: cy + pillH * 0.5,
        text,
        color,
        isHighlighted,
      });
    }
  }

  if (options?.electrodes) {
    for (const el of options.electrodes) {
      const pillW = measureW(el.text) + padX * 2;
      badges.push({
        id: `psu_${el.id}`,
        kind: 'electrode',
        cx: el.cx,
        cy: el.cy,
        width: pillW,
        height: pillH,
        left: el.cx - pillW * 0.5,
        right: el.cx + pillW * 0.5,
        top: el.cy - pillH * 0.5,
        bottom: el.cy + pillH * 0.5,
        text: el.text,
        color: el.color ?? '#eab308',
        isHighlighted: Boolean(el.isHovered),
      });
    }
  }

  for (const b of badges) {
    clampBadgeToSafeRect(b, safeLeft, safeTop, safeRight, safeBottom);
  }

  // 1-pass screen-space AABB repulsion pass across all probe/PSU badges
  const gap = 4 * dpr;
  for (let i = 0; i < badges.length; i++) {
    for (let j = i + 1; j < badges.length; j++) {
      const a = badges[i];
      const b = badges[j];
      const dx = b.cx - a.cx;
      const dy = b.cy - a.cy;
      const minW = (a.width + b.width) * 0.5 + gap;
      const minH = (a.height + b.height) * 0.5 + gap;
      if (Math.abs(dx) < minW && Math.abs(dy) < minH) {
        const overlapX = minW - Math.abs(dx);
        const overlapY = minH - Math.abs(dy);
        if (overlapY <= overlapX * 1.5) {
          const dirY = dy >= 0 ? 1 : -1;
          a.cy -= dirY * (overlapY * 0.5);
          b.cy += dirY * (overlapY * 0.5);
        } else {
          const dirX = dx >= 0 ? 1 : -1;
          a.cx -= dirX * (overlapX * 0.5);
          b.cx += dirX * (overlapX * 0.5);
        }
        clampBadgeToSafeRect(a, safeLeft, safeTop, safeRight, safeBottom);
        clampBadgeToSafeRect(b, safeLeft, safeTop, safeRight, safeBottom);
      }
    }
  }

  for (const b of badges) {
    clampBadgeToSafeRect(b, safeLeft, safeTop, safeRight, safeBottom);
    b.left = b.cx - b.width * 0.5;
    b.right = b.cx + b.width * 0.5;
    b.top = b.cy - b.height * 0.5;
    b.bottom = b.cy + b.height * 0.5;
  }

  return badges;
}

/**
 * Renders the 2D HUD canvas overlay (probes, handles, and snapped brush footprint preview).
 */
export function renderCanvasOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: ViewportCamera,
  state: OverlayRenderState,
): void {
  if (width <= 0 || height <= 0) {
    return;
  }

  ctx.clearRect(0, 0, width, height);

  const dpr = camera.dpr || 1;
  if (state.spotlightRect) {
    const minX = Math.min(state.spotlightRect.x0, state.spotlightRect.x1);
    const maxX = Math.max(state.spotlightRect.x0, state.spotlightRect.x1);
    const minY = Math.min(state.spotlightRect.y0, state.spotlightRect.y1);
    const maxY = Math.max(state.spotlightRect.y0, state.spotlightRect.y1);
    const [sx0, sy0] = worldToCanvas(camera, minX, maxY + 1);
    const [sx1, sy1] = worldToCanvas(camera, maxX + 1, minY);
    const rx0 = Math.max(0, Math.min(width, Math.min(sx0, sx1)));
    const ry0 = Math.max(0, Math.min(height, Math.min(sy0, sy1)));
    const rx1 = Math.max(0, Math.min(width, Math.max(sx0, sx1)));
    const ry1 = Math.max(0, Math.min(height, Math.max(sy0, sy1)));
    const rw = Math.max(0, rx1 - rx0);
    const rh = Math.max(0, ry1 - ry0);

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 22, 0.58)';
    if (ry0 > 0) ctx.fillRect(0, 0, width, ry0);
    if (ry1 < height) ctx.fillRect(0, ry1, width, height - ry1);
    if (rx0 > 0 && rh > 0) ctx.fillRect(0, ry0, rx0, rh);
    if (rx1 < width && rh > 0) ctx.fillRect(rx1, ry0, width - rx1, rh);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.setLineDash([6 * dpr, 4 * dpr]);
    ctx.strokeRect(rx0, ry0, rw, rh);
    ctx.setLineDash([]);
    ctx.restore();
  }
  const cssSafe = computeSafeRect(camera.viewportWidth, camera.viewportHeight, false);
  const safeLeft = cssSafe.left * dpr;
  const safeTop = cssSafe.top * dpr;
  const safeRight = cssSafe.right * dpr;
  const safeBottom = cssSafe.bottom * dpr;
  const measureTextWidth = (text: string): number => {
    ctx.save();
    ctx.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
    const w = ctx.measureText ? (ctx.measureText(text)?.width || 60 * dpr) : 60 * dpr;
    ctx.restore();
    return w;
  };
  const resolvedColors = resolveProbeColors(state.probes);

  // 1. Probes rendering (lines, pins, gates, and sampling boxes)
  if (state.allowProbes && state.probes.length > 0) {
    for (let idx = 0; idx < state.probes.length; idx++) {
      const probe = state.probes[idx];
      const color =
        resolvedColors[idx] ||
        state.probeColors[idx % Math.max(1, state.probeColors.length)] ||
        '#38BDF8';

      switch (probe.type) {
        case 'voltmeter': {
          const [sax, say] = worldToCanvas(camera, probe.ax, probe.ay);
          const [sbx, sby] = worldToCanvas(camera, probe.bx, probe.by);

          // Dashed lead line
          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([4 * dpr, 4 * dpr]);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5 * dpr;
          ctx.moveTo(sax, say);
          ctx.lineTo(sbx, sby);
          ctx.stroke();
          ctx.restore();

          const pinR = 7 * dpr;

          // Pin A (-)
          const isAHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'a') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'a');
          if (isAHovered) {
            ctx.beginPath();
            ctx.arc(sax, say, pinR + 4 * dpr, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(sax, say, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
          ctx.save();
          ctx.fillStyle = color;
          ctx.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('−', sax, say);
          ctx.restore();

          // Pin B (+)
          const isBHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'b') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'b');
          if (isBHovered) {
            ctx.beginPath();
            ctx.arc(sbx, sby, pinR + 4 * dpr, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(sbx, sby, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
          ctx.save();
          ctx.fillStyle = color;
          ctx.font = `bold ${Math.round(11 * dpr)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', sbx, sby);
          ctx.restore();
          break;
        }

        case 'ammeter': {
          const [sax, say] = worldToCanvas(camera, probe.x0, probe.y0);
          const [sbx, sby] = worldToCanvas(camera, probe.x1, probe.y1);
          const [scx, scy] = worldToCanvas(camera, (probe.x0 + probe.x1) / 2, (probe.y0 + probe.y1) / 2);

          // Thick gate line and perpendicular positive-current sense arrow
          // Normal (-gdy, gdx) matches the world directed flux normal n = (dy/L, -dx/L) in lineCurrent
          ctx.save();
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.lineWidth = 3.5 * dpr;
          ctx.moveTo(sax, say);
          ctx.lineTo(sbx, sby);
          ctx.stroke();

          const gdx = sbx - sax;
          const gdy = sby - say;
          const gLen = Math.hypot(gdx, gdy);
          if (gLen > 1e-3) {
            const nx = -gdy / gLen;
            const ny = gdx / gLen;
            const tipX = scx + nx * 14 * dpr;
            const tipY = scy + ny * 14 * dpr;
            ctx.beginPath();
            ctx.lineWidth = 2 * dpr;
            ctx.moveTo(scx, scy);
            ctx.lineTo(tipX, tipY);
            ctx.lineTo(tipX - (nx * 5 + (gdx / gLen) * 4) * dpr, tipY - (ny * 5 + (gdy / gLen) * 4) * dpr);
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(tipX - (nx * 5 - (gdx / gLen) * 4) * dpr, tipY - (ny * 5 - (gdy / gLen) * 4) * dpr);
            ctx.stroke();
          }
          ctx.restore();

          const pinR = 5 * dpr;

          // Endpoint A
          const isAHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'a') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'a');
          if (isAHovered) {
            ctx.beginPath();
            ctx.arc(sax, say, pinR + 4 * dpr, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(sax, say, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();

          // Endpoint B
          const isBHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'b') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'b');
          if (isBHovered) {
            ctx.beginPath();
            ctx.arc(sbx, sby, pinR + 4 * dpr, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(sbx, sby, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
          break;
        }

        case 'thermometer': {
          const rx = probe.rx ?? probe.radius ?? 2;
          const ry = probe.ry ?? probe.radius ?? 2;
          const [sbx0, sby0] = worldToCanvas(camera, probe.x - rx, probe.y + ry);
          const [scx, scy] = worldToCanvas(camera, probe.x, probe.y);
          const boxW = 2 * rx * camera.state.zoom * dpr;
          const boxH = 2 * ry * camera.state.zoom * dpr;

          // Sampling box
          ctx.save();
          ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
          ctx.fillRect(sbx0, sby0, boxW, boxH);
          ctx.beginPath();
          ctx.setLineDash([4 * dpr, 4 * dpr]);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5 * dpr;
          ctx.strokeRect(sbx0, sby0, boxW, boxH);
          ctx.restore();

          const pinR = 5 * dpr;
          const isCenterHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'center') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'center');
          if (isCenterHovered) {
            ctx.beginPath();
            ctx.arc(scx, scy, pinR + 4 * dpr, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2 * dpr;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(scx, scy, pinR, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
          break;
        }
      }
    }
  }

  // 1.5. De-collided Probe & PSU electrode badges clamped to safeRect
  const { electrodes, electrodeIdOfSite } = discoverElectrodesCached(
    state.scene,
    state.sceneVersion,
  );
  const visibleGrid = camera.visibleGridRect(cssSafe);
  const hoveredElectrodeId =
    state.hoverWorld && !state.activeHandle && !state.hoveredHandle
      ? hitTestElectrode(
          state.scene,
          Math.floor(state.hoverWorld.x),
          Math.floor(state.hoverWorld.y),
          electrodeIdOfSite,
        )
      : 0;

  const electrodeBadgeInputs = electrodes
    .filter((electrode) => isElectrodeVisibleInRect(electrode.sites, visibleGrid))
    .map((electrode) => {
      const [cx, cy] = worldToCanvas(camera, electrode.centroid.x, electrode.centroid.y);
      const cfg = electrode.config;
      let badgeText: string;
      if (cfg.mode === 'ac') {
        badgeText = `⚡ ${cfg.label}: ${cfg.acAmplitude.toFixed(1)}V~ ${formatAcFrequencyLabel(cfg.frequency)}`;
      } else {
        const sign = cfg.dcVoltage > 0 ? '+' : '';
        badgeText = `⚡ ${cfg.label}: ${sign}${cfg.dcVoltage.toFixed(1)} V`;
      }
      return {
        id: cfg.id,
        cx,
        cy,
        text: badgeText,
        color: '#eab308',
        isHovered: hoveredElectrodeId === cfg.id,
      };
    });

  const hoveredCenterProbeId =
    state.activeHandle?.handle === 'center'
      ? state.activeHandle.probeId
      : state.hoveredHandle?.handle === 'center'
        ? state.hoveredHandle.probeId
        : null;

  const laidOutBadges = layoutProbeBadges(
    camera,
    state.allowProbes ? state.probes : [],
    {
      probeValues: state.probeValues,
      probeColors: resolvedColors,
      electrodes: electrodeBadgeInputs,
      hoveredProbeId: hoveredCenterProbeId,
      safeRect: cssSafe,
      measureTextWidth,
    },
  );

  for (const badge of laidOutBadges) {
    drawPill(ctx, badge.cx, badge.cy, badge.text, badge.color, dpr, badge.isHighlighted);
  }

  // 2. Box/Wire/Loop paint preview, Stamp hover preview, switch hover indicator, or brush footprint
  if (state.boxPreview) {
    const brush = state.boxPreview.brush ?? state.selectedBrush;
    const style = BRUSH_OVERLAY_STYLES[brush] || BRUSH_OVERLAY_STYLES.metal;
    const sitePx = camera.state.zoom * dpr;

    if (state.paintMode === 'wire') {
      const cells = computeManhattanWireCells(
        Math.floor(state.boxPreview.x0),
        Math.floor(state.boxPreview.y0),
        Math.floor(state.boxPreview.x1),
        Math.floor(state.boxPreview.y1),
        state.brushSize,
        state.wireElbow ?? 'x',
      );
      ctx.save();
      ctx.fillStyle = style.fill;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 1.25 * dpr;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of cells) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        if (c.i < minX) minX = c.i;
        if (c.i > maxX) maxX = c.i;
        if (c.j < minY) minY = c.j;
        if (c.j > maxY) maxY = c.j;
        const [sx, sy] = worldToCanvas(camera, c.i, c.j + 1);
        ctx.fillRect(sx, sy, sitePx, sitePx);
        ctx.strokeRect(sx, sy, sitePx, sitePx);
      }
      ctx.restore();
      if (Number.isFinite(minX)) {
        const wCells = maxX - minX + 1;
        const hCells = maxY - minY + 1;
        const pillText = `L-Wire [${wCells} × ${hCells} cells]`;
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        const [px, py] = clampPillCenter(
          sx0,
          rawY,
          pillText,
          dpr,
          safeLeft,
          safeTop,
          safeRight,
          safeBottom,
          measureTextWidth,
        );
        drawPill(ctx, px, py, pillText, style.stroke, dpr, false);
      }
    } else if (state.paintMode === 'loop') {
      const coil = computeHollowCoilCells(
        Math.floor(state.boxPreview.x0),
        Math.floor(state.boxPreview.y0),
        Math.floor(state.boxPreview.x1),
        Math.floor(state.boxPreview.y1),
        state.brushSize,
      );
      ctx.save();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of coil.ring) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        if (c.i < minX) minX = c.i;
        if (c.i > maxX) maxX = c.i;
        if (c.j < minY) minY = c.j;
        if (c.j > maxY) maxY = c.j;
        const [sx, sy] = worldToCanvas(camera, c.i, c.j + 1);
        ctx.fillStyle = style.fill;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1.25 * dpr;
        ctx.fillRect(sx, sy, sitePx, sitePx);
        ctx.strokeRect(sx, sy, sitePx, sitePx);
      }
      for (const c of coil.core) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        const [sx, sy] = worldToCanvas(camera, c.i, c.j + 1);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.fillRect(sx, sy, sitePx, sitePx);
      }
      ctx.restore();
      if (Number.isFinite(minX)) {
        const wSites = maxX - minX + 1;
        const hSites = maxY - minY + 1;
        const pillText = `Hollow Loop [${wSites} × ${hSites} cells]`;
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        const [px, py] = clampPillCenter(
          sx0,
          rawY,
          pillText,
          dpr,
          safeLeft,
          safeTop,
          safeRight,
          safeBottom,
          measureTextWidth,
        );
        drawPill(ctx, px, py, pillText, style.stroke, dpr, false);
      }
    } else {
      const rawMinX = Math.min(Math.floor(state.boxPreview.x0), Math.floor(state.boxPreview.x1));
      const rawMaxX = Math.max(Math.floor(state.boxPreview.x0), Math.floor(state.boxPreview.x1));
      const rawMinY = Math.min(Math.floor(state.boxPreview.y0), Math.floor(state.boxPreview.y1));
      const rawMaxY = Math.max(Math.floor(state.boxPreview.y0), Math.floor(state.boxPreview.y1));

      if (
        rawMaxX >= 0 &&
        rawMinX < state.scene.width &&
        rawMaxY >= 0 &&
        rawMinY < state.scene.height
      ) {
        const minX = Math.max(0, Math.min(state.scene.width - 1, rawMinX));
        const maxX = Math.max(0, Math.min(state.scene.width - 1, rawMaxX));
        const minY = Math.max(0, Math.min(state.scene.height - 1, rawMinY));
        const maxY = Math.max(0, Math.min(state.scene.height - 1, rawMaxY));

        const wSites = maxX - minX + 1;
        const hSites = maxY - minY + 1;

        const [sx0, sy0] = worldToCanvas(camera, minX, maxY + 1);
        const rectW = wSites * camera.state.zoom * dpr;
        const rectH = hSites * camera.state.zoom * dpr;

        ctx.save();
        ctx.fillStyle = style.fill;
        ctx.fillRect(sx0, sy0, rectW, rectH);

        ctx.beginPath();
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeRect(sx0, sy0, rectW, rectH);
        ctx.setLineDash([]);
        ctx.restore();

        const pillText = `[${wSites} × ${hSites} cells]`;
        const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + rectH + 12 * dpr : sy0 - 12 * dpr;
        const [px, py] = clampPillCenter(
          sx0 + rectW / 2,
          rawY,
          pillText,
          dpr,
          safeLeft,
          safeTop,
          safeRight,
          safeBottom,
          measureTextWidth,
        );
        drawPill(ctx, px, py, pillText, style.stroke, dpr, false);
      }
    }
  } else if (state.hoverWorld && !state.activeHandle && !state.hoveredHandle) {
    const hoverCellI = Math.floor(state.hoverWorld.x);
    const hoverCellJ = Math.floor(state.hoverWorld.y);

    if (state.paintMode === 'stamp' && state.brushVisible) {
      const stampId = state.selectedStamp ?? 'pn-diode';
      const cells = computeStampCells(
        stampId,
        hoverCellI,
        hoverCellJ,
        state.dopantStride ?? 2,
      );
      const sitePx = camera.state.zoom * dpr;
      ctx.save();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of cells) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        if (c.i < minX) minX = c.i;
        if (c.i > maxX) maxX = c.i;
        if (c.j < minY) minY = c.j;
        if (c.j > maxY) maxY = c.j;
        const [sx, sy] = worldToCanvas(camera, c.i, c.j + 1);
        const style = BRUSH_OVERLAY_STYLES[c.brush] || BRUSH_OVERLAY_STYLES.metal;
        ctx.fillStyle = style.fill;
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1 * dpr;
        ctx.fillRect(sx, sy, sitePx, sitePx);
        ctx.strokeRect(sx, sy, sitePx, sitePx);
      }
      ctx.restore();
      if (Number.isFinite(minX)) {
        const wCells = maxX - minX + 1;
        const hCells = maxY - minY + 1;
        const pillText = `Stamp: ${stampId} [${wCells} × ${hCells} cells]`;
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        const [px, py] = clampPillCenter(
          sx0,
          rawY,
          pillText,
          dpr,
          safeLeft,
          safeTop,
          safeRight,
          safeBottom,
          measureTextWidth,
        );
        drawPill(ctx, px, py, pillText, '#38bdf8', dpr, false);
      }
    } else if (state.running && hitTestSwitch(state.scene, hoverCellI, hoverCellJ)) {
      // Find candidate switch site
      const ci = hoverCellI;
      const cj = hoverCellJ;
      let swX = ci;
      let swY = cj;
      if (siteMaterial(state.scene, ci, cj) !== MaterialCode.Switch) {
        const candidates: readonly [number, number][] = [
          [ci + 1, cj],
          [ci - 1, cj],
          [ci, cj + 1],
          [ci, cj - 1],
        ];
        for (const [x, y] of candidates) {
          if (siteMaterial(state.scene, x, y) === MaterialCode.Switch) {
            swX = x;
            swY = y;
            break;
          }
        }
      }

      const [sx0, sy0] = worldToCanvas(camera, swX, swY + 1);
      const sitePx = camera.state.zoom * dpr;

      ctx.save();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fillRect(sx0, sy0, sitePx, sitePx);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2 * dpr;
      ctx.strokeRect(sx0, sy0, sitePx, sitePx);

      const pillText = 'Click to toggle switch';
      const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + sitePx + 12 * dpr : sy0 - 12 * dpr;
      const [px, py] = clampPillCenter(
        sx0 + sitePx / 2,
        rawY,
        pillText,
        dpr,
        safeLeft,
        safeTop,
        safeRight,
        safeBottom,
        measureTextWidth,
      );
      drawPill(ctx, px, py, pillText, '#f59e0b', dpr, false);
      ctx.restore();
    } else if (state.brushVisible) {
      const effectiveBrushSize = state.paintMode === 'box' ? 1 : state.brushSize;
      const fp = computeBrushFootprint(
        hoverCellI,
        hoverCellJ,
        effectiveBrushSize,
        state.scene.width,
        state.scene.height,
      );

      if (fp.clippedX1 > fp.clippedX0 && fp.clippedY1 > fp.clippedY0) {
        const style = BRUSH_OVERLAY_STYLES[state.selectedBrush] || BRUSH_OVERLAY_STYLES.metal;
        const [sx0, sy0] = worldToCanvas(camera, fp.clippedX0, fp.clippedY1);
        const wCells = fp.clippedX1 - fp.clippedX0;
        const hCells = fp.clippedY1 - fp.clippedY0;
        const rectW = wCells * camera.state.zoom * dpr;
        const rectH = hCells * camera.state.zoom * dpr;

        ctx.save();
        // Fill footprint
        ctx.fillStyle = style.fill;
        ctx.fillRect(sx0, sy0, rectW, rectH);

        // Grid lines if multiple sites
        const sitePx = camera.state.zoom * dpr;
        if ((rectW > sitePx || rectH > sitePx) && sitePx >= 4) {
          ctx.beginPath();
          ctx.strokeStyle = style.stroke;
          ctx.lineWidth = 1 * dpr;
          ctx.setLineDash([2 * dpr, 2 * dpr]);

          for (let x = fp.clippedX0 + 1; x < fp.clippedX1; x++) {
            const lineX = worldToCanvas(camera, x, 0)[0];
            ctx.moveTo(lineX, sy0);
            ctx.lineTo(lineX, sy0 + rectH);
          }
          for (let y = fp.clippedY0 + 1; y < fp.clippedY1; y++) {
            const lineY = worldToCanvas(camera, 0, y)[1];
            ctx.moveTo(sx0, lineY);
            ctx.lineTo(sx0 + rectW, lineY);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Outer border
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeRect(sx0, sy0, rectW, rectH);

        // Eraser diagonal cross lines
        if (state.selectedBrush === 'eraser') {
          ctx.beginPath();
          ctx.strokeStyle = style.stroke;
          ctx.lineWidth = 1.5 * dpr;
          ctx.moveTo(sx0, sy0);
          ctx.lineTo(sx0 + rectW, sy0 + rectH);
          ctx.moveTo(sx0 + rectW, sy0);
          ctx.lineTo(sx0, sy0 + rectH);
          ctx.stroke();
        }

        // Label pill
        const size = Math.max(1, Math.min(8, Math.round(effectiveBrushSize)));
        const pillText = `${style.label} (${size}×${size}) [${wCells} × ${hCells} cells]`;
        const rawY = sy0 - 12 * dpr < 15 * dpr ? sy0 + rectH + 12 * dpr : sy0 - 12 * dpr;
        const [px, py] = clampPillCenter(
          sx0 + rectW / 2,
          rawY,
          pillText,
          dpr,
          safeLeft,
          safeTop,
          safeRight,
          safeBottom,
          measureTextWidth,
        );
        drawPill(ctx, px, py, pillText, style.stroke, dpr, false);

        ctx.restore();
      }
    }
  }
}

/**
 * Resolves the CSS cursor string based on user interaction states.
 */
export function resolveCanvasCursor(opts: {
  isPanning: boolean;
  activeHandle: boolean;
  hoveredHandle: boolean;
  isSwitchHoverWhileRunning: boolean;
  canPaint: boolean;
  isElectrodeHover?: boolean;
}): 'grabbing' | 'grab' | 'pointer' | 'crosshair' | 'default' {
  if (opts.isPanning || opts.activeHandle) {
    return 'grabbing';
  }
  if (opts.hoveredHandle) {
    return 'grab';
  }
  if (opts.isSwitchHoverWhileRunning || opts.isElectrodeHover) {
    return 'pointer';
  }
  if (opts.canPaint) {
    return 'crosshair';
  }
  return 'default';
}
