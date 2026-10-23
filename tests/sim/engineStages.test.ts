import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { loopWithSwitchScene, metalBlockScene } from './helpers.js';

const LOOP_HASH = '2fae2fdc';
const BLOCK_HASH = '6dce81a1';

describe('Engine stage split', () => {
  it('loop circuit with pump: state hash unchanged by the refactor', () => {
    const e = new Engine(loopWithSwitchScene(4));
    e.setSource(1, true);
    e.run(300);
    expect(e.stateHash()).toBe(LOOP_HASH);
  });

  it('metal block with thermostat: state hash unchanged by the refactor', () => {
    const e = new Engine(metalBlockScene(9), { heatExchangeRate: 0.05 });
    e.run(300);
    expect(e.stateHash()).toBe(BLOCK_HASH);
  });

  it('step() equals the stage sequence', () => {
    const a = new Engine(loopWithSwitchScene(5)); a.setSource(1, true);
    const b = new Engine(loopWithSwitchScene(5)); b.setSource(1, true);
    for (let k = 0; k < 50; k++) {
      a.step();
      b.stageHalfB(); b.stagePush(); b.stageBondEvents(); b.stagePump(); b.stageDeposit();
      b.stageAdvanceE(); b.stageHalfB(); b.stageThermostat(); b.finishStep();
    }
    expect(b.stateHash()).toBe(a.stateHash());
    expect(b.stepCount).toBe(50);
  });

  it('pump state round-trips', () => {
    const e = new Engine(loopWithSwitchScene(6)); e.setSource(1, true); e.run(20);
    const s = e.pump.getState();
    const f = new Engine(loopWithSwitchScene(6));
    f.pump.setState(s);
    expect(f.pump.getState()).toEqual(s);
  });
});
