import { describe, it, expect } from 'vitest';
import { SceneHistoryStack } from '../../src/ui/history.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { SimulationSession } from '../../src/ui/app.js';

describe('SceneHistoryStack (Canvas Undo/Redo)', () => {
  it('manages undo and redo stacks with deep copies of material buffers', () => {
    const stack = new SceneHistoryStack(32);
    const scene = createScene(4, 4, 1);
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undoCount).toBe(0);
    expect(stack.redoCount).toBe(0);

    // Initial state: vacuum
    const snap0 = stack.createSnapshot(scene);
    paintRect(scene, 0, 0, 2, 2, MaterialCode.Metal);
    stack.pushSnapshot(snap0);

    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undoCount).toBe(1);
    expect(stack.redoCount).toBe(0);
    expect(scene.materials[0]).toBe(MaterialCode.Metal);

    // Perform Undo -> restores vacuum
    const undoSuccess = stack.undo(scene);
    expect(undoSuccess).toBe(true);
    expect(scene.materials[0]).toBe(MaterialCode.Vacuum);
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(true);
    expect(stack.undoCount).toBe(0);
    expect(stack.redoCount).toBe(1);

    // Perform Redo -> restores metal
    const redoSuccess = stack.redo(scene);
    expect(redoSuccess).toBe(true);
    expect(scene.materials[0]).toBe(MaterialCode.Metal);
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);
    expect(stack.undoCount).toBe(1);
    expect(stack.redoCount).toBe(0);
  });

  it('enforces maximum capacity of 32 snapshots without memory leak', () => {
    const stack = new SceneHistoryStack(32);
    const scene = createScene(2, 2, 1);
    for (let k = 1; k <= 40; k++) {
      const snap = stack.createSnapshot(scene);
      scene.materials[0] = (k % 5) + 1;
      stack.pushSnapshot(snap);
    }
    expect(stack.undoCount).toBe(32);
  });

  it('mutating scene in place after snapshot does not corrupt stored history', () => {
    const stack = new SceneHistoryStack(32);
    const scene = createScene(4, 4, 1);
    scene.materials[0] = MaterialCode.Silicon;
    scene.electrodes = [
      {
        id: 1,
        label: 'E1',
        mode: 'dc',
        dcVoltage: 5,
        acAmplitude: 0,
        frequency: 0,
        phase: 0,
        workFunction: 0.08,
      },
    ];

    const snap = stack.createSnapshot(scene);
    stack.pushSnapshot(snap);

    // Mutate scene in place
    scene.materials[0] = MaterialCode.Metal;
    scene.electrodes![0].dcVoltage = 10;
    scene.electrodes!.push({
      id: 2,
      label: 'E2',
      mode: 'ac',
      dcVoltage: 0,
      acAmplitude: 2,
      frequency: 1,
      phase: 0,
      workFunction: 0.08,
    });

    // The snapshot inside stack should be unaffected
    expect(stack.canUndo()).toBe(true);
    const undoOk = stack.undo(scene);
    expect(undoOk).toBe(true);
    expect(scene.materials[0]).toBe(MaterialCode.Silicon);
    expect(scene.electrodes).toBeDefined();
    expect(scene.electrodes!.length).toBe(1);
    expect(scene.electrodes![0].dcVoltage).toBe(5);
  });

  it('clears history stack with clear()', () => {
    const stack = new SceneHistoryStack(32);
    const scene = createScene(4, 4, 1);
    stack.pushCurrent(scene);
    expect(stack.canUndo()).toBe(true);
    expect(stack.undoCount).toBe(1);
    stack.clear();
    expect(stack.canUndo()).toBe(false);
    expect(stack.undoCount).toBe(0);
    expect(stack.canRedo()).toBe(false);
    expect(stack.redoCount).toBe(0);
  });

  it('SimulationSession pushes undo snapshots on paintStroke and paintBox only when changed', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    session.selectedBrush = 'metal';

    expect(session.canUndo()).toBe(false);

    // 1. Paint metal on vacuum cell -> changed is true -> snapshot pushed
    const changed1 = session.onPaintStroke(1, 1, 1, 1);
    expect(changed1).toBe(true);
    expect(session.canUndo()).toBe(true);

    // 2. Undo restores original vacuum and increments sceneVersion
    const vBefore = session.sceneVersion;
    const okUndo = session.undo();
    expect(okUndo).toBe(true);
    expect(session.sceneVersion).toBeGreaterThan(vBefore);
    expect(session.canRedo()).toBe(true);

    // 3. Redo restores painted metal
    const okRedo = session.redo();
    expect(okRedo).toBe(true);
    expect(session.canRedo()).toBe(false);
  });

  it('SimulationSession clearScene pushes snapshot enabling full canvas recovery', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.clearScene();
    expect(session.canUndo()).toBe(true);
    session.undo();
    // Pre-cleared materials are restored!
    expect(session.scene.materials.some((m) => m !== MaterialCode.Vacuum)).toBe(true);
  });

  it('groups continuous drag stroke between beginStroke and endStroke into a single undo step', () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.setTeacherUnlock(true);
    session.selectedBrush = 'metal';

    session.beginStroke();
    session.onPaintStroke(1, 1, 1, 2);
    session.onPaintStroke(1, 2, 1, 3);
    session.onPaintStroke(1, 3, 1, 4);
    session.endStroke();

    expect(session.history.undoCount).toBe(1);
    expect(session.canUndo()).toBe(true);

    session.undo();
    expect(session.canUndo()).toBe(false);
    expect(session.scene.materials[1 * session.scene.width + 1]).toBe(MaterialCode.Vacuum);
    expect(session.scene.materials[4 * session.scene.width + 1]).toBe(MaterialCode.Vacuum);
  });
});
