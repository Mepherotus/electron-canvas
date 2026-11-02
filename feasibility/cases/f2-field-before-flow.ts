/**
 * @module feasibility/cases/f2-field-before-flow.ts — Feasibility case F2: the field arrives before the flow along an 80-site straight run.
 * @scope Owns `f2Case`: a width-4 loop with an 80-long straight run (`createF2Scene`), timing far-end drift against near-battery displacement.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f2 case SHALL pass only WHEN far-end drift reaches 25% of steady drift before the mean near-battery displacement exceeds 1 site, and `t_far <= 5 * L / c`.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 */

import { Engine } from '../../src/sim/engine.js';
import { createF2Scene } from '../scenes.js';
import type { Rect } from '../../src/sim/diagnostics.js';
import type { FeasibilityCase, FeasibilityResult, RunOptions } from '../types.js';
import { resolveWorldSettings } from '../types.js';
import { makeProgress } from '../progress.js';
import {
  mean,
  sampleSd,
  movingAverage,
  detectArrival,
  netDisplacement,
} from '../analysis.js';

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

function sampleFarVx(engine: Engine, farEndWindow: Rect): number {
  let sumVx = 0;
  let countFar = 0;
  for (let i = 0; i < engine.electrons.count; i++) {
    if (engine.electrons.bound[i] === 0) {
      const x = engine.electrons.x[i];
      const y = engine.electrons.y[i];
      if (
        x >= farEndWindow.x0 &&
        x <= farEndWindow.x1 &&
        y >= farEndWindow.y0 &&
        y <= farEndWindow.y1
      ) {
        sumVx += engine.electrons.vx[i];
        countFar++;
      }
    }
  }
  return countFar > 0 ? sumVx / countFar : 0;
}

export const f2Case: FeasibilityCase = {
  id: 'F2',
  title: 'field-before-flow',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const world = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const warmupSteps = opts.quick ? 100 : 4000;
    const totalSteps = opts.quick ? 200 : 2000;
    const sampleInterval = 10;
    const preSwitchSamples = 20;
    const L = 80; // length of straight run
    const maxTFar = (5 * L) / world.c;
    const runDuration = totalSteps * world.dt;

    const allSeedNoiseVx: number[][] = [];
    const allSeedSignedVx: number[][] = [];
    const allSeedPostSamples: {
      t: number;
      farVx: number;
      dxs: number[];
      dys: number[];
    }[][] = [];

    let lastEngine: Engine | undefined;
    let particles = 0;
    let cells = 0;

    for (const seed of seeds) {
      const { scene, farEndWindow, nearBatteryRect } = createF2Scene(seed);
      const engine = new Engine(scene, world);
      lastEngine = engine;

      runWarmup(engine, warmupSteps, `F2 seed=${seed}`);

      // Sample pre-switch noise baseline: 20 samples every 10 steps (source off)
      const seedNoiseVx: number[] = [];
      const pPre = makeProgress(`F2 seed=${seed} pre-switch`, preSwitchSamples * sampleInterval);
      for (let i = 0; i < preSwitchSamples; i++) {
        for (let s = 0; s < sampleInterval; s++) {
          engine.step();
          pPre(i * sampleInterval + s + 1);
        }
        seedNoiseVx.push(sampleFarVx(engine, farEndWindow));
      }
      allSeedNoiseVx.push(seedNoiseVx);

      // Identify free electrons near the battery just before switch-on
      const trackedElectrons: { idx: number; x0: number; y0: number }[] = [];
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 0) {
          const x = engine.electrons.x[i];
          const y = engine.electrons.y[i];
          if (
            x >= nearBatteryRect.x0 &&
            x <= nearBatteryRect.x1 &&
            y >= nearBatteryRect.y0 &&
            y <= nearBatteryRect.y1
          ) {
            trackedElectrons.push({ idx: i, x0: x, y0: y });
          }
        }
      }

      // Record tOn just before switch-on
      const tOn = engine.time;
      engine.setSource(2, true);

      const postSamples: {
        t: number;
        farVx: number;
        dxs: number[];
        dys: number[];
      }[] = [];

      const pPost = makeProgress(`F2 seed=${seed} post-switch`, totalSteps);
      for (let step = 1; step <= totalSteps; step++) {
        engine.step();
        pPost(step);

        if (step % sampleInterval === 0) {
          const t = engine.time - tOn;
          const farVx = sampleFarVx(engine, farEndWindow);
          const dxs = trackedElectrons.map(
            (tr) => engine.electrons.x[tr.idx] - tr.x0,
          );
          const dys = trackedElectrons.map(
            (tr) => engine.electrons.y[tr.idx] - tr.y0,
          );
          postSamples.push({ t, farVx, dxs, dys });
        }
      }

      // Late-time mean farVx to sign the series so steady drift is positive
      const lateStartIdx = Math.floor(postSamples.length * 0.75);
      const lateMean = mean(
        postSamples.slice(lateStartIdx).map((s) => s.farVx),
      );
      const sign = lateMean < 0 ? -1 : 1;
      const signedFarVx = postSamples.map((s) => s.farVx * sign);

      allSeedSignedVx.push(signedFarVx);
      allSeedPostSamples.push(postSamples);

      particles = engine.electrons.count + engine.nuclei.count;
      cells = scene.width * scene.height;
    }

    // Combine pre-switch noise across seeds sample-by-sample
    const noiseVs: number[] = [];
    for (let i = 0; i < preSwitchSamples; i++) {
      noiseVs.push(mean(seeds.map((_, sIdx) => allSeedNoiseVx[sIdx][i])));
    }
    const noiseSd = sampleSd(movingAverage(noiseVs, 5));

    // Combine post-switch series across seeds sample-by-sample
    const numSamples = allSeedSignedVx[0].length;
    const ts: number[] = [];
    const vs: number[] = [];
    for (let k = 0; k < numSamples; k++) {
      ts.push(allSeedPostSamples[0][k].t);
      vs.push(mean(seeds.map((_, sIdx) => allSeedSignedVx[sIdx][k])));
    }

    const lateStart = Math.floor(vs.length * 0.75);
    const steadyDriftVx = lateStart < vs.length ? mean(vs.slice(lateStart)) : 0;

    const arrivalTime = detectArrival(ts, vs, steadyDriftVx, noiseSd, 5);

    let detected = 0;
    let tFar = runDuration;
    let targetIdx = numSamples - 1;

    if (arrivalTime !== null) {
      detected = 1;
      tFar = arrivalTime;
      targetIdx = ts.indexOf(arrivalTime);
    }

    const allDxs: number[] = [];
    const allDys: number[] = [];
    for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
      allDxs.push(...allSeedPostSamples[sIdx][targetIdx].dxs);
      allDys.push(...allSeedPostSamples[sIdx][targetIdx].dys);
    }
    const nearNetDisplacementAtTFar = netDisplacement(allDxs, allDys);

    const criteria =
      'detected === 1 && nearNetDisplacementAtTFar <= 1.0 site && tFar <= 5*L/c';
    const passed =
      detected === 1 &&
      nearNetDisplacementAtTFar <= 1.0 &&
      tFar <= maxTFar;

    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps =
      warmupSteps + preSwitchSamples * sampleInterval + totalSteps;
    const stepsToPayoff =
      detected === 1 ? (targetIdx + 1) * sampleInterval : totalSteps;

    const measurements: Record<string, number> = {
      tFar,
      detected,
      noiseSd,
      steadyDriftVx,
      nearNetDisplacementAtTFar,
      maxTFar,
      // Compatibility aliases:
      nearDisplacementAtTFar: nearNetDisplacementAtTFar,
      stepFar: stepsToPayoff,
    };

    for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
      const s = seeds[sIdx];
      const sDxs = allSeedPostSamples[sIdx][targetIdx].dxs;
      const sDys = allSeedPostSamples[sIdx][targetIdx].dys;
      measurements[`nearNetDisplacement_s${s}`] = netDisplacement(sDxs, sDys);
      measurements[`noiseSd_s${s}`] = sampleSd(
        movingAverage(allSeedNoiseVx[sIdx], 5),
      );
    }

    return {
      id: 'F2',
      title: 'field-before-flow',
      passed,
      criteria,
      measurements,
      world,
      steps: scenarioSteps * seeds.length,
      particles,
      cells,
      wallSeconds,
      stepsToPayoff,
      notes: [
        `Arrival detected: ${detected === 1 ? 'YES' : 'NO'} (tFar = ${tFar.toFixed(3)}, max: ${maxTFar.toFixed(3)})`,
        `Noise floor SD = ${noiseSd.toFixed(6)}, steady drift vx = ${steadyDriftVx.toFixed(6)}`,
        `Near-battery electron net displacement at t_far = ${nearNetDisplacementAtTFar.toFixed(4)} sites (limit: <= 1.0)`,
      ],
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
