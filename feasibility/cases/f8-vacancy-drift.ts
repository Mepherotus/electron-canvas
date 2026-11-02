/**
 * @module feasibility/cases/f8-vacancy-drift.ts — Feasibility case F8: acceptor vacancies (holes) drift with an applied field while electrons drift against it.
 * @scope Owns `f8Case`: a 60x10 silicon strip with 4 acceptors in a 66x16 scene, external field `setExternalField(+-0.05, 0)` at `T = 0.5`, paired `+E`, `-E` and `E = 0` runs with identical seeds and warm-up.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f8 case SHALL pass only WHEN vacancy displacement along `+E` is at least 3 sites for `+E` and at most -3 sites for `-E`.
 * - THE f8 case SHALL track holes as vacant bond slots, never as particles.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 */

import { Engine } from '../../src/sim/engine.js';
import { vacancySlots, slotAnchor } from '../../src/sim/bonds.js';
import type { WorldSettings } from '../../src/sim/world.js';
import { createF8Scene } from '../scenes.js';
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

function computeVacancyCentroidX(engine: Engine): number {
  const vacancies = vacancySlots(engine.bonds);
  if (vacancies.length === 0) {
    return 33;
  }
  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  let sumX = 0;
  for (const slot of vacancies) {
    slotAnchor(engine.bonds, engine.nuclei, slot, anc);
    sumX += anc.x;
  }
  return sumX / vacancies.length;
}

export const f8Case: FeasibilityCase = {
  id: 'F8',
  title: 'vacancy-drift',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const baseWorld = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const T = opts.world?.surroundingsTemperature ?? 0.5;
    const world: WorldSettings = {
      ...baseWorld,
      surroundingsTemperature: T,
    };

    const warmupSteps = opts.quick ? 50 : 4000;
    const runSteps = opts.quick ? 200 : 40000;

    const dispPlus_list: number[] = [];
    const dispMinus_list: number[] = [];
    const dispZero_list: number[] = [];

    let particles = 0;
    let cells = 0;
    let lastEngine: Engine | undefined;

    for (const seed of seeds) {
      // 1. Positive field +E = +0.05
      const sPlus = createF8Scene(seed);
      const ePlus = new Engine(sPlus.scene, world);
      lastEngine = ePlus;
      runWarmup(ePlus, warmupSteps, `F8 +E seed=${seed}`);
      const x0Plus = computeVacancyCentroidX(ePlus);
      ePlus.setExternalField(0.05, 0);

      const pPlus = makeProgress(`F8 +E seed=${seed}`, runSteps, () => {
        const xCur = computeVacancyCentroidX(ePlus);
        return `centroid X: ${xCur.toFixed(2)}`;
      });
      for (let s = 0; s < runSteps; s++) {
        ePlus.step();
        pPlus(s + 1);
      }
      const xEndPlus = computeVacancyCentroidX(ePlus);
      dispPlus_list.push(xEndPlus - x0Plus);

      // 2. Negative field -E = -0.05 (paired with same seed)
      const sMinus = createF8Scene(seed);
      const eMinus = new Engine(sMinus.scene, world);
      runWarmup(eMinus, warmupSteps, `F8 -E seed=${seed}`);
      const x0Minus = computeVacancyCentroidX(eMinus);
      eMinus.setExternalField(-0.05, 0);

      const pMinus = makeProgress(`F8 -E seed=${seed}`, runSteps, () => {
        const xCur = computeVacancyCentroidX(eMinus);
        return `centroid X: ${xCur.toFixed(2)}`;
      });
      for (let s = 0; s < runSteps; s++) {
        eMinus.step();
        pMinus(s + 1);
      }
      const xEndMinus = computeVacancyCentroidX(eMinus);
      dispMinus_list.push(xEndMinus - x0Minus);

      // 3. Zero field control E = 0 (paired with same seed)
      const sZero = createF8Scene(seed);
      const eZero = new Engine(sZero.scene, world);
      runWarmup(eZero, warmupSteps, `F8 zeroE seed=${seed}`);
      const x0Zero = computeVacancyCentroidX(eZero);
      eZero.setExternalField(0, 0);

      const pZero = makeProgress(`F8 zeroE seed=${seed}`, runSteps, () => {
        const xCur = computeVacancyCentroidX(eZero);
        return `centroid X: ${xCur.toFixed(2)}`;
      });
      for (let s = 0; s < runSteps; s++) {
        eZero.step();
        pZero(s + 1);
      }
      const xEndZero = computeVacancyCentroidX(eZero);
      dispZero_list.push(xEndZero - x0Zero);

      particles = ePlus.electrons.count + ePlus.nuclei.count;
      cells = sPlus.scene.width * sPlus.scene.height;
    }

    const disp_plusE_mean = mean(dispPlus_list);
    const disp_plusE_sd = sampleSd(dispPlus_list);
    const disp_minusE_mean = mean(dispMinus_list);
    const disp_minusE_sd = sampleSd(dispMinus_list);
    const disp_zeroE_mean = mean(dispZero_list);
    const disp_zeroE_sd = sampleSd(dispZero_list);

    const zeroNoise = Math.max(disp_zeroE_sd, Math.abs(disp_zeroE_mean));
    const significant =
      Math.abs(disp_plusE_mean) > 2 * zeroNoise &&
      Math.abs(disp_minusE_mean) > 2 * zeroNoise
        ? 1
        : 0;

    const criteria =
      'Displacement along +E >= 3 sites for +E and <= -3 sites for -E (vacancies drift with the field, electrons against it)';
    const passed = disp_plusE_mean >= 3.0 && disp_minusE_mean <= -3.0;

    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + runSteps;
    const stepsToPayoff = runSteps;

    return {
      id: 'F8',
      title: 'vacancy-drift',
      passed,
      criteria,
      measurements: {
        disp_plusE_mean,
        disp_plusE_sd,
        disp_minusE_mean,
        disp_minusE_sd,
        disp_zeroE_mean,
        disp_zeroE_sd,
        significant,
      },
      world,
      steps: scenarioSteps * 3 * seeds.length,
      particles,
      cells,
      wallSeconds,
      stepsToPayoff,
      notes: [
        `Under +E field: displacement = ${disp_plusE_mean.toFixed(2)} ± ${disp_plusE_sd.toFixed(2)} sites (target >= +3.0)`,
        `Under -E field: displacement = ${disp_minusE_mean.toFixed(2)} ± ${disp_minusE_sd.toFixed(2)} sites (target <= -3.0)`,
        `Under zero-E field: displacement = ${disp_zeroE_mean.toFixed(2)} ± ${disp_zeroE_sd.toFixed(2)} sites`,
        `Signal significance vs zero-field: ${significant === 1 ? 'significant (|disp| > 2*noise)' : 'not significant'}`,
      ],
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
