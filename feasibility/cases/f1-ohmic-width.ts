/**
 * @module feasibility/cases/f1-ohmic-width.ts — Feasibility case F1: Ohmic width scaling and Ohm's law on a 40-site test segment.
 * @scope Owns `f1Case`: test segment 40 long at widths 3 and 6 with width-10 leads (`createF1Scene`), measuring segment current and lattice temperature.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f1 case SHALL pass only WHEN `1.6 <= I6 / I3 <= 2.4`, `1.6 <= I(2V) / I(1V) <= 2.4`, and the narrow-segment temperature rise is at least 5% of the surroundings temperature.
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 */

import { Engine } from '../../src/sim/engine.js';
import { regionTemperature } from '../../src/sim/diagnostics.js';
import { createF1Scene } from '../scenes.js';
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

export const f1Case: FeasibilityCase = {
  id: 'F1',
  title: 'ohmic-width',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const world = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const warmupSteps = opts.quick ? 100 : 4000;
    const totalSteps = opts.quick ? 200 : 40000;
    const sampleStart = opts.quick ? 100 : 20000;
    const deltaSteps = totalSteps - sampleStart;
    const tempInterval = opts.quick ? 10 : 100;

    const I3_1_list: number[] = [];
    const I3_2_list: number[] = [];
    const I6_1_list: number[] = [];
    const tempOn_list: number[] = [];
    const tempOff_list: number[] = [];
    const tempRise_list: number[] = [];

    let lastEngine: Engine | undefined;
    let particles = 0;
    let cells = 0;

    for (const seed of seeds) {
      // 1. Narrow wire (width 3) at V = 1 (on run)
      const s3_1 = createF1Scene(3, seed);
      const e3_1 = new Engine(s3_1.scene, world);
      lastEngine = e3_1;
      const c3_1 = e3_1.addCrossingCounter(...s3_1.counterLine);
      runWarmup(e3_1, warmupSteps, `F1 seed=${seed} w=3 V=1`);
      e3_1.setSource(1, true);

      let countAtSampleStart3_1 = 0;
      const tempOnSamples: number[] = [];
      const p3_1 = makeProgress(`F1 seed=${seed} w=3 V=1`, totalSteps);
      for (let step = 0; step < totalSteps; step++) {
        if (step === sampleStart) {
          countAtSampleStart3_1 = c3_1.electronCount;
        }
        e3_1.step();
        if (step >= sampleStart && step % tempInterval === 0) {
          tempOnSamples.push(regionTemperature(e3_1.nuclei, s3_1.testSegmentRect));
        }
        p3_1(step + 1);
      }
      const I3_1 = (c3_1.electronCount - countAtSampleStart3_1) / deltaSteps;
      const tempOn = mean(tempOnSamples);

      // 2. Narrow wire (width 3) at V = 2
      const s3_2 = createF1Scene(3, seed + 1000);
      const e3_2 = new Engine(s3_2.scene, world);
      const c3_2 = e3_2.addCrossingCounter(...s3_2.counterLine);
      runWarmup(e3_2, warmupSteps, `F1 seed=${seed} w=3 V=2`);
      e3_2.setSource(2, true);

      let countAtSampleStart3_2 = 0;
      const p3_2 = makeProgress(`F1 seed=${seed} w=3 V=2`, totalSteps);
      for (let step = 0; step < totalSteps; step++) {
        if (step === sampleStart) {
          countAtSampleStart3_2 = c3_2.electronCount;
        }
        e3_2.step();
        p3_2(step + 1);
      }
      const I3_2 = (c3_2.electronCount - countAtSampleStart3_2) / deltaSteps;

      // 3. Wide wire (width 6) at V = 1
      const s6_1 = createF1Scene(6, seed + 2000);
      const e6_1 = new Engine(s6_1.scene, world);
      const c6_1 = e6_1.addCrossingCounter(...s6_1.counterLine);
      runWarmup(e6_1, warmupSteps, `F1 seed=${seed} w=6 V=1`);
      e6_1.setSource(1, true);

      let countAtSampleStart6_1 = 0;
      const p6_1 = makeProgress(`F1 seed=${seed} w=6 V=1`, totalSteps);
      for (let step = 0; step < totalSteps; step++) {
        if (step === sampleStart) {
          countAtSampleStart6_1 = c6_1.electronCount;
        }
        e6_1.step();
        p6_1(step + 1);
      }
      const I6_1 = (c6_1.electronCount - countAtSampleStart6_1) / deltaSteps;

      // 4. Control run: Narrow wire (width 3) with source NEVER switched on
      const sOff = createF1Scene(3, seed);
      const eOff = new Engine(sOff.scene, world);
      runWarmup(eOff, warmupSteps, `F1 seed=${seed} control w=3 V=0`);
      // source is never turned on: eOff.scene.source.on remains false

      const tempOffSamples: number[] = [];
      const pOff = makeProgress(`F1 seed=${seed} control w=3 V=0`, totalSteps);
      for (let step = 0; step < totalSteps; step++) {
        eOff.step();
        if (step >= sampleStart && step % tempInterval === 0) {
          tempOffSamples.push(regionTemperature(eOff.nuclei, sOff.testSegmentRect));
        }
        pOff(step + 1);
      }
      const tempOff = mean(tempOffSamples);
      const TSurroundings = world.surroundingsTemperature;
      const tempRise = TSurroundings > 0 ? (tempOn - tempOff) / TSurroundings : 0;

      I3_1_list.push(I3_1);
      I3_2_list.push(I3_2);
      I6_1_list.push(I6_1);
      tempOn_list.push(tempOn);
      tempOff_list.push(tempOff);
      tempRise_list.push(tempRise);

      particles = e3_1.electrons.count + e3_1.nuclei.count;
      cells = s3_1.scene.width * s3_1.scene.height;
    }

    const I3_V1_mean = mean(I3_1_list);
    const I3_V1_sd = sampleSd(I3_1_list);
    const I3_V2_mean = mean(I3_2_list);
    const I3_V2_sd = sampleSd(I3_2_list);
    const I6_V1_mean = mean(I6_1_list);
    const I6_V1_sd = sampleSd(I6_1_list);
    const tempOn_mean = mean(tempOn_list);
    const tempOn_sd = sampleSd(tempOn_list);
    const tempOff_mean = mean(tempOff_list);
    const tempOff_sd = sampleSd(tempOff_list);

    const ratioWidth = I3_V1_mean !== 0 ? I6_V1_mean / I3_V1_mean : 0;
    const ratioVoltage = I3_V1_mean !== 0 ? I3_V2_mean / I3_V1_mean : 0;
    const TSurroundings = world.surroundingsTemperature;
    const tempRise = TSurroundings > 0 ? (tempOn_mean - tempOff_mean) / TSurroundings : 0;

    const criteria =
      '1.6 <= I6/I3 <= 2.4 && 1.6 <= I(2)/I(1) <= 2.4 && tempRise >= 0.05';
    const passed =
      ratioWidth >= 1.6 &&
      ratioWidth <= 2.4 &&
      ratioVoltage >= 1.6 &&
      ratioVoltage <= 2.4 &&
      tempRise >= 0.05;

    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + totalSteps;
    const stepsToPayoff = totalSteps;

    const measurements: Record<string, number> = {
      I3_V1_mean,
      I3_V1_sd,
      I3_V2_mean,
      I3_V2_sd,
      I6_V1_mean,
      I6_V1_sd,
      ratioWidth,
      ratioVoltage,
      tempOn_mean,
      tempOn_sd,
      tempOff_mean,
      tempOff_sd,
      tempRise,
      // Compatibility aliases:
      I3_V1: I3_V1_mean,
      I3_V2: I3_V2_mean,
      I6_V1: I6_V1_mean,
      tempNarrow: tempOn_mean,
      tempSurroundings: TSurroundings,
    };

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      measurements[`I3_V1_s${s}`] = I3_1_list[i];
      measurements[`I3_V2_s${s}`] = I3_2_list[i];
      measurements[`I6_V1_s${s}`] = I6_1_list[i];
      measurements[`tempOn_s${s}`] = tempOn_list[i];
      measurements[`tempOff_s${s}`] = tempOff_list[i];
      measurements[`tempRise_s${s}`] = tempRise_list[i];
    }

    return {
      id: 'F1',
      title: 'ohmic-width',
      passed,
      criteria,
      measurements,
      world,
      steps: (warmupSteps + totalSteps) * 4 * seeds.length,
      particles,
      cells,
      wallSeconds,
      stepsToPayoff,
      notes: [
        `Width scaling I6/I3 = ${ratioWidth.toFixed(3)} (target: 1.6..2.4)`,
        `Voltage scaling I(2)/I(1) = ${ratioVoltage.toFixed(3)} (target: 1.6..2.4)`,
        `Joule heating temp rise = ${(tempRise * 100).toFixed(2)}% (target: >= 5%) [tempOn=${tempOn_mean.toFixed(4)}, tempOff=${tempOff_mean.toFixed(4)}]`,
      ],
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
