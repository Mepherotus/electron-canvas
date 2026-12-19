/**
 * @module tests/gpu/tier1-probes.test.ts — ADR-0021 Tier 1 Rank 2 analytical GPU verification for `reduceDiagnostics` voltmeter probes (`C1`–`C3`, `G1`, `G2`, `B1a`, `B1b`, `B2`).
 * @scope Verifies closed-switch equipotential contact reads (`C1`), off-node bilinear potential differences on affine (`C2`/`G1`) and separable quadratic (`C3`/`G2`) fields, no-electrode line-integral fallback (`B1a`), source-off contact potential branching (`B1b`), open-switch sawtooth quadrature (`B2`), and Option A1 closed-switch DC vs active-AC vs zero-amplitude-AC voltmeter gauge branching including live `updatePumpContacts` DC -> AC sync.
 * @anti-scope Must never import `Engine`, lesson presets (`src/ui/experiments.ts`), or CPU probe evaluators.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual or zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { buildSimState, type SimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { CANONICAL_LESSON_WORLD, DEFAULT_WORLD } from '../../src/sim/world.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import type { GpuProbeDef, DecodedDiagnostics } from '../../src/webgpu/layout.js';

const EPS_F32 = 2 ** -23;

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

async function evalGpuProbes(
  gpu: WebGPUEngine,
  probes: ReadonlyArray<GpuProbeDef>,
): Promise<DecodedDiagnostics> {
  gpu.updateProbes(probes);
  gpu.runDiagnostics();
  return gpu.flushDiagnostics();
}

function interp1D(fn: (z: number) => number, z: number, dx: number): number {
  const u = z / dx;
  const i0 = Math.floor(u);
  const f = u - i0;
  return (1 - f) * fn(i0 * dx) + f * fn((i0 + 1) * dx);
}

function createVer5fState(): SimState {
  const scene = createScene(37, 23, 5);
  paintRect(scene, 3, 3, 9, 20, MaterialCode.ContactMinus);
  paintRect(scene, 28, 3, 34, 20, MaterialCode.ContactPlus);
  scene.source = { voltage: 4, on: true };
  scene.switchOpen = false;
  return buildSimState(scene, CANONICAL_LESSON_WORLD);
}

function sampleEx1D(exRow: ArrayLike<number>, nx: number, dx: number, x: number): number {
  const ux = x / dx - 0.5;
  const i0 = Math.max(0, Math.min(nx - 2, Math.floor(ux)));
  const fx = ux - i0;
  return (1 - fx) * exRow[i0] + fx * exRow[i0 + 1];
}

function exactSawtoothVoltage(
  exRow: ArrayLike<number>,
  nx: number,
  dx: number,
  ax: number,
  bx: number,
): number {
  const xMin = Math.min(ax, bx);
  const xMax = Math.max(ax, bx);
  const sign = bx >= ax ? 1 : -1;

  const knots: number[] = [xMin];
  for (let i = 0; i < nx; i++) {
    const xk = (i + 0.5) * dx;
    if (xk > xMin && xk < xMax) {
      knots.push(xk);
    }
  }
  knots.push(xMax);

  let integralEx = 0;
  for (let k = 0; k < knots.length - 1; k++) {
    const x0 = knots[k];
    const x1 = knots[k + 1];
    const e0 = sampleEx1D(exRow, nx, dx, x0);
    const e1 = sampleEx1D(exRow, nx, dx, x1);
    integralEx += 0.5 * (e0 + e1) * (x1 - x0);
  }
  return -sign * integralEx;
}

describe('Tier 1 Rank 2: Voltmeter Probe Oracles (C1-C3, G1, G2, B1a, B1b, B2)', () => {
  it('C1: closed-switch voltmeter with both leads inside ContactMinus reads |V| < 1e-6 while open-switch companion reads -int E.dl = -1.42', async () => {
    await withValidationScope(device, async () => {
      const state = createVer5fState();
      state.grid.ex.fill(0.5);
      state.grid.ey.fill(-0.2);

      const probe: GpuProbeDef = {
        type: 'voltmeter',
        ax: 4.3,
        ay: 10.2,
        bx: 8.1,
        by: 12.6,
      };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const diagClosed = await evalGpuProbes(gpu, [probe]);
        const vClosed = diagClosed.probeResults[0];

        gpu.setSwitchOpen(true);
        const diagOpen = await evalGpuProbes(gpu, [probe]);
        const vOpen = diagOpen.probeResults[0];

        const expectedOpen = -0.5 * (8.1 - 4.3) - -0.2 * (12.6 - 10.2); // -1.42
        expectPositiveNorm('open-switch companion vOpen', vOpen);
        expect(Math.abs(vOpen - expectedOpen)).toBeLessThan(1e-4);
        expect(Math.abs(vClosed)).toBeLessThan(1e-6);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('C2 / G1: two off-node voltmeters at slots 0 and 1 on linear phi match their independent closed forms within closed-branch f32 budget', async () => {
    await withValidationScope(device, async () => {
      const state = createVer5fState();
      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        const y = j * dx;
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          state.grid.phi[j * stride + i] = -1.25 + 0.15 * x - 0.07 * y;
        }
      }

      const probe0 = {
        type: 'voltmeter' as const,
        ax: 3.3,
        ay: 4.6,
        bx: 20.85,
        by: 17.35,
      };
      const probe1 = {
        type: 'voltmeter' as const,
        ax: 30.2,
        ay: 19.9,
        bx: 1.1,
        by: 2.7,
      };

      const expected0 = 0.15 * (probe0.bx - probe0.ax) - 0.07 * (probe0.by - probe0.ay);
      const expected1 = 0.15 * (probe1.bx - probe1.ax) - 0.07 * (probe1.by - probe1.ay);
      expectPositiveNorm('expected0', expected0);
      expectPositiveNorm('expected1', expected1);

      const phiMax = 4.30;
      const gradPhi = Math.hypot(0.15, -0.07);
      const L0 = Math.max(probe0.ax, probe0.ay, probe0.bx, probe0.by);
      const L1 = Math.max(probe1.ax, probe1.ay, probe1.bx, probe1.by);
      const tol0 = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L0 * gradPhi;
      const tol1 = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L1 * gradPhi;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        const diag = await evalGpuProbes(gpu, [probe0, probe1]);
        expect(Math.abs(diag.probeResults[0] - expected0)).toBeLessThanOrEqual(tol0);
        expect(Math.abs(diag.probeResults[1] - expected1)).toBeLessThanOrEqual(tol1);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('C3 / G2: separable quadratic phi = 0.002x^2 - 0.003y^2 up to last column/row matches 1D linear node interpolation within closed-branch f32 budget', async () => {
    await withValidationScope(device, async () => {
      const state = createVer5fState();
      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      const X = (x: number) => 0.002 * x * x;
      const Y = (y: number) => -0.003 * y * y;
      for (let j = 0; j <= ny; j++) {
        const y = j * dx;
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          state.grid.phi[j * stride + i] = X(x) + Y(y);
        }
      }

      const probe = {
        type: 'voltmeter' as const,
        ax: 10.1,
        ay: 9.3,
        bx: 36.8,
        by: 22.7,
      };

      const expectedV =
        interp1D(X, probe.bx, dx) +
        interp1D(Y, probe.by, dx) -
        interp1D(X, probe.ax, dx) -
        interp1D(Y, probe.ay, dx);
      expectPositiveNorm('expectedV', expectedV);

      const phiMax = 2.738;
      const gradPhiMax = Math.hypot(0.004 * 37, -0.006 * 23);
      const L = Math.max(probe.ax, probe.ay, probe.bx, probe.by);
      const tol = 8 * EPS_F32 * phiMax + 2 * EPS_F32 * L * gradPhiMax;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        const diag = await evalGpuProbes(gpu, [probe]);
        expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(tol);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('B1a: GPU reads -5 on no-contact scene with source on and phi = 0', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(30, 18, 1);
      scene.source = { voltage: 2, on: true };
      scene.switchOpen = false;
      const state = buildSimState(scene, DEFAULT_WORLD);
      state.grid.ex.fill(0.5);
      state.grid.phi.fill(0);

      const probe = {
        type: 'voltmeter' as const,
        ax: 10,
        ay: 10,
        bx: 20,
        by: 10,
      };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        const diag = await evalGpuProbes(gpu, [probe]);
        const gpuV = diag.probeResults[0];
        expectPositiveNorm('B1a gpuV', gpuV);
        const openTol = 8 * 200 * EPS_F32 * 5;
        expect(Math.abs(gpuV - -5)).toBeLessThanOrEqual(openTol);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('B1b: contact scene with source off reads |V| < 1e-6 on flat phi region and 0.2 V on ramp region', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(30, 18, 1);
      paintRect(scene, 2, 4, 6, 14, MaterialCode.ContactMinus);
      paintRect(scene, 24, 4, 28, 14, MaterialCode.ContactPlus);
      scene.source = { voltage: 2, on: false };
      scene.switchOpen = false;
      const state = buildSimState(scene, DEFAULT_WORLD);
      state.grid.ex.fill(0.5);

      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          state.grid.phi[j * stride + i] = x <= 21 ? 0 : 0.2 * (x - 21);
        }
      }

      const probe0 = {
        type: 'voltmeter' as const,
        ax: 10,
        ay: 10,
        bx: 20,
        by: 10,
      };
      const probe1 = {
        type: 'voltmeter' as const,
        ax: 22,
        ay: 10,
        bx: 23,
        by: 10,
      };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        const diag = await evalGpuProbes(gpu, [probe0, probe1]);
        const gpuV0 = diag.probeResults[0];
        const gpuV1 = diag.probeResults[1];

        const closedTol1 = 8 * EPS_F32 * 1.8 + 2 * EPS_F32 * 23 * 0.2;
        expectPositiveNorm('B1b ramp companion gpuV1', gpuV1);
        expect(Math.abs(gpuV1 - 0.2)).toBeLessThanOrEqual(closedTol1);
        expect(Math.abs(gpuV0)).toBeLessThan(1e-6);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('Option A1 (R3/R4/R5): closed-switch active-AC voltmeter reads -int E.dl = -5.0 while DC and zero-amplitude AC companions read dPhi = +1.0, including live DC -> AC sync', async () => {
    await withValidationScope(device, async () => {
      const state = createVer5fState();
      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          state.grid.phi[j * stride + i] = 0.1 * i * dx;
        }
      }
      state.grid.ex.fill(0.5);

      const configure = (mode: 'dc' | 'ac', acAmplitude: number): void => {
        for (const cfg of state.scene.electrodes ?? []) {
          cfg.mode = mode;
          cfg.acAmplitude = acAmplitude;
        }
        for (const el of state.pump.electrodes) {
          el.config.mode = mode;
          el.config.acAmplitude = acAmplitude;
        }
      };

      const probe: GpuProbeDef = {
        type: 'voltmeter',
        ax: 10,
        ay: 10,
        bx: 20,
        by: 10,
      };

      configure('dc', 0);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);

        const diagDc = await evalGpuProbes(gpu, [probe]);
        const vDc = diagDc.probeResults[0]!;
        expectPositiveNorm('DC closed-switch dPhi companion', vDc);
        expect(Math.abs(vDc - 1.0)).toBeLessThan(1e-4);

        const acStep = async (acAmplitude: number): Promise<number> => {
          configure('ac', acAmplitude);
          state.pump.syncFromScene(state.scene);
          gpu.updatePumpContacts(state.pump);
          const diag = await evalGpuProbes(gpu, [probe]);
          return diag.probeResults[0]!;
        };

        const vAc = await acStep(4.0);
        const openTol = 8 * 200 * EPS_F32 * 5;
        expectPositiveNorm('active AC line integral', vAc);
        expect(Math.abs(vAc - -5.0)).toBeLessThanOrEqual(openTol);
        expect(Math.abs(vDc - vAc)).toBeGreaterThan(1);

        const vZeroAc = await acStep(0);
        expectPositiveNorm('zero-amplitude AC closed-switch dPhi companion', vZeroAc);
        expect(Math.abs(vZeroAc - 1.0)).toBeLessThan(1e-4);

        configure('dc', 0);
        state.pump.syncFromScene(state.scene);
        gpu.updatePumpContacts(state.pump);
        const diagDcAgain = await evalGpuProbes(gpu, [probe]);
        const vDcAgain = diagDcAgain.probeResults[0]!;
        expectPositiveNorm('DC after AC dPhi companion', vDcAgain);
        expect(Math.abs(vDcAgain - 1.0)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('B2: GPU open-switch sawtooth integral matches exact piecewise-linear integral within 1e-3', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(30, 18, 42);
      scene.switchOpen = true;
      const state = buildSimState(scene, DEFAULT_WORLD);
      const { nx, ny, dx } = state.grid;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          state.grid.ex[j * nx + i] = (i % 2 === 1 ? 1 : -1) * 0.8 + 0.05;
        }
      }

      const probe = {
        type: 'voltmeter' as const,
        ax: 10.1,
        ay: 9.3,
        bx: 13.2,
        by: 9.3,
      };

      const reference = exactSawtoothVoltage(
        state.grid.ex.subarray(0, nx),
        nx,
        dx,
        probe.ax,
        probe.bx,
      );
      expectPositiveNorm('B2 exact sawtooth reference', reference);
      expect(Math.abs(reference)).toBeGreaterThan(0.01);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const diag = await evalGpuProbes(gpu, [probe]);
        const gpuV = diag.probeResults[0];
        expect(Math.abs(gpuV - reference)).toBeLessThan(1e-3);
      } finally {
        gpu.destroy();
      }
    });
  });
});
