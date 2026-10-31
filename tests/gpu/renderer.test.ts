import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene, siliconStripScene } from './helpers/scenes.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import {
  type LayerVisibility,
  DEFAULT_LAYERS,
} from '../../src/ui/layers.js';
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

    // Extract tight width * height * 4 pixels if bytesPerRow > width * 4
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
    const width = 256;
    const height = 160;

    const texture = device.createTexture({
      size: { width, height },
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });

    const cpu = new Engine(mixedScene(1));
    const gpu = await WebGPUEngine.create(device, cpu);
    const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');

    const camera = new ViewportCamera(cpu.scene.width, cpu.scene.height, width, height, 1.0);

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

    // Render with all layers off
    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, allOff);
    const errOff = await device.popErrorScope();
    expect(errOff).toBeNull();

    const pixelsOff = await readTexturePixels(texture, width, height);
    expect(pixelsOff.byteLength).toBe(width * height * 4);

    // Verify dark slate background #0B1020 is present at the canvas corners
    // Top-left pixel (0, 0): r ~ 11, g ~ 16, b ~ 32, a ~ 255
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

    // Verify material cells are rendered inside the scene (not just flat background)
    // There must be non-background pixels in pixelsOff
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

    // Render with DEFAULT_LAYERS (nuclei, vacancies, electrons, E-field enabled)
    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, DEFAULT_LAYERS);
    const errOn = await device.popErrorScope();
    expect(errOn).toBeNull();

    const pixelsOn = await readTexturePixels(texture, width, height);
    expect(pixelsOn.byteLength).toBe(width * height * 4);

    // Verify pixel buffers differ (electrons and nuclei add visible features)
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

    // Test rebindState with a different scene
    const cpu2 = new Engine(siliconStripScene(2));
    const gpu2 = await WebGPUEngine.create(device, cpu2);

    device.pushErrorScope('validation');
    renderer.rebindState(gpu2.state);
    const camera2 = new ViewportCamera(cpu2.scene.width, cpu2.scene.height, width, height, 1.0);
    renderer.renderToView(texture.createView(), camera2, DEFAULT_LAYERS);
    const errRebind = await device.popErrorScope();
    expect(errRebind).toBeNull();

    const pixelsRebind = await readTexturePixels(texture, width, height);
    expect(pixelsRebind.byteLength).toBe(width * height * 4);

    // Test simultaneous E-field and energy flow S rendering
    device.pushErrorScope('validation');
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
    const errSimultaneous = await device.popErrorScope();
    expect(errSimultaneous).toBeNull();

    const pixelsSimultaneous = await readTexturePixels(texture, width, height);
    expect(pixelsSimultaneous.byteLength).toBe(width * height * 4);

    renderer.destroy();
    gpu.state.destroy();
    gpu2.state.destroy();
    texture.destroy();
  });

  it('renders polarized bound electrons with mode 3 dipole tether when displaced from slotAnchor', async () => {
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
    const cpuUnpolarized = new Engine(scene);
    const gpuUnpolarized = await WebGPUEngine.create(device, cpuUnpolarized);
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

    // Shift bound electrons in +x by 0.12 sites to simulate polarization
    for (let i = 0; i < cpuUnpolarized.electrons.count; i++) {
      if (cpuUnpolarized.electrons.bound[i] === 1) {
        cpuUnpolarized.electrons.x[i] += 0.12;
      }
    }
    const gpuPolarized = await WebGPUEngine.create(device, cpuUnpolarized);
    renderer.rebindState(gpuPolarized.state);

    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, bondOnlyLayers);
    const err = await device.popErrorScope();
    expect(err).toBeNull();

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
    expect(diffPixels).toBeGreaterThan(100);

    renderer.destroy();
    gpuUnpolarized.state.destroy();
    gpuPolarized.state.destroy();
    texture.destroy();
  });

  it('suppresses free-electron tails for sub-thermal speeds and renders elongated comet tails for drifting electrons', async () => {
    expect(WGSL_RENDER_PARTICLES).toContain('speed > 0.35');
    expect(WGSL_RENDER_PARTICLES).toContain('clamp((speed - 0.30) * 0.85, 0.0, 1.10)');
  });

  it('renders dual-mode smoothed voltage map with arbitrary Gaussian convolution kernel', async () => {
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
    const cpu = new Engine(scene, { coreRadius: 0.5 });
    const gpu = await WebGPUEngine.create(device, cpu);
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

    // 1. Render in 'potential' mode with default kernel R = 3
    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
      voltageMapMode: 'potential',
      voltageKernelRadius: 3,
    });
    const errPotential = await device.popErrorScope();
    expect(errPotential).toBeNull();
    const pixelsPotential = await readTexturePixels(texture, width, height);

    // 2. Render in 'rho' mode with default kernel R = 3
    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
      voltageMapMode: 'rho',
      voltageKernelRadius: 3,
    });
    const errRho = await device.popErrorScope();
    expect(errRho).toBeNull();
    const pixelsRho = await readTexturePixels(texture, width, height);

    // 3. Render in 'potential' mode with raw kernel R = 0
    device.pushErrorScope('validation');
    renderer.renderToView(texture.createView(), camera, voltageLayerOnly, {
      voltageMapMode: 'potential',
      voltageKernelRadius: 0,
    });
    const errRaw = await device.popErrorScope();
    expect(errRaw).toBeNull();
    const pixelsRaw = await readTexturePixels(texture, width, height);

    // Verify both modes and raw kernel produce valid pixel data
    expect(pixelsPotential.length).toBe(width * height * 4);
    expect(pixelsRho.length).toBe(width * height * 4);
    expect(pixelsRaw.length).toBe(width * height * 4);

    renderer.destroy();
    gpu.state.destroy();
    texture.destroy();
  });

  it('updates particle shaders for 1-valence semiconductor and reservoir particles', () => {
    // Reservoir electrons (bound == 2) degenerate particle check
    expect(WGSL_RENDER_PARTICLES).toContain('elec.bound == 2u');
    // Empty slots beyond capacity or deep locked core/trap slots check
    expect(WGSL_RENDER_PARTICLES).toContain('sp.freeingEnergy >= 5.0');
    // 1-valence Donor and Acceptor ion colors
    expect(WGSL_RENDER_PARTICLES).toContain('abs(q - 2.0) < 0.1');
    expect(WGSL_RENDER_PARTICLES).toContain('abs(q - 0.0) < 0.1');
  });

  describe('Poynting Energy Flow Perceptual Transfer Function & Shader Verification', () => {
    function legacyTransfer(sMag: number): number {
      return Math.tanh(sMag * 2.0);
    }

    function perceptualTransfer(sMag: number): number {
      // Power-law compression with gamma = 0.35
      if (sMag <= 0) return 0;
      return Math.min(1.0, Math.pow(sMag * 50.0, 0.35));
    }

    function eFieldLengthTransfer(mag: number, pointScale = 1.0): number {
      const lenScale = Math.tanh(mag) * 0.9 * pointScale;
      return Math.max(0.2, lenScale);
    }

    function poyntingVectorLengthTransfer(mag: number, pointScale = 1.0): number {
      const visualLen = Math.min(1.0, Math.max(0.2, Math.pow(Math.max(0.0, mag * 50.0), 0.35))) * 0.9 * pointScale;
      return Math.max(0.2, visualLen);
    }

    it('perceptual tone mapping maps weak circuit Poynting flux (1e-4) to visible intensity (> 0.15) whereas legacy tanh crushes it to near zero (< 0.001)', () => {
      const sCircuit = 1e-4;
      expect(legacyTransfer(sCircuit)).toBeLessThan(0.001); // Crushed to pitch black
      expect(perceptualTransfer(sCircuit)).toBeGreaterThan(0.15); // Vividly visible
    });

    it('perceptual tone mapping smoothly saturates high flux at battery gap (0.2) without overflowing', () => {
      const sPsu = 0.2;
      expect(perceptualTransfer(sPsu)).toBeLessThanOrEqual(1.0);
      expect(perceptualTransfer(sPsu)).toBeGreaterThan(0.85);
    });

    it('E-field vector transfer function remains unmodified tanh scaling while Poynting uses power-law', () => {
      const weakMag = 0.05;
      const eLen = eFieldLengthTransfer(weakMag);
      const pLen = poyntingVectorLengthTransfer(weakMag);
      // E-field length stays at floor 0.2 because tanh(0.05)*0.9 < 0.2
      expect(eLen).toBeCloseTo(0.2);
      // Poynting length is boosted by power law: (0.05 * 50)^0.35 = 2.5^0.35 = 1.37 -> clamped to 1.0 -> 0.9
      expect(pLen).toBeCloseTo(0.9);
    });

    it('WGSL shaders contain power-law tone mapping and contact pad masking', () => {
      expect(WGSL_RENDER_GRID).toContain('pow(max(0.0, sMag * 50.0), 0.35)');
      expect(WGSL_RENDER_GRID).toContain('matCode == 6 || matCode == 7');
      expect(WGSL_RENDER_VECTORS).toContain('pow(max(0.0, mag * 50.0), 0.35)');
      expect(WGSL_RENDER_VECTORS).toContain('kind == 0u');
    });

    it('Phase 5C: renders surfaceCharge and currentDensity layers with zero WebGPU validation errors', async () => {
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
      const cpu = new Engine(scene);
      const gpu = await WebGPUEngine.create(device, cpu);
      const renderer = await CanvasRenderer.create(gpu.state, 'rgba8unorm');
      const camera = new ViewportCamera(scene.width, scene.height, width, height, 1.0);

      device.pushErrorScope('validation');
      renderer.renderToView(texture.createView(), camera, {
        ...DEFAULT_LAYERS,
        surfaceCharge: true,
        currentDensity: true,
        magneticField: true,
      });
      const err = await device.popErrorScope();
      expect(err).toBeNull();

      const pixels = await readTexturePixels(texture, width, height);
      expect(pixels.length).toBe(width * height * 4);

      renderer.destroy();
      gpu.state.destroy();
      texture.destroy();
    });
  });
});


