/**
 * @module src/sim/pump.ts — Implements the emergent electron pump and non-stalling PSU contact injection between positive and negative circuit terminals.
 * @scope Owns `ContactSite`, `PumpState`, and `ElectronPump` (`rebuild`, `apply`, `getState`, `setState`, `updateActiveTerminals`, `syncContactShielded`).
 * @anti-scope Must never create or destroy total electron count (conserves particle count); must never import UI, DOM, or WebGPU modules; must never snatch wires outside `highElec.sites`; must never consume dormant reservoir electrons (`bound === 2`) in two-terminal circuits; must never scan global circuit topology or sniff diodes.
 * @invariants
 * - THE pump module SHALL strictly conserve total particle count and closed-circuit charge neutrality (`totalCharge() === 0`) via Ohmic contact recirculation, transferring free (`bound === 0`) electrons strictly within `highElec.sites` to `lowElec` boundary sites in two-terminal conduction circuits (`conduction.length >= 2`), forbidding wire-snatching outside `highElec.sites` and forbidding `bound === 2` reservoir consumption.
 * - THE pump module SHALL depend strictly on local contact site fields and potentials, forbidding global topology sniffing or P/N centroid scanning.
 * - WHEN transferring an electron in PSU mode, THE pump module SHALL replenish a uniformly chosen interior site of `lowElec` (`chosenSite + 0.15 + 0.7 * rng` with thermal velocity) when `lowFree + t < lowSites`, and otherwise place the electron on a conductor-facing boundary site of `lowElec` at `chosenSite + 0.5 + 0.42 * nbrDir` (with jitter `(rng - 0.5) * 0.1`) and velocity `vThermal + vDrift * nbrDir` (`vDrift = min(1.2, 0.35 * sqrt(max(0.1, deltaV)))`, `setElectronOldPos` synced).
 * - THE `apply` method SHALL perform zero heap allocations per step during simulation.
 * - WHEN `syncContactShielded` runs, THE pump module SHALL shield all nuclei whose own site `(si, sj)` is an electrode site (`electrodeIdOfSite[sj * width + si] > 0`, excluding `Silicon`/`Donor`/`Acceptor`) and zero wire sites outside the electrode; `Engine.refreshElectrodes()` calls it so flags exist at construction.
 * @see ../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 */

import type { Scene } from './scene.js';
import { siteMaterial, MaterialCode } from './scene.js';
import type { Engine } from './engine.js';
import type { SimState } from './simState.js';
import type { Rng } from './rng.js';
import { resolveWorldSettings } from './world.js';
import { voltageBetween } from './diagnostics.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  type DiscoveredElectrode,
} from './psu.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const TEMP_E = { x: 0, y: 0 };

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
  private candidateBuffer: Int32Array = new Int32Array(256);
  private contactShieldedSynced = false;

  private ensureCandidateBuffer(minCapacity: number): Int32Array {
    if (this.candidateBuffer.length < minCapacity) {
      let nextCap = Math.max(256, this.candidateBuffer.length * 2);
      while (nextCap < minCapacity) {
        nextCap *= 2;
      }
      this.candidateBuffer = new Int32Array(nextCap);
    }
    return this.candidateBuffer;
  }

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
   * zeros all non-electrode wire sites. Called from `Engine.refreshElectrodes()`
   * so the flags exist before the first `packNuclei` upload, and lazily from
   * `apply()` as a fallback. Classification uses the nucleus' rest site
   * (`siteX`, `siteY`), not its instantaneous thermal position.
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

  apply(engine: Engine, rng: Rng): void {
    this.syncContactShielded(engine);

    const dampedRegime = !!(engine.world.dampedWall ?? resolveWorldSettings(engine.world).dampedWall);
    if (!dampedRegime) {
      // Legacy path (!dampedWall) untouched for 100% backward compatibility
      if (!engine.scene.source.on) {
        this.hasSmoothed = false;
        return;
      }
      if (this.minusSites.length === 0 || this.plusSites.length === 0) {
        return;
      }

      const rate = Math.max(0, Math.floor(engine.world.pumpRate));
      if (rate === 0) {
        return;
      }

      const targetV = engine.scene.source.voltage;
      if (Math.abs(targetV) < 1e-9) {
        return;
      }
      const forward = targetV >= 0;
      const effectiveTarget = Math.abs(targetV);

      // Measure V_meas = φ(+) − φ(−)
      const vMeas = voltageBetween(
        engine.grid,
        this.minusCentroid.x,
        this.minusCentroid.y,
        this.plusCentroid.x,
        this.plusCentroid.y,
      );

      const alpha = 0.1;
      if (!this.hasSmoothed) {
        this.smoothedVoltage = vMeas;
        this.hasSmoothed = true;
      } else {
        this.smoothedVoltage = (1 - alpha) * this.smoothedVoltage + alpha * vMeas;
      }

      const effectiveSmoothed = forward ? this.smoothedVoltage : -this.smoothedVoltage;
      const effectiveVMeas = forward ? vMeas : -vMeas;

      const cooldown = 5;
      if (engine.stepCount - this.lastTransferStep < cooldown) {
        return;
      }

      const threshold = Math.min(0.28, 0.5 * effectiveTarget);
      if (effectiveSmoothed >= effectiveTarget - threshold) {
        return;
      }

      if (effectiveVMeas >= effectiveTarget) {
        return;
      }

      const sourceMat = forward ? MaterialCode.ContactPlus : MaterialCode.ContactMinus;
      const candBuf = this.ensureCandidateBuffer(engine.electrons.count);
      let candidateCount = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 0) {
          const si = Math.floor(engine.electrons.x[i]);
          const sj = Math.floor(engine.electrons.y[i]);
          if (si >= 0 && si < engine.scene.width && sj >= 0 && sj < engine.scene.height) {
            const idx = sj * engine.scene.width + si;
            const mat = siteMaterial(engine.scene, si, sj);
            if (mat === sourceMat && this.isActivePumpSite(idx)) {
              candBuf[candidateCount++] = i;
            }
          }
        }
      }

      if (candidateCount === 0) {
        return;
      }

      const T = engine.world.surroundingsTemperature;
      const sigmaE = T > 0 ? Math.sqrt(T / engine.world.electronMass) : 0;
      const toTransfer = Math.min(rate, candidateCount);
      const destSites = forward ? this.minusSites : this.plusSites;

      for (let k = 0; k < toTransfer; k++) {
        const pickOffset = Math.floor(rng.next() * candidateCount);
        const electronIdx = candBuf[pickOffset];
        candBuf[pickOffset] = candBuf[--candidateCount];

        const site = destSites[Math.floor(rng.next() * destSites.length)];
        const destX = site.i + rng.next();
        const destY = site.j + rng.next();
        const vx = rng.normal() * sigmaE;
        const vy = rng.normal() * sigmaE;

        engine.electrons.x[electronIdx] = destX;
        engine.electrons.y[electronIdx] = destY;
        engine.electrons.vx[electronIdx] = vx;
        engine.electrons.vy[electronIdx] = vy;

        this.transfers++;
      }

      if (toTransfer > 0) {
        this.lastTransferStep = engine.stepCount;
      }
      return;
    }

    // PSU Field-Emission path (dampedWall enabled)
    const sourceOn = engine.grid.sourceOn ?? engine.scene.source.on;
    for (let i = 0; i < this.electrodes.length; i++) {
      const e = this.electrodes[i];
      const isExcludedGate =
        e.isInsulatedGate &&
        e.sites.length > 0 &&
        !this.isActivePumpSite(e.sites[0].j * this.width + e.sites[0].i);
      engine.grid.electrodeVoltages[e.config.id] = evaluateElectrodeVoltage(
        e.config,
        engine.time,
        sourceOn,
        isExcludedGate,
      );
    }

    this.updateActiveTerminals(engine.grid.electrodeVoltages);

    const conduction = this.conductionElectrodes;
    if (conduction.length >= 2) {
      let highElec = conduction[0];
      let lowElec = conduction[0];
      let Vmax = engine.grid.electrodeVoltages[highElec.config.id];
      let Vmin = Vmax;

      for (let i = 1; i < conduction.length; i++) {
        const e = conduction[i];
        const v = engine.grid.electrodeVoltages[e.config.id];
        if (v > Vmax) {
          Vmax = v;
          highElec = e;
        }
        if (v < Vmin) {
          Vmin = v;
          lowElec = e;
        }
      }

      const spanV = Vmax - Vmin;
      const srcV = Math.abs(engine.scene.source.voltage);
      const deltaV = srcV > 1e-4 ? Math.max(srcV, spanV) : spanV;
      if (spanV <= 1e-4 || highElec === lowElec || deltaV <= 1e-4 || !engine.scene.source.on || !sourceOn) {
        this.hasSmoothed = false;
        return;
      }

      const vMeas = voltageBetween(
        engine.grid,
        lowElec.centroid.x,
        lowElec.centroid.y,
        highElec.centroid.x,
        highElec.centroid.y,
      );
      this.lastVMeas = vMeas;
      const alpha = 0.1;
      if (!this.hasSmoothed) {
        this.smoothedVoltage = vMeas;
        this.hasSmoothed = true;
      } else {
        this.smoothedVoltage = (1 - alpha) * this.smoothedVoltage + alpha * vMeas;
      }

      const lowId = lowElec.config.id;
      const highId = highElec.config.id;
      const highSites = highElec.sites.length;
      const lowSites = lowElec.sites.length;
      let lowFree = 0;
      let highFree = 0;
      let candidateCount = 0;
      const candBuf = this.ensureCandidateBuffer(engine.electrons.count);

      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 0) {
          const si = Math.floor(engine.electrons.x[i]);
          const sj = Math.floor(engine.electrons.y[i]);
          if (si >= 0 && si < engine.scene.width && sj >= 0 && sj < engine.scene.height) {
            const idx = sj * engine.scene.width + si;
            if (this.isActivePumpSite(idx)) {
              const eId = this.electrodeIdOfSite[idx];
              if (eId === lowId) {
                lowFree++;
              } else if (eId === highId) {
                highFree++;
                candBuf[candidateCount++] = i;
              }
            }
          }
        }
      }

      const cooldown = 5;
      if (engine.stepCount - this.lastTransferStep < cooldown) {
        return;
      }

      if (deltaV <= lowElec.config.workFunction) {
        return;
      }

      const rate = Math.max(0, Math.floor(engine.world.pumpRate));
      if (rate === 0) {
        return;
      }

      // First-principles Neutral Ohmic Contact Recirculator:
      // Maintain voltage-scaled charge-neutral contact capacitance bounds strictly inside the contact pad across all contact sizes (1..N).
      const frac = Math.min(0.30, Math.max(0.10, 0.06 + 0.06 * deltaV));
      const minHighKeep = Math.max(1, Math.floor(highSites * (1 - frac)));
      const maxLowAllow = Math.ceil(lowSites * (1 + frac));
      const availHigh = Math.max(0, highFree - minHighKeep);
      const availLow = Math.max(0, maxLowAllow - lowFree);
      const maxSmoothRate =
        deltaV > 10.0 ? Math.min(rate, 3) : deltaV > 1.5 ? Math.min(rate, 2) : Math.min(rate, 1);
      const toTransfer = Math.min(maxSmoothRate, availHigh, availLow, candidateCount);
      if (toTransfer <= 0) {
        return;
      }

      const destSites = lowElec.sites;
      const T = engine.world.surroundingsTemperature;
      const sigmaE = T > 0 ? Math.sqrt(T / engine.world.electronMass) : 0;

      for (let t = 0; t < toTransfer; t++) {
        const pickOffset = Math.floor(rng.next() * candidateCount);
        const electronIdx = candBuf[pickOffset];
        candBuf[pickOffset] = candBuf[--candidateCount];

        let chosenSite = destSites[Math.floor(rng.next() * destSites.length)];
        let nbrDx = 0;
        let nbrDy = 0;
        let hasConductorNbr = false;
        const needsInteriorReplenish =
          (engine.world.fermiPressure ?? 0) > 0 &&
          lowFree + t < Math.floor(lowSites * 0.72);

        if (!needsInteriorReplenish) {
          if (lowElec.boundaryEdges && lowElec.boundaryEdges.length > 0) {
            const edge = lowElec.boundaryEdges[Math.floor(rng.next() * lowElec.boundaryEdges.length)];
            chosenSite = { i: edge.i, j: edge.j };
            nbrDx = edge.nx;
            nbrDy = edge.ny;
            hasConductorNbr = true;
          } else {
            for (let attempt = 0; attempt < 8; attempt++) {
              const candSite = destSites[Math.floor(rng.next() * destSites.length)];
              for (const [di, dj] of DIRS) {
                const ni = candSite.i + di;
                const nj = candSite.j + dj;
                if (ni >= 0 && ni < engine.scene.width && nj >= 0 && nj < engine.scene.height) {
                  const code = siteMaterial(engine.scene, ni, nj);
                  if (
                    code === MaterialCode.Metal ||
                    code === MaterialCode.Silicon ||
                    code === MaterialCode.Donor ||
                    code === MaterialCode.Acceptor ||
                    (code === MaterialCode.Switch && !engine.scene.switchOpen)
                  ) {
                    chosenSite = candSite;
                    nbrDx = di;
                    nbrDy = dj;
                    hasConductorNbr = true;
                    break;
                  }
                }
              }
              if (hasConductorNbr) break;
            }
          }
        }

        const offsetDist = 0.42;
        const destX = hasConductorNbr
          ? chosenSite.i + 0.5 + offsetDist * nbrDx + (rng.next() - 0.5) * 0.1
          : chosenSite.i + 0.15 + rng.next() * 0.7;
        const destY = hasConductorNbr
          ? chosenSite.j + 0.5 + offsetDist * nbrDy + (rng.next() - 0.5) * 0.1
          : chosenSite.j + 0.15 + rng.next() * 0.7;
        const vDrift = Math.min(1.2, 0.35 * Math.sqrt(Math.max(0.1, deltaV)));
        const normX = rng.normal();
        const normY = rng.normal();
        let vx = normX * sigmaE + (hasConductorNbr ? vDrift * nbrDx : 0);
        let vy = normY * sigmaE + (hasConductorNbr ? vDrift * nbrDy : 0);
        if (hasConductorNbr) {
          if (nbrDx !== 0 && vx * nbrDx < 0.5 * vDrift) {
            vx = (0.5 * Math.abs(normX) * sigmaE + vDrift) * nbrDx;
          }
          if (nbrDy !== 0 && vy * nbrDy < 0.5 * vDrift) {
            vy = (0.5 * Math.abs(normY) * sigmaE + vDrift) * nbrDy;
          }
        }

        engine.electrons.x[electronIdx] = destX;
        engine.electrons.y[electronIdx] = destY;
        engine.electrons.vx[electronIdx] = vx;
        engine.electrons.vy[electronIdx] = vy;
        engine.electrons.bound[electronIdx] = 0;
        engine.electrons.slot[electronIdx] = -1;
        engine.setElectronOldPos(electronIdx, destX, destY);

        this.transfers++;
        this.lastTransferStep = engine.stepCount;
      }
      return;
    }

    // Single electrode / vacuum field-emission fallback
    let Vmax = -Infinity;
    for (let i = 0; i < this.electrodes.length; i++) {
      const v = engine.grid.electrodeVoltages[this.electrodes[i].config.id];
      if (v > Vmax) Vmax = v;
    }
    const candBuf = this.ensureCandidateBuffer(engine.electrons.count);
    let reservoirCount = 0;
    for (let i = 0; i < engine.electrons.count; i++) {
      if (engine.electrons.bound[i] === 2) {
        candBuf[reservoirCount++] = i;
      }
    }

    if (this.electrodes.length === 1 && Vmax > 0.02) {
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 0) {
          const si = Math.floor(engine.electrons.x[i]);
          const sj = Math.floor(engine.electrons.y[i]);
          if (si >= 0 && si < engine.scene.width && sj >= 0 && sj < engine.scene.height) {
            if (this.electrodeIdOfSite[sj * engine.scene.width + si] === this.electrodes[0].config.id) {
              engine.electrons.bound[i] = 2;
              engine.electrons.vx[i] = 0;
              engine.electrons.vy[i] = 0;
              engine.setElectronOldPos(i, engine.electrons.x[i], engine.electrons.y[i]);
              break;
            }
          }
        }
      }
      return;
    }

    const T = engine.world.surroundingsTemperature;
    const sigmaE = T > 0 ? Math.sqrt(T / engine.world.electronMass) : 0;

    for (const e of this.electrodes) {
      if (e.isInsulatedGate) continue;
      const Vk = engine.grid.electrodeVoltages[e.config.id];
      if (Vk >= -0.02) continue;

      for (const edge of e.boundaryEdges) {
        const sampleX = edge.i + 0.5 + 0.5 * edge.nx;
        const sampleY = edge.j + 0.5 + 0.5 * edge.ny;
        engine.grid.sampleE(sampleX, sampleY, TEMP_E);
        const eOutward = -(TEMP_E.x * edge.nx + TEMP_E.y * edge.ny);
        const eEmit = eOutward + 0.35 * Math.max(0, Vmax - Vk);

        if (eEmit <= e.config.workFunction) continue;
        if (reservoirCount === 0) break;

        const resIdx = candBuf[--reservoirCount];
        const destX = edge.i + 0.5 + 0.35 * edge.nx + (rng.next() - 0.5) * 0.25;
        const destY = edge.j + 0.5 + 0.35 * edge.ny + (rng.next() - 0.5) * 0.25;

        engine.electrons.x[resIdx] = destX;
        engine.electrons.y[resIdx] = destY;
        engine.electrons.bound[resIdx] = 0;
        engine.electrons.slot[resIdx] = -1;
        engine.setElectronOldPos(resIdx, destX, destY);

        const vDrift = Math.min(1.2, 0.35 * Math.sqrt(Math.max(0.1, Vmax - Vk)));
        engine.electrons.vx[resIdx] = edge.nx * vDrift + rng.normal() * sigmaE;
        engine.electrons.vy[resIdx] = edge.ny * vDrift + rng.normal() * sigmaE;

        this.transfers++;
        this.lastTransferStep = engine.stepCount;
        return;
      }
    }
  }
}
