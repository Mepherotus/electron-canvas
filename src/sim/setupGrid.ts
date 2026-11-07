/**
 * @module src/sim/setupGrid.ts — Owns the staggered 2D Yee / potential setup grid arrays and electrode node masks used by host initialization and potential relaxation.
 * @scope Owns `SetupGrid` (`ex`, `ey`, `bz`, `jx`, `jy`, `rho`, `phi`, `phiPrev`, `electrodeId`, `conductingSite`, `nodeElectrodeId`, `electrodeVoltages`, `sourceOn`, `indexEx`, `indexEy`, `indexBz`, `indexJx`, `indexJy`, `indexRho`, `setElectrodes`, `setConductingSites`, `samplePhi`, `sampleE`).
 * @anti-scope Must never import particle, bond, solver stage, UI, or WebGPU modules; must never own FDTD time-stepping or Mur boundary history buffers; must never allocate heap objects in `sampleE` when an `out` vector is provided.
 * @invariants
 * - THE setupGrid module SHALL allocate staggered grid arrays sized from `nx = Math.round(widthSites / dx)` and `ny = Math.round(heightSites / dx)` with `Ex[nx * (ny + 1)]`, `Ey[(nx + 1) * ny]`, `Bz[nx * ny]`, and node-centered `rho` / `phi` / `phiPrev` / `nodeElectrodeId` of length `(nx + 1) * (ny + 1)`.
 * - WHEN `setElectrodes(electrodeIdOfSite, voltages)` runs, THE setupGrid module SHALL map site-level electrode IDs onto every adjacent potential node (`nodeElectrodeId`) and copy `voltages` when provided.
 * - WHEN `setConductingSites(materials, switchOpen)` runs, THE setupGrid module SHALL mark site indices as `0` for `Vacuum`, `Insulator`, `Switch` (codes `3`, `4`, `5`), or when `switchOpen` is true, and `1` otherwise.
 * - WHEN `samplePhi(x, y)` or `sampleE(x, y, out)` is called, THE setupGrid module SHALL bilinearly interpolate node-centered `phi` at `(i * dx, j * dx)` or staggered `Ex` at `((i + 0.5) * dx, j * dx)` and `Ey` at `(i * dx, (j + 0.5) * dx)` without allocating heap objects.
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

  samplePhi(x: number, y: number): number {
    const nx = this.nx;
    const ny = this.ny;
    const dx = this.dx;

    const u = x / dx;
    const v = y / dx;

    const i0 = nx > 0 ? Math.max(0, Math.min(nx - 1, Math.floor(u))) : 0;
    const i1 = nx > 0 ? Math.min(nx, i0 + 1) : 0;
    const fx = nx > 0 ? u - i0 : 0;

    const j0 = ny > 0 ? Math.max(0, Math.min(ny - 1, Math.floor(v))) : 0;
    const j1 = ny > 0 ? Math.min(ny, j0 + 1) : 0;
    const fy = ny > 0 ? v - j0 : 0;

    const stride = nx + 1;
    const p00 = this.phi[j0 * stride + i0];
    const p10 = this.phi[j0 * stride + i1];
    const p01 = this.phi[j1 * stride + i0];
    const p11 = this.phi[j1 * stride + i1];

    return (
      (1 - fx) * (1 - fy) * p00 +
      fx * (1 - fy) * p10 +
      (1 - fx) * fy * p01 +
      fx * fy * p11
    );
  }

  /**
   * Bilinear interpolation of electric field (Ex, Ey) at coordinates (x, y) given in lattice units.
   * Mutates the provided `out` vector.
   */
  sampleE(x: number, y: number, out: { x: number; y: number }): void {
    const nx = this.nx;
    const ny = this.ny;
    const dx = this.dx;

    // Evaluate Ex: staggered at ((i + 0.5) * dx, j * dx)
    const ux = x / dx - 0.5;
    const vx = y / dx;

    const i0x = nx > 1 ? Math.max(0, Math.min(nx - 2, Math.floor(ux))) : 0;
    const i1x = nx > 1 ? i0x + 1 : 0;
    const fx = nx > 1 ? ux - i0x : 0;

    const j0x = ny > 0 ? Math.max(0, Math.min(ny - 1, Math.floor(vx))) : 0;
    const j1x = ny > 0 ? j0x + 1 : 0;
    const fyX = ny > 0 ? vx - j0x : 0;

    const ex00 = this.ex[j0x * nx + i0x];
    const ex10 = this.ex[j0x * nx + i1x];
    const ex01 = this.ex[j1x * nx + i0x];
    const ex11 = this.ex[j1x * nx + i1x];

    out.x =
      (1 - fx) * (1 - fyX) * ex00 +
      fx * (1 - fyX) * ex10 +
      (1 - fx) * fyX * ex01 +
      fx * fyX * ex11;

    // Evaluate Ey: staggered at (i * dx, (j + 0.5) * dx)
    const uy = x / dx;
    const vy = y / dx - 0.5;

    const i0y = nx > 0 ? Math.max(0, Math.min(nx - 1, Math.floor(uy))) : 0;
    const i1y = nx > 0 ? i0y + 1 : 0;
    const fxY = nx > 0 ? uy - i0y : 0;

    const j0y = ny > 1 ? Math.max(0, Math.min(ny - 2, Math.floor(vy))) : 0;
    const j1y = ny > 1 ? j0y + 1 : 0;
    const fyY = ny > 1 ? vy - j0y : 0;

    const strideEy = nx + 1;
    const ey00 = this.ey[j0y * strideEy + i0y];
    const ey10 = this.ey[j0y * strideEy + i1y];
    const ey01 = this.ey[j1y * strideEy + i0y];
    const ey11 = this.ey[j1y * strideEy + i1y];

    out.y =
      (1 - fxY) * (1 - fyY) * ey00 +
      fxY * (1 - fyY) * ey10 +
      (1 - fxY) * fyY * ey01 +
      fxY * fyY * ey11;
  }
}
