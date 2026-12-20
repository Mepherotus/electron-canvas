/**
 * @module tests/gpu/sessionController.test.ts — Multi-frame physical invariant and live-interaction regression suite for `SimulationController` driving a real headless Dawn `WebGPUEngine`.
 * @scope
 * - Host/GPU `contactShielded` parity immediately after `rebuildEngines()`.
 * - 90-frame (360-step) `stepFrame()` runs across every interactive preset spanning wire transit, plus `singleStep()`.
 * - Bounded electric field, bounded nucleus spring displacement (host-cell confinement), no free electrons in vacuum, and non-stalling pad reservoir swaps in closed circuits.
 * - Live `setSource`, `flipPolarity`, `setSwitchOpen`, and `setGateVoltage` mid-run (including `f9-mosfet-transistor` gate charging `|qPadGate| > 1e-3`).
 * - Target-only electrode upload (`buffers.electrodeState[0..16)`): the per-frame UI path never clobbers the GPU's live interior `phi`.
 * - Live-state lesson `cellPatches` (`HOTFIX-3`, `PHYS-0D` `G2-4`): `applyLessonStep` pulls GPU state via `syncTo` before `morphSceneCells`, preserving outside particles' `(x, y, vx, vy)`, blocking concurrent stepping while `pendingLessonPreparation` is active, and flagging `sceneDirtyForRebuild = true` without GPU validation errors when a patch exceeds existing buffer capacity.
 * - Live-morph GPU Gauss continuity (`Phase 6A-R A6`): after `f1-materials-first-principles` Step 1 `syncMorphedState`, interior `div(E) - rho/eps0` stays continuous (`|gaussAfter - gaussBefore| < 1e-3`) and `Bz` stays bit-exact before any `step()`.
 * - 2-seed (`[1, 2]`) `f8-pn-diode` companion and vacuum-confinement checks (`meanFwdJ > 0.35`, finite positive companion norms, `freeInVacuum === 0`) alongside the synchronous `PHYS-2B`-owned `8x / 2x / 4x` rectification assertions (`G3-2`).
 * @anti-scope
 * - Must never issue parallel `mapAsync` readbacks (ADR-0012); all snapshots are awaited sequentially.
 * - Must never let the Dawn `GPU` instance be collected while the device is alive (handled by `helpers/device.ts`).
 * @invariants
 * - WHEN stepping any interactive preset across 90 frames THE suite SHALL verify bounded `fieldEB` (`max |E| < 50`), host-cell nucleus confinement (`|d| < 0.55` and Rayleigh tail bound), zero free electrons in vacuum, and non-stalling pad reservoir transfers.
 * - WHEN `applyLessonStep` applies `cellPatches` exceeding existing GPU particle capacity THE suite SHALL verify `sceneDirtyForRebuild === true`, zero GPU validation errors, and bit-exact free-electron density after `rebuildEngines`.
 * - WHEN `applyLessonStep` morphs `f1-materials-first-principles` Step 1 via `syncMorphedState` THE suite SHALL verify GPU interior Gauss error `|div(E) - rho/eps0|` stays continuous (`|gaussAfter - gaussBefore| < 1e-3`) and `Bz` is bit-exact before any subsequent `step()`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { withValidationScope, expectPositiveNorm } from './helpers/guard.js';
import { SimulationController } from '../../src/ui/sessionController.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { MaterialCode, paintRect, siteMaterial } from '../../src/sim/scene.js';
import { refreshElectrodes, syncWorldParams } from '../../src/sim/simState.js';
import { buildElectrodeDriveData } from '../../src/sim/psu.js';
import { snapshotTotalCharge } from '../../src/webgpu/evaluators.js';
import { evaluateProbe } from '../../src/ui/probes.js';
import { createFakeGpuEngine } from '../ui/helpers/fakeGpuEngine.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const FRAMES = 90; // 90 frames x 4 steps = 360 steps (spans the 1.5 time-unit ramp + wire transit)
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

  const scene = ctrl.state.scene;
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

function snapshotGaussError(
  snap: GpuSnapshot,
  widthSites: number,
  heightSites: number,
  eps0: number,
): number {
  const dx = snap.dx ?? 0.5;
  const nx = Math.round(widthSites / dx);
  const ny = Math.round(heightSites / dx);
  const stride = nx + 1;
  let maxErr = 0;
  for (let j = 1; j < ny; j++) {
    const row = j * stride;
    for (let i = 1; i < nx; i++) {
      const divEx = (snap.ex[j * nx + i]! - snap.ex[j * nx + i - 1]!) / dx;
      const divEy = (snap.ey[j * stride + i]! - snap.ey[(j - 1) * stride + i]!) / dx;
      const err = Math.abs(divEx + divEy - snap.rho[row + i]! / eps0);
      if (err > maxErr) maxErr = err;
    }
  }
  return maxErr;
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

async function makeController(presetId: string, seed?: number): Promise<SimulationController> {
  const ctrl = new SimulationController({ presetId, device });
  if (seed !== undefined) {
    ctrl.session.scene.seed = seed;
  }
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
        const cpuShield = ctrl.state.nuclei.contactShielded;
        const snap = await snapshot(ctrl);
        const gpuShield = snap.nuclei.contactShielded ?? new Uint32Array(0);
        let mismatches = 0;
        for (let k = 0; k < ctrl.state.nuclei.count; k++) {
          if ((cpuShield[k] ? 1 : 0) !== gpuShield[k]) mismatches++;
        }
        expect(mismatches).toBe(0);
        const hasElectrodes = ctrl.state.pump.electrodes.length > 0;
        if (hasElectrodes && ctrl.state.nuclei.count > 0) {
          let shielded = 0;
          for (let k = 0; k < ctrl.state.nuclei.count; k++) shielded += cpuShield[k];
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
      refreshElectrodes(ctrl.state, false);
      gpu.setSource(ctrl.session.scene.source.voltage, ctrl.session.scene.source.on);
      gpu.uploadPhi(ctrl.state.grid.phi, true);
      await device.queue.onSubmittedWorkDone();
      const after = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
      const elState = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.electrodeState));
      let changed = 0;
      for (let k = 0; k < before.length; k++) {
        if (before[k] !== after[k]) changed++;
      }
      expect(changed).toBe(0);
      for (let p = 0; p < gpu.state.padCount; p++) {
        const sNode = gpu.state.electrodeSampleNode[p]!;
        expect(Math.abs(elState[p]! - ctrl.state.grid.phi[sNode]!)).toBeLessThan(1e-6);
      }
      expect(gpu.state.params.usePinnedPhi).toBe(1);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('electrode voltage increments are coupled on the first sub-step after a pin update', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      await runFrames(ctrl, 40);
      const gpu = ctrl.gpuEngine!;
      const eBefore = (await snapshot(ctrl)).ex.slice();
      const stateBefore = new Float32Array(
        await gpu.state.readBuffer(gpu.state.buffers.electrodeState),
      );
      // Double the drive and run a single GPU step via the controller.
      ctrl.setSource(ctrl.session.scene.source.voltage * 2, true);
      await ctrl.singleStep();
      const snap = await snapshot(ctrl);
      const stateAfter = new Float32Array(
        await gpu.state.readBuffer(gpu.state.buffers.electrodeState),
      );
      let maxElectrodeJump = 0;
      for (let p = 0; p < gpu.state.padCount; p++) {
        maxElectrodeJump = Math.max(maxElectrodeJump, Math.abs(stateAfter[p]! - stateBefore[p]!));
      }
      expect(maxElectrodeJump).toBeGreaterThan(0.1);
      let dE = 0;
      for (let k = 0; k < eBefore.length; k++) dE = Math.max(dE, Math.abs(snap.ex[k] - eBefore[k]));
      expect(dE).toBeGreaterThan(0.01);
      expectPhysical('f2@voltage-step', measure(ctrl, snap));
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('f2-field-before-flow preserves charge neutrality, keeps electrons in PSU #2 and adjacent wire, and prevents right-wall pileup in PSU #1', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      await runFrames(ctrl, FRAMES);
      const snap = await snapshot(ctrl);
      const e = snap.electrons;
      const n = snap.nuclei;

      // 1. Exact total charge neutrality including continuous sub-quantum pad reservoir charge
      expect(Math.abs(snapshotTotalCharge(snap))).toBeLessThanOrEqual(1e-4);
      const dx2 = ctrl.state.grid.dx * ctrl.state.grid.dx;
      let qPadTotal = 0;
      for (let idx = 0; idx < snap.rhoPad!.length; idx++) {
        qPadTotal += snap.rhoPad![idx]! * dx2;
      }
      let activeElectrons = 0;
      let totalNuclearCharge = 0;
      for (let k = 0; k < n.charge.length; k++) {
        totalNuclearCharge += n.charge[k];
      }
      // In buildF2Scene (70x40): ContactMinus (PSU #1) is x in [4, 15), y in [19, 28);
      // Horizontal wire is x in [15, 55), y in [21, 25);
      // ContactPlus (PSU #2) is x in [55, 66), y in [19, 28).
      let inPsu2 = 0;
      let inAdjacentWire = 0;
      let inPsu1Total = 0;
      let inPsu1LeftEdgeCol = 0; // leftmost non-conducting column i == 4 of PSU #1

      for (let i = 0; i < e.x.length; i++) {
        if (e.bound[i] !== 2) {
          activeElectrons++;
        }
        if (e.bound[i] !== 0) continue;
        const x = e.x[i];
        const y = e.y[i];
        const si = Math.floor(x);
        const sj = Math.floor(y);
        if (sj >= 19 && sj < 28) {
          if (si >= 55 && si < 66) {
            inPsu2++;
          } else if (si >= 25 && si < 55 && sj >= 21 && sj < 25) {
            inAdjacentWire++;
          } else if (si >= 4 && si < 15) {
            inPsu1Total++;
            if (si === 4) {
              inPsu1LeftEdgeCol++;
            }
          }
        }
      }

      expect(Math.abs(activeElectrons - totalNuclearCharge - qPadTotal)).toBeLessThanOrEqual(1e-4);
      expect(activeElectrons).toBe(totalNuclearCharge + Math.round(qPadTotal));
      // PSU #2 (99 sites) and its adjacent 30-column wire segment (120 sites) must not be stripped bare
      expect(inPsu2).toBeGreaterThan(40);
      expect(inAdjacentWire).toBeGreaterThan(60);
      // Electrons inside PSU #1 must not pile up in a vertical sheet on the non-conducting left edge (i == 4)
      expect(inPsu1LeftEdgeCol).toBeLessThanOrEqual(Math.max(18, Math.ceil(0.25 * inPsu1Total)));
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('f2-field-before-flow (120 frames, 11x9 and 3x4 contacts at 1.0 V and 4.0 V) preserves contact neutrality, wire density >= 0.75, and forward potential gradient', async () => {
    for (const smallContacts of [false, true]) {
      for (const voltage of [1.0, 4.0]) {
        const ctrl = new SimulationController({ presetId: 'f2-field-before-flow', device });
        const scene = ctrl.session.scene;
        const psuMinusRightEdge = 15;
        const psuPlusLeftEdge = 55;
        const wireY0 = 21;
        const wireY1 = 25;
        if (smallContacts) {
          paintRect(scene, 4, 19, 15, 28, MaterialCode.Vacuum);
          paintRect(scene, 55, 19, 66, 28, MaterialCode.Vacuum);
          paintRect(scene, 12, 21, 15, 25, MaterialCode.ContactMinus);
          paintRect(scene, 55, 21, 58, 25, MaterialCode.ContactPlus);
          delete scene.electrodes;
        }
        scene.source.voltage = voltage;
        scene.source.on = true;
        delete scene.electrodes;
        await ctrl.rebuildEngines();
        ctrl.session.running = true;

        try {
          await runFrames(ctrl, 100); // 400 warmup steps
          const wireSites = 3 * (wireY1 - wireY0);
          let wireFreeSum = 0;
          let snap!: GpuSnapshot;
          for (let s = 0; s < 5; s++) {
            await runFrames(ctrl, 4); // snapshots at frames 104, 108, 112, 116, 120 (480 total steps)
            snap = await snapshot(ctrl);
            const es = snap.electrons;
            for (let i = 0; i < es.x.length; i++) {
              if (es.bound[i] !== 0) continue;
              const si = Math.floor(es.x[i]);
              const sj = Math.floor(es.y[i]);
              if (si >= psuPlusLeftEdge - 3 && si < psuPlusLeftEdge && sj >= wireY0 && sj < wireY1) {
                wireFreeSum++;
              }
            }
          }
          const gpu = ctrl.gpuEngine!;
          const phi = new Float32Array(await gpu.state.readBuffer(gpu.state.buffers.phi));
          const e = snap.electrons;

          const highSites = ctrl.state.pump.plusSiteCount;
          const lowSites = ctrl.state.pump.minusSiteCount;
          const highId = ctrl.state.pump.activeHighId;
          const lowId = ctrl.state.pump.activeLowId;
          const eIdMap = ctrl.state.pump.electrodeIdOfSite;

          let highFree = 0;
          let lowFree = 0;
          for (let i = 0; i < e.x.length; i++) {
            if (e.bound[i] !== 0) continue;
            const si = Math.floor(e.x[i]);
            const sj = Math.floor(e.y[i]);
            if (si < 0 || si >= scene.width || sj < 0 || sj >= scene.height) continue;
            const eId = eIdMap[sj * scene.width + si];
            if (eId === highId) highFree++;
            else if (eId === lowId) lowFree++;
          }

          const frac = Math.min(0.45, Math.max(0.10, 0.06 + 0.06 * voltage));
          expect(highFree).toBeGreaterThanOrEqual(Math.floor(highSites * (1 - frac)) - 4);
          expect(lowFree).toBeLessThanOrEqual(Math.ceil(lowSites * (1 + frac)) + 4);
          expect(wireFreeSum / (5 * wireSites)).toBeGreaterThanOrEqual(0.75);

          const stride = ctrl.state.grid.nx + 1;
          let phiNearPlus = 0;
          let phiMidWire = 0;
          let phiNearMinus = 0;
          let nPhi = 0;
          for (let gy = 2 * wireY0 + 1; gy < 2 * wireY1; gy++) {
            for (let d = 0; d < 6; d++) {
              phiNearPlus += phi[gy * stride + (2 * (psuPlusLeftEdge - 3) + d)];
              phiMidWire += phi[gy * stride + (2 * 33 + d)];
              phiNearMinus += phi[gy * stride + (2 * psuMinusRightEdge + d)];
              nPhi++;
            }
          }
          expect(phiNearPlus / nPhi).toBeGreaterThan(phiNearMinus / nPhi);
          expect(phiNearPlus / nPhi).toBeGreaterThan(phiMidWire / nPhi);
        } finally {
          ctrl.gpuEngine?.destroy();
        }
      }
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

  it('setGateVoltage on the MOSFET preset reaches electrodeState, charges the insulated gate pad, and stays bounded', async () => {
    const ctrl = await makeController('f9-mosfet-transistor');
    try {
      await runFrames(ctrl, 20);
      expectPhysical('f9@20', measure(ctrl, await snapshot(ctrl)));
      const gpu = ctrl.gpuEngine!;
      const gatePadIdx = ctrl.state.pump.electrodes.findIndex((e) => e.isInsulatedGate);
      expect(gatePadIdx).toBeGreaterThanOrEqual(0);
      const gate = ctrl.getGateVoltage();
      ctrl.setGateVoltage(gate + 2);
      await device.queue.onSubmittedWorkDone();
      const elState = new Float32Array(
        await gpu.state.readBuffer(gpu.state.buffers.electrodeState),
      );
      expect(Math.abs(elState[gatePadIdx]! - (gate + 2))).toBeLessThan(1e-5);
      expect(gpu.state.params.usePinnedPhi).toBe(1);
      await runFrames(ctrl, 20);
      const snapGate = await snapshot(ctrl);
      expectPhysical('f9@gate', measure(ctrl, snapGate));

      const drive = buildElectrodeDriveData(
        ctrl.state.scene,
        ctrl.state.world,
        ctrl.state.pump.electrodes,
      );
      const dx2 = ctrl.state.grid.dx * ctrl.state.grid.dx;
      const wGate = drive.wPadByElectrode[gatePadIdx]!;
      const wSum = drive.wSumAll;
      let qPadGate = 0;
      for (let idx = 0; idx < wGate.length; idx++) {
        if (wGate[idx]! > 0 && wSum[idx]! > 0) {
          qPadGate += (wGate[idx]! / wSum[idx]!) * snapGate.rhoPad![idx]! * dx2;
        }
      }
      expectPositiveNorm('f9 |qPadGate|', qPadGate);
      expect(Math.abs(qPadGate)).toBeGreaterThan(1e-3);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('sustains steady-state current, wire electric field, and contact populations (>= 60 of 99) on f2-field-before-flow at 20.0 V over 2000 steps with polarity flip', async () => {
    const ctrl = await makeController('f2-field-before-flow');
    try {
      ctrl.setSource(20.0, true);
      ctrl.flipPolarity();

      // Run 250 frames (1000 steps), flip polarity, run 50 frames (200 steps), flip back, run to step 1500
      await runFrames(ctrl, 250);
      ctrl.flipPolarity();
      await runFrames(ctrl, 50);
      ctrl.flipPolarity();
      await runFrames(ctrl, 75);

      const snap1500 = await snapshot(ctrl);
      const xfer1500 = snap1500.stepState.transfers;

      // Advance from step 1500 to step 2000 (125 frames of 4 sub-steps)
      await runFrames(ctrl, 125);
      const snap2000 = await snapshot(ctrl);
      const xfer2000 = snap2000.stepState.transfers;

      expect(xfer2000 - xfer1500).toBeGreaterThan(20);

      const nx = ctrl.state.grid.nx;
      let exLeft = 0;
      let nLeft = 0;
      for (let gj = 42; gj < 50; gj++) {
        for (let gi = 32; gi < 70; gi++) {
          exLeft += snap2000.ex[gj * nx + gi];
          nLeft++;
        }
      }
      let exRight = 0;
      let nRight = 0;
      for (let gj = 42; gj < 50; gj++) {
        for (let gi = 70; gi < 108; gi++) {
          exRight += snap2000.ex[gj * nx + gi];
          nRight++;
        }
      }
      expect(exLeft / nLeft).toBeGreaterThan(0.015);
      expect(exRight / nRight).toBeGreaterThan(0.015);

      const w = ctrl.session.scene.width;
      const h = ctrl.session.scene.height;
      const eIdMap = ctrl.state.pump.electrodeIdOfSite;
      const e = snap2000.electrons;
      let free1 = 0;
      let free2 = 0;
      for (let i = 0; i < e.x.length; i++) {
        if (e.bound[i] !== 0) continue;
        const si = Math.floor(e.x[i]);
        const sj = Math.floor(e.y[i]);
        if (si >= 0 && si < w && sj >= 0 && sj < h) {
          const eid = eIdMap[sj * w + si];
          if (eid === 1) free1++;
          else if (eid === 2) free2++;
        }
      }
      expect(free1).toBeGreaterThanOrEqual(60);
      expect(free2).toBeGreaterThanOrEqual(60);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  interface F8RectificationRun {
    fwdFreeInVacuum: number;
    revFreeInVacuum: number;
    meanFwdJ: number;
    meanRevJ: number;
    fwdNetCrossings: number;
    revNetCrossings: number;
  }
  let f8RectificationMetrics: F8RectificationRun | undefined;

  async function runF8Bias(seed: number, voltage: number): Promise<{
    meanJ: number;
    netCrossings: number;
    freeInVacuum: number;
  }> {
    const ctrl = await makeController('f8-pn-diode', seed);
    try {
      ctrl.setSource(voltage, true);
      for (let batch = 0; batch < 8; batch++) {
        await runFrames(ctrl, 50);
      }
      const diodeProbe = ctrl.session.probes.find((probe) => probe.label === 'I_diode');
      expect(diodeProbe).toBeDefined();
      const probeIndex = ctrl.session.probes.indexOf(diodeProbe!);
      const ammeterIndex = ctrl.session.probes
        .filter((probe) => probe.type === 'ammeter')
        .findIndex((probe) => probe.id === diodeProbe!.id);
      expect(ammeterIndex).toBeGreaterThanOrEqual(0);
      const start = await snapshot(ctrl);
      let sumJ = 0;
      let samples = 0;
      for (let frame = 0; frame < 250; frame++) {
        const diag = await ctrl.stepFrameSettled();
        if (diag) {
          sumJ += evaluateProbe(diodeProbe!, ctrl.state, diag, probeIndex);
          samples++;
        }
      }
      expect(samples).toBeGreaterThan(0);
      const end = await snapshot(ctrl);
      return {
        meanJ: Math.abs(sumJ / samples),
        netCrossings: end.counters[ammeterIndex]! - start.counters[ammeterIndex]!,
        freeInVacuum: measure(ctrl, end).freeInVacuum,
      };
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  }

  it(
    'f8-pn-diode maintains forward current > 0.35, finite transfer counts, and 0 electrons in vacuum on GPU',
    async () => {
      await withValidationScope(device, async () => {
        const seeds = [1, 2] as const;
        const runs: F8RectificationRun[] = [];
        for (const seed of seeds) {
          const fwd = await runF8Bias(seed, 13.0);
          const rev = await runF8Bias(seed, -6.0);
          runs.push({
            fwdFreeInVacuum: fwd.freeInVacuum,
            revFreeInVacuum: rev.freeInVacuum,
            meanFwdJ: fwd.meanJ,
            meanRevJ: rev.meanJ,
            fwdNetCrossings: fwd.netCrossings,
            revNetCrossings: rev.netCrossings,
          });
        }
        const n = runs.length;
        const m: F8RectificationRun = {
          fwdFreeInVacuum: runs.reduce((s, r) => s + r.fwdFreeInVacuum, 0),
          revFreeInVacuum: runs.reduce((s, r) => s + r.revFreeInVacuum, 0),
          meanFwdJ: runs.reduce((s, r) => s + r.meanFwdJ, 0) / n,
          meanRevJ: runs.reduce((s, r) => s + r.meanRevJ, 0) / n,
          fwdNetCrossings: runs.reduce((s, r) => s + r.fwdNetCrossings, 0) / n,
          revNetCrossings: runs.reduce((s, r) => s + r.revNetCrossings, 0) / n,
        };
        expect(m.fwdFreeInVacuum).toBe(0);
        expect(m.revFreeInVacuum).toBe(0);
        expect(m.meanFwdJ).toBeGreaterThan(0.35);
        expectPositiveNorm('f8 meanFwdJ', m.meanFwdJ);
        expectPositiveNorm('f8 meanRevJ', m.meanRevJ);
        expect(Number.isFinite(m.meanRevJ)).toBe(true);
        expect(m.meanRevJ).toBeGreaterThanOrEqual(0);
        expect(m.meanFwdJ).toBeGreaterThan(8 * Math.max(1e-4, m.meanRevJ));
        expect(
          m.meanFwdJ / 13.0 / Math.max(1e-4 / 6.0, m.meanRevJ / 6.0),
        ).toBeGreaterThanOrEqual(8.0);
        expect(m.fwdNetCrossings).toBeGreaterThanOrEqual(
          8 * Math.max(1, Math.abs(m.revNetCrossings)),
        );
        f8RectificationMetrics = m;
      });
    },
    360_000,
  );

  it('P16: f9-mosfet-transistor V_GS = 0 V reads a source-referenced gate voltage below 0.25 V', async () => {
    await withValidationScope(device, async () => {
      const ctrl = await makeController('f9-mosfet-transistor');
      try {
        ctrl.setSource(2.5, true);
        ctrl.setGateVoltage(0.0);
        for (let batch = 0; batch < 8; batch++) await runFrames(ctrl, 50);
        const gateProbe = ctrl.session.probes.find((probe) => probe.label === 'V_gs');
        expect(gateProbe).toBeDefined();
        const probeIndex = ctrl.session.probes.indexOf(gateProbe!);
        let sum = 0;
        let samples = 0;
        for (let frame = 0; frame < 50; frame++) {
          const diag = await ctrl.stepFrameSettled();
          if (diag) {
            sum += evaluateProbe(gateProbe!, ctrl.state, diag, probeIndex);
            samples++;
          }
        }
        expect(samples).toBeGreaterThan(0);
        expect(Math.abs(sum / samples)).toBeLessThan(0.25);
      } finally {
        ctrl.gpuEngine?.destroy();
      }
    });
  }, 360_000);

  it('syncTo resolves on a session with an ammeter probe when state.crossingCounters is empty', async () => {
    const ctrl = await makeController('f1-materials-first-principles');
    try {
      expect(ctrl.session.probes.some((p) => p.type === 'ammeter')).toBe(true);
      expect(ctrl.state.crossingCounters.length).toBe(0);
      await runFrames(ctrl, 5);
      await expect(ctrl.gpuEngine!.syncTo(ctrl.state)).resolves.toBeUndefined();
      expect(ctrl.state.stepCount).toBe(20);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('f1-materials-first-principles applyLessonStep preserves live outside electron and nucleus (x, y, vx, vy) multisets across cellPatches', async () => {
    const ctrl = await makeController('f1-materials-first-principles');
    try {
      const x0 = 22;
      const y0 = 24;
      const x1 = 47;
      const y1 = 29;
      const isOutside = (x: number, y: number): boolean =>
        x < x0 - 2 || x > x1 + 3 || y < y0 - 2 || y > y1 + 3;
      const formatParticle = (x: number, y: number, vx: number, vy: number): string =>
        `${x},${y},${vx},${vy}`;
      const outsideElectronMultiset = (snap: GpuSnapshot): string[] => {
        const out: string[] = [];
        const e = snap.electrons;
        for (let i = 0; i < e.x.length; i++) {
          if (e.bound[i] === 2) continue;
          if (isOutside(e.x[i], e.y[i])) {
            out.push(formatParticle(e.x[i], e.y[i], e.vx[i], e.vy[i]));
          }
        }
        return out.sort();
      };
      const outsideNucleusMultiset = (snap: GpuSnapshot): string[] => {
        const out: string[] = [];
        const n = snap.nuclei;
        for (let i = 0; i < n.x.length; i++) {
          if (isOutside(n.x[i], n.y[i])) {
            out.push(formatParticle(n.x[i], n.y[i], n.vx[i], n.vy[i]));
          }
        }
        return out.sort();
      };

      const initialSnap = await snapshot(ctrl);
      const initialElectrons = new Set(outsideElectronMultiset(initialSnap));
      const initialNuclei = new Set(outsideNucleusMultiset(initialSnap));

      // Advance 60 frames (240 steps) before the first patched lesson step
      await runFrames(ctrl, FRAMES);

      for (const stepIdx of [1, 2, 3]) {
        const before = await snapshot(ctrl);
        const electronsBefore = outsideElectronMultiset(before);
        const nucleiBefore = outsideNucleusMultiset(before);
        expect(electronsBefore.length).toBeGreaterThan(0);
        expect(nucleiBefore.length).toBeGreaterThan(0);

        if (stepIdx === 1) {
          let movedElectrons = 0;
          for (const tuple of electronsBefore) {
            if (!initialElectrons.has(tuple)) movedElectrons++;
          }
          let movedNuclei = 0;
          for (const tuple of nucleiBefore) {
            if (!initialNuclei.has(tuple)) movedNuclei++;
          }
          expect(movedElectrons).toBeGreaterThan(0);
          expect(movedNuclei).toBeGreaterThan(0);
        }

        const stepDef = await ctrl.applyLessonStep(stepIdx, null, null, true);
        expect(stepDef).not.toBeNull();
        await device.queue.onSubmittedWorkDone();

        const after = await snapshot(ctrl);
        const electronsAfter = outsideElectronMultiset(after);
        const nucleiAfter = outsideNucleusMultiset(after);

        expect(electronsAfter).toEqual(electronsBefore);
        expect(nucleiAfter).toEqual(nucleiBefore);

        if (stepIdx < 3) {
          await runFrames(ctrl, 10);
        }
      }
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  });

  it('Phase 6A-R A6: GPU live-morph Gauss continuity after syncMorphedState keeps interior div(E) - rho/eps0 continuous and Bz bit-exact', async () => {
    const ctrl = await makeController('f1-materials-first-principles');
    try {
      await runFrames(ctrl, 30);
      const before = await snapshot(ctrl);
      const eps0 = ctrl.session.world.epsilon0;
      const widthSites = ctrl.session.scene.width;
      const heightSites = ctrl.session.scene.height;
      const gaussBefore = snapshotGaussError(before, widthSites, heightSites, eps0);
      expect(Number.isFinite(gaussBefore)).toBe(true);
      expect(gaussBefore).toBeLessThan(1.0);

      const stepDef = await ctrl.applyLessonStep(1, null, null, true);
      expect(stepDef).not.toBeNull();
      await device.queue.onSubmittedWorkDone();

      const after = await snapshot(ctrl);
      const gaussAfter = snapshotGaussError(after, widthSites, heightSites, eps0);
      expect(Math.abs(gaussAfter - gaussBefore)).toBeLessThan(1e-3);

      let maxDeltaBz = 0;
      for (let k = 0; k < before.bz.length; k++) {
        const delta = Math.abs(after.bz[k]! - before.bz[k]!);
        if (delta > maxDeltaBz) maxDeltaBz = delta;
      }
      expect(maxDeltaBz).toBe(0);
    } finally {
      ctrl.gpuEngine?.destroy();
    }
  }, 120_000);

  it('guards stepFrame, stepFrameSettled, singleStep and concurrent applyLessonStep during pendingLessonPreparation, and recovers cleanly on rejected syncTo', async () => {
    const ctrl = new SimulationController({ presetId: 'f1-materials-first-principles' });
    let resolveSync!: () => void;
    const syncGate = new Promise<void>((r) => {
      resolveSync = r;
    });
    const fake = createFakeGpuEngine({
      syncToImpl: () => syncGate,
    });
    ctrl.gpuEngine = fake.engine;
    ctrl.session.running = true;

    const firstApply = ctrl.applyLessonStep(1, null, null, true);
    expect(ctrl.session.pendingLessonPreparation).not.toBeNull();

    // Stepping while pendingLessonPreparation is active must be a no-op
    ctrl.stepFrame();
    await ctrl.stepFrameSettled();
    await ctrl.singleStep();
    expect(fake.stepCalls).toEqual([]);
    expect(ctrl.simTime).toBe(0);

    // Concurrent applyLessonStep returns null immediately
    expect(await ctrl.applyLessonStep(2, null, null, true)).toBeNull();

    resolveSync();
    const step1 = await firstApply;
    expect(step1?.id).toBe('step-2');
    expect(ctrl.session.pendingLessonPreparation).toBeNull();
    expect(ctrl.session.activeStepIndex).toBe(1);
    expect(fake.syncMorphedState).toHaveBeenCalledTimes(1);

    // Rejected syncTo leaves the step unapplied and the session steppable
    fake.syncTo.mockImplementationOnce(async () => {
      throw new Error('simulated syncTo failure');
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const failedStep = await ctrl.applyLessonStep(2, null, null, true);
      expect(failedStep).toBeNull();
    } finally {
      errSpy.mockRestore();
    }
    expect(ctrl.session.pendingLessonPreparation).toBeNull();
    expect(ctrl.session.activeStepIndex).toBe(1);
    expect(fake.syncMorphedState).toHaveBeenCalledTimes(1);

    ctrl.stepFrame();
    expect(fake.stepCalls.length).toBe(1);
  });

  it('RF1: free electrons on GPU remain mobile with non-zero mean speed under both default fermiPressure and fermiPressure = 0', async () => {
    await withValidationScope(device, async () => {
      const ctrl = new SimulationController({ presetId: 'f2-field-before-flow', device });
      try {
        await ctrl.rebuildEngines(device);
        ctrl.setSource(2.0, true);
        ctrl.gpuEngine!.step(50);
        const snap1 = await ctrl.gpuEngine!.readSnapshot();
        let sumSpeed1 = 0;
        let freeCount1 = 0;
        for (let i = 0; i < snap1.electrons.x.length; i++) {
          if (snap1.electrons.bound[i] === 0) {
            sumSpeed1 += Math.hypot(snap1.electrons.vx[i], snap1.electrons.vy[i]);
            freeCount1++;
          }
        }
        expect(freeCount1).toBeGreaterThan(0);
        expect(sumSpeed1 / freeCount1).toBeGreaterThan(0.01);

        ctrl.session.world = { ...ctrl.session.world, fermiPressure: 0 };
        syncWorldParams(ctrl.state, ctrl.session.world);
        ctrl.gpuEngine!.setWorldParams(ctrl.session.world);
        ctrl.gpuEngine!.step(50);
        const snap2 = await ctrl.gpuEngine!.readSnapshot();
        let sumSpeed2 = 0;
        let freeCount2 = 0;
        for (let i = 0; i < snap2.electrons.x.length; i++) {
          if (snap2.electrons.bound[i] === 0) {
            sumSpeed2 += Math.hypot(snap2.electrons.vx[i], snap2.electrons.vy[i]);
            freeCount2++;
          }
        }
        expect(freeCount2).toBeGreaterThan(0);
        expect(sumSpeed2 / freeCount2).toBeGreaterThan(0.01);
      } finally {
        ctrl.gpuEngine?.destroy();
      }
    });
  });

  it('G2-4: applyLessonStep morph past capacity sets sceneDirtyForRebuild without GPU validation error and refreshes free density on rebuild', async () => {
    await withValidationScope(device, async () => {
      const ctrl = new SimulationController({ presetId: 'f1-materials-first-principles', device });
      try {
        ctrl.session.scene.materials.fill(MaterialCode.Vacuum);
        ctrl.session.scene.electrodes = [];
        ctrl.session.world = { ...ctrl.session.world, fermiPressure: 0.6 };
        ctrl.session.buildEngine();
        await ctrl.rebuildEngines(device);
        // Empty scene allocates minimum 1-electron dummy capacity (32 bytes)
        expect(ctrl.gpuEngine!.state.buffers.electrons.size).toBe(32);

        const steps = ctrl.session.ensureEditableSteps();
        steps[0] = {
          ...steps[0]!,
          cellPatches: [{ x0: 4, y0: 4, x1: 10, y1: 8, material: MaterialCode.Metal }],
          temperature: 0.35,
          switchClosed: true,
          warmupSteps: 12,
        };

        const stepDef = await ctrl.applyLessonStep(0);
        expect(stepDef).not.toBeNull();
        expect(ctrl.session.sceneDirtyForRebuild).toBe(true);

        await ctrl.rebuildEngines(device);
        expect(ctrl.session.sceneDirtyForRebuild).toBe(false);
        expect(ctrl.state.electrons.count).toBe(35);

        const snap = await ctrl.gpuEngine!.readSnapshot();
        const { nx, ny, dx } = ctrl.state.grid;
        const nRho = ctrl.state.grid.rho.length;
        const rawRho = await ctrl.gpuEngine!.state.readBuffer(ctrl.gpuEngine!.state.buffers.rho);
        const gpuFree = new Float32Array(rawRho, nRho * 4, nRho).slice();

        const roundHalfEven = (x: number): number => {
          const r = Math.round(x);
          return Math.abs(x - Math.trunc(x)) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
        };
        const kN = Math.max(2, Math.round(1 / dx));
        const stride = nx + 1;
        const acc = new Int32Array(nRho);
        for (let p = 0; p < snap.electrons.x.length; p++) {
          if (snap.electrons.bound[p] !== ElectronBoundState.Free) continue;
          const u1 = Math.fround(roundHalfEven(Math.fround(Math.fround(snap.electrons.x[p]! * kN) * 256)) / 256);
          const v1 = Math.fround(roundHalfEven(Math.fround(Math.fround(snap.electrons.y[p]! * kN) * 256)) / 256);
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
        const expectedFree = new Float32Array(nRho);
        for (let g = 0; g < nRho; g++) expectedFree[g] = Math.fround(acc[g]! / 131072);

        expectPositiveNorm('rebuilt free-region weights', expectedFree);
        expect(new Uint32Array(gpuFree.buffer)).toEqual(new Uint32Array(expectedFree.buffer));
      } finally {
        ctrl.gpuEngine?.destroy();
      }
    });
  });
});
