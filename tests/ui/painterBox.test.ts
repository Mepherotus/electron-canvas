import { describe, test, expect, beforeEach } from 'vitest';
import {
  paintBox,
  type BrushTool,
  type PaintOptions,
} from '../../src/ui/painter.js';
import { createScene, siteMaterial, MaterialCode, type Scene } from '../../src/sim/scene.js';

describe('paintBox', () => {
  let scene: Scene;

  beforeEach(() => {
    scene = createScene(32, 32, 1234);
  });

  test('basic box fill: paints all interior sites with target material and returns true', () => {
    const changed = paintBox(scene, 5, 5, 15, 10, 'metal');
    expect(changed).toBe(true);

    for (let y = 5; y <= 10; y++) {
      for (let x = 5; x <= 15; x++) {
        expect(siteMaterial(scene, x, y)).toBe(MaterialCode.Metal);
      }
    }

    // Verify outer perimeter remains untouched (Vacuum)
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 16, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 5, 4)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 5, 11)).toBe(MaterialCode.Vacuum);
  });

  test('inverted coordinate drag produces identical rectangular fill', () => {
    const sceneA = createScene(32, 32, 100);
    const sceneB = createScene(32, 32, 100);

    paintBox(sceneA, 5, 5, 15, 10, 'metal');
    paintBox(sceneB, 15, 10, 5, 5, 'metal');

    expect(sceneA.materials).toEqual(sceneB.materials);

    // Also test inverted X only and inverted Y only
    const sceneC = createScene(32, 32, 100);
    const sceneD = createScene(32, 32, 100);

    paintBox(sceneC, 15, 5, 5, 10, 'metal');
    paintBox(sceneD, 5, 10, 15, 5, 'metal');

    expect(sceneC.materials).toEqual(sceneA.materials);
    expect(sceneD.materials).toEqual(sceneA.materials);
  });

  test('returns false when filling already-matching material', () => {
    const first = paintBox(scene, 5, 5, 15, 10, 'metal');
    expect(first).toBe(true);

    const second = paintBox(scene, 5, 5, 15, 10, 'metal');
    expect(second).toBe(false);
  });

  test('dopant stride places dopant at stride grid and silicon elsewhere inside box', () => {
    const changed = paintBox(scene, 4, 4, 10, 10, 'donor', { dopantStride: 2 });
    expect(changed).toBe(true);

    for (let y = 4; y <= 10; y++) {
      for (let x = 4; x <= 10; x++) {
        const mat = siteMaterial(scene, x, y);
        if (x % 2 === 0 && y % 2 === 0) {
          expect(mat).toBe(MaterialCode.Donor);
        } else {
          expect(mat).toBe(MaterialCode.Silicon);
        }
      }
    }

    // Outside box remains vacuum
    expect(siteMaterial(scene, 3, 4)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 11, 10)).toBe(MaterialCode.Vacuum);
  });

  test('auto-insulate with metal wraps bounding box in 1-site outer perimeter ring of Insulator', () => {
    const changed = paintBox(scene, 5, 5, 10, 10, 'metal', { autoInsulate: true });
    expect(changed).toBe(true);

    // Interior is all metal
    for (let y = 5; y <= 10; y++) {
      for (let x = 5; x <= 10; x++) {
        expect(siteMaterial(scene, x, y)).toBe(MaterialCode.Metal);
      }
    }

    // Perimeter ring [4, 11] x [4, 11] (excluding interior) is insulator
    for (let y = 4; y <= 11; y++) {
      for (let x = 4; x <= 11; x++) {
        if (x < 5 || x > 10 || y < 5 || y > 10) {
          expect(siteMaterial(scene, x, y)).toBe(MaterialCode.Insulator);
        }
      }
    }

    // Beyond perimeter is vacuum
    expect(siteMaterial(scene, 3, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 12, 10)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 5, 3)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 10, 12)).toBe(MaterialCode.Vacuum);
  });

  test('auto-insulate does not overwrite non-vacuum perimeter sites', () => {
    // Pre-place a metal site at (4, 5)
    scene.materials[5 * scene.width + 4] = MaterialCode.Metal;

    paintBox(scene, 5, 5, 10, 10, 'metal', { autoInsulate: true });

    // Existing metal at (4, 5) is preserved
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.Metal);
    // Other perimeter sites are insulator
    expect(siteMaterial(scene, 4, 6)).toBe(MaterialCode.Insulator);
  });

  test('auto-insulate does nothing when brush is not metal', () => {
    paintBox(scene, 5, 5, 10, 10, 'silicon', { autoInsulate: true });

    // Perimeter remains vacuum
    expect(siteMaterial(scene, 4, 5)).toBe(MaterialCode.Vacuum);
    expect(siteMaterial(scene, 11, 5)).toBe(MaterialCode.Vacuum);
  });

  test('safe boundary clipping clamps out-of-bounds coordinates without throwing', () => {
    const smallScene = createScene(20, 20, 1);

    // Box spanning beyond all edges
    expect(() => {
      const changed = paintBox(smallScene, -10, -5, 30, 25, 'metal');
      expect(changed).toBe(true);
    }).not.toThrow();

    // All sites within grid boundaries should be painted metal
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        expect(siteMaterial(smallScene, x, y)).toBe(MaterialCode.Metal);
      }
    }

    // Box completely out of bounds (negative)
    expect(() => {
      const changed = paintBox(smallScene, -50, -50, -10, -10, 'metal');
      expect(changed).toBe(false);
    }).not.toThrow();

    // Box completely out of bounds (positive)
    expect(() => {
      const changed = paintBox(smallScene, 30, 30, 50, 50, 'metal');
      expect(changed).toBe(false);
    }).not.toThrow();

    // Boundary box with auto-insulate at edges (0, 0)
    const edgeScene = createScene(20, 20, 2);
    expect(() => {
      const changed = paintBox(edgeScene, 0, 0, 5, 5, 'metal', { autoInsulate: true });
      expect(changed).toBe(true);
    }).not.toThrow();

    expect(siteMaterial(edgeScene, 0, 0)).toBe(MaterialCode.Metal);
    expect(siteMaterial(edgeScene, 6, 0)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(edgeScene, 0, 6)).toBe(MaterialCode.Insulator);
  });
});
