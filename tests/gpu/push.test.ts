/**
 * @module tests/gpu/push.test.ts — Stage-level GPU verification for `PushStage` boundary confinement, empty scenes, core-repulsion shielding, and strictly local open-switch unit-cell confinement.
 * @scope Verifies `f32` edge reflection, empty-particle dispatch, high-field L-corner conductor confinement, suppression of fictitious vacuum/contact boundary-core repulsion, `1e30` intra-switch and high-energy open-switch reflection, and open-`Switch` Fermi dual-area exclusion on `buildSimState` scenes.
 * @anti-scope Analytical Boris cyclotron, `E x B`, pure-`E`, specular `F1.1`/`F1.2`, domain-wall, and stagger/deposit oracles live in `tests/gpu/tier1-particles.test.ts`; must never import `Engine` or CPU push routines.
 * @invariants
 * - EVERY GPU test in this file SHALL execute inside `withValidationScope(device, ...)`.
 * - EVERY zero-target or reflection assertion SHALL pair with a positive companion norm via `expectPositiveNorm`.
 * - WHEN the scene `Switch` is open, EVERY electron in a `Switch` unit cell SHALL stay inside its home `(floor(x0), floor(y0))` cell after a `push` step with no position snap or ad-hoc velocity kick.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { createScene, paintRect, MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { buildSimState } from '../../src/sim/simState.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('PushStage', () => {
  it('handles edge reflection in f32 (Review Focus 3)', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(10, 10, 1);
      paintRect(scene, 0, 4, 10, 6, MaterialCode.Metal);
      const state = buildSimState(scene);
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      expect(state.electrons.count).toBeGreaterThan(0);
      state.electrons.x[0] = 10 - 1e-6;
      state.electrons.vx[0] = 3;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);
        const snap = await gpu.readSnapshot();

        const x = snap.electrons.x[0];
        const vx = snap.electrons.vx[0];

        expectPositiveNorm('reflected |vx|', vx);
        expect(x).toBeLessThan(10);
        expect(Math.floor(x)).toBeLessThanOrEqual(9);
        expect(vx).toBeLessThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('handles empty scene without particles cleanly', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(10, 10, 1);
      const state = buildSimState(scene);
      const gpu = await WebGPUEngine.create(device, state);
      try {
        expect(() => gpu.runStages(['push'])).not.toThrow();
      } finally {
        gpu.destroy();
      }
    });
  });

  it('keeps all free electrons strictly inside conductor sites under high field and corner collisions', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(20, 20, 1);
      paintRect(scene, 4, 4, 16, 7, MaterialCode.Metal);
      paintRect(scene, 13, 7, 16, 16, MaterialCode.Metal);
      const state = buildSimState(scene, { dampedWall: true, c: 5 });

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setExternalField(2.5, 2.5);
        for (let step = 0; step < 40; step++) {
          gpu.runStages(['push']);
        }
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.electrons.vx', snap.electrons.vx);
        for (let i = 0; i < snap.electrons.x.length; i++) {
          if (snap.electrons.bound[i] === 0) {
            const si = Math.floor(snap.electrons.x[i]);
            const sj = Math.floor(snap.electrons.y[i]);
            expect(siteMaterial(scene, si, sj)).toBe(MaterialCode.Metal);
            expect(Math.hypot(snap.electrons.vx[i], snap.electrons.vy[i])).toBeLessThan(
              state.world.c,
            );
          }
        }
      } finally {
        gpu.destroy();
      }
    });
  });

  it('free electron near conductor-vacuum boundary does not receive fictitious boundary-core repulsion', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 1, 3, 3, MaterialCode.Metal);

      const state = buildSimState(scene, {
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 2.85;
      state.electrons.y[0] = 2.5;
      state.electrons.vx[0] = 0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);
        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.electrons.x[0]', snap.electrons.x[0]);
        expect(snap.electrons.vx[0]).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  // Temporary stage check owned by PHYS-0: open-switch reflection in PushStage.
  it('open switch reflects electrons in GPU push stage', async () => {    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
      paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
      scene.switchOpen = true;

      const state = buildSimState(scene, {
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 2.99;
      state.electrons.y[0] = 2.5;
      state.electrons.vx[0] = 2.0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSwitchOpen(true);
        gpu.runStages(['push']);

        const snap = await gpu.readSnapshot();
        expectPositiveNorm('reflected |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(3.0);
        expect(snap.electrons.vx[0]).toBeLessThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  // Temporary stage check owned by PHYS-0: open-switch reflection when leaving switch in PushStage.
  it('open switch reflects electrons attempting to leave switch in GPU push stage', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
      paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
      scene.switchOpen = true;

      const state = buildSimState(scene, {
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 3.01;
      state.electrons.y[0] = 2.5;
      state.electrons.vx[0] = -2.0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSwitchOpen(true);
        gpu.runStages(['push']);

        const snapLeave = await gpu.readSnapshot();
        expectPositiveNorm('reflected |vx|', snapLeave.electrons.vx[0]);
        expect(snapLeave.electrons.x[0]).toBeGreaterThanOrEqual(3.0);
        expect(snapLeave.electrons.vx[0]).toBeGreaterThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('open switch reflects a free electron at an internal Switch|Switch unit-cell face', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
      paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
      scene.switchOpen = true;

      const state = buildSimState(scene, {
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
        fermiPressure: 0,
        heatExchangeRate: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 3.97;
      state.electrons.y[0] = 2.5;
      state.electrons.vx[0] = 2.0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSwitchOpen(true);
        gpu.runStages(['push']);

        const snap = await gpu.readSnapshot();
        expectPositiveNorm('reflected |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(4.0);
        expect(snap.electrons.vx[0]).toBeLessThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('open switch barrier reflects flyback electrons above the retired 6 eV bound', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
      paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
      scene.switchOpen = true;

      const state = buildSimState(scene, {
        c: 10,
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
        fermiPressure: 0,
        heatExchangeRate: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      // |v| = 4 at c = 10 gives (gamma - 1) m c^2 = 9.11 eV > 6.0 eV.
      state.electrons.x[0] = 2.98;
      state.electrons.y[0] = 2.5;
      state.electrons.vx[0] = 4.0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.setSwitchOpen(true);
        gpu.runStages(['push']);

        const snap = await gpu.readSnapshot();
        expectPositiveNorm('reflected |vx|', snap.electrons.vx[0]);
        expect(snap.electrons.x[0]).toBeLessThan(3.0);
        expect(snap.electrons.vx[0]).toBeLessThan(0);
      } finally {
        gpu.destroy();
      }
    });
  });

  it('open Switch and Vacuum present identical Fermi walkability while closed Switch differs', async () => {
    await withValidationScope(device, async () => {
      const runFermiCase = async (switchState: 'vacuum' | 'open' | 'closed'): Promise<number> => {
        const scene = createScene(6, 6, 1);
        paintRect(scene, 1, 2, 3, 4, MaterialCode.Metal);
        if (switchState !== 'vacuum') {
          paintRect(scene, 3, 2, 5, 4, MaterialCode.Switch);
          scene.switchOpen = switchState === 'open';
        }

        const state = buildSimState(scene, {
          coreRepulsion: 0,
          coreRadius: 0.5,
          latticeScattering: 'displacementOnly',
          fermiPressure: 0.6,
          heatExchangeRate: 0,
        });
        state.grid.ex.fill(0);
        state.grid.ey.fill(0);
        state.grid.bz.fill(0);

        state.electrons.bound.fill(ElectronBoundState.Inactive);
        for (let k = 0; k < 2; k++) {
          state.electrons.x[k] = 2.85 + 0.05 * k;
          state.electrons.y[k] = 2.75;
          state.electrons.vx[k] = 0;
          state.electrons.vy[k] = 0;
          state.electrons.bound[k] = ElectronBoundState.Free;
        }

        const gpu = await WebGPUEngine.create(device, state);
        try {
          if (switchState !== 'vacuum') {
            gpu.setSwitchOpen(switchState === 'open');
          }
          gpu.runStages(['deposit', 'push']);
          const snap = await gpu.readSnapshot();
          return snap.electrons.vx[0]!;
        } finally {
          gpu.destroy();
        }
      };

      const vxVac = await runFermiCase('vacuum');
      const vxOpenSw = await runFermiCase('open');
      const vxClosedSw = await runFermiCase('closed');

      expectPositiveNorm('vacuum Fermi |vx|', vxVac);
      expect(Math.abs(vxVac)).toBeGreaterThan(1e-4);
      expect(vxOpenSw).toBe(vxVac);
      expect(Math.abs(vxClosedSw - vxVac)).toBeGreaterThan(1e-4);
    });
  });

  it('contact-shielded electrode nuclei do not exert core repulsion in GPU push stage', async () => {
    await withValidationScope(device, async () => {
      const scene = createScene(6, 6, 1);
      paintRect(scene, 1, 1, 3, 3, MaterialCode.ContactPlus);
      paintRect(scene, 3, 1, 5, 3, MaterialCode.Metal);

      const state = buildSimState(scene, {
        coreRepulsion: 0.45,
        coreRadius: 0.5,
        latticeScattering: 'displacementOnly',
        heatExchangeRate: 0,
        fermiPressure: 0,
      });
      state.grid.ex.fill(0);
      state.grid.ey.fill(0);
      state.grid.bz.fill(0);

      state.electrons.x[0] = 2.85;
      state.electrons.y[0] = 1.5;
      state.electrons.vx[0] = 0;
      state.electrons.vy[0] = 0;

      const gpu = await WebGPUEngine.create(device, state);
      try {
        gpu.runStages(['push']);

        const snap = await gpu.readSnapshot();
        expectPositiveNorm('snap.electrons.x[0]', snap.electrons.x[0]);
        expect(snap.electrons.vx[0]).toBe(0);
      } finally {
        gpu.destroy();
      }
    });
  });
});
