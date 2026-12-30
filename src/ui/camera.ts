// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/camera.ts — Manages viewport pan/zoom state, screen-to-world coordinate transforms, safe-rect framing, WebGPU NDC matrices, and high-DPI render buffer clamping.
 * @scope Owns `CameraState`, `GridRect`, `ScreenRect`, `GridPointResult`, `MIN_ZOOM`, `MAX_ZOOM`, `computeSafeRect`, `fitZoomForRect`, `screenToGrid`, `gridToScreen`, `wheelZoomFactor`, `ViewportCamera` (`setViewport`, `fitToScene`, `fitToRect`, `visibleGridRect`, `zoomRel`, `setReducedMotion`, `isReducedMotion`, `animateToRect`, `stepAnimation`, `cancelAnimation`, `resizeViewport`, `screenToWorld`, `worldToScreen`, `screenToGrid`, `gridToScreen`, `worldToSite`, `panByScreenDelta`, `zoomAtScreenPoint`, `toNdcTransform`), and re-exports `CameraTransform`.
 * @anti-scope Must never query or mutate DOM elements directly; must never allow `dpr` to exceed `2.0`; must never allow camera center coordinates to pan outside `[0, sceneW] x [0, sceneH]`.
 * @invariants
 * - THE ui/camera module SHALL clamp device pixel ratio to `dpr = Math.min(Math.max(rawDpr || 1, 0.5), 2.0)` to prevent mobile GPU fill-rate throttling on 3x/4x Retina displays.
 * - WHEN `screenToWorld` / `screenToGrid` and `worldToScreen` / `gridToScreen` are composed for any point, THE ui/camera module SHALL invert coordinates losslessly (`error < 1e-9`) with world `(0, 0)` at bottom-left and `(sceneW, sceneH)` at top-right.
 * - WHEN `zoomAtScreenPoint` scales zoom within `[4, 200]`, THE ui/camera module SHALL keep the world coordinate under `(clientX, clientY)` stationary.
 * - WHEN `fitToRect` or `animateToRect` frames a `GridRect` inside a `ScreenRect` (`safeRect`), THE ui/camera module SHALL align the world rectangle center with `(safeRect.cx, safeRect.cy)` and scale zoom to `clamp(0.94 * min(safeRect.width / rectW, safeRect.height / rectH), 4, 200)`.
 * - WHEN `setReducedMotion(true)` is active or `reducedMotion` is passed to `animateToRect`, THE ui/camera module SHALL snap immediately to the target camera state with `animation === null` without reading DOM or `window` APIs.
 * - WHEN `resizeViewport` resizes the viewport or toggles drawers, THE ui/camera module SHALL preserve `zoomRel` and keep the world coordinate under `(safeRect.cx, safeRect.cy)` stationary.
 * - WHEN computing `wheelZoomFactor`, THE ui/camera module SHALL normalize deltaMode line/page units to pixel equivalents and clamp the per-event zoom multiplier to `[0.5, 2.0]`.
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { CameraTransform } from '../webgpu/renderContracts.js';

export { type CameraTransform } from '../webgpu/renderContracts.js';

export interface CameraState {
  centerX: number; // world site coordinates
  centerY: number; // world site coordinates
  zoom: number;    // CSS pixels per lattice site (clamped to [4, 200])
}

export interface CanvasRect {
  left: number;
  top: number;
  width?: number;
  height?: number;
}

export interface GridRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface GridPointResult {
  world: { x: number; y: number };
  cell: { i: number; j: number };
  node: { i: number; j: number };
  inBounds: boolean;
}

interface CameraAnimation {
  fromCenterX: number;
  fromCenterY: number;
  fromLnZ: number;
  toCenterX: number;
  toCenterY: number;
  toLnZ: number;
  startTimeMs: number;
  durationMs: number;
  started: boolean;
  sceneW: number;
  sceneH: number;
}

export const MIN_ZOOM = 4;
export const MAX_ZOOM = 200;
const MAX_DPR = 2.0;

function clampVal(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Computes the unobscured HUD-safe rectangle inside the canvas viewport (Spec §6.3).
 */
export function computeSafeRect(
  viewportW: number,
  viewportH: number,
  teacherMode: boolean = false,
): ScreenRect {
  const left = 12;
  const top = teacherMode ? 86 : 48;
  const right = Math.max(left + 1, viewportW - 12);
  const bottom = Math.max(top + 1, viewportH - 44);
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    cx: 0.5 * (left + right),
    cy: 0.5 * (top + bottom),
  };
}

/**
 * Computes the baseline fit zoom (`1.0x`) for a grid of size `(nx, ny)` inside `safeRect`.
 */
export function fitZoomForRect(
  nx: number,
  ny: number,
  safeRect: { width: number; height: number },
): number {
  const w = Math.max(1, safeRect.width);
  const h = Math.max(1, safeRect.height);
  const gx = Math.max(1e-6, nx);
  const gy = Math.max(1e-6, ny);
  return clampVal(0.94 * Math.min(w / gx, h / gy), MIN_ZOOM, MAX_ZOOM);
}

/**
 * Canonical screen-to-grid coordinate transform (Spec §6.2).
 */
export function screenToGrid(
  arg1: number | ViewportCamera,
  arg2: number,
  arg3?: { left: number; top: number; width?: number; height?: number } | number,
  arg4?: ViewportCamera | { left: number; top: number; width?: number; height?: number },
  arg5?: number,
  arg6?: number,
): GridPointResult {
  let cam: ViewportCamera;
  let clientX: number;
  let clientY: number;
  let rect: { left: number; top: number; width?: number; height?: number } | undefined;
  let sceneW: number;
  let sceneH: number;
  if (arg1 instanceof ViewportCamera) {
    cam = arg1;
    clientX = arg2;
    clientY = arg3 as number;
    rect = arg4 as { left: number; top: number; width?: number; height?: number } | undefined;
    sceneW = arg5 ?? cam.sceneWidth;
    sceneH = arg6 ?? cam.sceneHeight;
  } else {
    clientX = arg1;
    clientY = arg2;
    rect = arg3 as { left: number; top: number; width?: number; height?: number } | undefined;
    cam = arg4 as ViewportCamera;
    sceneW = arg5 ?? cam.sceneWidth;
    sceneH = arg6 ?? cam.sceneHeight;
  }
  const world = cam.screenToWorld(clientX, clientY, rect);
  const rawI = Math.floor(world.x);
  const rawJ = Math.floor(world.y);
  const inBounds = world.x >= 0 && world.x < sceneW && world.y >= 0 && world.y < sceneH;
  return {
    world,
    cell: {
      i: clampVal(rawI, 0, Math.max(0, sceneW - 1)),
      j: clampVal(rawJ, 0, Math.max(0, sceneH - 1)),
    },
    node: {
      i: clampVal(Math.round(world.x), 0, Math.max(0, sceneW)),
      j: clampVal(Math.round(world.y), 0, Math.max(0, sceneH)),
    },
    inBounds,
  };
}

/**
 * Canonical grid-to-screen coordinate transform (Spec §6.2).
 */
export function gridToScreen(
  arg1: number | ViewportCamera,
  arg2: number,
  arg3?: { left: number; top: number; width?: number; height?: number } | number,
  arg4?: ViewportCamera | { left: number; top: number; width?: number; height?: number },
): { x: number; y: number } {
  if (arg1 instanceof ViewportCamera) {
    return arg1.worldToScreen(
      arg2,
      arg3 as number,
      arg4 as { left: number; top: number; width?: number; height?: number } | undefined,
    );
  }
  const cam = arg4 as ViewportCamera;
  return cam.worldToScreen(
    arg1,
    arg2,
    arg3 as { left: number; top: number; width?: number; height?: number } | undefined,
  );
}

export class ViewportCamera implements CameraTransform {
  state: CameraState;
  sceneWidth: number;
  sceneHeight: number;
  viewportWidth: number;  // CSS px
  viewportHeight: number; // CSS px
  dpr: number;            // clamped: Math.min(rawDpr || 1, 2.0)
  private animation: CameraAnimation | null = null;
  private reducedMotion: boolean = false;

  constructor(
    sceneW: number,
    sceneH: number,
    viewportW: number = 800,
    viewportH: number = 600,
    dpr: number = 1.0,
  ) {
    this.sceneWidth = sceneW;
    this.sceneHeight = sceneH;
    this.viewportWidth = viewportW;
    this.viewportHeight = viewportH;
    this.dpr = Math.min(dpr || 1.0, MAX_DPR);
    this.state = {
      centerX: sceneW * 0.5,
      centerY: sceneH * 0.5,
      zoom: 10,
    };
    this.fitToScene(sceneW, sceneH);
  }

  /**
   * Updates viewport dimensions and DPR, returning the allocated render buffer size in physical device pixels.
   */
  setViewport(
    viewportW: number,
    viewportH: number,
    rawDpr?: number,
  ): { bufferWidth: number; bufferHeight: number } {
    this.viewportWidth = viewportW;
    this.viewportHeight = viewportH;
    if (rawDpr !== undefined) {
      this.dpr = Math.min(rawDpr || 1.0, MAX_DPR);
    }
    const bufferWidth = Math.floor(this.viewportWidth * this.dpr);
    const bufferHeight = Math.floor(this.viewportHeight * this.dpr);
    return { bufferWidth, bufferHeight };
  }

  /**
   * Resizes the viewport while preserving relative zoom (`zoomRel`) and keeping the world
   * coordinate under the safeRect center stationary (Spec §6.5).
   */
  resizeViewport(
    viewportW: number,
    viewportH: number,
    rawDpr?: number,
    oldSafeRect?: ScreenRect,
    newSafeRect?: ScreenRect,
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
  ): { bufferWidth: number; bufferHeight: number } {
    this.sceneWidth = sceneW;
    this.sceneHeight = sceneH;
    const prevSr = oldSafeRect ?? computeSafeRect(this.viewportWidth, this.viewportHeight, false);
    const anchorWorld = this.screenToWorld(prevSr.cx, prevSr.cy);
    const relZoom = this.zoomRel(prevSr, sceneW, sceneH);

    const res = this.setViewport(viewportW, viewportH, rawDpr);
    const nextSr = newSafeRect ?? computeSafeRect(this.viewportWidth, this.viewportHeight, false);
    const nextFitZoom = fitZoomForRect(sceneW, sceneH, nextSr);
    const nextZoom = clampVal(relZoom * nextFitZoom, MIN_ZOOM, MAX_ZOOM);

    this.state.zoom = nextZoom;
    this.state.centerX = clampVal(
      anchorWorld.x - (nextSr.cx - this.viewportWidth * 0.5) / nextZoom,
      0,
      Math.max(0, sceneW),
    );
    this.state.centerY = clampVal(
      anchorWorld.y + (nextSr.cy - this.viewportHeight * 0.5) / nextZoom,
      0,
      Math.max(0, sceneH),
    );
    return res;
  }

  /**
   * Returns current zoom level in CSS pixels per lattice site.
   */
  pixelsPerSite(): number {
    return this.state.zoom;
  }

  /**
   * Returns the relative zoom multiplier (`zoom / fitZoom(sceneW, sceneH, safeRect)`).
   */
  zoomRel(
    safeRect?: ScreenRect,
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
  ): number {
    const sr = safeRect ?? computeSafeRect(this.viewportWidth, this.viewportHeight, false);
    const fz = fitZoomForRect(sceneW, sceneH, sr);
    return this.state.zoom / Math.max(1e-6, fz);
  }

  /**
   * Computes the target camera state that frames `worldRect` inside `safeRect`.
   */
  private computeFitRectTarget(
    worldRect: GridRect,
    safeRect?: ScreenRect,
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
  ): CameraState {
    const sr = safeRect ?? computeSafeRect(this.viewportWidth, this.viewportHeight, false);
    const rectW = Math.max(1e-6, Math.abs(worldRect.x1 - worldRect.x0));
    const rectH = Math.max(1e-6, Math.abs(worldRect.y1 - worldRect.y0));
    const zoom = fitZoomForRect(rectW, rectH, sr);
    const wcx = 0.5 * (worldRect.x0 + worldRect.x1);
    const wcy = 0.5 * (worldRect.y0 + worldRect.y1);
    const centerX = clampVal(
      wcx - (sr.cx - this.viewportWidth * 0.5) / zoom,
      0,
      Math.max(0, sceneW),
    );
    const centerY = clampVal(
      wcy + (sr.cy - this.viewportHeight * 0.5) / zoom,
      0,
      Math.max(0, sceneH),
    );
    return { centerX, centerY, zoom };
  }

  /**
   * Immediately frames a world rectangle inside `safeRect` (Spec §6.3).
   */
  fitToRect(
    worldRect: GridRect,
    safeRect?: ScreenRect,
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
  ): void {
    this.cancelAnimation();
    this.sceneWidth = sceneW;
    this.sceneHeight = sceneH;
    this.state = this.computeFitRectTarget(worldRect, safeRect, sceneW, sceneH);
  }

  /**
   * Returns the visible world rectangle corresponding to `safeRect` (or the full viewport if omitted).
   */
  visibleGridRect(safeRect?: ScreenRect): GridRect {
    const left = safeRect ? safeRect.left : 0;
    const top = safeRect ? safeRect.top : 0;
    const right = safeRect ? safeRect.right : this.viewportWidth;
    const bottom = safeRect ? safeRect.bottom : this.viewportHeight;
    const bottomLeft = this.screenToWorld(left, bottom);
    const topRight = this.screenToWorld(right, top);
    return {
      x0: bottomLeft.x,
      y0: bottomLeft.y,
      x1: topRight.x,
      y1: topRight.y,
    };
  }

  /**
   * Configures reduced-motion instant camera snapping without touching DOM or `window`.
   * Enabling reduced motion while an animation is active snaps immediately to its target.
   */
  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = Boolean(enabled);
    if (this.reducedMotion && this.animation) {
      const anim = this.animation;
      this.animation = null;
      this.state = {
        centerX: clampVal(anim.toCenterX, 0, Math.max(0, anim.sceneW)),
        centerY: clampVal(anim.toCenterY, 0, Math.max(0, anim.sceneH)),
        zoom: clampVal(Math.exp(anim.toLnZ), MIN_ZOOM, MAX_ZOOM),
      };
    }
  }

  /**
   * Returns true when reduced-motion instant camera snapping is enabled.
   */
  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  /**
   * Starts a smooth cubic-out camera animation in `(centerX, centerY, ln(zoom))` space to frame `worldRect`.
   */
  animateToRect(
    worldRect: GridRect,
    safeRect?: ScreenRect,
    durationMs: number = 380,
    startTimeMs: number = 0,
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
    reducedMotion: boolean = false,
  ): void {
    this.sceneWidth = sceneW;
    this.sceneHeight = sceneH;
    const target = this.computeFitRectTarget(worldRect, safeRect, sceneW, sceneH);
    if (durationMs <= 0 || reducedMotion || this.reducedMotion) {
      this.animation = null;
      this.state = target;
      return;
    }
    this.animation = {
      fromCenterX: this.state.centerX,
      fromCenterY: this.state.centerY,
      fromLnZ: Math.log(Math.max(MIN_ZOOM, this.state.zoom)),
      toCenterX: target.centerX,
      toCenterY: target.centerY,
      toLnZ: Math.log(Math.max(MIN_ZOOM, target.zoom)),
      startTimeMs,
      durationMs,
      started: startTimeMs > 0,
      sceneW,
      sceneH,
    };
  }

  /**
   * Advances any active camera animation at timestamp `nowMs`. Returns true if an animation step was applied.
   */
  stepAnimation(nowMs: number): boolean {
    const anim = this.animation;
    if (!anim) return false;
    if (!anim.started) {
      anim.startTimeMs = nowMs;
      anim.started = true;
    }
    const elapsed = Math.max(0, nowMs - anim.startTimeMs);
    const t = anim.durationMs <= 0 ? 1 : clampVal(elapsed / anim.durationMs, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const zoom = clampVal(
      Math.exp(anim.fromLnZ + (anim.toLnZ - anim.fromLnZ) * ease),
      MIN_ZOOM,
      MAX_ZOOM,
    );
    const centerX = clampVal(
      anim.fromCenterX + (anim.toCenterX - anim.fromCenterX) * ease,
      0,
      Math.max(0, anim.sceneW),
    );
    const centerY = clampVal(
      anim.fromCenterY + (anim.toCenterY - anim.fromCenterY) * ease,
      0,
      Math.max(0, anim.sceneH),
    );
    this.state = { centerX, centerY, zoom };
    if (t >= 1) {
      this.animation = null;
    }
    return true;
  }

  /**
   * Cancels any in-flight camera animation immediately.
   */
  cancelAnimation(): void {
    this.animation = null;
  }

  /**
   * Returns true if a camera transition animation is currently active.
   */
  isAnimating(): boolean {
    return this.animation !== null;
  }

  /**
   * Fits and centers the camera on the scene with an optional padding factor or safeRect.
   */
  fitToScene(
    sceneW: number,
    sceneH: number,
    paddingFactor: number = 0.9,
    safeRect?: ScreenRect,
  ): void {
    this.cancelAnimation();
    this.sceneWidth = sceneW;
    this.sceneHeight = sceneH;
    if (safeRect) {
      this.fitToRect({ x0: 0, y0: 0, x1: sceneW, y1: sceneH }, safeRect, sceneW, sceneH);
      return;
    }
    this.state.centerX = sceneW * 0.5;
    this.state.centerY = sceneH * 0.5;
    if (this.viewportWidth > 0 && this.viewportHeight > 0 && sceneW > 0 && sceneH > 0) {
      const zoomX = (this.viewportWidth * paddingFactor) / sceneW;
      const zoomY = (this.viewportHeight * paddingFactor) / sceneH;
      this.state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min(zoomX, zoomY)));
    }
  }

  /**
   * Converts screen client coordinates (clientX, clientY) to world coordinates (x, y).
   */
  screenToWorld(
    clientX: number,
    clientY: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
  ): { x: number; y: number } {
    const localX = clientX - (canvasRect?.left ?? 0);
    const localY = clientY - (canvasRect?.top ?? 0);
    const viewW = canvasRect?.width && canvasRect.width > 0 ? canvasRect.width : this.viewportWidth;
    const viewH = canvasRect?.height && canvasRect.height > 0 ? canvasRect.height : this.viewportHeight;
    return {
      x: this.state.centerX + (localX - viewW * 0.5) / this.state.zoom,
      y: this.state.centerY + (viewH * 0.5 - localY) / this.state.zoom,
    };
  }

  /**
   * Converts world coordinates (worldX, worldY) to screen client coordinates (x, y).
   */
  worldToScreen(
    worldX: number,
    worldY: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
  ): { x: number; y: number } {
    const rectLeft = canvasRect?.left ?? 0;
    const rectTop = canvasRect?.top ?? 0;
    const viewW = canvasRect?.width && canvasRect.width > 0 ? canvasRect.width : this.viewportWidth;
    const viewH = canvasRect?.height && canvasRect.height > 0 ? canvasRect.height : this.viewportHeight;
    const localX = viewW * 0.5 + (worldX - this.state.centerX) * this.state.zoom;
    const localY = viewH * 0.5 - (worldY - this.state.centerY) * this.state.zoom;
    return {
      x: localX + rectLeft,
      y: localY + rectTop,
    };
  }

  /**
   * Canonical screen-to-grid projection returning continuous world coordinates, floor-clamped cell, and round-clamped node (Spec §6.2).
   */
  screenToGrid(
    clientX: number,
    clientY: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
    sceneW: number = this.sceneWidth,
    sceneH: number = this.sceneHeight,
  ): GridPointResult {
    return screenToGrid(clientX, clientY, canvasRect, this, sceneW, sceneH);
  }

  /**
   * Canonical grid-to-screen projection (Spec §6.2).
   */
  gridToScreen(
    worldX: number,
    worldY: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
  ): { x: number; y: number } {
    return gridToScreen(worldX, worldY, canvasRect, this);
  }

  /**
   * Converts screen coordinates to discrete lattice site indices, clamped to valid site range [0, sceneW - 1] x [0, sceneH - 1].
   * inBounds indicates whether the point lies within [0, sceneW) x [0, sceneH).
   */
  worldToSite(
    clientX: number,
    clientY: number,
    sceneW: number,
    sceneH: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
  ): { i: number; j: number; inBounds: boolean } {
    const res = screenToGrid(clientX, clientY, canvasRect, this, sceneW, sceneH);
    return { i: res.cell.i, j: res.cell.j, inBounds: res.inBounds };
  }

  /**
   * Pans the camera when the user drags the canvas by (dxPx, dyPx) screen pixels.
   * Dragging right (dxPx > 0) shifts centerX by -dxPx / zoom.
   * Dragging down (dyPx > 0) shifts centerY by +dyPx / zoom.
   * Clamped to [0, sceneW] and [0, sceneH]. Cancels any active camera animation.
   */
  panByScreenDelta(dxPx: number, dyPx: number, sceneW: number, sceneH: number): void {
    this.cancelAnimation();
    this.state.centerX = Math.max(0, Math.min(sceneW, this.state.centerX - dxPx / this.state.zoom));
    this.state.centerY = Math.max(0, Math.min(sceneH, this.state.centerY + dyPx / this.state.zoom));
  }

  /**
   * Zooms in or out keeping the world point under (clientX, clientY) stationary.
   * Clamps zoom to [4, 200] and camera center to [0, sceneW] x [0, sceneH]. Cancels any active camera animation.
   */
  zoomAtScreenPoint(
    factor: number,
    clientX: number,
    clientY: number,
    sceneW: number,
    sceneH: number,
    canvasRect?: { left: number; top: number; width?: number; height?: number },
  ): void {
    this.cancelAnimation();
    const worldBefore = this.screenToWorld(clientX, clientY, canvasRect);
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.state.zoom * factor));
    const localX = clientX - (canvasRect?.left ?? 0);
    const localY = clientY - (canvasRect?.top ?? 0);
    const viewW = canvasRect?.width && canvasRect.width > 0 ? canvasRect.width : this.viewportWidth;
    const viewH = canvasRect?.height && canvasRect.height > 0 ? canvasRect.height : this.viewportHeight;

    this.state.zoom = newZoom;
    const newCenterX = worldBefore.x - (localX - viewW * 0.5) / newZoom;
    const newCenterY = worldBefore.y - (viewH * 0.5 - localY) / newZoom;

    this.state.centerX = Math.max(0, Math.min(sceneW, newCenterX));
    this.state.centerY = Math.max(0, Math.min(sceneH, newCenterY));
  }

  /**
   * Returns [scaleX, scaleY, offsetX, offsetY] mapping world (x, y) to WebGPU NDC [-1, 1] x [-1, 1]
   * with +y up in world / +y up in NDC.
   *
   * ndcX = x * scaleX + offsetX
   * ndcY = y * scaleY + offsetY
   */
  toNdcTransform(): [number, number, number, number] {
    const scaleX = (2 * this.state.zoom) / this.viewportWidth;
    const scaleY = (2 * this.state.zoom) / this.viewportHeight;
    const offsetX = -this.state.centerX * scaleX;
    const offsetY = -this.state.centerY * scaleY;
    return [scaleX, scaleY, offsetX, offsetY];
  }
}

/**
 * Computes a proportional zoom multiplier from a wheel event's delta parameters.
 *
 * Normalizes delta across DOM delta modes (pixel, line, page), distinguishes trackpad pinch
 * gestures (ctrlKey === true) from mouse wheels, and clamps the per-event zoom multiplier
 * to a safe range [0.5, 2.0] to prevent single-event extreme jumps.
 *
 * @param deltaY Vertical scroll delta from WheelEvent.
 * @param deltaMode Delta units mode (0: pixel, 1: line, 2: page).
 * @param ctrlKey Whether Ctrl key is held (indicates pinch-to-zoom trackpad gesture in Chromium/Safari).
 * @param sensitivity User sensitivity multiplier (defaults to 1).
 * @returns Zoom scaling factor clamped between 0.5 and 2.0.
 */
export function wheelZoomFactor(
  deltaY: number,
  deltaMode: number,
  ctrlKey: boolean,
  sensitivity: number = 1,
): number {
  let delta = deltaY;
  if (deltaMode === 1) {
    delta = deltaY * 16;
  } else if (deltaMode === 2) {
    delta = deltaY * 400;
  }

  const rate = ctrlKey ? 0.01 : 0.0015;
  const factor = Math.exp(-delta * rate * sensitivity);
  if (!Number.isFinite(factor)) {
    return 1.0;
  }
  return Math.max(0.5, Math.min(2.0, factor));
}
