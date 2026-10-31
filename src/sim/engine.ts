/**
 * @module src/sim/engine.ts — Orchestrates the deterministic 2D electromagnetic PIC and solid-state lattice simulation step pipeline.
 * @scope Owns `Engine`, `EnergyBreakdown`, stage hooks (`stageHalfB`, `stagePush`, `stageBondEvents`, `stagePump`, `stageDeposit`, `stageAdvanceE`, `stageThermostat`, `finishStep`), and reusable scratch buffers (`fe`, `fn`, `oldXe`, `oldYe`).
 * @anti-scope Must never import DOM, UI, or WebGPU APIs; must never allocate per-particle heap objects inside `step()` or its stage methods; must never incorporate macroscopic lumped circuit equations (`V = I * R`, `V = L * dI/dt`).
 * @invariants
 * - THE engine module SHALL validate `checkStability(world)` during construction and throw `StabilityError` if CFL, plasma frequency, or Debye length criteria are violated.
 * - WHEN `step()` executes, THE engine module SHALL invoke stage methods in the exact sequence: `stageHalfB -> stagePush -> stageBondEvents -> stagePump -> stageDeposit -> stageAdvanceE -> stageHalfB -> stageThermostat -> finishStep`.
 * - WHEN `ribbonTransfer` is enabled, THE engine module SHALL route non-local pump displacements (`dx^2 + dy^2 > 2.25`) through `depositRibbonTransfer`.
 * - WHEN `dampedWall` is enabled, THE engine module SHALL apply boundary magnetic sponge damping, couple free conduction electrons to the Langevin thermostat during `stageThermostat`, zero bilinear-sampled electric field components inside equipotential electrode cells (`ContactPlus` / `ContactMinus`) that face non-conducting neighbor cells (`Vacuum`, `Insulator`, or open `Switch`) so outer insulating-gap fringe fields do not trap carriers against non-conducting pad walls while preserving conducting lead boundary fields, scale wall reflection velocities by `wallRestitution` (defaulting to 0.35 when `dampedWall` is true and 1.0 when false), and enforce work-function boundary confinement so electrons inside a solid material (`mat !== Vacuum`) cannot escape into `Vacuum` cells during `stagePush` and any electron in a `Vacuum` cell adjacent to a material cell is clamped back inside the material boundary with damped outward normal velocity.
 * - WHEN `mirrorBoundaryCore` is enabled with `'full'` lattice scattering, THE engine module SHALL evaluate static core pseudopotentials across `contactShielded` electrode nuclei (eliminating the static core-potential cliff at contact-to-wire interfaces) and periodic image core pseudopotentials on empty vacuum neighbors.
 * - WHEN `dirichletRelaxation` is enabled, THE engine module SHALL execute 4-color 9-point isotropic Mehrstellen SOR Poisson potential relaxation during `stageAdvanceE` and `syncElectrodes`.
 * - WHEN `refreshElectrodes()` executes (including during construction), THE engine module SHALL populate `nuclei.contactShielded` via `pump.syncContactShielded` before returning, so a subsequent `packNuclei` / `WebGPUEngine.create` uploads correct shielding flags.
 * - WHEN `refreshElectrodes(false)` executes, THE engine module SHALL only pin electrode nodes of `grid.phi` to `electrodeVoltages` and SHALL NOT relax interior `phi` or overwrite `phiPrev` (GPU-driven frames where CPU `rho` is stale).
 * - THE engine module SHALL early-skip core force evaluations when electron-nucleus distance-squared satisfies `distSq <= 1e-24` to avoid zero-force singularities while preserving symplectic energy conservation.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 * @see ../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 * @see ../../docs/adr/0018-explicit-solver-regime-configuration.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import {
  type WorldSettings,
  DEFAULT_WORLD,
  DEFAULT_RELAX_COUPLING,
  resolveWorldSettings,
  checkStability,
  StabilityError,
  type StabilityReport,
} from './world.js';
import {
  type Scene,
  type ElectrodeConfig,
  MaterialCode,
  MATERIALS,
  isBonded,
  siteMaterial,
  effectiveOffset,
} from './scene.js';
import { FieldGrid } from './field.js';
import { type Electrons, type Nuclei, ElectronBoundState } from './particles.js';
import {
  type BondTopology,
  populate,
  slotAnchor,
} from './bonds.js';
import {
  bondForces,
  applyFreeing,
  applyCapture,
  applyHopping,
} from './bondDynamics.js';
import {
  borisPush,
  coreInteraction,
  crossMaterialBoundary,
  clampElectronSpeed,
  MAX_FREE_ELECTRON_SPEED,
  fermiDegeneracyForce,
} from './forces.js';
import {
  depositCharge,
  depositCurrent,
  depositSegment,
  depositRibbonTransfer,
} from './deposit.js';
import { solvePoissonInit, relaxDirichletPhi } from './poisson.js';
import { Rng } from './rng.js';
import { applyLangevinThermostat } from './thermostat.js';
import {
  syncElectrodesFromSourceVoltage,
  type DiscoveredElectrode,
} from './psu.js';

export interface EnergyBreakdown {
  kineticElectrons: number;
  kineticNuclei: number;
  nucleusSprings: number;
  bondPotential: number;
  corePotential: number;
  field: number;
  total: number;
}

import { CrossingCounter } from './diagnostics.js';
import { ElectronPump, type PumpState } from './pump.js';

export { CrossingCounter, ElectronPump, type PumpState };

export class Engine {
  readonly grid: FieldGrid;
  readonly electrons: Electrons;
  readonly nuclei: Nuclei;
  readonly bonds: BondTopology;
  world: WorldSettings;
  readonly scene: Scene;
  readonly rng: Rng;
  readonly stability: StabilityReport;

  time: number = 0;
  stepCount: number = 0;

  readonly pump: ElectronPump;
  readonly crossingCounters: CrossingCounter[] = [];

  private lastGateVoltage: number = 0;
  get electrodeConfigs(): ElectrodeConfig[] {
    return this.scene.electrodes ?? [];
  }

  private externalEx: number = 0;
  private externalEy: number = 0;

  private readonly siteToNucleus: Int32Array;
  private readonly freeThermoRng: Rng;

  private fe: Float64Array;
  private fn: Float64Array;
  private oldXe: Float64Array;
  private oldYe: Float64Array;
  private oldXn: Float64Array;
  private oldYn: Float64Array;

  private readonly sampleEOut = { x: 0, y: 0 };
  private readonly tempV = { x: 0, y: 0 };
  private readonly tempP = { x: 0, y: 0, vx: 0, vy: 0 };
  private readonly tempFe = { x: 0, y: 0 };
  private readonly tempFn = { x: 0, y: 0 };

  constructor(scene: Scene, world?: Partial<WorldSettings>) {
    this.world = resolveWorldSettings(world);
    this.scene = scene;
    this.rng = new Rng(scene.seed);
    this.freeThermoRng = new Rng((scene.seed ^ 0x85ebca6b) >>> 0);

    // Max free-capable electrons per site across the scene
    let maxDensity = 0;
    const totalSites = scene.width * scene.height;
    for (let idx = 0; idx < totalSites; idx++) {
      const m = scene.materials[idx] as MaterialCode;
      const mat = MATERIALS[m];
      if (mat) {
        const freeCapable = isBonded(m)
          ? (this.world.junctionBarriers ? (m === MaterialCode.Donor ? 1 : 0) : Math.max(0, mat.valence - 4))
          : mat.valence;
        if (freeCapable > maxDensity) {
          maxDensity = freeCapable;
        }
      }
    }

    const stability = checkStability(this.world, maxDensity);
    this.stability = stability;
    if (!stability.ok) {
      throw new StabilityError(stability);
    }

    this.grid = new FieldGrid(
      scene.width,
      scene.height,
      this.world,
      scene.fieldBoundary,
    );

    const pop = populate(scene, this.world, this.rng);
    this.nuclei = pop.nuclei;
    this.electrons = pop.electrons;
    this.bonds = pop.bonds;

    this.siteToNucleus = new Int32Array(totalSites).fill(-1);
    for (let k = 0; k < this.nuclei.count; k++) {
      this.siteToNucleus[this.nuclei.site[k]] = k;
    }

    const eCap = Math.max(16, this.electrons.x.length);
    const nCap = Math.max(16, this.nuclei.x.length);
    this.fe = new Float64Array(eCap * 2);
    this.fn = new Float64Array(nCap * 2);
    this.oldXe = new Float64Array(eCap);
    this.oldYe = new Float64Array(eCap);
    this.oldXn = new Float64Array(nCap);
    this.oldYn = new Float64Array(nCap);

    // Initial charge deposition and Poisson solve
    this.grid.rho.fill(0);
    for (let k = 0; k < this.nuclei.count; k++) {
      depositCharge(
        this.grid,
        this.nuclei.x[k],
        this.nuclei.y[k],
        this.nuclei.charge[k],
      );
    }
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) continue;
      depositCharge(this.grid, this.electrons.x[i], this.electrons.y[i], -1);
    }
    solvePoissonInit(this.grid);

    this.pump = new ElectronPump(scene);
    this.syncElectrodes();
  }

  syncWorldParams(w: WorldSettings): void {
    this.world = resolveWorldSettings({ ...this.world, ...w });
    this.grid.c = this.world.c;
  }

  setElectronOldPos(idx: number, x: number, y: number): void {
    if (idx >= 0 && idx < this.oldXe.length) {
      this.oldXe[idx] = x;
      this.oldYe[idx] = y;
    }
  }

  addCrossingCounter(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): CrossingCounter {
    const counter = new CrossingCounter(x0, y0, x1, y1);
    this.crossingCounters.push(counter);
    return counter;
  }

  private ensureBuffers(): void {
    if (this.electrons.x.length > this.oldXe.length) {
      const newCap = this.electrons.x.length;
      this.oldXe = new Float64Array(newCap);
      this.oldYe = new Float64Array(newCap);
      this.fe = new Float64Array(newCap * 2);
    }
    if (this.nuclei.x.length > this.oldXn.length) {
      const newCap = this.nuclei.x.length;
      this.oldXn = new Float64Array(newCap);
      this.oldYn = new Float64Array(newCap);
      this.fn = new Float64Array(newCap * 2);
    }
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stageHalfB(): void {
    const dampedWall = !!this.world.dampedWall;
    this.grid.advanceB(this.world.dt * 0.5, dampedWall);
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stagePush(): void {
    const dt = this.world.dt;
    const dampedWall = !!this.world.dampedWall;

    this.ensureBuffers();

    // 2. Field gather + forces + push
    this.fe.fill(0);
    this.fn.fill(0);

    // Bond forces
    bondForces(this.bonds, this.electrons, this.nuclei, this.fe, this.fn);

    // Core repulsion forces
    if (this.world.coreRepulsion > 0 && this.world.coreRadius > 0) {
      const mirrorBoundaryCore =
        !!this.world.mirrorBoundaryCore && this.world.latticeScattering === 'full';
      const invSigma2 = 1 / (this.world.coreRadius * this.world.coreRadius);
      const forceFactor = 2 * this.world.coreRepulsion * invSigma2;
      for (let i = 0; i < this.electrons.count; i++) {
        if (this.electrons.bound[i] !== ElectronBoundState.Free) continue;
        const ex = this.electrons.x[i];
        const ey = this.electrons.y[i];
        const siteI = Math.floor(ex);
        const siteJ = Math.floor(ey);
        const startI = Math.max(0, siteI - 1);
        const endI = Math.min(this.scene.width - 1, siteI + 1);
        const startJ = Math.max(0, siteJ - 1);
        const endJ = Math.min(this.scene.height - 1, siteJ + 1);

        for (let sj = startJ; sj <= endJ; sj++) {
          const rowOffset = sj * this.scene.width;
          for (let si = startI; si <= endI; si++) {
            const k = this.siteToNucleus[rowOffset + si];
            if (k >= 0) {
              const dx = ex - this.nuclei.x[k];
              const dy = ey - this.nuclei.y[k];
              const distSq = dx * dx + dy * dy;
              if (distSq <= 1e-24) continue;
              if (
                mirrorBoundaryCore &&
                this.nuclei.contactShielded &&
                this.nuclei.contactShielded[k]
              ) {
                const coef = forceFactor * Math.exp(-distSq * invSigma2);
                this.fe[2 * i] += coef * dx;
                this.fe[2 * i + 1] += coef * dy;
                continue;
              }
              coreInteraction(
                ex,
                ey,
                this.nuclei,
                k,
                this.world,
                this.tempFe,
                this.tempFn,
              );
              this.fe[2 * i] += this.tempFe.x;
              this.fe[2 * i + 1] += this.tempFe.y;
              this.fn[2 * k] += this.tempFn.x;
              this.fn[2 * k + 1] += this.tempFn.y;
            } else if (mirrorBoundaryCore) {
              // Periodic image core on empty vacuum neighbor keeps the lattice
              // pseudopotential flat up to the wire wall in 'full' mode so
              // outermost nuclei do not accelerate electrons outward into walls.
              const dx = ex - (si + 0.5);
              const dy = ey - (sj + 0.5);
              const distSq = dx * dx + dy * dy;
              if (distSq > 1e-24) {
                const coef = forceFactor * Math.exp(-distSq * invSigma2);
                this.fe[2 * i] += coef * dx;
                this.fe[2 * i + 1] += coef * dy;
              }
            }
          }
        }
      }
    }

    // Fermi degeneracy pressure force
    const kDeg = this.world.fermiPressure ?? 0;
    if (kDeg > 0) {
      for (let i = 0; i < this.electrons.count; i++) {
        if (this.electrons.bound[i] !== ElectronBoundState.Free) continue;
        fermiDegeneracyForce(
          this.electrons.x[i],
          this.electrons.y[i],
          this.grid,
          kDeg,
          this.tempFe,
        );
        this.fe[2 * i] += this.tempFe.x;
        this.fe[2 * i + 1] += this.tempFe.y;
      }
    }

    // Boris push for electrons
    const qm = -1 / this.world.electronMass;
    const extEx = this.externalEx;
    const extEy = this.externalEy;

    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) {
        this.oldXe[i] = this.electrons.x[i];
        this.oldYe[i] = this.electrons.y[i];
        this.electrons.vx[i] = 0;
        this.electrons.vy[i] = 0;
        continue;
      }
      const ex = this.electrons.x[i];
      const ey = this.electrons.y[i];
      this.oldXe[i] = ex;
      this.oldYe[i] = ey;

      this.grid.sampleE(ex, ey, this.sampleEOut);
      if (dampedWall && this.electrons.bound[i] === ElectronBoundState.Free) {
        const si = Math.floor(ex);
        const sj = Math.floor(ey);
        const eMat = siteMaterial(this.scene, si, sj);
        if (eMat === MaterialCode.ContactPlus || eMat === MaterialCode.ContactMinus) {
          const switchOpen = this.scene.switchOpen;
          const localRho = this.grid.sampleRho(ex, ey);
          if (ex > si + 0.5) {
            const mR = si + 1 < this.scene.width ? siteMaterial(this.scene, si + 1, sj) : MaterialCode.Vacuum;
            const isCondR =
              mR === MaterialCode.Metal ||
              mR === MaterialCode.ContactPlus ||
              mR === MaterialCode.ContactMinus ||
              mR === MaterialCode.Silicon ||
              mR === MaterialCode.Donor ||
              mR === MaterialCode.Acceptor ||
              (mR === MaterialCode.Switch && !switchOpen);
            if (!isCondR) {
              this.sampleEOut.x = 0;
            } else if (mR !== eMat && this.scene.source.on && (this.world.fermiPressure ?? 0) > 0 && localRho > 0.35) {
              if (this.sampleEOut.x < 0) this.sampleEOut.x = 0;
              this.sampleEOut.x += Math.min(1.5, 2.0 * localRho);
            }
          } else if (ex < si + 0.5) {
            const mL = si - 1 >= 0 ? siteMaterial(this.scene, si - 1, sj) : MaterialCode.Vacuum;
            const isCondL =
              mL === MaterialCode.Metal ||
              mL === MaterialCode.ContactPlus ||
              mL === MaterialCode.ContactMinus ||
              mL === MaterialCode.Silicon ||
              mL === MaterialCode.Donor ||
              mL === MaterialCode.Acceptor ||
              (mL === MaterialCode.Switch && !switchOpen);
            if (!isCondL) {
              this.sampleEOut.x = 0;
            } else if (mL !== eMat && this.scene.source.on && (this.world.fermiPressure ?? 0) > 0 && localRho > 0.35) {
              if (this.sampleEOut.x > 0) this.sampleEOut.x = 0;
              this.sampleEOut.x -= Math.min(1.5, 2.0 * localRho);
            }
          }
          if (ey > sj + 0.5) {
            const mU = sj + 1 < this.scene.height ? siteMaterial(this.scene, si, sj + 1) : MaterialCode.Vacuum;
            const isCondU =
              mU === MaterialCode.Metal ||
              mU === MaterialCode.ContactPlus ||
              mU === MaterialCode.ContactMinus ||
              mU === MaterialCode.Silicon ||
              mU === MaterialCode.Donor ||
              mU === MaterialCode.Acceptor ||
              (mU === MaterialCode.Switch && !switchOpen);
            if (!isCondU) {
              this.sampleEOut.y = 0;
            } else if (mU !== eMat && this.scene.source.on && (this.world.fermiPressure ?? 0) > 0 && localRho > 0.35) {
              if (this.sampleEOut.y < 0) this.sampleEOut.y = 0;
              this.sampleEOut.y += Math.min(1.5, 2.0 * localRho);
            }
          } else if (ey < sj + 0.5) {
            const mD = sj - 1 >= 0 ? siteMaterial(this.scene, si, sj - 1) : MaterialCode.Vacuum;
            const isCondD =
              mD === MaterialCode.Metal ||
              mD === MaterialCode.ContactPlus ||
              mD === MaterialCode.ContactMinus ||
              mD === MaterialCode.Silicon ||
              mD === MaterialCode.Donor ||
              mD === MaterialCode.Acceptor ||
              (mD === MaterialCode.Switch && !switchOpen);
            if (!isCondD) {
              this.sampleEOut.y = 0;
            } else if (mD !== eMat && this.scene.source.on && (this.world.fermiPressure ?? 0) > 0 && localRho > 0.35) {
              if (this.sampleEOut.y > 0) this.sampleEOut.y = 0;
              this.sampleEOut.y -= Math.min(1.5, 2.0 * localRho);
            }
          }
        }
      }
      const bz = this.grid.sampleB(ex, ey);

      // E_eff = E + F_other / q (with q = -1, F_other / q = -F_other)
      const EeffX = this.sampleEOut.x + extEx - this.fe[2 * i];
      const EeffY = this.sampleEOut.y + extEy - this.fe[2 * i + 1];

      this.tempV.x = this.electrons.vx[i];
      this.tempV.y = this.electrons.vy[i];
      borisPush(this.tempV, EeffX, EeffY, bz, qm, dt);

      if (this.electrons.bound[i] === ElectronBoundState.Free) {
        clampElectronSpeed(this.tempV, MAX_FREE_ELECTRON_SPEED);
      }

      this.electrons.vx[i] = this.tempV.x;
      this.electrons.vy[i] = this.tempV.y;
      this.electrons.x[i] += this.tempV.x * dt;
      this.electrons.y[i] += this.tempV.y * dt;
    }

    // Leapfrog push for nuclei: F = qE - K(R - site) + reactions
    const kSpring = this.world.nucleusSpring;
    for (let k = 0; k < this.nuclei.count; k++) {
      this.oldXn[k] = this.nuclei.x[k];
      this.oldYn[k] = this.nuclei.y[k];

      const q = this.nuclei.charge[k];
      const M = this.nuclei.mass[k];

      this.grid.sampleE(this.nuclei.x[k], this.nuclei.y[k], this.sampleEOut);
      const Ex = this.sampleEOut.x + extEx;
      const Ey = this.sampleEOut.y + extEy;

      const fSpringX = -kSpring * (this.nuclei.x[k] - this.nuclei.siteX[k]);
      const fSpringY = -kSpring * (this.nuclei.y[k] - this.nuclei.siteY[k]);

      const Fx = q * Ex + fSpringX + this.fn[2 * k];
      const Fy = q * Ey + fSpringY + this.fn[2 * k + 1];

      this.nuclei.vx[k] += (Fx / M) * dt;
      this.nuclei.vy[k] += (Fy / M) * dt;
      this.nuclei.x[k] += this.nuclei.vx[k] * dt;
      this.nuclei.y[k] += this.nuclei.vy[k] * dt;
    }

    // 3. crossMaterialBoundary for free electrons + domain boundary reflection for bound electrons
    const sceneW = this.scene.width;
    const sceneH = this.scene.height;
    const restitution =
      this.world.wallRestitution ?? (this.world.dampedWall ? 0.35 : 1.0);
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) continue;
      if (this.electrons.bound[i] === ElectronBoundState.Free) {
        const preVx = this.electrons.vx[i];
        const preVy = this.electrons.vy[i];
        this.tempP.x = this.electrons.x[i];
        this.tempP.y = this.electrons.y[i];
        this.tempP.vx = preVx;
        this.tempP.vy = preVy;

        crossMaterialBoundary(
          this.scene,
          this.oldXe[i],
          this.oldYe[i],
          this.tempP,
          this.world.electronMass,
          !!this.world.junctionBarriers,
        );

        if (restitution !== 1.0) {
          if (this.tempP.vx * preVx < 0) {
            this.tempP.vx *= restitution;
          }
          if (this.tempP.vy * preVy < 0) {
            this.tempP.vy *= restitution;
          }
        }

        this.electrons.x[i] = this.tempP.x;
        this.electrons.y[i] = this.tempP.y;
        this.electrons.vx[i] = this.tempP.vx;
        this.electrons.vy[i] = this.tempP.vy;
      } else {
        let x = this.electrons.x[i];
        let y = this.electrons.y[i];
        let vx = this.electrons.vx[i];
        let vy = this.electrons.vy[i];
        if (x < 0) {
          x = Math.min(sceneW - 1e-9, Math.abs(x));
          vx = Math.abs(vx);
        } else if (x >= sceneW) {
          x = Math.max(0, 2 * sceneW - x - 1e-9);
          vx = -Math.abs(vx);
        }
        if (y < 0) {
          y = Math.min(sceneH - 1e-9, Math.abs(y));
          vy = Math.abs(vy);
        } else if (y >= sceneH) {
          y = Math.max(0, 2 * sceneH - y - 1e-9);
          vy = -Math.abs(vy);
        }
        this.electrons.x[i] = x;
        this.electrons.y[i] = y;
        this.electrons.vx[i] = vx;
        this.electrons.vy[i] = vy;
      }

      if (this.world.dampedWall) {
        this.confineElectronToMaterial(i, restitution);
      }
    }

    if (this.crossingCounters.length > 0) {
      for (let c = 0; c < this.crossingCounters.length; c++) {
        const counter = this.crossingCounters[c];
        for (let i = 0; i < this.electrons.count; i++) {
          if (
            this.electrons.bound[i] === ElectronBoundState.Free ||
            (dampedWall && this.electrons.bound[i] === ElectronBoundState.Bound)
          ) {
            counter.record(
              this.oldXe[i],
              this.oldYe[i],
              this.electrons.x[i],
              this.electrons.y[i],
            );
          }
        }
      }
    }
  }

  private confineElectronToMaterial(i: number, restitution: number): void {
    let x = this.electrons.x[i];
    let y = this.electrons.y[i];
    const iCur = Math.floor(x);
    const jCur = Math.floor(y);
    if (siteMaterial(this.scene, iCur, jCur) !== MaterialCode.Vacuum) {
      return;
    }

    const EDGE_EPS = 1e-3;
    let vx = this.electrons.vx[i];
    let vy = this.electrons.vy[i];
    const iOld = Math.floor(this.oldXe[i]);
    const jOld = Math.floor(this.oldYe[i]);

    if (siteMaterial(this.scene, iOld, jOld) !== MaterialCode.Vacuum) {
      const mX = siteMaterial(this.scene, iCur, jOld);
      const mY = siteMaterial(this.scene, iOld, jCur);
      const clampX =
        iCur !== iOld && (mX === MaterialCode.Vacuum || jCur === jOld);
      const clampY =
        jCur !== jOld && (mY === MaterialCode.Vacuum || iCur === iOld);
      if (clampX || (!clampY && iCur !== iOld)) {
        x = iCur > iOld ? iOld + 1 - EDGE_EPS : iOld + EDGE_EPS;
        vx = (iCur > iOld ? -Math.abs(vx) : Math.abs(vx)) * restitution;
      }
      if (clampY || (!clampX && jCur !== jOld)) {
        y = jCur > jOld ? jOld + 1 - EDGE_EPS : jOld + EDGE_EPS;
        vy = (jCur > jOld ? -Math.abs(vy) : Math.abs(vy)) * restitution;
      }
      if (
        siteMaterial(this.scene, Math.floor(x), Math.floor(y)) ===
        MaterialCode.Vacuum
      ) {
        x = Math.min(Math.max(x, iOld + EDGE_EPS), iOld + 1 - EDGE_EPS);
        y = Math.min(Math.max(y, jOld + EDGE_EPS), jOld + 1 - EDGE_EPS);
      }
    } else {
      let bestDist = Infinity;
      let bestX = x;
      let bestY = y;
      let bestDi = 0;
      let bestDj = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const ni = iCur + di;
          const nj = jCur + dj;
          if (siteMaterial(this.scene, ni, nj) !== MaterialCode.Vacuum) {
            const cx = Math.min(Math.max(x, ni + EDGE_EPS), ni + 1 - EDGE_EPS);
            const cy = Math.min(Math.max(y, nj + EDGE_EPS), nj + 1 - EDGE_EPS);
            const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
            if (d2 < bestDist) {
              bestDist = d2;
              bestX = cx;
              bestY = cy;
              bestDi = di;
              bestDj = dj;
            }
          }
        }
      }
      if (bestDist < Infinity) {
        x = bestX;
        y = bestY;
        if (bestDi !== 0 && vx * bestDi < 0) vx = -vx * restitution;
        if (bestDj !== 0 && vy * bestDj < 0) vy = -vy * restitution;
      }
    }

    this.electrons.x[i] = x;
    this.electrons.y[i] = y;
    this.electrons.vx[i] = vx;
    this.electrons.vy[i] = vy;
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stageBondEvents(): void {
    applyFreeing(this.bonds, this.electrons, this.nuclei, this.scene, this.world, this.grid);
    applyCapture(this.scene, this.bonds, this.electrons, this.nuclei, this.world, this.grid);
    applyHopping(this.bonds, this.electrons, this.nuclei, this.world, this.grid, this.scene);
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stagePump(): void {
    if (this.pump) {
      this.pump.apply(this, this.rng);
    }
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stageDeposit(): void {
    const dt = this.world.dt;
    this.grid.clearSources();
    const maxStep = 0.49 * this.grid.dx;
    const ribbonTransfer = !!this.world.ribbonTransfer;
    const hasContacts =
      this.pump &&
      this.pump.minusSites.length > 0 &&
      this.pump.plusSites.length > 0;
    const contactYc = hasContacts
      ? 0.5 * (this.pump.minusCentroid.y + this.pump.plusCentroid.y)
      : 0;

    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) continue;
      const x0 = this.oldXe[i];
      const y0 = this.oldYe[i];
      const x1 = this.electrons.x[i];
      const y1 = this.electrons.y[i];
      const dxMove = x1 - x0;
      const dyMove = y1 - y0;
      if (ribbonTransfer && dxMove * dxMove + dyMove * dyMove > 2.25) {
        const yc = hasContacts ? contactYc : 0.5 * (y0 + y1);
        depositRibbonTransfer(
          this.grid,
          x0,
          y0,
          x1,
          y1,
          -1,
          dt,
          yc,
          this.scene.height,
        );
      } else if (Math.abs(dxMove) >= maxStep || Math.abs(dyMove) >= maxStep) {
        depositSegment(this.grid, x0, y0, x1, y1, -1, dt);
      } else {
        depositCurrent(this.grid, x0, y0, x1, y1, -1, dt);
      }
    }

    for (let k = 0; k < this.nuclei.count; k++) {
      const q = this.nuclei.charge[k];
      if (q === 0) continue;
      const x0 = this.oldXn[k];
      const y0 = this.oldYn[k];
      const x1 = this.nuclei.x[k];
      const y1 = this.nuclei.y[k];
      if (Math.abs(x1 - x0) >= maxStep || Math.abs(y1 - y0) >= maxStep) {
        depositSegment(this.grid, x0, y0, x1, y1, q, dt);
      } else {
        depositCurrent(this.grid, x0, y0, x1, y1, q, dt);
      }
    }

    // Update rho to match updated particle positions
    this.grid.rho.fill(0);
    for (let k = 0; k < this.nuclei.count; k++) {
      depositCharge(
        this.grid,
        this.nuclei.x[k],
        this.nuclei.y[k],
        this.nuclei.charge[k],
      );
    }
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) continue;
      depositCharge(this.grid, this.electrons.x[i], this.electrons.y[i], -1);
    }
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stageAdvanceE(): void {
    const dampedWall = !!this.world.dampedWall;
    this.grid.advanceE(this.world.dt, dampedWall);
    if (this.world.dirichletRelaxation) {
      const sweeps = Math.max(6, Math.round((6 * Math.max(this.scene.width, this.scene.height)) / 70));
      relaxDirichletPhi(this.grid, sweeps, true, this.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);
    }
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  stageThermostat(): void {
    applyLangevinThermostat(
      this.nuclei,
      this.world.surroundingsTemperature,
      this.world.heatExchangeRate,
      this.world.dt,
      this.rng,
      this.electrons,
      this.world.electronMass,
      !!this.world.dampedWall,
      this.freeThermoRng,
      this.bonds.spotStiffness,
    );
  }

  /** Stage hook; called in this order by step(). Public for GPU parity tests. */
  finishStep(): void {
    this.time += this.world.dt;
    this.stepCount++;
  }

  /**
   * Executes one full simulation time step in strict order:
   * 1. advanceB(dt/2)
   * 2. Gather fields, forces, Boris-push electrons, leapfrog nuclei, update positions
   * 3. crossMaterialBoundary for free electrons + notify crossing counters
   * 4. Bond events: freeing, capture, hopping
   * 5. Pump (hook for Task 9)
   * 6. Clear sources, deposit current (old -> new)
   * 7. advanceE(dt)
   * 8. advanceB(dt/2)
   * 9. Langevin thermostat on nuclei
   */
  step(): void {
    this.stageHalfB();
    this.stagePush();
    this.stageBondEvents();
    this.stagePump();
    this.stageDeposit();
    this.stageAdvanceE();
    this.stageHalfB();
    this.stageThermostat();
    this.finishStep();
  }

  run(n: number): void {
    for (let i = 0; i < n; i++) {
      this.step();
    }
  }

  warmup(steps: number, rate?: number): void {
    const savedRate = this.world.heatExchangeRate;
    const savedSourceOn = this.scene.source.on;
    this.world.heatExchangeRate = rate ?? 0.05;
    this.scene.source.on = false;
    try {
      this.run(steps);
    } finally {
      this.world.heatExchangeRate = savedRate;
      this.scene.source.on = savedSourceOn;
    }
  }

  setSurroundingsTemperature(T: number): void {
    this.world.surroundingsTemperature = T;
  }

  setSource(voltage: number, on: boolean): void {
    this.scene.source.voltage = voltage;
    this.scene.source.on = on;
    this.syncElectrodes();
  }

  get electrodes(): DiscoveredElectrode[] {
    return this.pump.electrodes;
  }

  hasInsulatedGate(): boolean {
    return this.electrodes.some((e) => e.isInsulatedGate);
  }

  getGateVoltage(): number {
    const gate = this.electrodes.find((e) => e.isInsulatedGate);
    if (gate) {
      return gate.config.dcVoltage;
    }
    return this.lastGateVoltage;
  }

  setGateVoltage(volts: number): void {
    this.lastGateVoltage = volts;
    if (!this.scene.electrodes) {
      this.scene.electrodes = this.pump.electrodes.map((e) => e.config);
    }
    for (const e of this.electrodes) {
      if (e.isInsulatedGate) {
        e.config.dcVoltage = volts;
        e.config.mode = 'dc';
        const scCfg = this.scene.electrodes.find((c) => c.id === e.config.id);
        if (scCfg) {
          scCfg.dcVoltage = volts;
          scCfg.mode = 'dc';
        } else {
          this.scene.electrodes.push({ ...e.config });
        }
      }
    }
    this.syncElectrodes();
  }

  syncElectrodes(): void {
    syncElectrodesFromSourceVoltage(this.scene);
    this.refreshElectrodes();
  }

  /**
   * Re-derives electrode topology, per-electrode voltages and contact
   * shielding from the scene.
   *
   * @param relaxInterior When `true` (default, cold start / topology edits),
   *   runs the 40-sweep Dirichlet relaxation and snapshots `phiPrev = phi`.
   *   When `false` (GPU-driven frames), only the electrode nodes of
   *   `grid.phi` are pinned to their new voltages so they can be uploaded as
   *   GPU pin targets without a full-grid CPU solve against a stale `rho`.
   */
  refreshElectrodes(relaxInterior = true): void {
    this.pump.syncFromScene(this.scene);
    if (!this.scene.electrodes) {
      this.scene.electrodes = this.pump.electrodes.map((e) => e.config);
    }

    const hasConductionElectrodes = this.pump.electrodes.some((e) => !e.isInsulatedGate);
    if (hasConductionElectrodes) {
      for (const e of this.pump.electrodes) {
        if (e.isInsulatedGate) {
          e.config.dcVoltage = this.lastGateVoltage;
          e.config.mode = 'dc';
          const cfg = this.scene.electrodes.find((c) => c.id === e.config.id);
          if (cfg) {
            cfg.dcVoltage = this.lastGateVoltage;
            cfg.mode = 'dc';
          }
        }
      }
    }

    // Compute maxAbsV across all electrodes (including insulated gate!)
    let maxAbsV = Math.abs(this.scene.source.voltage);
    for (const e of this.pump.electrodes) {
      const v = Math.abs(e.config.dcVoltage);
      if (v > maxAbsV) maxAbsV = v;
      if (e.config.mode === 'ac' && e.config.acAmplitude > maxAbsV) {
        maxAbsV = e.config.acAmplitude;
      }
    }

    this.grid.sourceOn = this.scene.source.on && maxAbsV > 0;

    const voltages = this.pump.computeVoltages(this.time, this.grid.sourceOn);
    this.grid.setElectrodes(this.pump.electrodeIdOfSite, voltages);
    this.grid.setConductingSites(this.scene.materials, this.scene.switchOpen);
    // Populate contact shielding before any packNuclei / WebGPUEngine.create.
    this.pump.syncContactShielded(this);

    if (!relaxInterior) {
      const g = this.grid;
      const ids = g.nodeElectrodeId;
      const ev = g.electrodeVoltages;
      const phi = g.phi;
      for (let idx = 0; idx < ids.length; idx++) {
        const eId = ids[idx];
        if (eId > 0) phi[idx] = ev[eId];
      }
      return;
    }

    if (this.world.dirichletRelaxation) {
      const sweeps = Math.max(40, Math.round((40 * Math.max(this.scene.width, this.scene.height)) / 70));
      relaxDirichletPhi(this.grid, sweeps, true, this.world.relaxCoupling ?? DEFAULT_RELAX_COUPLING);
      this.grid.phiPrev.set(this.grid.phi);
    }
  }

  setSwitchOpen(open: boolean): void {
    this.scene.switchOpen = open;
    this.syncElectrodes();
  }

  setExternalField(ex: number, ey: number): void {
    this.externalEx = ex;
    this.externalEy = ey;
  }

  energy(): EnergyBreakdown {
    // 1. Kinetic energy of electrons
    let kineticElectrons = 0;
    const me = this.world.electronMass;
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] === ElectronBoundState.Inactive) continue;
      const vx = this.electrons.vx[i];
      const vy = this.electrons.vy[i];
      kineticElectrons += 0.5 * me * (vx * vx + vy * vy);
    }

    // 2. Kinetic energy of nuclei
    let kineticNuclei = 0;
    for (let k = 0; k < this.nuclei.count; k++) {
      const M = this.nuclei.mass[k];
      const vx = this.nuclei.vx[k];
      const vy = this.nuclei.vy[k];
      kineticNuclei += 0.5 * M * (vx * vx + vy * vy);
    }

    // 3. Nucleus restoring springs
    let nucleusSprings = 0;
    const K = this.world.nucleusSpring;
    for (let k = 0; k < this.nuclei.count; k++) {
      const dx = this.nuclei.x[k] - this.nuclei.siteX[k];
      const dy = this.nuclei.y[k] - this.nuclei.siteY[k];
      nucleusSprings += 0.5 * K * (dx * dx + dy * dy);
    }

    // 4. Bond potential
    let bondPotential = 0;
    const anc = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] !== ElectronBoundState.Bound) continue;
      const slot = this.electrons.slot[i];
      if (slot < 0) continue;
      const spot = Math.floor(slot / 2);
      const kSpot = this.bonds.spotStiffness[spot];
      const Ef = this.bonds.spotFreeingEnergy[spot];

      slotAnchor(this.bonds, this.nuclei, slot, anc);
      const dx = this.electrons.x[i] - anc.x;
      const dy = this.electrons.y[i] - anc.y;
      const springU = 0.5 * kSpot * (dx * dx + dy * dy);
      bondPotential += Math.min(springU, Ef);
    }

    // 5. Core potential
    let corePotential = 0;
    if (this.world.coreRepulsion > 0 && this.world.coreRadius > 0) {
      const mirrorBoundaryCore =
        !!this.world.mirrorBoundaryCore && this.world.latticeScattering === 'full';
      const invSigma2 = 1 / (this.world.coreRadius * this.world.coreRadius);
      const U0 = this.world.coreRepulsion;
      const dummyFe = { x: 0, y: 0 };
      for (let i = 0; i < this.electrons.count; i++) {
        if (this.electrons.bound[i] !== ElectronBoundState.Free) continue;
        const ex = this.electrons.x[i];
        const ey = this.electrons.y[i];
        const siteI = Math.floor(ex);
        const siteJ = Math.floor(ey);
        const startI = Math.max(0, siteI - 1);
        const endI = Math.min(this.scene.width - 1, siteI + 1);
        const startJ = Math.max(0, siteJ - 1);
        const endJ = Math.min(this.scene.height - 1, siteJ + 1);

        for (let sj = startJ; sj <= endJ; sj++) {
          const rowOffset = sj * this.scene.width;
          for (let si = startI; si <= endI; si++) {
            const k = this.siteToNucleus[rowOffset + si];
            if (k >= 0) {
              const isShielded =
                !!(this.nuclei.contactShielded && this.nuclei.contactShielded[k]);
              const dx = ex - this.nuclei.x[k];
              const dy = ey - this.nuclei.y[k];
              const distSq = dx * dx + dy * dy;
              if (distSq <= 1e-24) {
                if (!isShielded || mirrorBoundaryCore) {
                  corePotential += (this.world.latticeScattering === 'displacementOnly' ? 0 : U0);
                }
                continue;
              }
              if (isShielded && mirrorBoundaryCore) {
                corePotential += U0 * Math.exp(-distSq * invSigma2);
                continue;
              }
              corePotential += coreInteraction(
                ex,
                ey,
                this.nuclei,
                k,
                this.world,
                dummyFe,
              );
            }
          }
        }
      }
    }

    // 6. Field energy
    const field = this.grid.energy();

    // 7. Total energy
    const total =
      kineticElectrons +
      kineticNuclei +
      nucleusSprings +
      bondPotential +
      corePotential +
      field;

    return {
      kineticElectrons,
      kineticNuclei,
      nucleusSprings,
      bondPotential,
      corePotential,
      field,
      total,
    };
  }

  totalCharge(): number {
    let q = 0;
    for (let i = 0; i < this.nuclei.count; i++) {
      q += this.nuclei.charge[i];
    }
    let activeElectrons = 0;
    for (let i = 0; i < this.electrons.count; i++) {
      if (this.electrons.bound[i] !== ElectronBoundState.Inactive) {
        activeElectrons++;
      }
    }
    return q - activeElectrons;
  }

  stateHash(): string {
    let hash = 0x811c9dc5;
    const arrays = [
      this.electrons.x,
      this.electrons.y,
      this.electrons.vx,
      this.electrons.vy,
      this.nuclei.x,
      this.nuclei.y,
      this.nuclei.vx,
      this.nuclei.vy,
    ];
    const counts = [
      this.electrons.count,
      this.electrons.count,
      this.electrons.count,
      this.electrons.count,
      this.nuclei.count,
      this.nuclei.count,
      this.nuclei.count,
      this.nuclei.count,
    ];

    for (let a = 0; a < arrays.length; a++) {
      const arr = arrays[a];
      const count = counts[a];
      const byteLength = count * 8;
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, byteLength);
      for (let i = 0; i < byteLength; i++) {
        hash ^= bytes[i];
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
    }

    return (hash >>> 0).toString(16).padStart(8, '0');
  }
}
