/**
 * @module tests/gpu/fields.test.ts — Stage-level GPU verification for `FieldStage` electrode clamping, `uploadPhi`, and curl-free incremental potential coupling.
 * @scope Verifies `uploadPhi` into `phi` and `phiPrev`, zeroing of `Bz`, `Ex`, and `Ey` inside PSU electrodes across 4-color Dirichlet relaxation, and preservation of solenoidal circulation across `advanceE` on minimal `buildSimState` scenes.
 * @anti-scope Analytical D'Alembert wave, Mur ABC, current-source, Mehrstellen eigenmode, and harmonic `dirichletBox` oracles live in `tests/gpu/tier1-fields.test.ts`; must never import `Engine`, lesson presets, or CPU field steppers.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY zero-target or invariant assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('FieldStage (halfB + advanceE)', () => {
  it('uploads phi buffer, zeros Bz in electrodes, and zeros E inside PSU electrodes while relaxing phi', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      for (let j = 2; j < 6; j++) {
        for (let i = 2; i < 6; i++) {
          scene.materials[j * scene.width + i] = 6; // ContactPlus
        }
      }
      for (let j = 2; j < 6; j++) {
        for (let i = 12; i < 16; i++) {
          scene.materials[j * scene.width + i] = 7; // ContactMinus
        }
      }
      scene.source = { voltage: 4.0, on: true };

      const state = buildSimState(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const testPhi = new Float32Array(gpu.state.layout.nRho);
        testPhi[10] = 3.14159;
        gpu.uploadPhi(testPhi);
        const readPhi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        expectPositiveNorm('uploaded phi', readPhi);
        expect(readPhi[10]).toBeCloseTo(3.14159, 4);

        const readPhiPrev = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phiPrev));
        expect(readPhiPrev[10]).toBeCloseTo(3.14159, 4);

        gpu.setSource(4.0, true);

        const eb = new Float32Array(
          gpu.state.layout.nEx + gpu.state.layout.nEy + gpu.state.layout.nBz,
        );
        eb.fill(1.0);
        device.queue.writeBuffer(gpu.state.buffers.fieldEB, 0, eb.buffer);

        gpu.runStages(['halfB']);
        const ebAfterHalfB = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.fieldEB),
        );
        expectPositiveNorm('ebAfterHalfB', ebAfterHalfB);
        const bzOffset = gpu.state.layout.nEx + gpu.state.layout.nEy;
        const bzInside = ebAfterHalfB[bzOffset + 7 * gpu.state.layout.nx + 7];
        expect(bzInside).toBe(0.0);

        gpu.runStages(['advanceE']);
        const ebAfterAdvanceE = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.fieldEB),
        );
        expectPositiveNorm('ebAfterAdvanceE', ebAfterAdvanceE);
        const exInside = ebAfterAdvanceE[7 * gpu.state.layout.nx + 7];
        expect(exInside).toBe(0.0);

        const eyInside = ebAfterAdvanceE[gpu.state.layout.nEx + 7 * (gpu.state.layout.nx + 1) + 7];
        expect(eyInside).toBe(0.0);

        const phiAfterAdvance = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        expectPositiveNorm('phiAfterAdvance', phiAfterAdvance);
        const stride = gpu.state.layout.nx + 1;
        expect(phiAfterAdvance[6 * stride + 6]).toBeCloseTo(2.0, 2);
        expect(phiAfterAdvance[6 * stride + 7]).toBeCloseTo(2.0, 2);
        expect(phiAfterAdvance[7 * stride + 8]).toBeCloseTo(2.0, 2);
        expect(phiAfterAdvance[7 * stride + 7]).toBeCloseTo(2.0, 2);
        expect(phiAfterAdvance[6 * stride + 26]).toBeCloseTo(-2.0, 2);
        expect(phiAfterAdvance[6 * stride + 27]).toBeCloseTo(-2.0, 2);
        expect(phiAfterAdvance[7 * stride + 28]).toBeCloseTo(-2.0, 2);
        expect(phiAfterAdvance[7 * stride + 27]).toBeCloseTo(-2.0, 2);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('preserves solenoidal circulation during advanceE with curl-free incremental phiPrev coupling', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      const state = buildSimState(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });

      const ci = 10;
      const cj = 10;
      state.grid.ex[state.grid.indexEx(ci, cj)] = 1.0;
      state.grid.ey[state.grid.indexEy(ci + 1, cj)] = 1.0;
      state.grid.ex[state.grid.indexEx(ci, cj + 1)] = -1.0;
      state.grid.ey[state.grid.indexEy(ci, cj)] = -1.0;

      const initCirculation =
        (state.grid.ex[state.grid.indexEx(ci, cj)] +
          state.grid.ey[state.grid.indexEy(ci + 1, cj)] -
          state.grid.ex[state.grid.indexEx(ci, cj + 1)] -
          state.grid.ey[state.grid.indexEy(ci, cj)]) *
        state.grid.dx;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['advanceE']);
        const snap = await gpu.readSnapshot();

        const postCirculation =
          (snap.ex[state.grid.indexEx(ci, cj)] +
            snap.ey[state.grid.indexEy(ci + 1, cj)] -
            snap.ex[state.grid.indexEx(ci, cj + 1)] -
            snap.ey[state.grid.indexEy(ci, cj)]) *
          state.grid.dx;

        expectPositiveNorm('postCirculation', postCirculation);
        expect(Math.abs(postCirculation - initCirculation)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });
});
