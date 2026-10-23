/**
 * @module src/ui/history.ts — Implements bounded undo/redo history stack for canvas scene materials and electrodes.
 * @scope Owns `CanvasSnapshot` and `SceneHistoryStack` (`createSnapshot`, `pushSnapshot`, `pushCurrent`, `undo`, `redo`, `canUndo`, `canRedo`, `clear`).
 * @anti-scope Must never import WebGPU, DOM, or animation loop modules.
 * @invariants
 * - WHEN a snapshot is created, THE history module SHALL clone `scene.materials` into a fresh `Uint8Array` so subsequent mutations never alter stored history.
 * - THE history module SHALL enforce a strict maximum capacity (default 32 snapshots) by shifting old entries from the bottom of the undo stack.
 * - WHEN a new snapshot is pushed, THE history module SHALL empty the redo stack.
 */

import type { Scene, ElectrodeConfig } from '../sim/scene.js';

export interface CanvasSnapshot {
  materials: Uint8Array;
  electrodes?: ElectrodeConfig[];
}

export class SceneHistoryStack {
  private readonly capacity: number;
  private readonly undoStack: CanvasSnapshot[] = [];
  private readonly redoStack: CanvasSnapshot[] = [];

  constructor(capacity: number = 32) {
    this.capacity = capacity;
  }

  createSnapshot(scene: Scene): CanvasSnapshot {
    return {
      materials: new Uint8Array(scene.materials),
      electrodes: scene.electrodes ? scene.electrodes.map((e) => ({ ...e })) : undefined,
    };
  }

  pushSnapshot(snapshot: CanvasSnapshot): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.capacity) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  pushCurrent(scene: Scene): void {
    this.pushSnapshot(this.createSnapshot(scene));
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(scene: Scene): boolean {
    if (!this.canUndo()) return false;
    this.redoStack.push(this.createSnapshot(scene));
    if (this.redoStack.length > this.capacity) {
      this.redoStack.shift();
    }
    const snap = this.undoStack.pop()!;
    this.applySnapshot(scene, snap);
    return true;
  }

  redo(scene: Scene): boolean {
    if (!this.canRedo()) return false;
    this.undoStack.push(this.createSnapshot(scene));
    if (this.undoStack.length > this.capacity) {
      this.undoStack.shift();
    }
    const snap = this.redoStack.pop()!;
    this.applySnapshot(scene, snap);
    return true;
  }

  private applySnapshot(scene: Scene, snap: CanvasSnapshot): void {
    scene.materials.set(snap.materials);
    scene.electrodes = snap.electrodes ? snap.electrodes.map((e) => ({ ...e })) : undefined;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }

  get undoCount(): number {
    return this.undoStack.length;
  }

  get redoCount(): number {
    return this.redoStack.length;
  }
}
