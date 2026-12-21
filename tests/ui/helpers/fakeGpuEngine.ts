/**
 * @module tests/ui/helpers/fakeGpuEngine.ts — Lightweight Dawn-free `WebGPUEngine` test double for UI and session-controller plumbing tests.
 * @scope Owns `createFakeGpuEngine` and `FakeGpuEngine`, stubbing all `WebGPUEngine` host-facing methods (`step`, `syncTo`, `syncMorphedState`, `refreshFreeDensity`, `updateMaterialTable`, `updateSiteMaterials`, `setSurroundingsTemperature`, `setSwitchOpen`, `setSource`, `uploadPhi`, `updatePumpContacts`, `setWorldParams`, `updateProbes`, `pollDiagnostics`, `flushDiagnostics`, `readSnapshot`, `destroy`), `state.params.usePinnedPhi`, `state.device.queue.onSubmittedWorkDone`, and `device.queue.onSubmittedWorkDone`.
 * @anti-scope Must never allocate a Dawn `GPU` or `GPUDevice` instance or import `src/sim/engine.ts`.
 * @invariants
 * - WHEN `createFakeGpuEngine(overrides)` is called, THE fakeGpuEngine helper module SHALL return a `vi.fn()`-backed `WebGPUEngine` double recording `stepCalls` and defaulting `syncTo`, `flushDiagnostics`, `readSnapshot`, and both `state.device.queue.onSubmittedWorkDone` and `device.queue.onSubmittedWorkDone` to resolved promises.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { vi } from 'vitest';
import type { WebGPUEngine } from '../../../src/webgpu/engine.js';
import type { DecodedDiagnostics } from '../../../src/webgpu/layout.js';
import type { GpuSnapshot } from '../../../src/webgpu/state.js';
import type { SimState } from '../../../src/sim/simState.js';

export type FakeDiagnosticsResult = DecodedDiagnostics | null;

export interface FakeGpuEngineOptions {
  syncToImpl?: (target: SimState) => Promise<void>;
  onSubmittedWorkDoneImpl?: () => Promise<undefined>;
  flushDiagnosticsImpl?: () => Promise<FakeDiagnosticsResult>;
  pollDiagnosticsImpl?: () => FakeDiagnosticsResult;
  readSnapshotImpl?: () => Promise<GpuSnapshot>;
}

export interface FakeGpuEngine {
  engine: WebGPUEngine;
  stepCalls: number[];
  step: ReturnType<typeof vi.fn>;
  syncTo: ReturnType<typeof vi.fn>;
  syncMorphedState: ReturnType<typeof vi.fn>;
  refreshFreeDensity: ReturnType<typeof vi.fn>;
  updateMaterialTable: ReturnType<typeof vi.fn>;
  updateSiteMaterials: ReturnType<typeof vi.fn>;
  setSurroundingsTemperature: ReturnType<typeof vi.fn>;
  setSwitchOpen: ReturnType<typeof vi.fn>;
  setSource: ReturnType<typeof vi.fn>;
  uploadPhi: ReturnType<typeof vi.fn>;
  updatePumpContacts: ReturnType<typeof vi.fn>;
  setWorldParams: ReturnType<typeof vi.fn>;
  updateProbes: ReturnType<typeof vi.fn>;
  pollDiagnostics: ReturnType<typeof vi.fn>;
  flushDiagnostics: ReturnType<typeof vi.fn>;
  readSnapshot: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  onSubmittedWorkDone: ReturnType<typeof vi.fn>;
}

export function createFakeGpuEngine(options: FakeGpuEngineOptions = {}): FakeGpuEngine {
  const stepCalls: number[] = [];
  const step = vi.fn((subSteps = 1) => {
    stepCalls.push(subSteps);
  });
  const syncTo = vi.fn(
    options.syncToImpl ?? (async (_target: SimState): Promise<void> => undefined),
  );
  const syncMorphedState = vi.fn(() => false);
  const refreshFreeDensity = vi.fn();
  const updateMaterialTable = vi.fn();
  const updateSiteMaterials = vi.fn();
  const setSurroundingsTemperature = vi.fn();
  const setSwitchOpen = vi.fn();
  const setSource = vi.fn();
  const uploadPhi = vi.fn();
  const updatePumpContacts = vi.fn();
  const setWorldParams = vi.fn();
  const updateProbes = vi.fn();
  const pollDiagnostics = vi.fn(options.pollDiagnosticsImpl ?? (() => null));
  const flushDiagnostics = vi.fn(
    options.flushDiagnosticsImpl ?? (async (): Promise<FakeDiagnosticsResult> => null),
  );
  const readSnapshot = vi.fn(
    options.readSnapshotImpl ??
      (async (): Promise<GpuSnapshot> => ({
        electrons: {
          x: new Float32Array(0),
          y: new Float32Array(0),
          vx: new Float32Array(0),
          vy: new Float32Array(0),
          oldX: new Float32Array(0),
          oldY: new Float32Array(0),
          bound: new Uint32Array(0),
          slot: new Int32Array(0),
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
        phi: new Float32Array(0),
        stepState: {
          step: 0,
          transfers: 0,
          lastTransferStep: -100,
          hasSmoothed: 0,
          smoothedVoltage: 0,
          lastVMeas: 0,
        },
        counters: new Int32Array(0),
      })),
  );
  const destroy = vi.fn();
  const onSubmittedWorkDone = vi.fn(
    options.onSubmittedWorkDoneImpl ?? (async (): Promise<undefined> => undefined),
  );

  const engine = {
    step,
    syncTo,
    syncMorphedState,
    refreshFreeDensity,
    updateMaterialTable,
    updateSiteMaterials,
    setSurroundingsTemperature,
    setSwitchOpen,
    setSource,
    uploadPhi,
    updatePumpContacts,
    setWorldParams,
    updateProbes,
    pollDiagnostics,
    flushDiagnostics,
    readSnapshot,
    destroy,
    state: {
      params: {
        usePinnedPhi: 1,
      },
      device: {
        queue: {
          onSubmittedWorkDone,
        },
      },
    },
    device: {
      queue: {
        onSubmittedWorkDone,
      },
    },
  } as unknown as WebGPUEngine;

  return {
    engine,
    stepCalls,
    step,
    syncTo,
    syncMorphedState,
    refreshFreeDensity,
    updateMaterialTable,
    updateSiteMaterials,
    setSurroundingsTemperature,
    setSwitchOpen,
    setSource,
    uploadPhi,
    updatePumpContacts,
    setWorldParams,
    updateProbes,
    pollDiagnostics,
    flushDiagnostics,
    readSnapshot,
    destroy,
    onSubmittedWorkDone,
  };
}
