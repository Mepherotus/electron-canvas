// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module bench/run.ts — WebGPU simulation throughput benchmark runner for F7 (silicon temperature) and F5 (spiral inductor) scenes.
 * @scope
 * - `BenchScene`, `BenchResult`, and `BenchOptions` types.
 * - `runBenchmark` warming up `WebGPUEngine` and measuring batched `step(batch)` throughput synchronized via `device.queue.onSubmittedWorkDone()`.
 * @anti-scope
 * - Must never perform GPU-to-CPU storage buffer readbacks inside the timed benchmark loop.
 * - Must never mutate global WebGPU device state or destroy the caller-provided `GPUDevice`.
 * @invariants
 * - THE bench runner module SHALL execute `warmupSteps` (`500` by default) and await `device.queue.onSubmittedWorkDone()` before starting the benchmark timer.
 * - WHILE timing the benchmark loop THE bench runner module SHALL submit steps in batches (`batch = 10` by default) and await `device.queue.onSubmittedWorkDone()` before recording elapsed wall time.
 * - WHEN the benchmark finishes THE bench runner module SHALL call `gpuEngine.destroy()` in a `finally` block to release GPU buffers without destroying the shared `GPUDevice`.
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { createF7Scene, createF5SpiralScene } from './scenes.js';
import { buildSimState, setSource } from '../src/sim/simState.js';
import { WebGPUEngine } from '../src/webgpu/engine.js';

export type BenchScene = 'F7' | 'F5';

export interface BenchResult {
  scene: BenchScene;
  particles: number;
  sites: number;
  fieldCells: number;
  steps: number;
  stepsPerSecond: number;
  adapter: string;
  userAgent: string;
}

export interface BenchOptions {
  steps?: number;
  batch?: number;
  warmupSteps?: number;
}

export function getAdapterString(device: GPUDevice): string {
  const info = (device as any).adapterInfo;
  if (info) {
    if (info.description) return String(info.description);
    if (info.device) return String(info.device);
    if (info.architecture) return `${info.vendor ?? ''} ${info.architecture}`.trim();
    if (info.vendor) return String(info.vendor);
  }
  return 'WebGPU Device';
}

export async function runBenchmark(
  device: GPUDevice,
  scene: BenchScene,
  opts?: BenchOptions,
): Promise<BenchResult> {
  const steps = opts?.steps ?? 4000;
  const batch = opts?.batch ?? 100;
  const warmupSteps = opts?.warmupSteps ?? 500;

  const s = scene === 'F7' ? createF7Scene(1).scene : createF5SpiralScene(1).scene;
  const state = buildSimState(s);
  if (scene === 'F5') {
    setSource(state, 1, true);
  }
  const gpu = await WebGPUEngine.create(device, state);
  if (scene === 'F5') {
    gpu.setSource(1, true);
  }

  try {
    if (warmupSteps > 0) {
      let wRem = warmupSteps;
      while (wRem > 0) {
        const b = Math.min(batch, wRem);
        gpu.step(b);
        wRem -= b;
      }
      await device.queue.onSubmittedWorkDone();
    }

    const t0 = performance.now();
    let rem = steps;
    while (rem > 0) {
      const b = Math.min(batch, rem);
      gpu.step(b);
      rem -= b;
    }
    await device.queue.onSubmittedWorkDone();
    const elapsedSec = (performance.now() - t0) / 1000;

    const particles = state.electrons.count + state.nuclei.count;
    const sites = s.width * s.height;
    const fieldCells = state.grid.nx * state.grid.ny;
    const stepsPerSecond = elapsedSec > 0 ? steps / elapsedSec : 0;

    const userAgent =
      typeof navigator !== 'undefined' && navigator.userAgent
        ? navigator.userAgent
        : typeof process !== 'undefined'
          ? `Node.js ${process.version}`
          : 'unknown';

    return {
      scene,
      particles,
      sites,
      fieldCells,
      steps,
      stepsPerSecond,
      adapter: getAdapterString(device),
      userAgent,
    };
  } finally {
    gpu.destroy();
  }
}
