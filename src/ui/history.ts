// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/history.ts — Implements bounded undo/redo history stack for canvas scene dimensions, materials, electrodes, and probes.
 * @scope Owns `CanvasSnapshot`, `SceneHistoryStack`, and `UndoRedoStack` (`createSnapshot`, `pushSnapshot`, `pushCurrent`, `undo`, `redo`, `restoreSnapshot`, `canUndo`, `canRedo`, `clear`).
 * @anti-scope Must never import WebGPU, DOM, or animation loop modules.
 * @invariants
 * - WHEN a snapshot is created, THE history module SHALL clone `scene.materials` into a fresh `Uint8Array` and store `width`, `height`, `electrodes`, and optional `probes` so subsequent mutations or grid resizes never alter stored history.
 * - THE history module SHALL enforce a strict maximum capacity (default 30 snapshots) by shifting old entries from the bottom of the undo stack.
 * - WHEN a new snapshot is pushed, THE history module SHALL empty the redo stack.
 */

import type { Scene, ElectrodeConfig } from '../sim/scene.js';
import type { Probe } from './probes.js';

export interface CanvasSnapshot {
  width: number;
  height: number;
  materials: Uint8Array;
  electrodes?: ElectrodeConfig[];
  probes?: Probe[];
}

export class SceneHistoryStack {
  private readonly capacity: number;
  private readonly undoStack: CanvasSnapshot[] = [];
  private readonly redoStack: CanvasSnapshot[] = [];
  private _lastApplied: CanvasSnapshot | null = null;

  constructor(capacity: number = 30) {
    this.capacity = capacity;
  }

  get maxDepth(): number {
    return this.capacity;
  }

  get lastAppliedSnapshot(): CanvasSnapshot | null {
    return this._lastApplied;
  }

  createSnapshot(scene: Scene, probes?: Probe[]): CanvasSnapshot {
    return {
      width: scene.width,
      height: scene.height,
      materials: new Uint8Array(scene.materials),
      electrodes: scene.electrodes ? scene.electrodes.map((e) => ({ ...e })) : undefined,
      probes: probes ? probes.map((p) => ({ ...p })) : undefined,
    };
  }

  pushSnapshot(snapshot: CanvasSnapshot): void {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.capacity) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  pushCurrent(scene: Scene, probes?: Probe[]): void {
    this.pushSnapshot(this.createSnapshot(scene, probes));
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(scene: Scene, currentProbes?: Probe[]): boolean {
    if (!this.canUndo()) return false;
    this.redoStack.push(this.createSnapshot(scene, currentProbes));
    if (this.redoStack.length > this.capacity) {
      this.redoStack.shift();
    }
    const snap = this.undoStack.pop()!;
    this.restoreSnapshot(scene, snap);
    return true;
  }

  redo(scene: Scene, currentProbes?: Probe[]): boolean {
    if (!this.canRedo()) return false;
    this.undoStack.push(this.createSnapshot(scene, currentProbes));
    if (this.undoStack.length > this.capacity) {
      this.undoStack.shift();
    }
    const snap = this.redoStack.pop()!;
    this.restoreSnapshot(scene, snap);
    return true;
  }

  restoreSnapshot(scene: Scene, snap: CanvasSnapshot): void {
    if (
      snap.width > 0 &&
      snap.height > 0 &&
      (scene.width !== snap.width ||
        scene.height !== snap.height ||
        scene.materials.length !== snap.materials.length)
    ) {
      scene.width = snap.width;
      scene.height = snap.height;
      scene.materials = new Uint8Array(snap.materials);
    } else {
      scene.materials.set(snap.materials);
    }
    scene.electrodes = snap.electrodes ? snap.electrodes.map((e) => ({ ...e })) : undefined;
    this._lastApplied = snap;
  }

  clear(): void {
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this._lastApplied = null;
  }

  get undoCount(): number {
    return this.undoStack.length;
  }

  get redoCount(): number {
    return this.redoStack.length;
  }
}

export { SceneHistoryStack as UndoRedoStack };
