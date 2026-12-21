/**
 * @module tests/gpu/state.test.ts — GPU verification for `GpuState` and `WebGPUEngine` buffer allocation, `f32`-exact upload/readback, `SimParams` initialization, `clearBuffer`, `phiStaging` reuse, and `applySnapshot` / `syncTo` on `SimState`.
 * @scope Verifies `f32`-exact particle/bond/field upload and readback against `SimState` arrays (including distinct `ex`, `ey`, `bz` offsets), `readBuffersPacked` disjoint 4-byte-aligned single-staging slices and packed `readSnapshot`, unknown-stage errors, `SimParams` counts and `captureRadius`, `writeParams`, `clearBuffer`, minimum 16-byte buffer allocations on empty scenes, `uploadPhi` `phiStaging` buffer reuse, and `applySnapshot` / `WebGPUEngine.syncTo` on `SimState`.
 * @anti-scope Must never import the legacy CPU `Engine`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY round-trip or zeroed-buffer assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene, siliconStripScene } from './helpers/scenes.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { CrossingCounter } from '../../src/sim/diagnostics.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { snapshotTotalCharge } from '../../src/webgpu/evaluators.js';
import { unpackSimParams, unpackStepState } from '../../src/webgpu/layout.js';
import { GpuState, applySnapshot, type GpuSnapshot } from '../../src/webgpu/state.js';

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

        const expectedCaptureRadius = Math.ceil(Math.sqrt((2 * 22.0) / 1.35) + 1.62);
        expect(params.captureRadius).toBe(expectedCaptureRadius);
        expect(params.captureRadius).toBe(8);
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

  it('readBuffersPacked returns disjoint 4-byte-aligned slices from one staging buffer', async () => {
    await withValidationScope(device, async () => {
      const state = buildSimState(mixedScene());
      for (let i = 0; i < state.grid.ex.length; i++) {
        state.grid.ex[i] = 0.25 + (i % 7) * 0.03;
      }
      for (let i = 0; i < state.grid.ey.length; i++) {
        state.grid.ey[i] = -0.35 - (i % 5) * 0.04;
      }
      for (let i = 0; i < state.grid.bz.length; i++) {
        state.grid.bz[i] = 0.15 + (i % 11) * 0.02;
      }
      state.stepCount = 37;
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const buffers = [
          gpu.state.buffers.electrons,
          gpu.state.buffers.nuclei,
          gpu.state.buffers.fieldEB,
          gpu.state.buffers.stepState,
          gpu.state.buffers.counterAcc,
        ];
        const packed = await gpu.state.readBuffersPacked(buffers);
        for (let i = 0; i < buffers.length; i++) {
          expect(packed[i]!.byteLength).toBe(buffers[i]!.size);
        }
        const eb = new Float32Array(packed[2]!);
        const nEx = state.grid.ex.length;
        const nEy = state.grid.ey.length;
        expectPositiveNorm('packed.fieldEB', eb);
        expect(eb[0]).toBe(Math.fround(state.grid.ex[0]));
        expect(eb[nEx]).toBe(Math.fround(state.grid.ey[0]));
        expect(eb[nEx + nEy]).toBe(Math.fround(state.grid.bz[0]));
        const stepState = unpackStepState(packed[3]!);
        expect(stepState.step).toBe(37);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.electrons.x', snap.electrons.x);
        expectPositiveNorm('snap.nuclei.x', snap.nuclei.x);
        expect(snap.stepState.step).toBe(37);
        expect(snap.ex[0]).toBe(Math.fround(state.grid.ex[0]));
        expect(snap.ey[0]).toBe(Math.fround(state.grid.ey[0]));
        expect(snap.bz[0]).toBe(Math.fround(state.grid.bz[0]));
        expect(snap.ex[nEx - 1]).toBe(Math.fround(state.grid.ex[nEx - 1]));
        expect(snap.ey[nEy - 1]).toBe(Math.fround(state.grid.ey[nEy - 1]));
        expect(snap.bz[state.grid.bz.length - 1]).toBe(
          Math.fround(state.grid.bz[state.grid.bz.length - 1]),
        );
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

function extractSnapshot(state: SimState): GpuSnapshot {
  const pumpState = state.pump.getState();
  return {
    electrons: {
      x: new Float32Array(state.electrons.x.subarray(0, state.electrons.count)),
      y: new Float32Array(state.electrons.y.subarray(0, state.electrons.count)),
      oldX: new Float32Array(state.electrons.x.subarray(0, state.electrons.count)),
      oldY: new Float32Array(state.electrons.y.subarray(0, state.electrons.count)),
      vx: new Float32Array(state.electrons.vx.subarray(0, state.electrons.count)),
      vy: new Float32Array(state.electrons.vy.subarray(0, state.electrons.count)),
      bound: new Uint32Array(state.electrons.bound.subarray(0, state.electrons.count)),
      slot: new Int32Array(state.electrons.slot.subarray(0, state.electrons.count)),
    },
    nuclei: {
      x: new Float32Array(state.nuclei.x.subarray(0, state.nuclei.count)),
      y: new Float32Array(state.nuclei.y.subarray(0, state.nuclei.count)),
      oldX: new Float32Array(state.nuclei.x.subarray(0, state.nuclei.count)),
      oldY: new Float32Array(state.nuclei.y.subarray(0, state.nuclei.count)),
      vx: new Float32Array(state.nuclei.vx.subarray(0, state.nuclei.count)),
      vy: new Float32Array(state.nuclei.vy.subarray(0, state.nuclei.count)),
      siteX: new Float32Array(state.nuclei.siteX.subarray(0, state.nuclei.count)),
      siteY: new Float32Array(state.nuclei.siteY.subarray(0, state.nuclei.count)),
      charge: new Float32Array(state.nuclei.charge.subarray(0, state.nuclei.count)),
      mass: new Float32Array(state.nuclei.mass.subarray(0, state.nuclei.count)),
      siteIndex: new Uint32Array(state.nuclei.site.subarray(0, state.nuclei.count)),
      contactShielded: new Uint32Array(state.nuclei.contactShielded.subarray(0, state.nuclei.count)),
      spots: new Int32Array(state.nuclei.count * 4),
    },
    slotOccupant: new Int32Array(state.bonds.slotOccupant),
    ex: new Float32Array(state.grid.ex),
    ey: new Float32Array(state.grid.ey),
    bz: new Float32Array(state.grid.bz),
    jx: new Float32Array(state.grid.jx),
    jy: new Float32Array(state.grid.jy),
    rho: new Float32Array(state.grid.rho),
    rhoPad: new Float32Array(state.padRho),
    dx: state.world.dx,
    phi: new Float32Array(state.grid.phi),
    stepState: {
      step: state.stepCount,
      transfers: pumpState.transfers,
      lastTransferStep: pumpState.lastTransferStep,
      hasSmoothed: pumpState.hasSmoothed ? 1 : 0,
      smoothedVoltage: pumpState.smoothedVoltage,
      lastVMeas: 0,
    },
    counters: new Int32Array(state.crossingCounters.map((c) => c.electronCount)),
  };
}

function buildTestScene(seed = 7) {
  const s = createScene(3, 3, seed);
  paintRect(s, 0, 0, 1, 3, MaterialCode.Metal);
  paintRect(s, 1, 0, 2, 3, MaterialCode.Silicon);
  paintRect(s, 2, 0, 3, 3, MaterialCode.Donor);
  return s;
}

describe('applySnapshot and WebGPUEngine.syncTo on SimState', () => {
  it('round-trips mutated SimState through GpuState.create -> readSnapshot -> applySnapshot and rejects count mismatches', async () => {
    await withValidationScope(device, async () => {
      const s = buildTestScene();
      const srcState = buildSimState(s);
      srcState.electrons.vx[0] = 0.42;
      srcState.electrons.vy[0] = -0.31;
      srcState.grid.ex[0] = 0.19;
      srcState.grid.ey[1] = -0.27;
      srcState.grid.bz[0] = 0.11;
      srcState.grid.phi[0] = 0.73;
      const srcCounter = new CrossingCounter(1, 0, 1, 3);
      srcCounter.electronCount = 5;
      srcState.crossingCounters.push(srcCounter);
      srcState.pump.setState({
        smoothedVoltage: 1.5,
        hasSmoothed: true,
        lastTransferStep: 12,
        transfers: 9,
      });
      srcState.stepCount = 42;
      srcState.time = 42 * srcState.world.dt;

      const snap = extractSnapshot(srcState);
      const gpu = GpuState.create(device, srcState);

      try {
        const readback = await gpu.readSnapshot();
        // Also populate counter value on readback to verify applySnapshot counter restoration
        readback.counters[0] = 5;

        const dstState = buildSimState(buildTestScene());
        dstState.crossingCounters.push(new CrossingCounter(1, 0, 1, 3));
        applySnapshot(readback, dstState);

        expectPositiveNorm('dstState.electrons.x', dstState.electrons.x.subarray(0, dstState.electrons.count));
        expectPositiveNorm('dstState.grid.ex', dstState.grid.ex);
        expect(snapshotTotalCharge(extractSnapshot(dstState))).toBe(snapshotTotalCharge(snap));

        for (let i = 0; i < srcState.electrons.count; i++) {
          expect(dstState.electrons.x[i]).toBeCloseTo(srcState.electrons.x[i], 5);
          expect(dstState.electrons.y[i]).toBeCloseTo(srcState.electrons.y[i], 5);
          expect(dstState.electrons.vx[i]).toBeCloseTo(srcState.electrons.vx[i], 5);
          expect(dstState.electrons.vy[i]).toBeCloseTo(srcState.electrons.vy[i], 5);
          expect(dstState.electrons.bound[i]).toBe(srcState.electrons.bound[i]);
          expect(dstState.electrons.slot[i]).toBe(srcState.electrons.slot[i]);
        }
        expect(Array.from(dstState.bonds.slotOccupant)).toEqual(Array.from(srcState.bonds.slotOccupant));
        for (let i = 0; i < srcState.grid.ex.length; i++) {
          expect(dstState.grid.ex[i]).toBeCloseTo(srcState.grid.ex[i], 5);
        }
        for (let i = 0; i < srcState.grid.ey.length; i++) {
          expect(dstState.grid.ey[i]).toBeCloseTo(srcState.grid.ey[i], 5);
        }
        for (let i = 0; i < srcState.grid.bz.length; i++) {
          expect(dstState.grid.bz[i]).toBeCloseTo(srcState.grid.bz[i], 5);
        }
        for (let i = 0; i < srcState.grid.phi.length; i++) {
          expect(dstState.grid.phi[i]).toBeCloseTo(srcState.grid.phi[i], 5);
        }
        expect(dstState.crossingCounters.map((c) => c.electronCount)).toEqual([5]);
        const dstPump = dstState.pump.getState();
        expect(dstPump.smoothedVoltage).toBeCloseTo(1.5, 5);
        expect(dstPump.hasSmoothed).toBe(true);
        expect(dstPump.lastTransferStep).toBe(12);
        expect(dstPump.transfers).toBe(9);
        expect(dstState.stepCount).toBe(42);
        expect(dstState.time).toBeCloseTo(42 * srcState.world.dt, 5);

        const stripState = buildSimState(siliconStripScene());
        expect(() => applySnapshot(readback, stripState)).toThrow();
      } finally {
        gpu.destroy();
      }
    });
  });

  it('WebGPUEngine.syncTo updates target SimState clock and preserves total charge after stepping', async () => {
    await withValidationScope(device, async () => {
      const initial = buildSimState(buildTestScene());
      const gpuEngine = await WebGPUEngine.create(device, initial);

      try {
        gpuEngine.step(3);
        const target = buildSimState(buildTestScene());
        await gpuEngine.syncTo(target);

        expectPositiveNorm('target.electrons.x', target.electrons.x.subarray(0, target.electrons.count));
        expect(target.stepCount).toBe(3);
        expect(target.time).toBeCloseTo(3 * initial.world.dt, 5);
        expect(snapshotTotalCharge(extractSnapshot(target))).toBe(
          snapshotTotalCharge(extractSnapshot(initial)),
        );
      } finally {
        gpuEngine.destroy();
      }
    });
  });
});
