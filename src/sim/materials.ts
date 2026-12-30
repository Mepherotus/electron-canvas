// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/sim/materials.ts — Defines the material codes and parameterized microscopic physical property table for all 2D lattice species.
 * @scope Owns `MaterialCode`, `Material`, `DEFAULT_MATERIALS`, `MATERIALS`, `isBonded`, `updateMaterialSpec`, and `resetMaterialsToDefault`, including the F4-A homojunction energy-offset co-update.
 * @anti-scope Must never hold simulation particle/field arrays; must never import engine, field, UI, or WebGPU modules; must never define macroscopic resistivity or dielectric permittivity constants.
 * @invariants
 * - THE materials module SHALL maintain a 9-entry `MATERIALS` table indexed 0..8 matching `MaterialCode` enum values (`Vacuum` through `Switch`), parameterized by active-shell `valenceElectrons`, `bondSlots`, and `bindingEnergy`.
 * - THE materials module SHALL ensure `coreCharge === valence` for all lattice materials with nuclei so initial lattice population is charge-neutral.
 * - THE materials module SHALL keep `freeingEnergy === bindingEnergy` for every bonded species (`Silicon`, `Donor`, `Acceptor`: `2.70`; `Insulator`: `22.0`) so the Option S orbital well depth is the single ionization energy scale, and SHALL keep `Silicon == Donor == Acceptor` at `bondStiffness: 2.20` with equilibrium offsets `1.35 / 0.05 / 2.65`.
 * - THE materials module SHALL calibrate `DEFAULT_MATERIALS[MaterialCode.Insulator]` to `bondStiffness: 1.35`, `freeingEnergy: 22.0`, `bindingEnergy: 22.0`, `energyOffset: 14.0` so a single active-shell bond per site yields bulk `eps_r(0) = 1 + q^2 / (eps0 * k) = 1.741` and saddle field `q E_crit = sqrt(k * Eb / e) = 3.305 V/site`.
 * - WHEN `isBonded(code)` is queried, THE materials module SHALL return `true` if and only if `MATERIALS[code].bondSlots > 0 && MATERIALS[code].bondStiffness > 0`.
 * - WHEN `updateMaterialSpec(code, patch)` or `resetMaterialsToDefault(code)` is called, THE materials module SHALL deterministically update or restore `MATERIALS[code]` in-place, co-updating `energyOffset` by species when `bindingEnergy`/`freeingEnergy` changes on a bonded material without an explicit `energyOffset` (`DEFAULT_FERMI_PRESSURE + 0.5 * Eb` for `Eb >= 3.5`, `0.05` for donors, `max(0.05, Eb - 0.05)` for acceptors, `0.5 * Eb` for intrinsic hosts).
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 */

import { DEFAULT_FERMI_PRESSURE } from './world.js';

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
  /** Number of active-shell valence electrons spawned per active site (`1` for Metal/Contact/Silicon/Insulator, `2` for Donor, `0` for Acceptor). */
  valenceElectrons: number;
  /** Number of covalent orbital bond slots per active site (`0` for Metal/Contact/Switch/Vacuum, `1` for active-shell Silicon/Donor/Acceptor/Insulator). */
  bondSlots: number;
  bondStiffness: number;
  freeingEnergy: number;
  /** Energy threshold required to liberate a bound electron into the conduction band (`0` for metals, `2.70` for semiconductors, `22.0` for insulators). */
  bindingEnergy: number;
  energyOffset: number;
}

export type MaterialPatch = Partial<
  Pick<
    Material,
    | 'hasNucleus'
    | 'coreCharge'
    | 'valence'
    | 'valenceElectrons'
    | 'bondSlots'
    | 'bondStiffness'
    | 'freeingEnergy'
    | 'bindingEnergy'
    | 'energyOffset'
  >
>;

export const DEFAULT_MATERIALS: Readonly<Record<MaterialCode, Readonly<Material>>> = {
  [MaterialCode.Vacuum]: {
    code: MaterialCode.Vacuum,
    hasNucleus: false,
    coreCharge: 0,
    valence: 0,
    valenceElectrons: 0,
    bondSlots: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    bindingEnergy: 0,
    energyOffset: 6.0,
  },
  [MaterialCode.Metal]: {
    code: MaterialCode.Metal,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    valenceElectrons: 1,
    bondSlots: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    bindingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.Insulator]: {
    code: MaterialCode.Insulator,
    hasNucleus: true,
    coreCharge: 4,
    valence: 4,
    valenceElectrons: 1,
    bondSlots: 1,
    bondStiffness: 1.35,
    freeingEnergy: 22.0,
    bindingEnergy: 22.0,
    energyOffset: 14.0,
  },
  [MaterialCode.Silicon]: {
    code: MaterialCode.Silicon,
    hasNucleus: true,
    coreCharge: 4,
    valence: 4,
    valenceElectrons: 1,
    bondSlots: 1,
    bondStiffness: 2.20,
    freeingEnergy: 2.70,
    bindingEnergy: 2.70,
    energyOffset: 1.35,
  },
  [MaterialCode.Donor]: {
    code: MaterialCode.Donor,
    hasNucleus: true,
    coreCharge: 5,
    valence: 5,
    valenceElectrons: 2,
    bondSlots: 1,
    bondStiffness: 2.20,
    freeingEnergy: 2.70,
    bindingEnergy: 2.70,
    energyOffset: 0.05,
  },
  [MaterialCode.Acceptor]: {
    code: MaterialCode.Acceptor,
    hasNucleus: true,
    coreCharge: 3,
    valence: 3,
    valenceElectrons: 0,
    bondSlots: 1,
    bondStiffness: 2.20,
    freeingEnergy: 2.70,
    bindingEnergy: 2.70,
    energyOffset: 2.65,
  },
  [MaterialCode.ContactPlus]: {
    code: MaterialCode.ContactPlus,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    valenceElectrons: 1,
    bondSlots: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    bindingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.ContactMinus]: {
    code: MaterialCode.ContactMinus,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    valenceElectrons: 1,
    bondSlots: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    bindingEnergy: 0,
    energyOffset: 0,
  },
  [MaterialCode.Switch]: {
    code: MaterialCode.Switch,
    hasNucleus: true,
    coreCharge: 1,
    valence: 1,
    valenceElectrons: 1,
    bondSlots: 0,
    bondStiffness: 0,
    freeingEnergy: 0,
    bindingEnergy: 0,
    energyOffset: 0,
  },
};

export const MATERIALS: Record<MaterialCode, Material> = {
  [MaterialCode.Vacuum]: { ...DEFAULT_MATERIALS[MaterialCode.Vacuum] },
  [MaterialCode.Metal]: { ...DEFAULT_MATERIALS[MaterialCode.Metal] },
  [MaterialCode.Insulator]: { ...DEFAULT_MATERIALS[MaterialCode.Insulator] },
  [MaterialCode.Silicon]: { ...DEFAULT_MATERIALS[MaterialCode.Silicon] },
  [MaterialCode.Donor]: { ...DEFAULT_MATERIALS[MaterialCode.Donor] },
  [MaterialCode.Acceptor]: { ...DEFAULT_MATERIALS[MaterialCode.Acceptor] },
  [MaterialCode.ContactPlus]: { ...DEFAULT_MATERIALS[MaterialCode.ContactPlus] },
  [MaterialCode.ContactMinus]: { ...DEFAULT_MATERIALS[MaterialCode.ContactMinus] },
  [MaterialCode.Switch]: { ...DEFAULT_MATERIALS[MaterialCode.Switch] },
};

/**
 * Updates the runtime material specification for `code` in-place and returns the updated descriptor.
 * Keeps active-shell parameters (`valenceElectrons`, `bondSlots`, `bindingEnergy`) and legacy fields
 * (`coreCharge`, `valence`, `bondStiffness`, `freeingEnergy`) consistent.
 */
export function updateMaterialSpec(code: MaterialCode, patch: MaterialPatch): Material {
  const mat = MATERIALS[code];
  if (!mat) {
    throw new Error(`Unknown MaterialCode: ${String(code)}`);
  }

  if (patch.hasNucleus !== undefined) {
    mat.hasNucleus = Boolean(patch.hasNucleus);
  }
  if (patch.energyOffset !== undefined) {
    mat.energyOffset = Number(patch.energyOffset);
  }

  if (patch.bindingEnergy !== undefined) {
    mat.bindingEnergy = Math.max(0, Number(patch.bindingEnergy));
    if (patch.freeingEnergy === undefined) {
      mat.freeingEnergy = mat.bindingEnergy;
    }
  }
  if (patch.freeingEnergy !== undefined) {
    mat.freeingEnergy = Math.max(0, Number(patch.freeingEnergy));
    if (patch.bindingEnergy === undefined) {
      mat.bindingEnergy = mat.freeingEnergy;
    }
  }

  if (patch.valenceElectrons !== undefined) {
    mat.valenceElectrons = Math.max(0, Math.round(Number(patch.valenceElectrons)));
  }

  if (patch.bondSlots !== undefined) {
    mat.bondSlots = Math.max(0, Math.round(Number(patch.bondSlots)));
    if (mat.bondSlots === 0 && patch.bondStiffness === undefined) {
      mat.bondStiffness = 0;
    } else if (mat.bondSlots > 0 && patch.bondStiffness === undefined && mat.bondStiffness <= 0) {
      mat.bondStiffness = mat.bindingEnergy >= 3.0 ? 4.0 : 2.0;
    }
  }

  if (
    patch.energyOffset === undefined &&
    (patch.bindingEnergy !== undefined || patch.freeingEnergy !== undefined) &&
    mat.bondSlots > 0
  ) {
    if (mat.bindingEnergy >= 3.5) {
      mat.energyOffset = DEFAULT_FERMI_PRESSURE + 0.5 * mat.bindingEnergy;
    } else if (mat.valenceElectrons > mat.bondSlots) {
      mat.energyOffset = 0.05;
    } else if (mat.valenceElectrons < mat.bondSlots) {
      mat.energyOffset = Math.max(0.05, mat.bindingEnergy - 0.05);
    } else {
      mat.energyOffset = 0.5 * mat.bindingEnergy;
    }
  }

  if (patch.bondStiffness !== undefined) {
    mat.bondStiffness = Math.max(0, Number(patch.bondStiffness));
  }

  if (patch.coreCharge !== undefined || patch.valence !== undefined) {
    const q =
      patch.coreCharge !== undefined
        ? Math.max(0, Math.round(Number(patch.coreCharge)))
        : Math.max(0, Math.round(Number(patch.valence)));
    mat.coreCharge = patch.coreCharge !== undefined ? Math.max(0, Math.round(Number(patch.coreCharge))) : q;
    mat.valence = patch.valence !== undefined ? Math.max(0, Math.round(Number(patch.valence))) : q;
  } else if (patch.valenceElectrons !== undefined || patch.bondSlots !== undefined || patch.hasNucleus !== undefined) {
    const q = mat.hasNucleus ? (mat.bondSlots > 0 ? 3 + mat.valenceElectrons : mat.valenceElectrons) : 0;
    mat.coreCharge = q;
    mat.valence = q;
  }

  return mat;
}

/**
 * Resets one material (or all materials when `code` is omitted) to canonical defaults.
 */
export function resetMaterialsToDefault(code?: MaterialCode): void {
  if (code !== undefined) {
    const def = DEFAULT_MATERIALS[code];
    if (def && MATERIALS[code]) {
      Object.assign(MATERIALS[code], def);
    }
    return;
  }
  for (let c = 0; c <= 8; c++) {
    const mc = c as MaterialCode;
    Object.assign(MATERIALS[mc], DEFAULT_MATERIALS[mc]);
  }
}

/**
 * Returns true if the material has valence bonds (bondSlots > 0 and bondStiffness > 0).
 */
export function isBonded(m: MaterialCode): boolean {
  const mat = MATERIALS[m];
  return Boolean(mat && mat.bondSlots > 0 && mat.bondStiffness > 0);
}
