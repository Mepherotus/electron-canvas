import { test, expect } from 'vitest';
import { createF7Scene, createF8Scene } from '../../feasibility/scenes.js';
import { MaterialCode } from '../../src/sim/scene.js';

test('F7 silicon is 30×20 inside a vacuum margin', () => {
  const { scene, siliconRect } = createF7Scene(1);
  expect([scene.width, scene.height]).toEqual([40, 30]);
  expect(siliconRect).toEqual({ x0: 5, y0: 5, x1: 35, y1: 25 });
  expect(scene.materials[0]).toBe(MaterialCode.Vacuum);
});

test('F8 strip keeps 4 acceptors inside a vacuum margin', () => {
  const { scene } = createF8Scene(1);
  expect([scene.width, scene.height]).toEqual([66, 16]);
  expect(Array.from(scene.materials).filter(m => m === MaterialCode.Acceptor)).toHaveLength(4);
  expect(scene.materials[0]).toBe(MaterialCode.Vacuum);
});
