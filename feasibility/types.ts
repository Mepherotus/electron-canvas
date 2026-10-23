/**
 * Types and shared settings resolver for feasibility suite.
 */

import type { WorldSettings, StabilityReport } from '../src/sim/world.js';
import { DEFAULT_WORLD } from '../src/sim/world.js';
import type { MaterialOverrides } from './materialOverrides.js';

export type { MaterialOverrides } from './materialOverrides.js';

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
