// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module bench/node.ts — Headless Node/Dawn CLI entry point for running F7 and F5 WebGPU throughput benchmarks.
 * @scope
 * - Module-scoped `gpuInstance` pinning Dawn `wgpu::Instance` lifetime across the benchmark run.
 * - Sequential execution of F7 and F5 benchmarks via `runBenchmark` and JSON result output to `process.stdout`.
 * @anti-scope
 * - Must never allow `gpuInstance` to be garbage-collected before `device.destroy()` completes.
 * - Must never write progress logs to `stdout` (uses `process.stderr` so `stdout` remains pure JSON).
 * @invariants
 * - THE node benchmark module SHALL pin the Dawn `GPU` instance in module-scoped `gpuInstance` until `device.destroy()` completes in the `finally` block.
 * - WHEN emitting human-readable progress messages THE node benchmark module SHALL write exclusively to `process.stderr` so `stdout` contains only the serialized JSON `BenchResult[]` array.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { create, globals } from 'webgpu';
import { requestSimDevice } from '../src/webgpu/device.js';
import { runBenchmark, type BenchResult } from './run.js';

let gpuInstance: GPU | null = null;

async function main(): Promise<void> {
  Object.assign(globalThis, globals);
  gpuInstance = create([]);
  const device = await requestSimDevice(gpuInstance);

  try {
    process.stderr.write('Running F7 benchmark (4000 steps, warmup 500)...\n');
    const f7 = await runBenchmark(device, 'F7');
    process.stderr.write(`F7 complete: ${f7.stepsPerSecond.toFixed(1)} steps/s\n`);

    process.stderr.write('Running F5 benchmark (4000 steps, warmup 500)...\n');
    const f5 = await runBenchmark(device, 'F5');
    process.stderr.write(`F5 complete: ${f5.stepsPerSecond.toFixed(1)} steps/s\n`);

    const results: BenchResult[] = [f7, f5];
    console.log(JSON.stringify(results, null, 2));
  } finally {
    device.destroy();
    gpuInstance = null;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
