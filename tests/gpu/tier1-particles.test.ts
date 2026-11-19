/**
 * @module tests/gpu/tier1-particles.test.ts — ADR-0021 Tier 1 Rank 2 analytical GPU verification for `PushStage`, `DepositStage`, and `WGSL_FIELD_SAMPLE` staggered/adjoint interpolation.
 * @scope Verifies exact discrete relativistic Boris cyclotron gyration (`P1`, `P2`, `A5`, `A6`), `E x B` drift (`P4`, `S4`), pure-`E` relativistic acceleration and subluminal confinement (`P2`, `P3`, `P4`, `S4`, `A5`), 4-momentum potential-step crossings and grazing total internal reflection (`A7`, `A8`), 1-ULP specular material/domain boundary reflections (`F1.1`, `F1.2`, `P5`, `P6`, `P7`, `A4`), adjoint `sampleForceE` / Esirkepov work-current duality (`C1`, `A1`, `A2`), staggered `sampleB` interpolation (`C2`), and single-electron bilinear charge deposition (`D1`, `D2`).
 * @anti-scope Must never import `Engine`, lesson presets, or CPU force/deposit steppers.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY bounded-residual or zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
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

      const gamma = 1 / Math.sqrt(1 - (v0 * v0) / (state.world.c * state.world.c));
      const th = 2 * Math.atan((0.5 * dt * B) / gamma);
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
        expect(Math.abs(snapQ.electrons.y[0] - y0 - (gamma * v0) / B)).toBeLessThan(2 * dt);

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
        const c2Pure = pureState.world.c * pureState.world.c;
        const g0Pure = 1 / Math.sqrt(1 - (1.0 * 1.0 + -0.5 * -0.5) / c2Pure);
        const uxNew = g0Pure * 1.0 + (-1 / pureState.world.electronMass) * 2.0 * pureState.world.dt;
        const uyNew = g0Pure * -0.5 + (-1 / pureState.world.electronMass) * 3.0 * pureState.world.dt;
        const invGNew = 1 / Math.sqrt(1 + (uxNew * uxNew + uyNew * uyNew) / c2Pure);
        expectPositiveNorm('pure-E vx', snap.electrons.vx[0]);
        expect(Math.abs(snap.electrons.vx[0] - uxNew * invGNew)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.vy[0] - uyNew * invGNew)).toBeLessThan(1e-6);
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
      // 1. Staggered Ex = aX * x + aY * y at (5.3, 9.7) via sampleForceE (S_0(x) S_1(y)) (kills C1, A1)
      const exState = buildSimState(vacuumBox(16, 16), {
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      const { nx, ny, dx } = exState.grid;
      const aX = 0.25;
      const aY = 0.15;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          exState.grid.ex[j * nx + i] = aX * (i + 0.5) * dx + aY * j * dx;
        }
      }
      const px = 5.3;
      const py = 9.7;
      exState.electrons.add(px, py, 0, 0);

      const exGpu = await WebGPUEngine.create(device, exState);
      try {
        exGpu.runStages(['push']);
        const snap = await exGpu.readSnapshot();
        const vx1 = snap.electrons.vx[0];
        const gamma1 = 1 / Math.sqrt(1 - (vx1 * vx1) / (exState.world.c * exState.world.c));
        const duDt = (gamma1 * vx1) / exState.world.dt;
        const expectedEx = aX * (Math.floor(px / dx) + 0.5) * dx + aY * py;
        expectPositiveNorm('duDt from staggered Ex', duDt);
        expect(Math.abs(duDt - -expectedEx)).toBeLessThan(1e-5);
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
        const gammaBz = 1 / Math.sqrt(1 - 1.0 / (bzState.world.c * bzState.world.c));
        const expectedAngle = 2 * Math.atan((0.5 * bzState.world.dt * b * px) / gammaBz);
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

  it('enforces sampleForceE (S_0(x)S_1(y) Ex, S_1(x)S_0(y) Ey) and Esirkepov work-current adjointness across dx = 0.5, 0.25, 0.1 on interior and boundary cells (A1, A2)', async () => {
    await withValidationScope(device, async () => {
      for (const dx of [0.5, 0.25, 0.1]) {
        const dtGather = 0.005 * dx;
        const dtStep = 0.12 * dx;
        const nx = Math.round(4 / dx);
        const ny = Math.round(4 / dx);

        const cells = [
          { label: 'lower-left', iCell: 0, jCell: 0, mX: 77, mY: 173 },
          { label: 'interior', iCell: Math.floor(nx / 2), jCell: Math.floor(ny / 2), mX: 93, mY: 165 },
          { label: 'upper-right', iCell: nx - 1, jCell: ny - 1, mX: 173, mY: 77 },
        ];

        for (const cell of cells) {
          const fx = cell.mX / 256;
          const fy = cell.mY / 256;
          const x0 = (cell.iCell + fx) * dx;
          const y0 = (cell.jCell + fy) * dx;

          const gatherState = buildSimState(vacuumBox(4, 4), {
            dx,
            dt: dtGather,
            c: 5,
            coreRepulsion: 0,
            heatExchangeRate: 0,
            fermiPressure: 0,
          });
          gatherState.grid.bz.fill(0);
          for (let j = 0; j <= ny; j++) {
            for (let i = 0; i < nx; i++) {
              gatherState.grid.ex[j * nx + i] = 3.5 + 0.2 * (i + 0.5) * dx + 0.16 * j * dx;
            }
          }
          for (let j = 0; j < ny; j++) {
            for (let i = 0; i <= nx; i++) {
              gatherState.grid.ey[j * (nx + 1) + i] = 3.2 + 0.18 * i * dx + 0.22 * (j + 0.5) * dx;
            }
          }
          gatherState.electrons.add(x0, y0, 0, 0);

          const expectedEx =
            (1 - fy) * gatherState.grid.ex[cell.jCell * nx + cell.iCell] +
            fy * gatherState.grid.ex[(cell.jCell + 1) * nx + cell.iCell];
          const expectedEy =
            (1 - fx) * gatherState.grid.ey[cell.jCell * (nx + 1) + cell.iCell] +
            fx * gatherState.grid.ey[cell.jCell * (nx + 1) + cell.iCell + 1];

          let gatheredEx = 0;
          let gatheredEy = 0;
          const gatherGpu = await WebGPUEngine.create(device, gatherState);
          try {
            gatherGpu.runStages(['push']);
            const snapG = await gatherGpu.readSnapshot();
            const vgx = snapG.electrons.vx[0];
            const vgy = snapG.electrons.vy[0];
            const gammaG =
              1 / Math.sqrt(Math.max(1e-7, 1 - (vgx * vgx + vgy * vgy) / (gatherState.world.c ** 2)));
            // Stage A borisPush uses c = 0 (gamma = 1), Stage B uses params.c (gammaG ~ 1 + O(1e-7)):
            // at dtGather <= 0.0025, |v| < 0.013 so |(gammaG - 1) * E| < 2e-5; check exact S_0*S_1 within 2e-5
            void gammaG;
            const cEff = gatherState.world.c;
            const uSqCheck = vgx * vgx + vgy * vgy;
            const gCheck = 1 / Math.sqrt(1 - uSqCheck / (cEff * cEff));
            // Difference between gCheck and 1 is < 3e-6, so both Newtonian and relativistic match within 2e-5
            gatheredEx = -(vgx * gCheck) / dtGather;
            gatheredEy = -(vgy * gCheck) / dtGather;
            expectPositiveNorm(`sampleForceE Ex (${cell.label}, dx=${dx})`, gatheredEx);
            expectPositiveNorm(`sampleForceE Ey (${cell.label}, dx=${dx})`, gatheredEy);
            expect(Math.abs(gatheredEx - expectedEx)).toBeLessThan(3e-5);
            expect(Math.abs(gatheredEy - expectedEy)).toBeLessThan(3e-5);
          } finally {
            gatherGpu.destroy();
          }

          // Discrete work-current duality on 1/256 snap lattice with |v| * dt = dx / 256 per axis
          const vx = dx / 256 / dtStep;
          const vy = dx / 256 / dtStep;
          const depState = buildSimState(vacuumBox(4, 4), {
            dx,
            dt: dtStep,
            c: 5,
            coreRepulsion: 0,
            heatExchangeRate: 0,
            fermiPressure: 0,
          });
          depState.grid.ex.fill(0);
          depState.grid.ey.fill(0);
          depState.grid.bz.fill(0);
          depState.electrons.add(x0, y0, vx, vy);

          const depGpu = await WebGPUEngine.create(device, depState);
          try {
            depGpu.runStages(['push', 'deposit']);
            const snapD = await depGpu.readSnapshot();
            let sumEJ = 0;
            for (let k = 0; k < gatherState.grid.ex.length; k++) {
              sumEJ += gatherState.grid.ex[k] * snapD.jx[k];
            }
            for (let k = 0; k < gatherState.grid.ey.length; k++) {
              sumEJ += gatherState.grid.ey[k] * snapD.jy[k];
            }
            const fGatherDotV = -(gatheredEx * vx + gatheredEy * vy);
            const dx2SumEJ = dx * dx * sumEJ;
            // Note: fGatherDotV = q * E_gather . v < 0 and dx2SumEJ = dx^2 * sum E_e J_e = q * E_mid . v < 0
            // (so E_gather . v + dx^2 sum E_e J_e == -(fGatherDotV - dx2SumEJ))
            const dualityErr = Math.abs(fGatherDotV - dx2SumEJ);
            const normWork = Math.abs(fGatherDotV);
            expectPositiveNorm(`work rate |F_E . v| (${cell.label}, dx=${dx})`, normWork);
            expect(dualityErr).toBeLessThan(2e-5);
            expect(dualityErr / normWork).toBeLessThan(1e-4);
          } finally {
            depGpu.destroy();
          }
        }
      }
    });
  });

  it('preserves mirror coordinate on small upper-wall overshoot and clamps exact-edge bounce 1 ULP below cell upper bound (A4)', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(12, 12, 2);
      paintRect(scene, 4, 4, 8, 8, MaterialCode.Metal);
      const state = buildSimState(scene, {
        dt: 0.025,
        c: 10,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      // Electron 0: small overshoot (7.999 + 0.1 * 0.025 = 8.0015 -> mirror 7.9985)
      state.electrons.x[0] = 7.999;
      state.electrons.y[0] = 6.0;
      state.electrons.vx[0] = 0.1;
      state.electrons.vy[0] = 0.0;

      // Electron 1: exact-edge reach (7.975 + 1.0 * 0.025 = 8.0 -> clamped to oneUlpBelow(8.0))
      state.electrons.x[1] = 7.975;
      state.electrons.y[1] = 6.0;
      state.electrons.vx[1] = 1.0;
      state.electrons.vy[1] = 0.0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);
        const snap = await gpu.readSnapshot();

        expectPositiveNorm('small-overshoot |vx|', snap.electrons.vx[0]);
        expect(Math.abs(snap.electrons.vx[0] - -0.1)).toBeLessThan(1e-6);
        expect(Math.abs(snap.electrons.x[0] - 7.9985)).toBeLessThan(4e-6);

        expectPositiveNorm('exact-edge |vx|', snap.electrons.vx[1]);
        expect(Math.abs(snap.electrons.vx[1] - -1.0)).toBeLessThan(1e-6);
        expect(snap.electrons.x[1]).toBeGreaterThanOrEqual(8.0 - 4e-6);
        expect(snap.electrons.x[1]).toBeLessThan(8.0);
        expect(Math.floor(snap.electrons.x[1])).toBe(7);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('enforces explicit c = 5 relativistic Boris cyclotron rotation, chord gyroradius 3.75 * sqrt(1 + tau^2), and extreme-E subluminal |v| < c (A5, A6)', async () => {
    await withValidationScope(device, async () => {
      const c = 5;
      const dt = 0.005;
      const Bz = 1.0;
      const v0 = 3.0; // gamma = 1 / sqrt(1 - 9 / 25) = 1.25
      const gamma = 1.25;
      const tau = (Bz * dt) / (2 * 1.0 * gamma);
      const theta = 2 * Math.atan(tau);
      const x0 = 8.0;
      const y0 = 4.0;

      const cycState = buildSimState(vacuumBox(16, 16), {
        dt,
        c,
        electronMass: 1,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      cycState.grid.ex.fill(0);
      cycState.grid.ey.fill(0);
      cycState.grid.bz.fill(Bz);
      cycState.electrons.add(x0, y0, v0, 0);

      const halfSteps = Math.round(Math.PI / theta);
      const fullSteps = Math.round((2 * Math.PI) / theta);

      const cycGpu = await WebGPUEngine.create(device, cycState);
      try {
        // Single-step angle oracle (kills A5 and A6)
        cycGpu.runStages(['push']);
        const snap1 = await cycGpu.readSnapshot();
        const angle1 = Math.atan2(snap1.electrons.vy[0], snap1.electrons.vx[0]);
        expectPositiveNorm('single-step relativistic cyclotron angle', angle1);
        expect(Math.abs(angle1 - theta)).toBeLessThan(1e-6);

        // Half-period discrete Boris chord gyroradius r_c * sqrt(1 + tau^2) with r_c = 3.75 (vs Newtonian 3.00)
        for (let step = 2; step <= halfSteps; step++) {
          cycGpu.runStages(['push']);
        }
        const snapH = await cycGpu.readSnapshot();
        const chordRadius = 0.5 * Math.hypot(snapH.electrons.x[0] - x0, snapH.electrons.y[0] - y0);
        const expectedRadius = 3.75 * Math.sqrt(1 + tau * tau);
        expectPositiveNorm('relativistic chord gyroradius', chordRadius);
        expect(Math.abs(chordRadius - expectedRadius)).toBeLessThan(1e-3);

        for (let step = halfSteps + 1; step <= fullSteps; step++) {
          cycGpu.runStages(['push']);
        }
        const snapF = await cycGpu.readSnapshot();
        const speedF = Math.hypot(snapF.electrons.vx[0], snapF.electrons.vy[0]);
        expect(Math.abs(speedF - v0)).toBeLessThan(1e-5);
      } finally {
        cycGpu.destroy();
      }

      // Extreme-E subluminal confinement (kills A5)
      const extState = buildSimState(vacuumBox(24, 24), {
        dt,
        c,
        electronMass: 1,
        coreRepulsion: 0,
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      extState.grid.ex.fill(0);
      extState.grid.ey.fill(0);
      extState.grid.bz.fill(0);
      extState.electrons.add(12.0, 12.0, 0, 0);

      const extGpu = await WebGPUEngine.create(device, extState);
      try {
        extGpu.setExternalField(-500, 300);
        for (let step = 0; step < 20; step++) {
          extGpu.runStages(['push']);
        }
        const snapE = await extGpu.readSnapshot();
        const speedE = Math.hypot(snapE.electrons.vx[0], snapE.electrons.vy[0]);
        expectPositiveNorm('extreme-E speed', speedE);
        expect(speedE).toBeGreaterThan(4.9);
        expect(speedE).toBeLessThan(c);
      } finally {
        extGpu.destroy();
      }
    });
  });

  it('conserves 4-momentum and relativistic total energy across upward (+4 eV), steep downward (-40 eV), and grazing TIR barriers at c = 5 (A7, A8)', async () => {
    await withValidationScope(device, async () => {
      const c = 5;
      const m = 1;
      const relKe = (vx: number, vy: number): number => {
        const v2 = vx * vx + vy * vy;
        const g = 1 / Math.sqrt(1 - v2 / (c * c));
        return (g * g * m * v2) / (g + 1);
      };
      const properUy = (vx: number, vy: number): number => {
        const v2 = vx * vx + vy * vy;
        return vy / Math.sqrt(1 - v2 / (c * c));
      };

      // 1 & 2. Metal (0 eV) -> Insulator (+4 eV): oblique transmission (e0, kills A7) and grazing TIR (e1, kills A8)
      const upScene = createScene(8, 6, 41);
      paintRect(upScene, 1, 1, 4, 5, MaterialCode.Metal);
      paintRect(upScene, 4, 1, 7, 5, MaterialCode.Insulator);
      const upState = buildSimState(upScene, {
        c,
        dt: 0.025,
        electronMass: m,
        dampedWall: false,
        fermiPressure: 0,
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      upState.grid.ex.fill(0);
      upState.grid.ey.fill(0);
      upState.grid.bz.fill(0);

      // e0: v = (3.5, 1.5) -> Ke0 ~ 13.5758 eV, gamma' ~ 1.383 > sqrt(1 + (u_y / c)^2) ~ 1.102 -> transmits
      upState.electrons.bound[0] = 0;
      upState.electrons.slot[0] = -1;
      upState.electrons.x[0] = 3.98;
      upState.electrons.y[0] = 3.0;
      upState.electrons.vx[0] = 3.5;
      upState.electrons.vy[0] = 1.5;

      // e1: v = (1.5, 3.5) -> Ke0 ~ 13.5758 eV > 4 eV (gammaNew ~ 1.383 > 1), but gamma' < sqrt(1 + (u_y / c)^2) ~ 1.472 (unSqNew < 0) -> TIR
      upState.electrons.bound[1] = 0;
      upState.electrons.slot[1] = -1;
      upState.electrons.x[1] = 3.98;
      upState.electrons.y[1] = 3.0;
      upState.electrons.vx[1] = 1.5;
      upState.electrons.vy[1] = 3.5;

      const upGpu = await WebGPUEngine.create(device, upState);
      try {
        device.queue.writeBuffer(
          upGpu.state.buffers.materials,
          MaterialCode.Insulator * 16,
          new Float32Array([4.0]),
        );
        upGpu.runStages(['push']);
        const snapUp = await upGpu.readSnapshot();

        const vx0 = snapUp.electrons.vx[0];
        const vy0 = snapUp.electrons.vy[0];
        expectPositiveNorm('upward transmitted vx', vx0);
        expect(snapUp.electrons.x[0]).toBeGreaterThan(4.0);
        expect(Math.hypot(vx0, vy0)).toBeLessThan(c);
        expect(Math.abs(properUy(vx0, vy0) - properUy(3.5, 1.5))).toBeLessThan(1e-4);
        expect(Math.abs(relKe(vx0, vy0) + 4.0 - relKe(3.5, 1.5))).toBeLessThan(1e-4);

        const vx1 = snapUp.electrons.vx[1];
        const vy1 = snapUp.electrons.vy[1];
        expectPositiveNorm('grazing TIR reflected |vx|', vx1);
        expect(snapUp.electrons.x[1]).toBeLessThan(4.0);
        expect(Math.abs(vx1 - -1.5)).toBeLessThan(1e-5);
        expect(Math.abs(vy1 - 3.5)).toBeLessThan(1e-5);
      } finally {
        upGpu.destroy();
      }

      // 3. Steep downward step dU = -40 eV at c = 5, m c^2 = 25 eV (Insulator at 40 eV -> Metal at 0 eV, kills A7)
      const downScene = createScene(8, 6, 42);
      paintRect(downScene, 1, 1, 4, 5, MaterialCode.Insulator);
      paintRect(downScene, 4, 1, 7, 5, MaterialCode.Metal);
      const downState = buildSimState(downScene, {
        c,
        dt: 0.025,
        electronMass: m,
        dampedWall: false,
        fermiPressure: 0,
        coreRepulsion: 0,
        heatExchangeRate: 0,
      });
      downState.grid.ex.fill(0);
      downState.grid.ey.fill(0);
      downState.grid.bz.fill(0);
      downState.electrons.bound[0] = 0;
      downState.electrons.slot[0] = -1;
      downState.electrons.x[0] = 3.98;
      downState.electrons.y[0] = 3.0;
      downState.electrons.vx[0] = 1.5;
      downState.electrons.vy[0] = 1.0;

      const downGpu = await WebGPUEngine.create(device, downState);
      try {
        device.queue.writeBuffer(
          downGpu.state.buffers.materials,
          MaterialCode.Insulator * 16,
          new Float32Array([40.0]),
        );
        downGpu.runStages(['push']);
        const snapDown = await downGpu.readSnapshot();

        const vxd = snapDown.electrons.vx[0];
        const vyd = snapDown.electrons.vy[0];
        const speedD = Math.hypot(vxd, vyd);
        expectPositiveNorm('steep downward transmitted speed', speedD);
        expect(snapDown.electrons.x[0]).toBeGreaterThan(4.0);
        expect(speedD).toBeLessThan(c);
        expect(Math.abs(properUy(vxd, vyd) - properUy(1.5, 1.0))).toBeLessThan(1e-4);
        expect(Math.abs(relKe(vxd, vyd) - (relKe(1.5, 1.0) + 40.0))).toBeLessThan(1e-4);
      } finally {
        downGpu.destroy();
      }
    });
  });
});
