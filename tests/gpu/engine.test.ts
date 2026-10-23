import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene } from './helpers/scenes.js';
import {
  loopWithSwitchScene,
  metalBlockScene,
  MID_WIRE_LINE,
} from '../sim/helpers.js';
import { Engine } from '../../src/sim/engine.js';
import { MaterialCode } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { unpackSimParams } from '../../src/webgpu/layout.js';
import { gaussError } from '../../src/sim/poisson.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function maxAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > max) max = diff;
  }
  return max;
}

function maxAbs(arr: ArrayLike<number>): number {
  let m = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = Math.abs(arr[i]);
    if (v > m) m = v;
  }
  return m;
}

describe('WebGPUEngine full step, controls, and guarantees', () => {
  it('deterministic full-step parity with CPU', async () => {
    const scene = mixedScene(3);
    const cpu = new Engine(scene, { heatExchangeRate: 0 });
    cpu.setSource(cpu.scene.source.voltage, false);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      cpu.run(20);
      gpu.step(20);

      const shadow = new Engine(mixedScene(3), { heatExchangeRate: 0 });
      shadow.setSource(shadow.scene.source.voltage, false);
      await gpu.syncTo(shadow);

      // Electron position maxAbsDiff <= 2e-3
      expect(maxAbsDiff(shadow.electrons.x, cpu.electrons.x)).toBeLessThanOrEqual(2e-3);
      expect(maxAbsDiff(shadow.electrons.y, cpu.electrons.y)).toBeLessThanOrEqual(2e-3);

      // Bound mismatches <= 1
      let boundMismatches = 0;
      for (let i = 0; i < cpu.electrons.count; i++) {
        if (shadow.electrons.bound[i] !== cpu.electrons.bound[i]) {
          boundMismatches++;
        }
      }
      expect(boundMismatches).toBeLessThanOrEqual(1);

      // Field parity: bz matches within 5e-3; ex and ey match within 5e-2 due to deposit snapping
      const maxExCpu = maxAbs(cpu.grid.ex);
      const maxEyCpu = maxAbs(cpu.grid.ey);
      const maxBzCpu = maxAbs(cpu.grid.bz);

      expect(maxAbsDiff(shadow.grid.ex, cpu.grid.ex)).toBeLessThanOrEqual(
        5e-2 * Math.max(1, maxExCpu),
      );
      expect(maxAbsDiff(shadow.grid.ey, cpu.grid.ey)).toBeLessThanOrEqual(
        5e-2 * Math.max(1, maxEyCpu),
      );
      expect(maxAbsDiff(shadow.grid.bz, cpu.grid.bz)).toBeLessThanOrEqual(
        5e-3 * Math.max(1, maxBzCpu),
      );
    } finally {
      gpu.destroy();
    }
  });

  it('exact charge and bounded Gauss error with the pump on', async () => {
    const scene = loopWithSwitchScene(4);
    const cpu = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.setSource(1, true);

      gpu.step(1);
      const shadow = new Engine(scene);
      await gpu.syncTo(shadow);
      const g1 = gaussError(shadow.grid);

      gpu.step(499);
      await gpu.syncTo(shadow);

      expect(gaussError(shadow.grid)).toBeLessThanOrEqual(g1 + 1e-3);

      let sumRhoDx2 = 0;
      const dx2 = shadow.grid.dx * shadow.grid.dx;
      for (let i = 0; i < shadow.grid.rho.length; i++) {
        sumRhoDx2 += shadow.grid.rho[i] * dx2;
      }
      expect(Math.abs(sumRhoDx2 - shadow.totalCharge())).toBeLessThanOrEqual(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('energy conservation in conducting box without thermostat', async () => {
    const scene = metalBlockScene();
    scene.fieldBoundary = 'conducting';
    const cpu = new Engine(scene, { heatExchangeRate: 0 });

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      const e0 = cpu.energy().total;

      gpu.step(500);
      await gpu.syncTo(cpu);
      const e1 = cpu.energy().total;

      expect(Math.abs(e1 / e0 - 1)).toBeLessThan(0.02);
    } finally {
      gpu.destroy();
    }
  });

  it('determinism between identical scenes and divergence on differing seed', async () => {
    const sceneA = loopWithSwitchScene(4);
    const cpuA1 = new Engine(sceneA);
    const gpu1 = await WebGPUEngine.create(device, cpuA1);
    gpu1.setSource(1, true);

    const cpuA2 = new Engine(sceneA);
    const gpu2 = await WebGPUEngine.create(device, cpuA2);
    gpu2.setSource(1, true);

    const sceneB = loopWithSwitchScene(5);
    const cpuB = new Engine(sceneB);
    const gpu3 = await WebGPUEngine.create(device, cpuB);
    gpu3.setSource(1, true);

    try {
      gpu1.step(200);
      gpu2.step(200);
      gpu3.step(200);

      // Sequential readbacks on Dawn
      const eBuf1 = new Uint8Array(
        await gpu1.state.readBuffer(gpu1.state.buffers.electrons),
      );
      const eBuf2 = new Uint8Array(
        await gpu2.state.readBuffer(gpu2.state.buffers.electrons),
      );
      const eBuf3 = new Uint8Array(
        await gpu3.state.readBuffer(gpu3.state.buffers.electrons),
      );

      const nBuf1 = new Uint8Array(
        await gpu1.state.readBuffer(gpu1.state.buffers.nuclei),
      );
      const nBuf2 = new Uint8Array(
        await gpu2.state.readBuffer(gpu2.state.buffers.nuclei),
      );
      const nBuf3 = new Uint8Array(
        await gpu3.state.readBuffer(gpu3.state.buffers.nuclei),
      );

      const fBuf1 = new Uint8Array(
        await gpu1.state.readBuffer(gpu1.state.buffers.fieldEB),
      );
      const fBuf2 = new Uint8Array(
        await gpu2.state.readBuffer(gpu2.state.buffers.fieldEB),
      );
      const fBuf3 = new Uint8Array(
        await gpu3.state.readBuffer(gpu3.state.buffers.fieldEB),
      );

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

  it('controls update uniform params, warmup advances and restores, resetCrossingCounters clears counters', async () => {
    const scene = loopWithSwitchScene(4);
    const cpu = new Engine(scene);
    cpu.addCrossingCounter(...MID_WIRE_LINE);

    const gpu = await WebGPUEngine.create(device, cpu);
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
      expect(gpu.state.params.heatExchangeRate).toBe(cpu.world.heatExchangeRate);

      const restoredParams = unpackSimParams(
        await gpu.state.readBuffer(gpu.state.buffers.params),
      );
      expect(restoredParams.sourceOn).toBe(1);
      expect(restoredParams.heatExchangeRate).toBeCloseTo(cpu.world.heatExchangeRate);

      gpu.step(50);
      gpu.resetCrossingCounters();
      const snapAfterReset = await gpu.readSnapshot();
      for (let i = 0; i < snapAfterReset.counters.length; i++) {
        expect(snapAfterReset.counters[i]).toBe(0);
      }
    } finally {
      gpu.destroy();
    }
  });

  it('updateSiteMaterials dynamically updates sites buffer on GPU', async () => {
    const scene = loopWithSwitchScene(4);
    const cpu = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      const newMaterials = new Int8Array(scene.width * scene.height);
      newMaterials.fill(MaterialCode.Insulator);
      newMaterials[0] = MaterialCode.Silicon;

      gpu.updateSiteMaterials(newMaterials);

      const sitesBuf = await gpu.state.readBuffer(gpu.state.buffers.sites);
      const sitesInt32 = new Int32Array(sitesBuf);
      expect(sitesInt32[0]).toBe(MaterialCode.Silicon);
      expect(sitesInt32[2]).toBe(MaterialCode.Insulator);
    } finally {
      gpu.destroy();
    }
  });
});
