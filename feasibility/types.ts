/**
 * @module feasibility/types.ts — Shared types and the world-settings resolver for the feasibility suite.
 * @scope Owns `RunOptions`, `FeasibilityResult`, `FeasibilityCase`, `LESSON_WORLD_OVERRIDES`, and `resolveWorldSettings`; re-exports `MaterialOverrides`.
 * @anti-scope Must never import UI, DOM or WebGPU modules.
 * @invariants
 * - WHEN `resolveWorldSettings` overrides `c` without an explicit `dt`, THE types module SHALL merge onto `DEFAULT_WORLD` and reset `dt = 0.35 * dx / c` so the light Courant condition still holds before `new Engine(...)` runs `checkStability`.
 * - THE types module SHALL export `LESSON_WORLD_OVERRIDES` combining `CANONICAL_LESSON_WORLD` with `dt: DEFAULT_WORLD.dt` so lesson-regime feasibility runs match interactive preset world settings without importing `src/ui/*`.
 * @see ../docs/adr/0018-explicit-solver-regime-configuration.md
 */

import type { WorldSettings, StabilityReport } from '../src/sim/world.js';
import { CANONICAL_LESSON_WORLD, DEFAULT_WORLD } from '../src/sim/world.js';
import type { MaterialOverrides } from './materialOverrides.js';

export type { MaterialOverrides } from './materialOverrides.js';

export const LESSON_WORLD_OVERRIDES: Partial<WorldSettings> = {
  ...CANONICAL_LESSON_WORLD,
  dt: DEFAULT_WORLD.dt,
};

export interface RunOptions {
  quick: boolean;
  world?: Partial<WorldSettings>;
  seeds?: number[];
}

export interface FeasibilityResult {
  id: string;
  title: string;
  passed: boolean;
  criteria: string;
  measurements: Record<string, number>;
  world: WorldSettings;
  steps: number;
  particles: number;
  cells: number;
  wallSeconds: number;
  stepsToPayoff: number;
  notes: string[];
  quick: boolean;
  seeds: number[];
  scenarioSteps: number;
  stability: StabilityReport;
  materialOverrides?: MaterialOverrides;
  engineCommit?: string;
  engineDirty?: boolean;
}

export interface FeasibilityCase {
  id: string;
  title: string;
  run(opts: RunOptions): FeasibilityResult;
}

/**
 * Resolves WorldSettings by applying overrides to DEFAULT_WORLD.
 * When c is overridden, dt is automatically reset to 0.35 * dx / c
 * unless dt is explicitly provided in overrides.
 */
export function resolveWorldSettings(
  overrides?: Partial<WorldSettings>,
): WorldSettings {
  const world = { ...DEFAULT_WORLD, ...overrides };
  if (overrides && 'c' in overrides && overrides.c !== undefined) {
    if (!('dt' in overrides) || overrides.dt === undefined) {
      world.dt = (0.35 * world.dx) / world.c;
    }
  }
  return world;
}
