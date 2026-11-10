/**
 * @module src/sim/pump.ts — Discovers and tracks PSU electrode terminal geometry, active sink/source terminal sets, instantaneous electrode voltages, and contact-shielded nucleus flags for `SimState` and `WebGPUEngine`.
 * @scope Owns `ContactSite`, `PumpState`, and `ElectronPump` (`rebuild`, `getState`, `setState`, `updateActiveTerminals`, `syncFromScene`, `computeVoltages`, `syncContactShielded`).
 * @anti-scope Must never import UI, DOM, or WebGPU modules; time-stepped electron pump recirculation lives in `src/webgpu/stages/pump.ts`.
 * @invariants
 * - WHEN `rebuild` partitions `Scene` contacts, THE pump module SHALL exclude insulated gate electrodes (`isInsulatedGate === true`) from `conductionElectrodes`, `minusSites`, `plusSites`, and `activePumpMask` whenever at least one conduction-connected electrode exists, falling back to all discovered electrodes only when zero conduction-connected electrodes exist.
 * - WHEN `updateActiveTerminals` evaluates `conductionElectrodes` with `conduction.length >= 2`, THE pump module SHALL select the global minimum-voltage conduction electrode as `activeLowSites`/`activeLowId` and the global maximum-voltage conduction electrode as `activeHighSites`/`activeHighId` whenever `Vmax - Vmin > 1e-4`, and otherwise fall back to `minusSites`/`plusSites` with `activeLowId = 0` and `activeHighId = 0`.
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

export interface ContactSite {
  i: number;
  j: number;
}

export interface PumpState {
  smoothedVoltage: number;
  hasSmoothed: boolean;
  lastTransferStep: number;
  transfers: number;
}

export class ElectronPump {
  transfers: number = 0;
  readonly minusSites: ContactSite[] = [];
  readonly plusSites: ContactSite[] = [];
  readonly minusCentroid = { x: 0, y: 0 };
  readonly plusCentroid = { x: 0, y: 0 };

  activeLowSites: ContactSite[] = [];
  activeHighSites: ContactSite[] = [];
  readonly activeLowCentroid = { x: 0, y: 0 };
  readonly activeHighCentroid = { x: 0, y: 0 };
  activeLowId: number = 0;
  activeHighId: number = 0;

  electrodes: DiscoveredElectrode[] = [];
  conductionElectrodes: DiscoveredElectrode[] = [];
  electrodeIdOfSite: Int32Array = new Int32Array(0);
  lastVMeas: number = 0;

  smoothedVoltage: number = 0;
  hasSmoothed: boolean = false;
  lastTransferStep: number = -999;

  private currentLowElecId: number = -1;
  private currentHighElecId: number = -1;
  private activePumpMask: Uint8Array = new Uint8Array(0);
  private width: number = 0;
  private contactShieldedSynced = false;

  get minusSiteCount(): number {
    return this.minusSites.length;
  }

  get plusSiteCount(): number {
    return this.plusSites.length;
  }

  isActivePumpSite(siteIdx: number): boolean {
    return (
      siteIdx >= 0 &&
      siteIdx < this.activePumpMask.length &&
      this.activePumpMask[siteIdx] === 1
    );
  }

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

    const allMinusSites: ContactSite[] = [];
    const allPlusSites: ContactSite[] = [];
    const conductionMinusSites: ContactSite[] = [];
    const conductionPlusSites: ContactSite[] = [];

    for (let j = 0; j < scene.height; j++) {
      for (let i = 0; i < scene.width; i++) {
        const idx = j * scene.width + i;
        const m = siteMaterial(scene, i, j);
        if (m === MaterialCode.ContactMinus) {
          const site = { i, j };
          allMinusSites.push(site);
          const eId = this.electrodeIdOfSite[idx];
          if (!isInsulatedGateById[eId]) {
            conductionMinusSites.push(site);
          }
        } else if (m === MaterialCode.ContactPlus) {
          const site = { i, j };
          allPlusSites.push(site);
          const eId = this.electrodeIdOfSite[idx];
          if (!isInsulatedGateById[eId]) {
            conductionPlusSites.push(site);
          }
        }
      }
    }

    const hasDistinctConductionSeeds =
      conductionMinusSites.length > 0 && conductionPlusSites.length > 0;
    const hasDistinctAllSeeds =
      allMinusSites.length > 0 && allPlusSites.length > 0;

    const chosenMinus =
      conductionMinusSites.length > 0
        ? conductionMinusSites
        : hasDistinctAllSeeds
          ? allMinusSites
          : [];
    const chosenPlus =
      conductionPlusSites.length > 0
        ? conductionPlusSites
        : hasDistinctAllSeeds
          ? allPlusSites
          : [];

    this.minusSites.length = 0;
    this.plusSites.length = 0;
    let sumMinusX = 0;
    let sumMinusY = 0;
    let sumPlusX = 0;
    let sumPlusY = 0;

    if (hasDistinctConductionSeeds || hasDistinctAllSeeds) {
      for (let i = 0; i < chosenMinus.length; i++) {
        const s = chosenMinus[i];
        this.minusSites.push(s);
        sumMinusX += s.i + 0.5;
        sumMinusY += s.j + 0.5;
      }
      for (let i = 0; i < chosenPlus.length; i++) {
        const s = chosenPlus[i];
        this.plusSites.push(s);
        sumPlusX += s.i + 0.5;
        sumPlusY += s.j + 0.5;
      }
    } else if (conduction.length >= 2) {
      const s0 = [...conduction[0].sites].sort((a, b) => a.j - b.j || a.i - b.i);
      const s1 = [...conduction[1].sites].sort((a, b) => a.j - b.j || a.i - b.i);
      for (let i = 0; i < s0.length; i++) {
        this.plusSites.push(s0[i]);
        sumPlusX += s0[i].i + 0.5;
        sumPlusY += s0[i].j + 0.5;
      }
      for (let i = 0; i < s1.length; i++) {
        this.minusSites.push(s1[i]);
        sumMinusX += s1[i].i + 0.5;
        sumMinusY += s1[i].j + 0.5;
      }
    } else if (conduction.length === 1) {
      const e = conduction[0];
      const targetSites = e.isPlusSeed ? this.plusSites : this.minusSites;
      for (let i = 0; i < e.sites.length; i++) {
        targetSites.push(e.sites[i]);
        if (e.isPlusSeed) {
          sumPlusX += e.sites[i].i + 0.5;
          sumPlusY += e.sites[i].j + 0.5;
        } else {
          sumMinusX += e.sites[i].i + 0.5;
          sumMinusY += e.sites[i].j + 0.5;
        }
      }
    }

    if (this.minusSites.length > 0) {
      this.minusCentroid.x = sumMinusX / this.minusSites.length;
      this.minusCentroid.y = sumMinusY / this.minusSites.length;
    } else {
      this.minusCentroid.x = 0;
      this.minusCentroid.y = 0;
    }

    if (this.plusSites.length > 0) {
      this.plusCentroid.x = sumPlusX / this.plusSites.length;
      this.plusCentroid.y = sumPlusY / this.plusSites.length;
    } else {
      this.plusCentroid.x = 0;
      this.plusCentroid.y = 0;
    }

    const totalSites = scene.width * scene.height;
    this.activePumpMask = new Uint8Array(totalSites);
    for (let i = 0; i < this.minusSites.length; i++) {
      const s = this.minusSites[i];
      this.activePumpMask[s.j * scene.width + s.i] = 1;
    }
    for (let i = 0; i < this.plusSites.length; i++) {
      const s = this.plusSites[i];
      this.activePumpMask[s.j * scene.width + s.i] = 1;
    }
    if (conduction.length > 2) {
      for (let k = 2; k < conduction.length; k++) {
        for (let s = 0; s < conduction[k].sites.length; s++) {
          const site = conduction[k].sites[s];
          this.activePumpMask[site.j * scene.width + site.i] = 1;
        }
      }
    }

    this.currentLowElecId = -1;
    this.currentHighElecId = -1;

    this.activeLowSites = this.minusSites;
    this.activeHighSites = this.plusSites;
    this.activeLowCentroid.x = this.minusCentroid.x;
    this.activeLowCentroid.y = this.minusCentroid.y;
    this.activeHighCentroid.x = this.plusCentroid.x;
    this.activeHighCentroid.y = this.plusCentroid.y;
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
        this.activeLowSites = lowElec.sites;
        this.activeHighSites = highElec.sites;
        this.activeLowCentroid.x = lowElec.centroid.x;
        this.activeLowCentroid.y = lowElec.centroid.y;
        this.activeHighCentroid.x = highElec.centroid.x;
        this.activeHighCentroid.y = highElec.centroid.y;
        const changed =
          this.activeLowId !== lowElec.config.id || this.activeHighId !== highElec.config.id;
        this.activeLowId = lowElec.config.id;
        this.activeHighId = highElec.config.id;
        return changed;
      }
    }

    this.activeLowSites = this.minusSites;
    this.activeHighSites = this.plusSites;
    this.activeLowCentroid.x = this.minusCentroid.x;
    this.activeLowCentroid.y = this.minusCentroid.y;
    this.activeHighCentroid.x = this.plusCentroid.x;
    this.activeHighCentroid.y = this.plusCentroid.y;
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
      const isExcludedGate =
        e.isInsulatedGate &&
        e.sites.length > 0 &&
        !this.isActivePumpSite(e.sites[0].j * this.width + e.sites[0].i);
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
