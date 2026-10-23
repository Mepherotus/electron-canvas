import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { mixedScene } from './helpers/scenes.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { Engine } from '../../src/sim/engine.js';
import { FieldGrid } from '../../src/sim/field.js';
import { depositCharge, depositCurrent, depositSegment } from '../../src/sim/deposit.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { DepositStage } from '../../src/webgpu/stages/deposit.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('DepositStage', () => {
  it('conserves integer charge continuity exactly under random and long moves', async () => {
    const cpu = new Engine(mixedScene(42));
    const gpu = await WebGPUEngine.create(device, cpu);
    const dep = await DepositStage.create(gpu.state);

    try {
      const W = cpu.scene.width;
      const H = cpu.scene.height;
      const nx = cpu.grid.nx;
      const ny = cpu.grid.ny;
      const nEx = cpu.grid.nx * (cpu.grid.ny + 1);
      const nEy = (cpu.grid.nx + 1) * cpu.grid.ny;
      const CHARGE_SCALE = 131072;

      // P0 initial positions
      const P0ex = cpu.electrons.x.slice();
      const P0ey = cpu.electrons.y.slice();
      const P0nx = cpu.nuclei.x.slice();
      const P0ny = cpu.nuclei.y.slice();

      // P1 displaced positions
      const rng = mulberry32(12345);
      const P1ex = new Float32Array(cpu.electrons.count);
      const P1ey = new Float32Array(cpu.electrons.count);
      for (let i = 0; i < cpu.electrons.count; i++) {
        const dx = (rng() * 2 - 1) * 0.1;
        const dy = (rng() * 2 - 1) * 0.1;
        P1ex[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + dx));
        P1ey[i] = Math.min(H - 0.01, Math.max(0.01, P0ey[i] + dy));
      }
      // Ten electrons make long moves of +3 sites in x
      const longCount = Math.min(10, cpu.electrons.count);
      for (let i = 0; i < longCount; i++) {
        P1ex[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + 3.0));
      }

      const P1nx = new Float32Array(cpu.nuclei.count);
      const P1ny = new Float32Array(cpu.nuclei.count);
      for (let k = 0; k < cpu.nuclei.count; k++) {
        const dx = (rng() * 2 - 1) * 0.1;
        const dy = (rng() * 2 - 1) * 0.1;
        P1nx[k] = Math.min(W - 0.01, Math.max(0.01, P0nx[k] + dx));
        P1ny[k] = Math.min(H - 0.01, Math.max(0.01, P0ny[k] + dy));
      }

      // 1. Upload P0 with old = P0 (no motion), run encodeParticles, read a0
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: P0nx,
        nucleusY: P0ny,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a0Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a0 = new Int32Array(a0Buf);

      // Verify total charge exact in a0
      let totalRho0 = 0;
      const rhoBase = nEx + nEy;
      const nRho = (nx + 1) * (ny + 1);
      for (let idx = 0; idx < nRho; idx++) {
        totalRho0 += a0[rhoBase + idx];
      }
      let sumNucleiQ = 0;
      for (let k = 0; k < cpu.nuclei.count; k++) {
        sumNucleiQ += cpu.nuclei.charge[k];
      }
      const expectedCharge = CHARGE_SCALE * (sumNucleiQ - cpu.electrons.count);
      expect(totalRho0).toBe(expectedCharge);

      // 2. Clear accum, write P1 into cpu arrays, upload with old = P0, run encodeParticles, read a1
      gpu.state.clearBuffer(gpu.state.buffers.accum);
      cpu.electrons.x.set(P1ex);
      cpu.electrons.y.set(P1ey);
      cpu.nuclei.x.set(P1nx);
      cpu.nuclei.y.set(P1ny);
      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: P0nx,
        nucleusY: P0ny,
      });
      gpu.state.runPass((pass) => dep.encodeParticles(pass));
      const a1Buf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const a1 = new Int32Array(a1Buf);

      // 3. Check discrete continuity at every grid node:
      // (rho1 - rho0)(i, j) + Jx(i, j) - Jx(i - 1, j) + Jy(i, j) - Jy(i, j - 1) === 0
      let mismatches = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const rhoIdx = rhoBase + j * (nx + 1) + i;
          const rho0 = a0[rhoIdx];
          const rho1 = a1[rhoIdx];

          const jxCurr = (i < nx) ? a1[j * nx + i] : 0;
          const jxPrev = (i > 0) ? a1[j * nx + (i - 1)] : 0;

          const jyCurr = (j < ny) ? a1[nEx + j * (nx + 1) + i] : 0;
          const jyPrev = (j > 0) ? a1[nEx + (j - 1) * (nx + 1) + i] : 0;

          const continuity = (rho1 - rho0) + (jxCurr - jxPrev) + (jyCurr - jyPrev);
          if (continuity !== 0) {
            mismatches++;
          }
        }
      }
      expect(mismatches).toBe(0);

      // 4. Test convert and comparison against CPU reference
      const refGrid = new FieldGrid(W, H, cpu.world, 'absorbing');
      const maxStep = 0.49 * cpu.world.dx;
      const dt = cpu.world.dt;
      for (let i = 0; i < cpu.electrons.count; i++) {
        const x0 = P0ex[i];
        const y0 = P0ey[i];
        const x1 = P1ex[i];
        const y1 = P1ey[i];
        if (Math.abs(x1 - x0) >= maxStep || Math.abs(y1 - y0) >= maxStep) {
          depositSegment(refGrid, x0, y0, x1, y1, -1, dt);
        } else {
          depositCurrent(refGrid, x0, y0, x1, y1, -1, dt);
        }
      }
      for (let k = 0; k < cpu.nuclei.count; k++) {
        const q = cpu.nuclei.charge[k];
        if (q === 0) continue;
        const x0 = P0nx[k];
        const y0 = P0ny[k];
        const x1 = P1nx[k];
        const y1 = P1ny[k];
        if (Math.abs(x1 - x0) >= maxStep || Math.abs(y1 - y0) >= maxStep) {
          depositSegment(refGrid, x0, y0, x1, y1, q, dt);
        } else {
          depositCurrent(refGrid, x0, y0, x1, y1, q, dt);
        }
      }
      for (let k = 0; k < cpu.nuclei.count; k++) {
        depositCharge(refGrid, P1nx[k], P1ny[k], cpu.nuclei.charge[k]);
      }
      for (let i = 0; i < cpu.electrons.count; i++) {
        depositCharge(refGrid, P1ex[i], P1ey[i], -1);
      }

      gpu.state.runPass((pass) => dep.encodeConvert(pass));

      // Check accum is zeroed
      const accumZeroed = new Int32Array(await gpu.state.readBuffer(gpu.state.buffers.accum));
      for (let i = 0; i < accumZeroed.length; i++) {
        expect(accumZeroed[i]).toBe(0);
      }

      // Check J and rho values match CPU within snapping error
      const fieldJBuf = await gpu.state.readBuffer(gpu.state.buffers.fieldJ);
      const rhoBuf = await gpu.state.readBuffer(gpu.state.buffers.rho);
      const jxGpu = new Float32Array(fieldJBuf, 0, nEx);
      const jyGpu = new Float32Array(fieldJBuf, nEx * 4, nEy);
      const rhoGpu = new Float32Array(rhoBuf, 0, nRho);

      let sumDiffJx = 0;
      let sumCpuJx = 0;
      for (let i = 0; i < nEx; i++) {
        sumDiffJx += Math.abs(jxGpu[i] - refGrid.jx[i]);
        sumCpuJx += Math.abs(refGrid.jx[i]);
      }
      expect(sumCpuJx).toBeGreaterThan(0);
      expect(sumDiffJx / sumCpuJx).toBeLessThan(0.08);

      let sumDiffJy = 0;
      let sumCpuJy = 0;
      for (let i = 0; i < nEy; i++) {
        sumDiffJy += Math.abs(jyGpu[i] - refGrid.jy[i]);
        sumCpuJy += Math.abs(refGrid.jy[i]);
      }
      expect(sumCpuJy).toBeGreaterThan(0);
      expect(sumDiffJy / sumCpuJy).toBeLessThan(0.08);

      let maxDiffRho = 0;
      for (let i = 0; i < nRho; i++) {
        const d = Math.abs(rhoGpu[i] - refGrid.rho[i]);
        if (d > maxDiffRho) maxDiffRho = d;
      }
      const dx = cpu.world.dx;
      expect(maxDiffRho * dx * dx).toBeLessThanOrEqual(5 * (2 / 256));
    } finally {
      gpu.destroy();
    }
  });

  it('keeps accumulator values well within 32-bit integer headroom on dense scenes', async () => {
    const denseScene = createScene(34, 34, 1);
    paintRect(denseScene, 2, 2, 32, 32, MaterialCode.Insulator);
    const cpu = new Engine(denseScene);
    const gpu = await WebGPUEngine.create(device, cpu);
    const dep = await DepositStage.create(gpu.state);

    try {
      const W = cpu.scene.width;
      const H = cpu.scene.height;
      const P0ex = cpu.electrons.x.slice();
      const P0ey = cpu.electrons.y.slice();
      const P0nx = cpu.nuclei.x.slice();
      const P0ny = cpu.nuclei.y.slice();

      const rng = mulberry32(9999);
      for (let i = 0; i < cpu.electrons.count; i++) {
        cpu.electrons.x[i] = Math.min(W - 0.01, Math.max(0.01, P0ex[i] + (rng() * 2 - 1) * 0.3));
        cpu.electrons.y[i] = Math.min(H - 0.01, Math.max(0.01, P0ey[i] + (rng() * 2 - 1) * 0.3));
      }
      for (let k = 0; k < cpu.nuclei.count; k++) {
        cpu.nuclei.x[k] = Math.min(W - 0.01, Math.max(0.01, P0nx[k] + (rng() * 2 - 1) * 0.3));
        cpu.nuclei.y[k] = Math.min(H - 0.01, Math.max(0.01, P0ny[k] + (rng() * 2 - 1) * 0.3));
      }

      gpu.state.uploadParticles(cpu, {
        electronX: P0ex,
        electronY: P0ey,
        nucleusX: P0nx,
        nucleusY: P0ny,
      });

      gpu.state.runPass((pass) => dep.encodeParticles(pass));

      const accumBuf = await gpu.state.readBuffer(gpu.state.buffers.accum);
      const accum = new Int32Array(accumBuf);

      let maxAbsAccum = 0;
      for (let i = 0; i < accum.length; i++) {
        const val = Math.abs(accum[i]);
        if (val > maxAbsAccum) {
          maxAbsAccum = val;
        }
      }

      // Max accumulator value must stay well below 2^29 (536870912)
      expect(maxAbsAccum).toBeGreaterThan(0);
      expect(maxAbsAccum).toBeLessThan(536870912);
    } finally {
      gpu.destroy();
    }
  });

  it('runs deposit stage via WebGPUEngine.runStages', async () => {
    const cpu = new Engine(mixedScene(77));
    const gpu = await WebGPUEngine.create(device, cpu);

    try {
      gpu.runStages(['deposit']);
      const snap = await gpu.readSnapshot();
      expect(snap.rho.length).toBe(cpu.grid.rho.length);
      expect(snap.jx.length).toBe(cpu.grid.jx.length);
    } finally {
      gpu.destroy();
    }
  });
});
