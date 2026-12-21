/**
 * @module tests/gpu/rc-filters-smoke.test.ts — Fast 1-seed Dawn smoke check for the locked `112x64` RC filter scene builders and Option A1 AC/DC voltmeter path.
 * @scope Verifies seed `1` builder `checkStability`, static `[-2..+2]` pure-material ammeter clearance (`I_in` Metal, `I_mid` Insulator), `DEFAULT_MATERIALS` insulator breakdown margin `V_bd >= 2.5 * 8.0` (derived from material constants), and `200`-step finite AC and DC GPU runs (`onSubmittedWorkDone()` at `100`-step boundaries).
 * @anti-scope Must never run long-horizon 3-seed or 12,800-step contracts here (`tests/long/rc-filters.test.ts`); must never import CPU `Engine`, `STAGE1_EXPERIMENTS`, or `getExperimentById` (the locked geometry builder re-exports via `rcFilterScenes.ts` are permitted).
 * @invariants
 * - THE smoke test SHALL reuse the shared Dawn `GPUDevice` from `tests/gpu/helpers/device.ts` inside `withValidationScope(device, ...)` and release it only in `afterAll`.
 * - WHEN any smoke run completes `200` steps, THE smoke test SHALL assert every active probe result is finite and that `onSubmittedWorkDone()` was awaited at each `100`-step boundary.
 * @see ../long/helpers/rcFilterScenes.ts
 * @see ../long/rc-filters.test.ts
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetMaterialsToDefault } from '../../src/sim/materials.js';
import { computeMaxFreeDensity, MaterialCode } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, checkStability, resolveWorldSettings } from '../../src/sim/world.js';
import { SimulationController, SimulationSession } from '../../src/ui/sessionController.js';
import {
  RC_AC_PEAK_VOLTAGE,
  RC_DC_VOLTAGE,
  buildRcHighPassScene,
  buildRcLowPassScene,
  rcAmmeterBandPure,
  rcBreakdownVoltage,
  type RcDriveSpec,
  type RcSceneBuild,
  type RcSceneId,
} from '../long/helpers/rcFilterScenes.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope } from './helpers/guard.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

function buildSmokeScene(sceneId: RcSceneId, drive: RcDriveSpec): RcSceneBuild {
  return sceneId === 'f10-rc-lowpass'
    ? buildRcLowPassScene(1, drive)
    : buildRcHighPassScene(1, drive);
}

async function runSmoke(
  sceneId: RcSceneId,
  drive: RcDriveSpec,
): Promise<void> {
  const build = buildSmokeScene(sceneId, drive);
  const session = new SimulationSession('sandbox-editor');
  session.scene = build.scene;
  session.probes = build.probes.map((probe) => ({ ...probe }));
  session.world = resolveWorldSettings(DEFAULT_WORLD);
  session.worldOverrides = undefined;
  session.lastGateVoltage = undefined;
  session.stepsPerFrame = 4;
  session.running = false;
  const ctrl = new SimulationController({ session });
  try {
    await ctrl.rebuildEngines(device);
    ctrl.syncGpuProbes();
    session.running = true;
    const totalSteps = 200;
    const frames = totalSteps / session.stepsPerFrame;
    let lastDiag = null;
    for (let f = 1; f <= frames; f++) {
      lastDiag = await ctrl.stepFrameSettled();
      if ((f * session.stepsPerFrame) % 100 === 0) {
        await device.queue.onSubmittedWorkDone();
      }
    }
    expect(lastDiag).not.toBeNull();
    for (let i = 0; i < session.probes.length; i++) {
      expect(Number.isFinite(lastDiag!.probeResults[i]!)).toBe(true);
    }
  } finally {
    if (ctrl.gpuEngine) {
      ctrl.gpuEngine.destroy();
      ctrl.gpuEngine = null;
    }
    resetMaterialsToDefault();
  }
}

describe('Phase 6.0 RC filter 1-seed Dawn smoke', () => {
  it('verifies stability, static [-2..+2] ammeter clearance, and DEFAULT_MATERIALS breakdown margin on both scene geometries', () => {
    const lp = buildSmokeScene('f10-rc-lowpass', { mode: 'dc', voltage: RC_DC_VOLTAGE });
    const hp = buildSmokeScene('f11-rc-highpass', { mode: 'dc', voltage: RC_DC_VOLTAGE });
    for (const build of [lp, hp]) {
      const stability = checkStability(DEFAULT_WORLD, computeMaxFreeDensity(build.scene));
      expect(stability.ok).toBe(true);
      const iIn = build.probes.find((p) => p.label === 'I_in');
      const iMid = build.probes.find((p) => p.label === 'I_mid');
      expect(iIn).toBeDefined();
      expect(iMid).toBeDefined();
      expect(rcAmmeterBandPure(build.scene, iIn!, MaterialCode.Metal)).toBe(true);
      expect(rcAmmeterBandPure(build.scene, iMid!, MaterialCode.Insulator)).toBe(true);
      expect(rcBreakdownVoltage(build.metadata.insulatorThickness)).toBeGreaterThanOrEqual(
        2.5 * RC_AC_PEAK_VOLTAGE,
      );
    }
  });

  it('runs 200-step finite AC and DC GPU smoke on low-pass and high-pass scenes with queue drains every 100 steps', async () => {
    await withValidationScope(device, async () => {
      const acDrive: RcDriveSpec = {
        mode: 'ac',
        peakVoltage: RC_AC_PEAK_VOLTAGE,
        frequency: 0.05,
      };
      const dcDrive: RcDriveSpec = { mode: 'dc', voltage: RC_DC_VOLTAGE };
      await runSmoke('f10-rc-lowpass', acDrive);
      await runSmoke('f10-rc-lowpass', dcDrive);
      await runSmoke('f11-rc-highpass', acDrive);
      await runSmoke('f11-rc-highpass', dcDrive);
    });
  }, 120_000);
});
