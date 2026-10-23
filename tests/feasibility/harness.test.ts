import { describe, test, expect } from 'vitest';
import { parseArgs, resultPath } from '../../feasibility/run.js';
import { withMaterialOverrides } from '../../feasibility/materialOverrides.js';
import { MATERIALS, MaterialCode } from '../../src/sim/materials.js';
import { f7Case } from '../../feasibility/cases/f7-silicon-temperature.js';

describe('Feasibility Harness', () => {
  test('parseArgs reads seeds, world and material overrides', () => {
    const o = parseArgs(['--seeds', '1,2,3', '--set', 'c=6', '--set', 'mat.Silicon.freeingEnergy=1.0', '--tag', 't1']);
    expect(o.seeds).toEqual([1, 2, 3]);
    expect(o.overrides).toEqual({ c: 6 });
    expect(o.materials).toEqual({ Silicon: { freeingEnergy: 1.0 } });
    expect(o.tag).toBe('t1');
  });

  test('withMaterialOverrides restores MATERIALS even when fn throws', () => {
    const before = MATERIALS[MaterialCode.Silicon].freeingEnergy;
    expect(() => withMaterialOverrides({ Silicon: { freeingEnergy: 0.5 } }, () => {
      expect(MATERIALS[MaterialCode.Silicon].freeingEnergy).toBe(0.5);
      throw new Error('boom');
    })).toThrow('boom');
    expect(MATERIALS[MaterialCode.Silicon].freeingEnergy).toBe(before);
  });

  test('resultPath sends quick runs to quick/', () => {
    expect(resultPath('F1', 't', true)).toMatch(/feasibility[\/\\]results[\/\\]quick[\/\\]F1-t\.json$/);
    expect(resultPath('F1', undefined, false)).toMatch(/feasibility[\/\\]results[\/\\]F1\.json$/);
  });

  test('quick mode never forces a pass', () => {
    const r = f7Case.run({ quick: true });
    expect(r.quick).toBe(true);
    expect(r.passed).toBe(false); // quick-mode free counts are not strictly increasing
  });
});
