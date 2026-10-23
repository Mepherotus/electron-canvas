import { describe, test, expect } from 'vitest';
import { ViewportCamera, wheelZoomFactor } from '../../src/ui/camera.js';

describe('ViewportCamera', () => {
  describe('High-DPI clamping & setViewport', () => {
    test('setViewport(800, 600, 3.5) sets dpr = 2.0 and returns { bufferWidth: 1600, bufferHeight: 1200 }', () => {
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      const res = camera.setViewport(800, 600, 3.5);
      expect(camera.dpr).toBe(2.0);
      expect(res).toEqual({ bufferWidth: 1600, bufferHeight: 1200 });
      expect(camera.viewportWidth).toBe(800);
      expect(camera.viewportHeight).toBe(600);
    });

    test('clamps dpr correctly across fractional and boundary values', () => {
      const camera = new ViewportCamera(70, 40, 500, 300, 1.5);
      expect(camera.dpr).toBe(1.5);

      const res1 = camera.setViewport(501, 301, 1.5);
      expect(camera.dpr).toBe(1.5);
      expect(res1.bufferWidth).toBe(Math.floor(501 * 1.5));
      expect(res1.bufferHeight).toBe(Math.floor(301 * 1.5));

      const res2 = camera.setViewport(800, 600, 1.0);
      expect(camera.dpr).toBe(1.0);
      expect(res2).toEqual({ bufferWidth: 800, bufferHeight: 600 });
    });
  });

  describe('fitToScene and constructor initialization', () => {
    test('initializes centered on scene and computes fitted zoom within [4, 120]', () => {
      const camera = new ViewportCamera(70, 40, 800, 600, 1.0);
      expect(camera.state.centerX).toBe(35);
      expect(camera.state.centerY).toBe(20);
      // Available width with default padding 0.9: 800 * 0.9 = 720. 720 / 70 = 10.2857
      // Available height: 600 * 0.9 = 540. 540 / 40 = 13.5
      // Min is ~10.2857
      expect(camera.state.zoom).toBeCloseTo(720 / 70, 4);
      expect(camera.state.zoom).toBeGreaterThanOrEqual(4);
      expect(camera.state.zoom).toBeLessThanOrEqual(120);
    });

    test('fitToScene clamps zoom to [4, 120] when scene is huge or tiny', () => {
      const camera = new ViewportCamera(10000, 10000, 800, 600);
      expect(camera.state.zoom).toBe(4);

      const smallCamera = new ViewportCamera(2, 2, 800, 600);
      expect(smallCamera.state.zoom).toBe(120);
    });
  });

  describe('screenToWorld and worldToScreen invertibility', () => {
    test('exact inverses across arbitrary pan and zoom states (error < 10^-9)', () => {
      const camera = new ViewportCamera(70, 40, 800, 600, 2.0);
      const canvasRect = { left: 45, top: 120 };

      const testStates = [
        { cx: 35, cy: 20, zoom: 10 },
        { cx: 10, cy: 30, zoom: 4 },
        { cx: 60, cy: 5, zoom: 120 },
        { cx: 0, cy: 0, zoom: 25.5 },
      ];

      const testWorldPoints = [
        { x: 0, y: 0 },
        { x: 35, y: 20 },
        { x: 70, y: 40 },
        { x: 12.345, y: 28.678 },
        { x: -5, y: 55 },
      ];

      for (const st of testStates) {
        camera.state.centerX = st.cx;
        camera.state.centerY = st.cy;
        camera.state.zoom = st.zoom;

        // Test with canvasRect
        for (const wp of testWorldPoints) {
          const screen = camera.worldToScreen(wp.x, wp.y, canvasRect);
          const worldBack = camera.screenToWorld(screen.x, screen.y, canvasRect);
          expect(Math.abs(worldBack.x - wp.x)).toBeLessThan(1e-9);
          expect(Math.abs(worldBack.y - wp.y)).toBeLessThan(1e-9);
        }

        // Test without canvasRect
        for (const wp of testWorldPoints) {
          const screen = camera.worldToScreen(wp.x, wp.y);
          const worldBack = camera.screenToWorld(screen.x, screen.y);
          expect(Math.abs(worldBack.x - wp.x)).toBeLessThan(1e-9);
          expect(Math.abs(worldBack.y - wp.y)).toBeLessThan(1e-9);
        }
      }
    });

    test('verifies world (0,0) is bottom-left and clientY increases downward', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;

      // Screen center maps to world center
      const centerWorld = camera.screenToWorld(400, 300);
      expect(centerWorld.x).toBeCloseTo(35);
      expect(centerWorld.y).toBeCloseTo(20);

      // Top of screen (clientY = 0) has higher worldY than bottom of screen (clientY = 600)
      const topWorld = camera.screenToWorld(400, 0);
      const bottomWorld = camera.screenToWorld(400, 600);
      expect(topWorld.y).toBeGreaterThan(centerWorld.y);
      expect(bottomWorld.y).toBeLessThan(centerWorld.y);
      expect(topWorld.y - centerWorld.y).toBeCloseTo(300 / 10);
      expect(centerWorld.y - bottomWorld.y).toBeCloseTo(300 / 10);
    });
  });

  describe('zoomAtScreenPoint', () => {
    test('doubles zoom while keeping screen point stationary within clamp limits (error < 10^-6)', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;

      const clientX = 250;
      const clientY = 180;
      const worldBefore = camera.screenToWorld(clientX, clientY);

      camera.zoomAtScreenPoint(2.0, clientX, clientY, 70, 40);

      expect(camera.state.zoom).toBe(20);
      const worldAfter = camera.screenToWorld(clientX, clientY);
      expect(Math.abs(worldAfter.x - worldBefore.x)).toBeLessThan(1e-6);
      expect(Math.abs(worldAfter.y - worldBefore.y)).toBeLessThan(1e-6);
    });

    test('respects canvasRect offset when zooming at screen point', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;
      const canvasRect = { left: 50, top: 100 };

      const clientX = 300;
      const clientY = 250;
      const worldBefore = camera.screenToWorld(clientX, clientY, canvasRect);

      camera.zoomAtScreenPoint(1.5, clientX, clientY, 70, 40, canvasRect);

      expect(camera.state.zoom).toBe(15);
      const worldAfter = camera.screenToWorld(clientX, clientY, canvasRect);
      expect(Math.abs(worldAfter.x - worldBefore.x)).toBeLessThan(1e-6);
      expect(Math.abs(worldAfter.y - worldBefore.y)).toBeLessThan(1e-6);
    });

    test('clamps zoom to [4, 120]', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.zoom = 100;
      camera.zoomAtScreenPoint(2.0, 400, 300, 70, 40);
      expect(camera.state.zoom).toBe(120);

      camera.zoomAtScreenPoint(0.01, 400, 300, 70, 40);
      expect(camera.state.zoom).toBe(4);
    });
  });

  describe('panByScreenDelta', () => {
    test('moves camera centerX and centerY with correct directional signs', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;

      // Dragging right (+50px) shifts centerX left (-5 sites)
      // Dragging down (+30px, clientY increases) shifts centerY up (+3 sites)
      camera.panByScreenDelta(50, 30, 70, 40);
      expect(camera.state.centerX).toBe(30);
      expect(camera.state.centerY).toBe(23);
    });

    test('panByScreenDelta(1e6, 1e6, 70, 40) and panByScreenDelta(-1e6, -1e6, 70, 40) clamp centerX to [0, 70] and centerY to [0, 40]', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);

      camera.panByScreenDelta(1e6, 1e6, 70, 40);
      expect(camera.state.centerX).toBe(0);
      expect(camera.state.centerY).toBe(40);

      camera.panByScreenDelta(-1e6, -1e6, 70, 40);
      expect(camera.state.centerX).toBe(70);
      expect(camera.state.centerY).toBe(0);
    });
  });

  describe('worldToSite', () => {
    test('converts screen coords to lattice site with inBounds flag and clamped indices', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;

      // Center of screen (400, 300) -> world (35, 20) -> site i = 35, j = 20, inBounds = true
      const siteCenter = camera.worldToSite(400, 300, 70, 40);
      expect(siteCenter).toEqual({ i: 35, j: 20, inBounds: true });

      // Far outside to the left and bottom in world
      // dx = -1000px -> worldX = 35 - 100 = -65 -> i clamped to 0, inBounds = false
      const siteOff = camera.worldToSite(-1000, -1000, 70, 40);
      expect(siteOff.inBounds).toBe(false);
      expect(siteOff.i).toBe(0);
      expect(siteOff.j).toBe(39); // Y is high because clientY is negative, so worldY is high -> clamped to 39
    });

    test('correctly handles boundary edge coordinates', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 10;

      // Find screen pos for world (0, 0)
      const screen00 = camera.worldToScreen(0, 0);
      const site00 = camera.worldToSite(screen00.x, screen00.y, 70, 40);
      expect(site00).toEqual({ i: 0, j: 0, inBounds: true });

      // World point at exact sceneW: (70, 20) is NOT in bounds [0, sceneW)
      const screenW = camera.worldToScreen(70, 20);
      const siteW = camera.worldToSite(screenW.x, screenW.y, 70, 40);
      expect(siteW.inBounds).toBe(false);
      expect(siteW.i).toBe(69);
    });
  });

  describe('toNdcTransform', () => {
    test('maps (centerX, centerY) to [0, 0] in NDC and maps (centerX + viewportWidth / (2 * zoom), centerY + viewportHeight / (2 * zoom)) to [1, 1]', () => {
      const camera = new ViewportCamera(70, 40, 800, 600);
      camera.state.centerX = 35;
      camera.state.centerY = 20;
      camera.state.zoom = 15;

      const [scaleX, scaleY, offsetX, offsetY] = camera.toNdcTransform();

      // Transform function
      const toNdc = (wx: number, wy: number) => ({
        x: wx * scaleX + offsetX,
        y: wy * scaleY + offsetY,
      });

      // (centerX, centerY) -> [0, 0]
      const centerNdc = toNdc(camera.state.centerX, camera.state.centerY);
      expect(centerNdc.x).toBeCloseTo(0, 9);
      expect(centerNdc.y).toBeCloseTo(0, 9);

      // (centerX + viewportWidth / (2 * zoom), centerY + viewportHeight / (2 * zoom)) -> [1, 1]
      const cornerTopRightNdc = toNdc(
        camera.state.centerX + camera.viewportWidth / (2 * camera.state.zoom),
        camera.state.centerY + camera.viewportHeight / (2 * camera.state.zoom),
      );
      expect(cornerTopRightNdc.x).toBeCloseTo(1, 9);
      expect(cornerTopRightNdc.y).toBeCloseTo(1, 9);

      // Bottom-left corner -> [-1, -1]
      const cornerBottomLeftNdc = toNdc(
        camera.state.centerX - camera.viewportWidth / (2 * camera.state.zoom),
        camera.state.centerY - camera.viewportHeight / (2 * camera.state.zoom),
      );
      expect(cornerBottomLeftNdc.x).toBeCloseTo(-1, 9);
      expect(cornerBottomLeftNdc.y).toBeCloseTo(-1, 9);
    });
  });

  describe('wheelZoomFactor', () => {
    test('handles deltaMode normalization (DOM_DELTA_PIXEL 0, DOM_DELTA_LINE 1, DOM_DELTA_PAGE 2)', () => {
      // deltaMode 0 (pixel units)
      const factorPixel = wheelZoomFactor(100, 0, false);
      expect(factorPixel).toBeCloseTo(Math.exp(-100 * 0.0015), 6);

      // deltaMode 1 (line units: 16px per line)
      expect(wheelZoomFactor(1, 1, false)).toBeCloseTo(wheelZoomFactor(16, 0, false), 9);
      expect(wheelZoomFactor(10, 1, false)).toBeCloseTo(wheelZoomFactor(160, 0, false), 9);
      expect(wheelZoomFactor(-5, 1, false)).toBeCloseTo(wheelZoomFactor(-80, 0, false), 9);

      // deltaMode 2 (page units: 400px per page)
      expect(wheelZoomFactor(1, 2, false)).toBeCloseTo(wheelZoomFactor(400, 0, false), 9);
      expect(wheelZoomFactor(-0.5, 2, false)).toBeCloseTo(wheelZoomFactor(-200, 0, false), 9);

      // Zero delta returns exactly 1.0 regardless of deltaMode
      expect(wheelZoomFactor(0, 0, false)).toBe(1.0);
      expect(wheelZoomFactor(0, 1, false)).toBe(1.0);
      expect(wheelZoomFactor(0, 2, false)).toBe(1.0);
    });

    test('distinguishes ctrlKey trackpad pinch from standard mouse wheel', () => {
      // Zoom in (negative deltaY):
      // ctrlKey = false uses wheel rate 0.0015; ctrlKey = true uses pinch rate 0.01 (6.67x stronger)
      const deltaYIn = -20;
      const wheelIn = wheelZoomFactor(deltaYIn, 0, false);
      const pinchIn = wheelZoomFactor(deltaYIn, 0, true);

      expect(wheelIn).toBeCloseTo(Math.exp(20 * 0.0015), 6);
      expect(pinchIn).toBeCloseTo(Math.exp(20 * 0.01), 6);
      expect(pinchIn).toBeGreaterThan(wheelIn);
      expect(wheelIn).toBeGreaterThan(1.0);
      expect(pinchIn).toBeGreaterThan(1.0);

      // Zoom out (positive deltaY):
      const deltaYOut = 20;
      const wheelOut = wheelZoomFactor(deltaYOut, 0, false);
      const pinchOut = wheelZoomFactor(deltaYOut, 0, true);

      expect(wheelOut).toBeCloseTo(Math.exp(-20 * 0.0015), 6);
      expect(pinchOut).toBeCloseTo(Math.exp(-20 * 0.01), 6);
      expect(pinchOut).toBeLessThan(wheelOut);
      expect(wheelOut).toBeLessThan(1.0);
      expect(pinchOut).toBeLessThan(1.0);
    });

    test('scales zoom rate proportionally with sensitivity parameter', () => {
      const delta = 50;
      const defaultFactor = wheelZoomFactor(delta, 0, false, 1.0);
      const doubleFactor = wheelZoomFactor(delta, 0, false, 2.0);
      const halfFactor = wheelZoomFactor(delta, 0, false, 0.5);
      const zeroFactor = wheelZoomFactor(delta, 0, false, 0.0);

      expect(defaultFactor).toBeCloseTo(Math.exp(-50 * 0.0015), 6);
      expect(doubleFactor).toBeCloseTo(Math.exp(-50 * 0.0015 * 2.0), 6);
      expect(halfFactor).toBeCloseTo(Math.exp(-50 * 0.0015 * 0.5), 6);
      expect(zeroFactor).toBe(1.0);

      // Higher sensitivity zooms out faster on positive delta
      expect(doubleFactor).toBeLessThan(defaultFactor);
      expect(defaultFactor).toBeLessThan(halfFactor);
    });

    test('clamps zoom multipliers to [0.5, 2.0] and handles extreme/non-finite inputs', () => {
      // Negative delta (zoom in) clamps to 2.0 when finite
      expect(wheelZoomFactor(-1000, 0, false)).toBe(2.0);
      expect(wheelZoomFactor(-10000, 0, true)).toBe(2.0);

      // Positive delta (zoom out) clamps to 0.5
      expect(wheelZoomFactor(1000, 0, false)).toBe(0.5);
      expect(wheelZoomFactor(10000, 0, true)).toBe(0.5);
      expect(wheelZoomFactor(1e9, 0, false)).toBe(0.5);

      // Boundary values remain within [0.5, 2.0]
      const f1 = wheelZoomFactor(-100, 0, true, 3.0);
      const f2 = wheelZoomFactor(100, 0, true, 3.0);
      expect(f1).toBeLessThanOrEqual(2.0);
      expect(f1).toBeGreaterThanOrEqual(0.5);
      expect(f2).toBeLessThanOrEqual(2.0);
      expect(f2).toBeGreaterThanOrEqual(0.5);

      // Non-finite delta or exponential overflow returns safe 1.0 fallback
      expect(wheelZoomFactor(NaN, 0, false)).toBe(1.0);
      expect(wheelZoomFactor(-1e9, 0, false)).toBe(1.0);
      expect(wheelZoomFactor(Infinity, 0, false)).toBe(0.5);
      expect(wheelZoomFactor(-Infinity, 0, false)).toBe(1.0);
    });
  });
});

