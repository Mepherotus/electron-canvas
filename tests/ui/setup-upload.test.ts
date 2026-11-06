import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { buildSimState } from '../../src/sim/simState.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import {
  packElectrons,
  packNuclei,
  packSpots,
} from '../../src/webgpu/layout.js';

describe('Step-0 upload identity between buildSimState and Engine across all presets', () => {
  for (const preset of STAGE1_EXPERIMENTS) {
    it(`preset ${preset.id}: step-0 GPU upload buffers match byte-for-byte`, () => {
      const engine = new Engine(preset.buildScene(), preset.worldOverrides);
      const state = buildSimState(preset.buildScene(), preset.worldOverrides);

      expect(new Uint8Array(packElectrons(state.electrons))).toEqual(
        new Uint8Array(packElectrons(engine.electrons)),
      );
      expect(
        new Uint8Array(packNuclei(state.nuclei, state.bonds.spotsOfNucleus)),
      ).toEqual(
        new Uint8Array(packNuclei(engine.nuclei, engine.bonds.spotsOfNucleus)),
      );
      expect(new Uint8Array(packSpots(state.bonds))).toEqual(
        new Uint8Array(packSpots(engine.bonds)),
      );
      expect(
        state.bonds.slotOccupant.subarray(0, 2 * state.bonds.spotCount),
      ).toEqual(
        engine.bonds.slotOccupant.subarray(0, 2 * engine.bonds.spotCount),
      );
      expect(state.grid.ex).toEqual(engine.grid.ex);
      expect(state.grid.ey).toEqual(engine.grid.ey);
      expect(state.grid.bz).toEqual(engine.grid.bz);
      expect(state.grid.rho).toEqual(engine.grid.rho);
      expect(state.grid.phi).toEqual(engine.grid.phi);
      expect(state.grid.nodeElectrodeId).toEqual(engine.grid.nodeElectrodeId);
    });
  }
});
