// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/pump.ts — Discovers and tracks PSU electrode terminal geometry, active sink/source terminal sets, instantaneous electrode voltages, and contact-shielded nucleus flags for `SimState` and `WebGPUEngine`.
 * @scope Owns `PumpState` and `ElectronPump` (`rebuild`, `getState`, `setState`, `updateActiveTerminals`, `syncFromScene`, `computeVoltages`, `syncContactShielded`) plus the `minusSiteCount`, `plusSiteCount`, `minusCentroid`, and `plusCentroid` terminal summaries.
 * @anti-scope Must never import UI, DOM, or WebGPU modules; time-stepped electron pump recirculation lives in `src/webgpu/stages/pump.ts`.
 * @invariants
 * - WHEN `rebuild` partitions `Scene` contacts, THE pump module SHALL exclude insulated gate electrodes (`isInsulatedGate === true`) from `conductionElectrodes` and from the `minusSiteCount`/`plusSiteCount`/`minusCentroid`/`plusCentroid` terminal summaries whenever at least one conduction-connected electrode exists, falling back to all discovered electrodes only when zero conduction-connected electrodes exist.
 * - WHEN `updateActiveTerminals` evaluates `conductionElectrodes` with `conduction.length >= 2`, THE pump module SHALL select the global minimum-voltage conduction electrode as `activeLowId` and the global maximum-voltage conduction electrode as `activeHighId` whenever `Vmax - Vmin > 1e-4`, and otherwise fall back to `activeLowId = 0` and `activeHighId = 0`.
 * - WHEN `computeVoltages` evaluates an electrode, THE pump module SHALL exclude it as an insulated gate exactly when `isInsulatedGateById[e.config.id]` is true (conduction-connected gates stay driven).
 * - WHEN `syncContactShielded` runs in the `dampedWall` regime, THE pump module SHALL shield all nuclei whose rest site `(si, sj)` is an electrode site (`electrodeIdOfSite[sj * width + si] > 0`, excluding `Silicon`/`Donor`/`Acceptor`) and zero all non-electrode sites.
 * @see ../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import type { Scene } from './scene.js';
import { siteMaterial, MaterialCode } from './scene.js';
import type { SimState } from './simState.js';
import { resolveWorldSettings } from './world.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  type DiscoveredElectrode,
} from './psu.js';

export interface PumpState {
  smoothedVoltage: number;
  hasSmoothed: boolean;
  lastTransferStep: number;
  transfers: number;
}

export class ElectronPump {
  transfers: number = 0;
  minusSiteCount: number = 0;
  plusSiteCount: number = 0;
  readonly minusCentroid = { x: 0, y: 0 };
  readonly plusCentroid = { x: 0, y: 0 };

  activeLowId: number = 0;
  activeHighId: number = 0;

  electrodes: DiscoveredElectrode[] = [];
  conductionElectrodes: DiscoveredElectrode[] = [];
  electrodeIdOfSite: Int32Array = new Int32Array(0);

  smoothedVoltage: number = 0;
  hasSmoothed: boolean = false;
  lastTransferStep: number = -999;

  private isInsulatedGateById: boolean[] = [];
  private width: number = 0;
  private contactShieldedSynced = false;

  getState(): PumpState {
    return {
      smoothedVoltage: this.smoothedVoltage,
      hasSmoothed: this.hasSmoothed,
      lastTransferStep: this.lastTransferStep,
      transfers: this.transfers,
    };
  }

  setState(s: PumpState): void {
    this.smoothedVoltage = s.smoothedVoltage;
    this.hasSmoothed = s.hasSmoothed;
    this.lastTransferStep = s.lastTransferStep;
    this.transfers = s.transfers;
  }

  constructor(scene: Scene) {
    this.rebuild(scene);
  }

  rebuild(scene: Scene): void {
    this.contactShieldedSynced = false;
    this.width = scene.width;

    const discovery = discoverElectrodes(scene);
    this.electrodes = discovery.electrodes;
    this.electrodeIdOfSite = discovery.electrodeIdOfSite;

    let conduction = this.electrodes.filter((e) => !e.isInsulatedGate);
    if (conduction.length === 0 && this.electrodes.length > 0) {
      conduction = this.electrodes;
    }
    this.conductionElectrodes = conduction;

    const isInsulatedGateById = new Array<boolean>(discovery.electrodes.length + 1).fill(false);
    for (let i = 0; i < discovery.electrodes.length; i++) {
      const e = discovery.electrodes[i];
      isInsulatedGateById[e.config.id] = e.isInsulatedGate && conduction !== this.electrodes;
    }
    this.isInsulatedGateById = isInsulatedGateById;

    let allMinusCount = 0;
    let allPlusCount = 0;
    let condMinusCount = 0;
    let condPlusCount = 0;
    let allMinusX = 0;
    let allMinusY = 0;
    let allPlusX = 0;
    let allPlusY = 0;
    let condMinusX = 0;
    let condMinusY = 0;
    let condPlusX = 0;
    let condPlusY = 0;

    for (let j = 0; j < scene.height; j++) {
      for (let i = 0; i < scene.width; i++) {
        const idx = j * scene.width + i;
        const m = siteMaterial(scene, i, j);
        if (m !== MaterialCode.ContactMinus && m !== MaterialCode.ContactPlus) continue;
        const eId = this.electrodeIdOfSite[idx];
        if (m === MaterialCode.ContactMinus) {
          allMinusCount++;
          allMinusX += i + 0.5;
          allMinusY += j + 0.5;
          if (!isInsulatedGateById[eId]) {
            condMinusCount++;
            condMinusX += i + 0.5;
            condMinusY += j + 0.5;
          }
        } else {
          allPlusCount++;
          allPlusX += i + 0.5;
          allPlusY += j + 0.5;
          if (!isInsulatedGateById[eId]) {
            condPlusCount++;
            condPlusX += i + 0.5;
            condPlusY += j + 0.5;
          }
        }
      }
    }

    const hasDistinctConductionSeeds = condMinusCount > 0 && condPlusCount > 0;
    const hasDistinctAllSeeds = allMinusCount > 0 && allPlusCount > 0;

    let minusCount = 0;
    let plusCount = 0;
    let sumMinusX = 0;
    let sumMinusY = 0;
    let sumPlusX = 0;
    let sumPlusY = 0;

    if (hasDistinctConductionSeeds || hasDistinctAllSeeds) {
      if (condMinusCount > 0) {
        minusCount = condMinusCount;
        sumMinusX = condMinusX;
        sumMinusY = condMinusY;
      } else if (hasDistinctAllSeeds) {
        minusCount = allMinusCount;
        sumMinusX = allMinusX;
        sumMinusY = allMinusY;
      }
      if (condPlusCount > 0) {
        plusCount = condPlusCount;
        sumPlusX = condPlusX;
        sumPlusY = condPlusY;
      } else if (hasDistinctAllSeeds) {
        plusCount = allPlusCount;
        sumPlusX = allPlusX;
        sumPlusY = allPlusY;
      }
    } else if (conduction.length >= 2) {
      const s0 = [...conduction[0].sites].sort((a, b) => a.j - b.j || a.i - b.i);
      const s1 = [...conduction[1].sites].sort((a, b) => a.j - b.j || a.i - b.i);
      for (let i = 0; i < s0.length; i++) {
        plusCount++;
        sumPlusX += s0[i].i + 0.5;
        sumPlusY += s0[i].j + 0.5;
      }
      for (let i = 0; i < s1.length; i++) {
        minusCount++;
        sumMinusX += s1[i].i + 0.5;
        sumMinusY += s1[i].j + 0.5;
      }
    } else if (conduction.length === 1) {
      const e = conduction[0];
      for (let i = 0; i < e.sites.length; i++) {
        if (e.isPlusSeed) {
          plusCount++;
          sumPlusX += e.sites[i].i + 0.5;
          sumPlusY += e.sites[i].j + 0.5;
        } else {
          minusCount++;
          sumMinusX += e.sites[i].i + 0.5;
          sumMinusY += e.sites[i].j + 0.5;
        }
      }
    }

    this.minusSiteCount = minusCount;
    this.plusSiteCount = plusCount;
    this.minusCentroid.x = minusCount > 0 ? sumMinusX / minusCount : 0;
    this.minusCentroid.y = minusCount > 0 ? sumMinusY / minusCount : 0;
    this.plusCentroid.x = plusCount > 0 ? sumPlusX / plusCount : 0;
    this.plusCentroid.y = plusCount > 0 ? sumPlusY / plusCount : 0;

    this.activeLowId = 0;
    this.activeHighId = 0;
    this.updateActiveTerminals(this.computeVoltages(0, scene.source.on));
  }

  updateActiveTerminals(voltages?: ArrayLike<number>): boolean {
    const conduction = this.conductionElectrodes;
    if (conduction.length >= 2) {
      let highElec = conduction[0];
      let lowElec = conduction[0];
      const id0 = highElec.config.id;
      let Vmax =
        voltages !== undefined && id0 < voltages.length
          ? voltages[id0]
          : highElec.config.dcVoltage;
      let Vmin = Vmax;

      for (let i = 1; i < conduction.length; i++) {
        const e = conduction[i];
        const id = e.config.id;
        const v =
          voltages !== undefined && id < voltages.length
            ? voltages[id]
            : e.config.dcVoltage;
        if (v > Vmax) {
          Vmax = v;
          highElec = e;
        }
        if (v < Vmin) {
          Vmin = v;
          lowElec = e;
        }
      }

      if (highElec !== lowElec && (Vmax - Vmin) > 1e-4) {
        const changed =
          this.activeLowId !== lowElec.config.id || this.activeHighId !== highElec.config.id;
        this.activeLowId = lowElec.config.id;
        this.activeHighId = highElec.config.id;
        return changed;
      }
    }

    const changed = this.activeLowId !== 0 || this.activeHighId !== 0;
    this.activeLowId = 0;
    this.activeHighId = 0;
    return changed;
  }

  syncFromScene(scene: Scene): void {
    this.rebuild(scene);
  }

  computeVoltages(time: number, sourceOn: boolean): Float64Array {
    const voltages = new Float64Array(16);
    for (const e of this.electrodes) {
      const isExcludedGate = Boolean(this.isInsulatedGateById[e.config.id]);
      voltages[e.config.id] = evaluateElectrodeVoltage(e.config, time, sourceOn, isExcludedGate);
    }
    this.updateActiveTerminals(voltages);
    return voltages;
  }

  /**
   * Flags lattice nuclei whose own cell `(si, sj)` is an electrode site
   * (`this.electrodeIdOfSite[sj * width + si] > 0`, excluding `Silicon`,
   * `Donor`, and `Acceptor`) as contact-shielded (`shielded[k] = 1`), and
   * zeros all non-electrode wire sites. Called from `refreshElectrodes(state)`
   * so the flags exist before the first `packNuclei` upload. Classification
   * uses the nucleus' rest site (`siteX`, `siteY`), not its instantaneous
   * thermal position.
   */
  syncContactShielded(state: Pick<SimState, 'nuclei' | 'world' | 'scene'>): void {
    if (!state.nuclei) return;
    const dampedRegime = !!(state.world.dampedWall ?? resolveWorldSettings(state.world).dampedWall);
    if (!dampedRegime) {
      if (state.nuclei.contactShielded.length >= state.nuclei.count) {
        state.nuclei.contactShielded.fill(0, 0, state.nuclei.count);
      }
      return;
    }
    {
      if (!this.contactShieldedSynced || state.nuclei.contactShielded.length !== state.nuclei.count) {
        if (state.nuclei.contactShielded.length !== state.nuclei.count) {
          state.nuclei.contactShielded = new Uint8Array(state.nuclei.count);
        } else {
          state.nuclei.contactShielded.fill(0);
        }
        const shielded = state.nuclei.contactShielded;
        const width = state.scene.width;
        const height = state.scene.height;
        for (let k = 0; k < state.nuclei.count; k++) {
          const si = Math.floor(state.nuclei.siteX[k]);
          const sj = Math.floor(state.nuclei.siteY[k]);
          if (si < 0 || si >= width || sj < 0 || sj >= height) continue;
          const mat = siteMaterial(state.scene, si, sj);
          if (
            mat === MaterialCode.Silicon ||
            mat === MaterialCode.Donor ||
            mat === MaterialCode.Acceptor
          ) {
            continue;
          }
          if (this.electrodeIdOfSite[sj * width + si] > 0) {
            shielded[k] = 1;
          }
        }
        this.contactShieldedSynced = true;
      }
    }
  }
}
