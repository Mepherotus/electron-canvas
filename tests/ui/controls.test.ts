import { describe, it, expect } from 'vitest';
import { SimulationSession } from '../../src/ui/app.js';

describe('UI Controls: Voltage Clamping (Task 4.1)', () => {
  it('sets source voltage to 18.5 V and clamps values outside [-20, 20]', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');

    // Setting 18.5 V within range [-20, 20]
    session.setSourceVoltage(18.5);
    expect(session.scene.source.voltage).toBe(18.5);
    expect(session.engine.scene.source.voltage).toBe(18.5);

    // Clamps above +20 V
    session.setSourceVoltage(25.0);
    expect(session.scene.source.voltage).toBe(20.0);
    expect(session.engine.scene.source.voltage).toBe(20.0);

    // Clamps below -20 V
    session.setSourceVoltage(-28.0);
    expect(session.scene.source.voltage).toBe(-20.0);
    expect(session.engine.scene.source.voltage).toBe(-20.0);

    // Negative within range
    session.setSourceVoltage(-15.5);
    expect(session.scene.source.voltage).toBe(-15.5);
    expect(session.engine.scene.source.voltage).toBe(-15.5);
  });

  it('sanitizes NaN, normalizes -0, and clamps Infinities in setSourceVoltage', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');

    // NaN sanitization -> sets to 0
    session.setSourceVoltage(NaN);
    expect(session.scene.source.voltage).toBe(0);
    expect(session.engine.scene.source.voltage).toBe(0);
    expect(Number.isNaN(session.scene.source.voltage)).toBe(false);

    // -0 normalization -> sets to +0 (Object.is(-0, false))
    session.setSourceVoltage(-0);
    expect(session.scene.source.voltage).toBe(0);
    expect(Object.is(session.scene.source.voltage, -0)).toBe(false);
    expect(Object.is(session.scene.source.voltage, 0)).toBe(true);
    expect(Object.is(session.engine.scene.source.voltage, -0)).toBe(false);
    expect(Object.is(session.engine.scene.source.voltage, 0)).toBe(true);

    // Infinity clamping -> clamps to +20
    session.setSourceVoltage(Infinity);
    expect(session.scene.source.voltage).toBe(20.0);
    expect(session.engine.scene.source.voltage).toBe(20.0);

    // -Infinity clamping -> clamps to -20
    session.setSourceVoltage(-Infinity);
    expect(session.scene.source.voltage).toBe(-20.0);
    expect(session.engine.scene.source.voltage).toBe(-20.0);
  });
});

describe('UI Controls: dopantStride and autoInsulate (Task 5.1)', () => {
  it('initializes dopantStride = 2 and autoInsulate = false on SimulationSession', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    expect(session.dopantStride).toBe(2);
    expect(session.autoInsulate).toBe(false);
  });

  it('setDopantStride updates dopantStride to valid strides (1, 2, 3) and ignores invalid', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.setDopantStride(3);
    expect(session.dopantStride).toBe(3);

    session.setDopantStride(1);
    expect(session.dopantStride).toBe(1);

    session.setDopantStride(2);
    expect(session.dopantStride).toBe(2);

    // Invalid stride ignored
    // @ts-expect-error testing invalid input runtime safety
    session.setDopantStride(5);
    expect(session.dopantStride).toBe(2);
  });

  it('setAutoInsulate toggles autoInsulate boolean flag', () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    expect(session.autoInsulate).toBe(false);

    session.setAutoInsulate(true);
    expect(session.autoInsulate).toBe(true);

    session.setAutoInsulate(false);
    expect(session.autoInsulate).toBe(false);
  });

  it('session.onPaintStroke applies dopantStride and autoInsulate settings', async () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.clearScene();
    session.selectedBrush = 'donor';
    session.brushSize = 2;
    session.dopantStride = 2;

    const changed = session.onPaintStroke(2, 2, 5, 2);
    expect(changed).toBe(true);
    expect(session.sceneDirtyForRebuild).toBe(true);

    // Check that dopantStride: 2 was respected (sparse donor)
    const { MaterialCode, siteMaterial } = await import('../../src/sim/scene.js');
    expect(siteMaterial(session.scene, 2, 2)).toBe(MaterialCode.Donor);
    expect(siteMaterial(session.scene, 3, 2)).toBe(MaterialCode.Silicon);
    expect(siteMaterial(session.scene, 4, 2)).toBe(MaterialCode.Donor);
  });

  it('session.onPaintStroke with autoInsulate wraps metal with insulator', async () => {
    const session = new SimulationSession('f1-wide-vs-narrow');
    session.clearScene();
    session.selectedBrush = 'metal';
    session.brushSize = 1;
    session.setAutoInsulate(true);

    session.onPaintStroke(5, 5, 10, 5);

    const { MaterialCode, siteMaterial } = await import('../../src/sim/scene.js');
    expect(siteMaterial(session.scene, 5, 5)).toBe(MaterialCode.Metal);
    expect(siteMaterial(session.scene, 10, 5)).toBe(MaterialCode.Metal);
    expect(siteMaterial(session.scene, 4, 5)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(session.scene, 11, 5)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(session.scene, 5, 4)).toBe(MaterialCode.Insulator);
    expect(siteMaterial(session.scene, 5, 6)).toBe(MaterialCode.Insulator);
  });
});
