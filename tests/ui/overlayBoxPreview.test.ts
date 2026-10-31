import { describe, test, expect, vi } from 'vitest';
import {
  renderCanvasOverlay,
  type OverlayRenderState,
} from '../../src/ui/overlay.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import { createScene } from '../../src/sim/scene.js';
import { BRUSH_OVERLAY_STYLES } from '../../src/ui/painter.js';

function createMockContext() {
  const calls: { method: string; args: unknown[]; fillStyle?: string; strokeStyle?: string }[] = [];
  const ctx = {
    calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineDash: [] as number[],
    clearRect: vi.fn((x, y, w, h) => calls.push({ method: 'clearRect', args: [x, y, w, h] })),
    fillRect: vi.fn((x, y, w, h) =>
      calls.push({ method: 'fillRect', args: [x, y, w, h], fillStyle: ctx.fillStyle }),
    ),
    strokeRect: vi.fn((x, y, w, h) =>
      calls.push({ method: 'strokeRect', args: [x, y, w, h], strokeStyle: ctx.strokeStyle }),
    ),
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
      ctx.lineDash = dash;
      calls.push({ method: 'setLineDash', args: [dash] });
    }),
    save: vi.fn(() => calls.push({ method: 'save', args: [] })),
    restore: vi.fn(() => calls.push({ method: 'restore', args: [] })),
  };
  return ctx as unknown as CanvasRenderingContext2D & {
    calls: { method: string; args: unknown[]; fillStyle?: string; strokeStyle?: string }[];
  };
}

function makeDefaultState(overrides?: Partial<OverlayRenderState>): OverlayRenderState {
  const scene = createScene(50, 40, 100);
  return {
    scene,
    running: false,
    allowProbes: false,
    probes: [],
    probeValues: new Map(),
    probeColors: [],
    hoveredHandle: null,
    activeHandle: null,
    hoverWorld: null,
    selectedBrush: 'metal',
    brushSize: 1,
    brushVisible: false,
    boxPreview: null,
    ...overrides,
  };
}

describe('renderCanvasOverlay box paint preview', () => {
  test('renders live box preview rectangle with dashed border and brush styling', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      boxPreview: { x0: 5, y0: 5, x1: 15, y1: 10, brush: 'metal' },
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Dashed border styling
    const dpr = camera.dpr || 1.0;
    expect(ctx.setLineDash).toHaveBeenCalledWith([4 * dpr, 4 * dpr]);

    // Box dimensions in world coordinates: [5, 15] x [5, 10]
    // Taking cell unit into account, site x in [5, 15] spans [5, 16] in world X (width = 11 sites).
    // Site y in [5, 10] spans [5, 11] in world Y (height = 6 sites).
    const sTopLeft = camera.worldToScreen(5, 11);
    const expectedX = sTopLeft.x * dpr;
    const expectedY = sTopLeft.y * dpr;
    const expectedW = 11 * camera.state.zoom * dpr;
    const expectedH = 6 * camera.state.zoom * dpr;

    // Must fill rectangle with brush fill
    const fillCall = ctx.calls.find(
      (c) =>
        c.method === 'fillRect' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-4 &&
        Math.abs((c.args[2] as number) - expectedW) < 1e-4 &&
        Math.abs((c.args[3] as number) - expectedH) < 1e-4,
    );
    expect(fillCall).toBeDefined();
    expect(fillCall?.fillStyle).toBe(BRUSH_OVERLAY_STYLES.metal.fill);

    // Must stroke rectangle with dashed stroke and brush stroke color
    const strokeCall = ctx.calls.find(
      (c) =>
        c.method === 'strokeRect' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-4 &&
        Math.abs((c.args[2] as number) - expectedW) < 1e-4 &&
        Math.abs((c.args[3] as number) - expectedH) < 1e-4,
    );
    expect(strokeCall).toBeDefined();
    expect(strokeCall?.strokeStyle).toBe(BRUSH_OVERLAY_STYLES.metal.stroke);
  });

  test('renders dimension badge text pill with dimension info', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      boxPreview: { x0: 5, y0: 5, x1: 15, y1: 10, brush: 'metal' },
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Badge text should reflect [11 × 6 cells]
    const textCalls = ctx.calls.filter((c) => c.method === 'fillText');
    const badgeCall = textCalls.find(
      (c) => typeof c.args[0] === 'string' && /11\s*[×x]\s*6\s*cells/.test(c.args[0] as string),
    );
    expect(badgeCall).toBeDefined();
    expect(badgeCall?.args[0]).toBe('[11 × 6 cells]');
  });

  test('suppresses freehand hover brush footprint when boxPreview is active', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      hoverWorld: { x: 30, y: 25 },
      brushVisible: true,
      brushSize: 2,
      boxPreview: { x0: 5, y0: 5, x1: 15, y1: 10, brush: 'metal' },
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    // Hover site (30, 25) should NOT have its brush preview rendered
    const sHover = camera.worldToScreen(30, 25);
    const hoverX = sHover.x * (camera.dpr || 1.0);
    const hoverY = sHover.y * (camera.dpr || 1.0);

    const hoverFootprintFill = ctx.calls.find(
      (c) =>
        c.method === 'fillRect' &&
        Math.abs((c.args[0] as number) - hoverX) < 10 &&
        Math.abs((c.args[1] as number) - hoverY) < 10,
    );
    expect(hoverFootprintFill).toBeUndefined();

    // Box preview fill SHOULD be rendered
    const sBoxTopLeft = camera.worldToScreen(5, 11);
    const expectedX = sBoxTopLeft.x * (camera.dpr || 1.0);
    const expectedY = sBoxTopLeft.y * (camera.dpr || 1.0);
    const boxFill = ctx.calls.find(
      (c) =>
        c.method === 'fillRect' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-4,
    );
    expect(boxFill).toBeDefined();
  });

  test('handles inverted coordinate drag and defaults to state.selectedBrush if brush not specified', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);
    const state = makeDefaultState({
      selectedBrush: 'insulator',
      boxPreview: { x0: 15, y0: 10, x1: 5, y1: 5 }, // inverted drag, no brush property
    });

    renderCanvasOverlay(ctx, 800, 600, camera, state);

    const dpr = camera.dpr || 1.0;
    const sTopLeft = camera.worldToScreen(5, 11);
    const expectedX = sTopLeft.x * dpr;
    const expectedY = sTopLeft.y * dpr;

    const fillCall = ctx.calls.find(
      (c) =>
        c.method === 'fillRect' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-4,
    );
    expect(fillCall).toBeDefined();
    expect(fillCall?.fillStyle).toBe(BRUSH_OVERLAY_STYLES.insulator.fill);

    const badgeCall = ctx.calls.find(
      (c) => typeof c.args[0] === 'string' && /11\s*[×x]\s*6\s*cells/.test(c.args[0] as string),
    );
    expect(badgeCall).toBeDefined();
    expect(badgeCall?.args[0]).toBe('[11 × 6 cells]');
  });

  test('safely clips box preview to scene bounds and ignores completely out-of-bounds preview', () => {
    const ctx = createMockContext();
    const camera = new ViewportCamera(50, 40, 800, 600, 1.0);

    // Completely out of bounds preview
    const stateOob = makeDefaultState({
      boxPreview: { x0: -20, y0: -20, x1: -5, y1: -5, brush: 'metal' },
    });
    renderCanvasOverlay(ctx, 800, 600, camera, stateOob);
    // Only clearRect should be called, no fillRect
    expect(ctx.calls.filter((c) => c.method === 'fillRect').length).toBe(0);

    // Partially out of bounds preview (x clipped to 0, y clipped to scene bounds)
    const ctx2 = createMockContext();
    const statePartial = makeDefaultState({
      boxPreview: { x0: -5, y0: 5, x1: 5, y1: 10, brush: 'metal' },
    });
    renderCanvasOverlay(ctx2, 800, 600, camera, statePartial);

    // minX is clipped to 0, maxX is 5 -> 6 sites wide (from 0 to 6 in world space)
    const dpr = camera.dpr || 1.0;
    const sTopLeft = camera.worldToScreen(0, 11);
    const expectedX = sTopLeft.x * dpr;
    const expectedY = sTopLeft.y * dpr;
    const expectedW = 6 * camera.state.zoom * dpr;
    const expectedH = 6 * camera.state.zoom * dpr;

    const fillCall = ctx2.calls.find(
      (c) =>
        c.method === 'fillRect' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-4 &&
        Math.abs((c.args[2] as number) - expectedW) < 1e-4 &&
        Math.abs((c.args[3] as number) - expectedH) < 1e-4,
    );
    expect(fillCall).toBeDefined();

    const badgeCall = ctx2.calls.find(
      (c) => typeof c.args[0] === 'string' && /6\s*[×x]\s*6\s*cells/.test(c.args[0] as string),
    );
    expect(badgeCall).toBeDefined();
    expect(badgeCall?.args[0]).toBe('[6 × 6 cells]');
  });
});
