/**
 * @module src/sim/pump.ts — Implements the emergent electron pump and non-stalling PSU contact injection between positive and negative circuit terminals.
 * @scope Owns `ContactSite`, `PumpState`, and `ElectronPump` (`rebuild`, `apply`, `getState`, `setState`, `updateActiveTerminals`, `syncContactShielded`, `isReverseBiasedDiode`).
 * @anti-scope Must never create or destroy total electron count (conserves particle count); must never import UI, DOM, or WebGPU modules; must never rely solely on unassisted outward field emission that stalls under cathode space-charge screening.
 * @invariants
 * - THE pump module SHALL strictly conserve total particle count by only transferring existing free (`bound === 0`) or reservoir (`bound === 2`) electrons between contact sites.
 * - WHILE `engine.world.coreRadius > 0.3001`, THE pump module SHALL regulate forward transfer pacing via contact charge imbalance `vMeas = qAccum / cEff` without redundant potential relaxation (leaving potential relaxation to `stageAdvanceE`).
 * - WHEN transferring an electron in PSU mode (`coreRadius > 0.3001`), THE pump module SHALL place the electron near a conducting neighbor edge of the destination contact with drift velocity directed into the conductor (`setElectronOldPos` synced to avoid spurious single-line current spikes when paired with ribbon deposition).
 * - THE `apply` method SHALL perform zero heap allocations per step during simulation.
 * - WHEN `syncContactShielded` runs in the damped regime, THE pump module SHALL flag nuclei whose rest site lies within 2 sites of an electrode (excluding semiconductor sites); `Engine.refreshElectrodes()` calls it so flags exist at construction.
 * @see ../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 */

import type { Scene } from './scene.js';
import { siteMaterial, MaterialCode } from './scene.js';
import type { Engine } from './engine.js';
import type { Rng } from './rng.js';
import { voltageBetween } from './diagnostics.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  markLeadReachable,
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
  private pSideElectrodeId: number = 0;
  private nSideElectrodeId: number = 0;

  electrodes: DiscoveredElectrode[] = [];
  conductionElectrodes: DiscoveredElectrode[] = [];
  electrodeIdOfSite: Int32Array = new Int32Array(0);
  lastVMeas: number = 0;

  smoothedVoltage: number = 0;
  hasSmoothed: boolean = false;
  lastTransferStep: number = -999;

  hasDiode: boolean = false;
  private currentLowElecId: number = -1;
  private currentHighElecId: number = -1;
  private activePumpMask: Uint8Array = new Uint8Array(0);
  private reachableMask: Uint8Array = new Uint8Array(0);
  private bfsQueue: Int32Array = new Int32Array(0);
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
    let hasAcceptor = false;
    let hasDonor = false;
    for (let i = 0; i < scene.materials.length; i++) {
      const m = scene.materials[i];
      if (m === MaterialCode.Acceptor) hasAcceptor = true;
      else if (m === MaterialCode.Donor) hasDonor = true;
      if (hasAcceptor && hasDonor) break;
    }
    this.hasDiode = hasAcceptor && hasDonor;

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
    if (this.reachableMask.length !== totalSites) {
      this.reachableMask = new Uint8Array(totalSites);
      this.bfsQueue = new Int32Array(totalSites);
    }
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

    this.pSideElectrodeId = 0;
    this.nSideElectrodeId = 0;
    if (this.hasDiode && conduction.length >= 2) {
      let accSumX = 0;
      let accSumY = 0;
      let accCount = 0;
      let donSumX = 0;
      let donSumY = 0;
      let donCount = 0;
      for (let j = 0; j < scene.height; j++) {
        for (let i = 0; i < scene.width; i++) {
          const m = scene.materials[j * scene.width + i];
          if (m === MaterialCode.Acceptor) {
            accSumX += i + 0.5;
            accSumY += j + 0.5;
            accCount++;
          } else if (m === MaterialCode.Donor) {
            donSumX += i + 0.5;
            donSumY += j + 0.5;
            donCount++;
          }
        }
      }
      if (accCount > 0 && donCount > 0) {
        const accX = accSumX / accCount;
        const accY = accSumY / accCount;
        const donX = donSumX / donCount;
        const donY = donSumY / donCount;

        let bestAccDist = Infinity;
        let bestAccId = conduction[0].config.id;
        let bestDonDist = Infinity;
        let bestDonId = conduction[1].config.id;

        for (let k = 0; k < conduction.length; k++) {
          const e = conduction[k];
          const dxA = e.centroid.x - accX;
          const dyA = e.centroid.y - accY;
          const distA = dxA * dxA + dyA * dyA;
          if (distA < bestAccDist) {
            bestAccDist = distA;
            bestAccId = e.config.id;
          }

          const dxD = e.centroid.x - donX;
          const dyD = e.centroid.y - donY;
          const distD = dxD * dxD + dyD * dyD;
          if (distD < bestDonDist) {
            bestDonDist = distD;
            bestDonId = e.config.id;
          }
        }
        this.pSideElectrodeId = bestAccId;
        this.nSideElectrodeId = bestDonId;
      }
    }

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

  /**
   * True when the scene contains a p-n junction and the p-side conduction
   * electrode sits below the n-side one (mirrors the `isReverseBias` test in
   * the PSU path of `apply`). Used to enable reverse-bias target regulation in
   * the GPU pump. Allocation-free.
   */
  isReverseBiasedDiode(voltages: ArrayLike<number>): boolean {
    const conduction = this.conductionElectrodes;
    if (!this.hasDiode || conduction.length < 2) return false;
    let pElec: DiscoveredElectrode | undefined;
    let nElec: DiscoveredElectrode | undefined;
    for (let k = 0; k < conduction.length; k++) {
      const id = conduction[k].config.id;
      if (id === this.pSideElectrodeId) pElec = conduction[k];
      if (id === this.nSideElectrodeId) nElec = conduction[k];
    }
    for (let k = 0; k < this.electrodes.length && (!pElec || !nElec); k++) {
      const e = this.electrodes[k];
      if (!pElec && e.isPlusSeed) pElec = e;
      if (!nElec && !e.isPlusSeed) nElec = e;
    }
    if (!pElec || !nElec) return false;
    const vP = pElec.config.id < voltages.length ? voltages[pElec.config.id] : 0;
    const vN = nElec.config.id < voltages.length ? voltages[nElec.config.id] : 0;
    return vP < vN;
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
   * Flags lattice nuclei within 2 sites of any electrode as contact-shielded
   * (exempt from the Gaussian core repulsion). Called from
   * `Engine.refreshElectrodes()` so the flags exist before the first
   * `packNuclei` upload, and lazily from `apply()` as a fallback.
   * Classification uses the nucleus' rest site (`siteX`, `siteY`), not its
   * instantaneous thermal position.
   */
  syncContactShielded(engine: Engine): void {
    if (!engine.nuclei) return;
    const dampedRegime = engine.world.dampedWall ?? engine.world.coreRadius > 0.3001;
    if (!dampedRegime) {
      if (engine.nuclei.contactShielded.length >= engine.nuclei.count) {
        engine.nuclei.contactShielded.fill(0, 0, engine.nuclei.count);
      }
      return;
    }
    {
      if (!this.contactShieldedSynced || engine.nuclei.contactShielded.length !== engine.nuclei.count) {
        if (engine.nuclei.contactShielded.length !== engine.nuclei.count) {
          engine.nuclei.contactShielded = new Uint8Array(engine.nuclei.count);
        } else {
          engine.nuclei.contactShielded.fill(0);
        }
        const shielded = engine.nuclei.contactShielded;
        for (let k = 0; k < engine.nuclei.count; k++) {
          const si = Math.floor(engine.nuclei.siteX[k]);
          const sj = Math.floor(engine.nuclei.siteY[k]);
          if (si < 0 || si >= engine.scene.width || sj < 0 || sj >= engine.scene.height) continue;
          const mat = siteMaterial(engine.scene, si, sj);
          if (mat === MaterialCode.Silicon || mat === MaterialCode.Donor || mat === MaterialCode.Acceptor) {
            continue;
          }
          let isNear = false;
          for (let dj = -2; dj <= 2; dj++) {
            const nj = sj + dj;
            if (nj < 0 || nj >= engine.scene.height) continue;
            for (let di = -2; di <= 2; di++) {
              const ni = si + di;
              if (ni < 0 || ni >= engine.scene.width) continue;
              if (this.electrodeIdOfSite[nj * engine.scene.width + ni] > 0) {
                isNear = true;
                break;
              }
            }
            if (isNear) break;
          }
          if (isNear) {
            shielded[k] = 1;
          }
        }
        this.contactShieldedSynced = true;
      }
    }
  }

  apply(engine: Engine, rng: Rng): void {
    this.syncContactShielded(engine);

    if (engine.world.coreRadius <= 0.3001) {
      // Legacy path (coreRadius <= 0.3001) untouched for 100% backward compatibility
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

    // PSU Field-Emission path (engine.world.coreRadius > 0.3001)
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

      let isReverseBias = false;
      let pElec: DiscoveredElectrode | undefined;
      let nElec: DiscoveredElectrode | undefined;
      if (this.hasDiode && conduction.length >= 2) {
        pElec =
          conduction.find((e) => e.config.id === this.pSideElectrodeId) ??
          this.electrodes.find((e) => e.isPlusSeed);
        nElec =
          conduction.find((e) => e.config.id === this.nSideElectrodeId) ??
          this.electrodes.find((e) => !e.isPlusSeed);
        if (pElec && nElec) {
          const vP = engine.grid.electrodeVoltages[pElec.config.id];
          const vN = engine.grid.electrodeVoltages[nElec.config.id];
          if (vP < vN) {
            isReverseBias = true;
          }
        }
      }

      if (isReverseBias) {
        const plusElec = pElec ?? this.electrodes.find((e) => e.isPlusSeed) ?? conduction[0];
        const minusElec = nElec ?? this.electrodes.find((e) => !e.isPlusSeed) ?? conduction[1];
        const vMeas = voltageBetween(
          engine.grid,
          minusElec.centroid.x,
          minusElec.centroid.y,
          plusElec.centroid.x,
          plusElec.centroid.y,
        );
        this.lastVMeas = vMeas;
        const alpha = 0.1;
        if (!this.hasSmoothed) {
          this.smoothedVoltage = vMeas;
          this.hasSmoothed = true;
        } else {
          this.smoothedVoltage = (1 - alpha) * this.smoothedVoltage + alpha * vMeas;
        }
        const effectiveTarget = deltaV;
        const effectiveSmoothed = -this.smoothedVoltage;
        const effectiveVMeas = -vMeas;
        const threshold = Math.min(0.28, 0.5 * effectiveTarget);
        if (effectiveSmoothed >= effectiveTarget - threshold || effectiveVMeas >= effectiveTarget) {
          return;
        }
      }

      const lowId = lowElec.config.id;
      const highId = highElec.config.id;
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

      if (!isReverseBias) {
        const qAccum = 0.5 * ((lowFree - lowElec.sites.length) - (highFree - highElec.sites.length));
        const cEff = Math.max(1.0, (0.5 * (lowElec.sites.length + highElec.sites.length)) / 18);
        const vMeas = qAccum / cEff;
        this.lastVMeas = vMeas;

        const alpha = 0.1;
        if (!this.hasSmoothed) {
          this.smoothedVoltage = vMeas;
          this.hasSmoothed = true;
        } else {
          this.smoothedVoltage = (1 - alpha) * this.smoothedVoltage + alpha * vMeas;
        }
      }

      const cooldown = 8;
      if (engine.stepCount - this.lastTransferStep < cooldown) {
        return;
      }

      if (deltaV <= lowElec.config.workFunction) {
        return;
      }

      if (candidateCount === 0) {
        // Fall back to dormant reservoir electrons if any exist
        for (let i = 0; i < engine.electrons.count; i++) {
          if (engine.electrons.bound[i] === 2) {
            candBuf[candidateCount++] = i;
            break;
          }
        }
      }


      if (candidateCount === 0 && highElec.boundaryEdges && highElec.boundaryEdges.length > 0) {
        // Feature 11: Non-Stalling Contact Replenishment
        // When ContactPlus is depleted of resident and reservoir carriers,
        // draw incoming conduction electrons that have arrived at the attached lead interface,
        // topologically restricted to the contiguous conductor component connected to highElec.
        const width = engine.scene.width;
        const height = engine.scene.height;
        const totalSites = width * height;
        if (this.reachableMask.length !== totalSites) {
          this.reachableMask = new Uint8Array(totalSites);
          this.bfsQueue = new Int32Array(totalSites);
        }
        const reachable = this.reachableMask;
        reachable.fill(0);
        const qTail = markLeadReachable(engine.scene, highElec.boundaryEdges, reachable, 1, this.bfsQueue);

        if (qTail > 0) {
          let minD2 = Infinity;
          let bestIdx = -1;
          for (let i = 0; i < engine.electrons.count; i++) {
            if (engine.electrons.bound[i] === 0) {
              const ex = engine.electrons.x[i];
              const ey = engine.electrons.y[i];
              const si = Math.floor(ex);
              const sj = Math.floor(ey);
              if (si >= 0 && si < width && sj >= 0 && sj < height) {
                if (reachable[sj * width + si] === 1) {
                  for (let b = 0; b < highElec.boundaryEdges.length; b++) {
                    const edge = highElec.boundaryEdges[b];
                    const dx = ex - (edge.i + 0.5);
                    const dy = ey - (edge.j + 0.5);
                    const d2 = dx * dx + dy * dy;
                    if (d2 < minD2 && d2 <= 400) {
                      minD2 = d2;
                      bestIdx = i;
                    }
                  }
                }
              }
            }
          }
          if (bestIdx >= 0) {
            candBuf[candidateCount++] = bestIdx;
          }
        }
      }

      if (candidateCount === 0) {
        return;
      }

      const vGap = Math.max(0, deltaV - this.lastVMeas);
      const maxSmoothRate = vGap > 1.5 ? Math.min(Math.floor(engine.world.pumpRate), 2) : 1;
      const toTransfer = Math.min(maxSmoothRate, candidateCount);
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

        const offsetDist = 0.35;
        const destX = chosenSite.i + 0.5 + offsetDist * nbrDx + (rng.next() - 0.5) * 0.25;
        const destY = chosenSite.j + 0.5 + offsetDist * nbrDy + (rng.next() - 0.5) * 0.25;
        const vDrift = 0.35 * Math.sqrt(Math.max(0.1, deltaV));
        const vx = rng.normal() * sigmaE + vDrift * nbrDx;
        const vy = rng.normal() * sigmaE + vDrift * nbrDy;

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
