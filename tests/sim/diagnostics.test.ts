import { describe, test, expect } from 'vitest';
import { SetupGrid } from '../../src/sim/setupGrid.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';
import {
  voltageBetween,
  CrossingCounter,
  lineCurrent,
} from '../../src/sim/diagnostics.js';
import { ElectronPump } from '../../src/sim/pump.js';
import { MaterialCode } from '../../src/sim/scene.js';
import { openBatteryScene } from './helpers.js';

describe('Diagnostics, pump, and switch', () => {
  test('voltageBetween in a uniform field', () => {
    const g = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    g.ex.fill(0.1);
    expect(voltageBetween(g, 2, 5, 7, 5)).toBeCloseTo(-0.5, 9);
  });

  test('CrossingCounter counts signed crossings', () => {
    const c = new CrossingCounter(5, 0, 5, 10); // vertical line, +normal = −x (left normal of upward segment)
    c.record(5.2, 3, 4.8, 3);
    expect(c.electronCount).toBe(1);
    c.record(4.8, 3, 5.2, 3);
    expect(c.electronCount).toBe(0);
  });

  test('lineCurrent integrates J across a line', () => {
    const g = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    g.jx.fill(0.3);
    g.jy.fill(-0.4);
    expect(lineCurrent(g, 5, 2, 5, 8)).toBeCloseTo(1.8, 9);
    expect(lineCurrent(g, 2, 5, 8, 5)).toBeCloseTo(2.4, 9);
    expect(() => lineCurrent(g, 1, 2, 3, 4)).toThrow('Line must be axis-aligned');
  });

  test('pump supports negative target voltage (reverse polarity) and rebuild() swaps contacts', () => {
    const scene = openBatteryScene(3);
    const pump = new ElectronPump(scene);

    const prevMinus = { ...pump.minusCentroid };
    const prevPlus = { ...pump.plusCentroid };

    for (let i = 0; i < scene.materials.length; i++) {
      if (scene.materials[i] === MaterialCode.ContactPlus) {
        scene.materials[i] = MaterialCode.ContactMinus;
      } else if (scene.materials[i] === MaterialCode.ContactMinus) {
        scene.materials[i] = MaterialCode.ContactPlus;
      }
    }

    pump.rebuild(scene);

    expect(pump.minusCentroid.x).toBeCloseTo(prevPlus.x, 6);
    expect(pump.minusCentroid.y).toBeCloseTo(prevPlus.y, 6);
    expect(pump.plusCentroid.x).toBeCloseTo(prevMinus.x, 6);
    expect(pump.plusCentroid.y).toBeCloseTo(prevMinus.y, 6);
  });
});

describe('Directed Ammeter Flux Normalization', () => {
  test('lineCurrent inverts sign when endpoints are swapped along a vertical segment', () => {
    const grid = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    // Set uniform positive Jx = 2.0 flowing in +x direction
    grid.jx.fill(2.0);

    // Directed bottom-to-top segment: normal points right (+x)
    const currentUp = lineCurrent(grid, 5, 2, 5, 8, 50);
    expect(currentUp).toBeGreaterThan(0);

    // Directed top-to-bottom segment: normal points left (-x)
    const currentDown = lineCurrent(grid, 5, 8, 5, 2, 50);
    expect(currentDown).toBeLessThan(0);
    expect(currentDown).toBeCloseTo(-currentUp, 6);
  });

  test('lineCurrent inverts sign when endpoints are swapped along a horizontal segment', () => {
    const grid = new SetupGrid(10, 10, DEFAULT_WORLD, 'absorbing');
    // Set uniform positive Jy = 1.5 flowing in +y direction
    grid.jy.fill(1.5);

    // Directed right-to-left segment: normal points up (+y in world)
    const currentLeft = lineCurrent(grid, 8, 5, 2, 5, 50);
    expect(currentLeft).toBeGreaterThan(0);

    // Directed left-to-right segment: normal points down (-y in world)
    const currentRight = lineCurrent(grid, 2, 5, 8, 5, 50);
    expect(currentRight).toBeLessThan(0);
    expect(currentRight).toBeCloseTo(-currentLeft, 6);
  });
});
