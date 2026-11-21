/**
 * @module tests/gpu/tier1-fermi.test.ts — ADR-0021 Tier 1 Decision 7 analytical, bit-exact, force-energy, and ensemble GPU verification for walkable-area free-electron Fermi pressure.
 * @scope Verifies `SimParams.fermiPressure` packing, `WGSL_PUSH` binding 7 declaration without `MAX_FERMI_FORCE`, exact zero single-electron self-force and `U_F = 0` (`dx = 0.5, 0.25, 0.1`), bit-for-bit free-region `rho[nRho .. 2 * nRho)` deposition across `create` / `step` / `syncMorphedState`, synthetic-density affine / notched uniform-walkable / Gaussian oracles, continuous & dyadic force-energy consistency (`D1`–`D10`), and 3-seed Metal beam spreading.
 * @anti-scope Must never import `Engine`, lesson presets, or CPU Fermi helpers.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY zero or bounded-residual assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { vacuumBox } from './helpers/microScenes.js';
import { morphSceneCells } from '../../src/sim/morph.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { MaterialCode, MATERIALS, paintRect } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import { evaluatorContext, snapshotEnergy } from '../../src/webgpu/evaluators.js';
import { packSimParams, unpackSimParams, type SimParamsValues } from '../../src/webgpu/layout.js';
import { WGSL_PUSH } from '../../src/webgpu/stages/push.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const roundHalfEven = (x: number): number => {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
};

function walkableSite(code: number, switchOpen = false): boolean {
  if (code <= 0) return false;
  const mat = MATERIALS[code as MaterialCode];
  if (!mat) return false;
  const conductor =
    !(code === MaterialCode.Switch && switchOpen) &&
    Boolean(mat.hasNucleus) &&
    mat.bondSlots === 0 &&
    mat.valenceElectrons > 0;
  const semi = mat.bondSlots > 0 && mat.bondStiffness > 0 && mat.bindingEnergy < 3.5;
  return conductor || semi;
}

function buildWalkableAreas(
  materials: Uint8Array,
  W: number,
  H: number,
  dx: number,
  switchOpen = false,
): { m: Float64Array; area: Float64Array; invA: Float64Array; nx: number; ny: number; stride: number; kN: number } {
  const kN = Math.max(2, Math.round(1 / dx));
  const nx = Math.round(W / dx);
  const ny = Math.round(H / dx);
  const stride = nx + 1;
  const nRho = stride * (ny + 1);
  const m = new Float64Array(nRho);
  const area = new Float64Array(nRho);
  const invA = new Float64Array(nRho);
  const invQ = 4 * kN * kN;
  const pass = (I: number, J: number): number =>
    I < 0 || J < 0 || I >= W || J >= H ? 0 : walkableSite(materials[J * W + I]!, switchOpen) ? 1 : 0;

  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const L = i <= 0 ? -1 : Math.floor((i - 1) / kN);
      const R = Math.floor(i / kN);
      const B = j <= 0 ? -1 : Math.floor((j - 1) / kN);
      const T = Math.floor(j / kN);
      const mg = pass(L, B) + pass(R, B) + pass(L, T) + pass(R, T);
      const idx = j * stride + i;
      m[idx] = mg;
      area[idx] = mg / invQ;
      invA[idx] = mg > 0 ? invQ / mg : 0;
    }
  }
  return { m, area, invA, nx, ny, stride, kN };
}

function cpuSnappedFreeWeights(
  electrons: { x: ArrayLike<number>; y: ArrayLike<number>; bound: ArrayLike<number> },
  nx: number,
  ny: number,
  dx: number,
): Float32Array {
  const kN = Math.max(2, Math.round(1 / dx));
  const stride = nx + 1;
  const acc = new Int32Array(stride * (ny + 1));
  for (let p = 0; p < electrons.x.length; p++) {
    if (electrons.bound[p] !== ElectronBoundState.Free) continue;
    const u = Math.fround(Math.fround(electrons.x[p]!) * kN);
    const v = Math.fround(Math.fround(electrons.y[p]!) * kN);
    const u1 = Math.fround(roundHalfEven(Math.fround(u * 256)) / 256);
    const v1 = Math.fround(roundHalfEven(Math.fround(v * 256)) / 256);
    const i0 = Math.floor(u1);
    const j0 = Math.floor(v1);
    const fx = Math.fround(u1 - i0);
    const fy = Math.fround(v1 - j0);
    const ws = [
      Math.round(Math.fround(Math.fround((1 - fx) * (1 - fy)) * 131072)),
      Math.round(Math.fround(Math.fround(fx * (1 - fy)) * 131072)),
      Math.round(Math.fround(Math.fround((1 - fx) * fy) * 131072)),
      Math.round(Math.fround(Math.fround(fx * fy) * 131072)),
    ];
    for (let k = 0; k < 4; k++) {
      const ii = i0 + (k & 1);
      const jj = j0 + (k >> 1);
      if (ii >= 0 && ii <= nx && jj >= 0 && jj <= ny) {
        acc[jj * stride + ii] = (acc[jj * stride + ii]! + ws[k]!) | 0;
      }
    }
  }
  const out = new Float32Array(acc.length);
  for (let g = 0; g < acc.length; g++) {
    out[g] = Math.fround(acc[g]! / 131072);
  }
  return out;
}

function addPushSnappedOwnWeight(
  Q: Float64Array,
  x: number,
  y: number,
  nx: number,
  ny: number,
  kN: number,
): void {
  const stride = nx + 1;
  const u = Math.fround(Math.fround(x) * kN);
  const v = Math.fround(Math.fround(y) * kN);
  const i0 = Math.max(0, Math.min(nx - 1, Math.floor(u)));
  const j0 = Math.max(0, Math.min(ny - 1, Math.floor(v)));
  const fx = Math.fround(u - i0);
  const fy = Math.fround(v - j0);
  const sfx = Math.fround(roundHalfEven(Math.fround(fx * 256)) / 256);
  const sfy = Math.fround(roundHalfEven(Math.fround(fy * 256)) / 256);
  Q[j0 * stride + i0] += (1 - sfx) * (1 - sfy);
  Q[j0 * stride + i0 + 1] += sfx * (1 - sfy);
  Q[(j0 + 1) * stride + i0] += (1 - sfx) * sfy;
  Q[(j0 + 1) * stride + i0 + 1] += sfx * sfy;
}

describe('Tier 1: Fermi Degeneracy Pressure Oracles', () => {
  it('packSimParams and unpackSimParams round-trip fermiPressure at offset 140', () => {
    const params: SimParamsValues = {
      sceneW: 10,
      sceneH: 10,
      nx: 20,
      ny: 20,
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

  it('WGSL push shader declares rho buffer at binding 7, evaluates Fermi pressure, and removes MAX_FERMI_FORCE', () => {
    expect(WGSL_PUSH).toContain('@group(1) @binding(7) var<storage, read> rho: array<f32>;');
    expect(WGSL_PUSH).toContain('params.fermiPressure');
    expect(WGSL_PUSH).not.toContain('MAX_FERMI_FORCE');
  });

  it('D1, D8 & D9: produces exact zero self-force and U_F === 0 for a single free electron across interior, wall, corner, Insulator, and Vacuum sites at dx = 0.5, 0.25, and 0.1', async () => {
    await withValidationScope(device, async () => {
      const K = 0.6;
      const dt = 0.005;

      for (const dx of [0.5, 0.25, 0.1]) {
        const makeMicro = () => {
          const state = buildSimState(vacuumBox(12, 10), {
            dx,
            dt,
            c: 5,
            fermiPressure: K,
            coreRepulsion: 0,
            heatExchangeRate: 0,
            dampedWall: false,
            ribbonTransfer: false,
          });
          state.grid.ex.fill(0);
          state.grid.ey.fill(0);
          state.grid.bz.fill(0);
          state.grid.rho.fill(0);
          // Metal pad [2, 8) x [2, 8) with Vacuum notch [2, 5) x [5, 8) (concave corner at (5, 5)) and Insulator [8, 10) x [2, 8)
          paintRect(state.scene, 2, 2, 8, 8, MaterialCode.Metal);
          paintRect(state.scene, 2, 5, 5, 8, MaterialCode.Vacuum);
          paintRect(state.scene, 8, 2, 10, 8, MaterialCode.Insulator);
          return state;
        };

        const positions: Array<[string, number, number]> = [
          ['interior', 6.137, 3.618],
          ['interior-round-up', 6 + dx * (1 - 1 / 1024), 3 + dx * 0.333],
          ['wall', 2 + 0.31 * dx, 3.42],
          ['convex-corner', 8 - 0.29 * dx, 2 + 0.37 * dx],
          ['concave-corner', 5 - 0.23 * dx, 5 + 0.41 * dx],
          ['insulator', 8.37, 4.19],
          ['vacuum', 1.27, 4.63],
          ['domain-edge', 12 - 0.15 * dx, 10 - 0.21 * dx],
        ];

        for (const [label, x, y] of positions) {
          const state = makeMicro();
          state.electrons.add(x, y, 0, 0);
          const ctx = evaluatorContext(state);
          const gpu = await WebGPUEngine.create(device, state);
          try {
            // 1. Before any step (verifies refreshFreeDensity in WebGPUEngine.create, D9)
            gpu.runStages(['push']);
            const snap0 = await gpu.readSnapshot();
            expect(Math.hypot(snap0.electrons.vx[0]!, snap0.electrons.vy[0]!), `pre-step |F| at ${label} dx=${dx}`).toBe(0);
            expect(snapshotEnergy(snap0, ctx).fermi, `pre-step U_F at ${label} dx=${dx}`).toBe(0);

            // 2. After one full step (verifies depositConvert free scale without dx^2, D8)
            gpu.step(1);
            gpu.runStages(['push']);
            const snap1 = await gpu.readSnapshot();
            expect(Math.hypot(snap1.electrons.vx[0]!, snap1.electrons.vy[0]!), `post-step |F| at ${label} dx=${dx}`).toBe(0);
            expect(snapshotEnergy(snap1, ctx).fermi, `post-step U_F at ${label} dx=${dx}`).toBe(0);
          } finally {
            gpu.destroy();
          }
        }

        // Companion positive norm: two free electrons sharing interior Metal nodes exert nonzero force and U_F > 0
        const pairState = makeMicro();
        pairState.electrons.add(6.1 * 1, 3.2, 0, 0);
        pairState.electrons.add(6.1 + 0.4 * dx, 3.2 + 0.3 * dx, 0, 0);
        const pairGpu = await WebGPUEngine.create(device, pairState);
        try {
          const snapInit = await pairGpu.readSnapshot();
          expectPositiveNorm(`pair U_F dx=${dx}`, snapshotEnergy(snapInit, evaluatorContext(pairState)).fermi);
          pairGpu.runStages(['push']);
          const snapPush = await pairGpu.readSnapshot();
          const fPair = Math.hypot(snapPush.electrons.vx[0]! / dt, snapPush.electrons.vy[0]! / dt);
          expectPositiveNorm(`pair |F| dx=${dx}`, fPair);
        } finally {
          pairGpu.destroy();
        }
      }
    });
  });

  it('D7, D8, D9 & D10: matches CPU snapped i32 free-electron weights bit-for-bit after create, after step(1), and after syncMorphedState', async () => {
    await withValidationScope(device, async () => {
      for (const dx of [0.5, 0.25]) {
        const scene = vacuumBox(10, 8, 'absorbing', 17);
        paintRect(scene, 1, 1, 5, 7, MaterialCode.Metal);
        paintRect(scene, 5, 1, 8, 7, MaterialCode.Silicon); // Bound valence electrons must be excluded (kills D7)
        const state = buildSimState(scene, {
          dx,
          dt: 0.01,
          c: 5,
          fermiPressure: 0.6,
          heatExchangeRate: 0,
        });
        // Mark one Metal electron Inactive to verify bound == 2 exclusion
        for (let p = 0; p < state.electrons.count; p++) {
          if (state.electrons.bound[p] === ElectronBoundState.Free) {
            state.electrons.bound[p] = ElectronBoundState.Inactive;
            break;
          }
        }

        const nRho = state.grid.rho.length;
        const readFreeSlice = async (gpu: WebGPUEngine): Promise<Float32Array> => {
          const buf = await gpu.state.readBuffer(gpu.state.buffers.rho);
          return new Float32Array(buf, nRho * 4, nRho).slice();
        };
        const expectBitExact = (label: string, actual: Float32Array, expected: Float32Array) => {
          expectPositiveNorm(`${label} expected free weights`, expected);
          expect(new Uint32Array(actual.buffer)).toEqual(new Uint32Array(expected.buffer));
        };

        const gpu = await WebGPUEngine.create(device, state);
        try {
          // 1. Immediately after WebGPUEngine.create (kills D9)
          const snap0 = await gpu.readSnapshot();
          const free0 = await readFreeSlice(gpu);
          expectBitExact(`create dx=${dx}`, free0, cpuSnappedFreeWeights(snap0.electrons, state.grid.nx, state.grid.ny, dx));

          // 2. Immediately after one full step (kills D7 & D8)
          gpu.step(1);
          const snap1 = await gpu.readSnapshot();
          const free1 = await readFreeSlice(gpu);
          expectBitExact(`step(1) dx=${dx}`, free1, cpuSnappedFreeWeights(snap1.electrons, state.grid.nx, state.grid.ny, dx));

          // 3. Immediately after syncMorphedState within capacity (kills D10)
          await gpu.syncTo(state);
          morphSceneCells(state, [
            { x0: 1, y0: 1, x1: 3, y1: 4, material: MaterialCode.Vacuum },
            { x0: 8, y0: 2, x1: 9, y1: 6, material: MaterialCode.Metal },
          ]);
          const needsRebuild = gpu.syncMorphedState(state);
          expect(needsRebuild).toBe(false);
          const snap2 = await gpu.readSnapshot();
          const free2 = await readFreeSlice(gpu);
          expectBitExact(`syncMorphedState dx=${dx}`, free2, cpuSnappedFreeWeights(snap2.electrons, state.grid.nx, state.grid.ny, dx));
        } finally {
          gpu.destroy();
        }
      }
    });
  });

  it('D2, D4 & D5: reproduces -K grad n_f on affine Metal density, zero force on uniform walkable notched-pad density, and O(dx) Gaussian convergence', async () => {
    await withValidationScope(device, async () => {
      const K = 0.6;
      const dt = 0.01;

      // Disjoint probe grid: spacing >= 2.0 site units (>= 4 dx at dx=0.5, >= 8 dx at dx=0.25)
      const interiorProbes: Array<[number, number]> = [];
      for (let a = 0; a < 6; a++) {
        for (let b = 0; b < 5; b++) {
          interiorProbes.push([3.125 + 2.25 * a, 3.375 + 2.25 * b]);
        }
      }

      // (a) Affine n_f(x, y) = 1.25 + 0.03125 x - 0.015625 y inside Metal at dx = 0.5 and dx = 0.25 (kills D5)
      for (const dx of [0.5, 0.25]) {
        const state = buildSimState(vacuumBox(20, 18), {
          dx,
          dt,
          c: 5,
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);
        paintRect(state.scene, 1, 1, 19, 17, MaterialCode.Metal);
        for (const [x, y] of interiorProbes) state.electrons.add(x, y, 0, 0);

        const { area, nx, ny, stride, kN } = buildWalkableAreas(state.scene.materials, 20, 18, dx);
        const nRho = stride * (ny + 1);
        const Q = new Float64Array(nRho);
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            const g = j * stride + i;
            Q[g] = (1.25 + 0.03125 * (i * dx) - 0.015625 * (j * dx)) * area[g]!;
          }
        }
        for (const [x, y] of interiorProbes) {
          addPushSnappedOwnWeight(Q, x, y, nx, ny, kN);
        }

        const gpu = await WebGPUEngine.create(device, state);
        try {
          device.queue.writeBuffer(gpu.state.buffers.rho, nRho * 4, new Float32Array(Q).buffer);
          gpu.runStages(['push']);
          const snap = await gpu.readSnapshot();
          const exactFx = -K * 0.03125;
          const exactFy = -K * -0.015625;
          let maxErr = 0;
          for (let p = 0; p < interiorProbes.length; p++) {
            const vx = snap.electrons.vx[p]!;
            const vy = snap.electrons.vy[p]!;
            const gamma = 1 / Math.sqrt(1 - (vx * vx + vy * vy) / (state.world.c * state.world.c));
            const fx = (gamma * vx) / dt;
            const fy = (gamma * vy) / dt;
            maxErr = Math.max(maxErr, Math.hypot(fx - exactFx, fy - exactFy));
          }
          expectPositiveNorm(`affine |F_exact| dx=${dx}`, Math.hypot(exactFx, exactFy));
          expect(maxErr).toBeLessThan(1e-6);
        } finally {
          gpu.destroy();
        }
      }

      // (b) Uniform walkable density Q_g = n0 * A_g + sum_p ws_pg on notched Metal pad at dx = 0.5 and dx = 0.25 (kills D2 & D4)
      for (const dx of [0.5, 0.25]) {
        const state = buildSimState(vacuumBox(20, 18), {
          dx,
          dt,
          c: 5,
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);
        // Notched Metal pad [3, 17) x [3, 15) minus Vacuum notch [3, 9) x [10, 15) (concave corner at (9, 10))
        paintRect(state.scene, 3, 3, 17, 15, MaterialCode.Metal);
        paintRect(state.scene, 3, 10, 9, 15, MaterialCode.Vacuum);

        // Disjoint probes (all pairwise >= 2.5 apart) covering left/right/top/bottom walls, convex corners, concave corner, interior
        const padProbes: Array<[number, number]> = [
          [3 + 0.35 * dx, 6.2],                     // left vertical wall (m=2 on x=3)
          [17 - 0.35 * dx, 6.2],                    // right vertical wall (m=2 on x=17, i0+1 is wall node -> kills D2!)
          [12.3, 3 + 0.35 * dx],                    // bottom horizontal wall
          [12.3, 15 - 0.35 * dx],                   // top horizontal wall
          [3 + 0.31 * dx, 3 + 0.37 * dx],           // bottom-left convex corner
          [17 - 0.31 * dx, 3 + 0.37 * dx],          // bottom-right convex corner
          [17 - 0.31 * dx, 15 - 0.37 * dx],         // top-right convex corner
          [9 - 0.33 * dx, 10 - 0.29 * dx],          // concave corner at (9, 10)
          [12.4, 9.3],                              // interior Metal
        ];
        for (const [x, y] of padProbes) state.electrons.add(x, y, 0, 0);

        const { area, nx, ny, stride, kN } = buildWalkableAreas(state.scene.materials, 20, 18, dx);
        const nRho = stride * (ny + 1);
        const n0 = 1.5;
        const Q = new Float64Array(nRho);
        for (let g = 0; g < nRho; g++) Q[g] = n0 * area[g]!;
        for (const [x, y] of padProbes) addPushSnappedOwnWeight(Q, x, y, nx, ny, kN);
        const qF32 = new Float32Array(Q);

        const gpu = await WebGPUEngine.create(device, state);
        try {
          device.queue.writeBuffer(gpu.state.buffers.rho, nRho * 4, qF32.buffer);
          gpu.runStages(['push']);
          const snap = await gpu.readSnapshot();
          let maxForce = 0;
          for (let p = 0; p < padProbes.length; p++) {
            const f = Math.hypot(snap.electrons.vx[p]! / dt, snap.electrons.vy[p]! / dt);
            maxForce = Math.max(maxForce, f);
          }
          expectPositiveNorm(`uniform walkable Q_g dx=${dx}`, qF32);
          expect(maxForce, `uniform walkable max |F| at dx=${dx}`).toBeLessThan(1e-6);
        } finally {
          gpu.destroy();
        }
      }

      // (c) Smooth Gaussian n_f(x, y) = 0.8 + 0.5 exp(-((x - 10)^2 + (y - 9)^2) / 8): matches bilinear gradient to < 1e-6 and converges O(dx) (ratio > 1.6)
      async function measureGaussian(dx: number): Promise<{ maxBilinearErr: number; maxAnalyticErr: number; maxNorm: number }> {
        const state = buildSimState(vacuumBox(20, 18), {
          dx,
          dt,
          c: 5,
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);
        paintRect(state.scene, 1, 1, 19, 17, MaterialCode.Metal);
        for (const [x, y] of interiorProbes) state.electrons.add(x, y, 0, 0);

        const nFn = (x: number, y: number) => 0.8 + 0.5 * Math.exp(-((x - 10) ** 2 + (y - 9) ** 2) / 8);
        const { area, nx, ny, stride, kN } = buildWalkableAreas(state.scene.materials, 20, 18, dx);
        const nRho = stride * (ny + 1);
        const Q = new Float64Array(nRho);
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            Q[j * stride + i] = nFn(i * dx, j * dx) * area[j * stride + i]!;
          }
        }
        for (const [x, y] of interiorProbes) addPushSnappedOwnWeight(Q, x, y, nx, ny, kN);

        const gpu = await WebGPUEngine.create(device, state);
        try {
          device.queue.writeBuffer(gpu.state.buffers.rho, nRho * 4, new Float32Array(Q).buffer);
          gpu.runStages(['push']);
          const snap = await gpu.readSnapshot();
          let maxBilinearErr = 0;
          let maxAnalyticErr = 0;
          let maxNorm = 0;
          for (let p = 0; p < interiorProbes.length; p++) {
            const x = Math.fround(interiorProbes[p]![0]);
            const y = Math.fround(interiorProbes[p]![1]);
            const vx = snap.electrons.vx[p]!;
            const vy = snap.electrons.vy[p]!;
            const gamma = 1 / Math.sqrt(1 - (vx * vx + vy * vy) / (state.world.c * state.world.c));
            const gpuFx = (gamma * vx) / dt;
            const gpuFy = (gamma * vy) / dt;

            const u = x * kN;
            const v = y * kN;
            const i0 = Math.floor(u);
            const j0 = Math.floor(v);
            const ax = u - i0;
            const ay = v - j0;
            const n00 = nFn(i0 * dx, j0 * dx);
            const n10 = nFn((i0 + 1) * dx, j0 * dx);
            const n01 = nFn(i0 * dx, (j0 + 1) * dx);
            const n11 = nFn((i0 + 1) * dx, (j0 + 1) * dx);
            const bilFx = -K * ((1 - ay) * (n10 - n00) + ay * (n11 - n01)) * kN;
            const bilFy = -K * ((1 - ax) * (n01 - n00) + ax * (n11 - n10)) * kN;
            maxBilinearErr = Math.max(maxBilinearErr, Math.hypot(gpuFx - bilFx, gpuFy - bilFy));

            const g = 0.5 * Math.exp(-((x - 10) ** 2 + (y - 9) ** 2) / 8);
            const exactFx = -K * (-0.25 * (x - 10) * g);
            const exactFy = -K * (-0.25 * (y - 9) * g);
            maxNorm = Math.max(maxNorm, Math.hypot(exactFx, exactFy));
            maxAnalyticErr = Math.max(maxAnalyticErr, Math.hypot(gpuFx - exactFx, gpuFy - exactFy));
          }
          return { maxBilinearErr, maxAnalyticErr, maxNorm };
        } finally {
          gpu.destroy();
        }
      }

      const coarse = await measureGaussian(0.5);
      const fine = await measureGaussian(0.25);
      expectPositiveNorm('Gaussian |F_exact|', coarse.maxNorm);
      expectPositiveNorm('Gaussian fine analytic error', fine.maxAnalyticErr);
      expect(coarse.maxBilinearErr).toBeLessThan(1e-6);
      expect(fine.maxBilinearErr).toBeLessThan(1e-6);
      expect(coarse.maxAnalyticErr / fine.maxAnalyticErr).toBeGreaterThan(1.6);
    });
  });

  it('D3, D4 & D6: satisfies continuous interaction-energy finite-difference and dyadic snapshotEnergy consistency across walls, corners, Insulator m=0 nodes, and non-affine Metal', async () => {
    await withValidationScope(device, async () => {
      const K = 0.6;
      const dt = 0.005;

      for (const dx of [0.5, 0.25]) {
        const makeScene = () => {
          const state = buildSimState(vacuumBox(16, 14), {
            dx,
            dt,
            c: 5,
            fermiPressure: K,
            coreRepulsion: 0,
            heatExchangeRate: 0,
            dampedWall: false,
            ribbonTransfer: false,
          });
          state.grid.ex.fill(0);
          state.grid.ey.fill(0);
          state.grid.bz.fill(0);
          // Metal pad [3, 10) x [3, 11) minus Vacuum notch [3, 6) x [7, 11) (concave corner at (6, 7)); Insulator slab [10, 14) x [3, 11)
          paintRect(state.scene, 3, 3, 10, 11, MaterialCode.Metal);
          paintRect(state.scene, 3, 7, 6, 11, MaterialCode.Vacuum);
          paintRect(state.scene, 10, 3, 14, 11, MaterialCode.Insulator);
          return state;
        };

        // Probe cell origins (x0, y0) aligned to node grid, probe at (x0 + fx * dx, y0 + fy * dx) with fx, fy in [0.1, 0.9] and fx != fy,
        // plus 5 neighbors at asymmetric in-cell offsets creating strongly non-affine node weights (kills D6) and sharing m=0 Insulator nodes (kills D3).
        const neighborOffsets: Array<[number, number]> = [
          [0.88, 0.86],
          [0.82, 0.91],
          [0.18, 0.84],
          [0.79, 0.14],
          [0.35, 0.62],
        ];

        const cases: Array<{ name: string; x0: number; y0: number; fx: number; fy: number; expectNonzeroForce: boolean }> = [
          { name: 'vertical-wall-x>=1', x0: 3, y0: 5, fx: 0.27, fy: 0.73, expectNonzeroForce: true },
          { name: 'convex-corner', x0: 3, y0: 3, fx: 0.31, fy: 0.68, expectNonzeroForce: true },
          { name: 'concave-corner', x0: 6 - dx, y0: 7, fx: 0.29, fy: 0.74, expectNonzeroForce: true },
          { name: 'metal-insulator-wall-m11=0', x0: 10, y0: 5, fx: 0.34, fy: 0.71, expectNonzeroForce: true },
          { name: 'deep-insulator-all-m=0', x0: 11, y0: 5, fx: 0.38, fy: 0.69, expectNonzeroForce: false },
          { name: 'interior-non-affine', x0: 7, y0: 5, fx: 0.23, fy: 0.79, expectNonzeroForce: true },
        ];

        // (a) Central finite difference of continuous-weight E_p(x) against GPU push force
        const h = 0.02 * dx;
        for (const c of cases) {
          const state = makeScene();
          const px = c.x0 + c.fx * dx;
          const py = c.y0 + c.fy * dx;
          state.electrons.add(px, py, 0, 0);
          for (const [ox, oy] of neighborOffsets) {
            state.electrons.add(c.x0 + ox * dx, c.y0 + oy * dx, 0, 0);
          }

          const { invA, nx, ny, stride, kN } = buildWalkableAreas(state.scene.materials, 16, 14, dx);
          const othersOnly = {
            x: state.electrons.x.subarray(1, state.electrons.count),
            y: state.electrons.y.subarray(1, state.electrons.count),
            bound: state.electrons.bound.subarray(1, state.electrons.count),
          };
          const qOthers = cpuSnappedFreeWeights(othersOnly, nx, ny, dx);

          const evalEp = (x: number, y: number): number => {
            const u = x * kN;
            const v = y * kN;
            const i0 = Math.max(0, Math.min(nx - 1, Math.floor(u)));
            const j0 = Math.max(0, Math.min(ny - 1, Math.floor(v)));
            const fx = u - i0;
            const fy = v - j0;
            const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
            let sum = 0;
            for (let k = 0; k < 4; k++) {
              const g = (j0 + (k >> 1)) * stride + (i0 + (k & 1));
              sum += invA[g]! * w[k]! * qOthers[g]!;
            }
            return K * sum;
          };

          const fdFx = -(evalEp(px + h, py) - evalEp(px - h, py)) / (2 * h);
          const fdFy = -(evalEp(px, py + h) - evalEp(px, py - h)) / (2 * h);
          const fdNorm = Math.hypot(fdFx, fdFy);
          if (c.expectNonzeroForce) {
            expectPositiveNorm(`F_fd ${c.name} dx=${dx}`, fdNorm);
          }

          const gpu = await WebGPUEngine.create(device, state);
          try {
            gpu.runStages(['push']);
            const snap = await gpu.readSnapshot();
            const vx = snap.electrons.vx[0]!;
            const vy = snap.electrons.vy[0]!;
            const gamma = 1 / Math.sqrt(1 - (vx * vx + vy * vy) / (state.world.c * state.world.c));
            const gpuFx = (gamma * vx) / dt;
            const gpuFy = (gamma * vy) / dt;
            const relErr = Math.hypot(gpuFx - fdFx, gpuFy - fdFy) / Math.max(fdNorm, 1e-2);
            expect(relErr, `FD mismatch at ${c.name} dx=${dx} (gpu=[${gpuFx},${gpuFy}], fd=[${fdFx},${fdFy}])`).toBeLessThan(1e-4);
          } finally {
            gpu.destroy();
          }
        }

        // (b) Dyadic sub-grid points (fx, fy in Z/256, h = 8 dx / 256): snapshotEnergy(x+h).fermi - snapshotEnergy(x-h).fermi == E_p(x+h) - E_p(x-h)
        const hDyadic = (8 * dx) / 256;
        for (const [name, x0, y0] of [
          ['dyadic-wall', 3, 5],
          ['dyadic-interior', 7, 5],
          ['dyadic-metal-insulator', 10, 5],
        ] as const) {
          const state = makeScene();
          const px = x0 + (64 / 256) * dx;
          const py = y0 + (160 / 256) * dx;
          state.electrons.add(px, py, 0, 0);
          for (const [ox, oy] of neighborOffsets) {
            state.electrons.add(x0 + ox * dx, y0 + oy * dx, 0, 0);
          }
          const ctx = evaluatorContext(state);
          const { invA, nx, ny, stride, kN } = buildWalkableAreas(state.scene.materials, 16, 14, dx);

          // Construct CPU snapshot view directly from state.electrons
          const snapView = {
            electrons: {
              x: new Float32Array(state.electrons.x.subarray(0, state.electrons.count)),
              y: new Float32Array(state.electrons.y.subarray(0, state.electrons.count)),
              vx: new Float32Array(state.electrons.count),
              vy: new Float32Array(state.electrons.count),
              oldX: new Float32Array(state.electrons.count),
              oldY: new Float32Array(state.electrons.count),
              bound: new Uint32Array(state.electrons.bound.subarray(0, state.electrons.count)),
              slot: new Int32Array(state.electrons.count).fill(-1),
            },
            nuclei: {
              x: new Float32Array(0),
              y: new Float32Array(0),
              vx: new Float32Array(0),
              vy: new Float32Array(0),
              siteX: new Float32Array(0),
              siteY: new Float32Array(0),
              oldX: new Float32Array(0),
              oldY: new Float32Array(0),
              charge: new Float32Array(0),
              mass: new Float32Array(0),
              siteIndex: new Uint32Array(0),
              contactShielded: new Uint32Array(0),
              spots: new Int32Array(0),
            },
            slotOccupant: new Int32Array(0),
            ex: new Float32Array(0),
            ey: new Float32Array(0),
            bz: new Float32Array(0),
            jx: new Float32Array(0),
            jy: new Float32Array(0),
            rho: new Float32Array(0),
            stepState: { step: 0, transfers: 0, lastTransferStep: -1, hasSmoothed: 0, smoothedVoltage: 0, lastVMeas: 0 },
            counters: new Int32Array(0),
          };

          const qOthersExact = new Float64Array(stride * (ny + 1));
          for (let p = 1; p < state.electrons.count; p++) {
            const u1 = roundHalfEven(Math.fround(Math.fround(snapView.electrons.x[p]! * kN) * 256)) / 256;
            const v1 = roundHalfEven(Math.fround(Math.fround(snapView.electrons.y[p]! * kN) * 256)) / 256;
            const i0 = Math.floor(u1);
            const j0 = Math.floor(v1);
            const fx = u1 - i0;
            const fy = v1 - j0;
            const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
            for (let k = 0; k < 4; k++) {
              qOthersExact[(j0 + (k >> 1)) * stride + (i0 + (k & 1))] += w[k]!;
            }
          }
          const evalEpExact = (x: number, y: number): number => {
            const u = Math.fround(x) * kN;
            const v = Math.fround(y) * kN;
            const i0 = Math.floor(u);
            const j0 = Math.floor(v);
            const fx = u - i0;
            const fy = v - j0;
            const w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
            let sum = 0;
            for (let k = 0; k < 4; k++) {
              const g = (j0 + (k >> 1)) * stride + (i0 + (k & 1));
              sum += invA[g]! * w[k]! * qOthersExact[g]!;
            }
            return K * sum;
          };

          snapView.electrons.x[0] = px + hDyadic;
          snapView.electrons.y[0] = py;
          const uPlusX = snapshotEnergy(snapView, ctx).fermi;
          snapView.electrons.x[0] = px - hDyadic;
          const uMinusX = snapshotEnergy(snapView, ctx).fermi;
          const dSnapX = uPlusX - uMinusX;
          const dEpX = evalEpExact(px + hDyadic, py) - evalEpExact(px - hDyadic, py);
          expectPositiveNorm(`${name} dx=${dx} |dSnapX|`, Math.abs(dSnapX));
          expect(Math.abs(dSnapX - dEpX)).toBeLessThan(1e-12);

          snapView.electrons.x[0] = px;
          snapView.electrons.y[0] = py + hDyadic;
          const uPlusY = snapshotEnergy(snapView, ctx).fermi;
          snapView.electrons.y[0] = py - hDyadic;
          const uMinusY = snapshotEnergy(snapView, ctx).fermi;
          const dSnapY = uPlusY - uMinusY;
          const dEpY = evalEpExact(px, py + hDyadic) - evalEpExact(px, py - hDyadic);
          expect(Math.abs(dSnapY - dEpY)).toBeLessThan(1e-12);
        }
      }
    });
  });

  it('expands same-seed electron beam cross-sectional variance inside a painted Metal region when fermiPressure > 0 across 3 seeds', async () => {
    await withValidationScope(device, async () => {
      async function measureVarianceY(seed: number, K: number): Promise<number> {
        const state = buildSimState(vacuumBox(48, 24, 'conducting', seed), {
          fermiPressure: K,
          coreRepulsion: 0,
          heatExchangeRate: 0,
          c: 5,
          dt: 0.025,
        });
        // Paint Metal after buildSimState so sites are walkable while only the beam electrons exist
        paintRect(state.scene, 0, 0, 48, 24, MaterialCode.Metal);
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
            sumY += snap.electrons.y[i]!;
          }
          const meanY = sumY / n;
          let sumY2 = 0;
          for (let i = 0; i < n; i++) {
            const dy = snap.electrons.y[i]! - meanY;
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
