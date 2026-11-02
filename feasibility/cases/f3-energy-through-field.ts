/**
 * @module feasibility/cases/f3-energy-through-field.ts — Feasibility case F3: steady-state energy reaches the resistor through the electromagnetic field (Poynting flux).
 * @scope Owns `f3Case`: the F1 narrow scene at steady state, comparing `poyntingFluxIn`, `gridJoulePower`, field energy change and `inwardFraction`.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f3 case SHALL pass only WHEN `|flux - (JouleGrid + dU/dt)| <= 0.3 * JouleGrid`, `JouleGrid > 0`, and `inwardFraction >= 0.7`.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 */

import { Engine } from '../../src/sim/engine.js';
import {
  poyntingFluxIn,
  joulePower,
  gridJoulePower,
  fieldEnergyIn,
  inwardFraction,
  type Rect,
} from '../../src/sim/diagnostics.js';
import { createF3Scene } from '../scenes.js';
import type { FeasibilityCase, FeasibilityResult, RunOptions } from '../types.js';
import { resolveWorldSettings } from '../types.js';
import { makeProgress } from '../progress.js';
import { mean, sampleSd, linearSlope } from '../analysis.js';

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

export const f3Case: FeasibilityCase = {
  id: 'F3',
  title: 'energy-through-field',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const world = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const warmupSteps = opts.quick ? 100 : 4000;
    const steadySteps = opts.quick ? 100 : 2000;
    const measureSteps = opts.quick ? 200 : 4000;

    // Box around the middle 20 sites of the segment (x in [25, 45]), wire y in [25, 28], margin 3 -> y in [22, 31]
    const boxRect: Rect = { x0: 25, y0: 22, x1: 45, y1: 31 };

    // Parallel sides to wire:
    // Bottom: (25, 22) -> (45, 22), left normal is (0, +1) (inward)
    const bottomSide: Rect = { x0: 25, y0: 22, x1: 45, y1: 22 };
    // Top: (45, 31) -> (25, 31), left normal is (0, -1) (inward)
    const topSide: Rect = { x0: 45, y0: 31, x1: 25, y1: 31 };

    const flux_list: number[] = [];
    const jouleGrid_list: number[] = [];
    const jouleParticles_list: number[] = [];
    const dUdt_list: number[] = [];
    const inward_list: number[] = [];

    let lastEngine: Engine | undefined;
    let particles = 0;
    let cells = 0;

    for (const seed of seeds) {
      const { scene } = createF3Scene(seed);
      const engine = new Engine(scene, world);
      lastEngine = engine;

      runWarmup(engine, warmupSteps, `F3 seed=${seed}`);
      engine.setSource(2, true);

      const pSteady = makeProgress(`F3 seed=${seed} steady`, steadySteps);
      for (let s = 1; s <= steadySteps; s++) {
        engine.step();
        pSteady(s);
      }

      const uTimes: number[] = [];
      const uValues: number[] = [];
      let sumFlux = 0;
      let sumJouleGrid = 0;
      let sumJouleParticles = 0;
      let sumInwardParallel = 0;

      const pMeasure = makeProgress(`F3 seed=${seed} measure`, measureSteps);
      for (let step = 1; step <= measureSteps; step++) {
        engine.step();
        pMeasure(step);
        sumFlux += poyntingFluxIn(engine.grid, boxRect);
        sumJouleGrid += gridJoulePower(engine.grid, boxRect);
        sumJouleParticles += joulePower(engine, boxRect);
        const inBottom = inwardFraction(engine.grid, bottomSide, 50);
        const inTop = inwardFraction(engine.grid, topSide, 50);
        sumInwardParallel += 0.5 * (inBottom + inTop);

        if (step % 10 === 0) {
          uTimes.push(engine.time);
          uValues.push(fieldEnergyIn(engine.grid, boxRect));
        }
      }

      const dUdt = linearSlope(uTimes, uValues);
      const meanFlux = sumFlux / measureSteps;
      const meanJouleGrid = sumJouleGrid / measureSteps;
      const meanJouleParticles = sumJouleParticles / measureSteps;
      const meanInward = sumInwardParallel / measureSteps;

      flux_list.push(meanFlux);
      jouleGrid_list.push(meanJouleGrid);
      jouleParticles_list.push(meanJouleParticles);
      dUdt_list.push(dUdt);
      inward_list.push(meanInward);

      particles = engine.electrons.count + engine.nuclei.count;
      cells = scene.width * scene.height;
    }

    const poyntingFluxIn_mean = mean(flux_list);
    const poyntingFluxIn_sd = sampleSd(flux_list);
    const joulePowerGrid_mean = mean(jouleGrid_list);
    const joulePowerGrid_sd = sampleSd(jouleGrid_list);
    const joulePowerParticles_mean = mean(jouleParticles_list);
    const joulePowerParticles_sd = sampleSd(jouleParticles_list);
    const dUdt_mean = mean(dUdt_list);
    const dUdt_sd = sampleSd(dUdt_list);
    const inwardFraction_mean = mean(inward_list);
    const inwardFraction_sd = sampleSd(inward_list);

    const balanceError = Math.abs(
      poyntingFluxIn_mean - (joulePowerGrid_mean + dUdt_mean),
    );
    const allowedError = 0.3 * Math.abs(joulePowerGrid_mean);

    const criteria =
      '|flux - (JouleGrid + dU/dt)| <= 0.3*JouleGrid && JouleGrid > 0 && inwardFraction >= 0.7';
    const passed =
      balanceError <= allowedError &&
      joulePowerGrid_mean > 0 &&
      inwardFraction_mean >= 0.7;

    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + steadySteps + measureSteps;
    const stepsToPayoff = steadySteps + measureSteps;

    const measurements: Record<string, number> = {
      poyntingFluxIn_mean,
      poyntingFluxIn_sd,
      joulePowerGrid_mean,
      joulePowerGrid_sd,
      joulePowerParticles_mean,
      joulePowerParticles_sd,
      dUdt_mean,
      dUdt_sd,
      balanceError,
      inwardFraction_mean,
      inwardFraction_sd,
      // Compatibility aliases:
      poyntingFluxIn: poyntingFluxIn_mean,
      joulePower: joulePowerGrid_mean,
      joulePowerGrid: joulePowerGrid_mean,
      joulePowerParticles: joulePowerParticles_mean,
      dUdt: dUdt_mean,
      inwardFraction: inwardFraction_mean,
    };

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      measurements[`poyntingFluxIn_s${s}`] = flux_list[i];
      measurements[`joulePowerGrid_s${s}`] = jouleGrid_list[i];
      measurements[`joulePowerParticles_s${s}`] = jouleParticles_list[i];
      measurements[`dUdt_s${s}`] = dUdt_list[i];
      measurements[`inwardFraction_s${s}`] = inward_list[i];
    }

    return {
      id: 'F3',
      title: 'energy-through-field',
      passed,
      criteria,
      measurements,
      world,
      steps: (warmupSteps + steadySteps + measureSteps) * seeds.length,
      particles,
      cells,
      wallSeconds,
      stepsToPayoff,
      notes: [
        `Mean Poynting flux into wire box = ${poyntingFluxIn_mean.toFixed(6)}`,
        `Mean grid Joule heating inside wire box = ${joulePowerGrid_mean.toFixed(6)} (particles: ${joulePowerParticles_mean.toFixed(6)})`,
        `dU/dt slope = ${dUdt_mean.toFixed(6)}`,
        `Poynting-Joule balance residual = ${balanceError.toFixed(6)} (allowed: ${allowedError.toFixed(6)})`,
        `Inward Poynting flux fraction on wire-parallel sides = ${(inwardFraction_mean * 100).toFixed(1)}% (target: >= 70%)`,
      ],
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
