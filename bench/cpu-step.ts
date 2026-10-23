/**
 * @module bench/cpu-step.ts — Non-gating CPU step and probe evaluation benchmark runner for UI preset scenes.
 * @scope
 * - Initializes `SimulationSession` for benchmark presets (such as 'f2-field-before-flow' and 'f5-inductor').
 * - Times 360 iterations of CPU `Engine.step()` combined with probe evaluation / oscilloscope ring buffer insertion.
 * - Reports average execution time (ms/step) and stepping throughput (steps/s).
 * @anti-scope
 * - Must never require WebGPU or headless Dawn devices (runs pure CPU simulation and probe evaluation).
 * - Must never mutate global experiment definitions or persist state.
 * @invariants
 * - THE CPU step benchmark module SHALL instantiate scenes via `SimulationSession` to mirror exact runtime UI configuration.
 * - FOR EACH timed iteration THE CPU step benchmark module SHALL evaluate all session probes and push samples to oscilloscope rings matching `frame()` stepping behavior.
 * - WHEN execution finishes THE CPU step benchmark module SHALL output human-readable ms/step metrics to stderr and JSON summary to stdout.
 */

import { performance } from 'node:perf_hooks';
import { SimulationSession } from '../src/ui/app.js';
import { evaluateProbe, TimeSeriesRing, DEFAULT_SCOPE_RING_CAPACITY } from '../src/ui/probes.js';

export interface CpuBenchResult {
  presetId: string;
  presetTitle: string;
  particles: number;
  sites: number;
  probes: number;
  steps: number;
  totalTimeMs: number;
  msPerStep: number;
  stepsPerSecond: number;
}

export function profileCpuPreset(
  presetId: string,
  steps: number = 360,
  warmupSteps: number = 20,
): CpuBenchResult {
  const session = new SimulationSession(presetId);
  const engine = session.engine;
  const probes = session.probes;

  const probeRings = new Map<string, TimeSeriesRing>();
  for (const probe of probes) {
    probeRings.set(probe.id, new TimeSeriesRing(DEFAULT_SCOPE_RING_CAPACITY));
  }

  let simTime = 0;

  // Warmup steps to allow V8 JIT optimization
  for (let s = 0; s < warmupSteps; s++) {
    engine.step();
    simTime += engine.world.dt;
    for (const probe of probes) {
      const val = evaluateProbe(probe, engine);
      probeRings.get(probe.id)?.push(simTime, val);
    }
  }

  // Timed benchmark loop
  const start = performance.now();
  for (let s = 0; s < steps; s++) {
    engine.step();
    simTime += engine.world.dt;
    for (const probe of probes) {
      const val = evaluateProbe(probe, engine);
      probeRings.get(probe.id)?.push(simTime, val);
    }
  }
  const end = performance.now();

  const totalTimeMs = end - start;
  const msPerStep = totalTimeMs / steps;
  const stepsPerSecond = (steps / totalTimeMs) * 1000;

  return {
    presetId,
    presetTitle: session.preset.title,
    particles: engine.electrons.count + engine.nuclei.count,
    sites: session.scene.materials.length,
    probes: probes.length,
    steps,
    totalTimeMs,
    msPerStep,
    stepsPerSecond,
  };
}

export async function runCpuBenchmarks(
  presets: string[] = ['f2-field-before-flow', 'f5-inductor'],
  steps: number = 360,
): Promise<CpuBenchResult[]> {
  const results: CpuBenchResult[] = [];

  for (const presetId of presets) {
    process.stderr.write(`Running CPU benchmark for preset '${presetId}' (${steps} steps)...\n`);
    const res = profileCpuPreset(presetId, steps);
    process.stderr.write(
      `  -> ${res.presetTitle}: ${res.msPerStep.toFixed(3)} ms/step (${res.stepsPerSecond.toFixed(1)} steps/s, ${res.particles} particles, ${res.probes} probes)\n`,
    );
    results.push(res);
  }

  return results;
}

// CLI entry point
if (process.argv[1]?.endsWith('cpu-step.ts') || process.argv[1]?.endsWith('cpu-step.js')) {
  runCpuBenchmarks()
    .then((results) => {
      console.log(JSON.stringify(results, null, 2));
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
