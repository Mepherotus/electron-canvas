#!/usr/bin/env node
/**
 * @module feasibility/report-tables.ts — CLI (`npx tsx feasibility/report-tables.ts [dir]`) that renders markdown summary and speed/budget tables from feasibility result JSON files.
 * @scope Owns `TaggedResult`, `EmergedStatus`, `EmergedStatusResult`, `loadResults`, `emergedStatus`, `renderSummaryTable`, `renderBudgetTable`, and `runReportTablesCli`.
 * @anti-scope Must never run simulations or rewrite result JSON files; it only reads `feasibility/results/`.
 * @invariants
 * - THE report-tables module SHALL classify each case as `yes`, `with tuned settings` (only a `tune*`-tagged run passes) or `no` from the stored results alone, so a case that passes only with overrides is never reported as emerging by default.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { FeasibilityResult } from './types.js';

export interface TaggedResult {
  file: string;
  tag: string;
  result: FeasibilityResult;
}

export type EmergedStatus = 'yes' | 'with tuned settings' | 'no';

export interface EmergedStatusResult {
  status: EmergedStatus;
  file: string;
}

/**
 * Loads all feasibility result JSON files from the given directory,
 * ignoring subdirectories such as quick/.
 */
export function loadResults(dir: string): TaggedResult[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: TaggedResult[] = [];

  for (const dirent of entries) {
    if (dirent.isDirectory()) continue;
    if (dirent.name === 'quick') continue;
    if (!dirent.name.endsWith('.json')) continue;

    const fullPath = path.join(dir, dirent.name);
    const content = fs.readFileSync(fullPath, 'utf-8');
    const result = JSON.parse(content) as FeasibilityResult;

    const baseName = dirent.name.replace(/\.json$/i, '');
    let tag = 'default';
    if (result.id && baseName.startsWith(`${result.id}-`)) {
      tag = baseName.slice(result.id.length + 1);
    } else {
      const dashIdx = baseName.indexOf('-');
      tag = dashIdx >= 0 ? baseName.slice(dashIdx + 1) : 'default';
    }

    results.push({
      file: dirent.name,
      tag,
      result,
    });
  }

  results.sort((a, b) =>
    a.file.localeCompare(b.file, undefined, { numeric: true }),
  );
  return results;
}

/**
 * Determines the emergence status for a case ID across all tagged results.
 * - 'yes' if the 'default' tag passes
 * - 'with tuned settings' if any passing tune* tag exists (picks first passing)
 * - otherwise 'no', pointing at the default file
 */
export function emergedStatus(
  id: string,
  rs: TaggedResult[],
): EmergedStatusResult {
  const idResults = rs.filter((r) => r.result.id === id);
  const defaultResult = idResults.find((r) => r.tag === 'default');

  if (defaultResult && defaultResult.result.passed) {
    return { status: 'yes', file: defaultResult.file };
  }

  const passingTune = idResults
    .filter((r) => /^tune/i.test(r.tag) && r.result.passed)
    .sort((a, b) => a.tag.localeCompare(b.tag, undefined, { numeric: true }));

  if (passingTune.length > 0) {
    return { status: 'with tuned settings', file: passingTune[0].file };
  }

  return {
    status: 'no',
    file: defaultResult ? defaultResult.file : `${id}-default.json`,
  };
}

/**
 * Validates engine consistency across results.
 * Throws if engine is dirty or if results disagree on commit.
 */
function validateEngineState(rs: TaggedResult[]): void {
  for (const r of rs) {
    if (r.result.engineDirty) {
      throw new Error('dirty engine');
    }
  }

  const commits = new Set(rs.map((r) => r.result.engineCommit));
  if (commits.size > 1) {
    throw new Error('mixed engine commits');
  }
}

/**
 * Renders a markdown summary table of results.
 * Columns: ID | Payoff | Emerged | Source file | Notes
 */
export function renderSummaryTable(rs: TaggedResult[]): string {
  validateEngineState(rs);

  const lines: string[] = [
    '| ID | Payoff | Emerged | Source file | Notes |',
    '| --- | --- | --- | --- | --- |',
  ];

  const ids = Array.from(new Set(rs.map((r) => r.result.id))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

  for (const id of ids) {
    const { status, file } = emergedStatus(id, rs);
    const chosen =
      rs.find((r) => r.result.id === id && r.file === file) ??
      rs.find((r) => r.result.id === id);
    if (!chosen) continue;

    const payoff = chosen.result.title;
    const notes = chosen.result.notes.join('; ');
    lines.push(`| ${id} | ${payoff} | ${status} | ${file} | ${notes} |`);
  }

  return lines.join('\n');
}

/**
 * Renders a markdown scale & speed budget table.
 * Columns: ID | Particles | Cells | stepsToPayoff | Steps/s for 30 s
 * Uses the file chosen by emergedStatus for each ID.
 */
export function renderBudgetTable(rs: TaggedResult[]): string {
  const lines: string[] = [
    '| ID | Particles | Cells | stepsToPayoff | Steps/s for 30 s |',
    '| --- | --- | --- | --- | --- |',
  ];

  const ids = Array.from(new Set(rs.map((r) => r.result.id))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

  for (const id of ids) {
    const { file } = emergedStatus(id, rs);
    const chosen =
      rs.find((r) => r.result.id === id && r.file === file) ??
      rs.find((r) => r.result.id === id);
    if (!chosen) continue;

    const particles = chosen.result.particles;
    const cells = chosen.result.cells;
    const stepsToPayoff = chosen.result.stepsToPayoff;
    const stepsPerSec = Math.ceil(stepsToPayoff / 30);

    lines.push(
      `| ${id} | ${particles} | ${cells} | ${stepsToPayoff} | ${stepsPerSec} |`,
    );
  }

  return lines.join('\n');
}

/**
 * CLI runner for report tables.
 */
export function runReportTablesCli(
  dir = process.argv[2] || 'feasibility/results',
): void {
  const rs = loadResults(dir);
  console.log(renderSummaryTable(rs));
  console.log('');
  console.log(renderBudgetTable(rs));
}

// When invoked directly from CLI
if (
  process.argv[1] &&
  (process.argv[1].endsWith('feasibility/report-tables.ts') ||
    process.argv[1].endsWith('feasibility/report-tables.js'))
) {
  runReportTablesCli();
}
