/**
 * @module src/sim/field.ts — Implements the 2D staggered Yee lattice finite-difference time-domain (FDTD) electromagnetic field solver.
 * @scope Owns `FieldGrid` state (`ex`, `ey`, `bz`, `jx`, `jy`, `rho`, `phi`, `phiPrev`, `nodeElectrodeId`, `electrodeVoltages`), leapfrog field evolution (`advanceB`, `advanceE`), electrode and conductor masks (`setElectrodes`, `setConductingSites`), bilinear field interpolation (`sampleE`, `sampleB`, `samplePhi`, `sampleRho`), field `energy`, and Mur/sponge boundary conditions.
 * @anti-scope Must never import particle, bond, UI, or WebGPU modules; must never allocate auxiliary Perfectly Matched Layer (PML) buffers; must never allocate heap objects in `sampleE` when an `out` vector is provided.
 * @invariants
 * - THE field module SHALL store staggered components at `Ex[i, j] = ((i + 0.5) * dx, j * dx)`, `Ey[i, j] = (i * dx, (j + 0.5) * dx)`, `Bz[i, j] = ((i + 0.5) * dx, (j + 0.5) * dx)`, and `rho[i, j] / phi[i, j] = (i * dx, j * dx)`.
 * - WHEN `boundary === 'absorbing'` is active, THE field module SHALL apply first-order Mur absorbing boundary conditions on tangential electric fields (`Ey` at `x = 0, W`; `Ex` at `y = 0, H`).
 * - WHILE `spongeCells > 0`, THE field module SHALL damp outer perimeter `Bz` cells using quadratic profile `s = (spongeCells - dist) / spongeCells` to suppress oblique boundary reflections.
 * - WHEN `skipElectrodes` is enabled, THE field module SHALL zero internal electric and magnetic fields inside equipotential electrode cells.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0011-mur-absorbing-boundary-conditions-with-perimeter-sponge.md
 */

import type { WorldSettings } from './world.js';

export class FieldGrid {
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

  // Preallocated buffers for first-order Mur ABC
  private readonly prevEyLeft: Float64Array;
  private readonly prevEyLeftInner: Float64Array;
  private readonly prevEyRight: Float64Array;
  private readonly prevEyRightInner: Float64Array;
  private readonly prevExBottom: Float64Array;
  private readonly prevExBottomInner: Float64Array;
  private readonly prevExTop: Float64Array;
  private readonly prevExTopInner: Float64Array;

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

    this.prevEyLeft = new Float64Array(this.ny);
    this.prevEyLeftInner = new Float64Array(this.ny);
    this.prevEyRight = new Float64Array(this.ny);
    this.prevEyRightInner = new Float64Array(this.ny);
    this.prevExBottom = new Float64Array(this.nx);
    this.prevExBottomInner = new Float64Array(this.nx);
    this.prevExTop = new Float64Array(this.nx);
    this.prevExTopInner = new Float64Array(this.nx);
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

  sampleRho(x: number, y: number): number {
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
    const r00 = this.rho[j0 * stride + i0];
    const r10 = this.rho[j0 * stride + i1];
    const r01 = this.rho[j1 * stride + i0];
    const r11 = this.rho[j1 * stride + i1];

    return (
      (1 - fx) * (1 - fy) * r00 +
      fx * (1 - fy) * r10 +
      (1 - fx) * fy * r01 +
      fx * fy * r11
    );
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
   * Advances the magnetic field Bz by dt according to:
   * ∂Bz/∂t = −(∂Ey/∂x − ∂Ex/∂y)
   */
  advanceB(dt: number, sponge = false): void {
    const nx = this.nx;
    const ny = this.ny;
    const dtOverDx = dt / this.dx;

    let bzIdx = 0;
    for (let j = 0; j < ny; j++) {
      const eyRow = j * (nx + 1);
      const exRow = j * nx;
      const exNextRow = (j + 1) * nx;
      for (let i = 0; i < nx; i++) {
        const idx = bzIdx++;
        if (sponge && this.electrodeId.length > 0) {
          const siteI = Math.min(this.widthSites - 1, Math.floor((i + 0.5) * this.dx));
          const siteJ = Math.min(this.heightSites - 1, Math.floor((j + 0.5) * this.dx));
          if (this.electrodeId[siteJ * this.widthSites + siteI] > 0) {
            this.bz[idx] = 0;
            continue;
          }
        }
        const dEy = this.ey[eyRow + i + 1] - this.ey[eyRow + i];
        const dEx = this.ex[exNextRow + i] - this.ex[exRow + i];
        this.bz[idx] -= dtOverDx * (dEy - dEx);
        if (sponge && this.boundary === 'absorbing') {
          const distX = Math.min(i, nx - 1 - i);
          const distY = Math.min(j, ny - 1 - j);
          const distEdge = Math.min(distX, distY);
          if (distEdge < 4) {
            const s = (4 - distEdge) * 0.25;
            this.bz[idx] *= Math.max(0, 1 - 0.5 * s * s * dt);
          }
        }
      }
    }
  }

  /**
   * Advances the electric field (Ex, Ey) by dt according to:
   * ∂Ex/∂t = c² ∂Bz/∂y − Jx/ε₀
   * ∂Ey/∂t = −c² ∂Bz/∂x − Jy/ε₀
   * followed by boundary condition application.
   */
  advanceE(dt: number, skipElectrodes = false): void {
    const nx = this.nx;
    const ny = this.ny;
    const dx = this.dx;
    const c = this.c;
    const eps0 = this.eps0;
    const c2 = c * c;
    const c2DtOverDx = (c2 * dt) / dx;
    const dtOverEps0 = dt / eps0;

    if (this.boundary === 'absorbing') {
      // Snapshot boundary and interior neighbor slices before updating interior
      for (let j = 0; j < ny; j++) {
        const eyRow = j * (nx + 1);
        this.prevEyLeft[j] = this.ey[eyRow];
        this.prevEyLeftInner[j] = this.ey[eyRow + 1];
        this.prevEyRight[j] = this.ey[eyRow + nx];
        this.prevEyRightInner[j] = this.ey[eyRow + nx - 1];
      }
      const exTopRow = ny * nx;
      const exTopInnerRow = (ny - 1) * nx;
      for (let i = 0; i < nx; i++) {
        this.prevExBottom[i] = this.ex[i];
        this.prevExBottomInner[i] = this.ex[nx + i];
        this.prevExTop[i] = this.ex[exTopRow + i];
        this.prevExTopInner[i] = this.ex[exTopInnerRow + i];
      }
    }

    // Update interior Ex: j in [1, ny - 1], i in [0, nx - 1]
    for (let j = 1; j < ny; j++) {
      const exRow = j * nx;
      const bzRow = j * nx;
      const bzPrevRow = (j - 1) * nx;
      for (let i = 0; i < nx; i++) {
        const idx = exRow + i;
        if (skipElectrodes && this.electrodeId.length > 0) {
          const sIa = Math.min(this.widthSites - 1, Math.floor((i + 0.5) * this.dx));
          const sJa = Math.min(this.heightSites - 1, Math.floor((j - 1 + 0.5) * this.dx));
          const sIb = Math.min(this.widthSites - 1, Math.floor((i + 0.5) * this.dx));
          const sJb = Math.min(this.heightSites - 1, Math.floor((j + 0.5) * this.dx));
          const eA = this.electrodeId[sJa * this.widthSites + sIa];
          const eB = this.electrodeId[sJb * this.widthSites + sIb];
          if (eA > 0 && eB === eA) {
            this.ex[idx] = 0;
            continue;
          }
        }
        const dBz = this.bz[bzRow + i] - this.bz[bzPrevRow + i];
        this.ex[idx] += c2DtOverDx * dBz - dtOverEps0 * this.jx[idx];
      }
    }

    // Update interior Ey: j in [0, ny - 1], i in [1, nx - 1]
    for (let j = 0; j < ny; j++) {
      const eyRow = j * (nx + 1);
      const bzRow = j * nx;
      for (let i = 1; i < nx; i++) {
        const idx = eyRow + i;
        if (skipElectrodes && this.electrodeId.length > 0) {
          const sIa = Math.min(this.widthSites - 1, Math.floor((i - 1 + 0.5) * this.dx));
          const sJa = Math.min(this.heightSites - 1, Math.floor((j + 0.5) * this.dx));
          const sIb = Math.min(this.widthSites - 1, Math.floor((i + 0.5) * this.dx));
          const sJb = Math.min(this.heightSites - 1, Math.floor((j + 0.5) * this.dx));
          const eA = this.electrodeId[sJa * this.widthSites + sIa];
          const eB = this.electrodeId[sJb * this.widthSites + sIb];
          if (eA > 0 && eB === eA) {
            this.ey[idx] = 0;
            continue;
          }
        }
        const dBz = this.bz[bzRow + i] - this.bz[bzRow + i - 1];
        this.ey[idx] += -c2DtOverDx * dBz - dtOverEps0 * this.jy[idx];
      }
    }

    // Apply boundary conditions on tangential E components
    if (this.boundary === 'conducting') {
      // Tangential E = 0
      // Bottom edge: Ex[i, 0] = 0
      for (let i = 0; i < nx; i++) {
        this.ex[i] = 0;
      }
      // Top edge: Ex[i, ny] = 0
      const exTopRow = ny * nx;
      for (let i = 0; i < nx; i++) {
        this.ex[exTopRow + i] = 0;
      }
      // Left edge: Ey[0, j] = 0, Right edge: Ey[nx, j] = 0
      for (let j = 0; j < ny; j++) {
        const eyRow = j * (nx + 1);
        this.ey[eyRow] = 0;
        this.ey[eyRow + nx] = 0;
      }
    } else if (this.boundary === 'absorbing') {
      // First-order Mur absorbing boundary condition on tangential E
      const coef = (c * dt - dx) / (c * dt + dx);

      // Left edge (x = 0) & Right edge (x = nx * dx) for Ey
      for (let j = 0; j < ny; j++) {
        const eyRow = j * (nx + 1);
        this.ey[eyRow] =
          this.prevEyLeftInner[j] +
          coef * (this.ey[eyRow + 1] - this.prevEyLeft[j]);
        this.ey[eyRow + nx] =
          this.prevEyRightInner[j] +
          coef * (this.ey[eyRow + nx - 1] - this.prevEyRight[j]);
      }

      // Bottom edge (y = 0) & Top edge (y = ny * dx) for Ex
      const exTopRow = ny * nx;
      for (let i = 0; i < nx; i++) {
        this.ex[i] =
          this.prevExBottomInner[i] +
          coef * (this.ex[nx + i] - this.prevExBottom[i]);
        this.ex[exTopRow + i] =
          this.prevExTopInner[i] +
          coef * (this.ex[(ny - 1) * nx + i] - this.prevExTop[i]);
      }
    }
  }

  /**
   * Clears the current source arrays Jx and Jy.
   */
  clearSources(): void {
    this.jx.fill(0);
    this.jy.fill(0);
  }

  /**
   * Clears electromagnetic field and potential arrays.
   */
  clear(): void {
    this.ex.fill(0);
    this.ey.fill(0);
    this.bz.fill(0);
    this.jx.fill(0);
    this.jy.fill(0);
    this.rho.fill(0);
    this.phi.fill(0);
    this.phiPrev.fill(0);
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

  /**
   * Bilinear interpolation of magnetic field Bz at coordinates (x, y) given in lattice units.
   */
  sampleB(x: number, y: number): number {
    const nx = this.nx;
    const ny = this.ny;
    const dx = this.dx;

    // Evaluate Bz: staggered at ((i + 0.5) * dx, (j + 0.5) * dx)
    const u = x / dx - 0.5;
    const v = y / dx - 0.5;

    const i0 = nx > 1 ? Math.max(0, Math.min(nx - 2, Math.floor(u))) : 0;
    const i1 = nx > 1 ? i0 + 1 : 0;
    const fx = nx > 1 ? u - i0 : 0;

    const j0 = ny > 1 ? Math.max(0, Math.min(ny - 2, Math.floor(v))) : 0;
    const j1 = ny > 1 ? j0 + 1 : 0;
    const fy = ny > 1 ? v - j0 : 0;

    const b00 = this.bz[j0 * nx + i0];
    const b10 = this.bz[j0 * nx + i1];
    const b01 = this.bz[j1 * nx + i0];
    const b11 = this.bz[j1 * nx + i1];

    return (
      (1 - fx) * (1 - fy) * b00 +
      fx * (1 - fy) * b10 +
      (1 - fx) * fy * b01 +
      fx * fy * b11
    );
  }

  /**
   * Computes total electromagnetic energy on the grid:
   * Σ (ε₀/2)(Ex² + Ey²) + (1/(2μ₀))Bz² times dx²
   * where μ₀ = 1 / (ε₀ * c²).
   */
  energy(): number {
    let sumEx2 = 0;
    for (let i = 0; i < this.ex.length; i++) {
      sumEx2 += this.ex[i] * this.ex[i];
    }

    let sumEy2 = 0;
    for (let i = 0; i < this.ey.length; i++) {
      sumEy2 += this.ey[i] * this.ey[i];
    }

    let sumBz2 = 0;
    for (let i = 0; i < this.bz.length; i++) {
      sumBz2 += this.bz[i] * this.bz[i];
    }

    const mu0 = 1 / (this.eps0 * this.c * this.c);
    const cellArea = this.dx * this.dx;

    return (
      (0.5 * this.eps0 * (sumEx2 + sumEy2) + (0.5 / mu0) * sumBz2) * cellArea
    );
  }
}
