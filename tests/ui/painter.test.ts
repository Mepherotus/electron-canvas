/**
 * @module tests/ui/painter.test.ts — Brush engine, stroke rasterization, paint options, hit-testing, and component stamp prefab contracts.
 * @scope Covers `STAGE1_BRUSHES`/`ALL_BRUSHES`, `brushToMaterial`, `applyBrushAtSite`, `paintStroke`, `hitTestSwitch`, `hitTestElectrode`, `computeBrushFootprint`, `BRUSH_OVERLAY_STYLES`, `dopantStride`/`autoInsulate`, and the Phase 6C `26x13` `G0_planar_8ion` `mosfet` stamp prefab (`C5`–`C7`).
 * @anti-scope Must never launch a browser or GPU simulation; dynamic stamp behavior is verified through pure scene material arrays.
 * @invariants
 * - THE painter tests SHALL verify the locked `mosfet` stamp matches `buildF9MosfetScene` `[22, 48) x [17, 30)` cell-for-cell at `(35, 23)`, clears all non-material cells inside the `26x13` footprint over a pre-existing Silicon substrate at odd anchor `(34, 22)` with `{ dopantStride: 2 }`, resolves `40/40` P-Well `Acceptor` and `20/20` channel `Silicon`, and discovers an `isInsulatedGate` Gate electrode.
 * @see ../../src/ui/painter.ts
 * @see ../../src/ui/experiments.ts
 */
import { describe, test, expect, beforeEach, vi } from 'vitest';
import {
  type BrushTool,
  type BrushId,
  type BrushFootprint,
  type PaintOptions,
  STAGE1_BRUSHES,
  ALL_BRUSHES,
  brushToMaterial,
  applyBrushAtSite,
  paintCell,
  paintStroke,
  paintStamp,
  hitTestSwitch,
  hitTestElectrode,
  computeBrushFootprint,
  BRUSH_OVERLAY_STYLES,
} from '../../src/ui/painter.js';
import { createScene, paintRect, siteMaterial, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { resolveSparseHostCode } from '../../src/sim/bonds.js';
import { buildF9MosfetScene } from '../../src/ui/experiments.js';
import * as psu from '../../src/sim/psu.js';

describe('BrushTool & STAGE1_BRUSHES', () => {
  test('STAGE1_BRUSHES contains the expected stage-1 tools including psu', () => {
    expect(STAGE1_BRUSHES).toEqual([
      'metal',
      'insulator',
      'contactPlus',
      'contactMinus',
      'switch',
      'eraser',
      'psu',
    ]);
  });

  test('ALL_BRUSHES contains silicon, donor, acceptor alongside all Stage 1 brushes', () => {
    expect(ALL_BRUSHES).toEqual([
      'metal',
      'silicon',
      'donor',
      'acceptor',
      'insulator',
      'contactPlus',
      'contactMinus',
      'switch',
      'eraser',
      'psu',
    ]);
    expect(ALL_BRUSHES).toContain('silicon');
    expect(ALL_BRUSHES).toContain('donor');
    expect(ALL_BRUSHES).toContain('acceptor');
    for (const b of STAGE1_BRUSHES) {
      expect(ALL_BRUSHES).toContain(b);
    }
  });

  test('brushToMaterial maps all BrushTool values to their exact MaterialCode', () => {
    const mappings: Record<BrushTool, MaterialCode> = {
      metal: MaterialCode.Metal,
      insulator: MaterialCode.Insulator,
      contactPlus: MaterialCode.ContactPlus,
      contactMinus: MaterialCode.ContactMinus,
      switch: MaterialCode.Switch,
      eraser: MaterialCode.Vacuum,
      silicon: MaterialCode.Silicon,
      donor: MaterialCode.Donor,
      acceptor: MaterialCode.Acceptor,
      psu: MaterialCode.ContactPlus,
    };

    for (const [brush, expectedMat] of Object.entries(mappings) as [BrushTool, MaterialCode][]) {
      expect(brushToMaterial(brush)).toBe(expectedMat);
    }
  });
});

describe('applyBrushAtSite', () => {
  let scene: Scene;

  beforeEach(() => {
    scene = createScene(50, 40, 1234);
  });

  test('defaults to brushSize = 2 centered at (i, j) with x0 = i, x1 = i + 2, y0 = j, y1 = j + 2', () => {
    const changed = applyBrushAtSite(scene, 5, 5, 'metal');
    expect(changed).toBe(true);

    // Brush size 2: half = Math.floor((2 - 1) / 2) = 0
    // x in [5, 7), y in [5, 7) -> 4 sites: (5,5), (6,5), (5,6), (6,6)
    expect(siteMaterial(scene, 5, 5)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 6, 5)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 5, 6)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 6, 6)).toBe(MaterialCode.Metal);

    // Surrounding sites remain vacuum
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 7, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 5, 4)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 5, 7)).toBe(MaterialCode.Vacuum);
  });

  test('returns false when applying brush to identical existing material', () => {
    applyBrushAtSite(scene, 10, 10, 'insulator', 2);
    const changedAgain = applyBrushAtSite(scene, 10, 10, 'insulator', 2);
    expect(changedAgain).toBe(false);
  });

  test('brushSize = 1 covers exactly 1 site at (i, j)', () => {
    const changed = applyBrushAtSite(scene, 8, 8, 'switch', 1);
    expect(changed).toBe(true);
    expect(siteMaterial(scene, 8, 8)).toBe(MaterialCode.Switch);
    expect(siteMaterial(scene, 9, 8)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 8, 9)).toBe(MaterialCode.Vacuum);
  });

  test('brushSize = 3 centers on (i, j) spanning [i - 1, i + 2) x [j - 1, j + 2)', () => {
    // size = 3: half = Math.floor(2 / 2) = 1
    // x0 = 10 - 1 = 9, x1 = 9 + 3 = 12
    // y0 = 10 - 1 = 9, y1 = 9 + 3 = 12
    applyBrushAtSite(scene, 10, 10, 'metal', 3);
    for (let y = 9; y < 12; y++) {
      for (let x = 9; x < 12; x++) {
        expect(siteMaterial(scene, x, y)).toBe(MaterialCode.Metal);
      }
    }
    expect(siteMaterial(scene, 8, 10)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 12, 10)).toBe(MaterialCode.Vacuum);
  });

  test('clamps brushSize to [1, 8]', () => {
    // brushSize 0 clamped to 1
    applyBrushAtSite(scene, 2, 2, 'metal', 0);
    expect(siteMaterial(scene, 2, 2)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 3, 2)).toBe(MaterialCode.Vacuum);

    // brushSize 20 clamped to 8: half = Math.floor(7 / 2) = 3
    // x0 = 20 - 3 = 17, x1 = 17 + 8 = 25
    applyBrushAtSite(scene, 20, 20, 'metal', 20);
    expect(siteMaterial(scene, 17, 20)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 24, 20)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 16, 20)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 25, 20)).toBe(MaterialCode.Vacuum);
  });

  test('eraser brush sets sites back to MaterialCode.Vacuum', () => {
    applyBrushAtSite(scene, 5, 5, 'metal', 2);
    expect(siteMaterial(scene, 5, 5)).toBe(MaterialCode.Metal);

    const erased = applyBrushAtSite(scene, 5, 5, 'eraser', 2);
    expect(erased).toBe(true);
    expect(siteMaterial(scene, 5, 5)).toBe(MaterialCode.Vacuum);
  });

  test('clips safely at scene boundaries without throwing', () => {
    // Brush at top-left edge (-1, -1) with size 2:
    // x0 = -1, x1 = 1, y0 = -1, y1 = 1 -> only (0, 0) in bounds
    expect(() => applyBrushAtSite(scene, -1, -1, 'metal', 2)).not.toThrow();
    expect(siteMaterial(scene, 0, 0)).toBe(MaterialCode.Metal);

    // Brush completely outside bounds
    const changed = applyBrushAtSite(scene, -10, -10, 'metal', 2);
    expect(changed).toBe(false);

    // Brush at right-bottom edge
    expect(() => applyBrushAtSite(scene, 49, 39, 'metal', 2)).not.toThrow();
    expect(siteMaterial(scene, 49, 39)).toBe(MaterialCode.Metal);
  });
});

describe('paintStroke', () => {
  let scene: Scene;

  beforeEach(() => {
    scene = createScene(50, 40, 5678);
  });

  test('continuous horizontal strip from (5, 5) to (25, 5) with brushSize = 2 leaves no gaps and returns true', () => {
    const changed = paintStroke(scene, 5, 5, 25, 5, 'metal', 2);
    expect(changed).toBe(true);

    // Continuous line of width 2 in Y from x=5 to x=26
    for (let x = 5; x <= 26; x++) {
      expect(siteMaterial(scene, x, 5)).toBe(MaterialCode.Metal);
      expect(siteMaterial(scene, x, 6)).toBe(MaterialCode.Metal);
    }

    // Adjacent rows remain vacuum
    for (let x = 5; x <= 26; x++) {
      expect(siteMaterial(scene, x, 4)).toBe(MaterialCode.Vacuum);
      expect(siteMaterial(scene, x, 7)).toBe(MaterialCode.Vacuum);
    }

    // Repeating the identical stroke returns false (no change)
    const changedAgain = paintStroke(scene, 5, 5, 25, 5, 'metal', 2);
    expect(changedAgain).toBe(false);
  });

  test('continuous vertical stroke from (15, 10) to (15, 25) with brushSize = 1 leaves no gaps', () => {
    const changed = paintStroke(scene, 15, 10, 15, 25, 'contactPlus', 1);
    expect(changed).toBe(true);

    for (let y = 10; y <= 25; y++) {
      expect(siteMaterial(scene, 15, y)).toBe(MaterialCode.ContactPlus);
    }
    expect(siteMaterial(scene, 15, 9)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 15, 26)).toBe(MaterialCode.Vacuum);
  });

  test('diagonal stroke from (5, 5) to (12, 12) with brushSize = 1', () => {
    const changed = paintStroke(scene, 5, 5, 12, 12, 'switch', 1);
    expect(changed).toBe(true);

    for (let step = 5; step <= 12; step++) {
      expect(siteMaterial(scene, step, step)).toBe(MaterialCode.Switch);
    }
  });

  test('reverse direction stroke (from high to low coords) paints identically', () => {
    const changed = paintStroke(scene, 20, 10, 10, 10, 'donor', 1);
    expect(changed).toBe(true);

    for (let x = 10; x <= 20; x++) {
      expect(siteMaterial(scene, x, 10)).toBe(MaterialCode.Donor);
    }
  });

  test('steep diagonal stroke (dy > dx) connects all sites without gaps', () => {
    // (5, 2) to (8, 10): dy = 8, dx = 3
    paintStroke(scene, 5, 2, 8, 10, 'metal', 1);

    // Every integer y between 2 and 10 must have at least one metal site
    for (let y = 2; y <= 10; y++) {
      let found = false;
      for (let x = 5; x <= 8; x++) {
        if (siteMaterial(scene, x, y) === MaterialCode.Metal) {
          found = true;
          break;
        }
      }
      expect(found).toBe(true);
    }
  });

  test('rounds floating point input coordinates', () => {
    const changed = paintStroke(scene, 5.2, 5.1, 7.8, 5.0, 'metal', 1);
    expect(changed).toBe(true);
    // 5.2 -> 5, 7.8 -> 8
    expect(siteMaterial(scene, 5, 5)).toBe(MaterialCode.Metal);
    expect(siteMaterial(scene, 8, 5)).toBe(MaterialCode.Metal);
  });

  test('out-of-bounds stroke coordinates clip safely to [0, width) x [0, height) without throwing', () => {
    // Stroke starting out of bounds to in-bounds
    expect(() => paintStroke(scene, -10, 10, 10, 10, 'metal', 2)).not.toThrow();

    // Sites in-bounds should be painted
    for (let x = 0; x <= 11; x++) {
      expect(siteMaterial(scene, x, 10)).toBe(MaterialCode.Metal);
    }

    // Stroke entirely out of bounds returns false
    const entirelyOutside = paintStroke(scene, -50, -50, -10, -10, 'metal', 2);
    expect(entirelyOutside).toBe(false);
  });
});

describe('hitTestSwitch', () => {
  let scene: Scene;

  beforeEach(() => {
    scene = createScene(50, 40, 9999);
  });

  test('returns true on painted switch site and its 4 orthogonal neighbors within radius 1', () => {
    // Paint a single switch site at (20, 20)
    applyBrushAtSite(scene, 20, 20, 'switch', 1);
    expect(siteMaterial(scene, 20, 20)).toBe(MaterialCode.Switch);

    // The switch site itself
    expect(hitTestSwitch(scene, 20, 20)).toBe(true);

    // 4 orthogonal neighbors (distance 1)
    expect(hitTestSwitch(scene, 21, 20)).toBe(true); // right
    expect(hitTestSwitch(scene, 19, 20)).toBe(true); // left
    expect(hitTestSwitch(scene, 20, 21)).toBe(true); // up
    expect(hitTestSwitch(scene, 20, 19)).toBe(true); // down
  });

  test('returns false on diagonal neighbors and sites >= 2 units away', () => {
    applyBrushAtSite(scene, 20, 20, 'switch', 1);

    // Diagonal neighbors (distance sqrt(2) > 1)
    expect(hitTestSwitch(scene, 21, 21)).toBe(false);
    expect(hitTestSwitch(scene, 19, 19)).toBe(false);
    expect(hitTestSwitch(scene, 21, 19)).toBe(false);
    expect(hitTestSwitch(scene, 19, 21)).toBe(false);

    // Further away
    expect(hitTestSwitch(scene, 22, 20)).toBe(false);
    expect(hitTestSwitch(scene, 20, 22)).toBe(false);
  });

  test('returns false on Metal and Vacuum sites away from switches', () => {
    applyBrushAtSite(scene, 10, 10, 'metal', 2);
    expect(hitTestSwitch(scene, 10, 10)).toBe(false);
    expect(hitTestSwitch(scene, 0, 0)).toBe(false);
  });

  test('handles boundary and negative coordinates gracefully without throwing', () => {
    // Paint switch at origin (0, 0)
    applyBrushAtSite(scene, 0, 0, 'switch', 1);

    expect(hitTestSwitch(scene, 0, 0)).toBe(true);
    expect(hitTestSwitch(scene, 1, 0)).toBe(true);
    expect(hitTestSwitch(scene, 0, 1)).toBe(true);

    // Orthogonal neighbors that fall outside bounds still detect switch at (0, 0)
    expect(hitTestSwitch(scene, -1, 0)).toBe(true);
    expect(hitTestSwitch(scene, 0, -1)).toBe(true);

    // Further outside returns false
    expect(hitTestSwitch(scene, -2, 0)).toBe(false);
    expect(hitTestSwitch(scene, 0, -2)).toBe(false);
  });
});

describe('computeBrushFootprint', () => {
  test('computeBrushFootprint matches exact site bounds modified by applyBrushAtSite', () => {
    const scene = createScene(20, 15, 1);
    const fp = computeBrushFootprint(5.2, 6.8, 3, scene.width, scene.height);
    expect(fp).toEqual({
      x0: 4,
      y0: 6,
      x1: 7,
      y1: 9,
      clippedX0: 4,
      clippedY0: 6,
      clippedX1: 7,
      clippedY1: 9,
    });

    const edgeFp = computeBrushFootprint(0, 0, 3, scene.width, scene.height);
    expect(edgeFp.x0).toBe(-1);
    expect(edgeFp.clippedX0).toBe(0);
    expect(edgeFp.clippedX1).toBe(2);
  });

  test('computeBrushFootprint clamps brush size to 1..8 and handles unclipped case when bounds omitted', () => {
    const fpDefault = computeBrushFootprint(10, 10);
    expect(fpDefault.x0).toBe(10);
    expect(fpDefault.x1).toBe(12);
    expect(fpDefault.y0).toBe(10);
    expect(fpDefault.y1).toBe(12);
    expect(fpDefault.clippedX0).toBe(10);
    expect(fpDefault.clippedX1).toBe(12);

    const fpLarge = computeBrushFootprint(10, 10, 100, 50, 50);
    // clamped to 8: half = Math.floor(7 / 2) = 3
    // x0 = 10 - 3 = 7, x1 = 7 + 8 = 15
    expect(fpLarge.x1 - fpLarge.x0).toBe(8);
  });
});

describe('BRUSH_OVERLAY_STYLES', () => {
  test('defines valid fill, stroke, and label for all 10 BrushTool values including psu', () => {
    const tools: BrushTool[] = [
      'metal',
      'insulator',
      'contactPlus',
      'contactMinus',
      'switch',
      'eraser',
      'silicon',
      'donor',
      'acceptor',
      'psu',
    ];
    for (const tool of tools) {
      const style = BRUSH_OVERLAY_STYLES[tool];
      expect(style).toBeDefined();
      expect(typeof style.fill).toBe('string');
      expect(typeof style.stroke).toBe('string');
      expect(typeof style.label).toBe('string');
      expect(style.label.length).toBeGreaterThan(0);
    }
  });
});

describe('hitTestElectrode', () => {
  let scene: Scene;

  beforeEach(() => {
    scene = createScene(50, 40, 100);
  });

  test('returns 0 when scene contains no PSU electrodes', () => {
    expect(hitTestElectrode(scene, 10, 10)).toBe(0);
  });

  test('returns 1-based electrode ID on exact electrode site and 4-connected neighbors', () => {
    // Paint an electrode at (10, 10)
    applyBrushAtSite(scene, 10, 10, 'contactPlus', 1);

    // Exact site
    expect(hitTestElectrode(scene, 10, 10)).toBe(1);

    // 4-connected neighbors
    expect(hitTestElectrode(scene, 11, 10)).toBe(1);
    expect(hitTestElectrode(scene, 9, 10)).toBe(1);
    expect(hitTestElectrode(scene, 10, 11)).toBe(1);
    expect(hitTestElectrode(scene, 10, 9)).toBe(1);

    // Floating-point coordinates close to site
    expect(hitTestElectrode(scene, 10.2, 9.8)).toBe(1);

    // 2 units away returns 0
    expect(hitTestElectrode(scene, 12, 10)).toBe(0);
    expect(hitTestElectrode(scene, 10, 12)).toBe(0);

    // Diagonal neighbor returns 0 if neither orthogonal neighbor is electrode
    expect(hitTestElectrode(scene, 12, 12)).toBe(0);
  });

  test('distinguishes between multiple contiguous electrodes', () => {
    // Electrode 1 at (5, 5)
    applyBrushAtSite(scene, 5, 5, 'contactPlus', 1);
    // Electrode 2 at (25, 25)
    applyBrushAtSite(scene, 25, 25, 'contactMinus', 1);

    expect(hitTestElectrode(scene, 5, 5)).toBe(1);
    expect(hitTestElectrode(scene, 25, 25)).toBe(2);
    expect(hitTestElectrode(scene, 15, 15)).toBe(0);
  });

  test('handles boundaries and out-of-bounds coordinates safely without throwing', () => {
    expect(hitTestElectrode(scene, -5, -5)).toBe(0);
    expect(hitTestElectrode(scene, 100, 100)).toBe(0);
    expect(hitTestElectrode(scene, 0, 0)).toBe(0);
  });

  test('4-arg hitTestElectrode with cached electrodeIdOfSite matches 3-arg results without calling discoverElectrodes', () => {
    applyBrushAtSite(scene, 10, 10, 'contactPlus', 1);
    applyBrushAtSite(scene, 25, 25, 'contactMinus', 1);
    const samples: Array<[number, number]> = [
      [10, 10],
      [11, 10],
      [9, 10],
      [10, 11],
      [10, 9],
      [10.2, 9.8],
      [12, 12],
      [25, 25],
      [24, 25],
      [26, 25],
      [25, 24],
      [25, 26],
      [15, 15],
      [-5, -5],
      [100, 100],
    ];
    const expected = samples.map(([i, j]) => hitTestElectrode(scene, i, j));
    const cachedMap = psu.discoverElectrodes(scene).electrodeIdOfSite;
    const spy = vi.spyOn(psu, 'discoverElectrodes');
    try {
      const cachedResults = samples.map(([i, j]) =>
        hitTestElectrode(scene, i, j, cachedMap),
      );
      expect(cachedResults).toEqual(expected);
      expect(cachedResults).toContain(1);
      expect(cachedResults).toContain(2);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('PaintOptions: dopantStride and autoInsulate (Task 5.1)', () => {
  test('calling paintStroke with donor brush defaults to dopantStride = 1 when options omitted', () => {
    const scene = createScene(20, 20, 101);
    // paintStroke from (2, 2) to (5, 2) with brushSize = 2 without options
    const changed = paintStroke(scene, 2, 2, 5, 2, 'donor', 2);
    expect(changed).toBe(true);

    // Footprint for size 2 spans x in [2, 7) and y in [2, 4)
    // Every cell in footprint becomes Donor
    for (let y = 2; y <= 3; y++) {
      for (let x = 2; x <= 6; x++) {
        expect(siteMaterial(scene, x, y)).toBe(MaterialCode.Donor);
      }
    }
  });

  test('calling paintStroke with { dopantStride: 2 } places Donor only at (i % 2 === 0 && j % 2 === 0) and fills intermediate cells with Silicon', () => {
    const scene = createScene(20, 20, 102);
    // Pre-fill a cell at (3, 2) with Silicon to verify existing Silicon is preserved
    scene.materials[2 * scene.width + 3] = MaterialCode.Silicon;

    const changed = paintStroke(scene, 2, 2, 5, 2, 'donor', 2, { dopantStride: 2 });
    expect(changed).toBe(true);

    // Footprint spans x in [2, 6], y in [2, 3]
    for (let y = 2; y <= 3; y++) {
      for (let x = 2; x <= 6; x++) {
        const mat = siteMaterial(scene, x, y);
        if (x % 2 === 0 && y % 2 === 0) {
          expect(mat).toBe(MaterialCode.Donor);
        } else {
          expect(mat).toBe(MaterialCode.Silicon);
        }
      }
    }

    // Cells outside the footprint remain Vacuum
    expect(siteMaterial(scene, 1, 2)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 7, 2)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 2, 1)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 2, 4)).toBe(MaterialCode.Vacuum);
  });

  test('calling paintStroke with { autoInsulate: true } paints Metal and places Insulator on bordering Vacuum cells without overwriting Metal/Contacts', () => {
    const scene = createScene(20, 20, 103);
    // Place existing ContactPlus at (4, 5) and ContactMinus at (11, 5)
    scene.materials[5 * scene.width + 4] = MaterialCode.ContactPlus;
    scene.materials[5 * scene.width + 11] = MaterialCode.ContactMinus;
    // Place existing Metal at (7, 4)
    scene.materials[4 * scene.width + 7] = MaterialCode.Metal;

    // paintStroke(scene, 5, 5, 10, 5, 'metal', 1, { autoInsulate: true })
    const changed = paintStroke(scene, 5, 5, 10, 5, 'metal', 1, { autoInsulate: true });
    expect(changed).toBe(true);

    // Metal along stroke [5..10] at y = 5
    for (let x = 5; x <= 10; x++) {
      expect(siteMaterial(scene, x, 5)).toBe(MaterialCode.Metal);
    }

    // Existing contacts at (4, 5) and (11, 5) were NOT overwritten by Insulator
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.ContactPlus);
    expect(siteMaterial(scene, 11, 5)).toBe(MaterialCode.ContactMinus);

    // Existing Metal at (7, 4) was NOT overwritten by Insulator
    expect(siteMaterial(scene, 7, 4)).toBe(MaterialCode.Metal);

    // Bordering vacuum cells along y = 4 (except (7, 4) which was Metal) are Insulator
    for (let x = 4; x <= 11; x++) {
      if (x !== 7) {
        expect(siteMaterial(scene, x, 4)).toBe(MaterialCode.Insulator);
      }
    }

    // Bordering vacuum cells along y = 6 are Insulator
    for (let x = 4; x <= 11; x++) {
      expect(siteMaterial(scene, x, 6)).toBe(MaterialCode.Insulator);
    }
  });

  test('paintCell delegates to applyBrushAtSite and respects PaintOptions', () => {
    const scene = createScene(20, 20, 104);
    paintCell(scene, 4, 4, 'donor', 2, { dopantStride: 2 });
    // Footprint x in [4, 5], y in [4, 5]
    // (4, 4) satisfies % 2 === 0 -> Donor
    expect(siteMaterial(scene, 4, 4)).toBe(MaterialCode.Donor);
    expect(siteMaterial(scene, 5, 4)).toBe(MaterialCode.Silicon);
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.Silicon);
    expect(siteMaterial(scene, 5, 5)).toBe(MaterialCode.Silicon);
  });
});

describe('Phase 6C: mosfet stamp prefab sync', () => {
  test('stamps the 26x13 G0_planar_8ion core cell-for-cell matching buildF9MosfetScene at (35, 23)', () => {
    const reference = buildF9MosfetScene(1, 6.0);
    const stamped = createScene(70, 40, 1);
    expect(paintStamp(stamped, 35, 23, 'mosfet', { dopantStride: 2 })).toBe(true);

    const ref = (x: number, y: number) => reference.materials[y * reference.width + x];
    const got = (x: number, y: number) => stamped.materials[y * stamped.width + x];
    for (let y = 17; y < 30; y++) {
      for (let x = 22; x < 48; x++) {
        expect(got(x, y), `mosfet core (${x}, ${y})`).toBe(ref(x, y));
      }
    }
    // Source/drain contacts lie outside the 26x13 device core and stay Vacuum.
    expect(got(6, 17)).toBe(MaterialCode.Vacuum);
    expect(got(56, 17)).toBe(MaterialCode.Vacuum);
  });

  test('clears the full 26x13 footprint to Vacuum over a Silicon substrate at odd anchor (34, 22) with dopantStride 2', () => {
    const dirty = createScene(70, 40, 1);
    paintRect(dirty, 18, 16, 50, 28, MaterialCode.Silicon);
    expect(paintStamp(dirty, 34, 22, 'mosfet', { dopantStride: 2 })).toBe(true);

    const reference = buildF9MosfetScene(1, 6.0);
    const at = (x: number, y: number) => dirty.materials[y * dirty.width + x];
    const i0 = 21;
    const j0 = 16;
    // The stamp at (34, 22) is the (35, 23) core shifted by (-1, -1); reference Vacuum cells
    // therefore prove every non-material cell in the 26x13 footprint was cleared to Vacuum.
    for (let dy = 0; dy < 13; dy++) {
      for (let dx = 0; dx < 26; dx++) {
        const x = i0 + dx;
        const y = j0 + dy;
        const refMat = reference.materials[(y + 1) * reference.width + (x + 1)];
        expect(at(x, y), `stamped footprint (${x}, ${y})`).toBe(refMat);
      }
    }
    expect(at(28, 29)).toBe(MaterialCode.Vacuum);
    // Lead strip dx < 2 is Metal; non-material clearance dx >= 13 at dy = 0 is Vacuum.
    expect(at(21, 16)).toBe(MaterialCode.Metal);
    expect(at(34, 16)).toBe(MaterialCode.Vacuum);

    let pWellAccepted = 0;
    for (let y = j0 + 2; y < j0 + 6; y++) {
      for (let x = i0 + 8; x < i0 + 18; x++) {
        const m = at(x, y) as MaterialCode;
        if (resolveSparseHostCode(dirty, x, y, m) === MaterialCode.Acceptor) pWellAccepted++;
      }
    }
    expect(pWellAccepted).toBe(40);

    let channelSilicon = 0;
    for (let y = j0 + 6; y < j0 + 8; y++) {
      for (let x = i0 + 8; x < i0 + 18; x++) {
        const m = at(x, y) as MaterialCode;
        if (resolveSparseHostCode(dirty, x, y, m) === MaterialCode.Silicon) channelSilicon++;
      }
    }
    expect(channelSilicon).toBe(20);

    const discovered = psu.discoverElectrodes(dirty);
    expect(discovered.electrodes.some((e) => e.isInsulatedGate)).toBe(true);
  });
});


