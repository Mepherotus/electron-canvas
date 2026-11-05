#!/usr/bin/env node
/**
 * @module feasibility/run.ts — CLI runner (`npm run feasibility`) for feasibility cases F1 through F8.
 * @scope Owns `CliOptions`, `parseArgs` (`--quick`, `--only`, `--seeds`, `--lesson-world`, `--set key=value`, `--set mat.<Material>.<field>=value`, `--tag`), `resultPath`, `getEngineCommit`, `getEngineDirty`, and `runFeasibilityCli`.
 * @anti-scope Must never weaken a case's pass criteria; overrides are recorded in the result file so tuned runs stay distinguishable.
 * @invariants
 * - WHEN a case finishes, THE run module SHALL write its result JSON under `feasibility/results/` (or `feasibility/results/quick/` with `--quick`) named by case id and optional tag, recording the engine commit and whether the working tree was dirty.
 * - WHEN `--lesson-world` is passed, THE run module SHALL merge `LESSON_WORLD_OVERRIDES` into `opts.overrides` so any subsequent `--set` flags take precedence.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { CASES, type FeasibilityResult } from './harness.js';
import { LESSON_WORLD_OVERRIDES } from './types.js';
import type { WorldSettings } from '../src/sim/world.js';
import {
  type MaterialOverrides,
  withMaterialOverrides,
} from './materialOverrides.js';
import type { MaterialCode } from '../src/sim/materials.js';

export interface CliOptions {
  quick: boolean;
  only?: string;
  tag?: string;
  seeds?: number[];
  overrides: Partial<WorldSettings>;
  materials: MaterialOverrides;
}

function applySetArg(pair: string, opts: CliOptions): void {
  const eqIdx = pair.indexOf('=');
  if (eqIdx <= 0) return;
  const k = pair.slice(0, eqIdx);
  const v = pair.slice(eqIdx + 1);
  const parsedVal = isNaN(Number(v)) ? v : Number(v);

  if (k.startsWith('mat.')) {
    // format: mat.<MaterialName>.<field>=<number>
    const parts = k.slice(4).split('.');
    if (parts.length === 2) {
      const [matName, field] = parts;
      const matKey = matName as keyof typeof MaterialCode;
      if (!opts.materials[matKey]) {
        opts.materials[matKey] = {} as any;
      }
      (opts.materials[matKey] as Record<string, unknown>)[field] = parsedVal;
    }
  } else {
    (opts.overrides as Record<string, unknown>)[k] = parsedVal;
  }
}

export function parseArgs(args: string[]): CliOptions {
  const opts: CliOptions = {
    quick: false,
    overrides: {},
    materials: {},
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--quick') {
      opts.quick = true;
    } else if (arg === '--lesson-world') {
      Object.assign(opts.overrides, LESSON_WORLD_OVERRIDES);
    } else if (arg === '--only' && i + 1 < args.length) {
      opts.only = args[++i];
    } else if (arg.startsWith('--only=')) {
      opts.only = arg.slice(7);
    } else if (arg === '--tag' && i + 1 < args.length) {
      opts.tag = args[++i];
    } else if (arg.startsWith('--tag=')) {
      opts.tag = arg.slice(6);
    } else if (arg === '--seeds' && i + 1 < args.length) {
      const val = args[++i];
      opts.seeds = val.split(',').map((s) => Number(s.trim()));
    } else if (arg.startsWith('--seeds=')) {
      const val = arg.slice(8);
      opts.seeds = val.split(',').map((s) => Number(s.trim()));
    } else if (arg === '--set' && i + 1 < args.length) {
      applySetArg(args[++i], opts);
    } else if (arg.startsWith('--set=')) {
      applySetArg(arg.slice(6), opts);
    }
  }

  return opts;
}

export function resultPath(id: string, tag: string | undefined, quick: boolean): string {
  const filename = tag ? `${id}-${tag}.json` : `${id}.json`;
  return quick
    ? path.join('feasibility', 'results', 'quick', filename)
    : path.join('feasibility', 'results', filename);
}

export function getEngineCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function getEngineDirty(): boolean {
  try {
    const out = execSync(
      'git status --porcelain -- src/sim feasibility/cases feasibility/scenes.ts feasibility/analysis.ts',
      { encoding: 'utf-8' },
    ).trim();
    return out.length > 0;
  } catch {
    return false;
  }
}

export function runFeasibilityCli(rawArgs: string[] = process.argv.slice(2)): FeasibilityResult[] {
  const opts = parseArgs(rawArgs);

  let selectedCases = CASES;
  if (opts.only) {
    const target = opts.only.toLowerCase();
    selectedCases = CASES.filter(
      (c) =>
        c.id.toLowerCase() === target ||
        c.title.toLowerCase() === target ||
        `${c.id.toLowerCase()}-${c.title.toLowerCase()}`.includes(target),
    );
    if (selectedCases.length === 0) {
      console.error(`Error: No case found matching "${opts.only}". Available: ${CASES.map((c) => c.id).join(', ')}`);
      process.exit(1);
    }
  }

  const engineCommit = getEngineCommit();
  const engineDirty = getEngineDirty();

  console.log(`Running ${selectedCases.length} feasibility case(s)${opts.quick ? ' [QUICK MODE]' : ''}...`);

  const results: FeasibilityResult[] = [];

  for (const c of selectedCases) {
    console.log(`-> Running ${c.id}: ${c.title}...`);
    const r = withMaterialOverrides(opts.materials, () =>
      c.run({
        quick: opts.quick,
        world: opts.overrides,
        seeds: opts.seeds,
      }),
    );
    r.materialOverrides = opts.materials;
    r.engineCommit = engineCommit;
    r.engineDirty = engineDirty;
    results.push(r);

    const outPath = resultPath(r.id, opts.tag, opts.quick);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(r, null, 2), 'utf-8');
    console.log(`   [${r.passed ? 'PASS' : 'FAIL'}] in ${r.wallSeconds.toFixed(2)}s -> saved to ${outPath}`);
  }

  console.log('\n================================== SUMMARY TABLE ==================================');
  console.table(
    results.map((r) => ({
      ID: r.id,
      Title: r.title,
      Passed: r.passed ? 'PASS' : 'FAIL',
      Steps: r.steps,
      Particles: r.particles,
      Cells: r.cells,
      'Wall(s)': r.wallSeconds.toFixed(2),
      'Payoff Step': r.stepsToPayoff,
    })),
  );
  console.log('===================================================================================\n');

  for (const r of results) {
    if (r.notes.length > 0) {
      console.log(`[${r.id}] Notes:`);
      for (const n of r.notes) {
        console.log(`   - ${n}`);
      }
    }
  }

  return results;
}

// When invoked directly from CLI
if (process.argv[1] && (process.argv[1].endsWith('feasibility/run.ts') || process.argv[1].endsWith('feasibility/run.js'))) {
  runFeasibilityCli();
}
