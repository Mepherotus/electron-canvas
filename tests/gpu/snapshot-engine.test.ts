/**
 * @module tests/gpu/snapshot-engine.test.ts — Temporary Dawn GPU tests for `applySnapshot` into `Engine` until `GPU-ONLY-4B` retires `Engine` from snapshot restoration.
 * @scope Verifies `applySnapshot` round-trip `stateHash` preservation and count-mismatch rejection on `Engine`.
 * @anti-scope Temporary `Engine` exception owned by `GPU-ONLY-4B`; must never add new CPU/GPU solver parity assertions.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN `gpu.syncTo(fresh)` restores a snapshot into `Engine`, THE snapshot-engine test module SHALL verify `fresh.stateHash()` equals the `f32`-rounded reference hash with a positive companion norm on particle coordinates.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { mixedScene, siliconStripScene } from './helpers/scenes.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { applySnapshot } from '../../src/webgpu/state.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function roundEngineToF32(e: Engine): void {
  for (let i = 0; i < e.electrons.count; i++) {
    e.electrons.x[i] = Math.fround(e.electrons.x[i]);
    e.electrons.y[i] = Math.fround(e.electrons.y[i]);
    e.electrons.vx[i] = Math.fround(e.electrons.vx[i]);
    e.electrons.vy[i] = Math.fround(e.electrons.vy[i]);
  }
  for (let k = 0; k < e.nuclei.count; k++) {
    e.nuclei.x[k] = Math.fround(e.nuclei.x[k]);
    e.nuclei.y[k] = Math.fround(e.nuclei.y[k]);
    e.nuclei.vx[k] = Math.fround(e.nuclei.vx[k]);
    e.nuclei.vy[k] = Math.fround(e.nuclei.vy[k]);
  }
  for (let idx = 0; idx < e.grid.ex.length; idx++) {
    e.grid.ex[idx] = Math.fround(e.grid.ex[idx]);
  }
  for (let idx = 0; idx < e.grid.ey.length; idx++) {
    e.grid.ey[idx] = Math.fround(e.grid.ey[idx]);
  }
  for (let idx = 0; idx < e.grid.bz.length; idx++) {
    e.grid.bz[idx] = Math.fround(e.grid.bz[idx]);
  }
  for (let idx = 0; idx < e.grid.jx.length; idx++) {
    e.grid.jx[idx] = Math.fround(e.grid.jx[idx]);
  }
  for (let idx = 0; idx < e.grid.jy.length; idx++) {
    e.grid.jy[idx] = Math.fround(e.grid.jy[idx]);
  }
  for (let idx = 0; idx < e.grid.rho.length; idx++) {
    e.grid.rho[idx] = Math.fround(e.grid.rho[idx]);
  }
}

describe('applySnapshot into Engine (temporary until GPU-ONLY-4B)', () => {
  it('restores CPU engine with stateHash parity via applySnapshot round trip', async () => {
    await withValidationScope(device, async () => {
      const cpu = new Engine(mixedScene());
      const gpu = await WebGPUEngine.create(device, cpu);

      try {
        const ref = new Engine(mixedScene());
        roundEngineToF32(ref);

        const fresh = new Engine(mixedScene());
        await gpu.syncTo(fresh);

        expectPositiveNorm('fresh.electrons.x', fresh.electrons.x);
        expect(fresh.stateHash()).toBe(ref.stateHash());
      } finally {
        gpu.destroy();
      }
    });
  });

  it('applySnapshot throws if particle, slot, or field counts differ', async () => {
    await withValidationScope(device, async () => {
      const cpuMixed = new Engine(mixedScene());
      const gpuMixed = await WebGPUEngine.create(device, cpuMixed);

      try {
        const snap = await gpuMixed.readSnapshot();
        expectPositiveNorm('snap.electrons.x', snap.electrons.x);

        const cpuStrip = new Engine(siliconStripScene());
        expect(() => applySnapshot(snap, cpuStrip)).toThrow();
      } finally {
        gpuMixed.destroy();
      }
    });
  });
});
