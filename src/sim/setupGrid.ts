/**
 * @module src/sim/setupGrid.ts — Owns the staggered 2D Yee / potential setup grid arrays and electrode node masks used by host initialization and potential relaxation.
 * @scope Owns `SetupGrid` (`ex`, `ey`, `bz`, `jx`, `jy`, `rho`, `phi`, `phiPrev`, `electrodeId`, `conductingSite`, `nodeElectrodeId`, `electrodeVoltages`, `sourceOn`, `indexEx`, `indexEy`, `indexBz`, `indexJx`, `indexJy`, `indexRho`, `setElectrodes`, `setConductingSites`).
 * @anti-scope Must never import particle, bond, solver stage, UI, or WebGPU modules; must never own FDTD time-stepping or Mur boundary history buffers.
 * @invariants
 * - THE setupGrid module SHALL allocate staggered grid arrays sized from `nx = Math.round(widthSites / dx)` and `ny = Math.round(heightSites / dx)` with `Ex[nx * (ny + 1)]`, `Ey[(nx + 1) * ny]`, `Bz[nx * ny]`, and node-centered `rho` / `phi` / `phiPrev` / `nodeElectrodeId` of length `(nx + 1) * (ny + 1)`.
 * - WHEN `setElectrodes(electrodeIdOfSite, voltages)` runs, THE setupGrid module SHALL map site-level electrode IDs onto every adjacent potential node (`nodeElectrodeId`) and copy `voltages` when provided.
 * - WHEN `setConductingSites(materials, switchOpen)` runs, THE setupGrid module SHALL mark site indices as `0` for `Vacuum`, `Insulator`, `Switch` (codes `3`, `4`, `5`), or when `switchOpen` is true, and `1` otherwise.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import type { WorldSettings } from './world.js';

export class SetupGrid {
  readonly nx: number;
  readonly ny: number;
  readonly dx: number;
  c: number;
  readonly eps0: number;
  readonly widthSites: number;
  readonly heightSites: number;
  readonly boundary: 'absorbing' | 'conducting';

  readonly ex: Float64Array;
  readonly ey: Float64Array;
  readonly bz: Float64Array;
  readonly jx: Float64Array;
  readonly jy: Float64Array;
  readonly rho: Float64Array;
  readonly phi: Float64Array;
  readonly phiPrev: Float64Array;
  readonly electrodeId: Int32Array;
  readonly conductingSite: Uint8Array;
  readonly nodeElectrodeId: Int32Array;
  readonly electrodeVoltages: Float64Array;
  sourceOn: boolean = true;

  constructor(
    widthSites: number,
    heightSites: number,
    w: WorldSettings,
    boundary: 'absorbing' | 'conducting',
  ) {
    this.widthSites = widthSites;
    this.heightSites = heightSites;
    this.dx = w.dx;
    this.c = w.c;
    this.eps0 = w.epsilon0;
    this.boundary = boundary;

    this.nx = Math.round(widthSites / this.dx);
    this.ny = Math.round(heightSites / this.dx);

    this.ex = new Float64Array(this.nx * (this.ny + 1));
    this.ey = new Float64Array((this.nx + 1) * this.ny);
    this.bz = new Float64Array(this.nx * this.ny);
    this.jx = new Float64Array(this.nx * (this.ny + 1));
    this.jy = new Float64Array((this.nx + 1) * this.ny);
    this.rho = new Float64Array((this.nx + 1) * (this.ny + 1));
    this.phi = new Float64Array((this.nx + 1) * (this.ny + 1));
    this.phiPrev = new Float64Array((this.nx + 1) * (this.ny + 1));
    this.electrodeId = new Int32Array(widthSites * heightSites);
    this.conductingSite = new Uint8Array(widthSites * heightSites).fill(1);
    this.nodeElectrodeId = new Int32Array((this.nx + 1) * (this.ny + 1));
    this.electrodeVoltages = new Float64Array(16);
  }

  indexEx(i: number, j: number): number {
    return j * this.nx + i;
  }

  indexEy(i: number, j: number): number {
    return j * (this.nx + 1) + i;
  }

  indexBz(i: number, j: number): number {
    return j * this.nx + i;
  }

  indexJx(i: number, j: number): number {
    return j * this.nx + i;
  }

  indexJy(i: number, j: number): number {
    return j * (this.nx + 1) + i;
  }

  indexRho(i: number, j: number): number {
    return j * (this.nx + 1) + i;
  }

  setElectrodes(electrodeIdOfSite: Int32Array, voltages?: Float64Array): void {
    this.electrodeId.set(electrodeIdOfSite);
    this.nodeElectrodeId.fill(0);
    const stride = this.nx + 1;
    for (let j = 0; j <= this.ny; j++) {
      for (let i = 0; i <= this.nx; i++) {
        let foundEId = 0;
        for (let cj = j - 1; cj <= j; cj++) {
          if (cj < 0 || cj >= this.ny) continue;
          const siteJ = Math.min(
            this.heightSites - 1,
            Math.max(0, Math.floor((cj + 0.5) * this.dx)),
          );
          for (let ci = i - 1; ci <= i; ci++) {
            if (ci < 0 || ci >= this.nx) continue;
            const siteI = Math.min(
              this.widthSites - 1,
              Math.max(0, Math.floor((ci + 0.5) * this.dx)),
            );
            const eId = this.electrodeId[siteJ * this.widthSites + siteI];
            if (eId > 0) {
              foundEId = eId;
              break;
            }
          }
          if (foundEId > 0) break;
        }
        this.nodeElectrodeId[j * stride + i] = foundEId;
      }
    }
    if (voltages) {
      this.electrodeVoltages.set(voltages);
    }
  }

  setConductingSites(materials: ArrayLike<number>, switchOpen: boolean): void {
    const n = Math.min(this.conductingSite.length, materials.length);
    for (let idx = 0; idx < n; idx++) {
      const m = materials[idx];
      this.conductingSite[idx] =
        m === 3 || m === 4 || m === 5 || switchOpen ? 0 : 1;
    }
  }
}
