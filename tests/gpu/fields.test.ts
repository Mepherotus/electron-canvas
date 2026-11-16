/**
 * @module tests/gpu/fields.test.ts — Stage-level GPU verification for `FieldStage` `uploadPhi`/`uploadElectrodePhi`, unclamped interior Maxwell evolution inside electrodes, and solenoidal circulation invariance.
 * @scope Verifies `uploadPhi` into `buffers.phi` + `electrodeState[0..16)`, `uploadElectrodePhi` updating `electrodeState[0..16)` without clobbering `buffers.phi`, non-zero Maxwell `Bz`/`Ex`/`Ey` evolution inside electrode cells, and preservation of interior vacuum plaquette circulation across `advanceE` on minimal `buildSimState` scenes.
 * @anti-scope Analytical D'Alembert wave, Mur ABC, current-source, Mehrstellen eigenmode, and collocated `dirichletBox` / grounded-pad bridge oracles live in `tests/gpu/tier1-fields.test.ts`; must never import `Engine`, lesson presets, or CPU field steppers.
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
  it('uploads phi and electrodeState targets without interior phi clobbering and evolves unclamped Maxwell Bz, Ex, Ey inside electrodes', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      for (let j = 4; j < 8; j++) {
        for (let i = 4; i < 8; i++) {
          scene.materials[j * scene.width + i] = 6; // ContactPlus
        }
      }
      for (let j = 4; j < 8; j++) {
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
        const s0 = gpu.state.electrodeSampleNode[0]!;
        const s1 = gpu.state.electrodeSampleNode[1]!;
        testPhi[s0] = 2.25;
        testPhi[s1] = -2.25;

        gpu.uploadPhi(testPhi);
        const readPhi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        const readState1 = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.electrodeState),
        );
        expectPositiveNorm('uploaded phi', readPhi);
        expect(readPhi[10]).toBeCloseTo(3.14159, 4);
        expect(Math.abs(readState1[0]! - 2.25)).toBeLessThan(1e-6);
        expect(Math.abs(readState1[1]! - -2.25)).toBeLessThan(1e-6);

        // uploadElectrodePhi updates electrodeState[0..16) without touching buffers.phi
        const nextPinPhi = new Float32Array(gpu.state.layout.nRho);
        nextPinPhi[10] = -99.0;
        nextPinPhi[s0] = 5.5;
        nextPinPhi[s1] = -5.5;
        gpu.uploadElectrodePhi(nextPinPhi);

        const readPhiAfterPin = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        const readState2 = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.electrodeState),
        );
        expect(readPhiAfterPin[10]).toBeCloseTo(3.14159, 4);
        expect(Math.abs(readState2[0]! - 5.5)).toBeLessThan(1e-6);
        expect(Math.abs(readState2[1]! - -5.5)).toBeLessThan(1e-6);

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
        // Cell (11, 11) is strictly inside ContactPlus ([4..8) x [4..8) at dx = 0.5 -> Yee [8..16) x [8..16))
        const bzInside = ebAfterHalfB[bzOffset + 11 * gpu.state.layout.nx + 11]!;
        expect(Math.abs(bzInside)).toBeGreaterThan(0.5);

        gpu.runStages(['advanceE']);
        const ebAfterAdvanceE = new Float32Array(
          await gpu.state.readBuffer(gpu.state.buffers.fieldEB),
        );
        expectPositiveNorm('ebAfterAdvanceE', ebAfterAdvanceE);
        const exInside = ebAfterAdvanceE[11 * gpu.state.layout.nx + 11]!;
        const eyInside = ebAfterAdvanceE[gpu.state.layout.nEx + 11 * (gpu.state.layout.nx + 1) + 11]!;
        expect(Math.abs(exInside)).toBeGreaterThan(0.5);
        expect(Math.abs(eyInside)).toBeGreaterThan(0.5);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('preserves interior vacuum plaquette circulation across advanceE even with driven electrodes', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      for (let j = 4; j < 8; j++) {
        for (let i = 3; i < 6; i++) {
          scene.materials[j * scene.width + i] = 6;
        }
        for (let i = 14; i < 17; i++) {
          scene.materials[j * scene.width + i] = 7;
        }
      }
      scene.source = { voltage: 4.0, on: true };
      const state = buildSimState(scene, { coreRadius: 0.5, c: 5.0, dt: 0.02 });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);
      state.grid.jx.fill(0);
      state.grid.jy.fill(0);

      // Interior vacuum plaquette at Yee cell (20, 20) = site (10, 10)
      const ci = 20;
      const cj = 20;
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
        gpu.setSource(4.0, true);
        gpu.runStages(['advanceE']);
        const snap = await gpu.readSnapshot();

        const postCirculation =
          (snap.ex[state.grid.indexEx(ci, cj)]! +
            snap.ey[state.grid.indexEy(ci + 1, cj)]! -
            snap.ex[state.grid.indexEx(ci, cj + 1)]! -
            snap.ey[state.grid.indexEy(ci, cj)]!) *
          state.grid.dx;

        expectPositiveNorm('postCirculation', postCirculation);
        expect(Math.abs(postCirculation - initCirculation)).toBeLessThan(1e-5);
      } finally {
        gpu.destroy();
      }
    });
  });
});
