/**
 * @module src/ui/overlay.ts — Renders the high-DPI 2D Canvas HUD overlay for interactive voltmeter/ammeter/thermometer probes, PSU badges, and grid-snapped brush footprints.
 * @scope Owns `OverlayRenderState`, `renderCanvasOverlay`, `discoverElectrodesCached`, and `resolveOverlayCursor`.
 * @anti-scope Must never mutate `Scene` materials, `Probe` coordinates, or simulation engine state; must never import WebGPU modules.
 * @invariants
 * - THE ui/overlay module SHALL scale all 2D canvas drawing coordinates by `camera.dpr` (`<= 2.0`) after clearing the full physical buffer (`ctx.canvas.width x ctx.canvas.height`).
 * - WHEN rendering a brush preview at `(hoverSite.i, hoverSite.j)`, THE ui/overlay module SHALL compute the cell rectangle via `computeBrushFootprint` so the visual preview matches `paintStroke` 1-for-1.
 * - WHEN `resolveOverlayCursor` evaluates pointer state, THE ui/overlay module SHALL prioritize `'grabbing'` (active handle) > `'grab'` (hovered handle) > `'pointer'` (clickable switch/PSU) > `'crosshair'` (paintable site).
 * - WHEN discovering PSU electrodes for HUD badges, THE ui/overlay module SHALL memoize electrode discovery on sceneVersion so that the full material grid is not re-scanned when the scene is unchanged.
 * - WHEN `boxPreview` is active, THE ui/overlay module SHALL render a semi-transparent dashed rectangle preview with dimension badge and suppress the freehand brush hover footprint.
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { ViewportCamera } from './camera.js';
import type { Probe } from './probes.js';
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

  // 1. Probes rendering
  if (state.allowProbes && state.probes.length > 0) {
    for (let idx = 0; idx < state.probes.length; idx++) {
      const probe = state.probes[idx];
      const color = state.probeColors[idx % state.probeColors.length] || '#38BDF8';

      switch (probe.type) {
        case 'voltmeter': {
          const [sax, say] = worldToCanvas(camera, probe.ax, probe.ay);
          const [sbx, sby] = worldToCanvas(camera, probe.bx, probe.by);
          const [scx, scy] = worldToCanvas(camera, (probe.ax + probe.bx) / 2, (probe.ay + probe.by) / 2);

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

          // Readout pill
          const val = state.probeValues?.get(probe.id);
          let valStr = '--';
          if (val !== undefined) {
            const sign = val > 0 ? '+' : '';
            valStr = sign + (Number.isInteger(val) ? val.toString() : val.toFixed(2));
          }
          const readoutText = `${probe.label || `V${idx + 1}`}: ${valStr} V`;
          const isCenterHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'center') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'center');
          drawPill(ctx, scx, scy, readoutText, color, dpr, isCenterHovered);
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

          // Readout pill
          const val = state.probeValues?.get(probe.id);
          let valStr = '--';
          if (val !== undefined) {
            const sign = val > 0 ? '+' : '';
            valStr = sign + (Number.isInteger(val) ? val.toString() : val.toFixed(2));
          }
          const readoutText = `${probe.label || `I${idx + 1}`}: ${valStr} A`;
          const isCenterHovered =
            (state.hoveredHandle?.probeId === probe.id && state.hoveredHandle?.handle === 'center') ||
            (state.activeHandle?.probeId === probe.id && state.activeHandle?.handle === 'center');
          drawPill(ctx, scx, scy, readoutText, color, dpr, isCenterHovered);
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

          // Readout pill
          const val = state.probeValues?.get(probe.id);
          let valStr = '--';
          if (val !== undefined) {
            valStr = Number.isInteger(val) ? val.toString() : val.toFixed(2);
          }
          const readoutText = `${probe.label || `T${idx + 1}`}: ${valStr} °`;
          const pillY = sby0 - 12 * dpr < 15 * dpr ? sby0 + boxH + 12 * dpr : sby0 - 12 * dpr;
          drawPill(ctx, scx, pillY, readoutText, color, dpr, isCenterHovered);
          break;
        }
      }
    }
  }

  // 1.5. PSU electrode badges
  const { electrodes } = discoverElectrodesCached(state.scene, state.sceneVersion);
  const hoveredElectrodeId =
    state.hoverWorld && !state.activeHandle && !state.hoveredHandle
      ? hitTestElectrode(state.scene, state.hoverWorld.x, state.hoverWorld.y)
      : 0;

  for (const electrode of electrodes) {
    const [cx, cy] = worldToCanvas(camera, electrode.centroid.x, electrode.centroid.y);
    const cfg = electrode.config;
    let badgeText: string;
    if (cfg.mode === 'ac') {
      badgeText = `⚡ ${cfg.label}: ${cfg.acAmplitude.toFixed(1)}V~ ${cfg.frequency.toFixed(2)}Hz`;
    } else {
      const sign = cfg.dcVoltage > 0 ? '+' : '';
      badgeText = `⚡ ${cfg.label}: ${sign}${cfg.dcVoltage.toFixed(1)} V`;
    }
    const isHovered = hoveredElectrodeId === cfg.id;
    drawPill(ctx, cx, cy, badgeText, '#eab308', dpr, isHovered);
  }

  // 2. Box/Wire/Loop paint preview, Stamp hover preview, switch hover indicator, or brush footprint
  if (state.boxPreview) {
    const brush = state.boxPreview.brush ?? state.selectedBrush;
    const style = BRUSH_OVERLAY_STYLES[brush] || BRUSH_OVERLAY_STYLES.metal;
    const sitePx = camera.state.zoom * dpr;

    if (state.paintMode === 'wire') {
      const cells = computeManhattanWireCells(
        Math.round(state.boxPreview.x0),
        Math.round(state.boxPreview.y0),
        Math.round(state.boxPreview.x1),
        Math.round(state.boxPreview.y1),
        state.brushSize,
        state.wireElbow ?? 'x',
      );
      ctx.save();
      ctx.fillStyle = style.fill;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 1.25 * dpr;
      let minX = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const c of cells) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        if (c.i < minX) minX = c.i;
        if (c.i > maxX) maxX = c.i;
        if (c.j > maxY) maxY = c.j;
        const [sx, sy] = worldToCanvas(camera, c.i, c.j + 1);
        ctx.fillRect(sx, sy, sitePx, sitePx);
        ctx.strokeRect(sx, sy, sitePx, sitePx);
      }
      ctx.restore();
      if (Number.isFinite(minX)) {
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        drawPill(ctx, sx0, pillY, `L-Wire (${cells.length} sites)`, style.stroke, dpr, false);
      }
    } else if (state.paintMode === 'loop') {
      const coil = computeHollowCoilCells(
        Math.round(state.boxPreview.x0),
        Math.round(state.boxPreview.y0),
        Math.round(state.boxPreview.x1),
        Math.round(state.boxPreview.y1),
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
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        drawPill(ctx, sx0, pillY, `Hollow Loop (${wSites} × ${hSites})`, style.stroke, dpr, false);
      }
    } else {
      const rawMinX = Math.min(Math.round(state.boxPreview.x0), Math.round(state.boxPreview.x1));
      const rawMaxX = Math.max(Math.round(state.boxPreview.x0), Math.round(state.boxPreview.x1));
      const rawMinY = Math.min(Math.round(state.boxPreview.y0), Math.round(state.boxPreview.y1));
      const rawMaxY = Math.max(Math.round(state.boxPreview.y0), Math.round(state.boxPreview.y1));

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

        const pillText = `${wSites} × ${hSites} sites`;
        const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + rectH + 12 * dpr : sy0 - 12 * dpr;
        drawPill(ctx, sx0 + rectW / 2, pillY, pillText, style.stroke, dpr, false);
      }
    }
  } else if (state.hoverWorld && !state.activeHandle && !state.hoveredHandle) {
    if (state.paintMode === 'stamp' && state.brushVisible) {
      const stampId = state.selectedStamp ?? 'pn-diode';
      const cells = computeStampCells(
        stampId,
        Math.floor(state.hoverWorld.x),
        Math.floor(state.hoverWorld.y),
        state.dopantStride ?? 2,
      );
      const sitePx = camera.state.zoom * dpr;
      ctx.save();
      let minX = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const c of cells) {
        if (c.i < 0 || c.i >= state.scene.width || c.j < 0 || c.j >= state.scene.height) {
          continue;
        }
        if (c.i < minX) minX = c.i;
        if (c.i > maxX) maxX = c.i;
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
        const [sx0, sy0] = worldToCanvas(camera, (minX + maxX + 1) * 0.5, maxY + 1);
        const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + 24 * dpr : sy0 - 12 * dpr;
        drawPill(ctx, sx0, pillY, `Stamp: ${stampId}`, '#38bdf8', dpr, false);
      }
    } else if (state.running && hitTestSwitch(state.scene, state.hoverWorld.x, state.hoverWorld.y)) {
      // Find candidate switch site
      const ci = Math.round(state.hoverWorld.x);
      const cj = Math.round(state.hoverWorld.y);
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

      const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + sitePx + 12 * dpr : sy0 - 12 * dpr;
      drawPill(ctx, sx0 + sitePx / 2, pillY, 'Click to toggle switch', '#f59e0b', dpr, false);
      ctx.restore();
    } else if (state.brushVisible) {
      const fp = computeBrushFootprint(
        state.hoverWorld.x,
        state.hoverWorld.y,
        state.brushSize,
        state.scene.width,
        state.scene.height,
      );

      if (fp.clippedX1 > fp.clippedX0 && fp.clippedY1 > fp.clippedY0) {
        const style = BRUSH_OVERLAY_STYLES[state.selectedBrush] || BRUSH_OVERLAY_STYLES.metal;
        const [sx0, sy0] = worldToCanvas(camera, fp.clippedX0, fp.clippedY1);
        const rectW = (fp.clippedX1 - fp.clippedX0) * camera.state.zoom * dpr;
        const rectH = (fp.clippedY1 - fp.clippedY0) * camera.state.zoom * dpr;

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
        const size = Math.max(1, Math.min(8, Math.round(state.brushSize)));
        const pillText = `${style.label} (${size}×${size})`;
        const pillY = sy0 - 12 * dpr < 15 * dpr ? sy0 + rectH + 12 * dpr : sy0 - 12 * dpr;
        drawPill(ctx, sx0 + rectW / 2, pillY, pillText, style.stroke, dpr, false);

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
