/**
 * @module src/ui/camera.ts — Manages viewport pan/zoom state, screen-to-world coordinate transforms, WebGPU NDC matrices, and high-DPI render buffer clamping.
 * @scope Owns `CameraState`, `wheelZoomFactor`, `ViewportCamera` (`setViewport`, `fitToScene`, `screenToWorld`, `worldToScreen`, `worldToSite`, `panByScreenDelta`, `zoomAtScreenPoint`, `toNdcTransform`), and re-exports `CameraTransform`.
 * @anti-scope Must never query or mutate DOM elements directly; must never allow `dpr` to exceed `2.0`; must never allow camera center coordinates to pan outside `[0, sceneW] x [0, sceneH]`.
 * @invariants
 * - THE ui/camera module SHALL clamp device pixel ratio to `dpr = Math.min(Math.max(rawDpr || 1, 0.5), 2.0)` to prevent mobile GPU fill-rate throttling on 3x/4x Retina displays.
 * - WHEN `screenToWorld` and `worldToScreen` are composed for any point, THE ui/camera module SHALL invert coordinates losslessly (`error < 1e-9`) with world `(0, 0)` at bottom-left and `(sceneW, sceneH)` at top-right.
 * - WHEN `zoomAtScreenPoint` scales zoom within `[4, 120]`, THE ui/camera module SHALL keep the world coordinate under `(clientX, clientY)` stationary.
 * - WHEN computing `wheelZoomFactor`, THE ui/camera module SHALL normalize deltaMode line/page units to pixel equivalents and clamp the per-event zoom multiplier to `[0.5, 2.0]`.
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { CameraTransform } from '../webgpu/renderContracts.js';

export { type CameraTransform } from '../webgpu/renderContracts.js';

export interface CameraState {
  centerX: number; // world site coordinates
  centerY: number; // world site coordinates
  zoom: number;    // CSS pixels per lattice site (clamped to [4, 120])
}

const MIN_ZOOM = 4;
const MAX_ZOOM = 120;
const MAX_DPR = 2.0;

export class ViewportCamera implements CameraTransform {
  state: CameraState;
  viewportWidth: number;  // CSS px
  viewportHeight: number; // CSS px
  dpr: number;            // clamped: Math.min(rawDpr || 1, 2.0)

  constructor(
    sceneW: number,
    sceneH: number,
    viewportW: number = 800,
    viewportH: number = 600,
    dpr: number = 1.0,
  ) {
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
   * Returns current zoom level in CSS pixels per lattice site.
   */
  pixelsPerSite(): number {
    return this.state.zoom;
  }

  /**
   * Fits and centers the camera on the scene with an optional padding factor.
   */
  fitToScene(sceneW: number, sceneH: number, paddingFactor: number = 0.9): void {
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
    canvasRect?: { left: number; top: number },
  ): { x: number; y: number } {
    const localX = clientX - (canvasRect?.left ?? 0);
    const localY = clientY - (canvasRect?.top ?? 0);
    return {
      x: this.state.centerX + (localX - this.viewportWidth * 0.5) / this.state.zoom,
      y: this.state.centerY + (this.viewportHeight * 0.5 - localY) / this.state.zoom,
    };
  }

  /**
   * Converts world coordinates (worldX, worldY) to screen client coordinates (x, y).
   */
  worldToScreen(
    worldX: number,
    worldY: number,
    canvasRect?: { left: number; top: number },
  ): { x: number; y: number } {
    const rectLeft = canvasRect?.left ?? 0;
    const rectTop = canvasRect?.top ?? 0;
    const localX = this.viewportWidth * 0.5 + (worldX - this.state.centerX) * this.state.zoom;
    const localY = this.viewportHeight * 0.5 - (worldY - this.state.centerY) * this.state.zoom;
    return {
      x: localX + rectLeft,
      y: localY + rectTop,
    };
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
    canvasRect?: { left: number; top: number },
  ): { i: number; j: number; inBounds: boolean } {
    const { x, y } = this.screenToWorld(clientX, clientY, canvasRect);
    const inBounds = x >= 0 && x < sceneW && y >= 0 && y < sceneH;
    const i = Math.max(0, Math.min(sceneW - 1, Math.floor(x)));
    const j = Math.max(0, Math.min(sceneH - 1, Math.floor(y)));
    return { i, j, inBounds };
  }

  /**
   * Pans the camera when the user drags the canvas by (dxPx, dyPx) screen pixels.
   * Dragging right (dxPx > 0) shifts centerX by -dxPx / zoom.
   * Dragging down (dyPx > 0) shifts centerY by +dyPx / zoom.
   * Clamped to [0, sceneW] and [0, sceneH].
   */
  panByScreenDelta(dxPx: number, dyPx: number, sceneW: number, sceneH: number): void {
    this.state.centerX = Math.max(0, Math.min(sceneW, this.state.centerX - dxPx / this.state.zoom));
    this.state.centerY = Math.max(0, Math.min(sceneH, this.state.centerY + dyPx / this.state.zoom));
  }

  /**
   * Zooms in or out keeping the world point under (clientX, clientY) stationary.
   * Clamps zoom to [4, 120] and camera center to [0, sceneW] x [0, sceneH].
   */
  zoomAtScreenPoint(
    factor: number,
    clientX: number,
    clientY: number,
    sceneW: number,
    sceneH: number,
    canvasRect?: { left: number; top: number },
  ): void {
    const worldBefore = this.screenToWorld(clientX, clientY, canvasRect);
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.state.zoom * factor));
    const localX = clientX - (canvasRect?.left ?? 0);
    const localY = clientY - (canvasRect?.top ?? 0);

    this.state.zoom = newZoom;
    const newCenterX = worldBefore.x - (localX - this.viewportWidth * 0.5) / newZoom;
    const newCenterY = worldBefore.y - (this.viewportHeight * 0.5 - localY) / newZoom;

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
