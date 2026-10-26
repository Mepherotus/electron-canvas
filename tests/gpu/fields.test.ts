import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { maxAbsDiff } from './helpers/round.js';
import { Engine } from '../../src/sim/engine.js';
import { createScene } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function maxAbs(arr: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = Math.abs(arr[i]);
    if (v > m) {
      m = v;
    }
  }
  return m;
}

describe('FieldStage (halfB, advanceE)', () => {
  it('advances halfB matching CPU to f32 precision', async () => {
    const cpu = new Engine(createScene(40, 40, 1));
    cpu.grid.ex[cpu.grid.indexEx(20, 20)] = 1.0;
    cpu.grid.ey[cpu.grid.indexEy(20, 20)] = -1.0;
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      cpu.stageHalfB();
      gpu.runStages(['halfB']);

      const second = new Engine(createScene(40, 40, 1));
      await gpu.syncTo(second);

      const diff = maxAbsDiff(second.grid.bz, cpu.grid.bz);
      expect(diff).toBeLessThan(1e-6);
    } finally {
      gpu.destroy();
    }
  });

  it('advances current source matching CPU within 1e-6 absolute', async () => {
    const cpu = new Engine(createScene(40, 40, 1));
    cpu.grid.jx[cpu.grid.indexJx(20, 20)] = 0.5;
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      cpu.stageAdvanceE();
      gpu.runStages(['advanceE']);

      const second = new Engine(createScene(40, 40, 1));
      await gpu.syncTo(second);

      const diff = maxAbsDiff(second.grid.ex, cpu.grid.ex);
      expect(diff).toBeLessThan(1e-6);
    } finally {
      gpu.destroy();
    }
  });

  it('propagates Gaussian pulse with absorbing boundaries matching CPU (< 1e-4 relative)', async () => {
    const cpu = new Engine(createScene(40, 40, 1));
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx; i++) {
        const idx = cpu.grid.indexBz(i, j);
        cpu.grid.bz[idx] = Math.exp(
          -((i - 40) ** 2 + (j - 40) ** 2) / (2 * 2 ** 2),
        );
      }
    }
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      for (let step = 0; step < 60; step++) {
        cpu.stageHalfB();
        cpu.stageAdvanceE();
        cpu.stageHalfB();
        gpu.runStages(['halfB', 'advanceE', 'halfB']);
      }

      const second = new Engine(createScene(40, 40, 1));
      await gpu.syncTo(second);

      const maxCpuEx = maxAbs(cpu.grid.ex);
      const maxCpuEy = maxAbs(cpu.grid.ey);
      const maxCpuBz = maxAbs(cpu.grid.bz);

      expect(maxCpuEx).toBeGreaterThan(0);
      expect(maxCpuEy).toBeGreaterThan(0);
      expect(maxCpuBz).toBeGreaterThan(0);

      expect(maxAbsDiff(second.grid.ex, cpu.grid.ex) / maxCpuEx).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.ey, cpu.grid.ey) / maxCpuEy).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.bz, cpu.grid.bz) / maxCpuBz).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('propagates Gaussian pulse with conducting boundaries matching CPU (< 1e-4 relative)', async () => {
    const scene = createScene(40, 40, 1);
    scene.fieldBoundary = 'conducting';
    const cpu = new Engine(scene);
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx; i++) {
        const idx = cpu.grid.indexBz(i, j);
        cpu.grid.bz[idx] = Math.exp(
          -((i - 40) ** 2 + (j - 40) ** 2) / (2 * 2 ** 2),
        );
      }
    }
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      for (let step = 0; step < 60; step++) {
        cpu.stageHalfB();
        cpu.stageAdvanceE();
        cpu.stageHalfB();
        gpu.runStages(['halfB', 'advanceE', 'halfB']);
      }

      const second = new Engine(createScene(40, 40, 1));
      await gpu.syncTo(second);

      const maxCpuEx = maxAbs(cpu.grid.ex);
      const maxCpuEy = maxAbs(cpu.grid.ey);
      const maxCpuBz = maxAbs(cpu.grid.bz);

      expect(maxCpuEx).toBeGreaterThan(0);
      expect(maxCpuEy).toBeGreaterThan(0);
      expect(maxCpuBz).toBeGreaterThan(0);

      expect(maxAbsDiff(second.grid.ex, cpu.grid.ex) / maxCpuEx).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.ey, cpu.grid.ey) / maxCpuEy).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.bz, cpu.grid.bz) / maxCpuBz).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('uploads phi buffer, zeros Bz in electrodes, and zeros E inside PSU electrodes while relaxing phi', async () => {
    const scene = createScene(20, 20, 1);
    // Paint ContactPlus at [2..6) x [2..6)
    for (let j = 2; j < 6; j++) {
      for (let i = 2; i < 6; i++) {
        scene.materials[j * scene.width + i] = 6; // ContactPlus
      }
    }
    // Paint ContactMinus at [12..16) x [2..6)
    for (let j = 2; j < 6; j++) {
      for (let i = 12; i < 16; i++) {
        scene.materials[j * scene.width + i] = 7; // ContactMinus
      }
    }
    scene.source = { voltage: 4.0, on: true };

    const cpu = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      // 1. Test uploadPhi
      const testPhi = new Float32Array(gpu.state.layout.nRho);
      testPhi[10] = 3.14159;
      gpu.uploadPhi(testPhi);
      const readPhiBuf = await gpu.state.readBuffer(gpu.state.buffers.phi);
      const readPhi = new Float32Array(readPhiBuf);
      expect(readPhi[10]).toBeCloseTo(3.14159, 4);

      const readPhiPrevBuf = await gpu.state.readBuffer(gpu.state.buffers.phiPrev);
      const readPhiPrev = new Float32Array(readPhiPrevBuf);
      expect(readPhiPrev[10]).toBeCloseTo(3.14159, 4);

      // Reset to unpinned source mode so relaxPhi evaluates electrode potentials from sourceVoltage
      gpu.setSource(4.0, true);

      // 2. Set non-zero Bz, Ex, Ey across whole grid including electrodes
      const eb = new Float32Array(gpu.state.layout.nEx + gpu.state.layout.nEy + gpu.state.layout.nBz);
      eb.fill(1.0);
      device.queue.writeBuffer(gpu.state.buffers.fieldEB, 0, eb.buffer);

      // Run halfB
      gpu.runStages(['halfB']);
      const ebAfterHalfB = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.fieldEB));
      const bzOffset = gpu.state.layout.nEx + gpu.state.layout.nEy;
      // Cell (7, 7) maps to site (3, 3) inside ContactPlus: Bz is zeroed inside equipotential electrodes
      const bzInside = ebAfterHalfB[bzOffset + 7 * gpu.state.layout.nx + 7];
      expect(bzInside).toBe(0.0);

      // Run advanceE
      gpu.runStages(['advanceE']);
      const ebAfterAdvanceE = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.fieldEB));
      // Ex at (7, 7) is inside ContactPlus: must be zeroed
      const exInside = ebAfterAdvanceE[7 * gpu.state.layout.nx + 7];
      expect(exInside).toBe(0.0);

      // Ey at (7, 7) is inside ContactPlus: must be zeroed
      const eyInside = ebAfterAdvanceE[gpu.state.layout.nEx + 7 * (gpu.state.layout.nx + 1) + 7];
      expect(eyInside).toBe(0.0);

      // Check relaxPhi updated contact potential in phi buffer across all 4 color parities
      const phiAfterAdvance = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      const stride = gpu.state.layout.nx + 1;
      // Vertex (6, 6): color = 0
      expect(phiAfterAdvance[6 * stride + 6]).toBeCloseTo(2.0, 2);
      // Vertex (7, 6): color = 1
      expect(phiAfterAdvance[6 * stride + 7]).toBeCloseTo(2.0, 2);
      // Vertex (8, 7): color = 2
      expect(phiAfterAdvance[7 * stride + 8]).toBeCloseTo(2.0, 2);
      // Vertex (7, 7): color = 3
      expect(phiAfterAdvance[7 * stride + 7]).toBeCloseTo(2.0, 2);
      // Vertex (26, 6): color = 0 in ContactMinus
      expect(phiAfterAdvance[6 * stride + 26]).toBeCloseTo(-2.0, 2);
      // Vertex (27, 6): color = 1 in ContactMinus
      expect(phiAfterAdvance[6 * stride + 27]).toBeCloseTo(-2.0, 2);
      // Vertex (28, 7): color = 2 in ContactMinus
      expect(phiAfterAdvance[7 * stride + 28]).toBeCloseTo(-2.0, 2);
      // Vertex (27, 7): color = 3 in ContactMinus
      expect(phiAfterAdvance[7 * stride + 27]).toBeCloseTo(-2.0, 2);
    } finally {
      gpu.destroy();
    }
  });

  it('matches CPU 4-color 9-point Mehrstellen phi and E to f32 precision with electrodes and interior rho', async () => {
    const scene = createScene(16, 16, 1);
    for (let j = 2; j < 5; j++) {
      for (let i = 2; i < 5; i++) {
        scene.materials[j * scene.width + i] = 6; // ContactPlus
      }
    }
    for (let j = 10; j < 13; j++) {
      for (let i = 10; i < 13; i++) {
        scene.materials[j * scene.width + i] = 7; // ContactMinus
      }
    }
    scene.source = { voltage: 4.0, on: true };

    const cpu = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      // Test unpinned GPU mode (setSource) starting from zero phi with non-zero interior rho
      gpu.setSource(4.0, true);
      cpu.grid.electrodeVoltages[1] = 2.0;
      cpu.grid.electrodeVoltages[2] = -2.0;

      cpu.grid.phi.fill(0);
      cpu.grid.phiPrev.fill(0);
      cpu.grid.ex.fill(0);
      cpu.grid.ey.fill(0);
      cpu.grid.rho.fill(0);
      cpu.grid.rho[cpu.grid.indexRho(15, 15)] = 8.5;
      cpu.grid.rho[cpu.grid.indexRho(16, 14)] = -6.25;

      const zeroPhi = new Float32Array(gpu.state.layout.nRho);
      const zeroEB = new Float32Array(gpu.state.layout.nEx + gpu.state.layout.nEy + gpu.state.layout.nBz);
      const rhoF32 = new Float32Array(cpu.grid.rho);
      device.queue.writeBuffer(gpu.state.buffers.phi, 0, zeroPhi.buffer);
      device.queue.writeBuffer(gpu.state.buffers.phiPrev, 0, zeroPhi.buffer);
      device.queue.writeBuffer(gpu.state.buffers.fieldEB, 0, zeroEB.buffer);
      device.queue.writeBuffer(gpu.state.buffers.rho, 0, rhoF32.buffer);

      cpu.stageAdvanceE();
      gpu.runStages(['advanceE']);

      const gpuPhi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      expect(maxAbsDiff(gpuPhi, cpu.grid.phi)).toBeLessThan(1e-5);

      const second = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
      await gpu.syncTo(second);
      expect(maxAbsDiff(second.grid.ex, cpu.grid.ex)).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.ey, cpu.grid.ey)).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });


  it('maintains CPU-GPU parity for advanceE with curl-preserving potential coupling across switch scene', async () => {
    const scene = createScene(20, 20, 1);
    // Put a switch at site (10, 10)
    scene.materials[10 * scene.width + 10] = 8; // Switch
    scene.switchOpen = true;

    const cpu = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.setSwitchOpen(true);

      const nx = gpu.state.layout.nx;
      const stride = nx + 1;
      const nEx = gpu.state.layout.nEx;

      // Set initial field across the switch edge
      cpu.grid.ex[20 * nx + 20] = 5.4321;
      cpu.grid.ey[20 * stride + 20] = -4.3215;

      const eb = new Float32Array(gpu.state.layout.nEx + gpu.state.layout.nEy + gpu.state.layout.nBz);
      eb.set(cpu.grid.ex, 0);
      eb.set(cpu.grid.ey, nEx);
      eb.set(cpu.grid.bz, nEx + gpu.state.layout.nEy);
      device.queue.writeBuffer(gpu.state.buffers.fieldEB, 0, eb.buffer);

      cpu.stageAdvanceE();
      gpu.runStages(['advanceE']);

      const second = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
      await gpu.syncTo(second);

      expect(maxAbsDiff(second.grid.ex, cpu.grid.ex)).toBeLessThan(1e-4);
      expect(maxAbsDiff(second.grid.ey, cpu.grid.ey)).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('preserves solenoidal circulation during advanceE with curl-preserving phiPrev coupling matching CPU', async () => {
    const scene = createScene(20, 20, 1);
    const cpu = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });

    // Set solenoidal loop at interior cell (10, 10) on CPU
    const ci = 10;
    const cj = 10;
    cpu.grid.ex[cpu.grid.indexEx(ci, cj)] = 1.0;
    cpu.grid.ey[cpu.grid.indexEy(ci + 1, cj)] = 1.0;
    cpu.grid.ex[cpu.grid.indexEx(ci, cj + 1)] = -1.0;
    cpu.grid.ey[cpu.grid.indexEy(ci, cj)] = -1.0;

    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const initCirculation =
        (cpu.grid.ex[cpu.grid.indexEx(ci, cj)] +
          cpu.grid.ey[cpu.grid.indexEy(ci + 1, cj)] -
          cpu.grid.ex[cpu.grid.indexEx(ci, cj + 1)] -
          cpu.grid.ey[cpu.grid.indexEy(ci, cj)]) *
        cpu.grid.dx;

      // Advance E on both CPU and GPU
      cpu.stageAdvanceE();
      gpu.runStages(['advanceE']);

      const second = new Engine(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
      await gpu.syncTo(second);

      const postCirculationGpu =
        (second.grid.ex[second.grid.indexEx(ci, cj)] +
          second.grid.ey[second.grid.indexEy(ci + 1, cj)] -
          second.grid.ex[second.grid.indexEx(ci, cj + 1)] -
          second.grid.ey[second.grid.indexEy(ci, cj)]) *
        second.grid.dx;

      const postCirculationCpu =
        (cpu.grid.ex[cpu.grid.indexEx(ci, cj)] +
          cpu.grid.ey[cpu.grid.indexEy(ci + 1, cj)] -
          cpu.grid.ex[cpu.grid.indexEx(ci, cj + 1)] -
          cpu.grid.ey[cpu.grid.indexEy(ci, cj)]) *
        cpu.grid.dx;

      expect(postCirculationGpu / initCirculation).toBeCloseTo(1.00, 2);
      expect(postCirculationCpu / initCirculation).toBeCloseTo(1.00, 2);
      expect(Math.abs(postCirculationGpu - postCirculationCpu)).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });
});

