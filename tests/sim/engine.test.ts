import { describe, test, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { StabilityError, resolveWorldSettings } from '../../src/sim/world.js';
import { regionTemperature } from '../../src/sim/diagnostics.js';
import { metalBlockScene, meanBoundDisplacementX } from './helpers.js';

describe('Engine orchestration, thermostat, and energy accounting', () => {
  test('rejects unstable settings', () => {
    const s = createScene(10, 10, 1);
    paintRect(s, 2, 2, 8, 8, MaterialCode.Metal);
    expect(() => new Engine(s, { dt: 0.1 })).toThrow(StabilityError);
  });

  test('empty scene steps', () => {
    const e = new Engine(createScene(8, 8, 1));
    e.run(50);
    expect(e.electrons.count).toBe(0);
    expect(e.energy().total).toBe(0);
  });

  test('charge is exactly conserved', () => {
    const e = new Engine(metalBlockScene());
    const q0 = e.totalCharge();
    e.run(1000);
    expect(e.totalCharge()).toBe(q0);
  });

  test('energy drift < 2% in a closed box without thermostat', () => {
    const s = metalBlockScene();
    s.fieldBoundary = 'conducting'; // 10×10 metal in 20×20 vacuum
    const e = new Engine(s, { heatExchangeRate: 0 });
    const E0 = e.energy().total;
    e.run(2000);
    expect(Math.abs(e.energy().total / E0 - 1)).toBeLessThan(0.02);
  });

  test('deterministic per seed', () => {
    const a = new Engine(metalBlockScene(7)),
      b = new Engine(metalBlockScene(7)),
      c = new Engine(metalBlockScene(8));
    a.run(500);
    b.run(500);
    c.run(500);
    expect(a.stateHash()).toBe(b.stateHash());
    expect(a.stateHash()).not.toBe(c.stateHash());
  });

  test('thermostat relaxes lattice to surroundings', () => {
    const e = new Engine(metalBlockScene());
    e.setSurroundingsTemperature(0.8);
    e.warmup(6000);
    expect(
      Math.abs(
        regionTemperature(e.nuclei, { x0: 5, y0: 5, x1: 15, y1: 15 }) - 0.8,
      ),
    ).toBeLessThan(0.1);
  });

  test('dielectric polarizes linearly, opposite to field', () => {
    const s = createScene(12, 12, 1);
    paintRect(s, 2, 2, 10, 10, MaterialCode.Insulator);
    const d = (E: number) => {
      const e = new Engine(s, { surroundingsTemperature: 0.01 });
      e.warmup(3000, 0.2);
      e.setExternalField(E, 0);
      e.warmup(3000, 0.2);
      return meanBoundDisplacementX(e);
    };
    const d1 = d(0.02),
      d2 = d(0.04);
    expect(d1).toBeLessThan(0);
    expect(d2 / d1).toBeGreaterThan(1.8);
    expect(d2 / d1).toBeLessThan(2.2);
  });

  test('setSwitchOpen(open) toggles scene.switchOpen without teleporting electrons', () => {
    const s = createScene(8, 4, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal);
    paintRect(s, 2, 1, 3, 2, MaterialCode.Switch);
    paintRect(s, 3, 1, 4, 2, MaterialCode.Metal);
    s.switchOpen = false;

    const e = new Engine(s);
    const idxExtra = e.electrons.add(2.2, 1.5, 1.5, -0.8);
    const origCount = e.electrons.count;

    // Open switch
    e.setSwitchOpen(true);
    expect(e.scene.switchOpen).toBe(true);

    // Natural physics: electrons remain undisturbed at their exact positions and velocities
    expect(e.electrons.count).toBe(origCount);
    expect(e.electrons.x[idxExtra]).toBe(2.2);
    expect(e.electrons.y[idxExtra]).toBe(1.5);
    expect(e.electrons.vx[idxExtra]).toBe(1.5);
    expect(e.electrons.vy[idxExtra]).toBe(-0.8);

    // Close switch
    e.setSwitchOpen(false);
    expect(e.scene.switchOpen).toBe(false);
    expect(e.electrons.count).toBe(origCount);
  });

  test('syncWorldParams updates physical constants without resetting electrons or time', () => {
    const s = metalBlockScene();
    const e = new Engine(s);
    e.run(10);
    const origCount = e.electrons.count;
    const origX = e.electrons.x[0];
    const origTime = e.time;

    e.syncWorldParams({
      ...e.world,
      c: 12,
      heatExchangeRate: 0.05,
      fermiPressure: 0.2,
    });

    expect(e.world.c).toBe(12);
    expect(e.grid.c).toBe(12);
    expect(e.world.heatExchangeRate).toBe(0.05);
    expect(e.world.fermiPressure).toBe(0.2);
    expect(e.electrons.count).toBe(origCount);
    expect(e.electrons.x[0]).toBe(origX);
    expect(e.time).toBe(origTime);
  });

  test('resolves explicit solver regime properties on construction and syncWorldParams', () => {
    const s = metalBlockScene();
    const eDefault = new Engine(s);
    expect(eDefault.world.dampedWall).toBe(false);
    expect(eDefault.world.mirrorBoundaryCore).toBe(false);
    expect(eDefault.world.wallRestitution).toBe(1.0);
    expect(eDefault.world.ribbonTransfer).toBe(false);
    expect(eDefault.world.dirichletRelaxation).toBe(false);
    expect(eDefault.world.junctionBarriers).toBe(false);

    const eCustom = new Engine(s, {
      coreRadius: 0.5,
      wallRestitution: 0.75,
      ribbonTransfer: false,
    });
    expect(eCustom.world.dampedWall).toBe(true);
    expect(eCustom.world.mirrorBoundaryCore).toBe(true);
    expect(eCustom.world.wallRestitution).toBe(0.75);
    expect(eCustom.world.ribbonTransfer).toBe(false);
    expect(eCustom.world.dirichletRelaxation).toBe(true);
    expect(eCustom.world.junctionBarriers).toBe(true);

    eCustom.syncWorldParams({
      ...eCustom.world,
      dampedWall: false,
    });
    expect(eCustom.world.dampedWall).toBe(false);
    expect(eCustom.world.wallRestitution).toBe(0.75); // preserved explicit override

    eCustom.syncWorldParams(resolveWorldSettings({ dampedWall: false }));
    expect(eCustom.world.dampedWall).toBe(false);
    expect(eCustom.world.wallRestitution).toBe(1.0); // defaulted from dampedWall: false
  });

  test('wallRestitution scales bounce velocity during stagePush', () => {
    const s = createScene(4, 4, 1);
    paintRect(s, 1, 1, 2, 2, MaterialCode.Metal);
    const e = new Engine(s, {
      dampedWall: true,
      wallRestitution: 0.6,
      heatExchangeRate: 0,
    });
    // Set electron moving toward edge to cross boundary in one step (dt = 0.025) below MAX_FREE_ELECTRON_SPEED (3.4)
    e.electrons.x[0] = 1.97;
    e.electrons.y[0] = 1.5;
    e.electrons.vx[0] = 2.0;
    e.electrons.vy[0] = 0.0;
    e.stagePush();
    // After bounce off metal-vacuum boundary, vx should be negative and scaled by restitution 0.6: -2.0 * 0.6 = -1.2
    expect(e.electrons.vx[0]).toBeCloseTo(-1.2, 1);
    expect(e.electrons.vx[0]).toBeLessThan(-1.0);
    expect(e.electrons.vx[0]).toBeGreaterThan(-1.4);
  });
});

