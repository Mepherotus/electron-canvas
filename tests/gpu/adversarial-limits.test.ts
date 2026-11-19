/**
 * @module tests/gpu/adversarial-limits.test.ts — Adversarial stress tests for WebGPU compute stages, mobile GPU ceilings, buffer alignment, boundary reflections, relativistic 4-momentum `energyOffset` interface steps, Esirkepov charge conservation, and potential relaxation stabilities.
 * @scope Verifies Dawn/mobile workgroup and storage-buffer limits, 16-byte struct alignment, specular domain and corner reflections, relativistic `energyOffset` transmission/reflection (`Metal` to `Insulator` 14.0 eV, `Metal` to `Vacuum` 6.0 eV, and `dampedWall` Vacuum confinement), discrete integer charge continuity on stationary/grazing trajectories, high-voltage and extreme-aspect potential relaxation, `PadReservoirStage` discrete Gauss / `rho_pad` + `q_free` conservation, and closed-box energy conservation on `buildSimState` scenes.
 * @anti-scope Must never import `Engine` or `FieldGrid`; must never pin the conductor-to-P-doped `+6.0` barrier in `transitionDelta` removed by `PHYS-3` or clamp free-electron coordinate speed below `params.c`.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY conservation, continuity, or zero-target assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0020-dawn-webgpu-storage-buffer-ceiling.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { buildSimState, syncElectrodes } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DepositStage } from '../../src/webgpu/stages/deposit.js';
import { FieldStage } from '../../src/webgpu/stages/fields.js';
import { PushStage } from '../../src/webgpu/stages/push.js';
import {
  ELECTRON_STRIDE,
  NUCLEUS_STRIDE,
  SPOT_STRIDE,
  SIM_PARAMS_SIZE,
  COUNTER_LINES_SIZE,
  MATERIAL_TABLE_SIZE,
  STEP_STATE_SIZE,
} from '../../src/webgpu/layout.js';
import { WGSL_PUSH } from '../../src/webgpu/stages/push.js';
import { WGSL_FIELDS } from '../../src/webgpu/stages/fields.js';
import { WGSL_PUMP } from '../../src/webgpu/stages/pump.js';
import { gaussError } from '../../src/sim/poisson.js';
import { evaluatorContext, snapshotEnergy, snapshotTotalCharge } from '../../src/webgpu/evaluators.js';
import { metalBlockScene, loopWithSwitchScene } from '../sim/helpers.js';
import { mixedScene } from './helpers/scenes.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('Tier 5 Adversarial: Mobile GPU Hardware Ceilings & Buffer Alignment', () => {
  it('enforces maximum workgroup invocations <= 256 across all compute kernels', () => {
    const workgroupRegex =
      /@workgroup_size\s*\(\s*([0-9]+)(?:\s*,\s*([0-9]+))?(?:\s*,\s*([0-9]+))?\s*\)/g;
    const allWgslModules = [
      { name: 'WGSL_PUSH', src: WGSL_PUSH },
      { name: 'WGSL_FIELDS', src: WGSL_FIELDS },
      { name: 'WGSL_PUMP', src: WGSL_PUMP },
    ];

    for (const mod of allWgslModules) {
      let match: RegExpExecArray | null;
      let kernelCount = 0;
      while ((match = workgroupRegex.exec(mod.src)) !== null) {
        kernelCount++;
        const x = parseInt(match[1], 10);
        const y = match[2] ? parseInt(match[2], 10) : 1;
        const z = match[3] ? parseInt(match[3], 10) : 1;
        const total = x * y * z;
        expect(
          total,
          `Kernel in ${mod.name} has workgroup size ${total} > 256 ceiling`,
        ).toBeLessThanOrEqual(256);
      }
      expect(kernelCount, `${mod.name} should contain at least 1 compute kernel`).toBeGreaterThan(
        0,
      );
    }
  });

  it('enforces workgroup shared memory var<workgroup> <= 16 KB (16384 bytes)', () => {
    const wgDeclRegex = /var<workgroup>\s+\w+\s*:\s*(?:array<\s*(?:f32|u32|i32)\s*,\s*([0-9]+)\s*>|(?:f32|u32|i32))\s*;/g;
    let pumpSharedBytes = 0;
    let declCount = 0;
    let m: RegExpExecArray | null;
    while ((m = wgDeclRegex.exec(WGSL_PUMP)) !== null) {
      declCount++;
      const count = m[1] ? parseInt(m[1], 10) : 1;
      pumpSharedBytes += count * 4;
    }
    expect(declCount).toBe(8);
    expect(pumpSharedBytes).toBe(788);
    expect(pumpSharedBytes).toBeLessThanOrEqual(16384);

    expect(WGSL_PUSH.includes('var<workgroup>')).toBe(false);

    wgDeclRegex.lastIndex = 0;
    let fieldsSharedBytes = 0;
    let fieldsDeclCount = 0;
    while ((m = wgDeclRegex.exec(WGSL_FIELDS)) !== null) {
      fieldsDeclCount++;
      const count = m[1] ? parseInt(m[1], 10) : 1;
      fieldsSharedBytes += count * 4;
    }
    expect(fieldsDeclCount).toBe(3);
    expect(fieldsSharedBytes).toBe(324);
    expect(fieldsSharedBytes).toBeLessThanOrEqual(16384);
  });

  it('enforces storage buffer ceiling <= 8 per shader stage across all pipelines', async () => {
    await withValidationScope(device, async () => {
      const scene = mixedScene(1);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);

      try {
        const push = await PushStage.create(gpu.state);
        expect(push.group1).toBeDefined();

        const field = await FieldStage.create(gpu.state);
        expect(field.group1).toBeDefined();

        const deposit = await DepositStage.create(gpu.state);
        expect(deposit.group1).toBeDefined();
      } finally {
        gpu.destroy();
      }
    });
  });

  it('enforces 16-byte alignment and stride multiples for all host/device structs', () => {
    expect(SIM_PARAMS_SIZE % 16).toBe(0);
    expect(SIM_PARAMS_SIZE).toBe(144);

    expect(COUNTER_LINES_SIZE % 16).toBe(0);
    expect(COUNTER_LINES_SIZE).toBe(128);

    expect(MATERIAL_TABLE_SIZE % 16).toBe(0);
    expect(MATERIAL_TABLE_SIZE).toBe(144);

    expect(ELECTRON_STRIDE % 16).toBe(0);
    expect(ELECTRON_STRIDE).toBe(32);

    expect(NUCLEUS_STRIDE % 16).toBe(0);
    expect(NUCLEUS_STRIDE).toBe(64);

    expect(SPOT_STRIDE % 16).toBe(0);
    expect(SPOT_STRIDE).toBe(32);

    expect(STEP_STATE_SIZE % 16).toBe(0);
    expect(STEP_STATE_SIZE).toBe(32);
  });
});

describe('Tier 5 Adversarial: Boundary Reflection Anomalies & Kinetic Conservation', () => {
  it('conserves kinetic energy exactly on specular domain boundary reflection (vn -> -vn)', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(10, 10, 42);
      paintRect(scene, 0, 0, 10, 10, MaterialCode.Metal);
      const state = buildSimState(scene, {
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 9.95;
      state.electrons.y[0] = 5.0;
      state.electrons.vx[0] = 3.0;
      state.electrons.vy[0] = 1.0;

      const initialSpeedSq = state.electrons.vx[0] ** 2 + state.electrons.vy[0] ** 2;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);
        const snap = await gpu.readSnapshot();

        expectPositiveNorm('reflected |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(10.0);
        expect(snap.electrons.x[0]).toBeGreaterThanOrEqual(0.0);
        expect(snap.electrons.vx[0]).toBeLessThan(0.0);
        expect(snap.electrons.vy[0]).toBeCloseTo(1.0, 5);

        const postSpeedSq = snap.electrons.vx[0] ** 2 + snap.electrons.vy[0] ** 2;
        expect(Math.abs(postSpeedSq - initialSpeedSq)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles corner collision without out-of-bounds coordinates or NaN', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(10, 10, 7);
      paintRect(scene, 0, 0, 10, 10, MaterialCode.Metal);
      const state = buildSimState(scene, { heatExchangeRate: 0, coreRepulsion: 0 });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 0.02;
      state.electrons.y[0] = 0.02;
      state.electrons.vx[0] = -3.2;
      state.electrons.vy[0] = -3.2;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);

        const snap = await gpu.readSnapshot();
        const x = snap.electrons.x[0];
        const y = snap.electrons.y[0];
        const vx = snap.electrons.vx[0];
        const vy = snap.electrons.vy[0];

        expectPositiveNorm('corner reflected |v|', Math.hypot(vx, vy));
        expect(Number.isNaN(x)).toBe(false);
        expect(Number.isNaN(y)).toBe(false);
        expect(Number.isNaN(vx)).toBe(false);
        expect(Number.isNaN(vy)).toBe(false);

        expect(x).toBeGreaterThanOrEqual(0.0);
        expect(x).toBeLessThan(10.0);
        expect(y).toBeGreaterThanOrEqual(0.0);
        expect(y).toBeLessThan(10.0);

        expect(vx).toBeGreaterThan(0.0);
        expect(vy).toBeGreaterThan(0.0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('enforces physical energyOffset step across Metal-to-Insulator (14.0 eV) and Metal-to-Vacuum (6.0 eV) interfaces', async () => {
    await withValidationScope(device, async () => {
      // 1. Metal -> Insulator (delta = 14.0 eV) above threshold at c = 5: vx = 4.0 (gamma = 5/3, Ke = 40/3 eV) -> gamma' = 5/3 - 14/25 = 83/75
      const transScene = createScene(8, 6, 99);
      paintRect(transScene, 1, 1, 4, 5, MaterialCode.Metal);
      paintRect(transScene, 4, 1, 7, 5, MaterialCode.Insulator);

      const transState = buildSimState(transScene, {
        c: 5,
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
        dampedWall: false,
      });
      transState.grid.ex.fill(0);
      transState.grid.ey.fill(0);
      transState.grid.bz.fill(0);
      transState.electrons.bound[0] = 0;
      transState.electrons.slot[0] = -1;
      transState.electrons.x[0] = 3.95;
      transState.electrons.y[0] = 3.0;
      transState.electrons.vx[0] = 4.0;
      transState.electrons.vy[0] = 0.0;

      const transGpu = await WebGPUEngine.create(device, transState);
      try {
        transGpu.runStages(['push']);
        const snap = await transGpu.readSnapshot();
        const expectedVx = 5 * Math.sqrt(1 - 1 / ((83 / 75) * (83 / 75)));
        expectPositiveNorm('transmitted vx', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeGreaterThan(4.0);
        expect(Math.abs(snap.electrons.vx[0] - expectedVx)).toBeLessThan(1e-5);
      } finally {
        transGpu.destroy();
      }

      // 2. Metal -> Insulator (delta = 14.0 eV) below threshold at c = 5: vx = 3.5 (gamma ~ 1.40028, Ke ~ 10.007 eV < 14.0 eV) -> elastic reflection vx' = -3.5
      const reflInsScene = createScene(8, 6, 99);
      paintRect(reflInsScene, 1, 1, 4, 5, MaterialCode.Metal);
      paintRect(reflInsScene, 4, 1, 7, 5, MaterialCode.Insulator);

      const reflInsState = buildSimState(reflInsScene, {
        c: 5,
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
        dampedWall: false,
      });
      reflInsState.grid.ex.fill(0);
      reflInsState.grid.ey.fill(0);
      reflInsState.grid.bz.fill(0);
      reflInsState.electrons.bound[0] = 0;
      reflInsState.electrons.slot[0] = -1;
      reflInsState.electrons.x[0] = 3.95;
      reflInsState.electrons.y[0] = 3.0;
      reflInsState.electrons.vx[0] = 3.5;
      reflInsState.electrons.vy[0] = 0.0;

      const reflInsGpu = await WebGPUEngine.create(device, reflInsState);
      try {
        reflInsGpu.runStages(['push']);
        const snap = await reflInsGpu.readSnapshot();
        const expectedX = 2 * 4.0 - (3.95 + 3.5 * reflInsState.world.dt);
        expectPositiveNorm('reflected insulator |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(4.0);
        expect(Math.abs(snap.electrons.vx[0] - -3.5)).toBeLessThan(1e-5);
        expect(Math.abs(snap.electrons.x[0] - expectedX)).toBeLessThan(1e-5);
      } finally {
        reflInsGpu.destroy();
      }

      // 3. Metal -> Vacuum (delta = 6.0 eV, dampedWall = false) at c = 5: vx = 2.8 (Ke ~ 5.175 eV) reflects; vx = 3.0 (Ke = 6.25 eV) transmits
      const reflVacScene = createScene(8, 6, 99);
      paintRect(reflVacScene, 1, 1, 4, 5, MaterialCode.Metal);

      const reflVacState = buildSimState(reflVacScene, {
        c: 5,
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
        dampedWall: false,
      });
      reflVacState.grid.ex.fill(0);
      reflVacState.grid.ey.fill(0);
      reflVacState.grid.bz.fill(0);
      reflVacState.electrons.bound[0] = 0;
      reflVacState.electrons.slot[0] = -1;
      reflVacState.electrons.x[0] = 3.98;
      reflVacState.electrons.y[0] = 3.0;
      reflVacState.electrons.vx[0] = 2.8;
      reflVacState.electrons.vy[0] = 0.0;

      reflVacState.electrons.bound[1] = 0;
      reflVacState.electrons.slot[1] = -1;
      reflVacState.electrons.x[1] = 3.98;
      reflVacState.electrons.y[1] = 2.0;
      reflVacState.electrons.vx[1] = 3.0;
      reflVacState.electrons.vy[1] = 0.0;

      const reflVacGpu = await WebGPUEngine.create(device, reflVacState);
      try {
        reflVacGpu.runStages(['push']);
        const snap = await reflVacGpu.readSnapshot();
        const expectedX = 2 * 4.0 - (3.98 + 2.8 * reflVacState.world.dt);
        expectPositiveNorm('reflected vacuum |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(4.0);
        expect(Math.abs(snap.electrons.vx[0] - -2.8)).toBeLessThan(1e-5);
        expect(Math.abs(snap.electrons.x[0] - expectedX)).toBeLessThan(1e-5);

        const expectedVacVx = 5 * Math.sqrt(1 - 1 / (1.01 * 1.01));
        expectPositiveNorm('transmitted vacuum vx', snap.electrons.vx[1]);
        expect(snap.electrons.x[1]).toBeGreaterThan(4.0);
        expect(Math.abs(snap.electrons.vx[1] - expectedVacVx)).toBeLessThan(1e-5);
      } finally {
        reflVacGpu.destroy();
      }

      // 4. dampedWall = true Vacuum confinement at c = 5: vx = 4.5 (Ke ~ 32.35 eV >> 6.0 eV) reflects at Vacuum (1e30 guard)
      const dampedVacScene = createScene(8, 6, 99);
      paintRect(dampedVacScene, 1, 1, 4, 5, MaterialCode.Metal);
      const dampedVacState = buildSimState(dampedVacScene, {
        c: 5,
        coreRadius: 0.5,
        dampedWall: true,
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
      });
      dampedVacState.grid.ex.fill(0);
      dampedVacState.grid.ey.fill(0);
      dampedVacState.grid.bz.fill(0);
      dampedVacState.electrons.bound[0] = 0;
      dampedVacState.electrons.slot[0] = -1;
      dampedVacState.electrons.x[0] = 3.95;
      dampedVacState.electrons.y[0] = 3.0;
      dampedVacState.electrons.vx[0] = 4.5;
      dampedVacState.electrons.vy[0] = 0.0;

      const dampedVacGpu = await WebGPUEngine.create(device, dampedVacState);
      try {
        dampedVacGpu.runStages(['push']);
        const snapDamped = await dampedVacGpu.readSnapshot();
        expectPositiveNorm('dampedWall vacuum reflected |vx|', snapDamped.electrons.vx[0]);
        expect(snapDamped.electrons.x[0]).toBeLessThan(4.0);
        expect(Math.abs(snapDamped.electrons.vx[0] - -4.5)).toBeLessThan(1e-5);
      } finally {
        dampedVacGpu.destroy();
      }
    });
  });
});

describe('Tier 5 Adversarial: Esirkepov Discrete Charge Conservation Under Pathological Trajectories', () => {
  it('satisfies exact integer charge continuity (d_t rho + div J = 0) for stationary particles', async () => {
    await withValidationScope(device, async () => {
      const scene = mixedScene(123);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      const dep = await DepositStage.create(gpu.state);

      try {
        const nx = state.grid.nx;
        const ny = state.grid.ny;
        const nEx = nx * (ny + 1);
        const nEy = (nx + 1) * ny;
        const rhoBase = nEx + nEy;

        const P0ex = state.electrons.x.slice();
        const P0ey = state.electrons.y.slice();
        const P0nx = state.nuclei.x.slice();
        const P0ny = state.nuclei.y.slice();

        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: P0nx,
          nucleusY: P0ny,
        });
        gpu.state.runPass((pass) => dep.encodeParticles(pass));
        const a0 = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));

        expectPositiveNorm('stationary rho accumulator', a0.subarray(rhoBase));
        for (let i = 0; i < nEx; i++) {
          expect(a0[i]).toBe(0);
        }
        for (let i = 0; i < nEy; i++) {
          expect(a0[nEx + i]).toBe(0);
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('satisfies exact integer charge continuity under diagonal sub-grid edge grazing', async () => {
    await withValidationScope(device, async () => {
      const scene = mixedScene(456);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      const dep = await DepositStage.create(gpu.state);

      try {
        const nx = state.grid.nx;
        const ny = state.grid.ny;
        const nEx = nx * (ny + 1);
        const nEy = (nx + 1) * ny;
        const rhoBase = nEx + nEy;

        const P0ex = state.electrons.x.slice();
        const P0ey = state.electrons.y.slice();
        const P1ex = state.electrons.x.slice();
        const P1ey = state.electrons.y.slice();

        P0ex[0] = 5.0;
        P0ey[0] = 5.0;
        P1ex[0] = 5.48;
        P1ey[0] = 5.48;

        state.electrons.x.set(P0ex);
        state.electrons.y.set(P0ey);
        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: state.nuclei.x,
          nucleusY: state.nuclei.y,
        });
        gpu.state.runPass((pass) => dep.encodeParticles(pass));
        const a0 = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));

        gpu.state.clearBuffer(gpu.state.buffers.accum);
        state.electrons.x.set(P1ex);
        state.electrons.y.set(P1ey);
        gpu.state.uploadParticles(state, {
          electronX: P0ex,
          electronY: P0ey,
          nucleusX: state.nuclei.x,
          nucleusY: state.nuclei.y,
        });
        gpu.state.runPass((pass) => dep.encodeParticles(pass));
        const a1 = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));

        expectPositiveNorm('grazing J accumulator', a1.subarray(0, rhoBase));
        let continuityMismatches = 0;
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            const rhoIdx = rhoBase + j * (nx + 1) + i;
            const rho0 = a0[rhoIdx];
            const rho1 = a1[rhoIdx];

            const jxCurr = i < nx ? a1[j * nx + i] : 0;
            const jxPrev = i > 0 ? a1[j * nx + (i - 1)] : 0;

            const jyCurr = j < ny ? a1[nEx + j * (nx + 1) + i] : 0;
            const jyPrev = j > 0 ? a1[nEx + (j - 1) * (nx + 1) + i] : 0;

            const residue = rho1 - rho0 + (jxCurr - jxPrev) + (jyCurr - jyPrev);
            if (residue !== 0) {
              continuityMismatches++;
            }
          }
        }
        expect(continuityMismatches).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });
});

describe('Tier 5 Adversarial: Potential Relaxation Stability & Incremental Coupling', () => {
  it('remains stable under high supply voltage (|V| = 20 V) and extreme space charge', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(4);
      const state = buildSimState(scene, { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.setSource(20.0, true);
        gpu.step(50);

        const phiArr = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
        expectPositiveNorm('phiArr at 20V', phiArr);

        let maxPhi = 0;
        for (let i = 0; i < phiArr.length; i++) {
          const val = phiArr[i];
          expect(Number.isFinite(val)).toBe(true);
          if (Math.abs(val) > maxPhi) maxPhi = Math.abs(val);
        }
        expect(maxPhi).toBeGreaterThan(5.0);

        const fieldArr = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.fieldEB));
        expectPositiveNorm('fieldArr at 20V', fieldArr);
        for (let i = 0; i < fieldArr.length; i++) {
          expect(Number.isFinite(fieldArr[i])).toBe(true);
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('preserves rotational Faraday magnetic induction under repeated potential coupling', async () => {
    await withValidationScope(device, async () => {
      const scene = metalBlockScene();
      scene.fieldBoundary = 'conducting';
      const state = buildSimState(scene, { heatExchangeRate: 0, coreRadius: 0.5 });

      for (let j = 0; j < state.grid.ny; j++) {
        for (let i = 0; i < state.grid.nx; i++) {
          const idx = state.grid.indexBz(i, j);
          const r2 = (i - state.grid.nx / 2) ** 2 + (j - state.grid.ny / 2) ** 2;
          state.grid.bz[idx] = Math.exp(-r2 / 16.0);
        }
      }

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const bzBefore = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.fieldEB));
        const bzOffset = gpu.state.layout.nEx + gpu.state.layout.nEy;

        let maxBz0 = 0;
        for (let i = 0; i < gpu.state.layout.nBz; i++) {
          const b = Math.abs(bzBefore[bzOffset + i]);
          if (b > maxBz0) maxBz0 = b;
        }
        expectPositiveNorm('maxBz0', maxBz0);
        expect(maxBz0).toBeGreaterThan(0.5);

        gpu.step(30);

        const bzAfter = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.fieldEB));

        let maxBzA = 0;
        for (let i = 0; i < gpu.state.layout.nBz; i++) {
          const b = Math.abs(bzAfter[bzOffset + i]);
          if (b > maxBzA) maxBzA = b;
        }

        expectPositiveNorm('maxBzA', maxBzA);
        expect(maxBzA).toBeGreaterThan(0.05);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('preserves energy conservation (<= 2% drift over 500 steps) in closed conducting box', async () => {
    await withValidationScope(device, async () => {
      const scene = metalBlockScene();
      scene.fieldBoundary = 'conducting';
      const state = buildSimState(scene, { heatExchangeRate: 0 });
      const ctx = evaluatorContext(state);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        const snap0 = await gpu.readSnapshot();
        const e0 = snapshotEnergy(snap0, ctx).total;
        expectPositiveNorm('initial energy e0', e0);

        gpu.step(500);
        const snap1 = await gpu.readSnapshot();
        const e1 = snapshotEnergy(snap1, ctx).total;

        const drift = Math.abs(e1 / e0 - 1);
        expect(drift).toBeLessThan(0.02);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('converges stably on extreme non-square geometry (60x4 and 4x60) under potential relaxation', async () => {
    await withValidationScope(device, async () => {
      // 1. Wide narrow scene: 60 x 4
      const wideScene = createScene(60, 4, 11);
      paintRect(wideScene, 2, 1, 6, 3, MaterialCode.ContactMinus);
      paintRect(wideScene, 6, 1, 54, 3, MaterialCode.Metal);
      paintRect(wideScene, 54, 1, 58, 3, MaterialCode.ContactPlus);

      const wideState = buildSimState(wideScene, { coreRadius: 0.5 });
      wideState.scene.source = { voltage: 5.0, on: true };
      syncElectrodes(wideState);
      const wideGpu = await WebGPUEngine.create(device, wideState);

      try {
        wideGpu.setSource(5.0, true);
        wideGpu.step(20);

        const phiArr = new Float32Array(await wideGpu.state.readBuffer(wideGpu.state.buffers.phi));
        expectPositiveNorm('wide phiArr', phiArr);
        for (let i = 0; i < phiArr.length; i++) {
          expect(Number.isFinite(phiArr[i])).toBe(true);
        }
      } finally {
        wideGpu.destroy();
      }

      // 2. Tall narrow scene: 4 x 60
      const tallScene = createScene(4, 60, 22);
      paintRect(tallScene, 1, 2, 3, 6, MaterialCode.ContactMinus);
      paintRect(tallScene, 1, 6, 3, 54, MaterialCode.Metal);
      paintRect(tallScene, 1, 54, 3, 58, MaterialCode.ContactPlus);

      const tallState = buildSimState(tallScene, { coreRadius: 0.5 });
      tallState.scene.source = { voltage: 5.0, on: true };
      syncElectrodes(tallState);
      const tallGpu = await WebGPUEngine.create(device, tallState);

      try {
        tallGpu.setSource(5.0, true);
        tallGpu.step(20);

        const phiArr = new Float32Array(await tallGpu.state.readBuffer(tallGpu.state.buffers.phi));
        expectPositiveNorm('tall phiArr', phiArr);
        for (let i = 0; i < phiArr.length; i++) {
          expect(Number.isFinite(phiArr[i])).toBe(true);
        }
      } finally {
        tallGpu.destroy();
      }
    });
  });

  it('preserves discrete Gauss law, rho_pad + q_free consistency, and zero monopole current jumps across high-voltage PadReservoirStage swaps', async () => {
    await withValidationScope(device, async () => {
      const scene = loopWithSwitchScene(777);
      const state = buildSimState(scene, { coreRadius: 0.5 });
      const gpu = await WebGPUEngine.create(device, state);

      try {
        gpu.setSource(12.0, true);
        gpu.step(1);
        const snap1 = await gpu.readSnapshot();
        state.grid.ex.set(snap1.ex);
        state.grid.ey.set(snap1.ey);
        state.grid.rho.set(snap1.rho);
        const g1 = gaussError(state.grid);
        expect(g1).toBeLessThan(0.05);

        gpu.step(29);

        const snap = await gpu.readSnapshot();
        const rhoFull = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.rho));
        const nRho = state.grid.rho.length;
        expectPositiveNorm('high-voltage reservoir transfers', snap.stepState.transfers);

        state.grid.ex.set(snap.ex);
        state.grid.ey.set(snap.ey);
        state.grid.rho.set(snap.rho);
        expect(gaussError(state.grid)).toBeLessThanOrEqual(g1 + 1e-3);
        expect(Math.abs(snapshotTotalCharge(snap))).toBeLessThan(1e-4);

        let sumQFree = 0;
        let activeFree = 0;
        for (let idx = 0; idx < nRho; idx++) {
          expect(rhoFull[nRho + idx]!).toBeGreaterThanOrEqual(-1e-6);
          sumQFree += rhoFull[nRho + idx]!;
        }
        for (let i = 0; i < snap.electrons.bound.length; i++) {
          if (snap.electrons.bound[i] === 0) activeFree++;
        }
        expect(Math.abs(sumQFree - activeFree)).toBeLessThan(1e-3);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles 100 consecutive grazing boundary reflections without energy drift or spatial leakage', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 12, 88);
      paintRect(scene, 0, 0, 12, 12, MaterialCode.Metal);
      const state = buildSimState(scene, {
        heatExchangeRate: 0,
        coreRepulsion: 0,
        fermiPressure: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 1.0;
      state.electrons.y[0] = 1.0;
      state.electrons.vx[0] = 2.0;
      state.electrons.vy[0] = 2.0;

      const relKe = (vx: number, vy: number): number => {
        const v2 = vx * vx + vy * vy;
        const g = 1 / Math.sqrt(1 - v2 / (state.world.c * state.world.c));
        return (g * g * state.world.electronMass * v2) / (g + 1);
      };
      const initialEk = relKe(state.electrons.vx[0], state.electrons.vy[0]);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let step = 0; step < 100; step++) {
          gpu.runStages(['push']);
        }

        const snap = await gpu.readSnapshot();
        const x = snap.electrons.x[0];
        const y = snap.electrons.y[0];
        const vx = snap.electrons.vx[0];
        const vy = snap.electrons.vy[0];

        expect(x).toBeGreaterThanOrEqual(0.0);
        expect(x).toBeLessThan(12.0);
        expect(y).toBeGreaterThanOrEqual(0.0);
        expect(y).toBeLessThan(12.0);

        const finalEk = relKe(vx, vy);
        expectPositiveNorm('finalEk', finalEk);
        expect(Math.abs(finalEk - initialEk)).toBeLessThan(1e-3);
      } finally {
        gpu.destroy();
      }
    });
  });
});
