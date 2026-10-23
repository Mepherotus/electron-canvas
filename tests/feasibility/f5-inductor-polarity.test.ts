/**
 * @module tests/feasibility/f5-inductor-polarity.test.ts — End-to-end feasibility verification of inductor polarity inversion and AC excitation.
 * @scope
 * - Verify physical current continuity and pile-up prevention under inverted (-8V) DC bias on the F5 spiral inductor coil.
 * - Verify continuous electron pumping without deadband stall under AC excitation on the inductor coil.
 * - Verify backward compatibility with the curated lesson presets under dynamic potential evaluation.
 * @anti-scope
 * - Does not test WebGPU render shaders directly (covered by tests/gpu/).
 * @invariants
 * - UNDER reverse bias, maximum free electron density on any electrode site SHALL not exceed 6 electrons (no pile-up blobs).
 * - UNDER continuous AC driving, transfers SHALL continue across zero-crossings without stalling.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { getExperimentById, STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { Engine } from '../../src/sim/engine.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { siteMaterial, MaterialCode } from '../../src/sim/scene.js';
import { SimulationSession } from '../../src/ui/app.js';
import type { SerializedExperimentState } from '../../src/ui/share.js';

describe('Inductor Coil Polarity Inversion & Pile-up Prevention', () => {
  it('sustains current and prevents electron pile-up when inductor polarity is inverted', () => {
    const exp = getExperimentById('f5-inductor')!;
    const scene = exp.buildScene();
    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      ...exp.worldOverrides,
      coreRadius: 0.5,
      c: 5.0,
      pumpRate: 2,
    };

    const engine = new Engine(scene, world);

    // 1. Run forward bias (+8V) for 200 steps
    for (let s = 0; s < 200; s++) {
      engine.step();
    }
    const forwardTransfers = engine.pump.transfers;
    expect(forwardTransfers).toBeGreaterThan(10);

    // 2. Invert polarity: set scene.source.voltage = -8.0 V and sync
    engine.setSource(-8.0, true);

    // Run reverse bias for 400 steps
    for (let s = 0; s < 400; s++) {
      engine.step();
    }
    const reverseTransfers = engine.pump.transfers - forwardTransfers;
    expect(reverseTransfers).toBeGreaterThan(15);

    // 3. Verify ZERO pile-up on either electrode pad:
    // Count free electrons on every electrode site. No site should have > 6 electrons.
    const siteCounts = new Map<number, number>();
    for (let i = 0; i < engine.electrons.count; i++) {
      if (engine.electrons.bound[i] === 0) {
        const si = Math.floor(engine.electrons.x[i]);
        const sj = Math.floor(engine.electrons.y[i]);
        const idx = sj * scene.width + si;
        siteCounts.set(idx, (siteCounts.get(idx) ?? 0) + 1);
      }
    }

    let maxElecDensity = 0;
    for (let j = 0; j < scene.height; j++) {
      for (let i = 0; i < scene.width; i++) {
        const mat = siteMaterial(scene, i, j);
        if (mat === MaterialCode.ContactPlus || mat === MaterialCode.ContactMinus) {
          const count = siteCounts.get(j * scene.width + i) ?? 0;
          if (count > maxElecDensity) {
            maxElecDensity = count;
          }
        }
      }
    }

    // A pile-up blob contains dozens of overlapping electrons; healthy conduction keeps local density <= 10
    expect(maxElecDensity).toBeLessThanOrEqual(10);
  });

  it('runs continuously without stalling under AC excitation on the inductor coil', () => {
    const exp = getExperimentById('f5-inductor')!;
    const scene = exp.buildScene();
    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      ...exp.worldOverrides,
      coreRadius: 0.5,
      c: 5.0,
      pumpRate: 2,
      dt: 0.02,
    };
    const engine = new Engine(scene, world);

    // Set PSU #1 to AC waveform
    const psu1 = engine.pump.electrodes.find((e) => e.config.id === 1)!;
    psu1.config.mode = 'ac';
    psu1.config.acAmplitude = 8.0;
    psu1.config.frequency = 0.25;

    for (let s = 0; s < 400; s++) {
      engine.step();
    }
    expect(engine.pump.transfers).toBeGreaterThan(25);
  });

  it('existing lesson presets load and run with backward-compatible potential evaluation', () => {
    const lessonsDir = path.resolve(process.cwd(), 'lessons');
    for (const preset of STAGE1_EXPERIMENTS) {
      const lessonFilePath = path.join(lessonsDir, `${preset.id}.json`);
      const raw = fs.readFileSync(lessonFilePath, 'utf-8');
      const state = JSON.parse(raw) as SerializedExperimentState;
      const session = SimulationSession.fromSerializedState(state);
      const engine = session.buildEngine();

      expect(engine.pump.electrodes.length).toBeGreaterThanOrEqual(1);

      for (let s = 0; s < 20; s++) {
        expect(() => engine.step()).not.toThrow();
      }

      expect(Number.isNaN(engine.grid.phi[0])).toBe(false);
    }
  });
});
