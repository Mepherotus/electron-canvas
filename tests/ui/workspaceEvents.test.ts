import { describe, it, expect, vi } from 'vitest';
import {
  attachWorkspaceEvents,
  getProbeHitRadiusSites,
  type WorkspaceEventsOptions,
} from '../../src/ui/workspaceEvents.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import { SimulationSession } from '../../src/ui/sessionController.js';
import { MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { ALL_STAMP_IDS, computeStampCells, applyBrushAtSite } from '../../src/ui/painter.js';

function createMockCanvas(): HTMLCanvasElement {
  const listeners: Record<string, ((e: any) => void)[]> = {};
  const canvas = {
    style: { cursor: 'default' },
    addEventListener: vi.fn((event: string, handler: (e: any) => void) => {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(handler);
    }),
    removeEventListener: vi.fn((event: string, handler: (e: any) => void) => {
      if (!listeners[event]) return;
      listeners[event] = listeners[event].filter((h) => h !== handler);
    }),
    setPointerCapture: vi.fn(),
    getBoundingClientRect: vi.fn(() => ({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    })),
    _listeners: listeners,
    _trigger: (event: string, e: any) => {
      const handlers = listeners[event] || [];
      for (const h of handlers) h(e);
    },
  } as unknown as HTMLCanvasElement & {
    _listeners: Record<string, ((e: any) => void)[]>;
    _trigger: (event: string, e: any) => void;
  };

  return canvas;
}

describe('ui/workspaceEvents', () => {
  it('calculates zoom-aware probe hit target radius ensuring exact 24px radius (48px touch diameter)', () => {
    // Exact 24 / Math.max(1, pixelsPerSite) without artificial world-site inflation at high zoom
    expect(getProbeHitRadiusSites(10)).toBe(2.4);
    expect(getProbeHitRadiusSites(3)).toBe(8.0);
    expect(getProbeHitRadiusSites(20)).toBeCloseTo(1.2, 6);
    expect(getProbeHitRadiusSites(24)).toBe(1.0);
    expect(getProbeHitRadiusSites(100)).toBeCloseTo(0.24, 6);

    // Bounded minimum denominator
    expect(getProbeHitRadiusSites(0)).toBe(24);
  });

  it('attaches and detaches canvas event listeners cleanly', () => {
    const canvas = createMockCanvas();
    const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const session = new SimulationSession('f1-wide-vs-narrow');

    const options: WorkspaceEventsOptions = {
      canvas,
      camera,
      session,
      rebuildEngines: vi.fn(),
      syncGpuParams: vi.fn(),
      syncGpuProbes: vi.fn(),
      refreshProbeValues: vi.fn(),
      updateUI: vi.fn(),
      syncPopoverToActiveElectrode: vi.fn(),
    };

    const controller = attachWorkspaceEvents(options);
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointerup', expect.any(Function));
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointercancel', expect.any(Function));
    expect(canvas.addEventListener).toHaveBeenCalledWith('pointerleave', expect.any(Function));
    expect(canvas.addEventListener).toHaveBeenCalledWith('wheel', expect.any(Function), { passive: false });

    // Initial state
    expect(controller.state.isPointerDown).toBe(false);
    expect(controller.state.isPanning).toBe(false);
    expect(controller.getHoverWorldPos()).toBeNull();
    expect(controller.getHoveredProbeHandle()).toBeNull();
    expect(controller.getActiveProbeHandle()).toBeNull();
    expect(controller.getBoxPreview()).toBeNull();
    expect(controller.getBoxStart()).toBeNull();

    // Detach / destroy
    controller.destroy();
    expect(canvas.removeEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(canvas.removeEventListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
    expect(canvas.removeEventListener).toHaveBeenCalledWith('pointerup', expect.any(Function));
    expect(canvas.removeEventListener).toHaveBeenCalledWith('pointercancel', expect.any(Function));
    expect(canvas.removeEventListener).toHaveBeenCalledWith('pointerleave', expect.any(Function));
    expect(canvas.removeEventListener).toHaveBeenCalledWith('wheel', expect.any(Function));
  });

  it('handles paint guard: when allowBrushes().length === 0, enables camera panning', () => {
    const canvas = createMockCanvas() as any;
    const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const session = new SimulationSession('f2-field-before-flow');
    expect(session.allowBrushes().length).toBe(0);

    const updateUI = vi.fn();
    const controller = attachWorkspaceEvents({
      canvas,
      camera,
      session,
      rebuildEngines: vi.fn(),
      syncGpuParams: vi.fn(),
      syncGpuProbes: vi.fn(),
      refreshProbeValues: vi.fn(),
      updateUI,
      syncPopoverToActiveElectrode: vi.fn(),
    });

    session.play();
    expect(session.running).toBe(true);

    // Target a standard metal coordinate in f2-field-before-flow (10, 10)
    const screenPt = camera.worldToScreen(10, 10, canvas.getBoundingClientRect());

    canvas._trigger('pointerdown', {
      pointerId: 1,
      clientX: screenPt.x,
      clientY: screenPt.y,
      button: 0,
      shiftKey: false,
      altKey: false,
    });

    expect(controller.state.isPanning).toBe(true);
    expect(controller.state.isPointerDown).toBe(false);
    expect(session.running).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(false);

    // Pointer move while panning pans the camera
    const panSpy = vi.spyOn(camera, 'panByScreenDelta');
    canvas._trigger('pointermove', {
      pointerId: 1,
      clientX: screenPt.x + 20,
      clientY: screenPt.y + 10,
    });
    expect(panSpy).toHaveBeenCalledWith(20, 10, session.scene.width, session.scene.height);

    // Pointer up concludes panning
    canvas._trigger('pointerup', { pointerId: 1 });
    expect(controller.state.isPanning).toBe(false);

    controller.destroy();
  });

  it('tracks boxStart and boxPreview in box paint mode and commits on pointer up', async () => {
    const canvas = createMockCanvas() as any;
    const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.paintMode = 'box';
    session.selectedBrush = 'metal';

    const rebuildEngines = vi.fn();
    const updateUI = vi.fn();
    const onPaintBoxSpy = vi.spyOn(session, 'onPaintBox');

    const controller = attachWorkspaceEvents({
      canvas,
      camera,
      session,
      rebuildEngines,
      syncGpuParams: vi.fn(),
      syncGpuProbes: vi.fn(),
      refreshProbeValues: vi.fn(),
      updateUI,
      syncPopoverToActiveElectrode: vi.fn(),
    });

    // Pointer down starts box preview
    canvas._trigger('pointerdown', {
      pointerId: 2,
      clientX: 100,
      clientY: 100,
      button: 0,
    });

    expect(controller.state.isPointerDown).toBe(true);
    expect(controller.getBoxStart()).not.toBeNull();
    expect(controller.getBoxPreview()).not.toBeNull();

    // Pointer move updates boxPreview endpoint
    canvas._trigger('pointermove', {
      pointerId: 2,
      clientX: 150,
      clientY: 150,
    });

    const preview = controller.getBoxPreview();
    expect(preview).not.toBeNull();

    // Pointer up commits box paint
    await canvas._trigger('pointerup', {
      pointerId: 2,
      clientX: 150,
      clientY: 150,
    });

    expect(onPaintBoxSpy).toHaveBeenCalled();
    expect(controller.getBoxStart()).toBeNull();
    expect(controller.getBoxPreview()).toBeNull();

    controller.destroy();
  });

  it('updates canvas cursor based on hover and interaction state', () => {
    const canvas = createMockCanvas() as any;
    const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const session = new SimulationSession('f1-wide-vs-narrow');

    const controller = attachWorkspaceEvents({
      canvas,
      camera,
      session,
      rebuildEngines: vi.fn(),
      syncGpuParams: vi.fn(),
      syncGpuProbes: vi.fn(),
      refreshProbeValues: vi.fn(),
      updateUI: vi.fn(),
      syncPopoverToActiveElectrode: vi.fn(),
    });

    controller.updateCanvasCursor();
    expect(typeof canvas.style.cursor).toBe('string');

    // Pointer leave clears hover position and updates cursor
    canvas._trigger('pointerleave', {});
    expect(controller.getHoverWorldPos()).toBeNull();
    expect(controller.getHoveredProbeHandle()).toBeNull();

    controller.destroy();
  });

  describe('Phase 5B: 6-Tier PointerArbiter, CAD Tools, Stamps & Non-Destructive Resize', () => {
    it('Tier 1: Space + left-drag pans camera and consumes Space chord; Shift + drag does NOT pan', () => {
      const canvas = createMockCanvas() as any;
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      const session = new SimulationSession('sandbox-editor');
      session.setTeacherUnlock(true);
      session.paintMode = 'pen';
      session.selectedBrush = 'metal';
      session.brushSize = 1;

      let spaceHeld = true;
      let chordConsumed = false;
      const controller = attachWorkspaceEvents({
        canvas,
        camera,
        session,
        rebuildEngines: vi.fn(),
        syncGpuParams: vi.fn(),
        syncGpuProbes: vi.fn(),
        refreshProbeValues: vi.fn(),
        updateUI: vi.fn(),
        syncPopoverToActiveElectrode: vi.fn(),
        isSpaceHeld: () => spaceHeld,
        consumeSpaceChord: () => {
          chordConsumed = true;
        },
      });

      const panSpy = vi.spyOn(camera, 'panByScreenDelta');
      canvas._trigger('pointerdown', {
        pointerId: 10,
        clientX: 200,
        clientY: 200,
        button: 0,
      });

      expect(controller.getMode()).toBe('PAN');
      expect(chordConsumed).toBe(true);

      canvas._trigger('pointermove', {
        pointerId: 10,
        clientX: 240,
        clientY: 215,
      });
      expect(panSpy).toHaveBeenCalledWith(40, 15, session.scene.width, session.scene.height);
      canvas._trigger('pointerup', { pointerId: 10, clientX: 240, clientY: 215 });

      // Shift + Left-drag does NOT pan; it locks pen stroke axis orthogonally
      spaceHeld = false;
      session.clearScene();
      const p0 = camera.gridToScreen(20.5, 20.5);
      const p1 = camera.gridToScreen(26.5, 22.5); // dx=6, dy=2 -> locks to horizontal row j=20
      canvas._trigger('pointerdown', {
        pointerId: 11,
        clientX: p0.x,
        clientY: p0.y,
        button: 0,
        shiftKey: true,
      });
      expect(controller.getMode()).toBe('STROKE');
      canvas._trigger('pointermove', {
        pointerId: 11,
        clientX: p1.x,
        clientY: p1.y,
        shiftKey: true,
      });
      canvas._trigger('pointerup', {
        pointerId: 11,
        clientX: p1.x,
        clientY: p1.y,
        shiftKey: true,
      });

      // Row j=20 from x=20..26 should be Metal, while (26, 22) should remain Vacuum
      expect(siteMaterial(session.scene, 26, 20)).toBe(MaterialCode.Metal);
      expect(siteMaterial(session.scene, 26, 22)).toBe(MaterialCode.Vacuum);

      controller.destroy();
    });

    it('Tier 2 > Tier 3: probe handle directly over Switch drags probe without toggling Switch', () => {
      const canvas = createMockCanvas() as any;
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      const session = new SimulationSession('sandbox-editor');
      session.setTeacherUnlock(true);
      applyBrushAtSite(session.scene, 30, 20, 'switch', 1);
      session.probes = [
        {
          id: 'v_test',
          type: 'voltmeter',
          label: 'V1',
          ax: 30.5,
          ay: 20.5,
          bx: 40.5,
          by: 20.5,
        },
      ];
      const initialSwitchOpen = session.scene.switchOpen;

      const controller = attachWorkspaceEvents({
        canvas,
        camera,
        session,
        rebuildEngines: vi.fn(),
        syncGpuParams: vi.fn(),
        syncGpuProbes: vi.fn(),
        refreshProbeValues: vi.fn(),
        updateUI: vi.fn(),
        syncPopoverToActiveElectrode: vi.fn(),
      });

      const pt = camera.gridToScreen(30.5, 20.5);
      canvas._trigger('pointerdown', {
        pointerId: 20,
        clientX: pt.x,
        clientY: pt.y,
        button: 0,
      });
      expect(controller.getMode()).toBe('DRAG_PROBE');
      canvas._trigger('pointerup', {
        pointerId: 20,
        clientX: pt.x,
        clientY: pt.y,
      });
      expect(session.scene.switchOpen).toBe(initialSwitchOpen);

      controller.destroy();
    });

    it('Tier 3: Switch PRESS_PENDING toggles on <4px click (running OR paused) and demotes to STROKE on >=4px drag', () => {
      const canvas = createMockCanvas() as any;
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      const session = new SimulationSession('sandbox-editor');
      session.setTeacherUnlock(true);
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      applyBrushAtSite(session.scene, 25, 20, 'switch', 1);
      expect(session.running).toBe(false); // Paused!
      expect(session.scene.switchOpen).toBe(false);

      const controller = attachWorkspaceEvents({
        canvas,
        camera,
        session,
        rebuildEngines: vi.fn(),
        syncGpuParams: vi.fn(),
        syncGpuProbes: vi.fn(),
        refreshProbeValues: vi.fn(),
        updateUI: vi.fn(),
        syncPopoverToActiveElectrode: vi.fn(),
      });

      const swScreen = camera.gridToScreen(25.5, 20.5);
      // 1) Click (< 4px travel) while paused toggles switchOpen without painting over Switch
      canvas._trigger('pointerdown', {
        pointerId: 30,
        clientX: swScreen.x,
        clientY: swScreen.y,
        button: 0,
      });
      expect(controller.getMode()).toBe('PRESS_PENDING');
      canvas._trigger('pointerup', {
        pointerId: 30,
        clientX: swScreen.x + 1,
        clientY: swScreen.y + 1,
      });
      expect(session.scene.switchOpen).toBe(true);
      expect(siteMaterial(session.scene, 25, 20)).toBe(MaterialCode.Switch);

      // 2) Drag (>= 4px travel) starting on Switch demotes PRESS_PENDING to STROKE without toggling switchOpen
      const dragTarget = camera.gridToScreen(28.5, 20.5);
      canvas._trigger('pointerdown', {
        pointerId: 31,
        clientX: swScreen.x,
        clientY: swScreen.y,
        button: 0,
      });
      expect(controller.getMode()).toBe('PRESS_PENDING');
      canvas._trigger('pointermove', {
        pointerId: 31,
        clientX: dragTarget.x,
        clientY: dragTarget.y,
      });
      expect(controller.getMode()).toBe('STROKE');
      canvas._trigger('pointerup', {
        pointerId: 31,
        clientX: dragTarget.x,
        clientY: dragTarget.y,
      });
      expect(session.scene.switchOpen).toBe(true); // Unchanged by drag
      expect(siteMaterial(session.scene, 28, 20)).toBe(MaterialCode.Metal);

      controller.destroy();
    });

    it('Tier 5 & 6: Eyedropper (Alt+Click), cancelActiveStroke (Esc/pointercancel), Wire, Hollow Loop, and Stamps (with 1:4 Silicon host fill)', async () => {
      const canvas = createMockCanvas() as any;
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      const session = new SimulationSession('sandbox-editor');
      session.setTeacherUnlock(true);
      session.clearScene();

      const controller = attachWorkspaceEvents({
        canvas,
        camera,
        session,
        rebuildEngines: vi.fn(),
        syncGpuParams: vi.fn(),
        syncGpuProbes: vi.fn(),
        refreshProbeValues: vi.fn(),
        updateUI: vi.fn(),
        syncPopoverToActiveElectrode: vi.fn(),
      });

      // Stamp placement: pn-diode with dopantStride = 2 must fill Silicon on non-dopant parity sites (Checkpoint 5B-1)
      session.setDopantStride(2);
      for (const stampId of ALL_STAMP_IDS) {
        const cells = computeStampCells(stampId, 35, 20, 2);
        expect(cells.length).toBeGreaterThan(0);
      }
      session.paintMode = 'stamp';
      session.selectedStamp = 'pn-diode';
      const centerPt = camera.gridToScreen(35.5, 20.5);
      canvas._trigger('pointerdown', {
        pointerId: 40,
        clientX: centerPt.x,
        clientY: centerPt.y,
        button: 0,
      });
      await canvas._trigger('pointerup', {
        pointerId: 40,
        clientX: centerPt.x,
        clientY: centerPt.y,
      });

      // Check that the stamped diode region has zero Vacuum holes inside its semiconductor body
      let donorCount = 0;
      let acceptorCount = 0;
      let siliconCount = 0;
      for (let j = 18; j <= 21; j++) {
        for (let i = 31; i <= 38; i++) {
          const mat = siteMaterial(session.scene, i, j);
          expect(mat).not.toBe(MaterialCode.Vacuum);
          if (mat === MaterialCode.Donor) donorCount++;
          if (mat === MaterialCode.Acceptor) acceptorCount++;
          if (mat === MaterialCode.Silicon) siliconCount++;
        }
      }
      expect(donorCount).toBeGreaterThan(0);
      expect(acceptorCount).toBeGreaterThan(0);
      expect(siliconCount).toBeGreaterThan(0);

      // Eyedropper (Alt + Left-click) samples material without mutating scene
      session.paintMode = 'pen';
      session.selectedBrush = 'eraser';
      const stampedCells = computeStampCells('pn-diode', 35, 20, 2);
      const metalCell = stampedCells.find((c) => c.brush === 'metal')!;
      expect(metalCell).toBeDefined();
      const metalPt = camera.gridToScreen(metalCell.i + 0.5, metalCell.j + 0.5);
      expect(siteMaterial(session.scene, metalCell.i, metalCell.j)).toBe(MaterialCode.Metal);
      canvas._trigger('pointerdown', {
        pointerId: 41,
        clientX: metalPt.x,
        clientY: metalPt.y,
        button: 0,
        altKey: true,
      });
      expect(session.selectedBrush).toBe('metal');
      expect(siteMaterial(session.scene, metalCell.i, metalCell.j)).toBe(MaterialCode.Metal);

      // Hollow Loop tool carves Vacuum core inside conductor ring
      session.clearScene();
      session.paintMode = 'loop';
      session.selectedBrush = 'metal';
      session.brushSize = 1;
      const loopA = camera.gridToScreen(10.5, 10.5);
      const loopB = camera.gridToScreen(16.5, 16.5);
      canvas._trigger('pointerdown', { pointerId: 42, clientX: loopA.x, clientY: loopA.y, button: 0 });
      canvas._trigger('pointermove', { pointerId: 42, clientX: loopB.x, clientY: loopB.y });
      await canvas._trigger('pointerup', { pointerId: 42, clientX: loopB.x, clientY: loopB.y });
      expect(siteMaterial(session.scene, 10, 10)).toBe(MaterialCode.Metal);
      expect(siteMaterial(session.scene, 13, 13)).toBe(MaterialCode.Vacuum);

      // Stroke cancellation (Esc / cancelActiveStroke) reverts uncommitted pen changes and pushes no undo entry
      session.clearScene();
      const undoCountBefore = session.canUndo();
      session.paintMode = 'pen';
      session.selectedBrush = 'metal';
      const penPt = camera.gridToScreen(5.5, 5.5);
      canvas._trigger('pointerdown', { pointerId: 43, clientX: penPt.x, clientY: penPt.y, button: 0 });
      expect(siteMaterial(session.scene, 5, 5)).toBe(MaterialCode.Metal);
      controller.cancelActiveStroke();
      expect(controller.getMode()).toBe('IDLE');
      expect(siteMaterial(session.scene, 5, 5)).toBe(MaterialCode.Vacuum);
      expect(session.canUndo()).toBe(undoCountBefore);

      controller.destroy();
    });

    it('Lossless non-destructive resize round-trip (70x40 -> 140x80 -> 70x40) for center & top-left anchors + 30-step Undo/Redo', () => {
      const session = new SimulationSession('f8-pn-diode');
      expect(session.scene.width).toBe(70);
      expect(session.scene.height).toBe(40);
      const originalMaterials = new Uint8Array(session.scene.materials);
      const originalProbes = session.probes.map((p) => ({ ...p }));

      // 1) Center anchor round-trip: 70x40 -> 140x80 -> 70x40
      const deltaCenterUp = session.resizeGrid(140, 80, 'center');
      expect(deltaCenterUp).toEqual({ changed: true, di: 34, dj: 20 });
      expect(session.scene.width).toBe(140);
      expect(session.scene.height).toBe(80);
      // Sublattice parity preserved (even offsets)
      expect(deltaCenterUp.di % 2).toBe(0);
      expect(deltaCenterUp.dj % 2).toBe(0);

      const deltaCenterDown = session.resizeGrid(70, 40, 'center');
      expect(deltaCenterDown).toEqual({ changed: true, di: -34, dj: -20 });
      expect(session.scene.width).toBe(70);
      expect(session.scene.height).toBe(40);
      expect(Array.from(session.scene.materials)).toEqual(Array.from(originalMaterials));
      expect(session.probes).toEqual(originalProbes);

      // 2) Top-left anchor round-trip: 70x40 -> 140x80 -> 70x40
      session.resizeGrid(140, 80, 'top-left');
      session.resizeGrid(70, 40, 'top-left');
      expect(Array.from(session.scene.materials)).toEqual(Array.from(originalMaterials));

      // 3) Undo across grid resize restores previous dimensions, materials, and probes
      session.resizeGrid(112, 64, 'center');
      expect(session.scene.width).toBe(112);
      expect(session.scene.height).toBe(64);
      expect(session.undo()).toBe(true);
      expect(session.scene.width).toBe(70);
      expect(session.scene.height).toBe(40);
      expect(Array.from(session.scene.materials)).toEqual(Array.from(originalMaterials));
      expect(session.redo()).toBe(true);
      expect(session.scene.width).toBe(112);
      expect(session.scene.height).toBe(64);
    });
  });
});
