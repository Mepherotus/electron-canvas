/**
 * @module tests/gpu/hover-telemetry.test.ts — Headless Dawn WebGPU verification for the standalone zero-stall `GpuHoverSampler` (`WGSL_HOVER_TELEMETRY`).
 * @scope Covers cell-center linear `phi` / uniform `|E|` exactness, `poll(null)` and out-of-scene zero-dispatch, async `poll` callbacks, 2-slot busy-ring latest-cell retry, `rebindState` epoch discard, and `destroy()`-while-pending safety.
 * @anti-scope Must never call `readFile`/`readFileSync`, launch a browser, or create more than one Dawn device per file.
 * @invariants
 * - EVERY hover-telemetry GPU test SHALL share one `beforeAll` Dawn device via `getTestDevice()`/`releaseTestDevice()`.
 * - EVERY hover-telemetry test SHALL execute inside `withValidationScope(device, ...)` and verify non-zero sampled output with `expectPositiveNorm(...)`.
 * - THE hover-telemetry oracle SHALL assert `flush({ i: 7, j: 4 })` yields `phi = 12.25` and `eMag = 2.50` for `phi(x,y) = 2x - 1.5y + 4` with uniform `E = (-2, 1.5)`.
 * @see ../../src/webgpu/hoverTelemetry.ts
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { GpuHoverSampler, WGSL_HOVER_TELEMETRY } from '../../src/webgpu/hoverTelemetry.js';

describe('GpuHoverSampler Headless WebGPU Hover Telemetry', () => {
  let device: GPUDevice;

  beforeAll(async () => {
    device = await getTestDevice();
  });

  afterAll(() => {
    releaseTestDevice();
  });

  function writeLinearField(
    gpuState: {
      buffers: { fieldEB: GPUBuffer; phi: GPUBuffer };
      layout: { nx: number; ny: number; nEx: number; nEy: number; nBz: number; nRho: number };
      params: { dx: number };
    },
    offsetPhi: number,
  ): void {
    const { nx, ny, nEx, nEy, nBz, nRho } = gpuState.layout;
    const dx = gpuState.params.dx;
    const stride = nx + 1;
    const phi = new Float32Array(nRho);
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        phi[j * stride + i] = 2 * (i * dx) - 1.5 * (j * dx) + offsetPhi;
      }
    }
    device.queue.writeBuffer(gpuState.buffers.phi, 0, phi);
    const field = new Float32Array(nEx + nEy + nBz);
    for (let i = 0; i < nEx; i++) field[i] = -2.0;
    for (let i = 0; i < nEy; i++) field[nEx + i] = 1.5;
    device.queue.writeBuffer(gpuState.buffers.fieldEB, 0, field);
  }

  async function makeEngine(seed: number, offsetPhi: number) {
    const scene = createScene(12, 8, seed);
    scene.fieldBoundary = 'conducting';
    const state = buildSimState(scene);
    const gpu = await WebGPUEngine.create(device, state);
    writeLinearField(gpu.state, offsetPhi);
    return gpu;
  }

  it('uses a 1-invocation compute shader with 3 storage buffers and 0 bytes of workgroup memory', () => {
    expect(WGSL_HOVER_TELEMETRY).toContain('@workgroup_size(1)');
    expect(WGSL_HOVER_TELEMETRY).toContain('var<storage, read> fieldEB');
    expect(WGSL_HOVER_TELEMETRY).toContain('var<storage, read> fieldPhi');
    expect(WGSL_HOVER_TELEMETRY).toContain('var<storage, read_write> hoverResult');
    expect(WGSL_HOVER_TELEMETRY).not.toContain('var<workgroup>');
  });

  it('U6: flush samples the hovered cell center for linear phi and uniform |E|, while poll(null) and out-of-scene cells dispatch nothing', async () => {
    await withValidationScope(device, async () => {
      const gpu = await makeEngine(1, 4.0);
      let readyCount = 0;
      const sampler = await GpuHoverSampler.create(gpu.state, () => {
        readyCount++;
      });
      const queue = gpu.state.device.queue;
      const originalSubmit = queue.submit.bind(queue);
      let submitCount = 0;
      (queue as unknown as { submit: typeof queue.submit }).submit = ((
        commandBuffers: GPUCommandBuffer[],
      ) => {
        submitCount++;
        return originalSubmit(commandBuffers);
      }) as typeof queue.submit;
      try {
        const sample = await sampler.flush({ i: 7, j: 4 });
        expect(sample).not.toBeNull();
        expect(sample!.i).toBe(7);
        expect(sample!.j).toBe(4);
        expectPositiveNorm('sample.phi', sample!.phi);
        expectPositiveNorm('sample.eMag', sample!.eMag);
        expect(Math.abs(sample!.phi - 12.25)).toBeLessThan(1e-4);
        expect(Math.abs(sample!.eMag - 2.5)).toBeLessThan(1e-4);
        expect(sample!.seq).toBeGreaterThan(0);
        expect(readyCount).toBe(1);

        const submitsBeforeIdle = submitCount;
        const cachedBeforeIdle = sampler.getCached();
        expect(sampler.poll(null)).toBeNull();
        expect(sampler.poll({ i: -1, j: 0 })).toBeNull();
        expect(sampler.poll({ i: 12, j: 0 })).toBeNull();
        expect(sampler.poll({ i: 0, j: 8 })).toBeNull();
        await new Promise((resolve) => setTimeout(resolve, 25));
        expect(submitCount).toBe(submitsBeforeIdle);
        expect(readyCount).toBe(1);
        expect(sampler.getCached()).toBe(cachedBeforeIdle);
      } finally {
        (queue as unknown as { submit: typeof queue.submit }).submit = originalSubmit;
        sampler.destroy();
        gpu.state.destroy();
      }
    });
  });

  it('U6: async poll updates getCached to the next cell and busy-ring retries the latest requested cell once', async () => {
    await withValidationScope(device, async () => {
      const gpu = await makeEngine(2, 4.0);
      let readyCount = 0;
      const sampler = await GpuHoverSampler.create(gpu.state, () => {
        readyCount++;
      });
      try {
        expect(sampler.poll({ i: 9, j: 6 })).toBeNull();
        for (let i = 0; i < 100 && !sampler.getCached(); i++) {
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        const cached = sampler.getCached();
        expect(cached).not.toBeNull();
        expect(cached!.i).toBe(9);
        expect(cached!.j).toBe(6);
        expectPositiveNorm('cached.phi', cached!.phi);
        expect(Math.abs(cached!.phi - 13.25)).toBeLessThan(1e-4);
        expect(Math.abs(cached!.eMag - 2.5)).toBeLessThan(1e-4);
        expect(readyCount).toBeGreaterThanOrEqual(1);

        // Fill both 2-slot ring buffers synchronously, then request a third latest cell while busy.
        expect(sampler.poll({ i: 1, j: 1 })).toBeNull();
        expect(sampler.poll({ i: 2, j: 2 })).toBeNull();
        expect(sampler.poll({ i: 3, j: 3 })).toBeNull();
        for (let i = 0; i < 100; i++) {
          const latest = sampler.getCached();
          if (latest && latest.i === 3 && latest.j === 3) break;
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
        const latest = sampler.getCached();
        expect(latest).not.toBeNull();
        expect(latest!.i).toBe(3);
        expect(latest!.j).toBe(3);
        expect(Math.abs(latest!.phi - 5.75)).toBeLessThan(1e-4);
      } finally {
        sampler.destroy();
        gpu.state.destroy();
      }
    });
  });

  it('rebindState bumps the epoch, discards late prior-state callbacks, and resolves the new state', async () => {
    await withValidationScope(device, async () => {
      const gpu1 = await makeEngine(3, 4.0);
      const gpu2 = await makeEngine(4, 10.0);
      let readyCount = 0;
      const sampler = await GpuHoverSampler.create(gpu1.state, () => {
        readyCount++;
      });
      try {
        expect(sampler.poll({ i: 7, j: 4 })).toBeNull();
        sampler.rebindState(gpu2.state);
        expect(sampler.getCached()).toBeNull();
        const sample = await sampler.flush({ i: 7, j: 4 });
        expect(sample).not.toBeNull();
        expectPositiveNorm('rebound.phi', sample!.phi);
        expect(Math.abs(sample!.phi - 18.25)).toBeLessThan(1e-4);
        expect(Math.abs(sample!.eMag - 2.5)).toBeLessThan(1e-4);
        expect(readyCount).toBe(1);
      } finally {
        sampler.destroy();
        gpu1.state.destroy();
        gpu2.state.destroy();
      }
    });
  });

  it('destroy() while a poll is pending clears caches and swallows mapAsync rejections without throwing', async () => {
    await withValidationScope(device, async () => {
      const gpu = await makeEngine(5, 4.0);
      let readyCount = 0;
      const sampler = await GpuHoverSampler.create(gpu.state, () => {
        readyCount++;
      });
      expect(sampler.poll({ i: 7, j: 4 })).toBeNull();
      sampler.destroy();
      expect(sampler.getCached()).toBeNull();
      expect(sampler.poll({ i: 7, j: 4 })).toBeNull();
      expect(await sampler.flush({ i: 7, j: 4 })).toBeNull();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(readyCount).toBe(0);
      expect(() => sampler.destroy()).not.toThrow();
      gpu.state.destroy();
    });
  });
});
