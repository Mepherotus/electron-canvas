/**
 * @module tests/webgpu/evaluators.test.ts — Pure closed-form unit tests for standalone GPU evaluators (`snapshotEnergy`, `snapshotTotalCharge`, `snapshotMomentum`, `poissonResidual`, `continuityResidual`, `yeeSubBoxInwardPoyntingPower`, `yeeSubBoxEmEnergy`, `yeeSubBoxMagneticFlux`, `yeeSubBoxMagneticEnergy`, `yeeSubBoxElectricCirculation`, `subBoxEnergyAndBathPower`) and silent-zero test guards.
 * @scope Verifies analytical oracles for energy terms, charge, momentum, 9-point Mehrstellen residual, integer continuity residual, dual-Yee-face Poynting flux, boundary-trapezoid sub-box field energy, discrete Faraday sub-box flux/circulation, magnetic energy `0.5 * eps0 * c^2 * sum Bz^2 * dx^2`, Langevin bath power, PHYS-5 closed-form `posBandOffsetTs` band-collar energies, and guard helpers without requiring a Dawn device.
 * @anti-scope Does not execute WebGPU compute pipelines or step coupled simulations.
 * @invariants
 * - EVERY zero-target assertion SHALL pair with a strictly positive companion norm via `expectPositiveNorm`.
 * - EVERY mutant in `docs/audits/GPU-ONLY-1-mutants.json`, `docs/audits/PHYS-0D-mutants.json`, `docs/audits/PHYS-1A-mutants.json`, `docs/audits/PHYS-1B1-mutants.json`, `docs/audits/PHYS-1C-mutants.json`, and `docs/audits/PHYS-5-mutants.json` targeting `tests/webgpu/evaluators.test.ts` SHALL fail an analytical assertion in this file.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect } from 'vitest';
import {
  evaluatorContext,
  snapshotEnergy,
  snapshotTotalCharge,
  snapshotMomentum,
  poissonResidual,
  continuityResidual,
  yeeSubBoxInwardPoyntingPower,
  yeeSubBoxEmEnergy,
  yeeSubBoxMagneticFlux,
  yeeSubBoxMagneticEnergy,
  yeeSubBoxElectricCirculation,
  subBoxEnergyAndBathPower,
  type EvaluatorContext,
} from '../../src/webgpu/evaluators.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { MaterialCode, createScene, paintRect } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { expectPositiveNorm, withValidationScope } from '../gpu/helpers/guard.js';

function makeEmptyFixture(
  overrides: {
    world?: Partial<WorldSettings>;
    width?: number;
    height?: number;
    eCount?: number;
    nCount?: number;
    spotCount?: number;
    spotCapacity?: Uint8Array;
    nx?: number;
    ny?: number;
  } = {},
): { snap: GpuSnapshot; ctx: EvaluatorContext } {
  const width = overrides.width ?? 4;
  const height = overrides.height ?? 4;
  const world: WorldSettings = {
    ...DEFAULT_WORLD,
    coreRepulsion: 0,
    nucleusSpring: 0,
    ...overrides.world,
  };
  const nx = overrides.nx ?? Math.round(width / world.dx);
  const ny = overrides.ny ?? Math.round(height / world.dx);
  const eCount = overrides.eCount ?? 0;
  const nCount = overrides.nCount ?? 0;
  const spotCount = overrides.spotCount ?? 0;

  const snap: GpuSnapshot = {
    electrons: {
      x: new Float32Array(eCount),
      y: new Float32Array(eCount),
      vx: new Float32Array(eCount),
      vy: new Float32Array(eCount),
      oldX: new Float32Array(eCount),
      oldY: new Float32Array(eCount),
      bound: new Uint32Array(eCount),
      slot: new Int32Array(eCount).fill(-1),
    },
    nuclei: {
      x: new Float32Array(nCount),
      y: new Float32Array(nCount),
      vx: new Float32Array(nCount),
      vy: new Float32Array(nCount),
      siteX: new Float32Array(nCount),
      siteY: new Float32Array(nCount),
      oldX: new Float32Array(nCount),
      oldY: new Float32Array(nCount),
      charge: new Float32Array(nCount),
      mass: new Float32Array(nCount),
      siteIndex: new Uint32Array(nCount),
      contactShielded: new Uint32Array(nCount),
      spots: new Int32Array(nCount * 4).fill(-1),
    },
    slotOccupant: new Int32Array(2 * spotCount).fill(-1),
    ex: new Float32Array(nx * (ny + 1)),
    ey: new Float32Array((nx + 1) * ny),
    bz: new Float32Array(nx * ny),
    jx: new Float32Array(nx * (ny + 1)),
    jy: new Float32Array((nx + 1) * ny),
    rho: new Float32Array((nx + 1) * (ny + 1)),
    stepState: {
      step: 0,
      transfers: 0,
      lastTransferStep: -1,
      hasSmoothed: 0,
      smoothedVoltage: 0,
      lastVMeas: 0,
    },
    counters: new Int32Array(4),
  };

  const ctx: EvaluatorContext = {
    world,
    width,
    height,
    bonds: {
      spotCount,
      spotA: new Int32Array(spotCount),
      spotB: new Int32Array(spotCount).fill(-1),
      spotDir: new Uint8Array(spotCount),
      spotStiffness: new Float64Array(spotCount),
      spotFreeingEnergy: new Float64Array(spotCount),
      ...(overrides.spotCapacity ? { spotCapacity: overrides.spotCapacity } : {}),
    },
    siteToNucleus: new Int32Array(width * height).fill(-1),
  };

  return { snap, ctx };
}

describe('snapshotEnergy closed-form oracles', () => {
  it('M1 & A12: computes cancellation-free relativistic electron kinetic energy, Newtonian nuclear kinetic energy, and excludes Inactive electrons', () => {
    const { snap, ctx } = makeEmptyFixture({
      world: { electronMass: 1, c: 5 },
      eCount: 2,
      nCount: 1,
    });
    // v = (3, 0) at c = 5 -> gamma = 1.25, Ke = (1.25^2 * 9) / 2.25 = 6.25 (kills M1 -> 14.0625 and A12 -> 4.5)
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.vx[0] = 3;
    snap.electrons.vy[0] = 0;
    // Inactive electron with non-zero velocity must be ignored
    snap.electrons.bound[1] = ElectronBoundState.Inactive;
    snap.electrons.vx[1] = 4;
    snap.electrons.vy[1] = 0;

    snap.nuclei.mass[0] = 200;
    snap.nuclei.vx[0] = 0.5;
    snap.nuclei.vy[0] = 0;

    expectPositiveNorm('electron speed', Math.hypot(snap.electrons.vx[0], snap.electrons.vy[0]));
    const e = snapshotEnergy(snap, ctx);
    expect(e.kineticElectrons).toBeCloseTo(6.25, 12);
    expect(e.kineticNuclei).toBeCloseTo(25, 12);
    expect(e.total).toBeCloseTo(31.25, 12);

    // 2D velocity v = (1.5, 2.0) at c = 5 -> v^2 = 6.25, gamma = 2 / sqrt(3), Ke = 25 * (2 / sqrt(3) - 1)
    snap.electrons.vx[0] = 1.5;
    snap.electrons.vy[0] = 2.0;
    const e2d = snapshotEnergy(snap, ctx);
    expect(e2d.kineticElectrons).toBeCloseTo(25 * (2 / Math.sqrt(3) - 1), 12);

    // Low-|v|/c cancellation-free precision check
    snap.electrons.vx[0] = Math.fround(1e-4);
    snap.electrons.vy[0] = 0;
    const vLow = snap.electrons.vx[0];
    const eLow = snapshotEnergy(snap, ctx);
    const expectedLow = 0.5 * vLow * vLow * (1 + 0.75 * ((vLow * vLow) / 25));
    expectPositiveNorm('low-speed relativistic Ke', eLow.kineticElectrons);
    expect(Math.abs(eLow.kineticElectrons - expectedLow) / expectedLow).toBeLessThan(1e-12);
  });

  it('M2: measures nucleus spring energy from (siteX, siteY) rather than (oldX, oldY)', () => {
    const { snap, ctx } = makeEmptyFixture({
      world: { nucleusSpring: 20 },
      nCount: 1,
    });
    snap.nuclei.siteX[0] = 1.5;
    snap.nuclei.siteY[0] = 1.5;
    snap.nuclei.x[0] = 1.8; // siteX + 0.3
    snap.nuclei.y[0] = 1.5;
    // Set oldX = x so a buggy oldX anchor would give 0
    snap.nuclei.oldX[0] = 1.8;
    snap.nuclei.oldY[0] = 1.5;

    expectPositiveNorm('site displacement', snap.nuclei.x[0] - snap.nuclei.siteX[0]);
    const e = snapshotEnergy(snap, ctx);
    expect(e.nucleusSprings).toBeCloseTo(0.9, 6);
  });

  it('M3 & M4: saturates bondPotential via Option S Gaussian orbital, ignores Free electrons with stale slot >= 0, and throws on out-of-range slot', () => {
    const { snap, ctx } = makeEmptyFixture({
      eCount: 3,
      nCount: 1,
      spotCount: 2,
    });
    snap.nuclei.x[0] = 1.5;
    snap.nuclei.y[0] = 1.5;
    // Dangling spot 0 at dir = 4 (anchor exactly at nucleus (1.5, 1.5))
    ctx.bonds.spotA[0] = 0;
    ctx.bonds.spotB[0] = -1;
    ctx.bonds.spotDir[0] = 4;
    ctx.bonds.spotStiffness[0] = 24;
    ctx.bonds.spotFreeingEnergy[0] = 1.0;

    // Spot 1 at dir = 4
    ctx.bonds.spotA[1] = 0;
    ctx.bonds.spotB[1] = -1;
    ctx.bonds.spotDir[1] = 4;
    ctx.bonds.spotStiffness[1] = 20;
    ctx.bonds.spotFreeingEnergy[1] = 5.0;

    // Electron 0: Bound in slot 0 (spot 0), d = 0.5 -> 0.5 * 24 * 0.25 = 3.0 = 3 * Ef -> capped to Ef = 1.0
    snap.electrons.bound[0] = ElectronBoundState.Bound;
    snap.electrons.slot[0] = 0;
    snap.electrons.x[0] = 2.0;
    snap.electrons.y[0] = 1.5;

    // Electron 1: Bound in slot 2 (spot 1), d = 0.2 -> 0.5 * 20 * 0.04 = 0.4 < Ef
    snap.electrons.bound[1] = ElectronBoundState.Bound;
    snap.electrons.slot[1] = 2;
    snap.electrons.x[1] = 1.7;
    snap.electrons.y[1] = 1.5;

    // Electron 2: Free with stale slot 0 at d = 0.5 -> must contribute 0
    snap.electrons.bound[2] = ElectronBoundState.Free;
    snap.electrons.slot[2] = 0;
    snap.electrons.x[2] = 2.0;
    snap.electrons.y[2] = 1.5;

    const e = snapshotEnergy(snap, ctx);
    expectPositiveNorm('bondPotential', e.bondPotential);
    expect(e.bondPotential).toBeCloseTo(
      (1 - Math.exp(-3)) + 5 * (1 - Math.exp(-0.08)),
      6,
    );
    expect(e.bondPotential).toBeLessThan(3.4);

    // Zero-target check for Free electron with stale slot when Bound electrons are at anchor
    snap.electrons.x[0] = 1.5;
    snap.electrons.x[1] = 1.5;
    expect(snapshotEnergy(snap, ctx).bondPotential).toBe(0);

    // Out-of-range slot throws RangeError
    snap.electrons.slot[0] = 4; // == 2 * spotCount
    expect(() => snapshotEnergy(snap, ctx)).toThrow(RangeError);
  });

  it('V3: active vacant valence slots contribute +Ef under Option S while unused second slots contribute 0', () => {
    const { snap, ctx } = makeEmptyFixture({
      spotCount: 2,
      spotCapacity: new Uint8Array([1, 2]),
      nCount: 1,
    });
    snap.nuclei.x[0] = 1.5;
    snap.nuclei.y[0] = 1.5;
    snap.nuclei.siteX[0] = 1.5;
    snap.nuclei.siteY[0] = 1.5;
    ctx.bonds.spotA[0] = 0;
    ctx.bonds.spotB[0] = -1;
    ctx.bonds.spotDir[0] = 4;
    ctx.bonds.spotStiffness[0] = 2.0;
    ctx.bonds.spotFreeingEnergy[0] = 1.25;
    ctx.bonds.spotA[1] = 0;
    ctx.bonds.spotB[1] = -1;
    ctx.bonds.spotDir[1] = 4;
    ctx.bonds.spotStiffness[1] = 2.0;
    ctx.bonds.spotFreeingEnergy[1] = 3.5;
    const energy = snapshotEnergy(snap, ctx);
    expect(energy.bondPotential).toBeCloseTo(1.25 + 3.5 + 3.5, 6);
    expectPositiveNorm('Option S vacant bondPotential', energy.bondPotential);
    // A second spot with capacity 1 must not count its unused second slot.
    const narrow = makeEmptyFixture({
      spotCount: 1,
      spotCapacity: new Uint8Array([1]),
      nCount: 1,
    });
    narrow.snap.nuclei.x[0] = 1.5;
    narrow.snap.nuclei.y[0] = 1.5;
    narrow.snap.nuclei.siteX[0] = 1.5;
    narrow.snap.nuclei.siteY[0] = 1.5;
    narrow.ctx.bonds.spotA[0] = 0;
    narrow.ctx.bonds.spotB[0] = -1;
    narrow.ctx.bonds.spotDir[0] = 4;
    narrow.ctx.bonds.spotStiffness[0] = 2.0;
    narrow.ctx.bonds.spotFreeingEnergy[0] = 0.8;
    expect(narrow.snap.slotOccupant).toEqual(new Int32Array([-1, -1]));
    expect(snapshotEnergy(narrow.snap, narrow.ctx).bondPotential).toBeCloseTo(0.8, 6);
  });

  it('M5: enforces distSq <= 1e-24 coincidence guard in displacementOnly mode with displaced nucleus', () => {
    const { snap, ctx } = makeEmptyFixture({
      world: {
        coreRepulsion: 2.0,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
        mirrorBoundaryCore: false,
      },
      eCount: 1,
      nCount: 1,
    });
    // Nucleus at site (1, 1), rest position (1.5, 1.5), displaced by +0.2 in x to (1.7, 1.5)
    snap.nuclei.siteX[0] = 1.5;
    snap.nuclei.siteY[0] = 1.5;
    snap.nuclei.x[0] = 1.7;
    snap.nuclei.y[0] = 1.5;
    ctx.siteToNucleus[1 * ctx.width + 1] = 0;

    // Companion non-coincident position: electron at rest site (1.5, 1.5) -> UR - US != 0
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.x[0] = 1.5;
    snap.electrons.y[0] = 1.5;
    const nonCoincident = snapshotEnergy(snap, ctx).corePotential;
    expectPositiveNorm('non-coincident displacementOnly corePotential', nonCoincident);

    // Coincident position: electron exactly on displaced nucleus (1.7, 1.5) -> guarded term = 0 (unguarded is ~0.2957)
    snap.electrons.x[0] = 1.7;
    snap.electrons.y[0] = 1.5;
    const coincident = snapshotEnergy(snap, ctx).corePotential;
    expect(coincident).toBe(0);
  });

  it('M6: zeroes shielded contact nucleus core potential when mirrorBoundaryCore is false and keeps Gaussian when true in full mode', () => {
    const { snap, ctx } = makeEmptyFixture({
      world: {
        coreRepulsion: 2.0,
        coreRadius: 0.5,
        latticeScattering: 'full',
        mirrorBoundaryCore: false,
      },
      eCount: 1,
      nCount: 1,
    });
    snap.nuclei.siteX[0] = 1.5;
    snap.nuclei.siteY[0] = 1.5;
    snap.nuclei.x[0] = 1.5;
    snap.nuclei.y[0] = 1.5;
    snap.nuclei.contactShielded![0] = 1;
    ctx.siteToNucleus[1 * ctx.width + 1] = 0;

    // Free electron at r = 0.2 from shielded nucleus
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.x[0] = 1.7;
    snap.electrons.y[0] = 1.5;

    // mirrorBoundaryCore = false -> 0
    expect(snapshotEnergy(snap, ctx).corePotential).toBe(0);

    // Companion: mirrorBoundaryCore = true -> U0 * exp(-r^2 / sigma^2)
    ctx.world = { ...ctx.world, mirrorBoundaryCore: true };
    const expected = 2.0 * Math.exp(-(0.2 * 0.2) / (0.5 * 0.5));
    const mirrored = snapshotEnergy(snap, ctx).corePotential;
    expectPositiveNorm('mirrored shielded corePotential', mirrored);
    expect(mirrored).toBeCloseTo(expected, 5);
  });

  it('M7 & M8: scales magnetic energy by c^2 and electric/magnetic field energy by cellArea = dx^2', () => {
    // M7: uniform Bz = 2, E = 0, c = 5, eps0 = 1, dx = 1
    const { snap: snapB, ctx: ctxB } = makeEmptyFixture({
      world: { c: 5, epsilon0: 1, dx: 1 },
      width: 2,
      height: 2,
      nx: 2,
      ny: 2,
    });
    snapB.bz.fill(2);
    expectPositiveNorm('bz', snapB.bz);
    const eB = snapshotEnergy(snapB, ctxB);
    // 4 cells, each 0.5 * eps0 * c^2 * Bz^2 * dx^2 = 0.5 * 1 * 25 * 4 * 1 = 50 per cell -> 200 total
    expect(eB.field).toBeCloseTo(200, 10);

    // M8: uniform Ex = 1 on N faces at dx = 0.5, eps0 = 1
    const { snap: snapE, ctx: ctxE } = makeEmptyFixture({
      world: { c: 10, epsilon0: 1, dx: 0.5 },
      width: 2,
      height: 2,
    });
    snapE.ex.fill(1);
    expectPositiveNorm('ex', snapE.ex);
    const eE = snapshotEnergy(snapE, ctxE);
    const N = snapE.ex.length;
    expect(eE.field).toBeCloseTo(0.5 * 1 * N * 0.25, 10);
  });

  it('D11 & D12: evaluates snapshotEnergy.fermi to 0 for a single electron and matches K/2 sum_g invA_g (Q_g^2 - sum_p w_pg^2) for two sharing electrons in Metal', () => {
    const K = 0.6;
    const materials = new Uint8Array(16).fill(MaterialCode.Metal);

    // 1. Single free electron at (2.25, 2.25) -> exact self-pair cancellation (kills D12)
    const { snap: singleSnap, ctx: singleCtx } = makeEmptyFixture({
      world: { dx: 0.5, fermiPressure: K, electronMass: 1 },
      width: 4,
      height: 4,
      eCount: 1,
    });
    singleCtx.materials = materials;
    singleSnap.electrons.bound[0] = ElectronBoundState.Free;
    singleSnap.electrons.x[0] = 2.25;
    singleSnap.electrons.y[0] = 2.25;
    const singleE = snapshotEnergy(singleSnap, singleCtx);
    expect(singleE.fermi).toBe(0);
    expect(singleE.total).toBe(0);

    // 2. Two free electrons sharing interior Metal nodes (4..5, 4..5) at dx = 0.5 (kills D11):
    // e0 at (2.25, 2.25) -> w0 = [1/4, 1/4, 1/4, 1/4]; e1 at (2.125, 2.375) -> sum w1 = 1; invA_g = 4 on all 4 nodes.
    // U_F = K * sum_g invA_g * w0_g * w1_g = 0.6 * 4 * (1/4) * 1 = 0.6; plus KE(e0) at vx = 3, c = 5 = 6.25 -> total = 6.85.
    const { snap: pairSnap, ctx: pairCtx } = makeEmptyFixture({
      world: { dx: 0.5, fermiPressure: K, electronMass: 1, c: 5 },
      width: 4,
      height: 4,
      eCount: 4,
      nCount: 1,
      spotCount: 1,
    });
    pairCtx.materials = materials;
    pairCtx.bonds.spotStiffness[0] = 0;
    pairCtx.bonds.spotFreeingEnergy[0] = 0;
    pairSnap.electrons.bound[0] = ElectronBoundState.Free;
    pairSnap.electrons.x[0] = 2.25;
    pairSnap.electrons.y[0] = 2.25;
    pairSnap.electrons.vx[0] = 3.0;

    pairSnap.electrons.bound[1] = ElectronBoundState.Free;
    pairSnap.electrons.x[1] = 2.125;
    pairSnap.electrons.y[1] = 2.375;

    // Bound and Inactive electrons at the same spot must not contribute to U_F
    pairSnap.electrons.bound[2] = ElectronBoundState.Bound;
    pairSnap.electrons.slot[2] = 0;
    pairSnap.electrons.x[2] = 2.25;
    pairSnap.electrons.y[2] = 2.25;
    pairSnap.electrons.bound[3] = ElectronBoundState.Inactive;
    pairSnap.electrons.x[3] = 2.25;
    pairSnap.electrons.y[3] = 2.25;

    const pairE = snapshotEnergy(pairSnap, pairCtx);
    expectPositiveNorm('pair snapshotEnergy.fermi', pairE.fermi);
    expect(pairE.fermi).toBeCloseTo(0.6, 12);
    expect(pairE.total).toBeCloseTo(6.85, 12);

    // Without materials, fermi is 0
    delete pairCtx.materials;
    expect(snapshotEnergy(pairSnap, pairCtx).fermi).toBe(0);
  });

  it('P14: snapshotEnergy.fermi includes the +2 Q defNode Fermi reference-deficit term', () => {
    const K = 0.6;
    const run = (code: MaterialCode) => {
      const { snap, ctx } = makeEmptyFixture({
        world: { dx: 0.5, fermiPressure: K, electronMass: 1 },
        width: 4,
        height: 4,
        eCount: 1,
      });
      ctx.materials = new Uint8Array(16).fill(code);
      snap.electrons.bound[0] = ElectronBoundState.Free;
      snap.electrons.x[0] = 2.25;
      snap.electrons.y[0] = 2.25;
      return snapshotEnergy(snap, ctx).fermi;
    };
    expectPositiveNorm('P14 Silicon fermi', run(MaterialCode.Silicon));
    expect(run(MaterialCode.Silicon)).toBeCloseTo(K, 12);
    expect(run(MaterialCode.Metal)).toBe(0);
  });

  it('P15: snapshotEnergy subtracts hostOff = E_C(host) + K from every active vacant slot', () => {
    const K = 0.6;
    const { snap, ctx } = makeEmptyFixture({
      world: { dx: 0.5, fermiPressure: K, electronMass: 1 },
      width: 4,
      height: 4,
      nCount: 1,
      spotCount: 1,
      spotCapacity: new Uint8Array([1]),
    });
    ctx.materials = new Uint8Array(16).fill(MaterialCode.Silicon);
    ctx.bonds.spotA[0] = 0;
    ctx.bonds.spotCapacity![0] = 1;
    ctx.bonds.spotStiffness[0] = 2.2;
    ctx.bonds.spotFreeingEnergy[0] = 2.7;
    snap.nuclei.siteX[0] = 1.5;
    snap.nuclei.siteY[0] = 1.5;
    snap.slotOccupant[0] = -1;
    const e = snapshotEnergy(snap, ctx);
    expectPositiveNorm('P15 vacant-slot bondPotential', Math.abs(e.bondPotential));
    expect(e.bondPotential).toBeCloseTo(2.7 - (1.35 + K), 12);
  });

  it('P15b: virtual host code 9 contributes the 0.875 Fermi deficit at a balanced sparse junction', () => {
    const K = 0.6;
    const { snap, ctx } = makeEmptyFixture({
      world: { dx: 0.5, fermiPressure: K, electronMass: 1 },
      width: 8,
      height: 8,
      eCount: 1,
    });
    const materials = new Uint8Array(64).fill(MaterialCode.Silicon);
    materials[3 * 8 + 3] = MaterialCode.Donor;
    materials[5 * 8 + 5] = MaterialCode.Donor;
    materials[5 * 8 + 3] = MaterialCode.Acceptor;
    materials[3 * 8 + 5] = MaterialCode.Acceptor;
    ctx.materials = materials;
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.x[0] = 4.5;
    snap.electrons.y[0] = 4.5;
    const e = snapshotEnergy(snap, ctx);
    expectPositiveNorm('P15b code-9 fermi', e.fermi);
    expect(e.fermi).toBeCloseTo(0.5 * K * 2 * 0.875, 12);
  });

  it('D13: evaluates walkable dual-area normalization next to a vertical Metal|Vacuum wall at x = I >= 1, at a convex corner, and across evaluatorContext switchOpen', () => {
    const K = 0.6;
    const width = 6;
    const height = 6;
    const materials = new Uint8Array(width * height).fill(MaterialCode.Vacuum);
    for (let j = 2; j < 5; j++) {
      for (let i = 2; i < 5; i++) {
        materials[j * width + i] = MaterialCode.Metal;
      }
    }

    // 1. Vertical wall at x = 2 (I = 2 >= 1) at dx = 0.25 (kN = 4, invQ = 64):
    // Both electrons at (2.125, 3.25) -> u = 8.5, v = 13.0 -> nodes (8, 13) [wall, m = 2, invA = 32, w = 0.5]
    // and (9, 13) [interior, m = 4, invA = 16, w = 0.5]. U_F = 0.6 * (32 * 0.25 + 16 * 0.25) = 7.2.
    const { snap: wallSnap, ctx: wallCtx } = makeEmptyFixture({
      world: { dx: 0.25, fermiPressure: K },
      width,
      height,
      eCount: 2,
    });
    wallCtx.materials = materials;
    wallSnap.electrons.bound[0] = ElectronBoundState.Free;
    wallSnap.electrons.bound[1] = ElectronBoundState.Free;
    wallSnap.electrons.x[0] = 2.125;
    wallSnap.electrons.y[0] = 3.25;
    wallSnap.electrons.x[1] = 2.125;
    wallSnap.electrons.y[1] = 3.25;

    const wallE = snapshotEnergy(wallSnap, wallCtx);
    expectPositiveNorm('wall snapshotEnergy.fermi', wallE.fermi);
    expect(wallE.fermi).toBeCloseTo(7.2, 12);

    // 2. Convex corner at (2, 2) at dx = 0.5 (kN = 2, invQ = 16):
    // Both electrons at (2.125, 2.125) -> fx = 0.25, fy = 0.25 -> w = [9/16, 3/16, 3/16, 1/16]
    // on nodes (4,4)[m=1, invA=16], (5,4)[m=2, invA=8], (4,5)[m=2, invA=8], (5,5)[m=4, invA=4].
    // sum_g invA_g * w_g^2 = 81/16 + 9/32 + 9/32 + 1/64 = 361/64 -> U_F = 0.6 * 361 / 64 = 3.384375.
    const { snap: cornerSnap, ctx: cornerCtx } = makeEmptyFixture({
      world: { dx: 0.5, fermiPressure: K },
      width,
      height,
      eCount: 2,
    });
    cornerCtx.materials = materials;
    cornerSnap.electrons.bound[0] = ElectronBoundState.Free;
    cornerSnap.electrons.bound[1] = ElectronBoundState.Free;
    cornerSnap.electrons.x[0] = 2.125;
    cornerSnap.electrons.y[0] = 2.125;
    cornerSnap.electrons.x[1] = 2.125;
    cornerSnap.electrons.y[1] = 2.125;

    const cornerE = snapshotEnergy(cornerSnap, cornerCtx);
    expectPositiveNorm('convex corner snapshotEnergy.fermi', cornerE.fermi);
    expect(cornerE.fermi).toBeCloseTo(3.384375, 12);

    // 3. Live switchOpen getter on evaluatorContext(state) toggles Switch walkability
    const swScene = createScene(4, 4, 1);
    paintRect(swScene, 1, 1, 3, 3, MaterialCode.Switch);
    swScene.switchOpen = false;
    const swState = buildSimState(swScene, { dx: 0.5, fermiPressure: K, coreRepulsion: 0 });
    const liveCtx = evaluatorContext(swState);
    const { snap: swSnap } = makeEmptyFixture({ world: swState.world, width: 4, height: 4, eCount: 2 });
    swSnap.electrons.bound[0] = ElectronBoundState.Free;
    swSnap.electrons.bound[1] = ElectronBoundState.Free;
    swSnap.electrons.x[0] = 2.0;
    swSnap.electrons.y[0] = 2.0;
    swSnap.electrons.x[1] = 2.0;
    swSnap.electrons.y[1] = 2.0;

    const closedSwitchFermi = snapshotEnergy(swSnap, liveCtx).fermi;
    expectPositiveNorm('closed-switch fermi', closedSwitchFermi);
    expect(closedSwitchFermi).toBeCloseTo(2.4, 12); // node (4, 4) interior of [1,3)x[1,3): m=4, invA=4 -> 0.6 * 4 = 2.4
    swState.scene.switchOpen = true;
    expect(snapshotEnergy(swSnap, liveCtx).fermi).toBe(0);
  });
});

describe('snapshotTotalCharge and snapshotMomentum closed-form oracles', () => {
  it('M9: counts nuclear charge minus non-Inactive electrons', () => {
    const { snap } = makeEmptyFixture({ eCount: 3, nCount: 3 });
    snap.nuclei.charge.fill(1);
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.bound[1] = ElectronBoundState.Bound;
    snap.electrons.bound[2] = ElectronBoundState.Inactive;

    const q = snapshotTotalCharge(snap);
    expectPositiveNorm('totalCharge', q);
    expect(q).toBe(1);
  });

  it('B2: includes continuous sub-quantum pad reservoir charge sum(rhoPad) * dx^2 in snapshotTotalCharge', () => {
    const { snap } = makeEmptyFixture({
      world: { dx: 0.5 },
      width: 4,
      height: 4,
      eCount: 3,
      nCount: 2,
    });
    snap.nuclei.charge.fill(1);
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.bound[1] = ElectronBoundState.Bound;
    snap.electrons.bound[2] = ElectronBoundState.Inactive;
    snap.dx = 0.5;
    snap.rhoPad = new Float32Array(snap.rho.length);
    // dx^2 = 0.25; (1.0 + 0.4) * 0.25 = +0.35 sub-quantum charge
    snap.rhoPad[0] = 1.0;
    snap.rhoPad[1] = 0.4;

    expectPositiveNorm('rhoPad', snap.rhoPad);
    const qPos = snapshotTotalCharge(snap);
    expect(Math.abs(qPos - 0.35)).toBeLessThanOrEqual(1e-6);

    snap.rhoPad[0] = -1.0;
    snap.rhoPad[1] = -0.4;
    const qNeg = snapshotTotalCharge(snap);
    expect(Math.abs(qNeg - -0.35)).toBeLessThanOrEqual(1e-6);
  });

  it('M10 & M11: weights nuclear momentum by mass, weights electron momentum by Lorentz gamma, and excludes Inactive electrons', () => {
    const { snap, ctx } = makeEmptyFixture({
      world: { electronMass: 2, c: 5 },
      eCount: 2,
      nCount: 2,
    });
    // Electron 0 active at v = (1.5, -2.0), c = 5 -> v^2 = 6.25, gamma = 2 / sqrt(3); Electron 1 Inactive with stale velocity
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.vx[0] = 1.5;
    snap.electrons.vy[0] = -2.0;
    snap.electrons.bound[1] = ElectronBoundState.Inactive;
    snap.electrons.vx[1] = 2.0;
    snap.electrons.vy[1] = 3.0;

    // Two nuclei of masses 100 and 400 with vx 0.5 and 0.25 -> pxNuclei = 150
    snap.nuclei.mass[0] = 100;
    snap.nuclei.vx[0] = 0.5;
    snap.nuclei.vy[0] = -0.2;
    snap.nuclei.mass[1] = 400;
    snap.nuclei.vx[1] = 0.25;
    snap.nuclei.vy[1] = 0.1;

    const g = 2 / Math.sqrt(3);
    const p = snapshotMomentum(snap, ctx);
    expectPositiveNorm('pxElectrons', p.pxElectrons);
    expectPositiveNorm('pxNuclei', p.pxNuclei);
    expect(p.pxElectrons).toBeCloseTo(g * 2 * 1.5, 12);
    expect(p.pyElectrons).toBeCloseTo(g * 2 * -2.0, 12);
    expect(p.pxNuclei).toBeCloseTo(150, 6);
    expect(p.pyNuclei).toBeCloseTo(20, 6);
  });
});

describe('poissonResidual and continuityResidual closed-form oracles', () => {
  it('M13: evaluates 9-point Mehrstellen residual to 0 on manufactured quadratic phi = -rho * x^2 / (2 * eps0)', () => {
    const nx = 6;
    const ny = 6;
    const dx = 0.5;
    const eps0 = 2.0;
    const rho0 = 1.6;
    const stride = nx + 1;
    const phi = new Float32Array(stride * (ny + 1));
    const rho = new Float32Array(stride * (ny + 1)).fill(rho0);

    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = i * dx;
        phi[j * stride + i] = (-rho0 * x * x) / (2 * eps0);
      }
    }

    expectPositiveNorm('manufactured phi', phi);
    const res = poissonResidual(phi, rho, nx, ny, dx, eps0);
    expect(res).toBeLessThan(1e-5);

    // Perturb one interior node and verify pinned skips it when marked > 0
    const centerIdx = 3 * stride + 3;
    phi[centerIdx] += 5.0;
    expect(poissonResidual(phi, rho, nx, ny, dx, eps0)).toBeGreaterThan(10);
    const pinned = new Uint8Array(stride * (ny + 1));
    for (let j = 1; j < ny; j++) {
      for (let i = 1; i < nx; i++) {
        pinned[j * stride + i] = 1;
      }
    }
    expect(poissonResidual(phi, rho, nx, ny, dx, eps0, pinned)).toBe(0);
  });

  it('M15: evaluates discrete continuity residual to 0 for integer charge crossing x and y faces', () => {
    const nx = 4;
    const ny = 4;
    const stride = nx + 1;
    const rho0 = new Int32Array(stride * (ny + 1));
    const rho1 = new Int32Array(stride * (ny + 1));
    const jx = new Int32Array(nx * (ny + 1));
    const jy = new Int32Array(stride * ny);

    const Q = 131072;
    // Charge Q moves across x-face (i=1, j=2) from node (1, 2) to node (2, 2)
    rho0[2 * stride + 1] = Q;
    rho1[2 * stride + 2] = Q;
    jx[2 * nx + 1] = Q;

    expectPositiveNorm('jx', jx);
    expect(continuityResidual(rho0, rho1, jx, jy, nx, ny)).toBe(0);

    // Also cross y-face (i=2, j=2) from node (2, 2) to node (2, 3)
    rho1[2 * stride + 2] = 0;
    rho1[3 * stride + 2] = Q;
    jy[2 * stride + 2] = Q;
    expectPositiveNorm('jy', jy);
    expect(continuityResidual(rho0, rho1, jx, jy, nx, ny)).toBe(0);
  });
});

describe('Yee sub-box Poynting, field energy and Langevin bath oracles', () => {
  const box = { i0: 2, i1: 5, j0: 2, j1: 5 };

  it('P7: bottom-face inward Poynting flux is +invMu0 * Ex * Bz_avg * dx', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: Math.sqrt(50), epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    const oneCell = { i0: 2, i1: 3, j0: 2, j1: 3 };
    for (let i = oneCell.i0; i < oneCell.i1; i++) {
      snap.ex[oneCell.j0 * nx + i] = -2;
      snap.bz[oneCell.j0 * nx + i] = 2;
      snap.bz[(oneCell.j0 - 1) * nx + i] = 2;
    }
    expectPositiveNorm('bottom-face Ex', snap.ex);
    expect(yeeSubBoxInwardPoyntingPower(snap, ctx, oneCell)).toBeCloseTo(100.0, 6);
  });

  it('P6 & P8: top face averages both adjacent Bz cells and scales by invMu0 = eps0 * c^2', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 2, epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    const oneCell = { i0: 2, i1: 3, j0: 2, j1: 3 };
    for (let i = oneCell.i0; i < oneCell.i1; i++) {
      snap.ex[oneCell.j1 * nx + i] = 1;
      snap.bz[oneCell.j1 * nx + i] = 3;
      snap.bz[(oneCell.j1 - 1) * nx + i] = 1;
    }
    expectPositiveNorm('top-face Ex', snap.ex);
    expect(yeeSubBoxInwardPoyntingPower(snap, ctx, oneCell)).toBeCloseTo(4.0, 6);
  });

  it('P9: shared boundary Ex faces carry the boundary trapezoid weight 0.5', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 1, epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    for (let j = box.j0; j <= box.j1; j++) {
      for (let i = box.i0; i < box.i1; i++) {
        snap.ex[j * nx + i] = 1;
      }
    }
    // 3 columns x (0.5 + 1 + 1 + 0.5) rows x 0.5 * eps0 * dx^2 = 1.125
    expect(yeeSubBoxEmEnergy(snap, ctx, box)).toBeCloseTo(1.125, 9);
  });

  it('P11: sums Bz over Yee cells and scales by the cell area dx^2', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 1, epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    const fluxBox = { i0: 2, i1: 4, j0: 2, j1: 4 };
    for (let j = fluxBox.j0; j < fluxBox.j1; j++) {
      for (let i = fluxBox.i0; i < fluxBox.i1; i++) {
        snap.bz[j * nx + i] = 2;
      }
    }
    // 4 Yee cells x Bz = 2 x dx^2 = 0.25 -> 2.0 (a dx scaling would give 4.0)
    expect(yeeSubBoxMagneticFlux(snap, ctx, fluxBox)).toBeCloseTo(2.0, 9);
  });

  it('P12: magnetic energy includes 1 / mu0 = eps0 * c^2 and the Yee cell area', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 5, epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    const energyBox = { i0: 2, i1: 4, j0: 2, j1: 4 };
    for (let j = energyBox.j0; j < energyBox.j1; j++) {
      for (let i = energyBox.i0; i < energyBox.i1; i++) {
        snap.bz[j * nx + i] = 2;
      }
    }
    // 0.5 * eps0 * c^2 * 4 cells * Bz^2 = 4 * dx^2 = 0.25 -> 50.0
    expect(yeeSubBoxMagneticEnergy(snap, ctx, energyBox)).toBeCloseTo(50.0, 9);
  });

  it('P13: circulates E counter-clockwise with bottom-minus-top Ex and right-minus-left Ey', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 1, epsilon0: 1 },
    });
    const nx = Math.round(ctx.width / ctx.world.dx);
    const strideEy = nx + 1;
    const circBox = { i0: 2, i1: 4, j0: 2, j1: 4 };
    for (let i = circBox.i0; i < circBox.i1; i++) {
      snap.ex[circBox.j0 * nx + i] = 1;
      snap.ex[circBox.j1 * nx + i] = 2;
    }
    for (let j = circBox.j0; j < circBox.j1; j++) {
      snap.ey[j * strideEy + circBox.i0] = 8;
      snap.ey[j * strideEy + circBox.i1] = 4;
    }
    // (1 - 2) * 2 * 0.5 + (4 - 8) * 2 * 0.5 = -1 - 4 = -5
    expect(yeeSubBoxElectricCirculation(snap, ctx, circBox)).toBeCloseTo(-5.0, 9);
  });

  it('P10: exact Dunkel-Hanggi bath power heats a cold damped free electron', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: {
        c: 5,
        electronMass: 1,
        heatExchangeRate: 0.1,
        surroundingsTemperature: 0.25,
        dampedWall: true,
        coreRepulsion: 0,
      },
      eCount: 1,
    });
    snap.electrons.x[0] = 2.0;
    snap.electrons.y[0] = 2.0;
    snap.electrons.bound[0] = ElectronBoundState.Free;
    const energy = subBoxEnergyAndBathPower(snap, ctx, box);
    expect(energy.bathPower).toBeCloseTo(-0.05, 4);
  });

  it('P10: bound electrons receive the unscaled Dunkel-Hanggi noise', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: {
        c: 5,
        electronMass: 1,
        heatExchangeRate: 0.1,
        surroundingsTemperature: 0.25,
        dampedWall: true,
        coreRepulsion: 0,
      },
      eCount: 1,
      spotCount: 2,
      nCount: 1,
    });
    snap.electrons.x[0] = 2.0;
    snap.electrons.y[0] = 2.0;
    snap.electrons.bound[0] = ElectronBoundState.Bound;
    snap.electrons.slot[0] = 0;
    snap.nuclei.x[0] = 0;
    snap.nuclei.y[0] = 0;
    snap.nuclei.siteX[0] = 0;
    snap.nuclei.siteY[0] = 0;
    ctx.bonds.spotA[0] = 0;
    ctx.bonds.spotStiffness[0] = 1.0;
    ctx.bonds.spotFreeingEnergy[0] = 1.0;
    const energy = subBoxEnergyAndBathPower(snap, ctx, box);
    expect(energy.bathPower).toBeCloseTo(-0.05, 4);
  });

  it('excludes Inactive electrons and rejects malformed sub-boxes', () => {
    const { snap, ctx } = makeEmptyFixture({
      width: 4,
      height: 4,
      world: { c: 5, heatExchangeRate: 0.1, surroundingsTemperature: 0.25, dampedWall: true },
      eCount: 1,
    });
    snap.electrons.x[0] = 2.0;
    snap.electrons.y[0] = 2.0;
    snap.electrons.bound[0] = ElectronBoundState.Inactive;
    expect(subBoxEnergyAndBathPower(snap, ctx, box).bathPower).toBe(0);
    expect(() => yeeSubBoxEmEnergy(snap, ctx, { i0: 0, i1: 5, j0: 2, j1: 5 })).toThrow(/YeeSubBox/);
    expect(() => yeeSubBoxInwardPoyntingPower(snap, ctx, { i0: 2, i1: 2, j0: 2, j1: 5 })).toThrow(/YeeSubBox/);
  });
});

describe('PHYS-5 1D-C band-collar closed-form oracles', () => {
  const bandFixtureAt = (scene: ReturnType<typeof createScene>, x: number, y: number) => {
    const { snap, ctx } = makeEmptyFixture({
      width: scene.width,
      height: scene.height,
      eCount: 1,
      world: {
        fermiPressure: 0,
        coreRepulsion: 0,
        nucleusSpring: 0,
        heatExchangeRate: 0,
      },
    });
    snap.electrons.bound[0] = ElectronBoundState.Free;
    snap.electrons.x[0] = x;
    snap.electrons.y[0] = y;
    ctx.materials = scene.materials;
    ctx.switchOpen = false;
    return { snap, ctx };
  };

  it('M6: Donor | Silicon collar U_band(x,y) matches 0.70 eV at (2.89,2.5) vs 0.05 eV plateau in both energy evaluators', () => {
    const scene = createScene(6, 6, 1);
    paintRect(scene, 0, 0, 3, 6, MaterialCode.Donor);
    paintRect(scene, 3, 0, 6, 6, MaterialCode.Silicon);
    const box = { i0: 1, i1: 11, j0: 1, j1: 11 };
    const collar = bandFixtureAt(scene, 2.89, 2.5);
    const collarEnergy = snapshotEnergy(collar.snap, collar.ctx);
    expect(collarEnergy.bondPotential).toBeCloseTo(0.70, 5);
    const collarSubBox = subBoxEnergyAndBathPower(collar.snap, collar.ctx, box);
    expect(collarSubBox.bondPotential).toBeCloseTo(0.70, 5);

    const plateau = bandFixtureAt(scene, 1.5, 2.5);
    const plateauEnergy = snapshotEnergy(plateau.snap, plateau.ctx);
    expect(plateauEnergy.bondPotential).toBeCloseTo(0.05, 6);
  });

  it('Silicon | Insulator and code 9 scenes stay on flat 1.35 eV without collar bleed', () => {
    const siliconInsulator = createScene(6, 6, 2);
    paintRect(siliconInsulator, 0, 0, 3, 6, MaterialCode.Silicon);
    paintRect(siliconInsulator, 3, 0, 6, 6, MaterialCode.Insulator);
    const box = { i0: 1, i1: 11, j0: 1, j1: 11 };
    const siBoundary = bandFixtureAt(siliconInsulator, 2.95, 2.5);
    expect(snapshotEnergy(siBoundary.snap, siBoundary.ctx).bondPotential).toBeCloseTo(1.35, 6);
    expect(subBoxEnergyAndBathPower(siBoundary.snap, siBoundary.ctx, box).bondPotential).toBeCloseTo(1.35, 6);

    const code9Scene = createScene(6, 6, 3);
    paintRect(code9Scene, 0, 0, 6, 6, MaterialCode.Silicon);
    code9Scene.materials[2 * 6 + 2] = MaterialCode.Acceptor;
    code9Scene.materials[2 * 6 + 4] = MaterialCode.Donor;
    for (const x of [3.05, 3.95]) {
      const code9 = bandFixtureAt(code9Scene, x, 2.5);
      expect(snapshotEnergy(code9.snap, code9.ctx).bondPotential).toBeCloseTo(1.35, 6);
      expect(subBoxEnergyAndBathPower(code9.snap, code9.ctx, box).bondPotential).toBeCloseTo(1.35, 6);
    }
  });
});

describe('guard helpers unit checks', () => {
  it('expectPositiveNorm rejects 0, NaN, and Infinity, and returns max |v| for positive norms', () => {
    expect(expectPositiveNorm('scalar', -2.5)).toBe(2.5);
    expect(expectPositiveNorm('array', new Float32Array([-1, 0, -4.5, 3]))).toBe(4.5);
    expect(() => expectPositiveNorm('zero scalar', 0)).toThrow();
    expect(() => expectPositiveNorm('zero array', new Float32Array([0, 0]))).toThrow();
    expect(() => expectPositiveNorm('nan array', new Float32Array([1, Number.NaN]))).toThrow();
    expect(() => expectPositiveNorm('inf scalar', Number.POSITIVE_INFINITY)).toThrow();
  });

  it('withValidationScope pops validation scope and fails when popErrorScope returns a GPUError', async () => {
    const scopes: string[] = [];
    const okDevice = {
      pushErrorScope: (f: string) => scopes.push(f),
      popErrorScope: async () => null,
    } as unknown as GPUDevice;
    const val = await withValidationScope(okDevice, async () => 42);
    expect(val).toBe(42);
    expect(scopes).toEqual(['validation']);

    const badDevice = {
      pushErrorScope: () => {},
      popErrorScope: async () => ({ message: 'invalid bind group' }),
    } as unknown as GPUDevice;
    await expect(withValidationScope(badDevice, () => 'nope')).rejects.toThrow(/GPUValidationError/);
  });
});
