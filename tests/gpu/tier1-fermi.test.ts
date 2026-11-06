/**
 * @module tests/gpu/tier1-fermi.test.ts — ADR-0021 Tier 1 Decision 7 analytical and same-seed ensemble GPU verification for Fermi degeneracy pressure (`F = -K n grad n`).
 * @scope Verifies `SimParams.fermiPressure` binary packing, `WGSL_PUSH` binding 7 declaration, exact affine Sobel gradient force (`R1`–`R4`), `O(dx^2)` Gaussian density convergence, and 3-seed same-seed ensemble beam spreading (`sigma_y^2(K > 0) > sigma_y^2(K = 0)`).
 * @anti-scope Must never import `Engine`, lesson presets, or CPU Fermi helpers; must never pin `MAX_FERMI_FORCE` (owned by `PHYS-0C`).
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { packSimParams, unpackSimParams, type SimParamsValues } from '../../src/webgpu/layout.js';
import { WGSL_PUSH } from '../../src/webgpu/stages/push.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function frac(v: number): number {
  return v - Math.floor(v);
}

describe('Tier 1: Fermi Degeneracy Pressure Oracles', () => {
  it('packSimParams and unpackSimParams round-trip fermiPressure at offset 140', () => {
    const params: SimParamsValues = {
      sceneW: 10,
      sceneH: 10,
      nx: 10,
      ny: 10,
      electronCount: 5,
      nucleusCount: 5,
      spotCount: 0,
      seed: 42,
      dx: 0.5,
      dt: 0.05,
      c: 5,
      eps0: 1,
      electronMass: 1,
      nucleusSpring: 10,
      coreRepulsion: 1,
      coreRadius: 0.4,
      latticeMode: 0,
      boundary: 0,
      sourceOn: 0,
      switchOpen: 0,
      surroundingsT: 0.25,
      heatExchangeRate: 0.1,
      sourceVoltage: 10,
      pumpRate: 0,
      externalEx: 0,
      externalEy: 0,
      captureRadius: 0,
      counterCount: 0,
      minusCentroid: [0, 0],
      plusCentroid: [0, 0],
      minusSiteCount: 0,
      plusSiteCount: 0,
      fermiPressure: 0.45,
    };
    const packed = packSimParams(params);
    const unpacked = unpackSimParams(packed);
    expect(unpacked.fermiPressure).toBeCloseTo(0.45, 5);
  });

  it('WGSL push shader declares rho buffer at binding 7 and evaluates Fermi pressure', () => {
    expect(WGSL_PUSH).toContain('@group(1) @binding(7) var<storage, read> rho: array<f32>;');
    expect(WGSL_PUSH).toContain('params.fermiPressure');
  });

  it('evaluates F = -K n grad n exactly on affine density and converges as O(dx^2) on smooth Gaussian density', async () => {
    await withValidationScope(device, async () => {
      const K = 0.4;
      const dt = 0.01;
      const numElectrons = 32;

      // 1. Affine n(x, y) = 1.2 + 0.02 x + 0.01 y (kills R1, R2, R3, R4)
      const affineState = buildSimState(vacuumBox(16, 16), {
        fermiPressure: K,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        dt,
        c: 5,
      });
      affineState.grid.ex.fill(0);
      affineState.grid.ey.fill(0);
      affineState.grid.bz.fill(0);

      const { nx, ny, dx } = affineState.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        const y = j * dx;
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          const nVal = 1.2 + 0.02 * x + 0.01 * y;
          affineState.grid.rho[j * stride + i] = -nVal;
        }
      }

      for (let k = 1; k <= numElectrons; k++) {
        const x = 3 + 10 * frac(k * 0.618034);
        const y = 3 + 10 * frac(k * 0.754877);
        affineState.electrons.add(x, y, 0, 0);
      }

      const affineGpu = await WebGPUEngine.create(device, affineState);
      try {
        affineGpu.runStages(['push']);
        const snap = await affineGpu.readSnapshot();

        let maxAffineErr = 0;
        const forceNorms = new Float32Array(numElectrons);
        for (let idx = 0; idx < numElectrons; idx++) {
          const x = affineState.electrons.x[idx];
          const y = affineState.electrons.y[idx];
          const nVal = 1.2 + 0.02 * x + 0.01 * y;
          const exactFx = -K * nVal * 0.02;
          const exactFy = -K * nVal * 0.01;
          const gpuFx = snap.electrons.vx[idx] / dt;
          const gpuFy = snap.electrons.vy[idx] / dt;
          forceNorms[idx] = Math.hypot(exactFx, exactFy);
          const err = Math.hypot(gpuFx - exactFx, gpuFy - exactFy);
          if (err > maxAffineErr) maxAffineErr = err;
        }
        expectPositiveNorm('affine |F_exact|', forceNorms);
        expect(maxAffineErr).toBeLessThan(1e-6);
      } finally {
        affineGpu.destroy();
      }

      // 2. Smooth Gaussian n(x, y) = 0.8 + 0.5 exp(-((x - 8)^2 + (y - 8)^2) / 8) at dx = 0.5 and dx = 0.25
      async function measureGaussianError(gridDx: number): Promise<{ maxErr: number; maxNorm: number }> {
        const state = buildSimState(vacuumBox(16, 16), {
          dx: gridDx,
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
          dt,
          c: 5,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);

        const gNx = state.grid.nx;
        const gNy = state.grid.ny;
        const gStride = gNx + 1;
        for (let j = 0; j <= gNy; j++) {
          const y = j * gridDx;
          for (let i = 0; i <= gNx; i++) {
            const x = i * gridDx;
            const r2 = (x - 8) ** 2 + (y - 8) ** 2;
            state.grid.rho[j * gStride + i] = -(0.8 + 0.5 * Math.exp(-r2 / 8));
          }
        }

        for (let k = 1; k <= numElectrons; k++) {
          const x = 3 + 10 * frac(k * 0.618034);
          const y = 3 + 10 * frac(k * 0.754877);
          state.electrons.add(x, y, 0, 0);
        }

        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.runStages(['push']);
          const snap = await gpu.readSnapshot();
          let maxErr = 0;
          let maxNorm = 0;
          for (let idx = 0; idx < numElectrons; idx++) {
            const x = state.electrons.x[idx];
            const y = state.electrons.y[idx];
            const r2 = (x - 8) ** 2 + (y - 8) ** 2;
            const g = 0.5 * Math.exp(-r2 / 8);
            const nVal = 0.8 + g;
            const dnDx = -0.25 * (x - 8) * g;
            const dnDy = -0.25 * (y - 8) * g;
            const exactFx = -K * nVal * dnDx;
            const exactFy = -K * nVal * dnDy;
            const norm = Math.hypot(exactFx, exactFy);
            if (norm > maxNorm) maxNorm = norm;
            const gpuFx = snap.electrons.vx[idx] / dt;
            const gpuFy = snap.electrons.vy[idx] / dt;
            const err = Math.hypot(gpuFx - exactFx, gpuFy - exactFy);
            if (err > maxErr) maxErr = err;
          }
          return { maxErr, maxNorm };
        } finally {
          gpu.destroy();
        }
      }

      const coarse = await measureGaussianError(0.5);
      const fine = await measureGaussianError(0.25);
      expectPositiveNorm('Gaussian |F_exact|', coarse.maxNorm);
      expect(coarse.maxErr).toBeLessThan(0.1 * coarse.maxNorm);
      expect(coarse.maxErr / fine.maxErr).toBeGreaterThan(3.0);
    });
  });

  it('expands same-seed electron beam cross-sectional variance when fermiPressure > 0 across 3 seeds', async () => {
    await withValidationScope(device, async () => {
      async function measureVarianceY(seed: number, K: number): Promise<number> {
        const state = buildSimState(vacuumBox(48, 24, 'conducting', seed), {
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
          c: 5,
          dt: 0.025,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);

        for (let i = 0; i < 400; i++) {
          const x = 10 + 8 * state.rng.next();
          const y = 12 + 3 * (state.rng.next() - 0.5);
          state.electrons.add(x, y, 0.5, 0);
        }

        const gpu = await WebGPUEngine.create(device, state);
        try {
          gpu.runStages(['deposit']);
          gpu.step(400);
          const snap = await gpu.readSnapshot();
          const n = snap.electrons.y.length;
          let sumY = 0;
          for (let i = 0; i < n; i++) {
            sumY += snap.electrons.y[i];
          }
          const meanY = sumY / n;
          let sumY2 = 0;
          for (let i = 0; i < n; i++) {
            const dy = snap.electrons.y[i] - meanY;
            sumY2 += dy * dy;
          }
          return sumY2 / n;
        } finally {
          gpu.destroy();
        }
      }

      for (const seed of [1, 2, 3]) {
        const var0 = await measureVarianceY(seed, 0.0);
        const varK = await measureVarianceY(seed, 0.6);
        expectPositiveNorm(`seed ${seed} var0`, var0);
        expect(varK).toBeGreaterThan(var0);
      }
    });
  });
});
