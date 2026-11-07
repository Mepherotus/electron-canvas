/**
 * @module tests/ui/helpers/fakeGpuEngine.ts — Lightweight Dawn-free `WebGPUEngine` test double for UI and session-controller plumbing tests.
 * @scope Owns `createFakeGpuEngine` and `FakeGpuEngine`, stubbing all `WebGPUEngine` host-facing methods (`step`, `syncTo`, `syncMorphedState`, `updateMaterialTable`, `updateSiteMaterials`, `setSurroundingsTemperature`, `setSwitchOpen`, `setSource`, `uploadPhi`, `updatePumpContacts`, `setWorldParams`, `updateProbes`, `pollDiagnostics`, `flushDiagnostics`, `destroy`), `state.params.usePinnedPhi`, and `device.queue.onSubmittedWorkDone`.
 * @anti-scope Must never allocate a Dawn `GPU` or `GPUDevice` instance or import `src/sim/engine.ts`.
 * @invariants
 * - WHEN `createFakeGpuEngine(overrides)` is called, THE fakeGpuEngine helper module SHALL return a `vi.fn()`-backed `WebGPUEngine` double recording `stepCalls` and defaulting `syncTo`, `flushDiagnostics`, and `device.queue.onSubmittedWorkDone` to resolved promises.
 * @see ../../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { vi } from 'vitest';
import type { WebGPUEngine } from '../../../src/webgpu/engine.js';
import type { DecodedDiagnostics } from '../../../src/webgpu/layout.js';
import type { SimState } from '../../../src/sim/simState.js';

export type FakeDiagnosticsResult = DecodedDiagnostics | null;

export interface FakeGpuEngineOptions {
  syncToImpl?: (target: SimState) => Promise<void>;
  onSubmittedWorkDoneImpl?: () => Promise<undefined>;
  flushDiagnosticsImpl?: () => Promise<FakeDiagnosticsResult>;
  pollDiagnosticsImpl?: () => FakeDiagnosticsResult;
}

export interface FakeGpuEngine {
  engine: WebGPUEngine;
  stepCalls: number[];
  step: ReturnType<typeof vi.fn>;
  syncTo: ReturnType<typeof vi.fn>;
  syncMorphedState: ReturnType<typeof vi.fn>;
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
  const syncMorphedState = vi.fn();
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
  const destroy = vi.fn();
  const onSubmittedWorkDone = vi.fn(
    options.onSubmittedWorkDoneImpl ?? (async (): Promise<undefined> => undefined),
  );

  const engine = {
    step,
    syncTo,
    syncMorphedState,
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
    destroy,
    state: {
      params: {
        usePinnedPhi: 1,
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
    destroy,
    onSubmittedWorkDone,
  };
}
