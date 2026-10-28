/**
 * @module tests/gpu/sessionController.test.ts — Multi-frame physical invariant and live-interaction regression suite for `SimulationController` driving a real headless Dawn `WebGPUEngine`.
 * @scope
 * - CPU/GPU `contactShielded` parity immediately after `rebuildEngines()`.
 * - 60-frame (240-step) `stepFrame()` runs across every interactive preset spanning the `t = 0..1.5` PSU startup ramp, plus `singleStep()`.
 * - Bounded electric field, bounded nucleus spring displacement (host-cell confinement), no free electrons in vacuum, and non-stalling pump transfers in closed circuits.
 * - Live `setSource`, `flipPolarity`, `setSwitchOpen`, and `setGateVoltage` mid-run.
 * - Pin-only electrode upload: the per-frame UI path never clobbers the GPU's live interior `phi`.
 * @anti-scope
 * - Must never issue parallel `mapAsync` readbacks (ADR-0012); all snapshots are awaited sequentially.
 * - Must never let the Dawn `GPU` instance be collected while the device is alive (handled by `helpers/device.ts`).
 * @invariants
 * - THE suite SHALL fail if the controller's per-frame GPU sync integrates a runaway `fieldEB` (`max |E| >= 50`), ejects a nucleus from its host cell, lets any nucleus exceed `|d| < 0.55` (or more than the Rayleigh thermal tail exceed `0.45`), or stalls the PSU pump.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { SimulationController } from '../../src/ui/sessionController.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const FRAMES = 60; // 60 frames x 4 steps = 240 steps (spans the 1.5 time-unit ramp)
const MAX_E = 50;
/**
 * Spring-displacement bounds for lattice nuclei. Equipartition gives a per-axis
 * spread sigma = sqrt(T / k) ~ 0.11-0.12 at the preset temperatures, so the
 * extreme value over ~1000 thermally excited nuclei sits at ~0.40-0.49:
 * demanding |d| < 0.45 for literally every nucleus would fail on healthy
 * Joule-heated metal. Every nucleus must stay inside its host cell and below
 * `MAX_NUCLEUS_HARD_CEILING` (0.55), and at most `MAX_TAIL_FRACTION` of nuclei
 * (at least 2) may exceed `MAX_NUCLEUS_DISPLACEMENT` (0.45).
 */
const MAX_NUCLEUS_DISPLACEMENT = 0.45;
const MAX_NUCLEUS_HARD_CEILING = 0.55;
const MAX_TAIL_FRACTION = 0.005;

/** Presets whose PSU drives a closed conduction path with the source on. */
const CLOSED_CIRCUIT_PRESETS = new Set([
  'f1-wide-vs-narrow',
  'f2-field-before-flow',
  'f3-energy-through-field',
  'f6-metal-temperature',
]);

interface FrameMetrics {
  maxE: number;
  maxNucleusDisp: number;
  nucleusCount: number;
  nucleiOverBound: number;
  nucleiOutsideHostCell: number;
  freeInVacuum: number;
  nonFinite: number;
  transfers: number;
}

function measure(ctrl: SimulationController, snap: GpuSnapshot): FrameMetrics {
  let maxE = 0;
  let nonFinite = 0;
  for (let k = 0; k < snap.ex.length; k++) {
    const v = snap.ex[k];
    if (!Number.isFinite(v)) nonFinite++;
    else maxE = Math.max(maxE, Math.abs(v));
  }
  for (let k = 0; k < snap.ey.length; k++) {
    const v = snap.ey[k];
    if (!Number.isFinite(v)) nonFinite++;
    else maxE = Math.max(maxE, Math.abs(v));
  }

  const n = snap.nuclei;
  let maxNucleusDisp = 0;
  let nucleiOutsideHostCell = 0;
  let over045 = 0;
  for (let k = 0; k < n.x.length; k++) {
    const dx = n.x[k] - n.siteX[k];
    const dy = n.y[k] - n.siteY[k];
    const d = Math.hypot(dx, dy);
    if (!Number.isFinite(d)) {
      nonFinite++;
      continue;
    }
    maxNucleusDisp = Math.max(maxNucleusDisp, d);
    if (d >= MAX_NUCLEUS_DISPLACEMENT) over045++;
    if (
      Math.floor(n.x[k]) !== Math.floor(n.siteX[k]) ||
      Math.floor(n.y[k]) !== Math.floor(n.siteY[k])
    ) {
      nucleiOutsideHostCell++;
    }
  }

  const scene = ctrl.cpuEngine.scene;
  const e = snap.electrons;
  let freeInVacuum = 0;
  for (let i = 0; i < e.x.length; i++) {
    if (e.bound[i] !== 0) continue;
    if (!Number.isFinite(e.x[i]) || !Number.isFinite(e.y[i])) {
      nonFinite++;
      continue;
    }
    const si = Math.floor(e.x[i]);
    const sj = Math.floor(e.y[i]);
    if (si < 0 || sj < 0 || si >= scene.width || sj >= scene.height) {
      freeInVacuum++;
      continue;
    }
    if (siteMaterial(scene, si, sj) === MaterialCode.Vacuum) freeInVacuum++;
  }

  return {
    maxE,
    maxNucleusDisp,
    nucleusCount: n.x.length,
    nucleiOverBound: over045,
    nucleiOutsideHostCell,
    freeInVacuum,
    nonFinite,
    transfers: snap.stepState.transfers,
  };
}

async function snapshot(ctrl: SimulationController): Promise<GpuSnapshot> {
  const gpu = ctrl.gpuEngine;
  if (!gpu) throw new Error('gpuEngine not active');
  return gpu.readSnapshot();
}

function expectPhysical(id: string, m: FrameMetrics): void {
  expect(m.nonFinite, `${id}: non-finite field/particle values`).toBe(0);
  expect(m.maxE, `${id}: max |E|`).toBeLessThan(MAX_E);
  expect(m.nucleiOutsideHostCell, `${id}: nuclei outside host cell (max |d| = ${m.maxNucleusDisp})`).toBe(0);
  expect(m.maxNucleusDisp, `${id}: max nucleus displacement`).toBeLessThan(MAX_NUCLEUS_HARD_CEILING);
  const allowedTail = Math.max(2, Math.floor(MAX_TAIL_FRACTION * m.nucleusCount));
  expect(m.nucleiOverBound, `${id}: nuclei with |d| >= ${MAX_NUCLEUS_DISPLACEMENT}`).toBeLessThanOrEqual(allowedTail);
  expect(m.freeInVacuum, `${id}: free electrons in vacuum`).toBe(0);
}

async function makeController(presetId: string): Promise<SimulationController> {
  const ctrl = new SimulationController({ presetId, device });
  await ctrl.rebuildEngines();
  ctrl.session.running = true;
  return ctrl;
}

async function runFrames(ctrl: SimulationController, frames: number): Promise<void> {
  for (let f = 0; f < frames; f++) {
    ctrl.stepFrame();
  }
  await device.queue.onSubmittedWorkDone();
}

describe('SimulationController + WebGPUEngine physical invariants', () => {
  for (const preset of STAGE1_EXPERIMENTS) {
    it(`${preset.id}: contactShielded parity after rebuildEngines`, async () => {
      const ctrl = await makeController(preset.id);
      try {
        const cpuShield = ctrl.cpuEngine.nuclei.contactShielded;
        const snap = await snapshot(ctrl);
        const gpuShield = snap.nuclei.contactShielded ?? new Uint32Array(0);
        let mismatches = 0;
        for (let k = 0; k < ctrl.cpuEngine.nuclei.count; k++) {
          if ((cpuShield[k] ? 1 : 0) !== gpuShield[k]) mismatches++;
        }
        expect(mismatches).toBe(0);
        const hasElectrodes = ctrl.cpuEngine.pump.electrodes.length > 0;
        const dampedRegime = ctrl.cpuEngine.world.dampedWall ?? ctrl.cpuEngine.world.coreRadius > 0.3001;
        if (hasElectrodes && dampedRegime && ctrl.cpuEngine.nuclei.count > 0) {
          let shielded = 0;
          for (let k = 0; k < ctrl.cpuEngine.nuclei.count; k++) shielded += cpuShield[k];
          expect(shielded, 'contact/lead nuclei must be shielded at construction').toBeGreaterThan(0);
        }
      } finally {
        ctrl.gpuEngine?.destroy();
      }
    });

    it(`${preset.id}: ${FRAMES} stepFrame() frames keep fields, nuclei and electrons physical`, async () => {
      const ctrl = await makeController(preset.id);
      try {
        await runFrames(ctrl, FRAMES / 2);
        const mid = measure(ctrl, await snapshot(ctrl));
        expectPhysical(`${preset.id}@${FRAMES / 2}`, mid);

        await runFrames(ctrl, FRAMES / 2);
        const end = measure(ctrl, await snapshot(ctrl));
        expectPhysical(`${preset.id}@${FRAMES}`, end);

        if (CLOSED_CIRCUIT_PRESETS.has(preset.id) && ctrl.session.scene.source.on) {
          expect(mid.transfers, `${preset.id}: pump transfers by frame ${FRAMES / 2}`).toBeGreaterThan(0);
          expect(end.transfers, `${preset.id}: pump must not stall`).toBeGreaterThan(mid.transfers);
        }

        // singleStep() shares the same pin-only electrode path.
        for (let s = 0; s < 4; s++) await ctrl.singleStep();
        expectPhysical(`${preset.id}@singleStep`, measure(ctrl, await snapshot(ctrl)));
      } finally {
        ctrl.gpuEngine?.destroy();
      }
    });
  }

  it('per-frame electrode sync preserves the GPU live interior phi (no CPU clobbering)', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      await runFrames(ctrl, 10);
      const gpu = ctrl.gpuEngine!;
      const before = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      // Same per-frame host sync that stepFrame() performs, without stepping.
      ctrl.cpuEngine.refreshElectrodes(false);
      gpu.setSource(ctrl.session.scene.source.voltage, ctrl.session.scene.source.on);
      gpu.uploadPhi(ctrl.cpuEngine.grid.phi, true);
      await device.queue.onSubmittedWorkDone();
      const after = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      const prev = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phiPrev));
      let changed = 0;
      for (let k = 0; k < before.length; k++) {
        if (before[k] !== after[k]) changed++;
      }
      expect(changed).toBe(0);
      expect(prev.length).toBe(before.length);
      expect(gpu.state.params.usePinnedPhi).toBe(1);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('electrode voltage increments are coupled on the first sub-step after a pin update', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      await runFrames(ctrl, 40); // past the startup ramp
      const gpu = ctrl.gpuEngine!;
      const eBefore = (await snapshot(ctrl)).ex.slice();
      // Double the drive and run a single GPU step via the controller.
      ctrl.setSource(ctrl.session.scene.source.voltage * 2, true);
      await ctrl.singleStep();
      const snap = await snapshot(ctrl);
      const phi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      const phiPrev = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phiPrev));
      const ids = ctrl.cpuEngine.grid.nodeElectrodeId;
      let maxElectrodeJump = 0;
      for (let k = 0; k < ids.length; k++) {
        if (ids[k] > 0) maxElectrodeJump = Math.max(maxElectrodeJump, Math.abs(phi[k] - phiPrev[k]));
      }
      // phiPrev is the pre-update potential, so the electrode jump is visible.
      expect(maxElectrodeJump).toBeGreaterThan(0.1);
      let dE = 0;
      for (let k = 0; k < eBefore.length; k++) dE = Math.max(dE, Math.abs(snap.ex[k] - eBefore[k]));
      expect(dE).toBeGreaterThan(0);
      expectPhysical('f2@voltage-step', measure(ctrl, snap));
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });
});

describe('SimulationController live interactions on the GPU', () => {
  it('setSource / flipPolarity / setSwitchOpen mid-run stay bounded and keep the pump moving', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      await runFrames(ctrl, 20);
      const t0 = measure(ctrl, await snapshot(ctrl));
      expectPhysical('f2@20', t0);

      ctrl.setSource(ctrl.session.scene.source.voltage * 1.5, true);
      await runFrames(ctrl, 10);
      expectPhysical('f2@setSource', measure(ctrl, await snapshot(ctrl)));

      ctrl.flipPolarity();
      await runFrames(ctrl, 15);
      const afterFlip = measure(ctrl, await snapshot(ctrl));
      expectPhysical('f2@flipPolarity', afterFlip);
      expect(afterFlip.transfers).toBeGreaterThan(t0.transfers);

      ctrl.flipPolarity();
      await runFrames(ctrl, 15);
      const afterFlipBack = measure(ctrl, await snapshot(ctrl));
      expectPhysical('f2@flipBack', afterFlipBack);
      expect(afterFlipBack.transfers).toBeGreaterThan(afterFlip.transfers);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('setSwitchOpen toggles on the inductor preset without field divergence', async () => {
    const ctrl = await makeController('f5-inductor');
    try {
      await runFrames(ctrl, 20);
      expectPhysical('f5@20', measure(ctrl, await snapshot(ctrl)));
      ctrl.setSwitchOpen(!ctrl.session.scene.switchOpen);
      await runFrames(ctrl, 20);
      expectPhysical('f5@toggle', measure(ctrl, await snapshot(ctrl)));
      ctrl.setSwitchOpen(!ctrl.session.scene.switchOpen);
      await runFrames(ctrl, 20);
      expectPhysical('f5@toggleBack', measure(ctrl, await snapshot(ctrl)));
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('setGateVoltage on the MOSFET preset reaches the GPU pins and stays bounded', async () => {
    const ctrl = await makeController('f9-mosfet-transistor');
    try {
      await runFrames(ctrl, 20);
      expectPhysical('f9@20', measure(ctrl, await snapshot(ctrl)));
      const gpu = ctrl.gpuEngine!;
      const gate = ctrl.getGateVoltage();
      ctrl.setGateVoltage(gate + 2);
      await device.queue.onSubmittedWorkDone();
      const pins = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.pinPhi));
      const cpuPhi = ctrl.cpuEngine.grid.phi;
      const ids = ctrl.cpuEngine.grid.nodeElectrodeId;
      let maxPinErr = 0;
      for (let k = 0; k < ids.length; k++) {
        if (ids[k] > 0) maxPinErr = Math.max(maxPinErr, Math.abs(pins[k] - cpuPhi[k]));
      }
      expect(maxPinErr).toBeLessThan(1e-4);
      expect(gpu.state.params.usePinnedPhi).toBe(1);
      await runFrames(ctrl, 20);
      expectPhysical('f9@gate', measure(ctrl, await snapshot(ctrl)));
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });
});
