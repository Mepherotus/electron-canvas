/**
 * @module tests/gpu/engine.test.ts — GPU verification for `WebGPUEngine` charge conservation, Gauss's law residual, energy conservation, same-seed determinism, uniform controls, and dynamic site-material updates.
 * @scope Verifies exact charge and bounded `gaussError` with pump active, conducting-box energy conservation via `snapshotEnergy`, byte-identical same-seed buffer determinism vs differing-seed divergence, `setSource`/`setSwitchOpen`/`setExternalField`/`setSurroundingsTemperature`/`warmup`/`resetCrossingCounters`, `flushDiagnostics` fresh-map and unavailable-slot fallback oracles, and `updateSiteMaterials` on `buildSimState` scenes.
 * @anti-scope Must never import `Engine`, call `syncTo`, or run CPU lockstep parity comparisons.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation or zero-target assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { loopWithSwitchScene, metalBlockScene, MID_WIRE_LINE } from '../sim/helpers.js';
import { buildSimState } from '../../src/sim/simState.js';
import { gaussError } from '../../src/sim/poisson.js';
import { CrossingCounter } from '../../src/sim/diagnostics.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { unpackSimParams } from '../../src/webgpu/layout.js';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotTotalCharge,
} from '../../src/webgpu/evaluators.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('WebGPUEngine full step & conservation', () => {
  it('B1 & B10: exact charge and bounded Gauss error across 500 driven steps and single-pad grounded sub-quantum qPad', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene, { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.setSource(1, true);

        gpu.step(1);
        const snap1 = await gpu.readSnapshot();
        state.grid.ex.set(snap1.ex);
        state.grid.ey.set(snap1.ey);
        state.grid.rho.set(snap1.rho);
        const g1 = gaussError(state.grid);
        expect(g1).toBeLessThan(0.05);

        gpu.step(499);
        const snap2 = await gpu.readSnapshot();
        state.grid.ex.set(snap2.ex);
        state.grid.ey.set(snap2.ey);
        state.grid.rho.set(snap2.rho);

        expectPositiveNorm('snap2.rho', snap2.rho);
        expect(gaussError(state.grid)).toBeLessThanOrEqual(g1 + 1e-3);

        let sumRhoDx2 = 0;
        const dx2 = state.grid.dx * state.grid.dx;
        for (let i = 0; i < snap2.rho.length; i++) {
          sumRhoDx2 += snap2.rho[i]! * dx2;
        }
        const qTotal = snapshotTotalCharge(snap2);
        expect(Math.abs(qTotal)).toBeLessThanOrEqual(1e-4);
        expect(Math.abs(sumRhoDx2 - qTotal)).toBeLessThanOrEqual(1e-4);
      } finally {
        gpu.destroy();
      }

      // Single-pad grounded step check with non-zero sub-quantum qPad (companion to B2)
      const singlePadScene = createScene(16, 12, 9);
      singlePadScene.fieldBoundary = 'conducting';
      paintRect(singlePadScene, 6, 4, 10, 8, MaterialCode.ContactPlus);
      singlePadScene.source = { voltage: 0.15, on: true };
      const singleState = buildSimState(singlePadScene, { coreRadius: 0.5 });
      const singleGpu = await WebGPUEngine.create(device, singleState);
      try {
        singleGpu.setSource(0.15, true);
        singleGpu.step(1);
        const singleSnap = await singleGpu.readSnapshot();
        const dx2 = singleState.grid.dx * singleState.grid.dx;
        let qPad = 0;
        for (let idx = 0; idx < singleSnap.rhoPad!.length; idx++) {
          qPad += singleSnap.rhoPad![idx]! * dx2;
        }
        expectPositiveNorm('single-pad sub-quantum qPad', qPad);
        expect(singleSnap.stepState.transfers).toBe(0);
        expect(Math.abs(qPad)).toBeLessThan(0.45);
        expect(Math.abs(snapshotTotalCharge(singleSnap) - qPad)).toBeLessThanOrEqual(1e-5);
      } finally {
        singleGpu.destroy();
      }
    });
  });

  it('energy conservation in conducting box without thermostat', async () => {
    await withValidationScope(device, async () => {
      const scene = metalBlockScene();
      scene.fieldBoundary = 'conducting';
      const state = buildSimState(scene, { heatExchangeRate: 0 });
      const ctx = evaluatorContext(state);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snap0 = await gpu.readSnapshot();
        const e0 = snapshotEnergy(snap0, ctx).total;
        expectPositiveNorm('initial energy e0', e0);

        gpu.step(500);
        const snap1 = await gpu.readSnapshot();
        const e1 = snapshotEnergy(snap1, ctx).total;

        expect(Math.abs(e1 / e0 - 1)).toBeLessThan(0.02);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('determinism between identical scenes and divergence on differing seed', async () => {
    await withValidationScope(device, async () => {
      const sceneA = loopWithSwitchScene(4);
      const stateA1 = buildSimState(sceneA);
      const gpu1 = await WebGPUEngine.create(device, stateA1);
      gpu1.setSource(1, true);

      const stateA2 = buildSimState(sceneA);
      const gpu2 = await WebGPUEngine.create(device, stateA2);
      gpu2.setSource(1, true);

      const sceneB = loopWithSwitchScene(5);
      const stateB = buildSimState(sceneB);
      const gpu3 = await WebGPUEngine.create(device, stateB);
      gpu3.setSource(1, true);

      try {
        gpu1.step(200);
        gpu2.step(200);
        gpu3.step(200);

        const eBuf1 = new Uint8Array(await gpu1.state.readBuffer(gpu1.state.buffers.electrons));
        const eBuf2 = new Uint8Array(await gpu2.state.readBuffer(gpu2.state.buffers.electrons));
        const eBuf3 = new Uint8Array(await gpu3.state.readBuffer(gpu3.state.buffers.electrons));

        const nBuf1 = new Uint8Array(await gpu1.state.readBuffer(gpu1.state.buffers.nuclei));
        const nBuf2 = new Uint8Array(await gpu2.state.readBuffer(gpu2.state.buffers.nuclei));
        const nBuf3 = new Uint8Array(await gpu3.state.readBuffer(gpu3.state.buffers.nuclei));

        const fBuf1 = new Uint8Array(await gpu1.state.readBuffer(gpu1.state.buffers.fieldEB));
        const fBuf2 = new Uint8Array(await gpu2.state.readBuffer(gpu2.state.buffers.fieldEB));
        const fBuf3 = new Uint8Array(await gpu3.state.readBuffer(gpu3.state.buffers.fieldEB));

        expectPositiveNorm('fBuf1', new Float32Array(fBuf1.buffer));
        expect(eBuf1).toEqual(eBuf2);
        expect(nBuf1).toEqual(nBuf2);
        expect(fBuf1).toEqual(fBuf2);

        expect(eBuf1).not.toEqual(eBuf3);
        expect(nBuf1).not.toEqual(nBuf3);
        expect(fBuf1).not.toEqual(fBuf3);
      } finally {
        gpu1.destroy();
        gpu2.destroy();
        gpu3.destroy();
      }
    });
  });

  it('controls update uniform params, warmup advances and restores, resetCrossingCounters clears counters', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene);
      state.crossingCounters.push(new CrossingCounter(...MID_WIRE_LINE));

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSource(2, true);
        gpu.setSwitchOpen(true);
        gpu.setExternalField(0.1, -0.2);
        gpu.setSurroundingsTemperature(0.7);

        const paramsBuf = await gpu.state.readBuffer(gpu.state.buffers.params);
        const params = unpackSimParams(paramsBuf);

        expect(params.sourceVoltage).toBeCloseTo(2);
        expect(params.sourceOn).toBe(1);
        expect(params.switchOpen).toBe(1);
        expect(params.externalEx).toBeCloseTo(0.1);
        expect(params.externalEy).toBeCloseTo(-0.2);
        expect(params.surroundingsT).toBeCloseTo(0.7);

        const snapBefore = await gpu.readSnapshot();
        const stepBefore = snapBefore.stepState.step;

        gpu.warmup(10, 0.05);

        const snapAfterWarmup = await gpu.readSnapshot();
        expect(snapAfterWarmup.stepState.step).toBe(stepBefore + 10);
        expect(gpu.state.params.sourceOn).toBe(1);
        expect(gpu.state.params.heatExchangeRate).toBe(state.world.heatExchangeRate);

        const restoredParams = unpackSimParams(
          await gpu.state.readBuffer(gpu.state.buffers.params),
        );
        expect(restoredParams.sourceOn).toBe(1);
        expect(restoredParams.heatExchangeRate).toBeCloseTo(state.world.heatExchangeRate);

        gpu.step(50);
        const snapBeforeReset = await gpu.readSnapshot();
        expectPositiveNorm('snapBeforeReset.electrons.x', snapBeforeReset.electrons.x);

        gpu.resetCrossingCounters();
        const snapAfterReset = await gpu.readSnapshot();
        for (let i = 0; i < snapAfterReset.counters.length; i++) {
          expect(snapAfterReset.counters[i]).toBe(0);
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('flushDiagnostics awaits the fresh diagnostic map after stepping with an active probe', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSource(1, true);
        gpu.updateProbes([
          {
            type: 'voltmeter',
            ax: 5,
            ay: 15.5,
            bx: 16,
            by: 15.5,
          },
        ]);
        const before = await gpu.flushDiagnostics();
        gpu.step(4);
        const flushed = await gpu.flushDiagnostics();
        expect(flushed.seq ?? 0).toBeGreaterThan(before.seq ?? 0);
        expectPositiveNorm('flushed.probeResults[0]', flushed.probeResults[0]);
        for (const slot of gpu.state.diagnosticRing.slots) {
          expect(slot.pendingPromise).toBeUndefined();
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('flushDiagnostics calls onSubmittedWorkDone once when no diagnostic slot is free', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      const ring = gpu.state.diagnosticRing;
      const saved = ring.slots.map((s) => ({
        state: s.state,
        pendingPromise: s.pendingPromise,
      }));
      try {
        for (const s of ring.slots) {
          s.state = 'inFlight';
          s.pendingPromise = undefined;
        }
        const queue = device.queue;
        const original = queue.onSubmittedWorkDone.bind(queue);
        let calls = 0;
        const spy = (): Promise<void> => {
          calls++;
          return original();
        };
        (queue as unknown as { onSubmittedWorkDone: () => Promise<void> }).onSubmittedWorkDone = spy;
        try {
          await gpu.flushDiagnostics();
        } finally {
          (queue as unknown as { onSubmittedWorkDone: () => Promise<void> }).onSubmittedWorkDone = original;
        }
        expect(calls).toBe(1);
      } finally {
        for (let i = 0; i < ring.slots.length; i++) {
          ring.slots[i]!.state = saved[i]!.state;
          ring.slots[i]!.pendingPromise = saved[i]!.pendingPromise;
        }
        gpu.destroy();
      }
    });
  });

  it('updateSiteMaterials dynamically updates sites buffer on GPU', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        const newMaterials = new Int8Array(scene.width * scene.height);
        newMaterials.fill(MaterialCode.Insulator);
        newMaterials[0] = MaterialCode.Silicon;

        gpu.updateSiteMaterials(newMaterials);

        const sitesBuf = await gpu.state.readBuffer(gpu.state.buffers.sites);
        const sitesInt32 = new Int32Array(sitesBuf);
        expectPositiveNorm('sitesInt32', sitesInt32);
        expect(sitesInt32[0]).toBe(MaterialCode.Silicon);
        expect(sitesInt32[2]).toBe(MaterialCode.Insulator);
      } finally {
        gpu.destroy();
      }
    });
  });
});
