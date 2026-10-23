import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene, siliconStripScene } from './helpers/scenes.js';
import { roundEngineToF32 } from './helpers/round.js';
import { Engine } from '../../src/sim/engine.js';
import { createScene } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { applySnapshot, GpuState } from '../../src/webgpu/state.js';
import { unpackSimParams } from '../../src/webgpu/layout.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('GpuState and WebGPUEngine skeleton', () => {
  it('upload and readback is f32-exact for all particles, bonds, and fields', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const snap = await gpu.readSnapshot();

      // Electrons
      expect(snap.electrons.x.length).toBe(cpu.electrons.count);
      for (let i = 0; i < cpu.electrons.count; i++) {
        expect(snap.electrons.x[i]).toBe(Math.fround(cpu.electrons.x[i]));
        expect(snap.electrons.y[i]).toBe(Math.fround(cpu.electrons.y[i]));
        expect(snap.electrons.vx[i]).toBe(Math.fround(cpu.electrons.vx[i]));
        expect(snap.electrons.vy[i]).toBe(Math.fround(cpu.electrons.vy[i]));
        expect(snap.electrons.bound[i]).toBe(cpu.electrons.bound[i]);
        expect(snap.electrons.slot[i]).toBe(cpu.electrons.slot[i]);
      }

      // Nuclei
      expect(snap.nuclei.x.length).toBe(cpu.nuclei.count);
      for (let k = 0; k < cpu.nuclei.count; k++) {
        expect(snap.nuclei.x[k]).toBe(Math.fround(cpu.nuclei.x[k]));
        expect(snap.nuclei.y[k]).toBe(Math.fround(cpu.nuclei.y[k]));
        expect(snap.nuclei.vx[k]).toBe(Math.fround(cpu.nuclei.vx[k]));
        expect(snap.nuclei.vy[k]).toBe(Math.fround(cpu.nuclei.vy[k]));
        expect(snap.nuclei.siteX[k]).toBe(Math.fround(cpu.nuclei.siteX[k]));
        expect(snap.nuclei.siteY[k]).toBe(Math.fround(cpu.nuclei.siteY[k]));
        expect(snap.nuclei.charge[k]).toBe(Math.fround(cpu.nuclei.charge[k]));
        expect(snap.nuclei.mass[k]).toBe(Math.fround(cpu.nuclei.mass[k]));
        expect(snap.nuclei.siteIndex[k]).toBe(cpu.nuclei.site[k]);
      }

      // Slot occupant
      expect(Array.from(snap.slotOccupant)).toEqual(
        Array.from(cpu.bonds.slotOccupant),
      );

      // Fields
      expect(snap.ex.length).toBe(cpu.grid.ex.length);
      for (let i = 0; i < cpu.grid.ex.length; i++) {
        expect(snap.ex[i]).toBe(Math.fround(cpu.grid.ex[i]));
      }
      expect(snap.ey.length).toBe(cpu.grid.ey.length);
      for (let i = 0; i < cpu.grid.ey.length; i++) {
        expect(snap.ey[i]).toBe(Math.fround(cpu.grid.ey[i]));
      }
      expect(snap.bz.length).toBe(cpu.grid.bz.length);
      for (let i = 0; i < cpu.grid.bz.length; i++) {
        expect(snap.bz[i]).toBe(Math.fround(cpu.grid.bz[i]));
      }
      expect(snap.jx.length).toBe(cpu.grid.jx.length);
      for (let i = 0; i < cpu.grid.jx.length; i++) {
        expect(snap.jx[i]).toBe(Math.fround(cpu.grid.jx[i]));
      }
      expect(snap.jy.length).toBe(cpu.grid.jy.length);
      for (let i = 0; i < cpu.grid.jy.length; i++) {
        expect(snap.jy[i]).toBe(Math.fround(cpu.grid.jy[i]));
      }
      expect(snap.rho.length).toBe(cpu.grid.rho.length);
      for (let i = 0; i < cpu.grid.rho.length; i++) {
        expect(snap.rho[i]).toBe(Math.fround(cpu.grid.rho[i]));
      }

      // Step state & counters
      expect(snap.stepState.step).toBe(cpu.stepCount);
      expect(snap.stepState.lastTransferStep).toBe(-999);
      expect(snap.counters.length).toBe(cpu.crossingCounters.length);
    } finally {
      gpu.destroy();
    }
  });

  it('restores CPU engine with stateHash parity via applySnapshot round trip', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const ref = new Engine(mixedScene());
      roundEngineToF32(ref);

      const fresh = new Engine(mixedScene());
      await gpu.syncTo(fresh);

      expect(fresh.stateHash()).toBe(ref.stateHash());
    } finally {
      gpu.destroy();
    }
  });



  it('throws for unregistered stages', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      expect(() => gpu.runStages(['unknown' as any])).toThrow(
        'stage not implemented: unknown',
      );
    } finally {
      gpu.destroy();
    }
  });

  it('initialises SimParams with correct grid sizes, counts, and capture radius', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      const rawParams = await gpu.state.readBuffer(gpu.state.buffers.params);
      const params = unpackSimParams(rawParams);

      expect(params.nx).toBe(48);
      expect(params.ny).toBe(32);
      expect(params.electronCount).toBe(cpu.electrons.count);
      expect(params.nucleusCount).toBe(cpu.nuclei.count);
      expect(params.spotCount).toBe(cpu.bonds.spotCount);

      // Insulator spot has Ef = 5, k = 4 -> sqrt(2 * 5 / 4) + 1.62 = sqrt(2.5) + 1.62 = 3.201 -> ceil = 4
      const expectedCaptureRadius = Math.ceil(Math.sqrt((2 * 5) / 4) + 1.62);
      expect(params.captureRadius).toBe(expectedCaptureRadius);
      expect(params.captureRadius).toBe(4);
    } finally {
      gpu.destroy();
    }
  });

  it('writes updated params with writeParams()', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.state.params.sourceVoltage = 3.5;
      gpu.state.params.switchOpen = 1;
      gpu.state.writeParams();

      const raw = await gpu.state.readBuffer(gpu.state.buffers.params);
      const unpacked = unpackSimParams(raw);
      expect(unpacked.sourceVoltage).toBeCloseTo(3.5, 5);
      expect(unpacked.switchOpen).toBe(1);
    } finally {
      gpu.destroy();
    }
  });

  it('clearBuffer zeroes buffer contents on GPU', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.state.clearBuffer(gpu.state.buffers.slotOccupant);
      const buf = await gpu.state.readBuffer(gpu.state.buffers.slotOccupant);
      const arr = new Int32Array(buf);
      for (let i = 0; i < arr.length; i++) {
        expect(arr[i]).toBe(0);
      }
    } finally {
      gpu.destroy();
    }
  });

  it('allocates minimum 16-byte buffers for empty vacuum scenes without error', async () => {
    const emptyScene = createScene(10, 10, 1);
    const cpu = new Engine(emptyScene);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      expect(gpu.state.counts.electrons).toBe(0);
      expect(gpu.state.counts.nuclei).toBe(0);
      expect(gpu.state.counts.spots).toBe(0);

      // Verify every buffer has at least 16 bytes
      for (const [name, buf] of Object.entries(gpu.state.buffers)) {
        expect(buf.size, `buffer ${name} size`).toBeGreaterThanOrEqual(16);
      }

      const snap = await gpu.readSnapshot();
      expect(snap.electrons.x.length).toBe(0);
      expect(snap.nuclei.x.length).toBe(0);
      expect(snap.slotOccupant.length).toBe(0);
    } finally {
      gpu.destroy();
    }
  });

  it('applySnapshot throws if particle, slot, or field counts differ', async () => {
    const cpuMixed = new Engine(mixedScene());
    const gpuMixed = await WebGPUEngine.create(device, cpuMixed);

    try {
      const snap = await gpuMixed.readSnapshot();

      const cpuStrip = new Engine(siliconStripScene());
      expect(() => applySnapshot(snap, cpuStrip)).toThrow();
    } finally {
      gpuMixed.destroy();
    }
  });

  it('uploadPhi reuses preallocated phiStaging typed array without allocating new Float32Array', async () => {
    const cpu = new Engine(mixedScene());
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      expect(gpu.state.phiStaging).toBeDefined();
      expect(gpu.state.phiStaging).toBeInstanceOf(Float32Array);
      expect(gpu.state.phiStaging.length).toBe(gpu.state.layout.nRho);

      const originalBuffer = gpu.state.phiStaging.buffer;

      // Pass Float64Array (as from cpu.grid.phi)
      gpu.uploadPhi(cpu.grid.phi);
      expect(gpu.state.phiStaging.buffer).toBe(originalBuffer);

      // Verify that phiStaging contains the values from cpu.grid.phi
      expect(gpu.state.phiStaging[0]).toBe(Math.fround(cpu.grid.phi[0]));
    } finally {
      gpu.destroy();
    }
  });
});
