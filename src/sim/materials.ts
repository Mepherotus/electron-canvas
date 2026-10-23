/**
 * @module src/sim/materials.ts — Defines the static material codes and microscopic physical property table for all 2D lattice species.
 * @scope Owns `MaterialCode`, `Material`, `MATERIALS`, `materialOf`, and `isBonded`.
 * @anti-scope Must never hold mutable simulation state; must never import engine, field, UI, or WebGPU modules; must never define macroscopic resistivity or dielectric permittivity constants.
 * @invariants
 * - THE materials module SHALL maintain a 9-entry frozen `MATERIALS` table indexed 0..8 matching `MaterialCode` enum values (`Vacuum` through `Switch`).
 * - THE materials module SHALL ensure `coreCharge === valence` for neutral bulk materials (`Metal`, `Insulator`, `Silicon`, `ContactPlus`, `ContactMinus`, `Switch`) so initial lattice population is charge-neutral.
 * - WHEN `isBonded(code)` is queried, THE materials module SHALL return `true` if and only if `MATERIALS[code].bondStiffness > 0` (`Insulator`, `Silicon`, `Donor`, `Acceptor`).
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 */

export enum MaterialCode {
  Vacuum = 0,
  Metal = 1,
  Insulator = 2,
  Silicon = 3,
  Donor = 4,
  Acceptor = 5,
  ContactPlus = 6,
  Contact = 6,
  ContactMinus = 7,
  Switch = 8,
}

export interface Material {
  code: MaterialCode;
  hasNucleus: boolean;
  coreCharge: number;
  valence: number;
  bondStiffness: number;
  freeingEnergy: number;
  energyOffset: number;
}

export const MATERIALS: Record<MaterialCode, Material> = {
  [MaterialCode.Vacuum]: {
    code: MaterialCode.Vacuum,
    hasNucleus: false,
    coreCharge: 0,
    valence: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    energyOffset: 6.0,
  },
  [MaterialCode.Metal]: {
    code: MaterialCode.Metal,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    bondStiffness: 0,
    freeingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.Insulator]: {
    code: MaterialCode.Insulator,
    hasNucleus: true,
    coreCharge: 4,
    valence: 4,
    bondStiffness: 4.0,
    freeingEnergy: 5.0,
    energyOffset: 4.0,
  },
  [MaterialCode.Silicon]: {
    code: MaterialCode.Silicon,
    hasNucleus: true,
    coreCharge: 4,
    valence: 4,
    bondStiffness: 2.0,
    freeingEnergy: 1.5,
    energyOffset: 1.0,
  },
  [MaterialCode.Donor]: {
    code: MaterialCode.Donor,
    hasNucleus: true,
    coreCharge: 5,
    valence: 5,
    bondStiffness: 2.0,
    freeingEnergy: 1.5,
    energyOffset: 1.0,
  },
  [MaterialCode.Acceptor]: {
    code: MaterialCode.Acceptor,
    hasNucleus: true,
    coreCharge: 3,
    valence: 3,
    bondStiffness: 2.0,
    freeingEnergy: 1.5,
    energyOffset: 1.0,
  },
  [MaterialCode.ContactPlus]: {
    code: MaterialCode.ContactPlus,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    bondStiffness: 0,
    freeingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.ContactMinus]: {
    code: MaterialCode.ContactMinus,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    bondStiffness: 0,
    freeingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.Switch]: {
    code: MaterialCode.Switch,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    bondStiffness: 0,
    freeingEnergy: 0,
    energyOffset: 0,
  },
};

/**
 * Returns true if the material has valence bonds (bondStiffness > 0).
 */
export function isBonded(m: MaterialCode): boolean {
  return (MATERIALS[m]?.bondStiffness ?? 0) > 0;
}
