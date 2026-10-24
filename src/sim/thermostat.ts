/**
 * @module src/sim/thermostat.ts — Couples lattice nuclei and bound electrons strictly to a Langevin heat bath.
 * @scope Owns `applyLangevinThermostat`.
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never apply thermal kicks to dormant electrode reservoir electrons (`bound === 2`) or free electrons (`bound === 0`); must never overwrite collective drift when `gamma <= 0` or `dt <= 0`.
 * @invariants
 * - IF `gamma <= 0` or `dt <= 0`, THEN THE thermostat module SHALL return immediately without modifying any particle velocities or advancing the RNG.
 * - WHEN `applyLangevinThermostat` executes, THE thermostat module SHALL damp and kick all nuclei and bound electrons (`bound === 1`) toward target temperature `T`. Free electrons (`bound === 0`) are never damped.
 */

import type { Electrons, Nuclei } from './particles.js';
import type { Rng } from './rng.js';

/**
 * Applies a Langevin thermostat to nuclei velocities:
 * v ← v · (1 − γ · dt) + sqrt(2 · γ · T · dt / M) · N(0, 1) per component (x and y).
 *
 * If bound electrons are provided, also couples bound electrons to the heat bath:
 * v ← v · (1 − γ · dt) + sqrt(2 · γ · T · dt / m_e) · N(0, 1) per component.
 */
export function applyLangevinThermostat(
  nuclei: Nuclei,
  T: number,
  gamma: number,
  dt: number,
  rng: Rng,
  electrons?: Electrons,
  electronMass?: number,
  _ignored?: boolean,
): void {
  if (gamma <= 0 || dt <= 0) {
    return;
  }

  const gDt = gamma * dt;
  const damping = gDt < 0.02 ? 1 - gDt : Math.exp(-gDt);
  const factor = gDt < 0.02 ? 2 * gamma * T * dt : (1 - damping * damping) * T;

  for (let k = 0; k < nuclei.count; k++) {
    const mass = nuclei.mass[k];
    const noiseSigma = factor > 0 && mass > 0 ? Math.sqrt(factor / mass) : 0;
    nuclei.vx[k] =
      nuclei.vx[k] * damping + (noiseSigma > 0 ? noiseSigma * rng.gaussian() : 0);
    nuclei.vy[k] =
      nuclei.vy[k] * damping + (noiseSigma > 0 ? noiseSigma * rng.gaussian() : 0);
  }

  if (electrons && electronMass && electronMass > 0) {
    const noiseSigmaE = factor > 0 ? Math.sqrt(factor / electronMass) : 0;

    for (let i = 0; i < electrons.count; i++) {
      if (electrons.bound[i] === 1) {
        electrons.vx[i] =
          electrons.vx[i] * damping +
          (noiseSigmaE > 0 ? noiseSigmaE * rng.gaussian() : 0);
        electrons.vy[i] =
          electrons.vy[i] * damping +
          (noiseSigmaE > 0 ? noiseSigmaE * rng.gaussian() : 0);
      }
    }
  }
}
