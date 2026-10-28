/**
 * @module tests/webgpu/stages.test.ts — Headless Dawn WebGPU verification of unified pump stage and live-phi contact pad coloring.
 * @scope WebGPU pump stage active terminal matching and dynamic renderer coloring.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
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
    const cpu = new Engine(scene, world);
    // Invert electrode voltages: ContactMinus (id=1) is +4V (sink), ContactPlus (id=2) is -4V (source)
    cpu.setSource(-8.0, true);
    expect(cpu.pump.activeLowId).toBe(2);
    expect(cpu.pump.activeHighId).toBe(1);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSource(-8.0, true);
      gpu.uploadPhi(cpu.grid.phi);
      gpu.updatePumpContacts(cpu.pump);
      gpu.step(40);
      const snap = await gpu.readSnapshot();
      let rightPadCount = 0;
      const count = snap.electrons.x.length;
      for (let i = 0; i < count; i++) {
        if (snap.electrons.bound[i] === 0 && snap.electrons.x[i] >= 14) {
          rightPadCount++;
        }
      }
      expect(rightPadCount).toBeGreaterThan(5);
    } finally {
      gpu.destroy();
    }
  });
});
