/**
 * @module feasibility/cases/f4-capacitor.ts — Feasibility case F4: parallel-plate capacitor charging with a vacuum gap versus an insulator gap.
 * @scope Owns `f4Case`: plates 20 long and 2 thick with a 3-site gap at `V = 2`, measuring plate charge `Q(t)` and charging current.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f4 case SHALL pass only WHEN `Q` saturates (last-10% slope below `0.1 *` peak slope), the end current is below 20% of the peak, and `Q_ins / Q_vac >= 1.3`.
 */

import { Engine } from '../../src/sim/engine.js';
import { regionCharge } from '../../src/sim/diagnostics.js';
import type { WorldSettings } from '../../src/sim/world.js';
import { createF4Scene } from '../scenes.js';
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

function runCapacitor(
  hasDielectric: boolean,
  world: WorldSettings,
  warmupSteps: number,
  totalSteps: number,
  seed: number,
) {
  const s = createF4Scene(hasDielectric, seed);
  const engine = new Engine(s.scene, world);
  const counter = engine.addCrossingCounter(...s.counterLine);
  const label = `F4 ${hasDielectric ? 'ins' : 'vac'} seed=${seed}`;

  runWarmup(engine, warmupSteps, label);
  engine.setSource(2, true);

  const sampleInterval = 10;
  const history: { step: number; time: number; Q: number; I: number }[] = [];
  let lastCounter = 0;

  const progress = makeProgress(label, totalSteps);
  for (let step = 1; step <= totalSteps; step++) {
    engine.step();
    progress(step);

    if (step % sampleInterval === 0) {
      const q = regionCharge(engine, s.plusPlateRect);
      const deltaCrossings = counter.electronCount - lastCounter;
      const current = deltaCrossings / (sampleInterval * world.dt);
      lastCounter = counter.electronCount;

      history.push({
        step,
        time: engine.time,
        Q: q,
        I: current,
      });
    }
  }

  // Find peak slope of Q
  let peakSlope = 0;
  for (let i = 1; i < history.length; i++) {
    const dQ = history[i].Q - history[i - 1].Q;
    const dt = history[i].time - history[i - 1].time;
    const slope = Math.abs(dQ / dt);
    if (slope > peakSlope) {
      peakSlope = slope;
    }
  }

  // Slope over last 10%
  const last10Idx = Math.max(0, Math.floor(history.length * 0.9));
  const lateHistory = history.slice(last10Idx);
  const q0 = history[last10Idx].Q;
  const q1 = history[history.length - 1].Q;
  const dtLate = history[history.length - 1].time - history[last10Idx].time;
  const last10Slope = dtLate > 0 ? Math.abs((q1 - q0) / dtLate) : 0;

  // Peak and end currents
  let peakCurrent = 0;
  for (const h of history) {
    if (Math.abs(h.I) > peakCurrent) {
      peakCurrent = Math.abs(h.I);
    }
  }

  const endCurrent =
    lateHistory.length > 0
      ? lateHistory.reduce((acc, h) => acc + Math.abs(h.I), 0) /
        lateHistory.length
      : 0;

  const finalQ = history.length > 0 ? history[history.length - 1].Q : 0;

  return {
    engine,
    scene: s.scene,
    finalQ,
    peakSlope,
    last10Slope,
    peakCurrent,
    endCurrent,
  };
}

export const f4Case: FeasibilityCase = {
  id: 'F4',
  title: 'capacitor',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const world = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const warmupSteps = opts.quick ? 100 : 4000;
    const totalSteps = opts.quick ? 200 : 4000;

    const qVac_list: number[] = [];
    const qIns_list: number[] = [];
    const vac_peakCurrent_list: number[] = [];
    const vac_endCurrent_list: number[] = [];
    const vac_peakSlope_list: number[] = [];
    const vac_last10Slope_list: number[] = [];
    const ins_peakCurrent_list: number[] = [];
    const ins_endCurrent_list: number[] = [];
    const ins_peakSlope_list: number[] = [];
    const ins_last10Slope_list: number[] = [];

    let lastEngine: Engine | undefined;
    let particles = 0;
    let cells = 0;

    for (const seed of seeds) {
      // 1. Vacuum capacitor
      const vac = runCapacitor(false, world, warmupSteps, totalSteps, seed);
      // 2. Insulator dielectric capacitor
      const ins = runCapacitor(true, world, warmupSteps, totalSteps, seed + 1000);
      lastEngine = ins.engine;

      qVac_list.push(Math.abs(vac.finalQ));
      qIns_list.push(Math.abs(ins.finalQ));
      vac_peakCurrent_list.push(vac.peakCurrent);
      vac_endCurrent_list.push(vac.endCurrent);
      vac_peakSlope_list.push(vac.peakSlope);
      vac_last10Slope_list.push(vac.last10Slope);
      ins_peakCurrent_list.push(ins.peakCurrent);
      ins_endCurrent_list.push(ins.endCurrent);
      ins_peakSlope_list.push(ins.peakSlope);
      ins_last10Slope_list.push(ins.last10Slope);

      particles = ins.engine.electrons.count + ins.engine.nuclei.count;
      cells = ins.scene.width * ins.scene.height;
    }

    const Q_vac_mean = mean(qVac_list);
    const Q_vac_sd = sampleSd(qVac_list);
    const Q_ins_mean = mean(qIns_list);
    const Q_ins_sd = sampleSd(qIns_list);
    const dielectricRatio = Q_vac_mean > 0 ? Q_ins_mean / Q_vac_mean : 0;

    const vac_peakCurrent_mean = mean(vac_peakCurrent_list);
    const vac_peakCurrent_sd = sampleSd(vac_peakCurrent_list);
    const vac_endCurrent_mean = mean(vac_endCurrent_list);
    const vac_endCurrent_sd = sampleSd(vac_endCurrent_list);
    const vac_peakSlope_mean = mean(vac_peakSlope_list);
    const vac_peakSlope_sd = sampleSd(vac_peakSlope_list);
    const vac_last10Slope_mean = mean(vac_last10Slope_list);
    const vac_last10Slope_sd = sampleSd(vac_last10Slope_list);

    const ins_peakCurrent_mean = mean(ins_peakCurrent_list);
    const ins_peakCurrent_sd = sampleSd(ins_peakCurrent_list);
    const ins_endCurrent_mean = mean(ins_endCurrent_list);
    const ins_endCurrent_sd = sampleSd(ins_endCurrent_list);
    const ins_peakSlope_mean = mean(ins_peakSlope_list);
    const ins_peakSlope_sd = sampleSd(ins_peakSlope_list);
    const ins_last10Slope_mean = mean(ins_last10Slope_list);
    const ins_last10Slope_sd = sampleSd(ins_last10Slope_list);

    const vacSaturates =
      vac_last10Slope_mean < 0.1 * vac_peakSlope_mean &&
      vac_endCurrent_mean < 0.2 * vac_peakCurrent_mean;
    const insSaturates =
      ins_last10Slope_mean < 0.1 * ins_peakSlope_mean &&
      ins_endCurrent_mean < 0.2 * ins_peakCurrent_mean;

    const criteria =
      'last-10% slope < 0.1*peak slope && end current < 0.2*peak current && Q_ins/Q_vac >= 1.3';
    const passed =
      vacSaturates && insSaturates && dielectricRatio >= 1.3;

    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + totalSteps;
    const stepsToPayoff = totalSteps;

    const measurements: Record<string, number> = {
      Q_vac_mean,
      Q_vac_sd,
      Q_ins_mean,
      Q_ins_sd,
      dielectricRatio,
      vac_peakCurrent_mean,
      vac_peakCurrent_sd,
      vac_endCurrent_mean,
      vac_endCurrent_sd,
      vac_peakSlope_mean,
      vac_peakSlope_sd,
      vac_last10Slope_mean,
      vac_last10Slope_sd,
      ins_peakCurrent_mean,
      ins_peakCurrent_sd,
      ins_endCurrent_mean,
      ins_endCurrent_sd,
      ins_peakSlope_mean,
      ins_peakSlope_sd,
      ins_last10Slope_mean,
      ins_last10Slope_sd,

      // Compatibility aliases
      Q_vac: Q_vac_mean,
      Q_ins: Q_ins_mean,
      vac_peakCurrent: vac_peakCurrent_mean,
      vac_endCurrent: vac_endCurrent_mean,
      vac_peakSlope: vac_peakSlope_mean,
      vac_last10Slope: vac_last10Slope_mean,
      ins_peakCurrent: ins_peakCurrent_mean,
      ins_endCurrent: ins_endCurrent_mean,
      ins_peakSlope: ins_peakSlope_mean,
      ins_last10Slope: ins_last10Slope_mean,
    };

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      measurements[`Q_vac_s${s}`] = qVac_list[i];
      measurements[`Q_ins_s${s}`] = qIns_list[i];
      measurements[`vac_peakCurrent_s${s}`] = vac_peakCurrent_list[i];
      measurements[`vac_endCurrent_s${s}`] = vac_endCurrent_list[i];
      measurements[`vac_peakSlope_s${s}`] = vac_peakSlope_list[i];
      measurements[`vac_last10Slope_s${s}`] = vac_last10Slope_list[i];
      measurements[`ins_peakCurrent_s${s}`] = ins_peakCurrent_list[i];
      measurements[`ins_endCurrent_s${s}`] = ins_endCurrent_list[i];
      measurements[`ins_peakSlope_s${s}`] = ins_peakSlope_list[i];
      measurements[`ins_last10Slope_s${s}`] = ins_last10Slope_list[i];
    }

    return {
      id: 'F4',
      title: 'capacitor',
      passed,
      criteria,
      measurements,
      world,
      steps: (warmupSteps + totalSteps) * 2 * seeds.length,
      particles,
      cells,
      wallSeconds,
      stepsToPayoff,
      notes: [
        `Capacitor stored charge Q_vac = ${Q_vac_mean.toFixed(2)}, Q_ins = ${Q_ins_mean.toFixed(2)}`,
        `Dielectric enhancement Q_ins/Q_vac = ${dielectricRatio.toFixed(3)} (target: >= 1.3)`,
        `Vacuum saturation: slope ratio = ${(vac_last10Slope_mean / (vac_peakSlope_mean || 1)).toFixed(3)} (target: < 0.1)`,
        `Dielectric saturation: slope ratio = ${(ins_last10Slope_mean / (ins_peakSlope_mean || 1)).toFixed(3)} (target: < 0.1)`,
      ],
      quick: opts.quick,
      seeds,
      scenarioSteps,
      stability: lastEngine!.stability,
    };
  },
};
