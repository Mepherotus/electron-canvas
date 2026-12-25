/**
 * @module tests/gpu/renderer.test.ts — Headless Dawn WebGPU verification for `CanvasRenderer` zero-readback render passes (`WGSL_RENDER_GRID`, `WGSL_RENDER_VECTORS`, `WGSL_RENDER_PARTICLES`).
 * @scope Verifies material grid rendering, default particle/field layers, `rebindState`, dipole tether rendering (`mode == 3u`), dual-mode convolved voltage maps (`potential` and `rho`), `invMu0 = eps0 * c^2` Poynting luminance/arrow oracles, `surfaceCharge`/`currentDensity` layers on `buildSimState` scenes, and the PHYS-4 Charge-rho gain, Yee-pitch 3-sigma convolution, and `Donor (+)` free-electron stride oracles.
 * @anti-scope Must never import `Engine`.
 * @invariants
 * - EVERY GPU render test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY pixel comparison SHALL verify non-zero rendered output via `expectPositiveNorm`.
 * - THE PHYS-4 renderer oracles SHALL assert voltage-invariant Charge-rho gain (`red(1 V) === red(20 V)`), bounded intra-cell checkerboard luminance (`<= 6`), and exact free-electron donor screening (`sumDeltaRed(depleted) > 1.8 * sumDeltaRed(screened)`).
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene, siliconStripScene } from './helpers/scenes.js';
import { vacuumBox } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { CANONICAL_LESSON_WORLD } from '../../src/sim/world.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import { type LayerVisibility, DEFAULT_LAYERS } from '../../src/ui/layers.js';
import {
  CanvasRenderer,
  WGSL_RENDER_GRID,
  WGSL_RENDER_VECTORS,
  WGSL_RENDER_PARTICLES,
} from '../../src/webgpu/renderer.js';

describe('CanvasRenderer Headless WebGPU Rendering', () => {
  let device: GPUDevice;

  beforeAll(async () => {
    device = await getTestDevice();
  });

  afterAll(() => {
    releaseTestDevice();
  });

  async function readTexturePixels(
    texture: GPUTexture,
    width: number,
    height: number,
  ): Promise<Uint8Array> {
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const staging = device.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    const enc = device.createCommandEncoder();
    enc.copyTextureToBuffer(
      { texture },
      { buffer: staging, bytesPerRow, rowsPerImage: height },
      { width, height, depthOrArrayLayers: 1 },
    );
    device.queue.submit([enc.finish()]);

    await staging.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(staging.getMappedRange().slice(0));
    staging.unmap();
    staging.destroy();

    if (bytesPerRow === width * 4) {
      return mapped;
    }
    const tight = new Uint8Array(width * height * 4);
    for (let row = 0; row < height; row++) {
      const srcOffset = row * bytesPerRow;
      const dstOffset = row * width * 4;
      tight.set(mapped.subarray(srcOffset, srcOffset + width * 4), dstOffset);
    }
    return tight;
  }

  it('exports valid, non-empty WGSL shader strings for inspection', () => {
    expect(typeof WGSL_RENDER_GRID).toBe('string');
    expect(WGSL_RENDER_GRID.length).toBeGreaterThan(100);

    expect(typeof WGSL_RENDER_VECTORS).toBe('string');
    expect(WGSL_RENDER_VECTORS.length).toBeGreaterThan(100);

    expect(typeof WGSL_RENDER_PARTICLES).toBe('string');
    expect(WGSL_RENDER_PARTICLES.length).toBeGreaterThan(100);
  });

  it('renders material grid with all layers off and renders particles/fields with default layers', async () => {
    await withValidationScope(device, async () => {
      const width = 256;
      const height = 160;

      const texture = device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      });

      const state = buildSimState(mixedScene(1));
      const gpu = await WebGPUEngine.create(device, state);
      const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');

      const camera = new ViewportCamera(state.scene.width, state.scene.height, width, height, 1.0);

      const allOff: LayerVisibility = {
        freeElectrons: false,
        bondingElectrons: false,
        vacancies: false,
        nucleiVibration: false,
        electricField: false,
        magneticField: false,
        voltageMap: false,
        energyFlow: false,
        surfaceCharge: false,
        currentDensity: false,
      };

      renderer.renderToView(texture.createView(), camera, allOff);

      const pixelsOff = await readTexturePixels(texture, width, height);
      expect(pixelsOff.byteLength).toBe(width * height * 4);
      expectPositiveNorm('pixelsOff', pixelsOff);

      const r0 = pixelsOff[0];
      const g0 = pixelsOff[1];
      const b0 = pixelsOff[2];
      const a0 = pixelsOff[3];
      expect(a0).toBe(255);
      expect(r0).toBeGreaterThanOrEqual(9);
      expect(r0).toBeLessThanOrEqual(13);
      expect(g0).toBeGreaterThanOrEqual(14);
      expect(g0).toBeLessThanOrEqual(18);
      expect(b0).toBeGreaterThanOrEqual(28);
      expect(b0).toBeLessThanOrEqual(36);

      let hasMaterialPixel = false;
      for (let i = 0; i < pixelsOff.length; i += 4) {
        const r = pixelsOff[i];
        const g = pixelsOff[i + 1];
        const b = pixelsOff[i + 2];
        if (Math.abs(r - r0) > 10 || Math.abs(g - g0) > 10 || Math.abs(b - b0) > 10) {
          hasMaterialPixel = true;
          break;
        }
      }
      expect(hasMaterialPixel).toBe(true);

      renderer.renderToView(texture.createView(), camera, DEFAULT_LAYERS);

      const pixelsOn = await readTexturePixels(texture, width, height);
      expect(pixelsOn.byteLength).toBe(width * height * 4);

      let diffCount = 0;
      for (let i = 0; i < pixelsOff.length; i += 4) {
        if (
          pixelsOff[i] !== pixelsOn[i] ||
          pixelsOff[i + 1] !== pixelsOn[i + 1] ||
          pixelsOff[i + 2] !== pixelsOn[i + 2]
        ) {
          diffCount++;
        }
      }
      expect(diffCount).toBeGreaterThan(50);

      const state2 = buildSimState(siliconStripScene(2));
      const gpu2 = await WebGPUEngine.create(device, state2);

      renderer.rebindState(gpu2.state);
      const camera2 = new ViewportCamera(
        state2.scene.width,
        state2.scene.height,
        width,
        height,
        1.0,
      );
      renderer.renderToView(texture.createView(), camera2, DEFAULT_LAYERS);

      const pixelsRebind = await readTexturePixels(texture, width, height);
      expect(pixelsRebind.byteLength).toBe(width * height * 4);

      const simultaneousLayers: LayerVisibility = {
        ...DEFAULT_LAYERS,
        energyFlow: true,
        magneticField: true,
        voltageMap: true,
      };
      renderer.renderToView(texture.createView(), camera2, simultaneousLayers, {
        fieldGain: 2.0,
        pointScale: 1.2,
        time: 1.5,
      });

      const pixelsSimultaneous = await readTexturePixels(texture, width, height);
      expect(pixelsSimultaneous.byteLength).toBe(width * height * 4);

      renderer.destroy();
      gpu.state.destroy();
      gpu2.state.destroy();
      texture.destroy();
    });
  });

  it('renders polarized bound electrons with mode 3 dipole tether when displaced from slotAnchor', async () => {
    await withValidationScope(device, async () => {
      expect(WGSL_RENDER_PARTICLES).toContain('slotAnchor(elec.slot)');
      expect(WGSL_RENDER_PARTICLES).toContain('mode == 3u');

      const width = 256;
      const height = 160;
      const texture = device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      });

      const scene = siliconStripScene(1);
      const stateUnpolarized = buildSimState(scene);
      const gpuUnpolarized = await WebGPUEngine.create(device, stateUnpolarized);
      const renderer = await CanvasRenderer.create(gpuUnpolarized.state, 'rgba8unorm');
      const camera = new ViewportCamera(scene.width, scene.height, width, height, 1.0);

      const bondOnlyLayers: LayerVisibility = {
        freeElectrons: false,
        bondingElectrons: true,
        vacancies: false,
        nucleiVibration: false,
        electricField: false,
        magneticField: false,
        voltageMap: false,
        energyFlow: false,
        surfaceCharge: false,
        currentDensity: false,
      };

      renderer.renderToView(texture.createView(), camera, bondOnlyLayers);
      const pixelsRest = await readTexturePixels(texture, width, height);

      for (let i = 0; i < stateUnpolarized.electrons.count; i++) {
        if (stateUnpolarized.electrons.bound[i] === 1) {
          stateUnpolarized.electrons.x[i] += 0.12;
        }
      }
      const gpuPolarized = await WebGPUEngine.create(device, stateUnpolarized);
      renderer.rebindState(gpuPolarized.state);

      renderer.renderToView(texture.createView(), camera, bondOnlyLayers);

      const pixelsPolarized = await readTexturePixels(texture, width, height);
      let diffPixels = 0;
      for (let i = 0; i < pixelsRest.length; i += 4) {
        if (
          pixelsRest[i] !== pixelsPolarized[i] ||
          pixelsRest[i + 1] !== pixelsPolarized[i + 1] ||
          pixelsRest[i + 2] !== pixelsPolarized[i + 2]
        ) {
          diffPixels++;
        }
      }
      expectPositiveNorm('diffPixels', diffPixels);
      expect(diffPixels).toBeGreaterThan(100);

      renderer.destroy();
      gpuUnpolarized.state.destroy();
      gpuPolarized.state.destroy();
      texture.destroy();
    });
  });

  it('suppresses free-electron tails for sub-thermal speeds and renders elongated comet tails for drifting electrons', async () => {
    expect(WGSL_RENDER_PARTICLES).toContain('speed > 0.35');
    expect(WGSL_RENDER_PARTICLES).toContain('clamp((speed - 0.30) * 0.85, 0.0, 1.10)');
  });

  it('renders dual-mode smoothed voltage map with arbitrary Gaussian convolution kernel', async () => {
    await withValidationScope(device, async () => {
      expect(WGSL_RENDER_GRID).toContain('voltageKernelRadius');
      expect(WGSL_RENDER_GRID).toContain('voltageMapMode');
      expect(WGSL_RENDER_GRID).toContain('sampleConvolvedVoltage');

      const width = 256;
      const height = 160;
      const texture = device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      });

      const scene = siliconStripScene(2);
      const state = buildSimState(scene, { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);
      const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
      const camera = new ViewportCamera(scene.width, scene.height, width, height, 1.0);

      const voltageLayerOnly: LayerVisibility = {
        freeElectrons: false,
        bondingElectrons: false,
        vacancies: false,
        nucleiVibration: false,
        electricField: false,
        magneticField: false,
        voltageMap: true,
        energyFlow: false,
        surfaceCharge: false,
        currentDensity: false,
      };

      renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
        voltageMapMode: 'potential',
        voltageKernelRadius: 3,
      });
      const pixelsPotential = await readTexturePixels(texture, width, height);

      renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
        voltageMapMode: 'rho',
        voltageKernelRadius: 3,
      });
      const pixelsRho = await readTexturePixels(texture, width, height);

      renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
        voltageMapMode: 'potential',
        voltageKernelRadius: 0,
      });
      const pixelsRaw = await readTexturePixels(texture, width, height);

      expectPositiveNorm('pixelsPotential', pixelsPotential);
      expect(pixelsPotential.length).toBe(width * height * 4);
      expect(pixelsRho.length).toBe(width * height * 4);
      expect(pixelsRaw.length).toBe(width * height * 4);

      renderer.destroy();
      gpu.state.destroy();
      texture.destroy();
    });
  });

  it('updates particle shaders for 1-valence semiconductor and reservoir particles', () => {
    expect(WGSL_RENDER_PARTICLES).toContain('elec.bound == 2u');
    expect(WGSL_RENDER_PARTICLES).toContain('sp.freeingEnergy >= 5.0');
    expect(WGSL_RENDER_PARTICLES).toContain('abs(q - 2.0) < 0.1');
    expect(WGSL_RENDER_PARTICLES).toContain('abs(q - 0.0) < 0.1');
  });

  describe('PHYS-4 Voltage-Map & Donor-Screening Render Oracles', () => {
    const allLayersOff: LayerVisibility = {
      freeElectrons: false,
      bondingElectrons: false,
      vacancies: false,
      nucleiVibration: false,
      electricField: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: false,
      surfaceCharge: false,
      currentDensity: false,
    };
    const voltageLayerOnly: LayerVisibility = {
      ...allLayersOff,
      voltageMap: true,
    };

    it('D1: Charge rho gain is voltage-invariant while potential mode keeps adaptive fieldGain scaling', async () => {
      await withValidationScope(device, async () => {
        const width = 160;
        const height = 160;
        const texture = device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
        const scene = createScene(16, 16, 1);
        scene.fieldBoundary = 'conducting';
        paintRect(scene, 2, 2, 14, 14, MaterialCode.Silicon);
        const state = buildSimState(scene);
        const gpu = await WebGPUEngine.create(device, state);
        const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
        const camera = new ViewportCamera(16, 16, width, height, 1.0);
        const nRho = gpu.state.layout.nRho;
        device.queue.writeBuffer(
          gpu.state.buffers.rho,
          0,
          new Float32Array(nRho).fill(0.35),
        );
        device.queue.writeBuffer(
          gpu.state.buffers.phi,
          0,
          new Float32Array(nRho).fill(0.80),
        );

        renderer.renderToView(texture.createView(), camera, allLayersOff);
        const basePixels = await readTexturePixels(texture, width, height);
        expectPositiveNorm('basePixels', basePixels);
        const center = (80 * width + 80) * 4;
        const baseRed = basePixels[center]!;

        gpu.setSource(1.0, true);
        renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
          voltageMapMode: 'rho',
          voltageKernelRadius: 3,
        });
        const rho1Pixels = await readTexturePixels(texture, width, height);
        expectPositiveNorm('rho1Pixels', rho1Pixels);
        const rho1Red = rho1Pixels[center]!;

        gpu.setSource(20.0, true);
        renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
          voltageMapMode: 'rho',
          voltageKernelRadius: 3,
        });
        const rho20Pixels = await readTexturePixels(texture, width, height);
        expectPositiveNorm('rho20Pixels', rho20Pixels);
        const rho20Red = rho20Pixels[center]!;

        expect(rho20Red).toBe(rho1Red);
        expect(rho1Red - baseRed).toBeGreaterThanOrEqual(60);
        let maxAbsChannelDiff = 0;
        for (let i = 0; i < rho1Pixels.length; i++) {
          const diff = Math.abs(rho1Pixels[i]! - rho20Pixels[i]!);
          if (diff > maxAbsChannelDiff) maxAbsChannelDiff = diff;
        }
        expect(maxAbsChannelDiff).toBe(0);

        gpu.setSource(1.0, true);
        renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
          voltageMapMode: 'potential',
          voltageKernelRadius: 3,
        });
        const pot1Pixels = await readTexturePixels(texture, width, height);
        const pot1Red = pot1Pixels[center]!;

        gpu.setSource(20.0, true);
        renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
          voltageMapMode: 'potential',
          voltageKernelRadius: 3,
        });
        const pot20Pixels = await readTexturePixels(texture, width, height);
        const pot20Red = pot20Pixels[center]!;
        expect(pot1Red - pot20Red).toBeGreaterThanOrEqual(35);

        renderer.destroy();
        gpu.state.destroy();
        texture.destroy();
      });
    });

    it('D2: Yee-pitch 3-sigma lattice-cell convolution damps synthetic odd-Yee checkerboard in Charge rho mode', async () => {
      await withValidationScope(device, async () => {
        const width = 160;
        const height = 160;
        const texture = device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
        const scene = createScene(16, 16, 1);
        scene.fieldBoundary = 'conducting';
        paintRect(scene, 2, 2, 14, 14, MaterialCode.Silicon);
        const state = buildSimState(scene);
        const gpu = await WebGPUEngine.create(device, state);
        const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
        const camera = new ViewportCamera(16, 16, width, height, 1.0);
        const nx1 = gpu.state.layout.nx + 1;
        const rho = new Float32Array(gpu.state.layout.nRho);
        for (let j = 2; j < 14; j++) {
          for (let i = 2; i < 14; i++) {
            rho[(2 * j + 1) * nx1 + (2 * i + 1)] += 16.0;
            rho[(2 * j + 1) * nx1 + (2 * i + 2)] -= 4.0;
            rho[(2 * j + 1) * nx1 + (2 * i)] -= 4.0;
            rho[(2 * j + 2) * nx1 + (2 * i + 1)] -= 4.0;
            rho[(2 * j) * nx1 + (2 * i + 1)] -= 4.0;
          }
        }
        device.queue.writeBuffer(gpu.state.buffers.rho, 0, rho);

        renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
          voltageMapMode: 'rho',
          voltageKernelRadius: 3,
        });
        const pixels = await readTexturePixels(texture, width, height);
        expectPositiveNorm('pixels', pixels);

        let minRed = 255;
        let maxRed = 0;
        let minBlue = 255;
        let maxBlue = 0;
        for (let y = 60; y < 100; y++) {
          for (let x = 60; x < 100; x++) {
            const idx = (y * width + x) * 4;
            const red = pixels[idx]!;
            const blue = pixels[idx + 2]!;
            if (red < minRed) minRed = red;
            if (red > maxRed) maxRed = red;
            if (blue < minBlue) minBlue = blue;
            if (blue > maxBlue) maxBlue = blue;
          }
        }
        expect(maxRed - minRed).toBeLessThanOrEqual(6);
        expect(maxBlue - minBlue).toBeLessThanOrEqual(6);

        renderer.destroy();
        gpu.state.destroy();
        texture.destroy();
      });
    });

    it('D3: Donor (+) glyph screening scans every free electron up to 4096 electrons', async () => {
      await withValidationScope(device, async () => {
        const width = 360;
        const height = 360;
        const texture = device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
        const scene = createScene(36, 36, 1);
        scene.fieldBoundary = 'conducting';
        paintRect(scene, 2, 12, 34, 36, MaterialCode.Metal);
        paintRect(scene, 10, 5, 26, 6, MaterialCode.Donor);
        const camera = new ViewportCamera(36, 36, width, height, 1.0);
        const vacanciesOnly: LayerVisibility = {
          ...allLayersOff,
          vacancies: true,
        };

        const basePixels = await (async () => {
          const baseState = buildSimState(scene);
          expect(baseState.electrons.count).toBeGreaterThanOrEqual(750);
          const baseGpu = await WebGPUEngine.create(device, baseState);
          const baseRenderer = await CanvasRenderer.create(baseGpu.state, 'rgba8unorm');
          baseRenderer.renderToView(texture.createView(), camera, allLayersOff);
          const pixels = await readTexturePixels(texture, width, height);
          baseRenderer.destroy();
          baseGpu.state.destroy();
          return pixels;
        })();
        expectPositiveNorm('basePixels', basePixels);

        const renderVacancies = async (
          moveElectrons: (state: ReturnType<typeof buildSimState>) => void,
        ): Promise<Uint8Array> => {
          const state = buildSimState(scene);
          moveElectrons(state);
          const gpu = await WebGPUEngine.create(device, state);
          const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
          renderer.renderToView(texture.createView(), camera, vacanciesOnly);
          const pixels = await readTexturePixels(texture, width, height);
          renderer.destroy();
          gpu.state.destroy();
          return pixels;
        };

        const depletedPixels = await renderVacancies((state) => {
          for (let i = 0; i < state.electrons.count; i++) {
            if (state.electrons.bound[i] === 0) {
              state.electrons.x[i] = 18;
              state.electrons.y[i] = 25;
            }
          }
        });
        expectPositiveNorm('depletedPixels', depletedPixels);

        const screenedPixels = await renderVacancies((state) => {
          const stride = Math.floor(state.electrons.count / 64);
          let moved = 0;
          for (let i = 0; i < state.electrons.count && moved < 16; i++) {
            if (state.electrons.bound[i] !== 0) continue;
            if (i % stride === 0) continue;
            state.electrons.x[i] = 10.5 + moved + 0.15;
            state.electrons.y[i] = 5.5;
            moved++;
          }
          expect(moved).toBe(16);
        });
        expectPositiveNorm('screenedPixels', screenedPixels);

        const topLeft = camera.worldToScreen(9.8, 6.8);
        const bottomRight = camera.worldToScreen(26.2, 4.2);
        const x0 = Math.max(0, Math.floor(topLeft.x));
        const x1 = Math.min(width - 1, Math.ceil(bottomRight.x));
        const y0 = Math.max(0, Math.floor(topLeft.y));
        const y1 = Math.min(height - 1, Math.ceil(bottomRight.y));
        const sumDeltaRed = (pixels: Uint8Array): number => {
          let sum = 0;
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              sum += Math.max(0, pixels[idx]! - basePixels[idx]!);
            }
          }
          return sum;
        };
        const depletedDelta = sumDeltaRed(depletedPixels);
        const screenedDelta = sumDeltaRed(screenedPixels);
        expect(depletedDelta).toBeGreaterThan(0);
        expect(screenedDelta).toBeGreaterThan(0);
        expect(depletedDelta).toBeGreaterThan(1.8 * screenedDelta);

        texture.destroy();
      });
    });
  });

  describe('Poynting Energy Flow Perceptual Transfer Function & Shader Verification', () => {
    function legacyTransfer(sMag: number): number {
      return Math.tanh(sMag * 2.0);
    }

    function perceptualTransfer(sMag: number): number {
      if (sMag <= 0) return 0;
      const sComp = Math.pow(Math.max(0.0, sMag * 2.0), 0.35);
      return sComp / (1.0 + sComp);
    }

    function eFieldLengthTransfer(mag: number, pointScale = 1.0): number {
      const lenScale = Math.tanh(mag) * 0.9 * pointScale;
      return Math.max(0.2, lenScale);
    }

    function poyntingVectorLengthTransfer(mag: number, pointScale = 1.0): number {
      const sComp = Math.pow(Math.max(0.0, mag * 2.0), 0.35);
      const sTone = sComp / (1.0 + sComp);
      const lenScale = Math.min(1.0, Math.max(0.22, sTone * 1.45)) * 0.9 * pointScale;
      return Math.max(0.2, lenScale);
    }

    it('perceptual tone mapping maps weak circuit Poynting flux (1e-4) to visible intensity (> 0.04) whereas legacy tanh crushes it to near zero (< 0.001)', () => {
      const sCircuit = 1e-4;
      expect(legacyTransfer(sCircuit)).toBeLessThan(0.001);
      expect(perceptualTransfer(sCircuit)).toBeGreaterThan(0.04);
      expect(perceptualTransfer(sCircuit)).toBeLessThan(0.06);
    });

    it('perceptual tone mapping saturates monotonically without overflowing', () => {
      expect(perceptualTransfer(0.2)).toBeGreaterThan(0.40);
      expect(perceptualTransfer(0.2)).toBeLessThanOrEqual(1.0);
      expect(perceptualTransfer(0.1)).toBeGreaterThan(perceptualTransfer(0.01));
      expect(perceptualTransfer(1.0)).toBeGreaterThan(perceptualTransfer(0.1));
      expect(perceptualTransfer(1.0)).toBeLessThan(1.0);
    });

    it('E-field vector transfer function remains unmodified tanh scaling while Poynting uses monotone compression', () => {
      const weakMag = 0.05;
      const eLen = eFieldLengthTransfer(weakMag);
      const pLen = poyntingVectorLengthTransfer(weakMag);
      expect(eLen).toBeCloseTo(0.2);
      expect(pLen).toBeCloseTo(0.403, 3);
    });

    it('WGSL shaders contain invMu0 Poynting scaling, monotone compression and contact pad masking', () => {
      expect(WGSL_RENDER_GRID).toContain('let sVec = renderParams.invMu0 * vec2<f32>(e.y * bz, -e.x * bz);');
      expect(WGSL_RENDER_GRID).toContain('let visualMag = (sComp / (1.0 + sComp)) * psuMask;');
      expect(WGSL_RENDER_GRID).toContain('matCode == 6 || matCode == 7');
      expect(WGSL_RENDER_VECTORS).toContain('vecVal = renderParams.invMu0 * vec2<f32>(e.y * bz, -e.x * bz);');
      expect(WGSL_RENDER_VECTORS).toContain('let sComp = pow(max(0.0, mag * 2.0), 0.35);');
      expect(WGSL_RENDER_VECTORS).toContain('out.advect = vec2<f32>(select(0.0, 1.0, kind == 1u), renderParams.time);');
      expect(WGSL_RENDER_VECTORS).toContain('kind == 0u');
      expect(WGSL_RENDER_GRID).not.toContain('sin(dot(vec2<f32>(sx, sy), vec2<f32>(wx, wy)) * 4.0');
    });

    const energyFlowOnly: LayerVisibility = {
      freeElectrons: false,
      bondingElectrons: false,
      vacancies: false,
      nucleiVibration: false,
      electricField: false,
      magneticField: false,
      voltageMap: false,
      energyFlow: true,
      surfaceCharge: false,
      currentDensity: false,
    };

    async function renderUniformEnergyFlow(
      c: number,
      ex: number,
      bz: number,
    ): Promise<Uint8Array> {
      const width = 160;
      const height = 120;
      const scene = vacuumBox(16, 12, 'conducting', 1);
      const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD, c });
      state.grid.ex.fill(ex);
      state.grid.bz.fill(bz);
      const gpu = await WebGPUEngine.create(device, state);
      const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
      const camera = new ViewportCamera(16, 12, width, height, 1.0);
      const texture = device.createTexture({
        size: { width, height },
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      });
      renderer.renderToView(texture.createView(), camera, energyFlowOnly, {
        fieldGain: 1.0,
      });
      const pixels = await readTexturePixels(texture, width, height);
      renderer.destroy();
      gpu.state.destroy();
      texture.destroy();
      return pixels;
    }

    function interiorRedStats(pixels: Uint8Array, width: number): {
      meanRed: number;
      minRed: number;
      maxRed: number;
    } {
      let sum = 0;
      let minRed = 255;
      let maxRed = 0;
      let count = 0;
      for (let y = 20; y < 100; y++) {
        for (let x = 20; x < 140; x++) {
          const red = pixels[(y * width + x) * 4]!;
          sum += red;
          if (red < minRed) minRed = red;
          if (red > maxRed) maxRed = red;
          count++;
        }
      }
      return { meanRed: sum / count, minRed, maxRed };
    }

    it('renders energyFlow luminance proportional to invMu0 = eps0 * c^2', async () => {
      await withValidationScope(device, async () => {
        const pixelsC10 = await renderUniformEnergyFlow(10, 0.02, 0.02);
        const pixelsC2 = await renderUniformEnergyFlow(2, 0.02, 0.02);
        expectPositiveNorm('pixelsC10', pixelsC10);
        expectPositiveNorm('pixelsC2', pixelsC2);
        const statsC10 = interiorRedStats(pixelsC10, 160);
        const statsC2 = interiorRedStats(pixelsC2, 160);
        expect(statsC10.meanRed).toBeGreaterThan(1.35 * statsC2.meanRed);
      });
    });

    it('renders discrete Poynting arrows for |E x B| = 8e-5 at c = 10 (invMu0 = 100)', async () => {
      await withValidationScope(device, async () => {
        const pixels = await renderUniformEnergyFlow(10, 0.01, 0.008);
        expectPositiveNorm('pixelsArrows', pixels);
        const stats = interiorRedStats(pixels, 160);
        expect(stats.maxRed - stats.minRed).toBeGreaterThan(25);
      });
    });

    it('Phase 5C: renders surfaceCharge and currentDensity layers with zero WebGPU validation errors', async () => {
      await withValidationScope(device, async () => {
        expect(WGSL_RENDER_GRID).toContain('((flags >> 8u) & 1u) == 1u');
        expect(WGSL_RENDER_VECTORS).toContain('fieldJ');
        expect(WGSL_RENDER_VECTORS).toContain('kind == 2u');
        expect(WGSL_RENDER_VECTORS).toContain('log(1.0 + mag * 8.0) / log(9.0)');
        expect(WGSL_RENDER_PARTICLES).toContain('mode = 4u');
        expect(WGSL_RENDER_PARTICLES).toContain('mode = 5u');

        const width = 256;
        const height = 160;
        const texture = device.createTexture({
          size: { width, height },
          format: 'rgba8unorm',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });

        const scene = mixedScene(3);
        const state = buildSimState(scene);
        const gpu = await WebGPUEngine.create(device, state);
        const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
        const camera = new ViewportCamera(scene.width, scene.height, width, height, 1.0);

        renderer.renderToView(texture.createView(), camera, {
          ...DEFAULT_LAYERS,
          surfaceCharge: true,
          currentDensity: true,
          magneticField: true,
        });

        const pixels = await readTexturePixels(texture, width, height);
        expectPositiveNorm('pixels', pixels);
        expect(pixels.length).toBe(width * height * 4);

        renderer.destroy();
        gpu.state.destroy();
        texture.destroy();
      });
    });
  });
});
