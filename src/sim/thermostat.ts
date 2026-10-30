/**
 * @module src/sim/thermostat.ts — Couples lattice nuclei, bound electrons, and conduction electrons to a Fluctuation-Dissipation-consistent Ornstein-Uhlenbeck (Langevin) heat bath.
 * @scope Owns `applyLangevinThermostat`.
 * @anti-scope Must never import UI, DOM, or WebGPU modules; must never apply thermal kicks to dormant electrode reservoir electrons (`bound === 2`); must never modify particle velocities when `gamma <= 0` or `dt <= 0`.
 * @invariants
 * - IF `gamma <= 0` or `dt <= 0`, THEN THE thermostat module SHALL return immediately without modifying any particle velocities or advancing the RNG.
 * - WHEN `applyLangevinThermostat` executes, THE thermostat module SHALL damp and kick all nuclei and bound electrons (`bound === 1`) toward target temperature `T`, and WHEN `dampFreeElectrons` is true (`dampedWall` regime), SHALL also apply Ornstein-Uhlenbeck momentum relaxation and Fluctuation-Dissipation thermal noise to free electrons (`bound === 0`).
 * @see ../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 */

import type { Electrons, Nuclei } from './particles.js';
import type { Rng } from './rng.js';

/**
 * Applies an Ornstein-Uhlenbeck (Langevin) thermostat to nuclei and electrons:
 * v ← v · exp(−γ · dt) + sqrt((1 − exp(−2 · γ · dt)) · T / m) · N(0, 1) per component (x and y),
 * using the linear Taylor expansion for γ · dt < 0.02.
 *
 * When `dampFreeElectrons` is true (default true, gated by `dampedWall` in `Engine.stageThermostat`),
 * both bound (`bound === 1`) and free (`bound === 0`) electrons are coupled to the heat bath,
 * exponentially damping macroscopic plasma oscillations while preserving Maxwell-Boltzmann temperature T.
 */
export function applyLangevinThermostat(
  nuclei: Nuclei,
  T: number,
  gamma: number,
  dt: number,
  rng: Rng,
  electrons?: Electrons,
  electronMass?: number,
  dampFreeElectrons = true,
  freeRng: Rng = rng,
  spotStiffness?: Float64Array,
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
    const boundScale = dampFreeElectrons
      ? Math.min(1.0, Math.max(0.20, (T - 0.25) * 1.5 + 0.20))
      : 1.0;
    const noiseSigmaBound = noiseSigmaE * boundScale;
    const boundArr = electrons.bound;
    const slotArr = electrons.slot;

    for (let i = 0; i < electrons.count; i++) {
      const b = boundArr[i];
      if (b === 1) {
        const sp = slotArr[i] >> 1;
        const sigma =
          spotStiffness && sp >= 0 && spotStiffness[sp] >= 3.5
            ? noiseSigmaE
            : noiseSigmaBound;
        electrons.vx[i] =
          electrons.vx[i] * damping +
          (sigma > 0 ? sigma * rng.gaussian() : 0);
        electrons.vy[i] =
          electrons.vy[i] * damping +
          (sigma > 0 ? sigma * rng.gaussian() : 0);
      } else if (dampFreeElectrons && b === 0) {
        electrons.vx[i] =
          electrons.vx[i] * damping +
          (noiseSigmaE > 0 ? noiseSigmaE * freeRng.gaussian() : 0);
        electrons.vy[i] =
          electrons.vy[i] * damping +
          (noiseSigmaE > 0 ? noiseSigmaE * freeRng.gaussian() : 0);
      }
    }
  }
}
