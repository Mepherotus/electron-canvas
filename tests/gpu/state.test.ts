/**
 * @module tests/gpu/state.test.ts — GPU verification for `GpuState` and `WebGPUEngine` buffer allocation, `f32`-exact upload/readback, `SimParams` initialization, `clearBuffer`, and `phiStaging` reuse.
 * @scope Verifies `f32`-exact particle/bond/field upload and readback against `SimState` arrays (including distinct `ex`, `ey`, `bz` offsets), unknown-stage errors, `SimParams` counts and `captureRadius`, `writeParams`, `clearBuffer`, minimum 16-byte buffer allocations on empty scenes, and `uploadPhi` `phiStaging` buffer reuse.
 * @anti-scope `applySnapshot` into `Engine` lives in `tests/gpu/snapshot-engine.test.ts` until `GPU-ONLY-4B`; must never import `Engine`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY round-trip or zeroed-buffer assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene } from './helpers/scenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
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
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());

      // Seed distinct non-zero patterns into ex, ey, bz, jx, jy so offset/slice mutants (S1, S2, S3) are caught
      for (let i = 0; i < state.grid.ex.length; i++) {
        state.grid.ex[i] = 0.25 + (i % 7) * 0.03;
      }
      for (let i = 0; i < state.grid.ey.length; i++) {
        state.grid.ey[i] = -0.35 - (i % 5) * 0.04;
      }
      for (let i = 0; i < state.grid.bz.length; i++) {
        state.grid.bz[i] = 0.15 + (i % 11) * 0.02;
      }
      for (let i = 0; i < state.grid.jx.length; i++) {
        state.grid.jx[i] = 0.05 * ((i % 3) + 1);
      }
      for (let i = 0; i < state.grid.jy.length; i++) {
        state.grid.jy[i] = -0.07 * ((i % 4) + 1);
      }

      const gpu = await WebGPUEngine.create(device, state);

      try {
        const snap = await gpu.readSnapshot();

        expectPositiveNorm('snap.ex', snap.ex);
        expectPositiveNorm('snap.ey', snap.ey);
        expectPositiveNorm('snap.bz', snap.bz);

        // Electrons
        expect(snap.electrons.x.length).toBe(state.electrons.count);
        for (let i = 0; i < state.electrons.count; i++) {
          expect(snap.electrons.x[i]).toBe(Math.fround(state.electrons.x[i]));
          expect(snap.electrons.y[i]).toBe(Math.fround(state.electrons.y[i]));
          expect(snap.electrons.vx[i]).toBe(Math.fround(state.electrons.vx[i]));
          expect(snap.electrons.vy[i]).toBe(Math.fround(state.electrons.vy[i]));
          expect(snap.electrons.bound[i]).toBe(state.electrons.bound[i]);
          expect(snap.electrons.slot[i]).toBe(state.electrons.slot[i]);
        }

        // Nuclei
        expect(snap.nuclei.x.length).toBe(state.nuclei.count);
        for (let k = 0; k < state.nuclei.count; k++) {
          expect(snap.nuclei.x[k]).toBe(Math.fround(state.nuclei.x[k]));
          expect(snap.nuclei.y[k]).toBe(Math.fround(state.nuclei.y[k]));
          expect(snap.nuclei.vx[k]).toBe(Math.fround(state.nuclei.vx[k]));
          expect(snap.nuclei.vy[k]).toBe(Math.fround(state.nuclei.vy[k]));
          expect(snap.nuclei.siteX[k]).toBe(Math.fround(state.nuclei.siteX[k]));
          expect(snap.nuclei.siteY[k]).toBe(Math.fround(state.nuclei.siteY[k]));
          expect(snap.nuclei.charge[k]).toBe(Math.fround(state.nuclei.charge[k]));
          expect(snap.nuclei.mass[k]).toBe(Math.fround(state.nuclei.mass[k]));
          expect(snap.nuclei.siteIndex[k]).toBe(state.nuclei.site[k]);
        }

        // Slot occupant
        expect(Array.from(snap.slotOccupant)).toEqual(Array.from(state.bonds.slotOccupant));

        // Fields
        expect(snap.ex.length).toBe(state.grid.ex.length);
        for (let i = 0; i < state.grid.ex.length; i++) {
          expect(snap.ex[i]).toBe(Math.fround(state.grid.ex[i]));
        }
        expect(snap.ey.length).toBe(state.grid.ey.length);
        for (let i = 0; i < state.grid.ey.length; i++) {
          expect(snap.ey[i]).toBe(Math.fround(state.grid.ey[i]));
        }
        expect(snap.bz.length).toBe(state.grid.bz.length);
        for (let i = 0; i < state.grid.bz.length; i++) {
          expect(snap.bz[i]).toBe(Math.fround(state.grid.bz[i]));
        }
        expect(snap.jx.length).toBe(state.grid.jx.length);
        for (let i = 0; i < state.grid.jx.length; i++) {
          expect(snap.jx[i]).toBe(Math.fround(state.grid.jx[i]));
        }
        expect(snap.jy.length).toBe(state.grid.jy.length);
        for (let i = 0; i < state.grid.jy.length; i++) {
          expect(snap.jy[i]).toBe(Math.fround(state.grid.jy[i]));
        }
        expect(snap.rho.length).toBe(state.grid.rho.length);
        for (let i = 0; i < state.grid.rho.length; i++) {
          expect(snap.rho[i]).toBe(Math.fround(state.grid.rho[i]));
        }

        // Step state & counters
        expect(snap.stepState.step).toBe(state.stepCount);
        expect(snap.stepState.lastTransferStep).toBe(-999);
        expect(snap.counters.length).toBe(state.crossingCounters.length);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('throws for unregistered stages', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      const gpu = await WebGPUEngine.create(device, state);

      try {
        expect(() => gpu.runStages(['unknown' as unknown as 'push'])).toThrow(
          'stage not implemented: unknown',
        );
      } finally {
        gpu.destroy();
      }
    });
  });

  it('initialises SimParams with correct grid sizes, counts, and capture radius', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const rawParams = await gpu.state.readBuffer(gpu.state.buffers.params);
        const params = unpackSimParams(rawParams);

        expectPositiveNorm('params.electronCount', params.electronCount);
        expect(params.nx).toBe(48);
        expect(params.ny).toBe(32);
        expect(params.electronCount).toBe(state.electrons.count);
        expect(params.nucleusCount).toBe(state.nuclei.count);
        expect(params.spotCount).toBe(state.bonds.spotCount);

        const expectedCaptureRadius = Math.ceil(Math.sqrt((2 * 5) / 4) + 1.62);
        expect(params.captureRadius).toBe(expectedCaptureRadius);
        expect(params.captureRadius).toBe(4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('writes updated params with writeParams()', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.state.params.sourceVoltage = 3.5;
        gpu.state.params.switchOpen = 1;
        gpu.state.writeParams();

        const raw = await gpu.state.readBuffer(gpu.state.buffers.params);
        const unpacked = unpackSimParams(raw);
        expectPositiveNorm('unpacked.sourceVoltage', unpacked.sourceVoltage);
        expect(unpacked.sourceVoltage).toBeCloseTo(3.5, 5);
        expect(unpacked.switchOpen).toBe(1);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('clearBuffer zeroes buffer contents on GPU', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const before = new Int32Array(
          await gpu.state.readBuffer(gpu.state.buffers.slotOccupant),
        );
        expectPositiveNorm('slotOccupant before clearBuffer', before);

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
  });

  it('allocates minimum 16-byte buffers for empty vacuum scenes without error', async () => {
    await withValidationScope(device, async () => {
      const emptyScene = createScene(10, 10, 1);
      const state = buildSimState(emptyScene);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        expect(gpu.state.counts.electrons).toBe(0);
        expect(gpu.state.counts.nuclei).toBe(0);
        expect(gpu.state.counts.spots).toBe(0);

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
  });

  it('uploadPhi reuses preallocated phiStaging typed array without allocating new Float32Array', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      state.grid.phi[0] = 1.25;
      const gpu = await WebGPUEngine.create(device, state);

      try {
        expect(gpu.state.phiStaging).toBeDefined();
        expect(gpu.state.phiStaging).toBeInstanceOf(Float32Array);
        expect(gpu.state.phiStaging.length).toBe(gpu.state.layout.nRho);

        const originalBuffer = gpu.state.phiStaging.buffer;

        gpu.uploadPhi(state.grid.phi);
        expect(gpu.state.phiStaging.buffer).toBe(originalBuffer);

        expectPositiveNorm('phiStaging[0]', gpu.state.phiStaging[0]);
        expect(gpu.state.phiStaging[0]).toBe(Math.fround(state.grid.phi[0]));
      } finally {
        gpu.destroy();
      }
    });
  });
});
