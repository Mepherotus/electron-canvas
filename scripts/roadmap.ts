#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/roadmap.ts — Deterministic, strictly redacted public release roadmap generator backed by `docs/ladder/`.
 * @scope Owns `ROADMAP_START_MARKER`, `ROADMAP_END_MARKER`, `ROADMAP_DOC_REL`, `README_REL`, `PUBLIC_RELEASES`, `MAX_README_MERMAID_BOXES`, `RoadmapResult`, `parseMilestoneTargets`, `normalizePublicStatus`, `escapeMermaidLabel`, `renderMermaidRoadmap`, `renderReadmeRoadmapBlock`, `injectReadmeRoadmap`, `renderRoadmapDoc`, `runRoadmap`, and `main`.
 * @anti-scope Must never import `child_process` or run `git`; must never emit internal phase IDs, `internal` phase rows, commit SHAs, or agent workflow metadata in public outputs; must never modify `docs/ladder/`.
 * @invariants
 * - WHEN `renderRoadmapDoc` or `renderReadmeRoadmapBlock` renders public output, THE generator SHALL include `internal` phases in aggregate progress counts only, strip internal workflow tokens (including `DEBT-`/`FRIC-` IDs and agent/tool names) from `phase.roadmap` summaries, and populate feature rows and Mermaid nodes strictly from those redacted summaries with opaque sequential node IDs.
 * - WHEN `renderMermaidRoadmap` builds the overview diagram, THE generator SHALL emit valid `flowchart TD` syntax with `classDef done|in_progress|planned` and at most `maxBoxes` node boxes by folding tail `Planned` (then `In Progress`) nodes, throwing if the budget cannot be met.
 * - WHEN `parseMilestoneTargets` reads `docs/ladder/INDEX.md`, THE generator SHALL extract only columns 1 and 2 of the `| Milestone | Target` table and return an empty map if the table is absent.
 * - WHEN `escapeMermaidLabel` formats a label, THE generator SHALL collapse whitespace and strip Mermaid-breaking characters before truncating on a word boundary so the final length is at most `maxLen` including any trailing ellipsis.
 * - WHEN `injectReadmeRoadmap` updates `README.md`, THE generator SHALL require exactly one ordered `ROADMAP_START_MARKER`/`ROADMAP_END_MARKER` pair and splice content literally without regex replacement hazards.
 * - WHEN `runRoadmap` encounters `dirErrors`, invalid/missing `Release`, missing `Roadmap` on a non-`internal` phase, a missing target table or public release target row, or missing `README.md` markers, THE generator SHALL fail closed without writing stale outputs.
 * - WHEN invoked with `--check`, THE generator SHALL write no files and exit `1` if any generated output differs from disk.
 * @see ./ladder.ts
 * @see ../docs/ladder/INDEX.md
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, loadLadder, type LadderDocument, type PhaseNode } from './ladder.js';

export const ROADMAP_START_MARKER = '<!-- roadmap:start -->';
export const ROADMAP_END_MARKER = '<!-- roadmap:end -->';
export const ROADMAP_DOC_REL = 'docs/ROADMAP.md';
export const README_REL = 'README.md';
export const PUBLIC_RELEASES = ['v2.0', 'v2.1', 'v2.2', 'v3.0'] as const;
export const MAX_README_MERMAID_BOXES = 15;

export type PublicStatus = 'Done' | 'In Progress' | 'Planned';

export interface RoadmapResult {
  ok: boolean;
  stale: string[];
  errors: string[];
}

function stripMdDecorations(raw: string): string {
  return raw
    .trim()
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^`|`$/g, '')
    .trim();
}

function releaseToMermaidId(release: string): string {
  return release.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

const PUBLIC_TOKEN_REDACTION =
  /\b(?:goldfish|elephant|worker|dsh|agy|claude|gemini|deepseek|argon|neon|carbon|helium|quota|budget|mutant|mutation|debt-\d+|fric-\d+|llvmpipe|dawn|rtx|flock|handoff|code-fit)\b|\.agent\/tmp|\/home\/|c:\\/gi;

function redactPublicSummary(text: string): string {
  return text
    .replace(PUBLIC_TOKEN_REDACTION, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/^\s*,\s*|\s*,\s*$/g, '')
    .trim();
}

function escapeTableCell(text: string): string {
  return text.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

/**
 * Parses the `| Milestone | Target` table from `docs/ladder/INDEX.md`, reading only
 * columns 1 and 2 and returning an empty `Map` if the table is absent.
 */
export function parseMilestoneTargets(indexMd: string): Map<string, string> {
  const targets = new Map<string, string>();
  const lines = indexMd.split(/\r?\n/);
  const headerIdx = lines.findIndex((line) => /^\|\s*Milestone\s*\|\s*Target\b[^|]*\|/i.test(line.trim()));
  if (headerIdx === -1) return targets;

  let i = headerIdx + 1;
  if (i < lines.length && /^\|\s*:?---+:?\s*\|/.test(lines[i]!.trim())) {
    i++;
  }

  while (i < lines.length) {
    const trimmed = lines[i]!.trim();
    if (!trimmed.startsWith('|')) break;
    const cells = trimmed.split('|').slice(1, -1);
    const rawMilestone = cells[0] ?? '';
    const rawTarget = cells[1] ?? '';
    const milestone = stripMdDecorations(rawMilestone);
    let target = stripMdDecorations(
      stripMdDecorations(rawTarget)
        .replace(/\s*\([^)]*\)\s*$/g, '')
        .trim(),
    );
    if (/^not yet estimated$/i.test(target)) {
      target = 'TBD';
    }
    if (milestone) {
      targets.set(milestone, target);
    }
    i++;
  }

  return targets;
}

/** Maps a ladder status string to a public bucket without exposing `BLOCKED (...)` details. */
export function normalizePublicStatus(status: string): PublicStatus {
  const token = status.trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  if (token === 'DONE') return 'Done';
  if (token === 'IN_PROGRESS') return 'In Progress';
  return 'Planned';
}

/**
 * Collapses whitespace and strips Mermaid-breaking characters before truncating
 * on a word boundary so the resulting string has length `<= maxLen` (including `…`).
 */
export function escapeMermaidLabel(text: string, maxLen: number = 52): string {
  const cleaned = text
    .replace(/["\[\]<>;#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLen <= 0) return '';
  if (cleaned.length <= maxLen) return cleaned;
  if (maxLen === 1) return '…';

  const limit = maxLen - 1;
  let slice = cleaned.slice(0, limit);
  const nextChar = cleaned[limit] ?? '';
  if (!/\s/.test(nextChar)) {
    const lastSpace = slice.lastIndexOf(' ');
    if (lastSpace > 0) {
      slice = slice.slice(0, lastSpace);
    }
  }
  return `${slice.trimEnd()}…`;
}

interface MilestoneBucket {
  release: string;
  relId: string;
  target: string;
  total: number;
  doneCount: number;
  singleDoneLabel: string | null;
  inProgress: string[];
  planned: string[];
  inProgressOverflow: number;
  plannedOverflow: number;
}

function countBucketBoxes(b: MilestoneBucket): number {
  let count = 0;
  if (b.doneCount > 0) count += 1;
  count += b.inProgress.length + (b.inProgressOverflow > 0 ? 1 : 0);
  count += b.planned.length + (b.plannedOverflow > 0 ? 1 : 0);
  return count;
}

function totalBoxes(buckets: readonly MilestoneBucket[]): number {
  let sum = 0;
  for (const b of buckets) sum += countBucketBoxes(b);
  return sum;
}

function foldTail(
  buckets: readonly MilestoneBucket[],
  kind: 'planned' | 'inProgress',
): boolean {
  let chosen: MilestoneBucket | null = null;
  for (const b of buckets) {
    const items = kind === 'planned' ? b.planned : b.inProgress;
    const overflow = kind === 'planned' ? b.plannedOverflow : b.inProgressOverflow;
    const foldable = overflow === 0 ? items.length >= 2 : items.length >= 1;
    if (!foldable) continue;
    const chosenItems = chosen ? (kind === 'planned' ? chosen.planned : chosen.inProgress) : null;
    // Tie-break in favor of the later release in PUBLIC_RELEASES (`>=`).
    if (!chosen || !chosenItems || items.length >= chosenItems.length) {
      chosen = b;
    }
  }
  if (!chosen) return false;

  if (kind === 'planned') {
    if (chosen.plannedOverflow === 0) {
      chosen.planned.splice(chosen.planned.length - 2, 2);
      chosen.plannedOverflow = 2;
    } else {
      chosen.planned.pop();
      chosen.plannedOverflow += 1;
    }
  } else {
    if (chosen.inProgressOverflow === 0) {
      chosen.inProgress.splice(chosen.inProgress.length - 2, 2);
      chosen.inProgressOverflow = 2;
    } else {
      chosen.inProgress.pop();
      chosen.inProgressOverflow += 1;
    }
  }
  return true;
}

/**
 * Renders a compact `flowchart TD` Mermaid milestone roadmap with opaque sequential
 * node IDs and a hard node-box budget (`<= maxBoxes`).
 */
export function renderMermaidRoadmap(
  phases: readonly PhaseNode[],
  targets: ReadonlyMap<string, string>,
  maxBoxes: number = MAX_README_MERMAID_BOXES,
): string {
  const buckets: MilestoneBucket[] = [];
  for (const release of PUBLIC_RELEASES) {
    const relPhases = phases.filter((p) => p.release === release);
    if (relPhases.length === 0) continue;

    const doneLabels: string[] = [];
    const inProgress: string[] = [];
    const planned: string[] = [];
    for (const p of relPhases) {
      const label = redactPublicSummary(p.roadmap?.trim() ?? '');
      const status = normalizePublicStatus(p.status);
      if (status === 'Done') doneLabels.push(label);
      else if (status === 'In Progress') inProgress.push(label);
      else planned.push(label);
    }

    buckets.push({
      release,
      relId: releaseToMermaidId(release),
      target: targets.get(release) ?? 'TBD',
      total: relPhases.length,
      doneCount: doneLabels.length,
      singleDoneLabel: doneLabels.length === 1 ? doneLabels[0]! : null,
      inProgress,
      planned,
      inProgressOverflow: 0,
      plannedOverflow: 0,
    });
  }

  while (totalBoxes(buckets) > maxBoxes) {
    if (foldTail(buckets, 'planned')) continue;
    if (foldTail(buckets, 'inProgress')) continue;
    throw new Error(`Cannot fit roadmap into maxBoxes=${maxBoxes}`);
  }

  const lines: string[] = [
    'flowchart TD',
    '  classDef done fill:#1a7f37,stroke:#116329,color:#ffffff',
    '  classDef in_progress fill:#9a6700,stroke:#7d4e00,color:#ffffff',
    '  classDef planned fill:#0969da,stroke:#0550ae,color:#ffffff',
  ];

  for (const b of buckets) {
    const title = escapeMermaidLabel(
      `${b.release} — Target: ${b.target} (estimate) · ${b.doneCount}/${b.total} done`,
      120,
    );
    lines.push(`  subgraph ${b.relId}["${title}"]`);

    if (b.doneCount === 1 && b.singleDoneLabel !== null) {
      lines.push(`    ${b.relId}_done["${escapeMermaidLabel(b.singleDoneLabel)}"]:::done`);
    } else if (b.doneCount >= 2) {
      lines.push(`    ${b.relId}_done["Completed: ${b.doneCount} user-facing features"]:::done`);
    }

    let seq = 1;
    for (const label of b.inProgress) {
      lines.push(`    ${b.relId}_${seq}["${escapeMermaidLabel(label)}"]:::in_progress`);
      seq++;
    }
    if (b.inProgressOverflow > 0) {
      lines.push(`    ${b.relId}_more_in_progress["+${b.inProgressOverflow} more in progress"]:::in_progress`);
    }

    for (const label of b.planned) {
      lines.push(`    ${b.relId}_${seq}["${escapeMermaidLabel(label)}"]:::planned`);
      seq++;
    }
    if (b.plannedOverflow > 0) {
      lines.push(`    ${b.relId}_more_planned["+${b.plannedOverflow} more planned"]:::planned`);
    }

    lines.push('  end');
  }

  for (let i = 1; i < buckets.length; i++) {
    lines.push(`  ${buckets[i - 1]!.relId} --> ${buckets[i]!.relId}`);
  }

  return lines.join('\n');
}

interface AggregateStats {
  total: number;
  done: number;
  publicTotal: number;
  publicDone: number;
  internalTotal: number;
  internalDone: number;
  milestoneRows: Array<{ release: string; target: string; done: number; total: number }>;
}

function computeStats(doc: LadderDocument, targets: ReadonlyMap<string, string>): AggregateStats {
  const total = doc.phases.length;
  const done = doc.phases.filter((p) => normalizePublicStatus(p.status) === 'Done').length;
  const publicSet = new Set<string>(PUBLIC_RELEASES);
  const publicPhases = doc.phases.filter((p) => p.release !== undefined && publicSet.has(p.release));
  const publicDone = publicPhases.filter((p) => normalizePublicStatus(p.status) === 'Done').length;
  const internalPhases = doc.phases.filter((p) => p.release === 'internal');
  const internalDone = internalPhases.filter((p) => normalizePublicStatus(p.status) === 'Done').length;

  const milestoneRows: AggregateStats['milestoneRows'] = [];
  for (const release of PUBLIC_RELEASES) {
    const relPhases = doc.phases.filter((p) => p.release === release);
    if (relPhases.length === 0) continue;
    const relDone = relPhases.filter((p) => normalizePublicStatus(p.status) === 'Done').length;
    milestoneRows.push({
      release,
      target: targets.get(release) ?? 'TBD',
      done: relDone,
      total: relPhases.length,
    });
  }

  return {
    total,
    done,
    publicTotal: publicPhases.length,
    publicDone,
    internalTotal: internalPhases.length,
    internalDone,
    milestoneRows,
  };
}

function renderSummaryTable(rows: AggregateStats['milestoneRows']): string {
  const lines = [
    '| Milestone | Target (estimate) | Progress |',
    '| :--- | :--- | :--- |',
  ];
  for (const row of rows) {
    lines.push(`| ${escapeTableCell(row.release)} | ${escapeTableCell(row.target)} | ${row.done}/${row.total} done |`);
  }
  return lines.join('\n');
}

/** Renders the compact progress + Mermaid + summary block injected into `README.md`. */
export function renderReadmeRoadmapBlock(doc: LadderDocument): string {
  const targets = parseMilestoneTargets(doc.indexMd);
  const stats = computeStats(doc, targets);
  const mermaid = renderMermaidRoadmap(doc.phases, targets, MAX_README_MERMAID_BOXES);

  return [
    `Overall progress: **${stats.done} of ${stats.total} phases done** (${stats.publicDone}/${stats.publicTotal} user-facing features, ${stats.internalDone}/${stats.internalTotal} engineering & infrastructure) · Full details in [docs/ROADMAP.md](docs/ROADMAP.md).`,
    '',
    '```mermaid',
    mermaid,
    '```',
    '',
    renderSummaryTable(stats.milestoneRows),
  ].join('\n');
}

/**
 * Replaces content strictly between `ROADMAP_START_MARKER` and `ROADMAP_END_MARKER`
 * using literal string slicing so `$&`/`$$` sequences in `block` stay untouched.
 */
export function injectReadmeRoadmap(readmeMd: string, block: string): string {
  const startIdx = readmeMd.indexOf(ROADMAP_START_MARKER);
  if (startIdx === -1) {
    throw new Error(`Missing ${ROADMAP_START_MARKER} marker in ${README_REL}.`);
  }
  if (readmeMd.indexOf(ROADMAP_START_MARKER, startIdx + ROADMAP_START_MARKER.length) !== -1) {
    throw new Error(`Duplicate ${ROADMAP_START_MARKER} marker in ${README_REL}.`);
  }

  const endIdx = readmeMd.indexOf(ROADMAP_END_MARKER);
  if (endIdx === -1) {
    throw new Error(`Missing ${ROADMAP_END_MARKER} marker in ${README_REL}.`);
  }
  if (readmeMd.indexOf(ROADMAP_END_MARKER, endIdx + ROADMAP_END_MARKER.length) !== -1) {
    throw new Error(`Duplicate ${ROADMAP_END_MARKER} marker in ${README_REL}.`);
  }
  if (endIdx < startIdx) {
    throw new Error(`Marker order invalid in ${README_REL}: end marker precedes start marker.`);
  }

  const afterStart = startIdx + ROADMAP_START_MARKER.length;
  return `${readmeMd.slice(0, afterStart)}\n${block.trimEnd()}\n${readmeMd.slice(endIdx)}`;
}

/** Renders the full redacted `docs/ROADMAP.md` document from a loaded ladder. */
export function renderRoadmapDoc(doc: LadderDocument): string {
  const targets = parseMilestoneTargets(doc.indexMd);
  const stats = computeStats(doc, targets);
  const mermaid = renderMermaidRoadmap(doc.phases, targets, MAX_README_MERMAID_BOXES);

  const sections: string[] = [
    '<!-- Generated by scripts/roadmap.ts from docs/ladder/. Do not edit by hand; run `npm run roadmap`. -->',
    '# Electron Canvas — Public Roadmap',
    '',
    `Overall progress: **${stats.done} of ${stats.total} phases done** (${stats.publicDone}/${stats.publicTotal} user-facing features, ${stats.internalDone}/${stats.internalTotal} engineering & infrastructure). Internal engineering and infrastructure items are counted in aggregate progress only.`,
    '',
    'For the completed initial release architecture (Phases 1–4), see the historical archive: [docs/FIRST-PRINCIPLES-ROADMAP.md](FIRST-PRINCIPLES-ROADMAP.md).',
    '',
    '## Overview',
    '',
    '```mermaid',
    mermaid,
    '```',
    '',
    renderSummaryTable(stats.milestoneRows),
  ];

  for (const row of stats.milestoneRows) {
    const relPhases = doc.phases.filter((p) => p.release === row.release);
    sections.push(
      '',
      `## ${row.release} — Target: ${row.target} (estimate)`,
      '',
      `Progress: ${row.done} of ${row.total} user-facing features done`,
      '',
      '| Status | Feature / Lesson |',
      '| :--- | :--- |',
    );
    for (const p of relPhases) {
      const status = normalizePublicStatus(p.status);
      const summary = escapeTableCell(redactPublicSummary(p.roadmap ?? ''));
      sections.push(`| ${status} | ${summary} |`);
    }
  }

  return `${sections.join('\n')}\n`;
}

function collectValidationErrors(doc: LadderDocument, targets: ReadonlyMap<string, string>): string[] {
  const errors: string[] = [...doc.dirErrors];
  const allowedSet = new Set<string>(CONFIG.allowedReleases);
  const usedPublicReleases = new Set<string>();

  for (const p of doc.phases) {
    if (p.release === undefined) {
      errors.push(`Phase ${p.id}: missing "* **Release:**" field.`);
      continue;
    }
    if (!allowedSet.has(p.release)) {
      errors.push(
        `Phase ${p.id}: invalid Release "${p.release}". Allowed: ${CONFIG.allowedReleases.join(' | ')}.`,
      );
      continue;
    }
    if (p.release !== 'internal') {
      usedPublicReleases.add(p.release);
      if (!p.roadmap) {
        errors.push(`Phase ${p.id}: missing "* **Roadmap:**" summary (required when Release is "${p.release}").`);
      }
    }
  }

  if (targets.size === 0) {
    errors.push('Missing "| Milestone | Target" table in docs/ladder/INDEX.md.');
  } else {
    for (const rel of usedPublicReleases) {
      const target = targets.get(rel);
      if (!target) {
        errors.push(`Missing milestone target row for "${rel}" in docs/ladder/INDEX.md.`);
      }
    }
  }

  return errors;
}

/**
 * Generates (or checks) `docs/ROADMAP.md` and the `README.md` roadmap block.
 * Fails closed on ladder metadata, target-table, or marker errors.
 */
export function runRoadmap(options: { root?: string; check?: boolean } = {}): RoadmapResult {
  const root = options.root ?? process.cwd();
  const check = options.check ?? false;
  const doc = loadLadder(root);
  const targets = parseMilestoneTargets(doc.indexMd);
  const errors = collectValidationErrors(doc, targets);

  const readmePath = resolve(root, README_REL);
  if (!existsSync(readmePath)) {
    errors.push(`Missing ${README_REL}.`);
  }
  if (errors.length > 0) {
    return { ok: false, stale: [], errors };
  }

  let nextRoadmap: string;
  let nextReadme: string;
  const currentReadme = readFileSync(readmePath, 'utf8');
  try {
    nextRoadmap = renderRoadmapDoc(doc);
    const block = renderReadmeRoadmapBlock(doc);
    nextReadme = injectReadmeRoadmap(currentReadme, block);
  } catch (err) {
    return {
      ok: false,
      stale: [],
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const roadmapPath = resolve(root, ROADMAP_DOC_REL);
  const currentRoadmap = existsSync(roadmapPath) ? readFileSync(roadmapPath, 'utf8') : '';
  const stale: string[] = [];

  if (currentRoadmap !== nextRoadmap) {
    stale.push(ROADMAP_DOC_REL);
    if (!check) {
      mkdirSync(dirname(roadmapPath), { recursive: true });
      writeFileSync(roadmapPath, nextRoadmap, 'utf8');
    }
  }

  if (currentReadme !== nextReadme) {
    stale.push(README_REL);
    if (!check) {
      writeFileSync(readmePath, nextReadme, 'utf8');
    }
  }

  return {
    ok: !check || stale.length === 0,
    stale,
    errors: [],
  };
}

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  const check = argv.includes('--check');
  const result = runRoadmap({ check });
  for (const err of result.errors) {
    process.stderr.write(`${err}\n`);
  }
  if (check) {
    for (const rel of result.stale) {
      process.stderr.write(`${rel} is out of date; run npm run roadmap\n`);
    }
  }
  if (!result.ok) {
    process.exit(1);
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMainModule) {
  main();
}
