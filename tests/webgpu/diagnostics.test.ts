/**
 * @module tests/webgpu/diagnostics.test.ts — Headless Dawn WebGPU verification of GPU-native diagnostic reductions and non-blocking double-buffered staging readbacks.
 * @scope Voltmeter, thermometer, and ammeter GPU-reduction parity with CPU diagnostics, plus non-blocking staging ring behavior.
 * @invariants
 * - WHEN `reduceDiagnostics` evaluates a voltmeter probe, THE diagnostics parity tests SHALL verify that GPU-reduced voltmeter readings match CPU `voltageBetween` or `evaluateProbe` within derived `f32` error budgets (`8*N*eps*|V|` for open-branch line integrals and `8*eps*|phi|max + 2*eps*L*|grad phi|` for closed-branch potential differences) and carry a non-zero companion on zero-valued assertions.
 * - WHEN `reduceDiagnostics` evaluates a thermometer probe, THE diagnostics parity tests SHALL verify that GPU-reduced thermometer kinetic temperature matches CPU `regionTemperature`.
 * - WHEN `reduceDiagnostics` evaluates an ammeter probe, THE diagnostics parity tests SHALL verify that GPU ammeter probe reductions match CPU `evaluateProbe` (5-slice Gaussian `lineCurrent` band integral) and `counters` match `counterAcc` and CPU `CrossingCounter.electronCount`.
 * - WHEN `pollDiagnostics()` is invoked, THE diagnostics parity tests SHALL verify that `pollDiagnostics()` is strictly non-blocking and respects the 2-buffer staging ring state transitions.
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from '../gpu/helpers/device.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import {
  voltageBetween,
  regionTemperature,
  type Rect,
} from '../../src/sim/diagnostics.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { evaluateProbe, type AmmeterProbe, type VoltmeterProbe } from '../../src/ui/probes.js';
import { loopWithSwitchScene, MID_WIRE_LINE } from '../sim/helpers.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('GPU-native diagnostic reductions and non-blocking readbacks', () => {
  it('voltmeter line integral matches CPU voltageBetween in non-uniform field', async () => {
    const scene = createScene(24, 24, 42);
    const cpu = new Engine(scene, DEFAULT_WORLD);

    // Initialize non-uniform Ex and Ey fields
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx; i++) {
        cpu.grid.ex[j * cpu.grid.nx + i] = 0.15 * Math.sin(0.3 * i + 0.2 * j);
      }
    }
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx + 1; i++) {
        cpu.grid.ey[j * (cpu.grid.nx + 1) + i] = -0.12 * Math.cos(0.2 * i + 0.4 * j);
      }
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      // 1. Diagonal line integral between (3.2, 4.5) and (18.7, 16.3)
      const ax = 3.2;
      const ay = 4.5;
      const bx = 18.7;
      const by = 16.3;
      const samples = 200;

      const cpuVoltage = voltageBetween(cpu.grid, ax, ay, bx, by, samples);
      expect(Math.abs(cpuVoltage)).toBeGreaterThan(0.01);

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

      // Open-branch GPU budget: 8 * N * eps * |V| with N = 200 samples and eps = 2^-23.
      const epsF32 = 2 ** -23;
      const openBudget = 8 * samples * epsF32 * Math.abs(cpuVoltage);
      expect(Math.abs(diag.probeResults[0] - cpuVoltage)).toBeLessThanOrEqual(openBudget);
    } finally {
      gpu.destroy();
    }
  });

  it('thermometer kinetic temperature matches CPU regionTemperature over thermalized nuclei', async () => {
    const scene = createScene(20, 20, 101);
    paintRect(scene, 2, 2, 18, 18, MaterialCode.Metal);
    const cpu = new Engine(scene, {
      ...DEFAULT_WORLD,
      heatExchangeRate: 0.05,
      surroundingsTemperature: 0.8,
    });

    // Populate diverse velocities on nuclei
    for (let i = 0; i < cpu.nuclei.count; i++) {
      cpu.nuclei.vx[i] = ((i % 9) - 4) * 0.08;
      cpu.nuclei.vy[i] = (((i * 5) % 11) - 5) * 0.06;
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      const rect: Rect = { x0: 4, y0: 4, x1: 16, y1: 16 };
      const cpuTemp = regionTemperature(cpu.nuclei, rect);
      expect(cpuTemp).toBeGreaterThan(0);

      // Empty rect with 0 nuclei
      const emptyRect: Rect = { x0: 0, y0: 0, x1: 1, y1: 1 };
      const cpuEmptyTemp = regionTemperature(cpu.nuclei, emptyRect);
      expect(cpuEmptyTemp).toBe(0);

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

      // Probe 0: populated region
      expect(diag.probeResults[0]).toBeCloseTo(cpuTemp, 3);
      // Probe 1: empty region (count <= 1 -> T = 0)
      expect(diag.probeResults[1]).toBe(0);
    } finally {
      gpu.destroy();
    }
  });

  it('ammeter captures crossing counts matching CPU CrossingCounter and counterAcc', async () => {
    const scene = loopWithSwitchScene();
    const cpu = new Engine(scene, {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      pumpRate: 4,
    });
    cpu.addCrossingCounter(...MID_WIRE_LINE);
    cpu.setSwitchOpen(false);
    cpu.setSource(2.0, true);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(false);
      gpu.setSource(2.0, true);

      gpu.updateProbes([
        {
          type: 'ammeter',
          counterIndex: 0,
        },
      ]);

      // Step simulation so electrons cross the counter
      gpu.step(100);
      for (let s = 0; s < 100; s++) {
        cpu.step();
      }

      const diag = await gpu.flushDiagnostics();
      const snap = await gpu.readSnapshot();

      const shadow = new Engine(loopWithSwitchScene(), {
        ...DEFAULT_WORLD,
        coreRadius: 0.5,
        pumpRate: 4,
      });
      shadow.addCrossingCounter(...MID_WIRE_LINE);
      await gpu.syncTo(shadow);
      const ammeterProbe: AmmeterProbe = {
        id: 'a0',
        type: 'ammeter',
        label: 'I',
        x0: MID_WIRE_LINE[0],
        y0: MID_WIRE_LINE[1],
        x1: MID_WIRE_LINE[2],
        y1: MID_WIRE_LINE[3],
      };

      expect(diag.counters[0]).toBe(snap.counters[0]);
      expect(diag.probeResults[0]).toBeCloseTo(evaluateProbe(ammeterProbe, shadow), 3);
      expect(diag.counters[0]).toBe(cpu.crossingCounters[0].electronCount);
    } finally {
      gpu.destroy();
    }
  });

  it('pollDiagnostics operates without blocking and respects 2-buffer staging ring states', async () => {
    const scene = createScene(16, 16, 7);
    paintRect(scene, 2, 2, 14, 14, MaterialCode.Metal);
    const cpu = new Engine(scene, DEFAULT_WORLD);
    const gpu = await WebGPUEngine.create(device, cpu);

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

      // First poll: immediately transitions slot 0 to inFlight
      const reading1 = gpu.pollDiagnostics();
      expect(reading1).toBeDefined();
      expect(ring.slots[0].state).toBe('inFlight');
      expect(ring.slots[1].state).toBe('free');

      // Second immediate poll: transitions slot 1 to inFlight
      const reading2 = gpu.pollDiagnostics();
      expect(reading2).toBeDefined();
      expect(ring.slots[0].state).toBe('inFlight');
      expect(ring.slots[1].state).toBe('inFlight');

      // Third immediate poll: both slots inFlight, does NOT crash or call copyBufferToBuffer on busy slot
      const reading3 = gpu.pollDiagnostics();
      expect(reading3).toBeDefined();
      expect(ring.slots[0].state).toBe('inFlight');
      expect(ring.slots[1].state).toBe('inFlight');

      // Wait for staging ring to complete readbacks
      await gpu.state.device.queue.onSubmittedWorkDone();
      await new Promise((r) => setTimeout(r, 20));

      // After unmap and resolution, slots return to 'free'
      expect(ring.slots[0].state).toBe('free');
      expect(ring.slots[1].state).toBe('free');
    } finally {
      gpu.destroy();
    }
  });

  it('handles boundary conditions: single nucleus thermometer, zero-length voltmeter, and step() auto-reduction', async () => {
    const scene = createScene(16, 16, 12);
    // Single metal site -> exactly 1 nucleus
    paintRect(scene, 5, 5, 6, 6, MaterialCode.Metal);
    const cpu = new Engine(scene, DEFAULT_WORLD);
    expect(cpu.nuclei.count).toBe(1);
    cpu.grid.ex.fill(0.5);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.updateProbes([
        // Probe 0: Thermometer enclosing the single nucleus
        {
          type: 'thermometer',
          x0: 4.5,
          y0: 4.5,
          x1: 6.5,
          y1: 6.5,
        },
        // Probe 1: Zero-length voltmeter
        {
          type: 'voltmeter',
          ax: 5.0,
          ay: 5.0,
          bx: 5.0,
          by: 5.0,
        },
        // Probe 2: Non-zero companion voltmeter in the same dispatch
        {
          type: 'voltmeter',
          ax: 2.0,
          ay: 8.0,
          bx: 12.0,
          by: 8.0,
        },
      ]);

      // Instead of manual runDiagnostics, call gpu.step(1) which triggers finishStep
      gpu.step(1);

      const diag = await gpu.flushDiagnostics();
      // Single nucleus: count <= 1 -> T = 0
      expect(diag.probeResults[0]).toBeCloseTo(0, 6);
      // Zero-length segment -> V = 0, with non-zero companion from probe 2 in the same dispatch
      expect(Math.abs(diag.probeResults[2])).toBeGreaterThan(1e-3);
      expect(diag.probeResults[1]).toBeCloseTo(0, 6);
    } finally {
      gpu.destroy();
    }
  });

  it('dynamically placed ammeters via updateProbes configure counterLines and record crossings', async () => {
    const scene = loopWithSwitchScene();
    const cpu = new Engine(scene, {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      pumpRate: 4,
    });
    cpu.setSwitchOpen(false);
    cpu.setSource(2.0, true);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(false);
      gpu.setSource(2.0, true);

      gpu.updateProbes([
        {
          type: 'ammeter',
          x0: MID_WIRE_LINE[0],
          y0: MID_WIRE_LINE[1],
          x1: MID_WIRE_LINE[2],
          y1: MID_WIRE_LINE[3],
        },
      ]);

      gpu.step(100);

      const counter = cpu.addCrossingCounter(
        MID_WIRE_LINE[0],
        MID_WIRE_LINE[1],
        MID_WIRE_LINE[2],
        MID_WIRE_LINE[3],
      );
      for (let s = 0; s < 100; s++) {
        cpu.step();
      }

      const shadow = new Engine(loopWithSwitchScene(), {
        ...DEFAULT_WORLD,
        coreRadius: 0.5,
        pumpRate: 4,
      });
      shadow.addCrossingCounter(...MID_WIRE_LINE);
      await gpu.syncTo(shadow);
      const ammeterProbe: AmmeterProbe = {
        id: 'a0',
        type: 'ammeter',
        label: 'I',
        x0: MID_WIRE_LINE[0],
        y0: MID_WIRE_LINE[1],
        x1: MID_WIRE_LINE[2],
        y1: MID_WIRE_LINE[3],
      };

      const diag = await gpu.flushDiagnostics();
      expect(diag.counters[0]).toBe(counter.electronCount);
      expect(diag.probeResults[0]).toBeCloseTo(evaluateProbe(ammeterProbe, shadow), 3);
    } finally {
      gpu.destroy();
    }
  });

  it('evaluates mixed probe types (voltmeter, ammeter, thermometer) simultaneously in a single pass', async () => {
    const scene = loopWithSwitchScene();
    const cpu = new Engine(scene, {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      pumpRate: 4,
      surroundingsTemperature: 0.6,
    });
    cpu.setSwitchOpen(false);
    cpu.setSource(2.0, true);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(false);
      gpu.setSource(2.0, true);

      const vAx = 4.0;
      const vAy = 5.0;
      const vBx = 16.0;
      const vBy = 12.0;
      const tRect: Rect = { x0: 3, y0: 3, x1: 20, y1: 20 };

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

      const counter = cpu.addCrossingCounter(
        MID_WIRE_LINE[0],
        MID_WIRE_LINE[1],
        MID_WIRE_LINE[2],
        MID_WIRE_LINE[3],
      );
      gpu.step(50);

      const shadow = new Engine(loopWithSwitchScene(), {
        ...DEFAULT_WORLD,
        coreRadius: 0.5,
        pumpRate: 4,
        surroundingsTemperature: 0.6,
      });
      shadow.addCrossingCounter(...MID_WIRE_LINE);
      await gpu.syncTo(shadow);

      const diag = await gpu.flushDiagnostics();
      const voltmeterProbe: VoltmeterProbe = {
        id: 'v0',
        type: 'voltmeter',
        label: 'V',
        ax: vAx,
        ay: vAy,
        bx: vBx,
        by: vBy,
      };
      const cpuV = evaluateProbe(voltmeterProbe, shadow);
      const cpuT = regionTemperature(shadow.nuclei, tRect);

      const ammeterProbe: AmmeterProbe = {
        id: 'a0',
        type: 'ammeter',
        label: 'I',
        x0: MID_WIRE_LINE[0],
        y0: MID_WIRE_LINE[1],
        x1: MID_WIRE_LINE[2],
        y1: MID_WIRE_LINE[3],
      };
      const cpuI = evaluateProbe(ammeterProbe, shadow);

      // Closed-branch GPU budget: 8*eps*|phi|max + 2*eps*L*|grad phi| over shadow.grid.phi, with eps = 2^-23 and L = 16.
      const epsF32 = 2 ** -23;
      const { nx, ny, dx, phi } = shadow.grid;
      const stride = nx + 1;
      let phiMax = 0;
      let gradPhiMax = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const val = Math.abs(phi[j * stride + i]);
          if (val > phiMax) phiMax = val;
          if (i < nx && j < ny) {
            const gx = (phi[j * stride + i + 1] - phi[j * stride + i]) / dx;
            const gy = (phi[(j + 1) * stride + i] - phi[j * stride + i]) / dx;
            const g = Math.hypot(gx, gy);
            if (g > gradPhiMax) gradPhiMax = g;
          }
        }
      }
      const L = Math.max(vAx, vAy, vBx, vBy);
      const closedVBudget = 8 * epsF32 * phiMax + 2 * epsF32 * L * gradPhiMax;
      expect(Math.abs(diag.probeResults[0] - cpuV)).toBeLessThanOrEqual(closedVBudget);
      expect(diag.probeResults[1]).toBeCloseTo(cpuI, 3);
      expect(diag.counters[0]).toBe(shadow.crossingCounters[0].electronCount);
      expect(diag.probeResults[2]).toBeCloseTo(cpuT, 3);
    } finally {
      gpu.destroy();
    }
  });

  it('safely zeroes probeResults for unrecognized probe kinds', async () => {
    const scene = createScene(16, 16, 5);
    const cpu = new Engine(scene, DEFAULT_WORLD);
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.updateProbes([
        {
          type: 99 as any,
          x0: 2,
          y0: 2,
          x1: 8,
          y1: 8,
        },
      ]);
      gpu.runDiagnostics();
      const diag = await gpu.flushDiagnostics();
      expect(diag.probeResults[0]).toBe(0);
    } finally {
      gpu.destroy();
    }
  });
});
