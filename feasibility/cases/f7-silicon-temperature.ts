/**
 * @module feasibility/cases/f7-silicon-temperature.ts — Feasibility case F7: thermal carrier generation in intrinsic silicon.
 * @scope Owns `f7Case`: a 30x20 silicon block in a vacuum margin with no contacts, counting free electrons at `T` in `{0.3, 0.5, 0.8}`.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f7 case SHALL pass only WHEN the time-averaged free-electron count strictly increases over `T` in `{0.3, 0.5, 0.8}` and `free_T08_mean >= 1`.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 */

import { Engine } from '../../src/sim/engine.js';
import type { WorldSettings } from '../../src/sim/world.js';
import type { Rect } from '../../src/sim/diagnostics.js';
import { createF7Scene } from '../scenes.js';
import type { FeasibilityCase, FeasibilityResult, RunOptions } from '../types.js';
import { resolveWorldSettings } from '../types.js';
import { makeProgress } from '../progress.js';
import { mean, sampleSd } from '../analysis.js';

function runWarmup(engine: Engine, steps: number, label: string) {
  const savedRate = engine.world.heatExchangeRate;
  const savedSourceOn = engine.scene.source.on;
  engine.world.heatExchangeRate = 0.05;
  engine.scene.source.on = false;
  const progress = makeProgress(`${label} warmup`, steps);
  try {
    for (let s = 1; s <= steps; s++) {
      engine.step();
      progress(s);
    }
  } finally {
    engine.world.heatExchangeRate = savedRate;
    engine.scene.source.on = savedSourceOn;
  }
}

function countFreeInRect(engine: Engine, rect: Rect): number {
  let c = 0;
  for (let i = 0; i < engine.electrons.count; i++) {
    if (engine.electrons.bound[i] === 0) {
      const x = engine.electrons.x[i];
      const y = engine.electrons.y[i];
      if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
        c++;
      }
    }
  }
  return c;
}

export const f7Case: FeasibilityCase = {
  id: 'F7',
  title: 'silicon-temperature',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const baseWorld = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const temperatures = [0.3, 0.5, 0.8];
    const warmupSteps = opts.quick ? 50 : 4000;
    const runSteps = opts.quick ? 200 : 20000;
    const sampleWindow = opts.quick ? 50 : 5000;
    const sampleStart = runSteps - sampleWindow;
    const sampleInterval = opts.quick ? 1 : 100;

    const measurements: Record<string, number> = {};
    const notes: string[] = [];

    let totalCells = 0;
    let totalParticles = 0;
    let lastEngine: Engine | undefined;

    for (const T of temperatures) {
      const world: WorldSettings = {
        ...baseWorld,
        surroundingsTemperature: T,
      };

      const seedFreeMeans: number[] = [];
      const seedFreeInteriorMeans: number[] = [];

      for (const seed of seeds) {
        const { scene, siliconRect } = createF7Scene(seed);
        const freeInterior: Rect = {
          x0: siliconRect.x0 + 2,
          y0: siliconRect.y0 + 2,
          x1: siliconRect.x1 - 2,
          y1: siliconRect.y1 - 2,
        };

        const engine = new Engine(scene, world);
        lastEngine = engine;

        runWarmup(engine, warmupSteps, `F7 T=${T} seed=${seed}`);

        const seedFreeSamples: number[] = [];
        const seedFreeInteriorSamples: number[] = [];

        const countFree = () => {
          const c = countFreeInRect(engine, siliconRect);
          return `free: ${c}`;
        };

        const progress = makeProgress(`F7 T=${T} seed=${seed}`, runSteps, countFree);
        for (let s = 1; s <= runSteps; s++) {
          engine.step();
          if (s > sampleStart && (s - sampleStart) % sampleInterval === 0) {
            seedFreeSamples.push(countFreeInRect(engine, siliconRect));
            seedFreeInteriorSamples.push(countFreeInRect(engine, freeInterior));
          }
          progress(s);
        }

        seedFreeMeans.push(mean(seedFreeSamples));
        seedFreeInteriorMeans.push(mean(seedFreeInteriorSamples));

        totalCells = scene.width * scene.height;
        totalParticles = engine.electrons.count + engine.nuclei.count;
      }

      const freeMean = mean(seedFreeMeans);
      const freeSd = sampleSd(seedFreeMeans);
      const freeIntMean = mean(seedFreeInteriorMeans);
      const freeIntSd = sampleSd(seedFreeInteriorMeans);

      const tLabel = T === 0.3 ? '03' : T === 0.5 ? '05' : '08';
      measurements[`free_T${tLabel}_mean`] = freeMean;
      measurements[`free_T${tLabel}_sd`] = freeSd;
      measurements[`freeInterior_T${tLabel}_mean`] = freeIntMean;
      measurements[`freeInterior_T${tLabel}_sd`] = freeIntSd;

      notes.push(
        `T=${T}: mean free = ${freeMean.toFixed(2)} ± ${freeSd.toFixed(2)}, ` +
        `interior = ${freeIntMean.toFixed(2)} ± ${freeIntSd.toFixed(2)}`,
      );
    }

    const strictlyIncreasing =
      measurements['free_T03_mean'] < measurements['free_T05_mean'] &&
      measurements['free_T05_mean'] < measurements['free_T08_mean'];
    const count08AtLeast1 = measurements['free_T08_mean'] >= 1.0;

    const criteria =
      'Strictly increasing mean free electron count with T in {0.3, 0.5, 0.8} (free_T03_mean < free_T05_mean < free_T08_mean) and free_T08_mean >= 1';
    const passed = strictlyIncreasing && count08AtLeast1;
    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + runSteps;
    const stepsToPayoff = scenarioSteps;

    return {
      id: 'F7',
      title: 'silicon-temperature',
      passed,
      criteria,
      measurements,
      world: baseWorld,
      steps: temperatures.length * scenarioSteps * seeds.length,
      particles: totalParticles,
      cells: totalCells,
      wallSeconds,
      stepsToPayoff,
      notes,
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
