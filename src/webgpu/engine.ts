// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/engine.ts — Orchestrates the multi-stage WGSL compute pipeline (`WebGPUEngine`) and autonomous diagnostic reductions.
 * @scope Owns `StageName`, `FULL_STEP`, and `WebGPUEngine` (`create`, `step`, `runStages`, `refreshFreeDensity`, `syncMorphedState`, `readSnapshot`, `syncTo`, `setSource`, `setSwitchOpen`, `uploadPhi`, `uploadElectrodePhi`, `updateProbes`, `pollDiagnostics`, `flushDiagnostics`, `destroy`).
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks inside `step()` or `runStages()`; must never import the CPU solver (`Engine`), UI DOM modules, or the Node-only `webgpu` npm package.
 * @invariants
 * - WHEN `step(count)` is called, THE webgpu/engine module SHALL encode all `count` iterations of `FULL_STEP` into a single `GPUCommandEncoder` submission without intermediate CPU synchronization.
 * - THE webgpu/engine module SHALL execute compute passes in the exact order `['halfB', 'push', 'bondEvents', 'deposit', 'advanceE', 'halfB', 'pump', 'thermostat', 'finishStep']`.
 * - WHEN `WebGPUEngine.create` completes or `syncMorphedState(engine)` succeeds in place (`needsRebuild === false`), THE webgpu/engine module SHALL call `refreshFreeDensity()` so `rho[nRho .. 2 * nRho)` holds the snapped free-electron weights before the next `push`; WHEN `syncMorphedState` returns `true` (`needsRebuild`), IT SHALL skip `refreshFreeDensity()` and return `true` so the caller rebuilds; and WHEN a caller invokes `state.uploadParticles` with `fermiPressure > 0`, IT SHALL call `refreshFreeDensity()` before stepping.
 * - WHEN `pollDiagnostics()` is called, THE webgpu/engine module SHALL initiate an asynchronous staging copy into a free slot in the 2-buffer staging ring without blocking or awaiting on the animation loop.
 * - WHEN `flushDiagnostics()` is called, THE webgpu/engine module SHALL sequentially await any in-flight staging promises, poll for a fresh map without a redundant pre-poll queue drain, sequentially await the new map, and call `device.queue.onSubmittedWorkDone()` exactly once only when no fresh map was available or `diagnosticSeq` did not advance.
 * - WHEN `updateProbes(probes)` is called with ammeter line segments, THE webgpu/engine module SHALL synchronize active counter lines into `buffers.counterLines` and configure `params.counterCount`.
 * - WHEN `destroy()` is called, THE webgpu/engine module SHALL release all underlying `GPUBuffer` allocations via `state.destroy()`.
 * - WHEN `uploadPhi(phi, true)` / `uploadElectrodePhi(phi)` is called, THE webgpu/engine module SHALL update only the 16 electrode target potentials in `buffers.electrodeState[0 .. 16)`, set `usePinnedPhi = 1` through a full `writeParams()` (preserving every `_pad0` regime bit), and SHALL NOT overwrite the live interior potential; WHEN `setSource` is called directly, IT SHALL clear `usePinnedPhi = 0` and rewrite unpinned DC pad voltages via `state.syncUnpinnedSourceVoltage`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { SimState } from '../sim/simState.js';
import type { ElectronPump } from '../sim/pump.js';
import { DEFAULT_WORLD, type WorldSettings } from '../sim/world.js';
import { GpuState, applySnapshot, type GpuSnapshot, type DiagnosticStagingSlot } from './state.js';
import {
  MAX_PROBES,
  PROBE_RESULTS_SIZE,
  COUNTER_ACC_SIZE,
  PROBE_KIND_AMMETER,
  packCounterLines,
  packProbeDefs,
  unpackDiagnostics,
  type GpuProbeDef,
  type DecodedDiagnostics,
} from './layout.js';
import { FieldStage } from './stages/fields.js';
import { DepositStage } from './stages/deposit.js';
import { PushStage } from './stages/push.js';
import { BondStage } from './stages/bonds.js';
import { PumpStage } from './stages/pump.js';
import { ThermostatStage } from './stages/thermostat.js';

export type StageName =
  | 'halfB'
  | 'push'
  | 'bondEvents'
  | 'pump'
  | 'deposit'
  | 'advanceE'
  | 'thermostat'
  | 'finishStep';

export const FULL_STEP: readonly StageName[] = [
  'halfB',
  'push',
  'bondEvents',
  'deposit',
  'advanceE',
  'halfB',
  'pump',
  'thermostat',
  'finishStep',
];

export interface GpuStage {
  encode(pass: GPUComputePassEncoder): void;
}

export class WebGPUEngine {
  static async create(
    device: GPUDevice,
    source: SimState,
  ): Promise<WebGPUEngine> {
    const state = GpuState.create(device, source);
    const engine = new WebGPUEngine(state);
    const fields = await FieldStage.create(state);
    const deposit = await DepositStage.create(state);
    const push = await PushStage.create(state);
    const bonds = await BondStage.create(state);
    const pump = await PumpStage.create(state);
    const thermostat = await ThermostatStage.create(state);
    engine.thermostatStage = thermostat;
    engine.registerStage('halfB', { encode: (pass) => fields.encodeHalfB(pass) });
    engine.registerStage('push', { encode: (pass) => push.encode(pass) });
    engine.registerStage('bondEvents', { encode: (pass) => bonds.encode(pass) });
    engine.registerStage('pump', { encode: (pass) => pump.encode(pass) });
    engine.registerStage('deposit', { encode: (pass) => deposit.encode(pass) });
    engine.registerStage('advanceE', { encode: (pass) => fields.encodeAdvanceE(pass) });
    engine.registerStage('thermostat', { encode: (pass) => thermostat.encodeThermostat(pass) });
    engine.registerStage('finishStep', { encode: (pass) => thermostat.encodeFinishStep(pass) });
    engine.depositStage = deposit;
    engine.refreshFreeDensity();
    return engine;
  }

  readonly state: GpuState;
  private readonly stages: Partial<Record<StageName, GpuStage>> = {};
  thermostatStage?: ThermostatStage;
  depositStage?: DepositStage;

  refreshFreeDensity(): void {
    const d = this.depositStage;
    if (d) this.state.runPass((pass) => d.encodeFreeRefresh(pass));
  }
  activeProbes: GpuProbeDef[] = [];
  private diagnosticSeq = 0;
  private lastReceivedDiagnosticSeq = 0;
  private cachedDiagnostics: DecodedDiagnostics = {
    probeResults: new Float32Array(MAX_PROBES),
    rawResults: new Float32Array(PROBE_RESULTS_SIZE / 4),
    counters: new Int32Array(8),
    bandProfile: new Float32Array(64),
    seq: 0,
  };

  constructor(state: GpuState) {
    this.state = state;
  }

  registerStage(name: StageName, stage: GpuStage): void {
    this.stages[name] = stage;
  }

  updateProbes(probes: ReadonlyArray<GpuProbeDef>): void {
    let ammeterCount = 0;
    let hasLineUpdates = false;
    const currentLines: Array<readonly [number, number, number, number]> = [
      ...this.state.counterLines,
    ];

    const resolvedProbes = probes.map((p) => {
      const typeStr = typeof p.type === 'string' ? p.type.toLowerCase() : '';
      const isAmmeter =
        p.type === 2 || typeStr === 'ammeter' || p.type === PROBE_KIND_AMMETER;
      if (isAmmeter) {
        const assignedIdx = p.counterIndex ?? ammeterCount++;
        let x0 = p.x0;
        let y0 = p.y0;
        let x1 = p.x1;
        let y1 = p.y1;
        if (
          x0 !== undefined &&
          y0 !== undefined &&
          x1 !== undefined &&
          y1 !== undefined
        ) {
          if (assignedIdx < 8) {
            currentLines[assignedIdx] = [x0, y0, x1, y1] as const;
            hasLineUpdates = true;
          }
        } else if (assignedIdx < currentLines.length) {
          const line = currentLines[assignedIdx];
          if (line) {
            x0 = x0 ?? line[0];
            y0 = y0 ?? line[1];
            x1 = x1 ?? line[2];
            y1 = y1 ?? line[3];
          }
        }
        return { ...p, x0, y0, x1, y1, counterIndex: assignedIdx };
      }
      return p;
    });

    this.activeProbes = resolvedProbes;
    const packed = packProbeDefs(resolvedProbes);
    this.state.device.queue.writeBuffer(this.state.buffers.probeDefs, 0, packed);

    if (hasLineUpdates) {
      const validLines: Array<readonly [number, number, number, number]> = [];
      for (let i = 0; i < Math.min(8, currentLines.length); i++) {
        validLines[i] = currentLines[i] ?? [0, 0, 0, 0];
      }
      this.state.counterLines = validLines;
      this.state.device.queue.writeBuffer(
        this.state.buffers.counterLines,
        0,
        packCounterLines(validLines),
      );
      if (this.state.params.counterCount !== validLines.length) {
        this.state.params.counterCount = validLines.length;
        this.state.writeParams();
      }
    }
  }

  pollDiagnostics(): DecodedDiagnostics {
    const ring = this.state.diagnosticRing;
    let slot: DiagnosticStagingSlot | null = null;

    for (let i = 0; i < ring.slots.length; i++) {
      const idx = (ring.nextSlotIndex + i) % ring.slots.length;
      if (ring.slots[idx].state === 'free') {
        slot = ring.slots[idx];
        ring.nextSlotIndex = (idx + 1) % ring.slots.length;
        break;
      }
    }

    if (slot !== null) {
      slot.state = 'inFlight';

      const enc = this.state.device.createCommandEncoder({
        label: 'pollDiagnosticsEncoder',
      });
      enc.copyBufferToBuffer(
        this.state.buffers.probeResults,
        0,
        slot.buffer,
        0,
        PROBE_RESULTS_SIZE,
      );
      enc.copyBufferToBuffer(
        this.state.buffers.counterAcc,
        0,
        slot.buffer,
        PROBE_RESULTS_SIZE,
        COUNTER_ACC_SIZE,
      );
      this.state.device.queue.submit([enc.finish()]);

      const activeSlot = slot;
      const requestSeq = ++this.diagnosticSeq;
      const mapPromise = activeSlot.buffer
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          try {
            const mapped = activeSlot.buffer.getMappedRange();
            const decoded = unpackDiagnostics(mapped);
            decoded.seq = requestSeq;
            if (requestSeq >= this.lastReceivedDiagnosticSeq) {
              this.lastReceivedDiagnosticSeq = requestSeq;
              this.cachedDiagnostics = decoded;
            }
          } catch {
            // Buffer may have been unmapped or destroyed during teardown
          } finally {
            try {
              activeSlot.buffer.unmap();
            } catch {
              // Ignore
            }
            activeSlot.state = 'free';
            activeSlot.pendingPromise = undefined;
          }
        })
        .catch(() => {
          activeSlot.state = 'free';
          activeSlot.pendingPromise = undefined;
        });
      activeSlot.pendingPromise = mapPromise;
    }

    return this.cachedDiagnostics;
  }

  async flushDiagnostics(): Promise<DecodedDiagnostics> {
    for (const s of this.state.diagnosticRing.slots) {
      if (s.pendingPromise !== undefined) {
        await s.pendingPromise;
      }
    }
    const seqBefore = this.diagnosticSeq;
    this.pollDiagnostics();
    let mapped = false;
    for (const s of this.state.diagnosticRing.slots) {
      if (s.pendingPromise !== undefined) {
        mapped = true;
        await s.pendingPromise;
      }
    }
    if (!mapped || this.diagnosticSeq === seqBefore) {
      await this.state.device.queue.onSubmittedWorkDone();
    }
    return this.cachedDiagnostics;
  }

  runDiagnostics(): void {
    if (this.thermostatStage) {
      this.state.runPass((pass) => this.thermostatStage!.encodeDiagnostics(pass));
    }
  }

  runStages(stages: readonly StageName[]): void {
    for (const name of stages) {
      const stage = this.stages[name];
      if (!stage) {
        throw new Error(`stage not implemented: ${name}`);
      }
      this.state.runPass((pass) => stage.encode(pass));
    }
  }

  step(n = 1): void {
    let rem = n;
    while (rem > 0) {
      const k = Math.min(100, rem);
      this.state.runPass((pass) => {
        for (let s = 0; s < k; s++) {
          for (const name of FULL_STEP) {
            const stage = this.stages[name];
            if (!stage) {
              throw new Error(`stage not implemented: ${name}`);
            }
            stage.encode(pass);
          }
        }
      });
      rem -= k;
    }
  }

  setSource(
    voltageOrSource: number | { voltage: number; on?: boolean },
    on: boolean = true,
  ): void {
    if (typeof voltageOrSource === 'object' && voltageOrSource !== null) {
      this.state.params.sourceVoltage = voltageOrSource.voltage;
      this.state.params.sourceOn = (voltageOrSource.on ?? true) ? 1 : 0;
    } else {
      this.state.params.sourceVoltage = voltageOrSource;
      this.state.params.sourceOn = on ? 1 : 0;
    }
    this.state.params.usePinnedPhi = 0;
    this.state.syncUnpinnedSourceVoltage(this.state.params.sourceVoltage);
    this.state.writeParams();
  }

  setSwitchOpen(open: boolean): void {
    this.state.params.switchOpen = open ? 1 : 0;
    this.state.writeParams();
  }

  setWorldParams(world: WorldSettings): void {
    this.state.params.c = world.c;
    this.state.params.dt = world.dt;
    this.state.params.heatExchangeRate = world.heatExchangeRate;
    const fermiPressure = world.fermiPressure ?? DEFAULT_WORLD.fermiPressure ?? 0;
    this.state.params.fermiPressure = fermiPressure;
    this.state.params.coreRepulsion = world.coreRepulsion;
    if (world.surroundingsTemperature !== undefined) {
      this.state.params.surroundingsT = world.surroundingsTemperature;
    }
    this.state.writeParams();
  }

  setSurroundingsTemperature(T: number): void {
    this.state.params.surroundingsT = T;
    this.state.writeParams();
  }

  setExternalField(ex: number, ey: number): void {
    this.state.params.externalEx = ex;
    this.state.params.externalEy = ey;
    this.state.writeParams();
  }

  warmup(steps: number, rate = 0.05): void {
    const prevRate = this.state.params.heatExchangeRate;
    const prevOn = this.state.params.sourceOn;
    this.state.params.heatExchangeRate = rate;
    this.state.params.sourceOn = 0;
    this.state.writeParams();
    try {
      this.step(steps);
    } finally {
      this.state.params.heatExchangeRate = prevRate;
      this.state.params.sourceOn = prevOn;
      this.state.writeParams();
    }
  }

  resetCrossingCounters(): void {
    this.state.clearBuffer(this.state.buffers.counterAcc);
  }

  updateSiteMaterials(materials: ArrayLike<number>): void {
    this.state.updateSiteMaterials(materials);
  }

  updateMaterialTable(): void {
    this.state.updateMaterialTable();
  }

  updatePumpContacts(pump: ElectronPump): void {
    this.state.updatePumpContacts(pump);
  }

  syncMorphedState(engine: SimState): boolean {
    const needsRebuild = this.state.syncMorphedState(engine);
    if (!needsRebuild) {
      this.refreshFreeDensity();
    }
    return needsRebuild;
  }

  /**
   * Uploads a host potential and enables pinned-electrode mode.
   *
   * @param electrodesOnly When `false` (default; cold start and tests),
   *   overwrites the live `phi`, `phiPrev` and electrode pin targets. When
   *   `true` (per-frame UI path), only the electrode pin targets (`pinPhi`) are
   *   written; the GPU's live interior `phi` is preserved and the pins are
   *   applied in `snapshotPhi` after `phiPrev = phi`, so `couplePhiToE` couples
   *   exactly the electrode voltage increment.
   */
  uploadPhi(phi: ArrayLike<number>, electrodesOnly = false): void {
    if (electrodesOnly) {
      this.state.uploadElectrodePhi(phi);
    } else {
      this.state.uploadPhi(phi);
    }
    this.state.params.usePinnedPhi = 1;
    // Full params write keeps every other `_pad0` regime bit consistent.
    this.state.writeParams();
  }

  /** Per-frame electrode pin update; never touches live interior `phi`. */
  uploadElectrodePhi(phi: ArrayLike<number>): void {
    this.uploadPhi(phi, true);
  }

  readSnapshot(): Promise<GpuSnapshot> {
    return this.state.readSnapshot();
  }

  async syncTo(target: SimState): Promise<void> {
    const snap = await this.readSnapshot();
    applySnapshot(snap, target);
  }

  destroy(): void {
    this.state.destroy();
  }
}
