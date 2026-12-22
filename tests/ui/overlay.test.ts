import { describe, test, expect, vi } from 'vitest';
import {
  renderCanvasOverlay,
  resolveCanvasCursor,
  discoverElectrodesCached,
  clearElectrodeCache,
  layoutProbeBadges,
  isElectrodeVisibleInRect,
  type OverlayRenderState,
} from '../../src/ui/overlay.js';
import * as psu from '../../src/sim/psu.js';
import { ViewportCamera, computeSafeRect, screenToGrid } from '../../src/ui/camera.js';
import { createScene, MaterialCode } from '../../src/sim/scene.js';
import { applyBrushAtSite } from '../../src/ui/painter.js';
import type { VoltmeterProbe, AmmeterProbe, ThermometerProbe } from '../../src/ui/probes.js';

function createMockContext() {
  const calls: { method: string; args: unknown[] }[] = [];
  return {
    calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineDash: [] as number[],
    clearRect: vi.fn((x, y, w, h) => calls.push({ method: 'clearRect', args: [x, y, w, h] })),
    fillRect: vi.fn((x, y, w, h) => calls.push({ method: 'fillRect', args: [x, y, w, h] })),
    strokeRect: vi.fn((x, y, w, h) => calls.push({ method: 'strokeRect', args: [x, y, w, h] })),
    beginPath: vi.fn(() => calls.push({ method: 'beginPath', args: [] })),
    moveTo: vi.fn((x, y) => calls.push({ method: 'moveTo', args: [x, y] })),
    lineTo: vi.fn((x, y) => calls.push({ method: 'lineTo', args: [x, y] })),
    arc: vi.fn((x, y, r, sAngle, eAngle) => calls.push({ method: 'arc', args: [x, y, r, sAngle, eAngle] })),
    arcTo: vi.fn((x1, y1, x2, y2, r) => calls.push({ method: 'arcTo', args: [x1, y1, x2, y2, r] })),
    rect: vi.fn((x, y, w, h) => calls.push({ method: 'rect', args: [x, y, w, h] })),
    roundRect: vi.fn((x, y, w, h, r) => calls.push({ method: 'roundRect', args: [x, y, w, h, r] })),
    stroke: vi.fn(() => calls.push({ method: 'stroke', args: [] })),
    fill: vi.fn(() => calls.push({ method: 'fill', args: [] })),
    fillText: vi.fn((text, x, y) => calls.push({ method: 'fillText', args: [text, x, y] })),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    setLineDash: vi.fn((dash: number[]) => {
      calls.push({ method: 'setLineDash', args: [dash] });
    }),
    save: vi.fn(() => calls.push({ method: 'save', args: [] })),
    restore: vi.fn(() => calls.push({ method: 'restore', args: [] })),
  } as unknown as CanvasRenderingContext2D & { calls: { method: string; args: unknown[] }[] };
}

const probeColors = ['#38BDF8', '#F43F5E', '#10B981'];

function makeDefaultState(overrides?: Partial<OverlayRenderState>): OverlayRenderState {
  const scene = createScene(50, 40, 100);
  return {
    scene,
    running: false,
    allowProbes: true,
    probes: [],
    probeValues: new Map(),
    probeColors,
    hoveredHandle: null,
    activeHandle: null,
    hoverWorld: null,
    selectedBrush: 'metal',
    brushSize: 2,
    brushVisible: false,
    ...overrides,
  };
}

describe('renderCanvasOverlay', () => {

  test('clears the overlay canvas using clearRect(0, 0, width, height)', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState();

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
  });

  test('returns early without error when width <= 0 or height <= 0', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState();

    renderCanvasOverlay(ctx, 0, 600, camera, state);
    expect(ctx.calls.length).toBe(0);

    renderCanvasOverlay(ctx, 800, -10, camera, state);
    expect(ctx.calls.length).toBe(0);
  });

  test('renders voltmeter with dashed lead, "-" / "+" pins, and voltage readout pill', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const vm: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 20,
      bx: 30,
      by: 20,
    };
    const probeValues = new Map([['v1', 2.84]]);
    const state = makeDefaultState({
      probes: [vm],
      probeValues,
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Checks lead drawing with dashed line
    expect(ctx.setLineDash).toHaveBeenCalledWith(expect.arrayContaining([expect.any(Number)]));

    // Checks handle pins "-" and "+"
    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    expect(texts).toContain('−');
    expect(texts).toContain('+');

    // Checks voltage readout pill containing "V1:" and "2.84"
    const readoutText = texts.find((t) => t.includes('V1:') && t.includes('2.84'));
    expect(readoutText).toBeDefined();
    expect(readoutText).toContain('V');
  });

  test('renders ammeter with solid gate line, endpoint handles, and current readout pill', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const am: AmmeterProbe = {
      id: 'a1',
      type: 'ammeter',
      label: 'I1',
      x0: 15,
      y0: 10,
      x1: 15,
      y1: 30,
    };
    const probeValues = new Map([['a1', 1.42]]);
    const state = makeDefaultState({
      probes: [am],
      probeValues,
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Checks gate line endpoints and handles
    expect(ctx.moveTo).toHaveBeenCalled();
    expect(ctx.lineTo).toHaveBeenCalled();

    // Checks readout pill containing "I1:" and "1.42"
    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    const readoutText = texts.find((t) => t.includes('I1:') && t.includes('1.42'));
    expect(readoutText).toBeDefined();
    expect(readoutText).toContain('A');
  });

  test('renders thermometer with dashed sampling box, center handle, and temperature readout pill', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const tm: ThermometerProbe = {
      id: 't1',
      type: 'thermometer',
      label: 'T1',
      x: 25,
      y: 20,
      radius: 2,
    };
    const probeValues = new Map([['t1', 0.25]]);
    const state = makeDefaultState({
      probes: [tm],
      probeValues,
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Checks sampling box
    expect(ctx.strokeRect).toHaveBeenCalled();

    // Checks readout pill containing "T1:" and "0.25"
    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    const readoutText = texts.find((t) => t.includes('T1:') && t.includes('0.25'));
    expect(readoutText).toBeDefined();
  });

  test('renders thermometer with rectangular extents rx and ry scaling strokeRect box dimensions', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const tm: ThermometerProbe = {
      id: 't1',
      type: 'thermometer',
      label: 'T_wire',
      x: 35,
      y: 26.5,
      rx: 18,
      ry: 2,
    };
    const state = makeDefaultState({
      probes: [tm],
      probeValues: new Map([['t1', 0.32]]),
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    const strokeRectCalls = ctx.calls.filter((c) => c.method === 'strokeRect');
    expect(strokeRectCalls.length).toBeGreaterThanOrEqual(1);
    const lastRect = strokeRectCalls[strokeRectCalls.length - 1];
    const boxW = lastRect.args[2] as number;
    const boxH = lastRect.args[3] as number;
    // With rx = 18 and ry = 2, boxW / boxH should be 18 / 2 = 9
    expect(boxW / boxH).toBeCloseTo(9, 2);
  });

  test('skips probe rendering entirely when allowProbes is false', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const vm: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 20,
      bx: 30,
      by: 20,
    };
    const state = makeDefaultState({
      allowProbes: false,
      probes: [vm],
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    expect(textCalls.length).toBe(0);
  });

  test('draws expanded highlight ring when hoveredHandle or activeHandle matches a probe handle', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const vm: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 20,
      bx: 30,
      by: 20,
    };

    // Hovered handle 'a'
    const stateHover = makeDefaultState({
      probes: [vm],
      hoveredHandle: { probeId: 'v1', handle: 'a' },
    });
    renderCanvasOverlay(ctx, 800, 600, camera, stateHover);

    // Active handle 'b'
    const ctx2 = createMockContext();
    const stateActive = makeDefaultState({
      probes: [vm],
      activeHandle: { probeId: 'v1', handle: 'b' },
    });
    renderCanvasOverlay(ctx2, 800, 600, camera, stateActive);

    // Both should trigger additional arc calls for outer highlight rings
    expect(ctx.arc).toHaveBeenCalled();
    expect(ctx2.arc).toHaveBeenCalled();
  });

  test('renders snapped brush footprint and grid lines when hoverWorld is set and brushVisible is true', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      hoverWorld: { x: 10.2, y: 15.8 },
      brushVisible: true,
      selectedBrush: 'metal',
      brushSize: 3,
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Footprint fill and stroke
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.strokeRect).toHaveBeenCalled();

    // Label pill e.g. "Metal (3×3)"
    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    expect(texts.some((t) => t.includes('Metal') && t.includes('3×3'))).toBe(true);
  });

  test('draws diagonal cross lines when selectedBrush is eraser', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      hoverWorld: { x: 10, y: 10 },
      brushVisible: true,
      selectedBrush: 'eraser',
      brushSize: 2,
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Footprint fill & diagonal cross lines
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();

    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    expect(texts.some((t) => t.includes('Eraser'))).toBe(true);
  });

  test('suppresses brush footprint preview when a probe handle is active or hovered', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      hoverWorld: { x: 10, y: 10 },
      brushVisible: true,
      hoveredHandle: { probeId: 'v1', handle: 'a' },
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    // Should NOT have brush label
    expect(texts.some((t) => t.includes('Metal'))).toBe(false);
  });

  test('renders switch toggle highlight when running and hovering a switch site', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      running: true,
      hoverWorld: { x: 20, y: 20 },
      brushVisible: true,
    });
    // Paint a switch at (20, 20)
    applyBrushAtSite(state.scene, 20, 20, 'switch', 1);

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const texts = textCalls.map((c) => String(c.args[0]));
    expect(texts.some((t) => t.includes('toggle switch'))).toBe(true);
    // Should NOT render regular brush label
    expect(texts.some((t) => t.includes('Metal'))).toBe(false);
  });

  test('scales coordinates accurately on high-DPI screens using camera.dpr', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 2.0); // dpr = 2.0
    const vm: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 20,
      bx: 30,
      by: 20,
    };
    const state = makeDefaultState({
      probes: [vm],
    });

    renderCanvasOverlay(ctx, 1600, 1200, camera, state);

    // Verify clearRect cleared the full backing canvas width/height
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1600, 1200);

    // Verify arc pin coordinates were scaled by DPR = 2.0
    const arcCalls = ctx.calls.filter((c) => c.method === 'arc');
    expect(arcCalls.length).toBeGreaterThanOrEqual(2);
    const pinA = arcCalls[0].args;
    const pinB = arcCalls[1].args;
    // World x=10 vs x=30: dx = 20 sites. At zoom=10, CSS dx=200. At dpr=2, canvas dx=400.
    const screenDx = Math.abs(Number(pinB[0]) - Number(pinA[0]));
    expect(screenDx).toBeCloseTo(20 * camera.state.zoom * 2.0, 1);
  });
});

describe('resolveCanvasCursor', () => {
  test('returns "grabbing" when isPanning is true regardless of other flags', () => {
    expect(
      resolveCanvasCursor({
        isPanning: true,
        activeHandle: false,
        hoveredHandle: true,
        isSwitchHoverWhileRunning: true,
        canPaint: true,
      }),
    ).toBe('grabbing');
  });

  test('returns "grabbing" when activeHandle is true', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: true,
        hoveredHandle: true,
        isSwitchHoverWhileRunning: true,
        canPaint: true,
      }),
    ).toBe('grabbing');
  });

  test('returns "grab" when hoveredHandle is true and not dragging/panning', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: false,
        hoveredHandle: true,
        isSwitchHoverWhileRunning: true,
        canPaint: true,
      }),
    ).toBe('grab');
  });

  test('returns "pointer" when hovering a switch while running and not on a handle', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: false,
        hoveredHandle: false,
        isSwitchHoverWhileRunning: true,
        canPaint: true,
      }),
    ).toBe('pointer');
  });

  test('returns "pointer" when hovering a PSU electrode and not on a handle', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: false,
        hoveredHandle: false,
        isSwitchHoverWhileRunning: false,
        canPaint: true,
        isElectrodeHover: true,
      }),
    ).toBe('pointer');
  });

  test('returns "crosshair" when canPaint is true and no handles/switches/electrodes hovered', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: false,
        hoveredHandle: false,
        isSwitchHoverWhileRunning: false,
        canPaint: true,
      }),
    ).toBe('crosshair');
  });

  test('returns "default" when none of the conditions apply', () => {
    expect(
      resolveCanvasCursor({
        isPanning: false,
        activeHandle: false,
        hoveredHandle: false,
        isSwitchHoverWhileRunning: false,
        canPaint: false,
      }),
    ).toBe('default');
  });

  test('renders compact badge pill at centroid of PSU electrodes (DC and AC modes)', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const scene = createScene(50, 40, 100);

    // Paint an electrode at (10, 20) with size 2
    applyBrushAtSite(scene, 10, 20, 'contactPlus', 2);
    // Add second electrode at (30, 20) with size 2
    applyBrushAtSite(scene, 30, 20, 'contactMinus', 2);

    scene.electrodes = [
      {
        id: 1,
        label: 'PSU #1',
        mode: 'dc',
        dcVoltage: 1.5,
        acAmplitude: 0,
        frequency: 0.15,
        phase: 0,
        workFunction: 0.08,
      },
      {
        id: 2,
        label: 'PSU #2',
        mode: 'ac',
        dcVoltage: 0,
        acAmplitude: 3.0,
        frequency: 0.25,
        phase: 0,
        workFunction: 0.08,
      },
    ];

    const state: OverlayRenderState = {
      scene,
      running: false,
      allowProbes: false,
      probes: [],
      probeValues: new Map(),
      probeColors: ['#38BDF8'],
      hoveredHandle: null,
      activeHandle: null,
      hoverWorld: null,
      selectedBrush: 'metal',
      brushSize: 2,
      brushVisible: false,
    };

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Look for badge pill text in fillText calls
    const filledTexts = ctx.calls
      .filter((c) => c.method === 'fillText')
      .map((c) => c.args[0] as string);

    expect(filledTexts.some((t) => t.includes('⚡ PSU #1: +1.5 V'))).toBe(true);
    expect(filledTexts.some((t) => t.includes('⚡ PSU #2: 3.0V~ 0.25 Hz'))).toBe(true);
  });

  test('suppresses off-screen PSU electrode badges and formats visible slow AC badges with spaced 0.005 Hz', () => {
    clearElectrodeCache();
    const ctx = createMockContext();
    const scene = createScene(70, 40, 100);
    // Bottom-row electrodes outside the zoomed upper L08 sub-region.
    applyBrushAtSite(scene, 10, 5, 'contactPlus', 2);
    applyBrushAtSite(scene, 30, 5, 'contactMinus', 2);
    scene.electrodes = [
      {
        id: 1,
        label: 'PSU #1',
        mode: 'dc',
        dcVoltage: 1.5,
        acAmplitude: 0,
        frequency: 0.15,
        phase: 0,
        workFunction: 0.08,
      },
      {
        id: 2,
        label: 'PSU #2',
        mode: 'ac',
        dcVoltage: 0,
        acAmplitude: 4.0,
        frequency: 0.25,
        phase: 0,
        workFunction: 0.08,
      },
    ];
    const offscreenCamera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const offscreenSafe = computeSafeRect(800, 600, false);
    offscreenCamera.fitToRect({ x0: 20, y0: 19, x1: 50, y1: 34 }, offscreenSafe);
    const offscreenVis = offscreenCamera.visibleGridRect(offscreenSafe);
    const discovered = discoverElectrodesCached(scene, 1);
    expect(discovered.electrodes).toHaveLength(2);
    expect(
      isElectrodeVisibleInRect(discovered.electrodes[0].sites, offscreenVis),
    ).toBe(false);
    expect(isElectrodeVisibleInRect([], offscreenVis)).toBe(false);

    const state: OverlayRenderState = makeDefaultState({ scene, sceneVersion: 1 });
    renderCanvasOverlay(ctx, 800, 600, offscreenCamera, state);
    const offscreenTexts = ctx.calls
      .filter((c) => c.method === 'fillText')
      .map((c) => String(c.args[0]));
    expect(offscreenTexts.some((t) => t.includes('⚡'))).toBe(false);

    // Visible AC electrode with 0.005 Hz frequency emits the spaced three-decimal badge.
    clearElectrodeCache();
    const visibleScene = createScene(70, 40, 101);
    applyBrushAtSite(visibleScene, 30, 26, 'contactPlus', 2);
    visibleScene.electrodes = [
      {
        id: 1,
        label: 'PSU #2',
        mode: 'ac',
        dcVoltage: 0,
        acAmplitude: 4.0,
        frequency: 0.005,
        phase: 0,
        workFunction: 0.08,
      },
    ];
    const visibleCtx = createMockContext();
    const visibleCamera = new ViewportCamera(70, 40, 800, 600, 1.0);
    const visibleSafe = computeSafeRect(800, 600, false);
    visibleCamera.fitToRect({ x0: 20, y0: 19, x1: 50, y1: 34 }, visibleSafe);
    renderCanvasOverlay(visibleCtx, 800, 600, visibleCamera, makeDefaultState({ scene: visibleScene, sceneVersion: 1 }));
    const visibleTexts = visibleCtx.calls
      .filter((c) => c.method === 'fillText')
      .map((c) => String(c.args[0]));
    expect(visibleTexts.some((t) => t.includes('⚡ PSU #2: 4.0V~ 0.005 Hz'))).toBe(true);
  });

  describe('Electrode Discovery Memoization on sceneVersion', () => {
    test('discoverElectrodesCached returns identical object reference when sceneVersion is unchanged', () => {
      clearElectrodeCache();
      const scene = createScene(50, 40, 100);
      applyBrushAtSite(scene, 10, 20, 'contactPlus', 2);

      const res1 = discoverElectrodesCached(scene, 0);
      expect(res1).toBeDefined();
      expect(res1.electrodes.length).toBe(1);

      const res2 = discoverElectrodesCached(scene, 0);
      expect(res2).toBe(res1); // Exact identical object reference (cached)

      // When sceneVersion increments, recomputes
      applyBrushAtSite(scene, 30, 20, 'contactMinus', 2);
      const res3 = discoverElectrodesCached(scene, 1);
      expect(res3).not.toBe(res1);
      expect(res3.electrodes.length).toBe(2);

      // Subsequent call with sceneVersion 1 returns the newly cached result
      const res4 = discoverElectrodesCached(scene, 1);
      expect(res4).toBe(res3);
    });

    test('clearElectrodeCache resets the memoized entries', () => {
      clearElectrodeCache();
      const scene = createScene(50, 40, 100);
      applyBrushAtSite(scene, 10, 20, 'contactPlus', 2);

      const res1 = discoverElectrodesCached(scene, 0);
      clearElectrodeCache();
      const res2 = discoverElectrodesCached(scene, 0);
      expect(res2).not.toBe(res1);
    });

    test('discoverElectrodesCached bypasses cache when sceneVersion is undefined', () => {
      clearElectrodeCache();
      const scene = createScene(50, 40, 100);
      applyBrushAtSite(scene, 10, 20, 'contactPlus', 2);

      const res1 = discoverElectrodesCached(scene, undefined);
      const res2 = discoverElectrodesCached(scene, undefined);
      expect(res1).not.toBe(res2);
    });

    test('renderCanvasOverlay memoizes discoverElectrodes call when sceneVersion is unchanged', () => {
      clearElectrodeCache();
      const ctx = createMockContext();
      const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
      const scene = createScene(50, 40, 100);
      applyBrushAtSite(scene, 10, 20, 'contactPlus', 2);

      const spy = vi.spyOn(psu, 'discoverElectrodes');
      try {
        const state: OverlayRenderState = makeDefaultState({
          scene,
          sceneVersion: 0,
        });

        // Frame 1
        renderCanvasOverlay(ctx, 800, 600, camera, state);
        expect(spy).toHaveBeenCalledTimes(1);

        // Frame 2 with same sceneVersion: discoverElectrodes must not be called again
        renderCanvasOverlay(ctx, 800, 600, camera, state);
        expect(spy).toHaveBeenCalledTimes(1);

        // Frame 3 with incremented sceneVersion: recomputes
        const state2: OverlayRenderState = {
          ...state,
          sceneVersion: 1,
        };
        renderCanvasOverlay(ctx, 800, 600, camera, state2);
        expect(spy).toHaveBeenCalledTimes(2);

        // Frame 4 with same sceneVersion 1: does not call discoverElectrodes again
        renderCanvasOverlay(ctx, 800, 600, camera, state2);
        expect(spy).toHaveBeenCalledTimes(2);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe('Phase 5C: layoutProbeBadges De-Collision & Floor-Quantized Ghost Brush', () => {
    test('layoutProbeBadges offsets voltmeter normal by 18*dpr, anchors ammeter/thermometer, repels overlapping AABBs, and clamps inside safeRect', () => {
      const camera = new ViewportCamera(112, 64, 1920, 1080, 1.0);
      const safe = computeSafeRect(1920, 1080, false);

      // Co-located voltmeter and ammeter near the top-left of safeRect to test both AABB repulsion and safeRect clamping
      const v1: VoltmeterProbe = {
        id: 'v1',
        type: 'voltmeter',
        label: 'V_1',
        ax: 10,
        ay: 5,
        bx: 20,
        by: 5,
      };
      const v2: VoltmeterProbe = {
        id: 'v2',
        type: 'voltmeter',
        label: 'V_2',
        ax: 10,
        ay: 5,
        bx: 20,
        by: 5,
      };
      const i1: AmmeterProbe = {
        id: 'i1',
        type: 'ammeter',
        label: 'I_1',
        x0: 15,
        y0: 4,
        x1: 15,
        y1: 6,
      };
      const t1: ThermometerProbe = {
        id: 't1',
        type: 'thermometer',
        label: 'T_1',
        x: 30,
        y: 20,
        radius: 2,
      };

      const values = new Map<string, number>([
        ['v1', 2.5],
        ['v2', 1.25],
        ['i1', 0.125],
        ['t1', 0.35],
      ]);

      const badges = layoutProbeBadges(camera, [v1, v2, i1, t1], {
        probeValues: values,
        safeRect: safe,
      });
      expect(badges.length).toBe(4);
      expect(badges[0].color).toBe('#38bdf8'); // V_1
      expect(badges[1].color).toBe('#34d399'); // V_2
      expect(badges[2].color).toBe('#fb7185'); // I_1
      expect(badges[3].color).toBe('#a855f7'); // T_1

      // Identical co-located voltmeters V_1 and V_2 must be pushed apart by 1-pass AABB repulsion
      const dyV12 = Math.abs(badges[0].cy - badges[1].cy);
      const dxV12 = Math.abs(badges[0].cx - badges[1].cx);
      expect(dxV12 + dyV12).toBeGreaterThan(10);

      // Every badge bounding box must lie within safeRect
      for (const b of badges) {
        expect(b.left).toBeGreaterThanOrEqual(safe.left - 1e-3);
        expect(b.top).toBeGreaterThanOrEqual(safe.top - 1e-3);
        expect(b.right).toBeLessThanOrEqual(safe.right + 1e-3);
        expect(b.bottom).toBeLessThanOrEqual(safe.bottom + 1e-3);
      }
    });

    test('Ghost Brush floor-quantizes hoverWorld to match screenToGrid().cell 1-for-1', () => {
      const ctx = createMockContext();
      const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
      const scene = createScene(50, 40, 42);

      // Pick a fractional world coordinate (12.85, 19.92) whose Math.floor is (12, 19)
      // (whereas Math.round would have snapped to (13, 20))
      const { x: sx, y: sy } = camera.worldToScreen(12.85, 19.92);
      const gridHit = screenToGrid(camera, sx, sy);
      expect(gridHit.cell).toEqual({ i: 12, j: 19 });

      const state = makeDefaultState({
        scene,
        hoverWorld: { x: 12.85, y: 19.92 },
        selectedBrush: 'metal',
        brushSize: 1,
        brushVisible: true,
      });

      renderCanvasOverlay(ctx, 800, 600, camera, state);

      // Expected top-left screen position of cell (12, 19) in Y-up world coordinates is (12, 20)
      const { x: expectedX, y: expectedY } = camera.worldToScreen(12, 20);
      const fillRectCall = ctx.calls.find((c) => c.method === 'fillRect');
      expect(fillRectCall).toBeDefined();
      expect(fillRectCall!.args[0]).toBeCloseTo(expectedX, 3);
      expect(fillRectCall!.args[1]).toBeCloseTo(expectedY, 3);
    });

    test('paintMode: "box" renders 1x1 hover footprint regardless of state.brushSize', () => {
      const ctx = createMockContext();
      const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
      const scene = createScene(50, 40, 42);

      const state = makeDefaultState({
        scene,
        hoverWorld: { x: 10.5, y: 15.5 },
        selectedBrush: 'metal',
        brushSize: 5,
        paintMode: 'box',
        brushVisible: true,
      });

      renderCanvasOverlay(ctx, 800, 600, camera, state);

      const fillRectCall = ctx.calls.find((c) => c.method === 'fillRect');
      expect(fillRectCall).toBeDefined();
      const expectedSitePx = camera.state.zoom * 1.0;
      expect(fillRectCall!.args[2]).toBeCloseTo(expectedSitePx, 3);
      expect(fillRectCall!.args[3]).toBeCloseTo(expectedSitePx, 3);

      const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
      expect(textCalls.some((c) => String(c.args[0]).includes('(1×1)'))).toBe(true);
    });
  });
});
