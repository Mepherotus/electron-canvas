// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/workspaceEvents.ts — Unified 6-tier PointerArbiter for canvas pointer gestures, multi-touch pinch-to-zoom, camera pan/zoom, CAD painting (pen/box/wire/loop/stamp), eyedropper, probe dragging, and cursor management.
 * @scope
 * - `attachWorkspaceEvents`, `WorkspaceEventsController`, `WorkspaceEventsOptions`, and `ArbiterMode` managing canvas-level interaction.
 * - 6-tier `PointerArbiter` state machine (`IDLE`, `PINCH`, `PAN`, `DRAG_PROBE`, `PRESS_PENDING`, `STROKE`, `EYEDROPPER`) on the simulation canvas.
 * - Multi-touch pinch-to-zoom tracking with pinch stroke-test cancellation, touch-deferred stamp/guided-element commits, probe-drag persistence on pinch, 3rd-touch guards, and mouse wheel zoom coordination via `ViewportCamera`.
 * - Freehand pen, Shift-orthogonal pen, filled box, Manhattan L-wire, hollow inductor loop, and device stamp painting with live material updates on the WebGPU engine (`getGpuEngine`) and undo snapshot triggers on `SimulationSession`.
 * - Probe handle hit-testing and dragging with zoom-aware 24 CSS px hit radius (`getProbeHitRadiusSites`).
 * - Canvas cursor resolution (`resolveCanvasCursor`).
 * @anti-scope
 * - Must never execute physics calculations or Poisson potential solves directly;
 * - Must never query UI panel controls or modal dialog DOM elements outside the canvas viewport;
 * - Must never allow probe handle hit-test radius to drop below 24 CSS pixels (48x48 px touch target ceiling per ADR-0014 and AGENTS.md §5);
 * - Must never import from `src/ui/app.ts`.
 * @invariants
 * - WHILE the user drags or hovers over probe handles on the simulation canvas, THE workspaceEvents module SHALL enforce a hit-test radius of `24 / Math.max(1, camera.pixelsPerSite())` world lattice units (exact 24 CSS px radius / 48x48 px touch target without artificial world-site inflation at high zoom).
 * - WHEN a pointerdown event occurs on the canvas, THE PointerArbiter SHALL resolve interaction priority strictly in order: (1) Pinch/Pan (`activeTouches.size === 2`, middle button, or `Space + left-drag`), (2) Probe handle drag (`DRAG_PROBE`), (3) Switch/PSU `PRESS_PENDING` (`< 4 px` travel and `< 300 ms` hold on pointerup toggles switch or selects electrode; `>= 4 px` drag demotes to `STROKE`), (4) Guided-lesson lock (`allowBrushes().length === 0` falls back to `PAN`), (5) Active CAD tool (`pen | box | wire | loop | stamp`), (6) Eyedropper (`Alt + Left-click` or `KeyI + Left-click`) and right-click Eraser.
 * - WHEN `Shift + Left-drag` or `Alt + Left-click` occurs on the canvas, THE PointerArbiter SHALL never pan the camera; `Shift` locks orthogonal pen axes, constrains square boxes, or flips wire elbows, and `Alt` invokes the material Eyedropper.
 * - WHEN `Escape` or `pointercancel` occurs during an active stroke or preview, THE PointerArbiter SHALL revert uncommitted scene modifications via `session.cancelStroke()`, clear ghost previews, and return to `IDLE` without pushing an undo snapshot.
 * - WHEN a second touch enters `PINCH` during an active pen stroke, drag-probe, or press-pending element, THE workspaceEvents module SHALL cancel the uncommitted stroke via `cancelActiveStroke()` (restoring materials, zero undo entries, and pre-stroke `session.running`/`sceneDirtyForRebuild`), clear `activeProbeHandle`/`activePointerId` and persist/update UI if a probe drag was interrupted, retain `mode === 'PINCH'` until `activeTouches.size === 0`, and ignore 3rd+ touches.
 * - WHEN `e.pointerType === 'touch'` starts a stamp or guided-lock Switch/PSU electrode press, THE workspaceEvents module SHALL defer the `onPaintStamp`/`onSiteInteract` commit to `pointerup` under the `< 4 px` travel / `< 300 ms` rule so a second touch cancels in `PINCH` with zero undo push.
 * - WHEN two touch pointers spread during `PINCH`, THE workspaceEvents module SHALL scale camera zoom by `dist / initialPinchDist` around the pinch midpoint without mutating scene materials, while single-touch probe drags within `24 CSS px` move probes without panning the camera.
 * - WHEN a probe drag or a scene-modifying stroke (`pen | box | wire | loop | stamp`) finishes on `pointerup`, THE workspaceEvents module SHALL persist the session via `persistSession(session)` (or `options.saveStorageState`).
 * - WHEN wheel events fire on the canvas, THE workspaceEvents module SHALL calculate `wheelZoomFactor` with `preventDefault()` and scale camera zoom around the cursor world position.
 * - WHEN pointer hover or PRESS_PENDING hit-testing calls `hitTestElectrode`, THE workspaceEvents module SHALL pass the memoized `discoverElectrodesCached(scene, sceneVersion).electrodeIdOfSite` map instead of rescanning electrodes.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import { siteMaterial, MaterialCode } from '../sim/scene.js';
import type { WebGPUEngine } from '../webgpu/engine.js';
import { ViewportCamera, wheelZoomFactor } from './camera.js';
import { SimulationSession, persistSession } from './sessionController.js';
import {
  hitTestElectrode,
  hitTestSwitch,
  type BrushTool,
  type PaintMode,
} from './painter.js';
import {
  hitTestProbeHandle,
  moveProbeHandle,
} from './probes.js';
import { discoverElectrodesCached, resolveCanvasCursor } from './overlay.js';

export type ArbiterMode =
  | 'IDLE'
  | 'PINCH'
  | 'PAN'
  | 'DRAG_PROBE'
  | 'PRESS_PENDING'
  | 'STROKE'
  | 'EYEDROPPER';

/**
 * Zoom-aware probe hit testing radius calculation.
 * Guarantees an exact 48px touch target diameter (24px radius) in screen space
 * without swallowing neighboring lattice cells at high zoom (`docs/UI-UX-SPEC.md` §5.2 Rule 5).
 */
export function getProbeHitRadiusSites(pixelsPerSite: number): number {
  return 24 / Math.max(1, pixelsPerSite);
}

function materialCodeToBrushTool(code: MaterialCode): BrushTool {
  switch (code) {
    case MaterialCode.Metal:
      return 'metal';
    case MaterialCode.Insulator:
      return 'insulator';
    case MaterialCode.Silicon:
      return 'silicon';
    case MaterialCode.Donor:
      return 'donor';
    case MaterialCode.Acceptor:
      return 'acceptor';
    case MaterialCode.Switch:
      return 'switch';
    case MaterialCode.ContactPlus:
    case MaterialCode.ContactMinus:
      return 'psu';
    case MaterialCode.Vacuum:
    default:
      return 'eraser';
  }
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
  isSpaceHeld?: () => boolean;
  consumeSpaceChord?: () => void;
  isKeyIHeld?: () => boolean;
}

export interface WorkspaceEventsState {
  mode: ArbiterMode;
  wireElbow: 'x' | 'y';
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
  getMode(): ArbiterMode;
  getWireElbow(): 'x' | 'y';
  getHoverWorldPos(): { x: number; y: number } | null;
  getHoveredProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  getActiveProbeHandle(): { probeId: string; handle: 'a' | 'b' | 'center' } | null;
  getBoxPreview(): { x0: number; y0: number; x1: number; y1: number } | null;
  getBoxStart(): { x: number; y: number } | null;
  setBoxStart(pt: { x: number; y: number } | null): void;
  setBoxPreview(preview: { x0: number; y0: number; x1: number; y1: number } | null): void;
  cancelActiveStroke(): void;
  updateCanvasCursor(): void;
  destroy(): void;
  detach(): void;
}

interface PressPendingState {
  screenX: number;
  screenY: number;
  cellI: number;
  cellJ: number;
  timeMs: number;
  isSwitch: boolean;
  electrodeId: number;
  guidedTouch?: boolean;
  worldX?: number;
  worldY?: number;
}

/**
 * Attaches the 6-tier PointerArbiter, touch pinch-to-zoom, wheel zoom, and probe dragging handlers to the simulation canvas.
 */
export function attachWorkspaceEvents(options: WorkspaceEventsOptions): WorkspaceEventsController {
  const { canvas, camera, session } = options;

  let mode: ArbiterMode = 'IDLE';
  let wireElbow: 'x' | 'y' = 'x';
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

  let pressPending: PressPendingState | null = null;
  let penStartCell: { x: number; y: number } | null = null;
  let penLockAxis: 'x' | 'y' | null = null;
  let preStrokeRunning = false;
  let preStrokeDirty = false;
  let pendingTouchStamp = false;
  let rightClickSavedBrush: BrushTool | null = null;
  let rightClickSavedMode: PaintMode | null = null;

  function restoreRightClickOverrides(): void {
    if (rightClickSavedBrush !== null) {
      session.selectedBrush = rightClickSavedBrush;
      rightClickSavedBrush = null;
    }
    if (rightClickSavedMode !== null) {
      session.paintMode = rightClickSavedMode;
      rightClickSavedMode = null;
    }
  }

  function updateCanvasCursor(): void {
    if (!canvas) return;
    const isElectrodeHover = Boolean(
      hoverWorldPos &&
        session.selectedBrush !== 'eraser' &&
        hitTestElectrode(
          session.scene,
          hoverWorldPos.x,
          hoverWorldPos.y,
          discoverElectrodesCached(session.scene, session.sceneVersion).electrodeIdOfSite,
        ) > 0,
    );
    const cursor = resolveCanvasCursor({
      isPanning,
      activeHandle: activeProbeHandle !== null,
      hoveredHandle: hoveredProbeHandle !== null,
      isSwitchHoverWhileRunning: Boolean(
        hoverWorldPos &&
          session.selectedBrush !== 'eraser' &&
          hitTestSwitch(session.scene, hoverWorldPos.x, hoverWorldPos.y),
      ),
      canPaint: session.allowBrushes().length > 0,
      isElectrodeHover,
    });
    canvas.style.cursor = cursor;
  }

  function cancelActiveStroke(): void {
    if (mode === 'STROKE') {
      if (session.paintMode === 'pen') {
        session.cancelStroke();
        const gpu = options.getGpuEngine?.();
        if (gpu) {
          gpu.updateSiteMaterials(session.scene.materials);
        }
        if (!preStrokeDirty) session.sceneDirtyForRebuild = false;
        if (preStrokeRunning) session.running = true;
      }
      boxStart = null;
      boxPreview = null;
      penStartCell = null;
      penLockAxis = null;
    }
    restoreRightClickOverrides();
    pressPending = null;
    pendingTouchStamp = false;
    isPointerDown = false;
    isPanning = false;
    activePointerId = -1;
    activeProbeHandle = null;
    lastWorldPos = null;
    mode = 'IDLE';
    options.updateUI();
    updateCanvasCursor();
  }

  // Pinch-to-zoom multi-touch tracking
  const activeTouches = new Map<number, { x: number; y: number }>();
  let initialPinchDist = 0;

  const onContextMenu = (e: Event): void => {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Safe fallback in environments lacking full capture support
      }
    }
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Tier 1a: Multi-touch Pinch-to-Zoom
    const wasDraggingProbeOnPinch = mode === 'DRAG_PROBE' && activeProbeHandle !== null;
    if (activeTouches.size === 2) {
      if (mode === 'STROKE' || mode === 'PRESS_PENDING') {
        cancelActiveStroke();
      }
      camera.cancelAnimation();
      mode = 'PINCH';
      isPanning = false;
      isPointerDown = false;
      activeProbeHandle = null;
      activePointerId = -1;
      const points = Array.from(activeTouches.values());
      initialPinchDist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (wasDraggingProbeOnPinch) {
        if (options.saveStorageState) {
          options.saveStorageState();
        } else {
          persistSession(session);
        }
        options.updateUI();
      }
      return;
    }
    if (mode === 'PINCH' || activeTouches.size > 2) {
      return;
    }

    // Tier 1b: Middle-click drag or Space + Left-click drag -> PAN
    // (Note: Shift and Alt are NEVER pan triggers per UI-UX-SPEC §5.2 Rule 1)
    const spaceHeld = Boolean(options.isSpaceHeld?.());
    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      if (spaceHeld) {
        options.consumeSpaceChord?.();
      }
      camera.cancelAnimation();
      mode = 'PAN';
      isPanning = true;
      isPointerDown = false;
      activePointerId = e.pointerId;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const { world, cell } = camera.screenToGrid(
      e.clientX,
      e.clientY,
      rect,
      session.scene.width,
      session.scene.height,
    );

    // Tier 2: Probe handle hit-test (exact 24 CSS px radius)
    const probeHit = session.allowProbes()
      ? hitTestProbeHandle(
          session.probes,
          world.x,
          world.y,
          getProbeHitRadiusSites(camera.pixelsPerSite()),
        )
      : null;
    if (probeHit) {
      mode = 'DRAG_PROBE';
      isPointerDown = true;
      activePointerId = e.pointerId;
      lastWorldPos = world;
      activeProbeHandle = probeHit;
      updateCanvasCursor();
      return;
    }

    // Tier 4: Guided-lesson lock (allowBrushes().length === 0)
    // Permits Switch click and PSU electrode click; otherwise pans the camera.
    if (session.allowBrushes().length === 0) {
      if (
        e.pointerType === 'touch' &&
        e.button === 0 &&
        session.selectedBrush !== 'eraser' &&
        session.paintMode !== 'stamp'
      ) {
        const isSwitch = hitTestSwitch(session.scene, cell.i, cell.j);
        const electrodeId = hitTestElectrode(
          session.scene,
          cell.i,
          cell.j,
          discoverElectrodesCached(session.scene, session.sceneVersion).electrodeIdOfSite,
        );
        if (isSwitch || electrodeId > 0) {
          mode = 'PRESS_PENDING';
          isPointerDown = true;
          activePointerId = e.pointerId;
          lastWorldPos = { x: world.x, y: world.y };
          pressPending = {
            screenX: e.clientX,
            screenY: e.clientY,
            cellI: cell.i,
            cellJ: cell.j,
            timeMs: performance.now(),
            isSwitch,
            electrodeId,
            guidedTouch: true,
            worldX: world.x,
            worldY: world.y,
          };
          updateCanvasCursor();
          return;
        }
      }
      const action = session.onSiteInteract(world.x, world.y, false);
      if (action === 'switch-toggled') {
        activeTouches.delete(e.pointerId);
        options.syncGpuParams();
        options.updateUI();
        updateCanvasCursor();
        return;
      } else if (action === 'electrode-selected') {
        activeTouches.delete(e.pointerId);
        options.syncPopoverToActiveElectrode();
        options.updateUI();
        updateCanvasCursor();
        return;
      }
      mode = 'PAN';
      isPanning = true;
      isPointerDown = false;
      activePointerId = e.pointerId;
      lastScreenPos = { x: e.clientX, y: e.clientY };
      updateCanvasCursor();
      return;
    }

    // Tier 6a: Eyedropper (Alt + Left-click or KeyI + Left-click)
    const keyIHeld = Boolean(options.isKeyIHeld?.());
    if (e.button === 0 && (Boolean(e.altKey) || keyIHeld)) {
      mode = 'EYEDROPPER';
      activeTouches.delete(e.pointerId);
      const sampledCode = siteMaterial(session.scene, cell.i, cell.j);
      const pickedBrush = materialCodeToBrushTool(sampledCode);
      if (session.isBrushVisible(pickedBrush)) {
        session.selectedBrush = pickedBrush;
        options.updateUI();
      }
      mode = 'IDLE';
      updateCanvasCursor();
      return;
    }

    // Tier 6b: Right-click temporary Eraser in Pen mode
    if (e.button === 2) {
      rightClickSavedBrush = session.selectedBrush;
      rightClickSavedMode = session.paintMode;
      session.selectedBrush = 'eraser';
      session.paintMode = 'pen';
    }

    // Tier 3: Interactive scene element (Switch or PSU electrode) -> PRESS_PENDING
    // Only when left-clicking with a non-eraser brush and not stamping a multi-cell component
    if (
      e.button === 0 &&
      session.selectedBrush !== 'eraser' &&
      session.paintMode !== 'stamp'
    ) {
      const isSwitch = hitTestSwitch(session.scene, cell.i, cell.j);
      const electrodeId = hitTestElectrode(
        session.scene,
        cell.i,
        cell.j,
        discoverElectrodesCached(session.scene, session.sceneVersion).electrodeIdOfSite,
      );
      if (isSwitch || electrodeId > 0) {
        mode = 'PRESS_PENDING';
        isPointerDown = true;
        activePointerId = e.pointerId;
        lastWorldPos = { x: cell.i, y: cell.j };
        pressPending = {
          screenX: e.clientX,
          screenY: e.clientY,
          cellI: cell.i,
          cellJ: cell.j,
          timeMs: performance.now(),
          isSwitch,
          electrodeId,
        };
        updateCanvasCursor();
        return;
      }
    }

    // Tier 5: Active CAD Tool (pen | box | wire | loop | stamp)
    mode = 'STROKE';
    isPointerDown = true;
    activePointerId = e.pointerId;
    lastWorldPos = { x: cell.i, y: cell.j };
    pendingTouchStamp = false;

    if (session.paintMode === 'stamp') {
      if (e.pointerType === 'touch') {
        pendingTouchStamp = true;
        updateCanvasCursor();
        return;
      }
      const changed = session.onPaintStamp(cell.i, cell.j, session.selectedStamp);
      if (changed) {
        const gpu = options.getGpuEngine?.();
        if (gpu) {
          gpu.updateSiteMaterials(session.scene.materials);
        }
        options.updateUI();
      }
      updateCanvasCursor();
      return;
    }

    if (
      session.paintMode === 'box' ||
      session.paintMode === 'wire' ||
      session.paintMode === 'loop'
    ) {
      boxStart = { x: cell.i, y: cell.j };
      wireElbow = e.shiftKey ? 'y' : 'x';
      boxPreview = { x0: cell.i, y0: cell.j, x1: cell.i, y1: cell.j };
      updateCanvasCursor();
      return;
    }

    // Default: 'pen' mode
    preStrokeRunning = session.running;
    preStrokeDirty = session.sceneDirtyForRebuild;
    session.beginStroke();
    penStartCell = { x: cell.i, y: cell.j };
    penLockAxis = null;
    const changed = session.onPaintStroke(cell.i, cell.j, cell.i, cell.j);
    if (changed) {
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
    if (activeTouches.size === 2 || mode === 'PINCH') {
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
      }
      return;
    }

    if (isPanning || mode === 'PAN') {
      const dx = e.clientX - lastScreenPos.x;
      const dy = e.clientY - lastScreenPos.y;
      camera.panByScreenDelta(dx, dy, session.scene.width, session.scene.height);
      lastScreenPos = { x: e.clientX, y: e.clientY };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const { world, cell } = camera.screenToGrid(
      e.clientX,
      e.clientY,
      rect,
      session.scene.width,
      session.scene.height,
    );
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

    if (mode === 'DRAG_PROBE' && activeProbeHandle) {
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

    // Tier 3 demotion: if pointer moves >= 4 CSS px during PRESS_PENDING, demote to STROKE
    if (mode === 'PRESS_PENDING' && pressPending) {
      const travelPx = Math.hypot(
        e.clientX - pressPending.screenX,
        e.clientY - pressPending.screenY,
      );
      if (travelPx < 4) {
        updateCanvasCursor();
        return;
      }
      const startCell = { x: pressPending.cellI, y: pressPending.cellJ };
      pressPending = null;
      mode = 'STROKE';
      if (
        session.paintMode === 'box' ||
        session.paintMode === 'wire' ||
        session.paintMode === 'loop'
      ) {
        boxStart = startCell;
        wireElbow = e.shiftKey ? 'y' : 'x';
        boxPreview = { x0: startCell.x, y0: startCell.y, x1: cell.i, y1: cell.j };
        lastWorldPos = { x: cell.i, y: cell.j };
        updateCanvasCursor();
        return;
      } else {
        preStrokeRunning = session.running;
        preStrokeDirty = session.sceneDirtyForRebuild;
        session.beginStroke();
        penStartCell = startCell;
        penLockAxis = null;
        lastWorldPos = startCell;
      }
    }

    if (session.allowBrushes().length === 0) {
      lastWorldPos = { x: cell.i, y: cell.j };
      updateCanvasCursor();
      return;
    }

    if (mode === 'STROKE') {
      if (
        session.paintMode === 'box' ||
        session.paintMode === 'wire' ||
        session.paintMode === 'loop'
      ) {
        if (boxStart) {
          let targetI = cell.i;
          let targetJ = cell.j;
          if (session.paintMode === 'box' && e.shiftKey) {
            const dx = targetI - boxStart.x;
            const dy = targetJ - boxStart.y;
            const side = Math.max(Math.abs(dx), Math.abs(dy));
            targetI = boxStart.x + (dx >= 0 ? side : -side);
            targetJ = boxStart.y + (dy >= 0 ? side : -side);
          } else if (session.paintMode === 'wire') {
            wireElbow = e.shiftKey ? 'y' : 'x';
          }
          boxPreview = {
            x0: boxStart.x,
            y0: boxStart.y,
            x1: targetI,
            y1: targetJ,
          };
        }
        lastWorldPos = { x: cell.i, y: cell.j };
      } else if (session.paintMode === 'pen' && lastWorldPos) {
        let targetI = cell.i;
        let targetJ = cell.j;
        if (e.shiftKey && penStartCell) {
          if (penLockAxis === null) {
            const dx = Math.abs(targetI - penStartCell.x);
            const dy = Math.abs(targetJ - penStartCell.y);
            if (dx > 0 || dy > 0) {
              penLockAxis = dx >= dy ? 'x' : 'y';
            }
          }
          if (penLockAxis === 'x') {
            targetJ = penStartCell.y;
          } else if (penLockAxis === 'y') {
            targetI = penStartCell.x;
          }
        } else {
          penLockAxis = null;
        }
        const changed = session.onPaintStroke(
          lastWorldPos.x,
          lastWorldPos.y,
          targetI,
          targetJ,
        );
        if (changed) {
          const gpu = options.getGpuEngine?.();
          if (gpu) {
            gpu.updateSiteMaterials(session.scene.materials);
          }
          options.updateUI();
        }
        lastWorldPos = { x: targetI, y: targetJ };
      }
    }
    updateCanvasCursor();
  };

  const onPointerUp = async (e: PointerEvent): Promise<void> => {
    activeTouches.delete(e.pointerId);

    if (e.pointerId === activePointerId) {
      if (mode === 'PRESS_PENDING' && pressPending) {
        const travelPx = Math.hypot(
          (e.clientX ?? pressPending.screenX) - pressPending.screenX,
          (e.clientY ?? pressPending.screenY) - pressPending.screenY,
        );
        const elapsedMs = performance.now() - pressPending.timeMs;
        const pending = pressPending;
        pressPending = null;
        mode = 'IDLE';
        isPointerDown = false;
        activePointerId = -1;
        lastWorldPos = null;

        if (travelPx < 4 && elapsedMs < 300) {
          if (pending.guidedTouch) {
            const action = session.onSiteInteract(
              pending.worldX ?? pending.cellI,
              pending.worldY ?? pending.cellJ,
              false,
            );
            if (action === 'switch-toggled') {
              options.syncGpuParams();
              options.updateUI();
            } else if (action === 'electrode-selected') {
              options.syncPopoverToActiveElectrode();
              options.updateUI();
            }
          } else if (pending.isSwitch) {
            session.setSwitchOpen(!session.scene.switchOpen);
            options.syncGpuParams();
            options.updateUI();
          } else if (pending.electrodeId > 0) {
            session.activeElectrodeId = pending.electrodeId;
            options.syncPopoverToActiveElectrode();
            options.updateUI();
          }
        }
        updateCanvasCursor();
        return;
      }

      const wasDraggingProbe = mode === 'DRAG_PROBE' && activeProbeHandle !== null;

      if (mode === 'STROKE') {
        const rect = canvas.getBoundingClientRect();
        const { cell } = camera.screenToGrid(
          e.clientX ?? 0,
          e.clientY ?? 0,
          rect,
          session.scene.width,
          session.scene.height,
        );

        if (session.paintMode === 'box' && boxStart) {
          const x1 = boxPreview ? boxPreview.x1 : cell.i;
          const y1 = boxPreview ? boxPreview.y1 : cell.j;
          const changed = session.onPaintBox(boxStart.x, boxStart.y, x1, y1);
          if (changed) {
            const gpu = options.getGpuEngine?.();
            if (gpu) {
              gpu.updateSiteMaterials(session.scene.materials);
            }
          }
          boxStart = null;
          boxPreview = null;
          options.updateUI();
        } else if (session.paintMode === 'wire' && boxStart) {
          const x1 = boxPreview ? boxPreview.x1 : cell.i;
          const y1 = boxPreview ? boxPreview.y1 : cell.j;
          const elbow = e.shiftKey ? 'y' : wireElbow;
          const changed = session.onPaintWire(boxStart.x, boxStart.y, x1, y1, elbow);
          if (changed) {
            const gpu = options.getGpuEngine?.();
            if (gpu) {
              gpu.updateSiteMaterials(session.scene.materials);
            }
          }
          boxStart = null;
          boxPreview = null;
          options.updateUI();
        } else if (session.paintMode === 'loop' && boxStart) {
          const x1 = boxPreview ? boxPreview.x1 : cell.i;
          const y1 = boxPreview ? boxPreview.y1 : cell.j;
          const changed = session.onPaintLoop(boxStart.x, boxStart.y, x1, y1);
          if (changed) {
            const gpu = options.getGpuEngine?.();
            if (gpu) {
              gpu.updateSiteMaterials(session.scene.materials);
            }
          }
          boxStart = null;
          boxPreview = null;
          options.updateUI();
        } else if (session.paintMode === 'pen') {
          session.endStroke();
        } else if (session.paintMode === 'stamp' && pendingTouchStamp) {
          const stampI = lastWorldPos ? Math.round(lastWorldPos.x) : cell.i;
          const stampJ = lastWorldPos ? Math.round(lastWorldPos.y) : cell.j;
          const changed = session.onPaintStamp(stampI, stampJ, session.selectedStamp);
          if (changed) {
            const gpu = options.getGpuEngine?.();
            if (gpu) {
              gpu.updateSiteMaterials(session.scene.materials);
            }
            options.updateUI();
          }
        }
      }

      restoreRightClickOverrides();
      isPointerDown = false;
      activePointerId = -1;
      activeProbeHandle = null;
      lastWorldPos = null;
      penStartCell = null;
      penLockAxis = null;
      pendingTouchStamp = false;
      mode = 'IDLE';

      updateCanvasCursor();
      if (wasDraggingProbe) {
        if (options.saveStorageState) {
          options.saveStorageState();
        } else {
          persistSession(session);
        }
        options.updateUI();
      }
      if (session.sceneDirtyForRebuild) {
        if (options.saveStorageState) {
          options.saveStorageState();
        } else {
          persistSession(session);
        }
        options.updateUI();
        await options.rebuildEngines(false);
      }
    }

    if (activeTouches.size === 0) {
      isPanning = false;
      initialPinchDist = 0;
      if (mode === 'PINCH' || mode === 'PAN') {
        mode = 'IDLE';
      }
      updateCanvasCursor();
    } else if (activeTouches.size < 2) {
      initialPinchDist = 0;
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
    activeTouches.delete(e.pointerId);
    if (e.pointerId === activePointerId) {
      cancelActiveStroke();
    }
    if (activeTouches.size === 0) {
      isPanning = false;
      initialPinchDist = 0;
      mode = 'IDLE';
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
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const controller: WorkspaceEventsController = {
    get state(): WorkspaceEventsState {
      return {
        mode,
        wireElbow,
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
    getMode(): ArbiterMode {
      return mode;
    },
    getWireElbow(): 'x' | 'y' {
      return wireElbow;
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
    cancelActiveStroke,
    updateCanvasCursor,
    destroy(): void {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('wheel', onWheel);
    },
    detach(): void {
      this.destroy();
    },
  };

  return controller;
}
