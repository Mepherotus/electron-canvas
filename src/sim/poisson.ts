/**
 * @module src/sim/poisson.ts — Solves the 2D electrostatic Poisson equation for Gauss-consistent field initialization and full-domain Dirichlet potential relaxation.
 * @scope Owns `PoissonResult`, `solvePoissonInit`, `relaxDirichletPhi`, and `gaussError` over `SetupGrid`.
 * @anti-scope Must never replace Maxwell FDTD magnetic evolution (`Bz` leapfrog); must never import particle, bond, UI, or WebGPU modules; must never overwrite transverse radiation fields with hard electrostatic resets during active stepping.
 * @invariants
 * - WHEN `solvePoissonInit` completes at initialization, THE poisson module SHALL set `Ex = -d(phi)/dx` and `Ey = -d(phi)/dy` on staggered Yee faces such that interior Gauss's law error `max |div(E) - rho / eps0|` is within `tol`.
 * - WHEN `relaxDirichletPhi` executes during stepping, THE poisson module SHALL pin nodes with `nodeElectrodeId[idx] > 0` to their instantaneous `electrodeVoltages[eId]` while non-electrode interior cells relax freely using the 4-color 9-point isotropic Mehrstellen stencil without artificial potential clamping.
 * - WHILE `coupleE !== false` in `relaxDirichletPhi`, THE poisson module SHALL couple incremental potential gradient `-grad(phi - phiPrev)` into `Ex` and `Ey` with curl-preserving factor `alpha = 0.55` at electrode boundaries, J/conductor-gated longitudinal cleaning (`alpha = 0.15`) on active current-carrying/conducting edges, and pure curl-preserving incremental gradient coupling (`alpha = 0.0`) on current-free vacuum/insulator edges while zeroing fields strictly inside equipotential electrodes.
 * - WHILE the `jAlpha = 0.15` longitudinal replenishment exists, THE poisson module SHALL apply it only where `eDotG >= 0 && eDotG < g2 && jDotG >= 0` on conducting edges with an active source, gated globally by `conductingSite` (all zero while any switch is open). This partially damps `E` toward `-grad(phi)`, contradicts the AGENTS.md coupling rule, differs from the GPU factor (`0.05`), and ignores `relaxCoupling` (`void relaxCoupling`); it is a known exception owned by ladder phases `PHYS-1` and `PHYS-2` (docs/KNOWN-INCONSISTENCIES.md §2.3) and SHALL NOT be extended or tuned.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/KNOWN-INCONSISTENCIES.md
 */

import type { SetupGrid } from './setupGrid.js';
import { DEFAULT_RELAX_COUPLING } from './world.js';

export interface PoissonResult {
  iterations: number;
  residual: number;
}

/**
 * Solves Poisson's equation ∇²φ = -ρ / ε₀ with boundary φ = 0 using Red-Black
 * Successive Over-Relaxation (SOR). Then computes E = -∇φ onto staggered Yee arrays Ex, Ey.
 *
 * Staggering:
 * - φ[i, j] at (i * dx, j * dx)
 * - Ex[i, j] at ((i + 1/2) * dx, j * dx)
 * - Ey[i, j] at (i * dx, (j + 1/2) * dx)
 */
export function solvePoissonInit(
  g: SetupGrid,
  tol = 1e-10,
  maxIterations = 20000,
): PoissonResult {
  const nx = g.nx;
  const ny = g.ny;
  const dx = g.dx;
  const eps0 = g.eps0;
  const stride = nx + 1;

  const phi = new Float64Array(stride * (ny + 1));
  const dx2OverEps0 = (dx * dx) / eps0;
  const invDx2 = 1 / (dx * dx);

  // Compute optimal SOR relaxation factor for rectangular Dirichlet domain
  const rhoJ = 0.5 * (Math.cos(Math.PI / nx) + Math.cos(Math.PI / ny));
  const omega = Math.min(1.99, Math.max(1.0, 2 / (1 + Math.sqrt(Math.max(0, 1 - rhoJ * rhoJ)))));

  // Initial check: if rho is zero, phi = 0 is already the exact solution
  let maxRes = 0;
  for (let j = 1; j < ny; j++) {
    const row = j * stride;
    for (let i = 1; i < nx; i++) {
      const res = Math.abs(g.rho[row + i] / eps0);
      if (res > maxRes) {
        maxRes = res;
      }
    }
  }

  let iter = 0;
  if (maxRes > tol) {
    for (iter = 1; iter <= maxIterations; iter++) {
      // Red pass: (i + j) % 2 === 0
      for (let j = 1; j < ny; j++) {
        const row = j * stride;
        const startI = 1 + ((1 + j) % 2);
        for (let i = startI; i < nx; i += 2) {
          const idx = row + i;
          const res =
            phi[idx + 1] +
            phi[idx - 1] +
            phi[idx + stride] +
            phi[idx - stride] -
            4 * phi[idx] +
            dx2OverEps0 * g.rho[idx];
          phi[idx] += 0.25 * omega * res;
        }
      }

      // Black pass: (i + j) % 2 === 1
      for (let j = 1; j < ny; j++) {
        const row = j * stride;
        const startI = 1 + (j % 2);
        for (let i = startI; i < nx; i += 2) {
          const idx = row + i;
          const res =
            phi[idx + 1] +
            phi[idx - 1] +
            phi[idx + stride] +
            phi[idx - stride] -
            4 * phi[idx] +
            dx2OverEps0 * g.rho[idx];
          phi[idx] += 0.25 * omega * res;
        }
      }

      // Check residual periodically
      if (iter % 5 === 0) {
        maxRes = 0;
        for (let j = 1; j < ny; j++) {
          const row = j * stride;
          for (let i = 1; i < nx; i++) {
            const idx = row + i;
            const res = Math.abs(
              (phi[idx + 1] +
                phi[idx - 1] +
                phi[idx + stride] +
                phi[idx - stride] -
                4 * phi[idx]) *
                invDx2 +
                g.rho[idx] / eps0,
            );
            if (res > maxRes) {
              maxRes = res;
            }
          }
        }
        if (maxRes <= tol) {
          break;
        }
      }
    }

    if (maxRes > tol) {
      maxRes = 0;
      for (let j = 1; j < ny; j++) {
        const row = j * stride;
        for (let i = 1; i < nx; i++) {
          const idx = row + i;
          const res = Math.abs(
            (phi[idx + 1] +
              phi[idx - 1] +
              phi[idx + stride] +
              phi[idx - stride] -
              4 * phi[idx]) *
              invDx2 +
              g.rho[idx] / eps0,
          );
          if (res > maxRes) {
            maxRes = res;
          }
        }
      }
    }
  }

  // Calculate E = -∇φ on staggered positions
  // Ex[i, j] at ((i + 1/2) * dx, j * dx): Ex = -(φ[i+1, j] - φ[i, j]) / dx
  for (let j = 0; j <= ny; j++) {
    const rowEx = j * nx;
    const rowPhi = j * stride;
    for (let i = 0; i < nx; i++) {
      g.ex[rowEx + i] = -(phi[rowPhi + i + 1] - phi[rowPhi + i]) / dx;
    }
  }

  // Ey[i, j] at (i * dx, (j + 1/2) * dx): Ey = -(φ[i, j+1] - φ[i, j]) / dx
  for (let j = 0; j < ny; j++) {
    const rowEy = j * stride;
    const rowPhi = j * stride;
    const rowPhiNext = (j + 1) * stride;
    for (let i = 0; i <= nx; i++) {
      g.ey[rowEy + i] = -(phi[rowPhiNext + i] - phi[rowPhi + i]) / dx;
    }
  }

  // Write solved electrostatic potential to g.phi and g.phiPrev
  g.phi.set(phi);
  g.phiPrev.set(phi);

  return { iterations: iter, residual: maxRes };
}

/**
 * Relaxes electrostatic potential phi with pinned Dirichlet PSU electrode potentials
 * and 4-color 9-point isotropic Mehrstellen SOR on interior nodes, coupling boundary electric fields toward -grad phi.
 */
export function relaxDirichletPhi(
  g: SetupGrid,
  sweeps = 6,
  coupleE: boolean | number = true,
  relaxCoupling = DEFAULT_RELAX_COUPLING,
): void {
  // Snapshot potential before sweeps for curl-preserving longitudinal coupling
  g.phiPrev.set(g.phi);

  const nx = g.nx;
  const ny = g.ny;
  const dx = g.dx;
  const eps0 = g.eps0;
  const stride = nx + 1;
  const h2 = dx * dx;
  const invEps0 = 1 / eps0;
  const sixH2OverEps0 = 6 * h2 * invEps0;

  const shouldCouple = coupleE !== false;
  void relaxCoupling;

  const phi = g.phi;
  const rho = g.rho;
  const nodeElectrodeId = g.nodeElectrodeId;
  const electrodeVoltages = g.electrodeVoltages;

  // 1. Pin Dirichlet electrode potentials and outer boundary nodes
  for (let j = 0; j <= ny; j++) {
    const row = j * stride;
    const isOuterJ = j === 0 || j === ny;
    for (let i = 0; i <= nx; i++) {
      const idx = row + i;
      const eId = nodeElectrodeId[idx];
      if (eId > 0) {
        phi[idx] = electrodeVoltages[eId];
      } else if (isOuterJ || i === 0 || i === nx) {
        phi[idx] = 0;
      }
    }
  }

  // 2. 4-color 9-point isotropic Mehrstellen Gauss-Seidel passes on interior nodes
  // color = (i & 1) | ((j & 1) << 1), 4 sub-passes per iteration ([1, 2, 0, 3] Red-Black grouped)
  const colorOrder = [1, 2, 0, 3] as const;
  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let cIdx = 0; cIdx < 4; cIdx++) {
      const color = colorOrder[cIdx];
      const parityI = color & 1;
      const parityJ = (color >> 1) & 1;
      const startJ = parityJ === 1 ? 1 : 2;
      const startI = parityI === 1 ? 1 : 2;
      for (let j = startJ; j < ny; j += 2) {
        const njN = j + 1 <= ny ? j + 1 : ny;
        const njS = j - 1 >= 0 ? j - 1 : 0;
        const row = j * stride;
        const rowN = njN * stride;
        const rowS = njS * stride;
        for (let i = startI; i < nx; i += 2) {
          const idx = row + i;
          if (nodeElectrodeId[idx] > 0) continue;
          const niE = i + 1 <= nx ? i + 1 : nx;
          const niW = i - 1 >= 0 ? i - 1 : 0;
          const pE = phi[row + niE];
          const pW = phi[row + niW];
          const pN = phi[rowN + i];
          const pS = phi[rowS + i];
          const pNE = phi[rowN + niE];
          const pNW = phi[rowN + niW];
          const pSE = phi[rowS + niE];
          const pSW = phi[rowS + niW];
          const sum20 =
            4 * (pN + pS + pE + pW) +
            (pNE + pNW + pSE + pSW) +
            sixH2OverEps0 * rho[idx];
          phi[idx] = 0.05 * sum20;
        }
      }
    }
  }

  // 3. Couple boundary and domain E toward -grad phi (curl-preserving longitudinal divergence cleaning)
  if (shouldCouple) {
    let hasActiveSource = false;
    for (let e = 1; e < g.electrodeVoltages.length; e++) {
      if (Math.abs(g.electrodeVoltages[e]) > 1e-9) {
        hasActiveSource = true;
        break;
      }
    }
    const jAlpha = 0.15;
    const condSite = g.conductingSite;
    const wSites = g.widthSites;
    const hSites = g.heightSites;

    for (let j = 0; j <= ny; j++) {
      const rowPhi = j * stride;
      const rowEx = j * nx;
      const sj0 = Math.floor((j - 0.5) * dx);
      const sj1 = Math.floor((j + 0.5) * dx);
      for (let i = 0; i < nx; i++) {
        const e0 = nodeElectrodeId[rowPhi + i];
        const e1 = nodeElectrodeId[rowPhi + i + 1];
        if (e0 > 0 && e0 === e1) {
          g.ex[rowEx + i] = 0;
        } else if (e0 > 0 || e1 > 0) {
          const gradNew = -(phi[rowPhi + i + 1] - phi[rowPhi + i]) / dx;
          const gradOld = -(g.phiPrev[rowPhi + i + 1] - g.phiPrev[rowPhi + i]) / dx;
          const alpha = 0.55;
          g.ex[rowEx + i] = (1 - alpha) * (g.ex[rowEx + i] - gradOld) + gradNew;
        } else {
          const gradNew = -(phi[rowPhi + i + 1] - phi[rowPhi + i]) / dx;
          const gradOld = -(g.phiPrev[rowPhi + i + 1] - g.phiPrev[rowPhi + i]) / dx;
          let exVal = g.ex[rowEx + i] + (gradNew - gradOld);
          if (hasActiveSource) {
            const si = Math.floor((i + 0.5) * dx);
            const isCond =
              si >= 0 &&
              si < wSites &&
              (sj0 < 0 || sj0 >= hSites || condSite[sj0 * wSites + si] !== 0) &&
              (sj1 < 0 || sj1 >= hSites || condSite[sj1 * wSites + si] !== 0);
            if (isCond) {
              const gx = gradNew;
              const g2 = gx * gx;
              const eDotG = exVal * gx;
              const jDotG = g.jx[rowEx + i] * gx;
              if (g2 > 1e-6 && eDotG >= 0 && eDotG < g2 && jDotG >= 0) {
                // Only replenish forward DC Ampere drain along g; never overwrite opposing Faraday EMF
                const scale = (jAlpha * (g2 - eDotG)) / g2;
                exVal += scale * gx;
              }
            }
          }
          g.ex[rowEx + i] = exVal;
        }
      }
    }

    for (let j = 0; j < ny; j++) {
      const rowPhi = j * stride;
      const rowPhiNext = (j + 1) * stride;
      const rowEy = j * stride;
      const sj = Math.floor((j + 0.5) * dx);
      for (let i = 0; i <= nx; i++) {
        const e0 = nodeElectrodeId[rowPhi + i];
        const e1 = nodeElectrodeId[rowPhiNext + i];
        if (e0 > 0 && e0 === e1) {
          g.ey[rowEy + i] = 0;
        } else if (e0 > 0 || e1 > 0) {
          const gradNew = -(phi[rowPhiNext + i] - phi[rowPhi + i]) / dx;
          const gradOld = -(g.phiPrev[rowPhiNext + i] - g.phiPrev[rowPhi + i]) / dx;
          const alpha = 0.55;
          g.ey[rowEy + i] = (1 - alpha) * (g.ey[rowEy + i] - gradOld) + gradNew;
        } else {
          const gradNew = -(phi[rowPhiNext + i] - phi[rowPhi + i]) / dx;
          const gradOld = -(g.phiPrev[rowPhiNext + i] - g.phiPrev[rowPhi + i]) / dx;
          let eyVal = g.ey[rowEy + i] + (gradNew - gradOld);
          if (hasActiveSource) {
            const si0 = Math.floor((i - 0.5) * dx);
            const si1 = Math.floor((i + 0.5) * dx);
            const isCond =
              sj >= 0 &&
              sj < hSites &&
              (si0 < 0 || si0 >= wSites || condSite[sj * wSites + si0] !== 0) &&
              (si1 < 0 || si1 >= wSites || condSite[sj * wSites + si1] !== 0);
            if (isCond) {
              const gy = gradNew;
              const g2 = gy * gy;
              const eDotG = eyVal * gy;
              const jDotG = g.jy[rowEy + i] * gy;
              if (g2 > 1e-6 && eDotG >= 0 && eDotG < g2 && jDotG >= 0) {
                // Only replenish forward DC Ampere drain along g; never overwrite opposing Faraday EMF
                const scale = (jAlpha * (g2 - eDotG)) / g2;
                eyVal += scale * gy;
              }
            }
          }
          g.ey[rowEy + i] = eyVal;
        }
      }
    }
  }
}

/**
 * Computes maximum Gauss's law error max |∇·E - ρ / ε₀| over interior nodes.
 */
export function gaussError(g: SetupGrid): number {
  const nx = g.nx;
  const ny = g.ny;
  const dx = g.dx;
  const eps0 = g.eps0;
  const stride = nx + 1;

  let maxErr = 0;
  for (let j = 1; j < ny; j++) {
    const rowRho = j * stride;
    for (let i = 1; i < nx; i++) {
      const divEx = (g.ex[g.indexEx(i, j)] - g.ex[g.indexEx(i - 1, j)]) / dx;
      const divEy = (g.ey[g.indexEy(i, j)] - g.ey[g.indexEy(i, j - 1)]) / dx;
      const divE = divEx + divEy;
      const rhoTerm = g.rho[rowRho + i] / eps0;
      const err = Math.abs(divE - rhoTerm);
      if (err > maxErr) {
        maxErr = err;
      }
    }
  }
  return maxErr;
}
