/**
 * @module feasibility/harness.ts — Feasibility test harness and case registry.
 * @scope Owns `CASES` (`f1Case`..`f8Case`) and re-exports `FeasibilityResult`, `FeasibilityCase`, `RunOptions` and `resolveWorldSettings` from `./types.js`.
 * @anti-scope Must never contain case logic or pass criteria; cases live in `feasibility/cases/`.
 * @invariants
 * - THE harness module SHALL list every case in `CASES` in ascending case order so `feasibility/run.ts --only <id>` can resolve it.
 */

export type { FeasibilityResult, FeasibilityCase, RunOptions } from './types.js';
export { resolveWorldSettings } from './types.js';
import type { FeasibilityCase } from './types.js';

import { f1Case } from './cases/f1-ohmic-width.js';
import { f2Case } from './cases/f2-field-before-flow.js';
import { f3Case } from './cases/f3-energy-through-field.js';
import { f4Case } from './cases/f4-capacitor.js';
import { f5Case } from './cases/f5-inductor.js';
import { f6Case } from './cases/f6-resistance-vs-temperature.js';
import { f7Case } from './cases/f7-silicon-temperature.js';
import { f8Case } from './cases/f8-vacancy-drift.js';

export const CASES: FeasibilityCase[] = [
  f1Case,
  f2Case,
  f3Case,
  f4Case,
  f5Case,
  f6Case,
  f7Case,
  f8Case,
];
