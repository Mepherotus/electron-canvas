import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { buildSimState } from '../../src/sim/simState.js';
import { morphSceneCells } from '../../src/sim/morph.js';
import { evaluatorContext, snapshotEnergy } from '../../src/webgpu/evaluators.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';
import { expectPositiveNorm } from '../gpu/helpers/guard.js';

function snapshotFromSimState(state: ReturnType<typeof buildSimState>): GpuSnapshot {
  const eCount = state.electrons.count;
  const nCount = state.nuclei.count;
  return {
    electrons: {
      x: Float32Array.from(state.electrons.x.subarray(0, eCount)),
      y: Float32Array.from(state.electrons.y.subarray(0, eCount)),
      vx: Float32Array.from(state.electrons.vx.subarray(0, eCount)),
      vy: Float32Array.from(state.electrons.vy.subarray(0, eCount)),
      oldX: Float32Array.from(state.electrons.x.subarray(0, eCount)),
      oldY: Float32Array.from(state.electrons.y.subarray(0, eCount)),
      bound: Uint32Array.from(state.electrons.bound.subarray(0, eCount)),
      slot: Int32Array.from(state.electrons.slot.subarray(0, eCount)),
    },
    nuclei: {
      x: Float32Array.from(state.nuclei.x.subarray(0, nCount)),
      y: Float32Array.from(state.nuclei.y.subarray(0, nCount)),
      vx: Float32Array.from(state.nuclei.vx.subarray(0, nCount)),
      vy: Float32Array.from(state.nuclei.vy.subarray(0, nCount)),
      siteX: Float32Array.from(state.nuclei.siteX.subarray(0, nCount)),
      siteY: Float32Array.from(state.nuclei.siteY.subarray(0, nCount)),
      oldX: Float32Array.from(state.nuclei.x.subarray(0, nCount)),
      oldY: Float32Array.from(state.nuclei.y.subarray(0, nCount)),
      charge: Float32Array.from(state.nuclei.charge.subarray(0, nCount)),
      mass: Float32Array.from(state.nuclei.mass.subarray(0, nCount)),
      siteIndex: Uint32Array.from(state.nuclei.site.subarray(0, nCount)),
      contactShielded: Uint32Array.from(state.nuclei.contactShielded.subarray(0, nCount)),
      spots: Int32Array.from(state.bonds.spotsOfNucleus.subarray(0, nCount * 4)),
    },
    slotOccupant: Int32Array.from(
      state.bonds.slotOccupant.subarray(0, 2 * state.bonds.spotCount),
    ),
    ex: Float32Array.from(state.grid.ex),
    ey: Float32Array.from(state.grid.ey),
    bz: Float32Array.from(state.grid.bz),
    jx: Float32Array.from(state.grid.jx),
    jy: Float32Array.from(state.grid.jy),
    rho: Float32Array.from(state.grid.rho),
    stepState: {
      step: 0,
      transfers: 0,
      lastTransferStep: -1,
      hasSmoothed: 0,
      smoothedVoltage: 0,
      lastVMeas: 0,
    },
    counters: new Int32Array(0),
  };
}

describe('evaluatorContext live bond getter across morphSceneCells (M14)', () => {
  it('context built before morphing Metal -> Silicon reads the new bond topology without throwing RangeError', () => {
    const scene = createScene(10, 10, 42);
    paintRect(scene, 2, 2, 8, 8, MaterialCode.Metal);
    const state = buildSimState(scene, { ...DEFAULT_WORLD, dampedWall: true });
    expect(state.bonds.spotCount).toBe(0);

    const ctx = evaluatorContext(state);

    morphSceneCells(state, [
      { x0: 2, y0: 2, x1: 7, y1: 7, material: MaterialCode.Silicon },
    ]);
    expect(state.bonds.spotCount).toBeGreaterThan(0);

    // Displace bound electrons off their anchors so bondPotential > 0
    for (let i = 0; i < state.electrons.count; i++) {
      if (state.electrons.bound[i] === ElectronBoundState.Bound) {
        state.electrons.x[i] += 0.12;
      }
    }

    const snap = snapshotFromSimState(state);
    let energy!: ReturnType<typeof snapshotEnergy>;
    expect(() => {
      energy = snapshotEnergy(snap, ctx);
    }).not.toThrow();

    const freshEnergy = snapshotEnergy(snap, evaluatorContext(state));
    expectPositiveNorm('morphed Silicon bondPotential', energy.bondPotential);
    expect(energy).toEqual(freshEnergy);
  });
});
