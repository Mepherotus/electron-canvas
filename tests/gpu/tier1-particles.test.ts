/**
 * @module tests/gpu/tier1-particles.test.ts — ADR-0021 Tier 1 Rank 2 analytical GPU verification for `PushStage`, `DepositStage`, and `WGSL_FIELD_SAMPLE` staggered interpolation.
 * @scope Verifies exact discrete Boris cyclotron gyration (`P1`, `P2`), `E x B` drift (`P4`, `S4`), pure-`E` acceleration (`P2`, `P3`, `P4`, `S4`), specular material/domain boundary reflections (`F1.1`, `F1.2`, `P5`, `P6`, `P7`), staggered `sampleE` / `sampleB` interpolation (`C1`, `C2`), and single-electron bilinear charge deposition (`D1`, `D2`).
 * @anti-scope Must never import `Engine`, lesson presets, or CPU force/deposit steppers.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual or zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox } from './helpers/microScenes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('Tier 1 Rank 2: Particle Push, Stagger, Boundary & Deposit Oracles', () => {
  it('Boris cyclotron gyration preserves speed and matches closed-form discrete rotation and radius', async () => {
    await withValidationScope(device, async () => {
      const dt = 0.02;
      const B = 2.5;
      const v0 = 1.0;
      const x0 = 8.0;
      const y0 = 8.0;

      const state = buildSimState(vacuumBox(16, 16), {
        dt,
        c: 5,
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(B);
      state.electrons.add(x0, y0, v0, 0);

      const th = 2 * Math.atan(0.5 * dt * B);
      const quarterSteps = Math.round(Math.PI / 2 / th);
      const fullSteps = Math.round((2 * Math.PI) / th);

      let exactX = x0;
      let exactY = y0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        for (let step = 1; step <= quarterSteps; step++) {
          gpu.runStages(['push']);
          exactX += dt * v0 * Math.cos(step * th);
          exactY += dt * v0 * Math.sin(step * th);
        }

        const snapQ = await gpu.readSnapshot();
        expectPositiveNorm('quarter-period vy', snapQ.electrons.vy[0]);
        expect(snapQ.electrons.vy[0]).toBeGreaterThan(0); // counter-clockwise in +Bz (kills P2)
        expect(Math.abs(snapQ.electrons.y[0] - y0 - v0 / B)).toBeLessThan(2 * dt);

        for (let step = quarterSteps + 1; step <= fullSteps; step++) {
          gpu.runStages(['push']);
          exactX += dt * v0 * Math.cos(step * th);
          exactY += dt * v0 * Math.sin(step * th);
        }

        const snapF = await gpu.readSnapshot();
        const vx = snapF.electrons.vx[0];
        const vy = snapF.electrons.vy[0];
        const speed = Math.hypot(vx, vy);
        expectPositiveNorm('full-period speed', speed);
        expect(Math.abs(speed - v0)).toBeLessThan(2e-6); // kills P1

        const expectedVx = v0 * Math.cos(fullSteps * th);
        const expectedVy = v0 * Math.sin(fullSteps * th);
        expect(Math.abs(vx - expectedVx)).toBeLessThan(1e-5);
        expect(Math.abs(vy - expectedVy)).toBeLessThan(1e-5);
        expect(Math.abs(snapF.electrons.x[0] - exactX)).toBeLessThan(1e-4);
        expect(Math.abs(snapF.electrons.y[0] - exactY)).toBeLessThan(1e-4);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('produces closed-form E x B drift velocity -Ex / Bz over 5 cyclotron periods via setExternalField', async () => {
    await withValidationScope(device, async () => {
      const dt = 0.02;
      const Ex = 0.1;
      const Bz = 1.0;
      const state = buildSimState(vacuumBox(16, 16), {
        dt,
        c: 5,
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(Bz);
      const y0 = 10.0;
      state.electrons.add(8.0, y0, 0, 0);

      const th = 2 * Math.atan(0.5 * dt * Bz);
      const steps = Math.round((5 * 2 * Math.PI) / th);

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setExternalField(Ex, 0);
        for (let step = 0; step < steps; step++) {
          gpu.runStages(['push']);
        }
        const snap = await gpu.readSnapshot();
        const meanVy = (snap.electrons.y[0] - y0) / (steps * dt);
        expectPositiveNorm('meanVy', meanVy);
        expect(Math.abs(meanVy - -0.1)).toBeLessThan(1e-3); // kills P4, S4
      } finally {
        gpu.destroy();
      }
    });
  });

  it('accelerates electron under pure E and reflects specularly at material (F1.1, F1.2) and domain boundaries', async () => {
    await withValidationScope(device, async () => {
      // 1. Pure E acceleration with B = 0 via setExternalField after create (kills P2, P3, P4, S4)
      const pureState = buildSimState(vacuumBox(12, 12), {
        dt: 0.05,
        c: 5,
        electronMass: 0.5,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      pureState.grid.ex.fill(0);
      pureState.grid.ey.fill(0);
      pureState.grid.bz.fill(0);
      pureState.electrons.add(6.0, 6.0, 1.0, -0.5);

      const pureGpu = await WebGPUEngine.create(device, pureState);
      try {
        pureGpu.setExternalField(2.0, 3.0);
        pureGpu.runStages(['push']);
        const snap = await pureGpu.readSnapshot();
        expectPositiveNorm('pure-E vx', snap.electrons.vx[0]);
        expect(Math.abs(snap.electrons.vx[0] - 0.8)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[0] - -0.8)).toBeLessThan(1e-6);
      } finally {
        pureGpu.destroy();
      }

      // 2. F1.1 & F1.2: Specular normal reversal, tangential preservation, and exact mirror position (kills P5, P6, P7)
      const bounceScene = createScene(12, 12, 2);
      paintRect(bounceScene, 4, 4, 8, 8, MaterialCode.Metal);
      const bounceState = buildSimState(bounceScene, {
        c: 10,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      bounceState.grid.ex.fill(0);
      bounceState.grid.ey.fill(0);
      bounceState.grid.bz.fill(0);
      bounceState.electrons.x[0] = 7.99;
      bounceState.electrons.y[0] = 6.0;
      bounceState.electrons.vx[0] = 1.0;
      bounceState.electrons.vy[0] = 0.5;

      const bounceGpu = await WebGPUEngine.create(device, bounceState);
      try {
        bounceGpu.runStages(['push']);
        const snap = await bounceGpu.readSnapshot();
        const dt = bounceState.world.dt;
        const expectedX = 2 * 8 - (7.99 + 1.0 * dt);
        expectPositiveNorm('reflected |vx|', snap.electrons.vx[0]);
        expect(Math.abs(snap.electrons.vx[0] - -1.0)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[0] - 0.5)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.x[0] - expectedX)).toBeLessThan(2e-6);
      } finally {
        bounceGpu.destroy();
      }

      // 3. Domain boundary reflection on all 4 walls
      const domScene = createScene(4, 4, 1);
      paintRect(domScene, 0, 0, 4, 4, MaterialCode.Metal);
      const domState = buildSimState(domScene, {
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      domState.grid.ex.fill(0);
      domState.grid.ey.fill(0);
      domState.grid.bz.fill(0);

      // Set 4 electrons near left, right, bottom, top domain walls
      domState.electrons.x[0] = 0.01;
      domState.electrons.y[0] = 2.0;
      domState.electrons.vx[0] = -3.0;
      domState.electrons.vy[0] = 0.4;

      domState.electrons.x[1] = 3.99;
      domState.electrons.y[1] = 2.0;
      domState.electrons.vx[1] = 3.0;
      domState.electrons.vy[1] = -0.4;

      domState.electrons.x[2] = 2.0;
      domState.electrons.y[2] = 0.01;
      domState.electrons.vx[2] = 0.3;
      domState.electrons.vy[2] = -3.0;

      domState.electrons.x[3] = 2.0;
      domState.electrons.y[3] = 3.99;
      domState.electrons.vx[3] = -0.3;
      domState.electrons.vy[3] = 3.0;

      const domGpu = await WebGPUEngine.create(device, domState);
      try {
        domGpu.runStages(['push']);
        const snap = await domGpu.readSnapshot();
        expectPositiveNorm('domain reflected vx[0]', snap.electrons.vx[0]);
        expect(Math.abs(snap.electrons.vx[0] - 3.0)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[0] - 0.4)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vx[1] - -3.0)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[1] - -0.4)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vx[2] - 0.3)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[2] - 3.0)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vx[3] - -0.3)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[3] - -3.0)).toBeLessThan(1e-6);
      } finally {
        domGpu.destroy();
      }
    });
  });

  it('samples staggered Ex and Bz at off-node coordinates and deposits exact bilinear electron charge', async () => {
    await withValidationScope(device, async () => {
      // 1. Staggered Ex = a * x at (5.3, 9.7) (kills C1)
      const exState = buildSimState(vacuumBox(16, 16), {
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      const { nx, ny, dx } = exState.grid;
      const a = 0.25;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          exState.grid.ex[j * nx + i] = a * (i + 0.5) * dx;
        }
      }
      const px = 5.3;
      const py = 9.7;
      exState.electrons.add(px, py, 0, 0);

      const exGpu = await WebGPUEngine.create(device, exState);
      try {
        exGpu.runStages(['push']);
        const snap = await exGpu.readSnapshot();
        const dvDt = snap.electrons.vx[0] / exState.world.dt;
        expectPositiveNorm('dvDt from staggered Ex', dvDt);
        expect(Math.abs(dvDt - -a * px)).toBeLessThan(1e-5);
      } finally {
        exGpu.destroy();
      }

      // 2. Staggered Bz = b * x at (5.3, 9.7) (kills C2)
      const bzState = buildSimState(vacuumBox(16, 16), {
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      const b = 0.3;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          bzState.grid.bz[j * nx + i] = b * (i + 0.5) * dx;
        }
      }
      bzState.electrons.add(px, py, 1.0, 0);

      const bzGpu = await WebGPUEngine.create(device, bzState);
      try {
        bzGpu.runStages(['push']);
        const snap = await bzGpu.readSnapshot();
        const angle = Math.atan2(snap.electrons.vy[0], snap.electrons.vx[0]);
        const expectedAngle = 2 * Math.atan(0.5 * bzState.world.dt * b * px);
        expectPositiveNorm('rotated angle from staggered Bz', angle);
        expect(Math.abs(angle - expectedAngle)).toBeLessThan(1e-6);
      } finally {
        bzGpu.destroy();
      }

      // 3. Single electron bilinear charge deposit at fx = 0.25, fy = 0.75 (kills D1, D2)
      const depState = buildSimState(vacuumBox(8, 8));
      const dNx = depState.grid.nx;
      const dDx = depState.grid.dx;
      const i0 = 4;
      const j0 = 6;
      const fx = 0.25;
      const fy = 0.75;
      depState.electrons.add((i0 + fx) * dDx, (j0 + fy) * dDx, 0, 0);

      const depGpu = await WebGPUEngine.create(device, depState);
      try {
        depGpu.runStages(['deposit']);
        const snap = await depGpu.readSnapshot();
        expectPositiveNorm('deposited rho', snap.rho);

        const dx2 = dDx * dDx;
        let sumQ = 0;
        for (let i = 0; i < snap.rho.length; i++) {
          sumQ += snap.rho[i] * dx2;
        }
        expect(Math.abs(sumQ - -1.0)).toBeLessThan(1e-5);

        const stride = dNx + 1;
        const q00 = snap.rho[j0 * stride + i0] * dx2;
        const q10 = snap.rho[j0 * stride + i0 + 1] * dx2;
        const q01 = snap.rho[(j0 + 1) * stride + i0] * dx2;
        const q11 = snap.rho[(j0 + 1) * stride + i0 + 1] * dx2;

        expect(Math.abs(q00 - -(1 - fx) * (1 - fy))).toBeLessThan(1e-4);
        expect(Math.abs(q10 - -fx * (1 - fy))).toBeLessThan(1e-4);
        expect(Math.abs(q01 - -(1 - fx) * fy)).toBeLessThan(1e-4);
        expect(Math.abs(q11 - -fx * fy)).toBeLessThan(1e-4);
      } finally {
        depGpu.destroy();
      }
    });
  });
});
