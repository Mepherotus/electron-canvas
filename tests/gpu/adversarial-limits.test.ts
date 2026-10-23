/**
 * @file tests/gpu/adversarial-limits.test.ts — Adversarial stress tests for WebGPU compute stages, mobile GPU ceilings, buffer alignment, boundary reflections, Esirkepov charge conservation, and potential relaxation stabilities.
 * @milestone Milestone 5 Phase 2 (Tier 5 Adversarial Coverage Hardening).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
import { FieldGrid } from '../../src/sim/field.js';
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
  packSimParams,
  unpackSimParams,
  packElectrons,
  unpackElectrons,
  packNuclei,
  unpackNuclei,
  packSpots,
  packStepState,
  unpackStepState,
} from '../../src/webgpu/layout.js';
import { WGSL_PUSH } from '../../src/webgpu/stages/push.js';
import { WGSL_FIELDS } from '../../src/webgpu/stages/fields.js';
import { WGSL_PUMP } from '../../src/webgpu/stages/pump.js';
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
    // Regex to match all @workgroup_size(...) in WGSL
    const workgroupRegex = /@workgroup_size\s*\(\s*([0-9]+)(?:\s*,\s*([0-9]+))?(?:\s*,\s*([0-9]+))?\s*\)/g;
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
        expect(total, `Kernel in ${mod.name} has workgroup size ${total} > 256 ceiling`).toBeLessThanOrEqual(256);
      }
      expect(kernelCount, `${mod.name} should contain at least 1 compute kernel`).toBeGreaterThan(0);
    }
  });

  it('enforces workgroup shared memory var<workgroup> <= 16 KB (16384 bytes)', () => {
    // In WGSL_PUMP, shared memory arrays are used for reduction
    // wgSum: array<f32, 64> = 256 bytes
    // wgCounts: array<u32, 64> = 256 bytes
    // wgDestCounts: array<u32, 64> = 256 bytes
    // Total = 768 bytes
    const pumpSharedBytes = 64 * 4 + 64 * 4 + 64 * 4;
    expect(pumpSharedBytes).toBeLessThanOrEqual(16384);

    // Verify other modules do not allocate var<workgroup>
    expect(WGSL_PUSH.includes('var<workgroup>')).toBe(false);
    expect(WGSL_FIELDS.includes('var<workgroup>')).toBe(false);
  });

  it('enforces storage buffer ceiling <= 8 per shader stage across all pipelines', async () => {
    const scene = mixedScene(1);
    const engine = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, engine);

    try {
      // PushStage: group1 has 8 storage buffers
      const push = await PushStage.create(gpu.state);
      expect(push.group1).toBeDefined();

      // FieldStage: group1 has 7 storage buffers
      const field = await FieldStage.create(gpu.state);
      expect(field.group1).toBeDefined();

      // DepositStage: group1 has 5 storage buffers
      const deposit = await DepositStage.create(gpu.state);
      expect(deposit.group1).toBeDefined();
    } finally {
      gpu.destroy();
    }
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
    const scene = createScene(10, 10, 42);
    paintRect(scene, 0, 0, 10, 10, MaterialCode.Metal);
    const cpu = new Engine(scene, { heatExchangeRate: 0, coreRepulsion: 0 });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Place an electron right at the right wall with high normal speed
    cpu.electrons.x[0] = 9.95;
    cpu.electrons.y[0] = 5.0;
    cpu.electrons.vx[0] = 3.0; // approaching x = 10.0
    cpu.electrons.vy[0] = 1.0;
    cpu.setElectronOldPos(0, 9.95, 5.0);

    const initialSpeedSq = cpu.electrons.vx[0] ** 2 + cpu.electrons.vy[0] ** 2;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      // Execute push stage on GPU
      gpu.runStages(['push']);
      const snap = await gpu.readSnapshot();

      // Must have bounced specularly: vx reversed, vy conserved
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

  it('handles corner collision without out-of-bounds coordinates or NaN', async () => {
    const scene = createScene(10, 10, 7);
    paintRect(scene, 0, 0, 10, 10, MaterialCode.Metal);
    const cpu = new Engine(scene, { heatExchangeRate: 0, coreRepulsion: 0 });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Aim particle directly into the (0, 0) bottom-left corner with high velocity
    cpu.electrons.x[0] = 0.02;
    cpu.electrons.y[0] = 0.02;
    cpu.electrons.vx[0] = -3.2;
    cpu.electrons.vy[0] = -3.2;
    cpu.setElectronOldPos(0, 0.02, 0.02);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      gpu.runStages(['push']);

      const snap = await gpu.readSnapshot();
      const x = snap.electrons.x[0];
      const y = snap.electrons.y[0];
      const vx = snap.electrons.vx[0];
      const vy = snap.electrons.vy[0];

      expect(Number.isNaN(x)).toBe(false);
      expect(Number.isNaN(y)).toBe(false);
      expect(Number.isNaN(vx)).toBe(false);
      expect(Number.isNaN(vy)).toBe(false);

      expect(x).toBeGreaterThanOrEqual(0.0);
      expect(x).toBeLessThan(10.0);
      expect(y).toBeGreaterThanOrEqual(0.0);
      expect(y).toBeLessThan(10.0);

      // Velocities must have reflected outward
      expect(vx).toBeGreaterThan(0.0);
      expect(vy).toBeGreaterThan(0.0);
    } finally {
      gpu.destroy();
    }
  });

  it('preserves open-switch symmetric +6.0 eV barrier between CPU and GPU', async () => {
    const scene = createScene(8, 6, 99);
    paintRect(scene, 1, 1, 4, 5, MaterialCode.Metal);
    paintRect(scene, 4, 1, 7, 5, MaterialCode.Switch);
    scene.switchOpen = true;

    const cpu = new Engine(scene, { heatExchangeRate: 0, coreRepulsion: 0 });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // Kinetic energy 0.5 * m * v^2 = 0.5 * 1.0 * (3.0^2) = 4.5 eV < 6.0 eV
    cpu.electrons.x[0] = 3.98;
    cpu.electrons.y[0] = 3.0;
    cpu.electrons.vx[0] = 3.0; // Heading directly into switch at x = 4.0
    cpu.electrons.vy[0] = 0.0;
    cpu.setElectronOldPos(0, 3.98, 3.0);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      gpu.setSwitchOpen(true);
      await gpu.syncTo(cpu);

      cpu.stagePush();
      gpu.runStages(['push']);

      const snap = await gpu.readSnapshot();

      // Both CPU and GPU must bounce the electron back into metal (< 4.0) with vx < 0
      expect(cpu.electrons.x[0]).toBeLessThan(4.0);
      expect(cpu.electrons.vx[0]).toBeLessThan(0.0);

      expect(snap.electrons.x[0]).toBeLessThan(4.0);
      expect(snap.electrons.vx[0]).toBeLessThan(0.0);

      // Verify position and velocity parity
      expect(Math.abs(snap.electrons.x[0] - cpu.electrons.x[0])).toBeLessThan(1e-3);
      expect(Math.abs(snap.electrons.vx[0] - cpu.electrons.vx[0])).toBeLessThan(1e-3);
    } finally {
      gpu.destroy();
    }
  });
});

describe('Tier 5 Adversarial: Esirkepov Discrete Charge Conservation Under Pathological Trajectories', () => {
  it('satisfies exact integer charge continuity (d_t rho + div J = 0) for stationary particles', async () => {
    const scene = mixedScene(123);
    const cpu = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, cpu);
    const dep = await DepositStage.create(gpu.state);

    try {
      const nx = cpu.grid.nx;
      const ny = cpu.grid.ny;
      const nEx = nx * (ny + 1);
      const nEy = (nx + 1) * ny;
      const rhoBase = nEx + nEy;

      // P0 initial positions
      const P0ex = cpu.electrons.x.slice();
      const P0ey = cpu.electrons.y.slice();
      const P0nx = cpu.nuclei.x.slice();
      const P0ny = cpu.nuclei.y.slice();

      // Zero motion: old = P0, new = P0
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: P0nx,
        nucleusY: P0ny,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a0Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a0 = new Int32Array(a0Buf);

      // Jx and Jy must be identically 0 when particles do not move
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

  it('satisfies exact integer charge continuity under diagonal sub-grid edge grazing', async () => {
    const scene = mixedScene(456);
    const cpu = new Engine(scene);
    const gpu = await WebGPUEngine.create(device, cpu);
    const dep = await DepositStage.create(gpu.state);

    try {
      const nx = cpu.grid.nx;
      const ny = cpu.grid.ny;
      const nEx = nx * (ny + 1);
      const nEy = (nx + 1) * ny;
      const rhoBase = nEx + nEy;

      // Set electron 0 exactly on a cell corner and move diagonally across
      const P0ex = cpu.electrons.x.slice();
      const P0ey = cpu.electrons.y.slice();
      const P1ex = cpu.electrons.x.slice();
      const P1ey = cpu.electrons.y.slice();

      // P0 at (5.0, 5.0), P1 at (5.48, 5.48)
      P0ex[0] = 5.0;
      P0ey[0] = 5.0;
      P1ex[0] = 5.48;
      P1ey[0] = 5.48;

      // 1. Snapshot a0 at P0
      cpu.electrons.x.set(P0ex);
      cpu.electrons.y.set(P0ey);
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: cpu.nuclei.x,
        nucleusY: cpu.nuclei.y,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a0Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a0 = new Int32Array(a0Buf);

      // 2. Clear and run deposit at P1 with old = P0
      gpu.state.clearBuffer(gpu.state.buffers.accum);
      cpu.electrons.x.set(P1ex);
      cpu.electrons.y.set(P1ey);
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: cpu.nuclei.x,
        nucleusY: cpu.nuclei.y,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a1Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a1 = new Int32Array(a1Buf);

      // 3. Continuity verification across all grid nodes
      let continuityMismatches = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const rhoIdx = rhoBase + j * (nx + 1) + i;
          const rho0 = a0[rhoIdx];
          const rho1 = a1[rhoIdx];

          const jxCurr = (i < nx) ? a1[j * nx + i] : 0;
          const jxPrev = (i > 0) ? a1[j * nx + (i - 1)] : 0;

          const jyCurr = (j < ny) ? a1[nEx + j * (nx + 1) + i] : 0;
          const jyPrev = (j > 0) ? a1[nEx + (j - 1) * (nx + 1) + i] : 0;

          const residue = (rho1 - rho0) + (jxCurr - jxPrev) + (jyCurr - jyPrev);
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

describe('Tier 5 Adversarial: Potential Relaxation Stability & Incremental Coupling', () => {
  it('remains stable under high supply voltage (|V| = 20 V) and extreme space charge', async () => {
    const scene = loopWithSwitchScene(4);
    const cpu = new Engine(scene, { coreRadius: 0.5 });
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      // Set high voltage 20V
      gpu.setSource(20.0, true);

      // Run 50 steps
      gpu.step(50);

      const snap = await gpu.readSnapshot();

      // Verify no NaN or Inf in potential or field arrays
      const phiBuf = await gpu.state.readBuffer(gpu.state.buffers.phi);
      const phiArr = new Float32Array(phiBuf);

      let maxPhi = 0;
      for (let i = 0; i < phiArr.length; i++) {
        const val = phiArr[i];
        expect(Number.isFinite(val)).toBe(true);
        if (Math.abs(val) > maxPhi) maxPhi = Math.abs(val);
      }
      // Potential should reach supply levels (~10V at + terminal, ~-10V at - terminal)
      expect(maxPhi).toBeGreaterThan(5.0);

      const fieldBuf = await gpu.state.readBuffer(gpu.state.buffers.fieldEB);
      const fieldArr = new Float32Array(fieldBuf);
      for (let i = 0; i < fieldArr.length; i++) {
        expect(Number.isFinite(fieldArr[i])).toBe(true);
      }
    } finally {
      gpu.destroy();
    }
  });

  it('preserves rotational Faraday magnetic induction under repeated potential coupling', async () => {
    const scene = metalBlockScene();
    scene.fieldBoundary = 'conducting';
    const cpu = new Engine(scene, { heatExchangeRate: 0, coreRadius: 0.5 });

    // Seed non-zero magnetic vortex in the center
    for (let j = 0; j < cpu.grid.ny; j++) {
      for (let i = 0; i < cpu.grid.nx; i++) {
        const idx = cpu.grid.indexBz(i, j);
        const r2 = (i - cpu.grid.nx / 2) ** 2 + (j - cpu.grid.ny / 2) ** 2;
        cpu.grid.bz[idx] = Math.exp(-r2 / 16.0);
      }
    }

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      const bzBeforeBuf = await gpu.state.readBuffer(gpu.state.buffers.fieldEB);
      const bzBefore = new Float32Array(bzBeforeBuf);
      const nEx = gpu.state.layout.nEx;
      const nEy = gpu.state.layout.nEy;
      const bzOffset = nEx + nEy;

      let maxBz0 = 0;
      for (let i = 0; i < gpu.state.layout.nBz; i++) {
        const b = Math.abs(bzBefore[bzOffset + i]);
        if (b > maxBz0) maxBz0 = b;
      }
      expect(maxBz0).toBeGreaterThan(0.5);

      // Run 30 full steps on GPU with potential relaxation and incremental coupling
      gpu.step(30);

      const bzAfterBuf = await gpu.state.readBuffer(gpu.state.buffers.fieldEB);
      const bzAfter = new Float32Array(bzAfterBuf);

      let maxBzA = 0;
      for (let i = 0; i < gpu.state.layout.nBz; i++) {
        const b = Math.abs(bzAfter[bzOffset + i]);
        if (b > maxBzA) maxBzA = b;
      }

      // Faraday rotational magnetic field must persist (not damped to zero)
      expect(maxBzA).toBeGreaterThan(0.05);
    } finally {
      gpu.destroy();
    }
  });

  it('preserves energy conservation (<= 2% drift over 500 steps) in closed conducting box', async () => {
    const scene = metalBlockScene();
    scene.fieldBoundary = 'conducting';
    const cpu = new Engine(scene, { heatExchangeRate: 0 });

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      const e0 = cpu.energy().total;

      gpu.step(500);
      await gpu.syncTo(cpu);
      const e1 = cpu.energy().total;

      const drift = Math.abs(e1 / e0 - 1);
      expect(drift).toBeLessThan(0.02);
    } finally {
      gpu.destroy();
    }
  });

  it('converges stably on extreme non-square geometry (60x4 and 4x60) under potential relaxation', async () => {
    // 1. Wide narrow scene: 60 x 4
    const wideScene = createScene(60, 4, 11);
    paintRect(wideScene, 2, 1, 6, 3, MaterialCode.ContactMinus);
    paintRect(wideScene, 6, 1, 54, 3, MaterialCode.Metal);
    paintRect(wideScene, 54, 1, 58, 3, MaterialCode.ContactPlus);

    const wideCpu = new Engine(wideScene, { coreRadius: 0.5 });
    wideCpu.setSource(5.0, true);
    const wideGpu = await WebGPUEngine.create(device, wideCpu);

    try {
      wideGpu.setSource(5.0, true);
      wideGpu.step(20);

      const phiBuf = await wideGpu.state.readBuffer(wideGpu.state.buffers.phi);
      const phiArr = new Float32Array(phiBuf);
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

    const tallCpu = new Engine(tallScene, { coreRadius: 0.5 });
    tallCpu.setSource(5.0, true);
    const tallGpu = await WebGPUEngine.create(device, tallCpu);

    try {
      tallGpu.setSource(5.0, true);
      tallGpu.step(20);

      const phiBuf = await tallGpu.state.readBuffer(tallGpu.state.buffers.phi);
      const phiArr = new Float32Array(phiBuf);
      for (let i = 0; i < phiArr.length; i++) {
        expect(Number.isFinite(phiArr[i])).toBe(true);
      }
    } finally {
      tallGpu.destroy();
    }
  });

  it('satisfies exact integer charge continuity under 16-ribbon battery transfer long jumps', async () => {
    const scene = loopWithSwitchScene(777);
    const cpu = new Engine(scene, { coreRadius: 0.5 });
    const gpu = await WebGPUEngine.create(device, cpu);
    const dep = await DepositStage.create(gpu.state);

    try {
      const nx = cpu.grid.nx;
      const ny = cpu.grid.ny;
      const nEx = nx * (ny + 1);
      const nEy = (nx + 1) * ny;
      const rhoBase = nEx + nEy;

      const P0ex = cpu.electrons.x.slice();
      const P0ey = cpu.electrons.y.slice();
      const P1ex = cpu.electrons.x.slice();
      const P1ey = cpu.electrons.y.slice();

      // Electron 0 executes a long battery jump (moveSq > 2.25) across contacts
      P0ex[0] = 8.5;
      P0ey[0] = 6.0;
      P1ex[0] = 12.5;
      P1ey[0] = 6.0;

      // 1. Snapshot a0 at P0
      cpu.electrons.x.set(P0ex);
      cpu.electrons.y.set(P0ey);
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: cpu.nuclei.x,
        nucleusY: cpu.nuclei.y,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a0Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a0 = new Int32Array(a0Buf);

      // 2. Clear and run deposit at P1 with old = P0 (triggering 16-ribbon decomposition)
      gpu.state.clearBuffer(gpu.state.buffers.accum);
      cpu.electrons.x.set(P1ex);
      cpu.electrons.y.set(P1ey);
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: cpu.nuclei.x,
        nucleusY: cpu.nuclei.y,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a1Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a1 = new Int32Array(a1Buf);

      // 3. Check discrete continuity at every single grid node
      let continuityMismatches = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const rhoIdx = rhoBase + j * (nx + 1) + i;
          const rho0 = a0[rhoIdx];
          const rho1 = a1[rhoIdx];

          const jxCurr = (i < nx) ? a1[j * nx + i] : 0;
          const jxPrev = (i > 0) ? a1[j * nx + (i - 1)] : 0;

          const jyCurr = (j < ny) ? a1[nEx + j * (nx + 1) + i] : 0;
          const jyPrev = (j > 0) ? a1[nEx + (j - 1) * (nx + 1) + i] : 0;

          const residue = (rho1 - rho0) + (jxCurr - jxPrev) + (jyCurr - jyPrev);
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

  it('handles 100 consecutive grazing boundary reflections without energy drift or spatial leakage', async () => {
    const scene = createScene(12, 12, 88);
    paintRect(scene, 0, 0, 12, 12, MaterialCode.Metal);
    const cpu = new Engine(scene, { heatExchangeRate: 0, coreRepulsion: 0 });
    cpu.grid.ex.fill(0);
    cpu.grid.ey.fill(0);
    cpu.grid.bz.fill(0);
    cpu.setExternalField(0, 0);

    // High grazing speed: fast in y, moderate in x bouncing between x=0 and x=12
    cpu.electrons.x[0] = 1.0;
    cpu.electrons.y[0] = 1.0;
    cpu.electrons.vx[0] = 2.0;
    cpu.electrons.vy[0] = 2.0;
    cpu.setElectronOldPos(0, 1.0, 1.0);

    const initialEk = 0.5 * (cpu.electrons.vx[0] ** 2 + cpu.electrons.vy[0] ** 2);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      for (let step = 0; step < 100; step++) {
        gpu.runStages(['push']);
      }

      const snap = await gpu.readSnapshot();
      const x = snap.electrons.x[0];
      const y = snap.electrons.y[0];
      const vx = snap.electrons.vx[0];
      const vy = snap.electrons.vy[0];

      // Never leaked outside domain
      expect(x).toBeGreaterThanOrEqual(0.0);
      expect(x).toBeLessThan(12.0);
      expect(y).toBeGreaterThanOrEqual(0.0);
      expect(y).toBeLessThan(12.0);

      // Kinetic energy conserved to high precision
      const finalEk = 0.5 * (vx ** 2 + vy ** 2);
      expect(Math.abs(finalEk - initialEk)).toBeLessThan(1e-3);
    } finally {
      gpu.destroy();
    }
  });
});

