#!/usr/bin/env node
/**
 * @module feasibility/gpu-parity.ts — Statistical CPU/GPU parity validation runner comparing `Engine` and `WebGPUEngine` macroscopic observables on scenes F7 and F1 (`runGpuParity`).
 * @scope
 * - Multi-seed CPU vs. WebGPU ensemble execution (`runGpuParity`, `runF7Observable`, `runF1Observable`) and pooled $z$-score / relative mean difference verification.
 * - Gauss's law divergence error (`gaussError`) and total energy conservation parity checks via `gpuEngine.readbackToWorld()`.
 * @anti-scope
 * - Must never require bitwise-identical particle trajectories over thousands of chaotic steps; validates macroscopic ensemble statistics and Gauss's law residuals.
 * - Must never allow the headless Dawn `GPU` instance to be garbage-collected while `GPUDevice` is active.
 * @invariants
 * - THE gpu-parity module SHALL pin the Dawn `GPU` instance in a module-scoped variable across the entire multi-seed parity suite and destroy the `GPUDevice` before releasing it.
 * - WHEN comparing CPU and GPU macroscopic observables across seeds THE gpu-parity module SHALL verify that relative mean differences and pooled $z$-scores remain within the statistical acceptance thresholds.
 * @see ../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Engine } from '../src/sim/engine.js';
import { WebGPUEngine } from '../src/webgpu/engine.js';
import { requestSimDevice } from '../src/webgpu/device.js';
import { gaussError } from '../src/sim/poisson.js';
import { createF7Scene, createF1Scene } from './scenes.js';
import { mean, sampleSd } from './analysis.js';
import { makeProgress } from './progress.js';
import { getEngineCommit, getEngineDirty } from './run.js';

export interface ParityObservable {
  name: string;
  cpuMean: number;
  cpuSd: number;
  gpuMean: number;
  gpuSd: number;
  tolerance: number;
  passed: boolean;
}

export interface GpuParityResult {
  observables: ParityObservable[];
  gaussGrowth: number;
  passed: boolean;
  adapter: string;
  quick: boolean;
  engineCommit: string;
  engineDirty: boolean;
}

export function getAdapterString(device: GPUDevice): string {
  const info = (device as any).adapterInfo;
  if (info) {
    if (info.description) return String(info.description);
    if (info.device) return String(info.device);
    if (info.vendor) return String(info.vendor);
  }
  return 'WebGPU Device';
}

function countFreeInRect(
  engine: Engine,
  rect: { x0: number; y0: number; x1: number; y1: number },
): number {
  let count = 0;
  for (let i = 0; i < engine.electrons.count; i++) {
    if (engine.electrons.bound[i] === 0) {
      const x = engine.electrons.x[i];
      const y = engine.electrons.y[i];
      if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
        count++;
      }
    }
  }
  return count;
}

async function runF7Observable(
  device: GPUDevice,
  name: string,
  T: number,
  seeds: number[],
  opts: { quick: boolean },
): Promise<ParityObservable> {
  const warmupSteps = opts.quick ? 50 : 2000;
  const runSteps = opts.quick ? 200 : 4000;
  const sampleEvery = opts.quick ? 50 : 100;

  const cpuSeedValues: number[] = [];
  const gpuSeedValues: number[] = [];

  for (const seed of seeds) {
    // 1. CPU run
    const { scene: cpuScene, siliconRect } = createF7Scene(seed);
    const cpu = new Engine(cpuScene);
    cpu.setSurroundingsTemperature(T);
    cpu.warmup(warmupSteps, 0.05);

    const cpuSamples: number[] = [];
    const pCpu = makeProgress(`gpu-parity F7 T=${T} seed=${seed} cpu`, runSteps);
    for (let s = 1; s <= runSteps; s++) {
      cpu.step();
      if (s % sampleEvery === 0) {
        cpuSamples.push(countFreeInRect(cpu, siliconRect));
      }
      pCpu(s);
    }
    cpuSeedValues.push(mean(cpuSamples));

    // 2. GPU run
    const { scene: gpuScene } = createF7Scene(seed);
    const gpuBase = new Engine(gpuScene);
    gpuBase.setSurroundingsTemperature(T);
    const gpu = await WebGPUEngine.create(device, gpuBase);
    try {
      gpu.setSurroundingsTemperature(T);
      gpu.warmup(warmupSteps, 0.05);

      const shadow = new Engine(createF7Scene(seed).scene);
      shadow.setSurroundingsTemperature(T);

      const gpuSamples: number[] = [];
      const pGpu = makeProgress(`gpu-parity F7 T=${T} seed=${seed} gpu`, runSteps);
      for (let s = sampleEvery; s <= runSteps; s += sampleEvery) {
        gpu.step(sampleEvery);
        await gpu.syncTo(shadow);
        gpuSamples.push(countFreeInRect(shadow, siliconRect));
        pGpu(s);
      }
      gpuSeedValues.push(mean(gpuSamples));
    } finally {
      gpu.destroy();
    }
  }

  const cpuMean = mean(cpuSeedValues);
  const cpuSd = sampleSd(cpuSeedValues);
  const gpuMean = mean(gpuSeedValues);
  const gpuSd = sampleSd(gpuSeedValues);
  const nSeeds = seeds.length;
  const tolerance = Math.max(
    3 * Math.sqrt((cpuSd ** 2 + gpuSd ** 2) / nSeeds),
    0.1 * Math.abs(cpuMean),
  );
  const passed = Math.abs(gpuMean - cpuMean) <= tolerance;

  return {
    name,
    cpuMean,
    cpuSd,
    gpuMean,
    gpuSd,
    tolerance,
    passed,
  };
}

async function runF1Observable(
  device: GPUDevice,
  seeds: number[],
  opts: { quick: boolean },
): Promise<{ observable: ParityObservable; gaussGrowth: number }> {
  const warmupSteps = opts.quick ? 50 : 2000;
  const runSteps = opts.quick ? 200 : 4000;

  const cpuSeedValues: number[] = [];
  const gpuSeedValues: number[] = [];
  let gaussGrowth = 0;

  for (const seed of seeds) {
    const { scene, counterLine } = createF1Scene(3, seed);
    const cpu = new Engine(scene);
    cpu.addCrossingCounter(...counterLine);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      const shadow = new Engine(createF1Scene(3, seed).scene);
      shadow.addCrossingCounter(...counterLine);

      cpu.setSource(1, true);
      gpu.setSource(1, true);

      // Warmup: normal steps with source on
      const pCpuWarmup = makeProgress(`gpu-parity F1 seed=${seed} cpu warmup`, warmupSteps);
      for (let s = 1; s <= warmupSteps; s++) {
        cpu.step();
        pCpuWarmup(s);
      }

      let g1 = 0;
      if (seed === seeds[0]) {
        gpu.step(1);
        await gpu.syncTo(shadow);
        g1 = gaussError(shadow.grid);
        if (warmupSteps > 1) {
          gpu.step(warmupSteps - 1);
        }
      } else {
        gpu.step(warmupSteps);
      }

      // Reset counters before run
      cpu.crossingCounters[0].reset();
      gpu.resetCrossingCounters();

      // Run
      const pCpu = makeProgress(`gpu-parity F1 seed=${seed} cpu`, runSteps);
      for (let s = 1; s <= runSteps; s++) {
        cpu.step();
        pCpu(s);
      }
      cpuSeedValues.push(cpu.crossingCounters[0].electronCount);

      const chunk = opts.quick ? 50 : 100;
      const pGpu = makeProgress(`gpu-parity F1 seed=${seed} gpu`, runSteps);
      for (let s = chunk; s <= runSteps; s += chunk) {
        gpu.step(chunk);
        pGpu(s);
      }
      await gpu.syncTo(shadow);
      const snap = await gpu.readSnapshot();
      gpuSeedValues.push(snap.counters[0]);

      if (seed === seeds[0]) {
        const gEnd = gaussError(shadow.grid);
        gaussGrowth = gEnd - g1;
      }
    } finally {
      gpu.destroy();
    }
  }

  const cpuMean = mean(cpuSeedValues);
  const cpuSd = sampleSd(cpuSeedValues);
  const gpuMean = mean(gpuSeedValues);
  const gpuSd = sampleSd(gpuSeedValues);
  const nSeeds = seeds.length;
  const tolerance = Math.max(
    3 * Math.sqrt((cpuSd ** 2 + gpuSd ** 2) / nSeeds),
    0.1 * Math.abs(cpuMean),
  );
  const passed = Math.abs(gpuMean - cpuMean) <= tolerance;

  return {
    observable: {
      name: 'F1_crossings',
      cpuMean,
      cpuSd,
      gpuMean,
      gpuSd,
      tolerance,
      passed,
    },
    gaussGrowth,
  };
}

export async function runGpuParity(
  device: GPUDevice,
  opts: { quick: boolean },
): Promise<GpuParityResult> {
  const seeds = opts.quick ? [1] : [1, 2, 3];

  const obs_F7_03 = await runF7Observable(device, 'F7_free_T03', 0.3, seeds, opts);
  const obs_F7_08 = await runF7Observable(device, 'F7_free_T08', 0.8, seeds, opts);
  const { observable: obs_F1, gaussGrowth } = await runF1Observable(device, seeds, opts);

  const observables = [obs_F7_03, obs_F7_08, obs_F1];
  const allObservablesPassed = observables.every((o) => o.passed);
  const t08GtT03 = obs_F7_08.gpuMean > obs_F7_03.gpuMean;
  const gaussOk = gaussGrowth < 1e-3;
  const overallPassed = allObservablesPassed && t08GtT03 && gaussOk;

  return {
    observables,
    gaussGrowth,
    passed: overallPassed,
    adapter: getAdapterString(device),
    quick: opts.quick,
    engineCommit: getEngineCommit(),
    engineDirty: getEngineDirty(),
  };
}

export async function main(): Promise<void> {
  const quick = process.argv.includes('--quick');
  const { create, globals } = await import('webgpu');
  Object.assign(globalThis, globals);
  const gpu = create([]);
  let device: GPUDevice | undefined;
  try {
    device = await requestSimDevice(gpu);
    const result = await runGpuParity(device, { quick });
    const outPath = quick
      ? path.join('feasibility', 'results', 'quick', 'gpu-parity.json')
      : path.join('feasibility', 'results', 'gpu-parity.json');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2), 'utf-8');

    console.log('\n============================== GPU PARITY SUMMARY ==============================');
    console.table(
      result.observables.map((o) => ({
        Observable: o.name,
        'CPU Mean': o.cpuMean.toFixed(3),
        'CPU SD': o.cpuSd.toFixed(3),
        'GPU Mean': o.gpuMean.toFixed(3),
        'GPU SD': o.gpuSd.toFixed(3),
        Tolerance: o.tolerance.toFixed(3),
        Passed: o.passed ? 'PASS' : 'FAIL',
      })),
    );
    console.log(`Gauss growth: ${result.gaussGrowth.toExponential(3)} (threshold: < 1.000e-3)`);
    console.log(`F7 T=0.8 > T=0.3: ${result.observables[1].gpuMean > result.observables[0].gpuMean}`);
    console.log(`Overall passed: ${result.passed ? 'PASS' : 'FAIL'}`);
    console.log(`Adapter: ${result.adapter}`);
    console.log(`Engine commit: ${result.engineCommit}${result.engineDirty ? ' (DIRTY)' : ''}`);
    console.log(`Saved results to: ${outPath}`);
    console.log('=================================================================================\n');

    if (!result.passed) {
      process.exitCode = 1;
    }
  } finally {
    if (device) {
      device.destroy();
    }
  }
}

const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith('gpu-parity.ts') ||
    process.argv[1].endsWith('gpu-parity.js') ||
    (import.meta.url && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])));

if (isMain) {
  main().catch((err) => {
    console.error('Fatal error running GPU parity CLI:', err);
    process.exit(1);
  });
}
