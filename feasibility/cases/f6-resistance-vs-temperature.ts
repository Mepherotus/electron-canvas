/**
 * @module feasibility/cases/f6-resistance-vs-temperature.ts — Feasibility case F6: metal resistance rising with lattice temperature.
 * @scope Owns `f6Case`: battery and loop with a 40x4 test segment at `V = 1`, measured at `T` in `{0.25, 0.5, 1.0}` per lattice scattering mode.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f6 case SHALL pass only WHEN, per mode, `R` strictly increases with `T` over `{0.25, 0.5, 1.0}` and `R(1.0) / R(0.25) >= 1.3`.
 * @see ../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 */

import { Engine } from '../../src/sim/engine.js';
import { voltageBetween } from '../../src/sim/diagnostics.js';
import type { WorldSettings } from '../../src/sim/world.js';
import { createF6Scene } from '../scenes.js';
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

export const f6Case: FeasibilityCase = {
  id: 'F6',
  title: 'resistance-vs-temperature',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const baseWorld = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const modes: ('full' | 'displacementOnly')[] =
      opts.world?.latticeScattering !== undefined
        ? [opts.world.latticeScattering]
        : opts.quick
          ? ['full', 'displacementOnly']
          : ['full', 'displacementOnly'];

    const temperatures = [0.25, 0.5, 1.0];
    const warmupSteps = opts.quick ? 50 : 2000;
    const runSteps = opts.quick ? 200 : 12000;
    const sampleStart = opts.quick ? 100 : 4000;
    const vSampleInterval = opts.quick ? 10 : 100;

    const measurements: Record<string, number> = {};
    const notes: string[] = [];
    let allModesPass = true;
    let totalCells = 0;
    let totalParticles = 0;
    let lastEngine: Engine | undefined;

    for (const mode of modes) {
      const modeKey = mode === 'full' ? 'full' : 'disp';
      const modeR_mean: number[] = [];
      const modeR_sd: number[] = [];
      const modeValid: number[] = [];

      for (const T of temperatures) {
        const world: WorldSettings = {
          ...baseWorld,
          latticeScattering: mode,
          surroundingsTemperature: T,
        };

        const rList: number[] = [];
        const iList: number[] = [];
        const vList: number[] = [];
        const validList: number[] = [];

        for (const seed of seeds) {
          const s = createF6Scene(seed);
          const engine = new Engine(s.scene, world);
          lastEngine = engine;
          const counter = engine.addCrossingCounter(...s.counterLine);

          runWarmup(engine, warmupSteps, `F6 mode=${mode} T=${T} seed=${seed}`);
          engine.setSource(1, true);

          let countAtStart = 0;
          const vSamples: number[] = [];
          const midY = (s.testSegmentRect.y0 + s.testSegmentRect.y1) / 2;

          const progress = makeProgress(`F6 mode=${mode} T=${T} seed=${seed}`, runSteps);
          for (let step = 1; step <= runSteps; step++) {
            if (step === sampleStart) {
              countAtStart = counter.electronCount;
            }
            engine.step();
            if (step >= sampleStart && (step - sampleStart) % vSampleInterval === 0) {
              const v = Math.abs(
                voltageBetween(
                  engine.grid,
                  s.testSegmentRect.x0,
                  midY,
                  s.testSegmentRect.x1,
                  midY,
                  40,
                ),
              );
              vSamples.push(v);
            }
            progress(step);
          }

          const deltaSteps = runSteps - sampleStart;
          const netCrossings = counter.electronCount - countAtStart;
          const current =
            deltaSteps > 0
              ? netCrossings / (deltaSteps * world.dt)
              : 0;

          const vSeg = mean(vSamples);

          let seedValid = 1;
          let R = 0;
          if (netCrossings === 0 || current === 0) {
            seedValid = 0;
            R = 0;
          } else {
            R = vSeg / Math.abs(current);
          }

          rList.push(R);
          iList.push(current);
          vList.push(vSeg);
          validList.push(seedValid);

          totalCells = s.scene.width * s.scene.height;
          totalParticles = engine.electrons.count + engine.nuclei.count;
        }

        const R_mean = mean(rList);
        const R_sd = sampleSd(rList);
        const I_mean = mean(iList);
        const I_sd = sampleSd(iList);
        const V_mean = mean(vList);
        const V_sd = sampleSd(vList);
        const valid = validList.every((v) => v === 1) ? 1 : 0;

        modeR_mean.push(R_mean);
        modeR_sd.push(R_sd);
        modeValid.push(valid);

        const tLabel = T === 0.25 ? '025' : T === 0.5 ? '050' : '100';
        measurements[`R_${modeKey}_${tLabel}_mean`] = R_mean;
        measurements[`R_${modeKey}_${tLabel}_sd`] = R_sd;
        measurements[`I_${modeKey}_${tLabel}_mean`] = I_mean;
        measurements[`I_${modeKey}_${tLabel}_sd`] = I_sd;
        measurements[`V_${modeKey}_${tLabel}_mean`] = V_mean;
        measurements[`V_${modeKey}_${tLabel}_sd`] = V_sd;
        measurements[`valid_${modeKey}_${tLabel}`] = valid;

        // Compatibility aliases
        measurements[`R_${modeKey}_${tLabel}`] = R_mean;
        measurements[`I_${modeKey}_${tLabel}`] = I_mean;
        measurements[`V_${modeKey}_${tLabel}`] = V_mean;

        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i];
          measurements[`R_${modeKey}_${tLabel}_s${s}`] = rList[i];
          measurements[`I_${modeKey}_${tLabel}_s${s}`] = iList[i];
          measurements[`V_${modeKey}_${tLabel}_s${s}`] = vList[i];
        }
      }

      const increasing = modeR_mean[0] < modeR_mean[1] && modeR_mean[1] < modeR_mean[2];
      const ratio = modeR_mean[0] > 0 ? modeR_mean[2] / modeR_mean[0] : 0;
      measurements[`ratio_${modeKey}`] = ratio;

      // Consecutive mean differences exceed combined SD
      const diff1 = modeR_mean[1] - modeR_mean[0];
      const diff2 = modeR_mean[2] - modeR_mean[1];
      const combSd1 = Math.hypot(modeR_sd[0], modeR_sd[1]);
      const combSd2 = Math.hypot(modeR_sd[1], modeR_sd[2]);
      const separated = diff1 > combSd1 && diff2 > combSd2 ? 1 : 0;
      measurements[`separated_${modeKey}`] = separated;

      const allValid = modeValid.every((v) => v === 1);
      const modePass = allValid && increasing && ratio >= 1.3;
      if (!modePass) {
        allModesPass = false;
      }

      notes.push(
        `Mode ${mode}: R(0.25)=${modeR_mean[0].toFixed(3)} (sd=${modeR_sd[0].toFixed(3)}), ` +
          `R(0.5)=${modeR_mean[1].toFixed(3)} (sd=${modeR_sd[1].toFixed(3)}), ` +
          `R(1.0)=${modeR_mean[2].toFixed(3)} (sd=${modeR_sd[2].toFixed(3)}), ` +
          `ratio=${ratio.toFixed(3)} (target: >= 1.3), ` +
          `increasing=${increasing}, valid=${allValid}, separated=${separated}`,
      );
    }

    const criteria =
      'Per mode: valid (non-zero net current) && R strictly increasing with T and R(1.0)/R(0.25) >= 1.3';
    const passed = allModesPass;
    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + runSteps;
    const stepsToPayoff = runSteps;

    return {
      id: 'F6',
      title: 'resistance-vs-temperature',
      passed,
      criteria,
      measurements,
      world: baseWorld,
      steps: modes.length * temperatures.length * (warmupSteps + runSteps) * seeds.length,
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
