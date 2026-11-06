/**
 * @module tests/webgpu/stages.test.ts — Headless Dawn WebGPU verification of unified pump stage active-terminal matching and live-phi contact pad coloring.
 * @scope Verifies `WGSL_RENDER_GRID` live-`phi` contact pad sampling and inverted-polarity `PumpStage` active terminal transfers on `buildSimState` scenes.
 * @anti-scope Must never import `Engine`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY transfer assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';
import { withValidationScope, expectPositiveNorm } from '../gpu/helpers/guard.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState, syncElectrodes } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { WGSL_RENDER_GRID } from '../../src/webgpu/renderer.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('WebGPU Stages & Renderer Live-Phi Contact Coloring', () => {
  it('samples live phi for contact pad coloring in WGSL_RENDER_GRID', () => {
    expect(WGSL_RENDER_GRID).toContain('matCode == 6 || matCode == 7');
    expect(WGSL_RENDER_GRID).toContain('samplePhi(vec2<f32>(f32(siteI) + 0.5, f32(siteJ) + 0.5))');
    expect(WGSL_RENDER_GRID).toContain('(params._pad0 & 1u) == 0u');
  });

  it('pumps electrons when electrode voltages are inverted relative to ContactPlus/ContactMinus seeds', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(24, 12, 42);
      // Left pad (id=1): ContactMinus, Right pad (id=2): ContactPlus
      paintRect(scene, 2, 4, 6, 8, MaterialCode.ContactMinus);
      paintRect(scene, 6, 4, 18, 8, MaterialCode.Metal);
      paintRect(scene, 18, 4, 22, 8, MaterialCode.ContactPlus);
      scene.source = { voltage: -8.0, on: true };

      const world: WorldSettings = {
        ...DEFAULT_WORLD,
        coreRadius: 0.5,
        coreRepulsion: 0.45,
        c: 5.0,
        pumpRate: 4,
      };
      const state = buildSimState(scene, world);
      state.scene.source = { voltage: -8.0, on: true };
      syncElectrodes(state);
      expect(state.pump.activeLowId).toBe(2);
      expect(state.pump.activeHighId).toBe(1);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSource(-8.0, true);
        gpu.uploadPhi(state.grid.phi);
        gpu.updatePumpContacts(state.pump);
        gpu.step(40);
        const snap = await gpu.readSnapshot();
        let rightPadCount = 0;
        const count = snap.electrons.x.length;
        for (let i = 0; i < count; i++) {
          if (snap.electrons.bound[i] === 0 && snap.electrons.x[i] >= 14) {
            rightPadCount++;
          }
        }
        expectPositiveNorm('rightPadCount', rightPadCount);
        expect(rightPadCount).toBeGreaterThan(5);
      } finally {
        gpu.destroy();
      }
    });
  });
});
