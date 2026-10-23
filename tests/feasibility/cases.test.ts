import { test, expect } from 'vitest';
import { CASES } from '../../feasibility/harness.js';

const KEYS: Record<string, string[]> = {
  F1: ['I3_V1_mean', 'I3_V1_sd', 'I3_V2_mean', 'I6_V1_mean', 'ratioWidth', 'ratioVoltage', 'tempOn_mean', 'tempOff_mean', 'tempRise'],
  F2: ['tFar', 'detected', 'noiseSd', 'steadyDriftVx', 'nearNetDisplacementAtTFar', 'maxTFar'],
  F3: ['poyntingFluxIn_mean', 'joulePowerGrid_mean', 'joulePowerParticles_mean', 'dUdt_mean', 'balanceError', 'inwardFraction_mean'],
  F4: ['Q_vac_mean', 'Q_ins_mean', 'dielectricRatio', 'vac_endCurrent_mean', 'ins_endCurrent_mean'],
  F5: ['rise_spiral_c10', 'rise_hairpin_c10', 'riseDetected_spiral_c10', 'riseDetected_hairpin_c10', 'Isteady_spiral_c10', 'peak_spiral_c10', 'peak_hairpin_c10'],
  F6: ['R_full_025_mean', 'R_full_025_sd', 'I_full_025_mean', 'V_full_025_mean', 'valid_full_025', 'ratio_full', 'separated_full', 'ratio_disp'],
  F7: ['free_T03_mean', 'free_T03_sd', 'freeInterior_T03_mean', 'free_T05_mean', 'free_T08_mean', 'freeInterior_T08_mean'],
  F8: ['disp_plusE_mean', 'disp_plusE_sd', 'disp_minusE_mean', 'disp_minusE_sd', 'disp_zeroE_mean', 'disp_zeroE_sd', 'significant'],
};

test.each(Object.entries(KEYS))('%s reports its measurement keys', (id, keys) => {
  const r = CASES.find((c) => c.id === id)!.run({ quick: true, seeds: [1] });
  for (const k of keys) expect(r.measurements, k).toHaveProperty(k);
}, 120_000);

test('F8 honours surroundingsTemperature override', () => {
  const r = CASES.find((c) => c.id === 'F8')!.run({
    quick: true,
    seeds: [1],
    world: { surroundingsTemperature: 0.7 },
  });
  expect(r.world.surroundingsTemperature).toBe(0.7);
}, 120_000);
