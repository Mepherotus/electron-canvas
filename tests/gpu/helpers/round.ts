import type { Engine } from '../../../src/sim/engine.js';

export function roundEngineToF32(e: Engine): void {
  for (let i = 0; i < e.electrons.count; i++) {
    e.electrons.x[i] = Math.fround(e.electrons.x[i]);
    e.electrons.y[i] = Math.fround(e.electrons.y[i]);
    e.electrons.vx[i] = Math.fround(e.electrons.vx[i]);
    e.electrons.vy[i] = Math.fround(e.electrons.vy[i]);
  }
  for (let k = 0; k < e.nuclei.count; k++) {
    e.nuclei.x[k] = Math.fround(e.nuclei.x[k]);
    e.nuclei.y[k] = Math.fround(e.nuclei.y[k]);
    e.nuclei.vx[k] = Math.fround(e.nuclei.vx[k]);
    e.nuclei.vy[k] = Math.fround(e.nuclei.vy[k]);
  }
  for (let idx = 0; idx < e.grid.ex.length; idx++) {
    e.grid.ex[idx] = Math.fround(e.grid.ex[idx]);
  }
  for (let idx = 0; idx < e.grid.ey.length; idx++) {
    e.grid.ey[idx] = Math.fround(e.grid.ey[idx]);
  }
  for (let idx = 0; idx < e.grid.bz.length; idx++) {
    e.grid.bz[idx] = Math.fround(e.grid.bz[idx]);
  }
  for (let idx = 0; idx < e.grid.jx.length; idx++) {
    e.grid.jx[idx] = Math.fround(e.grid.jx[idx]);
  }
  for (let idx = 0; idx < e.grid.jy.length; idx++) {
    e.grid.jy[idx] = Math.fround(e.grid.jy[idx]);
  }
  for (let idx = 0; idx < e.grid.rho.length; idx++) {
    e.grid.rho[idx] = Math.fround(e.grid.rho[idx]);
  }
}

export function maxAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  let max = 0;
  for (let i = 0; i < len; i++) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > max) {
      max = diff;
    }
  }
  return max;
}
