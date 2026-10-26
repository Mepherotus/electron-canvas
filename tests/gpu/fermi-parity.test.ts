import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { packSimParams, unpackSimParams, type SimParamsValues } from '../../src/webgpu/layout.js';
import { WGSL_PUSH } from '../../src/webgpu/stages/push.js';

describe('WebGPU Fermi Degeneracy Parity', () => {
  let device: GPUDevice;

  beforeAll(async () => {
    device = await getTestDevice();
  });

  afterAll(() => {
    releaseTestDevice();
  });

  it('packSimParams and unpackSimParams round-trip fermiPressure at offset 140', () => {
    const params: SimParamsValues = {
      sceneW: 10,
      sceneH: 10,
      nx: 10,
      ny: 10,
      electronCount: 5,
      nucleusCount: 5,
      spotCount: 0,
      seed: 42,
      dx: 0.5,
      dt: 0.05,
      c: 5,
      eps0: 1,
      electronMass: 1,
      nucleusSpring: 10,
      coreRepulsion: 1,
      coreRadius: 0.4,
      latticeMode: 0,
      boundary: 0,
      sourceOn: 0,
      switchOpen: 0,
      surroundingsT: 0.25,
      heatExchangeRate: 0.1,
      sourceVoltage: 10,
      pumpRate: 0,
      externalEx: 0,
      externalEy: 0,
      captureRadius: 0,
      counterCount: 0,
      minusCentroid: [0, 0],
      plusCentroid: [0, 0],
      minusSiteCount: 0,
      plusSiteCount: 0,
      fermiPressure: 0.45,
    };
    const packed = packSimParams(params);
    const unpacked = unpackSimParams(packed);
    expect(unpacked.fermiPressure).toBeCloseTo(0.45, 5);
  });

  it('WGSL push shader declares rho buffer at binding 7 and evaluates Fermi pressure', () => {
    expect(WGSL_PUSH).toContain('@group(1) @binding(7) var<storage, read> rho: array<f32>;');
    expect(WGSL_PUSH).toContain('params.fermiPressure');
  });

  it('WebGPU and CPU maintain statistical parity for electron cross-sectional width under magnetic field', async () => {
    const s = createScene(24, 24, 1);
    paintRect(s, 6, 6, 18, 10, MaterialCode.Metal);
    const cpuEngine = new Engine(s, { surroundingsTemperature: 0.25, c: 5, fermiPressure: 0.30 });
    cpuEngine.grid.bz.fill(2.0);

    const gpuEngine = await WebGPUEngine.create(device, cpuEngine);
    try {
      cpuEngine.run(100);
      gpuEngine.step(100);

      const shadow = new Engine(s, { surroundingsTemperature: 0.25, c: 5, fermiPressure: 0.30 });
      await gpuEngine.syncTo(shadow);

      let cpuSumY = 0;
      let gpuSumY = 0;
      const n = cpuEngine.electrons.count;
      expect(n).toBeGreaterThan(0);
      expect(shadow.electrons.count).toBe(n);

      for (let i = 0; i < n; i++) {
        cpuSumY += cpuEngine.electrons.y[i];
        gpuSumY += shadow.electrons.y[i];
      }
      const cpuMeanY = cpuSumY / n;
      const gpuMeanY = gpuSumY / n;

      expect(Math.abs(cpuMeanY - gpuMeanY)).toBeLessThan(0.35);

      // Verify cross-sectional standard deviation parity and non-zero fermi pressure effect
      let cpuSumY2 = 0;
      let gpuSumY2 = 0;
      for (let i = 0; i < n; i++) {
        const cy = cpuEngine.electrons.y[i] - cpuMeanY;
        const gy = shadow.electrons.y[i] - gpuMeanY;
        cpuSumY2 += cy * cy;
        gpuSumY2 += gy * gy;
      }
      const cpuStdY = Math.sqrt(cpuSumY2 / n);
      const gpuStdY = Math.sqrt(gpuSumY2 / n);

      expect(Math.abs(cpuStdY - gpuStdY)).toBeLessThan(0.15);
      expect(gpuStdY).toBeGreaterThan(0.45);
    } finally {
      gpuEngine.destroy();
    }
  });

  it('matches CPU Sobel-interpolated Fermi gradient in PushStage to f32 precision', async () => {
    const s = createScene(16, 16, 7);
    paintRect(s, 2, 2, 14, 14, MaterialCode.Metal);
    const cpu = new Engine(s, {
      fermiPressure: 0.45,
      coreRepulsion: 0,
      heatExchangeRate: 0,
    });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);

    // Populate a non-trivial 2D negative charge distribution with a checkerboard component
    for (let j = 0; j <= cpu.grid.ny; j++) {
      for (let i = 0; i <= cpu.grid.nx; i++) {
        const checker = (i + j) % 2 === 0 ? 0.25 : -0.25;
        cpu.grid.rho[cpu.grid.indexRho(i, j)] =
          -1.2 - 0.05 * i - 0.03 * j - 0.004 * i * j + checker;
      }
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      for (let step = 0; step < 10; step++) {
        cpu.stagePush();
        gpu.runStages(['push']);
      }
      const snap = await gpu.readSnapshot();
      for (let i = 0; i < cpu.electrons.count; i++) {
        expect(Math.abs(snap.electrons.x[i] - cpu.electrons.x[i])).toBeLessThanOrEqual(1e-4);
        expect(Math.abs(snap.electrons.y[i] - cpu.electrons.y[i])).toBeLessThanOrEqual(1e-4);
        expect(Math.abs(snap.electrons.vx[i] - cpu.electrons.vx[i])).toBeLessThanOrEqual(5e-4);
        expect(Math.abs(snap.electrons.vy[i] - cpu.electrons.vy[i])).toBeLessThanOrEqual(5e-4);
      }
    } finally {
      gpu.destroy();
    }
  });
});

