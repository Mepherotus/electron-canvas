import { describe, it, expect, vi } from 'vitest';
import {
  attachWorkspaceEvents,
  getProbeHitRadiusSites,
  type WorkspaceEventsOptions,
} from '../../src/ui/workspaceEvents.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import { SimulationSession } from '../../src/ui/sessionController.js';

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
  it('calculates zoom-aware probe hit target radius ensuring >= 48px touch diameter', () => {
    // When pixelsPerSite is small (zoomed far out), returns 24 / pixelsPerSite
    expect(getProbeHitRadiusSites(10)).toBe(2.4);
    expect(getProbeHitRadiusSites(3)).toBe(8.0);

    // When pixelsPerSite is large (zoomed in), enforces the 1.8 site floor
    expect(getProbeHitRadiusSites(20)).toBe(1.8);
    expect(getProbeHitRadiusSites(24)).toBe(1.8);
    expect(getProbeHitRadiusSites(100)).toBe(1.8);

    // Bounded minimum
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
});
