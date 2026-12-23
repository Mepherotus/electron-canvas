// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/particles.ts — Provides Structure-of-Arrays (SoA) TypedArray storage containers for simulation electrons and lattice nuclei.
 * @scope Owns `ElectronBoundState`, `Electrons` (`x`, `y`, `vx`, `vy`, `bound`, `slot`) and `Nuclei` (`x`, `y`, `vx`, `vy`, `siteX`, `siteY`, `charge`, `mass`, `site`, `contactShielded`) classes and capacity doubling growth logic.
 * @anti-scope Must never import physics, UI, or WebGPU modules; must never represent particles as individual heap-allocated JavaScript objects; must never store positive mobile hole particles in `Electrons`.
 * @invariants
 * - THE particles module SHALL encode electron binding states strictly as `bound === 0` (free conduction), `bound === 1` (bound to a valence slot), or `bound === 2` (dormant electrode reservoir).
 * - WHILE an electron is free (`bound === 0`) or in the reservoir (`bound === 2`), THE particles module SHALL maintain `slot[i] === -1`.
 * - IF `add(...)` is called when `count === capacity`, THEN THE particles module SHALL reallocate all underlying TypedArrays to `max(1, capacity * 2)` while preserving existing element values.
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 */

export const enum ElectronBoundState {
  Free = 0,
  Bound = 1,
  Inactive = 2,
}

export class Electrons {
  count: number;
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  bound: Uint8Array;
  slot: Int32Array; // -1 when free

  constructor(capacity: number) {
    const cap = Math.max(0, Math.floor(capacity));
    this.count = 0;
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.vx = new Float64Array(cap);
    this.vy = new Float64Array(cap);
    this.bound = new Uint8Array(cap);
    this.slot = new Int32Array(cap);
  }

  /**
   * Adds an electron with initial position and velocity.
   * By default, the electron is free (bound = 0, slot = -1).
   * Returns the index of the newly added electron.
   */
  add(x: number, y: number, vx: number, vy: number): number {
    this.ensureCapacity(this.count + 1);
    const idx = this.count++;
    this.x[idx] = x;
    this.y[idx] = y;
    this.vx[idx] = vx;
    this.vy[idx] = vy;
    this.bound[idx] = ElectronBoundState.Free;
    this.slot[idx] = -1;
    return idx;
  }

  private ensureCapacity(minCapacity: number): void {
    if (minCapacity <= this.x.length) return;
    const newCap = Math.max(minCapacity, Math.max(16, this.x.length * 2));

    const newX = new Float64Array(newCap);
    newX.set(this.x);
    this.x = newX;

    const newY = new Float64Array(newCap);
    newY.set(this.y);
    this.y = newY;

    const newVx = new Float64Array(newCap);
    newVx.set(this.vx);
    this.vx = newVx;

    const newVy = new Float64Array(newCap);
    newVy.set(this.vy);
    this.vy = newVy;

    const newBound = new Uint8Array(newCap);
    newBound.set(this.bound);
    this.bound = newBound;

    const newSlot = new Int32Array(newCap);
    newSlot.set(this.slot);
    this.slot = newSlot;
  }
}

export class Nuclei {
  count: number;
  x: Float64Array;
  y: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  siteX: Float64Array;
  siteY: Float64Array;
  charge: Float64Array;
  mass: Float64Array;
  site: Int32Array;
  contactShielded: Uint8Array;

  constructor(capacity: number) {
    const cap = Math.max(0, Math.floor(capacity));
    this.count = 0;
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.vx = new Float64Array(cap);
    this.vy = new Float64Array(cap);
    this.siteX = new Float64Array(cap);
    this.siteY = new Float64Array(cap);
    this.charge = new Float64Array(cap);
    this.mass = new Float64Array(cap);
    this.site = new Int32Array(cap);
    this.contactShielded = new Uint8Array(cap);
  }

  /**
   * Adds a lattice nucleus for site (siteI, siteJ).
   * Rest position is the site centre: (siteI + 0.5, siteJ + 0.5).
   * Initial position is at rest position, with zero initial velocity.
   * Returns the index of the newly added nucleus.
   */
  add(
    siteI: number,
    siteJ: number,
    charge: number,
    mass: number,
    width: number,
  ): number {
    this.ensureCapacity(this.count + 1);
    const idx = this.count++;
    const cx = siteI + 0.5;
    const cy = siteJ + 0.5;

    this.siteX[idx] = cx;
    this.siteY[idx] = cy;
    this.x[idx] = cx;
    this.y[idx] = cy;
    this.vx[idx] = 0;
    this.vy[idx] = 0;
    this.charge[idx] = charge;
    this.mass[idx] = mass;
    this.site[idx] = siteJ * width + siteI;
    this.contactShielded[idx] = 0;

    return idx;
  }

  private ensureCapacity(minCapacity: number): void {
    if (minCapacity <= this.x.length) return;
    const newCap = Math.max(minCapacity, Math.max(16, this.x.length * 2));

    const newX = new Float64Array(newCap);
    newX.set(this.x);
    this.x = newX;

    const newY = new Float64Array(newCap);
    newY.set(this.y);
    this.y = newY;

    const newVx = new Float64Array(newCap);
    newVx.set(this.vx);
    this.vx = newVx;

    const newVy = new Float64Array(newCap);
    newVy.set(this.vy);
    this.vy = newVy;

    const newSiteX = new Float64Array(newCap);
    newSiteX.set(this.siteX);
    this.siteX = newSiteX;

    const newSiteY = new Float64Array(newCap);
    newSiteY.set(this.siteY);
    this.siteY = newSiteY;

    const newCharge = new Float64Array(newCap);
    newCharge.set(this.charge);
    this.charge = newCharge;

    const newMass = new Float64Array(newCap);
    newMass.set(this.mass);
    this.mass = newMass;

    const newSite = new Int32Array(newCap);
    newSite.set(this.site);
    this.site = newSite;

    const newContactShielded = new Uint8Array(newCap);
    newContactShielded.set(this.contactShielded);
    this.contactShielded = newContactShielded;
  }
}
