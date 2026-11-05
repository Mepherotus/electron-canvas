/**
 * @module feasibility/cases/f5-inductor.ts — Feasibility case F5: inductor current rise and switch-open kick, square spiral versus bifilar hairpin.
 * @scope Owns `f5Case`: a 3-turn square spiral (width 2, spacing 2) and a bifilar hairpin of equal metal length, switch next to the battery, `V = 2`, swept over `c`.
 * @anti-scope Must never import UI, DOM or WebGPU modules; must never loosen its pass criteria or tune world constants to make a case pass (record the measured values instead).
 * @invariants
 * - THE f5 case SHALL pass only WHEN, for some `c` that passes the hard stability gate, `rise_spiral >= 1.5 * rise_hairpin` and `peak_spiral >= max(1.5 * V, 1.5 * peak_hairpin)`, and SHALL report every `c` swept.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 */

import { Engine } from '../../src/sim/engine.js';
import { voltageBetween, lineCurrent } from '../../src/sim/diagnostics.js';
import { checkStability, type WorldSettings } from '../../src/sim/world.js';
import { createF5SpiralScene, createF5HairpinScene } from '../scenes.js';
import type { FeasibilityCase, FeasibilityResult, RunOptions } from '../types.js';
import { resolveWorldSettings } from '../types.js';
import { makeProgress } from '../progress.js';
import { movingAverage, riseTime, mean } from '../analysis.js';

interface InductorSeedResult {
  engine: Engine;
  currentSeries: number[];
  peakKick: number;
  particleCount: number;
}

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

function runInductorSeed(
  scene: ReturnType<typeof createF5SpiralScene>,
  world: WorldSettings,
  warmupSteps: number,
  riseSteps: number,
  kickSteps: number,
  label: string,
): InductorSeedResult {
  const engine = new Engine(scene.scene, world);

  // 1. Warmup with switch open
  engine.setSwitchOpen(true);
  runWarmup(engine, warmupSteps, label);

  // 2. Close switch and turn source on -> observe rise
  engine.setSource(2, true);
  engine.setSwitchOpen(false);

  const currentSeries: number[] = new Array(riseSteps);
  const pRise = makeProgress(`${label} rise`, riseSteps);
  for (let s = 1; s <= riseSteps; s++) {
    engine.step();
    currentSeries[s - 1] = lineCurrent(engine.grid, ...scene.counterLine);
    pRise(s);
  }

  // 3. Open switch -> inductive kick across the switch
  engine.setSwitchOpen(true);
  let maxKick = 0;
  const swX0 = scene.switchRect.x0;
  const swX1 = scene.switchRect.x1;
  const swMidY = (scene.switchRect.y0 + scene.switchRect.y1) / 2;

  const pKick = makeProgress(`${label} kick`, kickSteps);
  for (let s = 1; s <= kickSteps; s++) {
    engine.step();
    pKick(s);
    const v = Math.abs(
      voltageBetween(engine.grid, swX0, swMidY, swX1, swMidY, 20),
    );
    if (v > maxKick) {
      maxKick = v;
    }
  }

  return {
    engine,
    currentSeries,
    peakKick: maxKick,
    particleCount: engine.electrons.count + engine.nuclei.count,
  };
}

function analyzeInductorGeometry(
  seriesList: number[][],
  peakList: number[],
  dt: number,
  riseSteps: number,
) {
  // 1. Average series across seeds step by step
  const avgSeries: number[] = new Array(riseSteps);
  for (let s = 0; s < riseSteps; s++) {
    let sum = 0;
    for (let k = 0; k < seriesList.length; k++) {
      sum += seriesList[k][s];
    }
    avgSeries[s] = sum / seriesList.length;
  }

  // 2. Smooth it with movingAverage(..., 40)
  const smoothed = movingAverage(avgSeries, 40);

  // 3. Set Isteady = mean of the last 25%
  const last25Start = Math.floor(smoothed.length * 0.75);
  const last25 = smoothed.slice(last25Start);
  const Isteady = mean(last25);

  // 4. Compute the rise with riseTime
  const ts = Array.from({ length: riseSteps }, (_, i) => (i + 1) * dt);
  const rt = riseTime(ts, smoothed, Isteady);

  const riseDetected = rt !== null ? 1 : 0;
  const rise = rt !== null ? rt : 0;
  const peak = mean(peakList);

  return {
    avgSeries,
    smoothed,
    Isteady,
    riseDetected,
    rise,
    peak,
  };
}

export const f5Case: FeasibilityCase = {
  id: 'F5',
  title: 'inductor',
  run(opts: RunOptions): FeasibilityResult {
    const t0 = performance.now();
    const baseWorld = resolveWorldSettings(opts.world);
    const seeds = opts.seeds ?? (opts.quick ? [1] : [1, 2, 3]);

    const cValues = opts.quick
      ? [opts.world?.c ?? 10]
      : opts.world?.c !== undefined
        ? [opts.world.c]
        : [10, 6, 4];

    const warmupSteps = opts.quick ? 50 : 1000;
    const riseSteps = opts.quick ? 100 : 2000;
    const kickSteps = opts.quick ? 100 : 2000;

    const measurements: Record<string, number> = {};
    const notes: string[] = [];
    let passAnyC = false;

    let totalParticles = 0;
    let totalCells = 0;
    let totalSimSteps = 0;
    let lastEngine: Engine | undefined;

    for (const cVal of cValues) {
      const cWorld: WorldSettings = {
        ...baseWorld,
        c: cVal,
        dt: opts.world?.dt ?? (0.35 * baseWorld.dx) / cVal,
      };

      const stability = checkStability(cWorld, 1);
      if (!stability.ok) {
        notes.push(`c=${cVal}: Stability check failed: ${stability.violations.join('; ')}`);
        continue;
      }

      const spiralSeriesList: number[][] = [];
      const hairpinSeriesList: number[][] = [];
      const spiralPeakList: number[] = [];
      const hairpinPeakList: number[] = [];

      for (const seed of seeds) {
        // Spiral
        const spiral = createF5SpiralScene(seed);
        const spiralRes = runInductorSeed(
          spiral,
          cWorld,
          warmupSteps,
          riseSteps,
          kickSteps,
          `F5 spiral c=${cVal} seed=${seed}`,
        );
        lastEngine = spiralRes.engine;

        // Hairpin
        const hairpin = createF5HairpinScene(spiral.metalSitesCount, seed + 1000);
        const hairpinRes = runInductorSeed(
          hairpin,
          cWorld,
          warmupSteps,
          riseSteps,
          kickSteps,
          `F5 hairpin c=${cVal} seed=${seed}`,
        );

        spiralSeriesList.push(spiralRes.currentSeries);
        hairpinSeriesList.push(hairpinRes.currentSeries);
        spiralPeakList.push(spiralRes.peakKick);
        hairpinPeakList.push(hairpinRes.peakKick);

        totalParticles = spiralRes.particleCount;
        totalCells = spiral.scene.width * spiral.scene.height;
        totalSimSteps += (warmupSteps + riseSteps + kickSteps) * 2;
      }

      const spiralAnalysis = analyzeInductorGeometry(
        spiralSeriesList,
        spiralPeakList,
        cWorld.dt,
        riseSteps,
      );
      const hairpinAnalysis = analyzeInductorGeometry(
        hairpinSeriesList,
        hairpinPeakList,
        cWorld.dt,
        riseSteps,
      );

      measurements[`rise_spiral_c${cVal}`] = spiralAnalysis.rise;
      measurements[`rise_hairpin_c${cVal}`] = hairpinAnalysis.rise;
      measurements[`riseDetected_spiral_c${cVal}`] = spiralAnalysis.riseDetected;
      measurements[`riseDetected_hairpin_c${cVal}`] = hairpinAnalysis.riseDetected;
      measurements[`Isteady_spiral_c${cVal}`] = spiralAnalysis.Isteady;
      measurements[`Isteady_hairpin_c${cVal}`] = hairpinAnalysis.Isteady;
      measurements[`peak_spiral_c${cVal}`] = spiralAnalysis.peak;
      measurements[`peak_hairpin_c${cVal}`] = hairpinAnalysis.peak;

      const canPass =
        spiralAnalysis.riseDetected === 1 && hairpinAnalysis.riseDetected === 1;
      const riseRatio =
        canPass && hairpinAnalysis.rise > 0
          ? spiralAnalysis.rise / hairpinAnalysis.rise
          : 0;
      const peakTarget = Math.max(1.5 * 2.0, 1.5 * hairpinAnalysis.peak);
      const passesAtThisC =
        canPass && riseRatio >= 1.5 && spiralAnalysis.peak >= peakTarget;

      if (passesAtThisC) {
        passAnyC = true;
      }

      notes.push(
        `c=${cVal}: rise_spiral=${spiralAnalysis.rise.toFixed(3)} (detected=${spiralAnalysis.riseDetected}), ` +
          `rise_hairpin=${hairpinAnalysis.rise.toFixed(3)} (detected=${hairpinAnalysis.riseDetected}); ` +
          `Isteady_spiral=${spiralAnalysis.Isteady.toFixed(4)}, Isteady_hairpin=${hairpinAnalysis.Isteady.toFixed(4)}; ` +
          `peak_spiral=${spiralAnalysis.peak.toFixed(3)}, peak_hairpin=${hairpinAnalysis.peak.toFixed(3)} (target>=${peakTarget.toFixed(3)})`,
      );
    }

    // Baseline measurements
    measurements.rise_spiral = measurements[`rise_spiral_c${cValues[0]}`] ?? 0;
    measurements.rise_hairpin = measurements[`rise_hairpin_c${cValues[0]}`] ?? 0;
    measurements.riseDetected_spiral = measurements[`riseDetected_spiral_c${cValues[0]}`] ?? 0;
    measurements.riseDetected_hairpin = measurements[`riseDetected_hairpin_c${cValues[0]}`] ?? 0;
    measurements.Isteady_spiral = measurements[`Isteady_spiral_c${cValues[0]}`] ?? 0;
    measurements.Isteady_hairpin = measurements[`Isteady_hairpin_c${cValues[0]}`] ?? 0;
    measurements.peak_spiral = measurements[`peak_spiral_c${cValues[0]}`] ?? 0;
    measurements.peak_hairpin = measurements[`peak_hairpin_c${cValues[0]}`] ?? 0;

    const criteria =
      'For some c: rise detected for both && rise_spiral >= 1.5*rise_hairpin && peak_spiral >= max(1.5*V, 1.5*peak_hairpin)';
    const passed = passAnyC;
    const wallSeconds = (performance.now() - t0) / 1000;
    const scenarioSteps = warmupSteps + riseSteps + kickSteps;
    const stepsToPayoff = riseSteps + kickSteps;

    return {
      id: 'F5',
      title: 'inductor',
      passed,
      criteria,
      measurements,
      world: baseWorld,
      steps: totalSimSteps,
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
