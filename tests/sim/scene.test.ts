import { describe, test, expect } from 'vitest';
import {
  MaterialCode,
  MATERIALS,
  isBonded,
  resetMaterialsToDefault,
  updateMaterialSpec,
} from '../../src/sim/materials.js';
import { DEFAULT_FERMI_PRESSURE } from '../../src/sim/world.js';
import {
  createScene,
  paintRect,
  siteMaterial,
  materialAt,
  effectiveOffset,
  computeMaxFreeDensity,
} from '../../src/sim/scene.js';

describe('materials and scene painting', () => {
  test('paintRect is half-open and clipped', () => {
    const s = createScene(10, 5, 1);
    paintRect(s, 8, 3, 20, 20, MaterialCode.Metal);
    expect(siteMaterial(s, 8, 3)).toBe(MaterialCode.Metal);
    expect(siteMaterial(s, 9, 4)).toBe(MaterialCode.Metal);
    expect(siteMaterial(s, 7, 3)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(s, 10, 4)).toBe(MaterialCode.Vacuum); // out of bounds
  });

  test('materialAt maps world coords to sites', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 1, 2, 2, 3, MaterialCode.Silicon);
    expect(materialAt(s, 1.99, 2.01)).toBe(MaterialCode.Silicon);
    expect(materialAt(s, 2.0, 2.5)).toBe(MaterialCode.Vacuum);
  });

  test('every material with a nucleus is neutral in isolation', () => {
    for (const m of Object.values(MATERIALS)) {
      if (m.hasNucleus) {
        expect(m.coreCharge).toBe(m.valence);
      }
    }
  });

  test('open switch raises its energy offset', () => {
    const s = createScene(1, 1, 1);
    expect(effectiveOffset(s, MaterialCode.Switch)).toBe(0);
    s.switchOpen = true;
    expect(effectiveOffset(s, MaterialCode.Switch)).toBe(6.0);
  });

  test('createScene initializes default state correctly', () => {
    const s = createScene(8, 6, 42);
    expect(s.width).toBe(8);
    expect(s.height).toBe(6);
    expect(s.seed).toBe(42);
    expect(s.materials.length).toBe(48);
    expect(s.materials.every((byte) => byte === MaterialCode.Vacuum)).toBe(true);
    expect(s.source).toEqual({ voltage: 0, on: false });
    expect(s.switchOpen).toBe(false);
    expect(s.fieldBoundary).toBe('absorbing');
  });

  test('siteMaterial returns Vacuum for out-of-bounds coordinates', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Metal);
    expect(siteMaterial(s, -1, 0)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(s, 0, -1)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(s, 4, 0)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(s, 0, 4)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(s, 2, 2)).toBe(MaterialCode.Metal);
  });

  test('materialAt handles negative and boundary coordinates', () => {
    const s = createScene(3, 3, 1);
    paintRect(s, 0, 0, 1, 1, MaterialCode.Metal);
    expect(materialAt(s, -0.01, 0.5)).toBe(MaterialCode.Vacuum);
    expect(materialAt(s, 0.5, -0.01)).toBe(MaterialCode.Vacuum);
    expect(materialAt(s, 0.0, 0.0)).toBe(MaterialCode.Metal);
    expect(materialAt(s, 0.999, 0.999)).toBe(MaterialCode.Metal);
    expect(materialAt(s, 1.0, 0.5)).toBe(MaterialCode.Vacuum);
  });

  test('paintRect handles clipping from negative coordinates and out of bounds', () => {
    const s = createScene(5, 5, 1);
    paintRect(s, -2, -2, 2, 2, MaterialCode.Insulator);
    expect(siteMaterial(s, 0, 0)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(s, 1, 1)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(s, 2, 2)).toBe(MaterialCode.Vacuum);

    // Completely out-of-bounds painting should not alter scene
    paintRect(s, 10, 10, 20, 20, MaterialCode.Donor);
    expect(siteMaterial(s, 4, 4)).toBe(MaterialCode.Vacuum);

    // Empty interval [2, 2)
    paintRect(s, 2, 2, 2, 3, MaterialCode.Acceptor);
    expect(siteMaterial(s, 2, 2)).toBe(MaterialCode.Vacuum);
  });

  test('effectiveOffset returns correct offset for all materials', () => {
    const s = createScene(2, 2, 1);
    expect(effectiveOffset(s, MaterialCode.Vacuum)).toBe(6.0);
    expect(effectiveOffset(s, MaterialCode.Metal)).toBe(0);
    expect(effectiveOffset(s, MaterialCode.Insulator)).toBe(14.0);
    expect(effectiveOffset(s, MaterialCode.Silicon)).toBe(1.35);
    expect(effectiveOffset(s, MaterialCode.Donor)).toBe(0.05);
    expect(effectiveOffset(s, MaterialCode.Acceptor)).toBe(2.65);
    expect(effectiveOffset(s, MaterialCode.ContactPlus)).toBe(0);
    expect(effectiveOffset(s, MaterialCode.ContactMinus)).toBe(0);

    // Switch closed
    expect(effectiveOffset(s, MaterialCode.Switch)).toBe(0);
    // Switch open
    s.switchOpen = true;
    expect(effectiveOffset(s, MaterialCode.Switch)).toBe(6.0);
  });

  test('isBonded reflects bondStiffness > 0', () => {
    expect(isBonded(MaterialCode.Vacuum)).toBe(false);
    expect(isBonded(MaterialCode.Metal)).toBe(false);
    expect(isBonded(MaterialCode.ContactPlus)).toBe(false);
    expect(isBonded(MaterialCode.ContactMinus)).toBe(false);
    expect(isBonded(MaterialCode.Switch)).toBe(false);

    expect(isBonded(MaterialCode.Insulator)).toBe(true);
    expect(isBonded(MaterialCode.Silicon)).toBe(true);
    expect(isBonded(MaterialCode.Donor)).toBe(true);
    expect(isBonded(MaterialCode.Acceptor)).toBe(true);
  });

  test('MATERIALS table contains exact specified values for all materials', () => {
    expect(MATERIALS[MaterialCode.Vacuum]).toEqual({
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
    });
    expect(MATERIALS[MaterialCode.Metal]).toEqual({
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
    });
    expect(MATERIALS[MaterialCode.Insulator]).toEqual({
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
    });
    expect(MATERIALS[MaterialCode.Silicon]).toEqual({
      code: MaterialCode.Silicon,
      hasNucleus: true,
      coreCharge: 4,
      valence: 4,
      valenceElectrons: 1,
      bondSlots: 1,
      bondStiffness: 2.2,
      freeingEnergy: 2.7,
      bindingEnergy: 2.7,
      energyOffset: 1.35,
    });
    expect(MATERIALS[MaterialCode.Donor]).toEqual({
      code: MaterialCode.Donor,
      hasNucleus: true,
      coreCharge: 5,
      valence: 5,
      valenceElectrons: 2,
      bondSlots: 1,
      bondStiffness: 2.2,
      freeingEnergy: 2.7,
      bindingEnergy: 2.7,
      energyOffset: 0.05,
    });
    expect(MATERIALS[MaterialCode.Acceptor]).toEqual({
      code: MaterialCode.Acceptor,
      hasNucleus: true,
      coreCharge: 3,
      valence: 3,
      valenceElectrons: 0,
      bondSlots: 1,
      bondStiffness: 2.2,
      freeingEnergy: 2.7,
      bindingEnergy: 2.7,
      energyOffset: 2.65,
    });
    expect(MATERIALS[MaterialCode.ContactPlus]).toEqual({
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
    });
    expect(MATERIALS[MaterialCode.ContactMinus]).toEqual({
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
    });
    expect(MATERIALS[MaterialCode.Switch]).toEqual({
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
    });
  });

  test('updateMaterialSpec co-updates energyOffset by species without an explicit override', () => {
    resetMaterialsToDefault();
    try {
      updateMaterialSpec(MaterialCode.Silicon, { bindingEnergy: 2.0 });
      expect(MATERIALS[MaterialCode.Silicon].energyOffset).toBe(1.0);
      updateMaterialSpec(MaterialCode.Acceptor, { bindingEnergy: 2.0 });
      expect(MATERIALS[MaterialCode.Acceptor].energyOffset).toBeCloseTo(1.95, 12);
      updateMaterialSpec(MaterialCode.Donor, { bindingEnergy: 2.0 });
      expect(MATERIALS[MaterialCode.Donor].energyOffset).toBe(0.05);
      updateMaterialSpec(MaterialCode.Insulator, { bindingEnergy: 4.5 });
      expect(MATERIALS[MaterialCode.Insulator].energyOffset).toBeCloseTo(
        DEFAULT_FERMI_PRESSURE + 0.5 * 4.5,
        12,
      );
      updateMaterialSpec(MaterialCode.Silicon, { bindingEnergy: 2.0, energyOffset: 3.5 });
      expect(MATERIALS[MaterialCode.Silicon].energyOffset).toBe(3.5);
    } finally {
      resetMaterialsToDefault();
    }
  });
});

describe('computeMaxFreeDensity', () => {
  test('Donor-only scene returns the excess free-electron density', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Donor);
    expect(computeMaxFreeDensity(s)).toBe(1);
  });

  test('Silicon-only scene returns zero free carriers', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Silicon);
    expect(computeMaxFreeDensity(s)).toBe(0);
  });

  test('Metal patched to valenceElectrons = 4 returns 4', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 0, 0, 4, 4, MaterialCode.Metal);
    try {
      updateMaterialSpec(MaterialCode.Metal, { valenceElectrons: 4 });
      expect(computeMaxFreeDensity(s)).toBe(4);
    } finally {
      resetMaterialsToDefault();
    }
  });
});
