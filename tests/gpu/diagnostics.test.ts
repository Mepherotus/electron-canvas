/**
 * @module tests/gpu/diagnostics.test.ts — Headless Dawn WebGPU verification of GPU-native diagnostic reductions and non-blocking double-buffered staging readbacks.
 * @scope Verifies GPU voltmeter line integrals on prescribed fields, thermometer kinetic temperature against the `(N / (N - 1)) * m * <v^2> / 2` closed form on zero-mean velocities, ammeter crossing counters (`diag.counters[0]` and `snap.counters[0]`) on prescribed crossing trajectories, simultaneous mixed-probe reductions, the DEBT-18 zero-ULP Pythagorean `recordCrossing` pass/bounce rule, and non-blocking 2-buffer staging ring transitions on `buildSimState` scenes.
 * @anti-scope Must never import `Engine`, `voltageBetween`, `regionTemperature`, or `evaluateProbe`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - WHEN `reduceDiagnostics` evaluates voltmeter, thermometer, or ammeter probes, THE diagnostics tests SHALL verify readings against closed-form analytical expressions and pair zero-target assertions with `expectPositiveNorm`.
 * - WHEN `pollDiagnostics()` is invoked, THE diagnostics tests SHALL verify that `pollDiagnostics()` is strictly non-blocking and respects the 2-buffer staging ring state transitions.
 * - WHEN the DEBT-18 GPU `recordCrossing` oracle runs a `(3, 4, 5)` zero-ULP `y === 5.0` pass or bounce, THE diagnostics tests SHALL assert exact mid-step landing, counter-minus-hosted agreement, and net `+1` / `-1` / `0` / `0` counters with a positive companion norm.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { CrossingCounter } from '../../src/sim/diagnostics.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { loopWithSwitchScene, MID_WIRE_LINE } from '../sim/helpers.js';
import { ElectronBoundState } from '../../src/sim/particles.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('GPU-native diagnostic reductions and non-blocking readbacks', () => {
  it('voltmeter line integral matches closed-form -int E . dl in prescribed field', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(24, 24, 42);
      const state = buildSimState(scene, DEFAULT_WORLD);

      const exVal = 0.35;
      const eyVal = -0.25;
      state.grid.ex.fill(exVal);
      state.grid.ey.fill(eyVal);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const ax = 3.2;
        const ay = 4.5;
        const bx = 18.7;
        const by = 16.3;
        const samples = 200;

        const expectedV = -exVal * (bx - ax) - eyVal * (by - ay);
        expectPositiveNorm('expectedV', expectedV);

        gpu.updateProbes([
          {
            type: 'voltmeter',
            ax,
            ay,
            bx,
            by,
            samples,
          },
        ]);

        gpu.runDiagnostics();
        const diag = await gpu.flushDiagnostics();

        const epsF32 = 2 ** -23;
        const openBudget = 8 * samples * epsF32 * Math.abs(expectedV);
        expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(openBudget);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('thermometer kinetic temperature matches closed-form (N / (N - 1)) * m * <v^2> / 2 over zero-mean nuclei', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 101);
      paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);
      const state = buildSimState(scene, {
        ...DEFAULT_WORLD,
        heatExchangeRate: 0.05,
        surroundingsTemperature: 0.8,
      });

      const rect = { x0: 4, y0: 4, x1: 16, y1: 16 };
      const inRectIndices: number[] = [];
      for (let i = 0; i < state.nuclei.count; i++) {
        state.nuclei.vx[i] = 0;
        state.nuclei.vy[i] = 0;
        const x = state.nuclei.x[i];
        const y = state.nuclei.y[i];
        if (x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1) {
          inRectIndices.push(i);
        }
      }

      const N = inRectIndices.length;
      expect(N).toBeGreaterThan(2);
      expect(N % 2).toBe(0);

      let sumMv2 = 0;
      for (let p = 0; p < N; p += 2) {
        const i0 = inRectIndices[p];
        const i1 = inRectIndices[p + 1];
        const vx = ((p % 7) + 1) * 0.04;
        const vy = (((p * 3) % 5) + 1) * 0.03;
        state.nuclei.vx[i0] = vx;
        state.nuclei.vy[i0] = vy;
        state.nuclei.vx[i1] = -vx;
        state.nuclei.vy[i1] = -vy;
        const v2 = vx * vx + vy * vy;
        sumMv2 += state.nuclei.mass[i0] * v2 + state.nuclei.mass[i1] * v2;
      }

      const expectedTemp = sumMv2 / (2 * (N - 1));
      expectPositiveNorm('expectedTemp', expectedTemp);

      const emptyRect = { x0: 0, y0: 0, x1: 1, y1: 1 };

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([
          {
            type: 'thermometer',
            x0: rect.x0,
            y0: rect.y0,
            x1: rect.x1,
            y1: rect.y1,
          },
          {
            type: 'thermometer',
            x0: emptyRect.x0,
            y0: emptyRect.y0,
            x1: emptyRect.x1,
            y1: emptyRect.y1,
          },
        ]);

        gpu.runDiagnostics();
        const diag = await gpu.flushDiagnostics();

        expect(diag.probeResults[0]).toBeCloseTo(expectedTemp, 3);
        expect(diag.probeResults[1]).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('ammeter captures crossing counts matching snap.counters[0] and prescribed crossing trajectory', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 12, 1);
      paintRect(scene, 2, 2, 18, 10, MaterialCode.Metal);
      const state = buildSimState(scene, {
        ...DEFAULT_WORLD,
        heatExchangeRate: 0,
        coreRepulsion: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);
      state.crossingCounters.push(new CrossingCounter(10, 10, 10, 2));

      for (let i = 0; i < state.electrons.count; i++) {
        state.electrons.x[i] = 4.0;
        state.electrons.y[i] = 4.0;
        state.electrons.vx[i] = 0;
        state.electrons.vy[i] = 0;
      }
      // Place 3 free electrons just left of x = 10 moving right so they cross x = 10 in 1 step
      const crossingYs = [4.0, 6.0, 8.0];
      for (let k = 0; k < crossingYs.length; k++) {
        state.electrons.x[k] = 9.95;
        state.electrons.y[k] = crossingYs[k];
        state.electrons.vx[k] = 3.0;
        state.electrons.vy[k] = 0;
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([
          {
            type: 'ammeter',
            counterIndex: 0,
          },
        ]);

        gpu.step(1);

        const diag = await gpu.flushDiagnostics();
        const snap = await gpu.readSnapshot();

        expectPositiveNorm('diag.counters[0]', diag.counters[0]);
        expect(diag.counters[0]).toBe(3);
        expect(diag.counters[0]).toBe(snap.counters[0]);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('pollDiagnostics operates without blocking and respects 2-buffer staging ring states', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(16, 16, 7);
      paintRect(scene, 2, 2, 14, 14, MaterialCode.Metal);
      const state = buildSimState(scene, DEFAULT_WORLD);
      state.grid.ex.fill(0.5);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const ring = gpu.state.diagnosticRing;
        expect(ring.slots.length).toBe(2);
        expect(ring.slots[0].state).toBe('free');
        expect(ring.slots[1].state).toBe('free');

        gpu.updateProbes([
          {
            type: 'voltmeter',
            ax: 2,
            ay: 2,
            bx: 8,
            by: 8,
          },
        ]);

        gpu.runDiagnostics();

        const reading1 = gpu.pollDiagnostics();
        expect(reading1).toBeDefined();
        expect(ring.slots[0].state).toBe('inFlight');
        expect(ring.slots[1].state).toBe('free');

        const reading2 = gpu.pollDiagnostics();
        expect(reading2).toBeDefined();
        expect(ring.slots[0].state).toBe('inFlight');
        expect(ring.slots[1].state).toBe('inFlight');

        const reading3 = gpu.pollDiagnostics();
        expect(reading3).toBeDefined();
        expect(ring.slots[0].state).toBe('inFlight');
        expect(ring.slots[1].state).toBe('inFlight');

        await gpu.state.device.queue.onSubmittedWorkDone();
        await new Promise((r) => setTimeout(r, 20));

        expect(ring.slots[0].state).toBe('free');
        expect(ring.slots[1].state).toBe('free');

        const flushed = await gpu.flushDiagnostics();
        expectPositiveNorm('flushed.probeResults[0]', flushed.probeResults[0]);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles boundary conditions: single nucleus thermometer, zero-length voltmeter, and step() auto-reduction', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(16, 16, 12);
      paintRect(scene, 5, 5, 6, 6, MaterialCode.Metal);
      const state = buildSimState(scene, DEFAULT_WORLD);
      expect(state.nuclei.count).toBe(1);
      state.grid.ex.fill(0.5);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([
          {
            type: 'thermometer',
            x0: 4.5,
            y0: 4.5,
            x1: 6.5,
            y1: 6.5,
          },
          {
            type: 'voltmeter',
            ax: 5.0,
            ay: 5.0,
            bx: 5.0,
            by: 5.0,
          },
          {
            type: 'voltmeter',
            ax: 2.0,
            ay: 8.0,
            bx: 12.0,
            by: 8.0,
          },
        ]);

        gpu.step(1);

        const diag = await gpu.flushDiagnostics();
        expectPositiveNorm('companion diag.probeResults[2]', diag.probeResults[2]);
        expect(diag.probeResults[0]).toBeCloseTo(0, 6);
        expect(Math.abs(diag.probeResults[2])).toBeGreaterThan(1e-3);
        expect(diag.probeResults[1]).toBeCloseTo(0, 6);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('DEBT-18: zero-ULP y === 5.0 GPU pass-throughs count once and exact-line bounces telescope', async () => {
    await withValidationScope(device, async () => {
      const runCase = async (
        y0: number,
        vy: number,
        flipVy?: number,
      ): Promise<{
        midY: number;
        midDiff: number;
        endY: number;
        endCounter: number;
        endDiff: number;
      }> => {
        const scene = createScene(12, 12, 77);
        paintRect(scene, 1, 1, 11, 11, MaterialCode.Metal);
        const state = buildSimState(scene, {
          ...DEFAULT_WORLD,
          c: 5.0,
          dx: 0.5,
          dt: 0.03125,
          coreRepulsion: 0,
          heatExchangeRate: 0,
          fermiPressure: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);
        state.nuclei.vx.fill(0);
        state.nuclei.vy.fill(0);
        for (let i = 0; i < state.electrons.count; i++) {
          state.electrons.bound[i] = ElectronBoundState.Inactive;
          state.electrons.slot[i] = -1;
          state.electrons.vx[i] = 0;
          state.electrons.vy[i] = 0;
        }
        state.electrons.bound[0] = ElectronBoundState.Free;
        state.electrons.slot[0] = -1;
        state.electrons.x[0] = 5.5;
        state.electrons.y[0] = y0;
        state.electrons.vx[0] = 0;
        state.electrons.vy[0] = vy;
        state.crossingCounters.push(new CrossingCounter(1, 5, 11, 5));
        const gpu = await WebGPUEngine.create(device, state);
        try {
          const hostedOf = (snap: { electrons: { bound: ArrayLike<number>; y: ArrayLike<number> } }) => {
            let hosted = 0;
            for (let i = 0; i < snap.electrons.bound.length; i++) {
              if (snap.electrons.bound[i] !== ElectronBoundState.Inactive && snap.electrons.y[i]! >= 5.0) {
                hosted++;
              }
            }
            return hosted;
          };
          const hostedInitial = y0 >= 5.0 ? 1 : 0;
          gpu.runStages(['push']);
          const mid = await gpu.readSnapshot();
          if (flipVy !== undefined) {
            device.queue.writeBuffer(
              gpu.state.buffers.electrons,
              12,
              new Float32Array([flipVy]),
            );
          }
          gpu.runStages(['push']);
          const end = await gpu.readSnapshot();
          const midDiff = mid.counters[0]! - (hostedOf(mid) - hostedInitial);
          const endDiff = end.counters[0]! - (hostedOf(end) - hostedInitial);
          return {
            midY: mid.electrons.y[0]!,
            midDiff,
            endY: end.electrons.y[0]!,
            endCounter: end.counters[0]!,
            endDiff,
          };
        } finally {
          gpu.destroy();
        }
      };

      const upwardPass = await runCase(4.90625, 3.0);
      expect(upwardPass.midY).toBe(5.0);
      expect(upwardPass.midDiff).toBe(0);
      expect(upwardPass.endY).toBe(5.09375);
      expect(upwardPass.endCounter).toBe(1);
      expect(upwardPass.endDiff).toBe(0);

      const downwardPass = await runCase(5.09375, -3.0);
      expect(downwardPass.midY).toBe(5.0);
      expect(downwardPass.midDiff).toBe(0);
      expect(downwardPass.endY).toBe(4.90625);
      expect(downwardPass.endCounter).toBe(-1);
      expect(downwardPass.endDiff).toBe(0);

      const upwardBounce = await runCase(4.90625, 3.0, -3.0);
      expect(upwardBounce.midY).toBe(5.0);
      expect(upwardBounce.midDiff).toBe(0);
      expect(upwardBounce.endY).toBe(4.90625);
      expect(upwardBounce.endCounter).toBe(0);
      expect(upwardBounce.endDiff).toBe(0);

      const downwardBounce = await runCase(5.09375, -3.0, 3.0);
      expect(downwardBounce.midY).toBe(5.0);
      expect(downwardBounce.midDiff).toBe(0);
      expect(downwardBounce.endY).toBe(5.09375);
      expect(downwardBounce.endCounter).toBe(0);
      expect(downwardBounce.endDiff).toBe(0);
      expectPositiveNorm('upward pass counter', upwardPass.endCounter);
    });
  });

  it('dynamically placed ammeters via updateProbes configure counterLines and record crossings', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene();
      const state = buildSimState(scene, {
        ...DEFAULT_WORLD,
        heatExchangeRate: 0,
        coreRepulsion: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      for (let i = 0; i < state.electrons.count; i++) {
        state.electrons.x[i] = 6.0;
        state.electrons.y[i] = 15.5;
        state.electrons.vx[i] = 0;
        state.electrons.vy[i] = 0;
        state.electrons.bound[i] = 0;
        state.electrons.slot[i] = -1;
      }
      // Place 2 free electrons just left of MID_WIRE_LINE (x = 10.5, y in [14, 17]) moving right
      state.electrons.x[0] = 10.45;
      state.electrons.y[0] = 15.0;
      state.electrons.vx[0] = 3.0;
      state.electrons.vy[0] = 0;

      state.electrons.x[1] = 10.45;
      state.electrons.y[1] = 16.0;
      state.electrons.vx[1] = 3.0;
      state.electrons.vy[1] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([
          {
            type: 'ammeter',
            x0: MID_WIRE_LINE[0],
            y0: MID_WIRE_LINE[1],
            x1: MID_WIRE_LINE[2],
            y1: MID_WIRE_LINE[3],
          },
        ]);

        gpu.step(1);

        const diag = await gpu.flushDiagnostics();
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('dynamic ammeter diag.counters[0]', diag.counters[0]);
        expect(diag.counters[0]).toBe(2);
        expect(diag.counters[0]).toBe(snap.counters[0]);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('evaluates mixed probe types (voltmeter, ammeter, thermometer) simultaneously in a single pass', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene();
      const state = buildSimState(scene, {
        ...DEFAULT_WORLD,
        coreRadius: 0.5,
        pumpRate: 4,
        surroundingsTemperature: 0.6,
      });

      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        const y = j * dx;
        for (let i = 0; i <= nx; i++) {
          const x = i * dx;
          state.grid.phi[j * stride + i] = 0.25 * x - 0.1 * y;
        }
      }
      state.grid.jx.fill(0.5);

      const tRect = { x0: 3, y0: 3, x1: 20, y1: 20 };
      const inRectIndices: number[] = [];
      for (let i = 0; i < state.nuclei.count; i++) {
        state.nuclei.vx[i] = 0;
        state.nuclei.vy[i] = 0;
        const x = state.nuclei.x[i];
        const y = state.nuclei.y[i];
        if (x >= tRect.x0 && x <= tRect.x1 && y >= tRect.y0 && y <= tRect.y1) {
          inRectIndices.push(i);
        }
      }
      const pairCount = inRectIndices.length - (inRectIndices.length % 2);
      const N = inRectIndices.length;
      let sumMv2 = 0;
      for (let p = 0; p < pairCount; p += 2) {
        const i0 = inRectIndices[p];
        const i1 = inRectIndices[p + 1];
        const vx = 0.05;
        const vy = 0.03;
        state.nuclei.vx[i0] = vx;
        state.nuclei.vy[i0] = vy;
        state.nuclei.vx[i1] = -vx;
        state.nuclei.vy[i1] = -vy;
        const v2 = vx * vx + vy * vy;
        sumMv2 += state.nuclei.mass[i0] * v2 + state.nuclei.mass[i1] * v2;
      }
      const expectedT = sumMv2 / (2 * (N - 1));

      const vAx = 4.0;
      const vAy = 5.0;
      const vBx = 16.0;
      const vBy = 12.0;
      const expectedV = 0.25 * (vBx - vAx) - 0.1 * (vBy - vAy); // 2.3
      const expectedI = 0.5 * (MID_WIRE_LINE[3] - MID_WIRE_LINE[1]); // 1.0

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.uploadPhi(state.grid.phi);
        gpu.updateProbes([
          {
            type: 'voltmeter',
            ax: vAx,
            ay: vAy,
            bx: vBx,
            by: vBy,
          },
          {
            type: 'ammeter',
            x0: MID_WIRE_LINE[0],
            y0: MID_WIRE_LINE[1],
            x1: MID_WIRE_LINE[2],
            y1: MID_WIRE_LINE[3],
          },
          {
            type: 'thermometer',
            x0: tRect.x0,
            y0: tRect.y0,
            x1: tRect.x1,
            y1: tRect.y1,
          },
        ]);

        gpu.runDiagnostics();
        const diag = await gpu.flushDiagnostics();

        expectPositiveNorm('mixed diag.probeResults[0]', diag.probeResults[0]);
        expectPositiveNorm('mixed diag.probeResults[1]', diag.probeResults[1]);
        expectPositiveNorm('mixed diag.probeResults[2]', diag.probeResults[2]);

        const epsF32 = 2 ** -23;
        const phiMax = 0.25 * 24 + 0.1 * 20;
        const gradPhiMax = Math.hypot(0.25, -0.1);
        const L = Math.max(vAx, vAy, vBx, vBy);
        const closedVBudget = 8 * epsF32 * phiMax + 2 * epsF32 * L * gradPhiMax;

        expect(Math.abs(diag.probeResults[0] - expectedV)).toBeLessThanOrEqual(closedVBudget);
        expect(diag.probeResults[1]).toBeCloseTo(expectedI, 4);
        expect(diag.probeResults[2]).toBeCloseTo(expectedT, 3);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('safely zeroes probeResults for unrecognized probe kinds', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(16, 16, 5);
      const state = buildSimState(scene, DEFAULT_WORLD);
      state.grid.ex.fill(0.5);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.updateProbes([
          {
            type: 99 as unknown as 'voltmeter',
            x0: 2,
            y0: 2,
            x1: 8,
            y1: 8,
          },
          {
            type: 'voltmeter',
            ax: 2,
            ay: 8,
            bx: 10,
            by: 8,
          },
        ]);
        gpu.runDiagnostics();
        const diag = await gpu.flushDiagnostics();
        expectPositiveNorm('companion diag.probeResults[1]', diag.probeResults[1]);
        expect(diag.probeResults[0]).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });
});
