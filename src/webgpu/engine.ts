/**
 * @module src/webgpu/engine.ts — Orchestrates the 6-stage WGSL compute pipeline (`WebGPUEngine`) in lockstep with the CPU reference `Engine`.
 * @scope Owns `StageName`, `FULL_STEP`, and `WebGPUEngine` (`create`, `step`, `runStages`, `readSnapshot`, `syncToCpu`, `setSource`, `setSwitchOpen`, `uploadPhi`, `destroy`).
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks inside `step()` or `runStages()`; must never import UI DOM modules or the Node-only `webgpu` npm package.
 * @invariants
 * - WHEN `step(count)` is called, THE webgpu/engine module SHALL encode all `count` iterations of `FULL_STEP` into a single `GPUCommandEncoder` submission without intermediate CPU synchronization.
 * - THE webgpu/engine module SHALL execute compute passes in the exact order `['halfB', 'push', 'bondEvents', 'pump', 'deposit', 'advanceE', 'halfB', 'thermostat', 'finishStep']`.
 * - WHEN `destroy()` is called, THE webgpu/engine module SHALL release all underlying `GPUBuffer` allocations via `state.destroy()`.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 */

import type { Engine } from '../sim/engine.js';
import type { ElectronPump } from '../sim/pump.js';
import type { WorldSettings } from '../sim/world.js';
import { GpuState, applySnapshot, type GpuSnapshot } from './state.js';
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
  'pump',
  'deposit',
  'advanceE',
  'halfB',
  'thermostat',
  'finishStep',
];

export interface GpuStage {
  encode(pass: GPUComputePassEncoder): void;
}

export class WebGPUEngine {
  static async create(
    device: GPUDevice,
    source: Engine,
  ): Promise<WebGPUEngine> {
    const state = GpuState.create(device, source);
    const engine = new WebGPUEngine(state);
    const fields = await FieldStage.create(state);
    const deposit = await DepositStage.create(state);
    const push = await PushStage.create(state);
    const bonds = await BondStage.create(state);
    const pump = await PumpStage.create(state);
    const thermostat = await ThermostatStage.create(state);
    engine.registerStage('halfB', { encode: (pass) => fields.encodeHalfB(pass) });
    engine.registerStage('push', { encode: (pass) => push.encode(pass) });
    engine.registerStage('bondEvents', { encode: (pass) => bonds.encode(pass) });
    engine.registerStage('pump', { encode: (pass) => pump.encode(pass) });
    engine.registerStage('deposit', { encode: (pass) => deposit.encode(pass) });
    engine.registerStage('advanceE', { encode: (pass) => fields.encodeAdvanceE(pass) });
    engine.registerStage('thermostat', { encode: (pass) => thermostat.encodeThermostat(pass) });
    engine.registerStage('finishStep', { encode: (pass) => thermostat.encodeFinishStep(pass) });
    return engine;
  }

  readonly state: GpuState;
  private readonly stages: Partial<Record<StageName, GpuStage>> = {};

  constructor(state: GpuState) {
    this.state = state;
  }

  registerStage(name: StageName, stage: GpuStage): void {
    this.stages[name] = stage;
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

  private readonly pinnedPhiFlag = new Uint32Array([1]);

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
    this.state.params.fermiPressure = world.fermiPressure ?? 0;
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

  updatePumpContacts(pump: ElectronPump): void {
    this.state.updatePumpContacts(pump);
  }

  uploadPhi(phi: ArrayLike<number>): void {
    this.state.uploadPhi(phi);
    this.state.params.usePinnedPhi = 1;
    this.state.device.queue.writeBuffer(
      this.state.buffers.params,
      136,
      this.pinnedPhiFlag,
    );
  }

  readSnapshot(): Promise<GpuSnapshot> {
    return this.state.readSnapshot();
  }

  async syncTo(target: Engine): Promise<void> {
    const snap = await this.readSnapshot();
    applySnapshot(snap, target);
  }

  destroy(): void {
    this.state.destroy();
  }
}
