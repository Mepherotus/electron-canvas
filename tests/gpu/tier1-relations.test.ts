/**
 * @module tests/gpu/tier1-relations.test.ts — ADR-0021 Tier 1 relational GPU physics verification (`F1` current scaling and `F2` signal arrival before charge drift) on `uniformStrip`.
 * @scope Verifies isothermal bath-coupled (`heatExchangeRate: 0.5`, 3000-step window) `F1` voltage scaling (`I(4 V) / I(2 V)` in `[1.6, 2.4]`) and `F1` width scaling (`I(H=6) / I(H=3)` in `[1.6, 2.4]`), and 3-seed `F2` signal arrival before charge drift (`tFar <= 5 L / c` over an 80-snapshot $t = 10.0$ scan after 200 warmup + 60 baseline snapshots, with collective net near-contact charge drift `|mean(x - x0)| <= 1` site at `tFar` and positive 400-step forward drift) with zero stored golden reference numbers.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU `feasibility/` runners; must never store coupled simulation output snapshots.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY relational assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { uniformStrip, uniformStripCounter } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { CANONICAL_LESSON_WORLD } from '../../src/sim/world.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

async function measureStripCurrent(L: number, H: number, V: number, seed = 1): Promise<number> {
  const scene = uniformStrip(L, H, V, seed);
  const state = buildSimState(scene, { ...CANONICAL_LESSON_WORLD, heatExchangeRate: 0.5 });
  state.crossingCounters.push(uniformStripCounter(L, H));

  const gpu = await WebGPUEngine.create(device, state);
  try {
    gpu.step(500);
    const snap0 = await gpu.readSnapshot();
    const c0 = snap0.counters[0];

    gpu.step(3000);
    const snap1 = await gpu.readSnapshot();
    const c1 = snap1.counters[0];

    return Math.abs(c1 - c0) / 3000;
  } finally {
    gpu.destroy();
  }
}

function meanFarVx(bound: Uint32Array, x: Float32Array, vx: Float32Array): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < bound.length; i++) {
    if (bound[i] === 0 && x[i] >= 36 && x[i] < 46) {
      sum += vx[i];
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

describe('Tier 1 Relational Oracles on uniformStrip (F1, F2)', () => {
  it(
    'F1 isothermal bath-coupled voltage scaling: doubling strip voltage (4 V vs 2 V at H = 3, heatExchangeRate = 0.5) scales steady current by [1.6, 2.4]',
    async () => {
      await withValidationScope(device, async () => {
        const i2V = await measureStripCurrent(20, 3, 2, 1);
        const i4V = await measureStripCurrent(20, 3, 4, 1);

        expectPositiveNorm('I(2 V)', i2V);
        expectPositiveNorm('I(4 V)', i4V);

        const ratio = i4V / i2V;
        expect(ratio).toBeGreaterThanOrEqual(1.6);
        expect(ratio).toBeLessThanOrEqual(2.4);
      });
    },
    240_000,
  );

  it(
    'F1 isothermal bath-coupled width scaling: doubling strip width (H = 6 vs H = 3 at 2 V, heatExchangeRate = 0.5) scales steady current by [1.6, 2.4]',
    async () => {
      await withValidationScope(device, async () => {
        const iH3 = await measureStripCurrent(20, 3, 2, 1);
        const iH6 = await measureStripCurrent(20, 6, 2, 1);

        expectPositiveNorm('I(H = 3)', iH3);
        expectPositiveNorm('I(H = 6)', iH6);

        const ratio = iH6 / iH3;
        expect(ratio).toBeGreaterThanOrEqual(1.6);
        expect(ratio).toBeLessThanOrEqual(2.4);
      });
    },
    240_000,
  );

  it(
    'F2 signal arrival before charge drift: far-window drift velocity exceeds 5 SD before near-contact electrons drift 1 site across 3 seeds',
    async () => {
      await withValidationScope(device, async () => {
        const L = 40;
        const H = 8;
        const V = 8;

        for (const seed of [1, 2, 3]) {
          const scene = uniformStrip(L, H, V, seed);
          scene.source = { voltage: V, on: false };
          const state = buildSimState(scene, CANONICAL_LESSON_WORLD);
          const dt = state.world.dt;
          const maxTFar = (5 * L) / state.world.c;

          const gpu = await WebGPUEngine.create(device, state);
          try {
            gpu.step(200);
            let lastPreSnap = await gpu.readSnapshot();

            const preSamples: number[] = [];
            for (let s = 0; s < 60; s++) {
              gpu.step(5);
              lastPreSnap = await gpu.readSnapshot();
              preSamples.push(
                meanFarVx(
                  lastPreSnap.electrons.bound,
                  lastPreSnap.electrons.x,
                  lastPreSnap.electrons.vx,
                ),
              );
            }

            let noiseMean = 0;
            for (const v of preSamples) noiseMean += v;
            noiseMean /= preSamples.length;

            let noiseVar = 0;
            for (const v of preSamples) noiseVar += (v - noiseMean) ** 2;
            const noiseSd = Math.sqrt(noiseVar / (preSamples.length - 1));
            expectPositiveNorm(`F2 pre-switch noiseSd (seed=${seed})`, noiseSd);

            const nearIndices: number[] = [];
            for (let i = 0; i < lastPreSnap.electrons.bound.length; i++) {
              if (
                lastPreSnap.electrons.bound[i] === 0 &&
                lastPreSnap.electrons.x[i] >= 6 &&
                lastPreSnap.electrons.x[i] < 14
              ) {
                nearIndices.push(i);
              }
            }
            expect(nearIndices.length).toBeGreaterThan(0);

            const nearX0 = nearIndices.map((idx) => lastPreSnap.electrons.x[idx]);

            gpu.setSource(V, true);

            const threshold = noiseMean + 5 * noiseSd;
            let tFar: number | null = null;
            let dispAtTFar = Number.POSITIVE_INFINITY;
            let endMeanDrift = 0;
            let peakFarVx = 0;

            for (let s = 1; s <= 80; s++) {
              gpu.step(5);
              const snap = await gpu.readSnapshot();
              const farVx = meanFarVx(snap.electrons.bound, snap.electrons.x, snap.electrons.vx);
              if (Math.abs(farVx) > peakFarVx) peakFarVx = Math.abs(farVx);

              if (tFar === null && farVx > threshold) {
                tFar = s * 5 * dt;
                let sumSignedDisp = 0;
                for (let k = 0; k < nearIndices.length; k++) {
                  sumSignedDisp += snap.electrons.x[nearIndices[k]] - nearX0[k];
                }
                dispAtTFar = Math.abs(sumSignedDisp / nearIndices.length);
              }

              if (s === 80) {
                let sumEndDisp = 0;
                for (let k = 0; k < nearIndices.length; k++) {
                  sumEndDisp += snap.electrons.x[nearIndices[k]] - nearX0[k];
                }
                endMeanDrift = sumEndDisp / nearIndices.length;
              }
            }

            expectPositiveNorm(`F2 peak farVx (seed=${seed})`, peakFarVx);
            expectPositiveNorm(`F2 400-step near-contact net drift (seed=${seed})`, endMeanDrift);
            expect(endMeanDrift).toBeGreaterThan(0);
            expect(tFar).not.toBeNull();
            expect(tFar!).toBeLessThanOrEqual(maxTFar);
            expect(dispAtTFar).toBeLessThanOrEqual(1.0);
          } finally {
            gpu.destroy();
          }
        }
      });
    },
    240_000,
  );
});
