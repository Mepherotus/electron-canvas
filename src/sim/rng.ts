// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/rng.ts — Provides a deterministic seeded pseudo-random number generator for deterministic scene setup.
 * @scope Owns `Rng` state (`state`, `hasNormal`, `nextNormal`) implementing Mulberry32 uniform generation and Box-Muller Gaussian sampling.
 * @anti-scope Must never call `Math.random()` or non-deterministic platform entropy sources; must never import external modules.
 * @invariants
 * - THE rng module SHALL produce bit-for-bit identical uniform sequences in `[0, 1)` across all platforms when initialized with the same 32-bit integer `seed`.
 * - WHEN `normal()` is called, THE rng module SHALL generate standard normal variates (`mean = 0`, `variance = 1`) via the Box-Muller transform and cache the paired sin/cos sample.
 * - IF `u1` in `normal()` evaluates to `<= 1e-12`, THEN THE rng module SHALL resample `u1` to prevent `Math.log(0)` singularities.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */
export class Rng {
  private state: number;
  private hasNormal: boolean = false;
  private nextNormal: number = 0;

  constructor(seed: number) {
    this.state = seed | 0;
  }

  /**
   * Returns a uniform pseudo-random number in [0, 1).
   */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Returns a uniform random integer in [0, n).
   */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /**
   * Returns a standard normally distributed random number (mean 0, variance 1)
   * using the Box–Muller transform.
   */
  normal(): number {
    if (this.hasNormal) {
      this.hasNormal = false;
      return this.nextNormal;
    }

    let u = this.next();
    while (u <= 0) {
      u = this.next();
    }
    const v = this.next();
    const radius = Math.sqrt(-2.0 * Math.log(u));
    const theta = 2.0 * Math.PI * v;
    this.nextNormal = radius * Math.sin(theta);
    this.hasNormal = true;
    return radius * Math.cos(theta);
  }

  /**
   * Alias for next() returning uniform pseudo-random number in [0, 1).
   */
  uniform(): number {
    return this.next();
  }

  /**
   * Alias for normal() returning standard normal variate.
   */
  gaussian(): number {
    return this.normal();
  }
}
