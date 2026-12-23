// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/deposit.ts — Deposits initial and morphed particle charges onto the 2D `SetupGrid` charge-density array (`rho`).
 * @scope Owns Cloud-in-Cell bilinear charge deposition (`depositCharge`).
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never perform dynamic heap allocations inside `depositCharge`; time-stepped current deposition lives in `src/webgpu/stages/deposit.ts`.
 * @invariants
 * - WHEN `depositCharge` deposits charge `q` at `(x, y)` inside `[0, nx * dx] x [0, ny * dx]`, THE deposit module SHALL distribute `q / dx^2` across the four surrounding `rho` nodes with bilinear Cloud-in-Cell weights such that the integrated charge `sum(rho) * dx^2` increases by `q`.
 * @see ../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import type { SetupGrid } from './setupGrid.js';

/**
 * Cloud-in-Cell (bilinear) charge deposition onto SetupGrid rho nodes.
 * Charge density rho = q / dx^2.
 *
 * Staggering: rho[i, j] is at (i * dx, j * dx).
 */
export function depositCharge(
  g: Pick<SetupGrid, 'dx' | 'nx' | 'ny' | 'rho' | 'indexRho'>,
  x: number,
  y: number,
  q: number,
): void {
  const invCellArea = q / (g.dx * g.dx);
  const u = x / g.dx;
  const v = y / g.dx;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fx = u - i;
  const fy = v - j;

  const w00 = (1 - fx) * (1 - fy) * invCellArea;
  const w10 = fx * (1 - fy) * invCellArea;
  const w01 = (1 - fx) * fy * invCellArea;
  const w11 = fx * fy * invCellArea;

  const nx = g.nx;
  const ny = g.ny;

  if (i >= 0 && i <= nx && j >= 0 && j <= ny) {
    g.rho[g.indexRho(i, j)] += w00;
  }
  if (i + 1 >= 0 && i + 1 <= nx && j >= 0 && j <= ny) {
    g.rho[g.indexRho(i + 1, j)] += w10;
  }
  if (i >= 0 && i <= nx && j + 1 >= 0 && j + 1 <= ny) {
    g.rho[g.indexRho(i, j + 1)] += w01;
  }
  if (i + 1 >= 0 && i + 1 <= nx && j + 1 >= 0 && j + 1 <= ny) {
    g.rho[g.indexRho(i + 1, j + 1)] += w11;
  }
}
