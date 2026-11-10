import type { Electrons, Nuclei } from '../../src/sim/particles.js';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';

/**
 * Line across the loop wire opposite the battery.
 * Segment from (10.5, 17) to (10.5, 14), with left normal pointing in +x (electron drift direction).
 */
export const MID_WIRE_LINE: [number, number, number, number] = [10.5, 17, 10.5, 14];

/**
 * Builds a 20×20 open battery scene:
 * ContactMinus 3×6 and ContactPlus 3×6 side by side, separated by one Insulator column.
 * Isolated in vacuum (open circuit).
 */
export function openBatteryScene(seed = 1): Scene {
  const s = createScene(20, 20, seed);
  paintRect(s, 6, 7, 9, 13, MaterialCode.ContactMinus);
  paintRect(s, 9, 7, 10, 13, MaterialCode.Insulator);
  paintRect(s, 10, 7, 13, 13, MaterialCode.ContactPlus);
  return s;
}

/**
 * Builds a 24×20 closed loop scene with battery and switch:
 * Battery at bottom: ContactMinus [7, 10) × [3, 9), Insulator [10, 11) × [3, 9), ContactPlus [11, 14) × [3, 9).
 * Loop wire is 3 sites wide:
 * - Left lead & vertical run: [4, 7) × [3, 17)
 * - Top run: [4, 17) × [14, 17)
 * - Right lead & vertical run: [14, 17) × [3, 17)
 * - Switch patch: 2 sites long in right run, [14, 17) × [9, 11).
 */
export function loopWithSwitchScene(seed = 1): Scene {
  const s = createScene(24, 20, seed);

  // Loop wire (metal):
  // Left wire: x in [4, 7), y in [3, 17)
  paintRect(s, 4, 3, 7, 17, MaterialCode.Metal);
  // Top wire: x in [4, 17), y in [14, 17)
  paintRect(s, 4, 14, 17, 17, MaterialCode.Metal);
  // Right wire: x in [14, 17), y in [3, 17)
  paintRect(s, 14, 3, 17, 17, MaterialCode.Metal);

  // Bottom battery:
  paintRect(s, 7, 3, 10, 9, MaterialCode.ContactMinus);
  paintRect(s, 10, 3, 11, 9, MaterialCode.Insulator);
  paintRect(s, 11, 3, 14, 9, MaterialCode.ContactPlus);

  // Switch patch: 2 sites long in right leg:
  paintRect(s, 14, 9, 17, 11, MaterialCode.Switch);

  return s;
}

/**
 * Computes the net charge of the system (positive nuclei charges minus electron count).
 */
export function totalCharge(nuclei: Nuclei, electrons: Electrons): number {
  let q = 0;
  for (let i = 0; i < nuclei.count; i++) {
    q += nuclei.charge[i];
  }
  q -= electrons.count;
  return q;
}

/**
 * Builds a 20×20 scene with a centered 10×10 metal block.
 */
export function metalBlockScene(seed = 11): Scene {
  const s = createScene(20, 20, seed);
  paintRect(s, 5, 5, 15, 15, MaterialCode.Metal);
  return s;
}
