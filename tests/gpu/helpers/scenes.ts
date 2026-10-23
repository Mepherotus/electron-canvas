import {
  createScene,
  paintRect,
  MaterialCode,
  type Scene,
} from '../../../src/sim/scene.js';

export function mixedScene(seed = 3): Scene {
  const s = createScene(24, 16, seed);
  paintRect(s, 2, 2, 22, 5, MaterialCode.Metal);
  paintRect(s, 10, 2, 12, 5, MaterialCode.Switch);
  paintRect(s, 3, 7, 11, 13, MaterialCode.Silicon);
  paintRect(s, 6, 9, 7, 10, MaterialCode.Acceptor);
  paintRect(s, 8, 11, 9, 12, MaterialCode.Donor);
  paintRect(s, 13, 7, 21, 13, MaterialCode.Insulator);
  return s;
}

export function siliconStripScene(seed = 5): Scene {
  const s = createScene(16, 10, seed);
  paintRect(s, 2, 2, 14, 8, MaterialCode.Silicon);
  paintRect(s, 8, 5, 9, 6, MaterialCode.Acceptor);
  return s;
}
