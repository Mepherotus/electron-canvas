/**
 * @module src/ui/workspaceEvents.ts — Canvas pointer gestures, multi-touch pinch-to-zoom, camera pan/zoom, brush painting, probe dragging, and cursor management.
 * @scope
 * - `attachWorkspaceEvents`, `WorkspaceEventsController`, and `WorkspaceEventsOptions` managing canvas-level interaction.
 * - Pointer interaction listeners (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `pointerleave`) on the simulation canvas.
 * - Multi-touch pinch-to-zoom tracking and mouse wheel zoom coordination via `ViewportCamera`.
 * - Brush stroke and box painting coordination with live material updates on `gpuEngine` and undo snapshot triggers on `SimulationSession`.
 * - Probe handle hit-testing and dragging with zoom-aware hit radius (`getProbeHitRadiusSites`).
 * - Canvas cursor resolution (`resolveCanvasCursor`).
 * @anti-scope
 * - Must never execute physics calculations or Poisson potential solves directly;
 * - Must never query UI panel controls or modal dialog DOM elements outside the canvas viewport;
 * - Must never allow probe handle hit-test radius to drop below 24 CSS pixels (48x48 px touch target ceiling per ADR-0014 and AGENTS.md §3);
 * - Must never import from `src/ui/app.ts`.
 * @invariants
 * - WHILE the user drags or hovers over probe handles on the simulation canvas, THE workspaceEvents module SHALL enforce a minimum hit-test radius of `Math.max(1.8, 24 / camera.pixelsPerSite())` world lattice units (>= 48x48 px touch target).
 * - WHEN a pointer down event targets the canvas while `session.allowBrushes().length === 0`, THE workspaceEvents module SHALL permit switch toggling and electrode selection but suppress material paint modifications, falling back to camera panning.
 * - WHEN the pointer moves during an active brush stroke, THE workspaceEvents module SHALL invoke `session.onPaintStroke` (or update box preview) and synchronize updated material arrays to `gpuEngine.updateSiteMaterials`.
 * - WHEN two touch points are detected on the canvas, THE workspaceEvents module SHALL track touch separation distance and invoke `camera.zoomAtScreenPoint` around the touch midpoint.
 * - WHEN wheel events fire on the canvas, THE workspaceEvents module SHALL calculate `wheelZoomFactor` with `preventDefault()` and scale camera zoom around the cursor world position.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import { siteMaterial, MaterialCode } from '../sim/scene.js';
import type { WebGPUEngine } from '../webgpu/engine.js';
import { ViewportCamera, wheelZoomFactor } from './camera.js';
import { SimulationSession } from './sessionController.js';
import { hitTestElectrode, hitTestSwitch } from './painter.js';
import {
  hitTestProbeHandle,
  moveProbeHandle,
  type Probe,
} from './probes.js';
import { resolveCanvasCursor } from './overlay.js';
import { saveStorageState } from './share.js';

/**
 * Zoom-aware probe hit testing radius calculation.
 * Guarantees a minimum 48px touch target diameter (24px radius) in screen space.
 */
export function getProbeHitRadiusSites(pixelsPerSite: number): number {
  return Math.max(1.8, 24 / Math.max(1, pixelsPerSite));
}

export interface WorkspaceEventsOptions {
  canvas: HTMLCanvasElement;
  camera: ViewportCamera;
  session: SimulationSession;
  getGpuEngine?: () => WebGPUEngine | undefined | null;
  rebuildEngines: (fitCamera?: boolean) => Promise<void>;
  syncGpuParams: () => void;
  syncGpuProbes: () => void;
  refreshProbeValues: () => void;
  updateUI: () => void;
  syncPopoverToActiveElectrode: () => void;
  saveStorageState?: () => void;
}

export interface WorkspaceEventsState {
  isPointerDown: boolean;
  activePointerId: number;
  activeProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  hoveredProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  hoverWorldPos: { x: number; y: number } | null;
  lastWorldPos: { x: number; y: number } | null;
  isPanning: boolean;
  lastScreenPos: { x: number; y: number };
  boxStart: { x: number; y: number } | null;
  boxPreview: { x0: number; y0: number; x1: number; y1: number } | null;
}

export interface WorkspaceEventsController {
  readonly state: WorkspaceEventsState;
  getHoverWorldPos(): { x: number; y: number } | null;
  getHoveredProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  getActiveProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  getBoxPreview(): { x0: number; y0: number; x1: number; y1: number } | null;
  getBoxStart(): { x: number; y: number } | null;
  setBoxStart(pt: { x: number; y: number } | null): void;
  setBoxPreview(preview: { x0: number; y0: number; x1: number; y1: number } | null): void;
  updateCanvasCursor(): void;
  destroy(): void;
  detach(): void;
}

/**
 * Attaches pointer, touch gesture, wheel zoom, and probe dragging handlers to the simulation canvas.
 */
export function attachWorkspaceEvents(options: WorkspaceEventsOptions): WorkspaceEventsController {
  const { canvas, camera, session } = options;

  let isPointerDown = false;
  let activePointerId = -1;
  let activeProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null = null;
  let lastWorldPos: { x: number; y: number } | null = null;
  let isPanning = false;
  let lastScreenPos = { x: 0, y: 0 };
  let boxStart: { x: number; y: number } | null = null;
  let boxPreview: { x0: number; y0: number; x1: number; y1: number } | null = null;

  let hoverWorldPos: { x: number; y: number } | null = null;
  let hoveredProbeHandle: { probeId: string; handle: 'a' | 'b' | 'center' } | null = null;

  function updateCanvasCursor(): void {
    if (!canvas) return;
    const isElectrodeHover = Boolean(
      hoverWorldPos &&
        session.selectedBrush !== 'eraser' &&
        hitTestElectrode(session.scene, hoverWorldPos.x, hoverWorldPos.y) > 0,
    );
    const cursor = resolveCanvasCursor({
      isPanning,
      activeHandle: activeProbeHandle !== null,
      hoveredHandle: hoveredProbeHandle !== null,
      isSwitchHoverWhileRunning: Boolean(
        session.running &&
          hoverWorldPos &&
          hitTestSwitch(session.scene, hoverWorldPos.x, hoverWorldPos.y),
      ),
      canPaint: session.allowBrushes().length > 0,
      isElectrodeHover,
    });
    canvas.style.cursor = cursor;
  }

  // Pinch-to-zoom multi-touch tracking
  const activeTouches = new Map<number, { x: number; y: number }>();
  let initialPinchDist = 0;
  let initialPinchZoom = camera.state.zoom;

  const onPointerDown = (e: PointerEvent): void => {
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Safe fallback in environments lacking full capture support
      }
    }
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouches.size === 2) {
      const points = Array.from(activeTouches.values());
      initialPinchDist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      initialPinchZoom = camera.state.zoom;
      return;
    }

    if (e.button === 1 || e.shiftKey || e.altKey) {
      isPanning = true;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const world = camera.screenToWorld(e.clientX, e.clientY, rect);

    // Probe handle hit-test
    const probeHit = session.allowProbes()
      ? hitTestProbeHandle(
          session.probes,
          world.x,
          world.y,
          getProbeHitRadiusSites(camera.pixelsPerSite()),
        )
      : null;
    if (probeHit) {
      isPointerDown = true;
      activePointerId = e.pointerId;
      lastWorldPos = world;
      activeProbeHandle = probeHit;
      updateCanvasCursor();
      return;
    }

    // When no brushes are allowed, guard against accidental painting and allow smooth panning/navigation
    if (session.allowBrushes().length === 0) {
      const action = session.onSiteInteract(world.x, world.y);
      if (action === 'switch-toggled') {
        options.syncGpuParams();
        options.updateUI();
        updateCanvasCursor();
        return;
      } else if (action === 'electrode-selected') {
        options.syncPopoverToActiveElectrode();
        options.updateUI();
        updateCanvasCursor();
        return;
      }
      isPanning = true;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    isPointerDown = true;
    activePointerId = e.pointerId;
    lastWorldPos = world;

    if (session.paintMode === 'box') {
      const ci = Math.round(world.x);
      const cj = Math.round(world.y);
      const centerMat = siteMaterial(session.scene, ci, cj);
      if (
        session.selectedBrush !== 'eraser' &&
        (centerMat === MaterialCode.ContactPlus || centerMat === MaterialCode.ContactMinus)
      ) {
        const electrodeId = hitTestElectrode(session.scene, world.x, world.y);
        if (electrodeId > 0) {
          session.activeElectrodeId = electrodeId;
          options.syncPopoverToActiveElectrode();
          options.updateUI();
          updateCanvasCursor();
          return;
        }
      }

      if (session.running && hitTestSwitch(session.scene, world.x, world.y)) {
        session.setSwitchOpen(!session.scene.switchOpen);
        options.syncGpuParams();
        options.updateUI();
        updateCanvasCursor();
        return;
      }

      if (session.selectedBrush !== 'eraser') {
        const electrodeId = hitTestElectrode(session.scene, world.x, world.y);
        if (electrodeId > 0) {
          session.activeElectrodeId = electrodeId;
          options.syncPopoverToActiveElectrode();
          options.updateUI();
          updateCanvasCursor();
          return;
        }
      }

      boxStart = world;
      boxPreview = { x0: world.x, y0: world.y, x1: world.x, y1: world.y };
      updateCanvasCursor();
      return;
    }

    session.beginStroke();

    // Site interaction / switch toggle, electrode popover, or paint stroke
    const action = session.onSiteInteract(world.x, world.y);
    if (action === 'switch-toggled') {
      options.syncGpuParams();
      options.updateUI();
    } else if (action === 'electrode-selected') {
      session.endStroke();
      options.syncPopoverToActiveElectrode();
      options.updateUI();
      return;
    } else if (action === 'painted') {
      const gpu = options.getGpuEngine?.();
      if (gpu) {
        gpu.updateSiteMaterials(session.scene.materials);
      }
      options.updateUI();
    }
    updateCanvasCursor();
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch-to-zoom
    if (activeTouches.size === 2) {
      const points = Array.from(activeTouches.values());
      const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (initialPinchDist > 0 && dist > 0) {
        const factor = dist / initialPinchDist;
        const midX = (points[0].x + points[1].x) * 0.5;
        const midY = (points[0].y + points[1].y) * 0.5;
        const rect = canvas.getBoundingClientRect();
        camera.zoomAtScreenPoint(
          factor,
          midX,
          midY,
          session.scene.width,
          session.scene.height,
          rect,
        );
        initialPinchDist = dist;
      }
      return;
    }

    if (isPanning) {
      const dx = e.clientX - lastScreenPos.x;
      const dy = e.clientY - lastScreenPos.y;
      camera.panByScreenDelta(dx, dy, session.scene.width, session.scene.height);
      lastScreenPos = { x: e.clientX, y: e.clientY };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const world = camera.screenToWorld(e.clientX, e.clientY, rect);
    hoverWorldPos = world;

    if (!isPointerDown) {
      if (session.allowProbes()) {
        hoveredProbeHandle = hitTestProbeHandle(
          session.probes,
          world.x,
          world.y,
          getProbeHitRadiusSites(camera.pixelsPerSite()),
        );
      } else {
        hoveredProbeHandle = null;
      }
      updateCanvasCursor();
      return;
    }

    if (activeProbeHandle) {
      const probe = session.probes.find((p) => p.id === activeProbeHandle!.probeId);
      if (probe) {
        moveProbeHandle(
          probe,
          activeProbeHandle.handle,
          world.x,
          world.y,
          session.scene.width,
          session.scene.height,
        );
        options.syncGpuProbes();
        options.refreshProbeValues();
      }
      updateCanvasCursor();
      return;
    }

    if (session.allowBrushes().length === 0) {
      lastWorldPos = world;
      updateCanvasCursor();
      return;
    }

    if (lastWorldPos) {
      if (session.paintMode === 'box') {
        if (boxPreview) {
          boxPreview.x1 = world.x;
          boxPreview.y1 = world.y;
        }
      } else {
        const changed = session.onPaintStroke(
          lastWorldPos.x,
          lastWorldPos.y,
          world.x,
          world.y,
        );
        if (changed) {
          const gpu = options.getGpuEngine?.();
          if (gpu) {
            gpu.updateSiteMaterials(session.scene.materials);
          }
          options.updateUI();
        }
      }
    }
    lastWorldPos = world;
    updateCanvasCursor();
  };

  const onPointerUpOrCancel = async (e: PointerEvent): Promise<void> => {
    activeTouches.delete(e.pointerId);
    if (e.pointerId === activePointerId) {
      session.endStroke();
      const wasDraggingProbe = activeProbeHandle !== null;
      isPointerDown = false;
      activePointerId = -1;
      activeProbeHandle = null;
      lastWorldPos = null;

      if (session.paintMode === 'box' && boxStart) {
        const rect = canvas.getBoundingClientRect();
        const world = camera.screenToWorld(e.clientX, e.clientY, rect);
        const changed = session.onPaintBox(
          boxStart.x,
          boxStart.y,
          world.x,
          world.y,
        );
        if (changed) {
          const gpu = options.getGpuEngine?.();
          if (gpu) {
            gpu.updateSiteMaterials(session.scene.materials);
          }
        }
        boxStart = null;
        boxPreview = null;
        options.updateUI();
      }

      updateCanvasCursor();
      if (wasDraggingProbe) {
        if (options.saveStorageState) {
          options.saveStorageState();
        } else {
          saveStorageState(session.toSerializedState());
        }
      }
      if (session.sceneDirtyForRebuild) {
        await options.rebuildEngines(false);
      }
    }
    if (activeTouches.size === 0) {
      isPanning = false;
      initialPinchDist = 0;
      updateCanvasCursor();
    } else if (activeTouches.size < 2) {
      initialPinchDist = 0;
    }
  };

  const onPointerLeave = (): void => {
    hoverWorldPos = null;
    hoveredProbeHandle = null;
    updateCanvasCursor();
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = wheelZoomFactor(e.deltaY, e.deltaMode, e.ctrlKey);
    camera.zoomAtScreenPoint(
      factor,
      e.clientX,
      e.clientY,
      session.scene.width,
      session.scene.height,
      rect,
    );
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUpOrCancel);
  canvas.addEventListener('pointercancel', onPointerUpOrCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const controller: WorkspaceEventsController = {
    get state(): WorkspaceEventsState {
      return {
        isPointerDown,
        activePointerId,
        activeProbeHandle,
        hoveredProbeHandle,
        hoverWorldPos,
        lastWorldPos,
        isPanning,
        lastScreenPos,
        boxStart,
        boxPreview,
      };
    },
    getHoverWorldPos(): { x: number; y: number } | null {
      return hoverWorldPos;
    },
    getHoveredProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null {
      return hoveredProbeHandle;
    },
    getActiveProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null {
      return activeProbeHandle;
    },
    getBoxPreview(): { x0: number; y0: number; x1: number; y1: number } | null {
      return boxPreview;
    },
    getBoxStart(): { x: number; y: number } | null {
      return boxStart;
    },
    setBoxStart(pt: { x: number; y: number } | null): void {
      boxStart = pt;
    },
    setBoxPreview(preview: { x0: number; y0: number; x1: number; y1: number } | null): void {
      boxPreview = preview;
    },
    updateCanvasCursor,
    destroy(): void {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUpOrCancel);
      canvas.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
    },
    detach(): void {
      this.destroy();
    },
  };

  return controller;
}
