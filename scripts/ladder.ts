#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/ladder.ts — Phase-agnostic DAG parser, validator, natural-phrase router, slice exporter, phase scaffolder, and handoff CLI for `docs/ladder/`.
 * @scope Owns `LADDER_DIR_REL`, `LADDER_INDEX_REL`, `LADDER_PHASES_REL`, `LADDER_DIR`, `LADDER_INDEX_PATH`, `LADDER_PHASES_DIR`, `PHASE_ID_PATTERN`, `PUBLIC_TOKEN_REDACTION_SOURCE`, `PUBLIC_TOKEN_REDACTION_TEST`, `INTERNAL_PHASE_ID_PATTERN`, `LadderDocument`, `loadLadder`, `saveLadder`, `parsePackCommand`, `PhaseNode`, `DebtRow`, `DebtRowInput`, `ParsedDebtLedger`, `DebtMutationResult`, `ALLOWED_EFFORTS`, `PROMPT_METADATA_MODELS`, `KNOWN_INCONSISTENCIES_PATH`, `canonicalizeMetadataModel`, `parseDebtLedger`, `validateDebtLedger`, `openDebtForPhase`, `checkOpenDebtGate`, `addDebtRow`, `closeDebtRow`, `wrapContinuationLines`, `formatOpenDebtSection`, `formatCitedDebtSections`, `loadDebtRows`, `parseLadder`, `checkMutationGate`, `extractHistoricalBaselineIds`, `extractReferencedPhaseIds`, `getUnresolvedUpstreamIds`, `isPhaseBlocked`, `checkMatrixDrift`, `validateLadder`, `lintMutationRegression`, `extractCodeFitAppendix`, `coldSliceRelPath`, `formatBriefEnvelope`, `formatSliceEnvelope`, `formatGoldfishPrompt`, `formatWorkerCloseout`, `formatPromptEnvelope`, `formatHandoff`, `loadWorkerContract`, `loadGoldfishContract`, `noteGrowthWarning`, `handoffFingerprint`, `checkHandoff`, `formatDagStatusTable`, `formatImplementableNodesReport`, `CONFIG`, `checkForbiddenImports`, `typecheckCoveredByReport`, and CLI / natural-phrase subcommands (`status`/`get dag`, `ready`/`get implementable nodes`, `next`, `validate`, `brief`/`get brief`, `prompt`/`get prompt`, `copy`, `start`, `done`, `status-set`/`mark`, `note`/`add note`, `debt list|add|close`, `debt-gate`, `export-slice`/`export slice`, `handoff`, `scaffold`/`add phase`, `pack [for] elephant`/`checkpoint`).
 * @anti-scope Must never modify source files under `src/` or `tests/`; must never assume fixed phase ID lengths or hardcoded phase counts.
 * @invariants
 * - THE ladder CLI SHALL parse arbitrary alphanumeric/dotted/hyphenated phase blocks (`5A`, `6.0`, `7A`, `8.1`, `PERF-1`, etc.) from `docs/ladder/phases/*.md` ordered canonically by `docs/ladder/INDEX.md` while ignoring fenced template placeholders (`<ID>`).
 * - WHEN `validate` is invoked, THE ladder CLI SHALL verify that every phase block contains all 9 required sections, every `Status` starts with a token from `ALLOWED_STATUSES`, every `Prompt Metadata` `**Effort:**` token (when present) belongs to `ALLOWED_EFFORTS` (`Low | Medium | High | XHigh | Extra | Max`), any present `Release` token belongs to `allowedReleases` (and when `requireRelease` is enabled, every phase declares `Release` and every non-`internal` phase declares a non-empty `Roadmap`), every non-`internal` phase's `Roadmap` summary contains zero tokens matching `PUBLIC_TOKEN_REDACTION_TEST` or `INTERNAL_PHASE_ID_PATTERN`, all backticked dependency and `Mutation Regression` tokens resolve to a known phase node or historical baseline ID (`1`–`4B`), and the phase dependency graph is a DAG with zero cycles.
 * - WHEN `export-slice`, `handoff`, or the `validate` CLI command inspects a `READY`/`IN_PROGRESS` phase without `* **Mutation Regression:** none`, THE ladder CLI SHALL print non-fatal `⚠` warnings to stderr whenever a cited `src/` file or its 1-hop reverse `src/` importer is targeted by an unlisted `docs/audits/<UPSTREAM>-mutants.json` manifest.
 * - WHEN `canonicalizeMetadataModel` or `scaffold --model` receives a known model ID or label (including `gemini-4-neon-*` / `Gemini 4 Neon`, `gemini-helium-*` / `Gemini Helium`, `gemini-pro-orchestrator-neon` / `Orchestrator (Neon)`, `deepseek-flash` / `DeepSeek 4.1 Flash`, and legacy `Gemini Argon`), THE ladder CLI SHALL map it to its canonical `Prompt Metadata` display label.
 * - WHEN `validate` is invoked, THE ladder CLI SHALL fail unless the `Master Execution Matrix` has one row for every phase that is not DONE, every row names a phase block, and each such row's `Upstream Deps` and `Downstream Deps` resolve, after range expansion, to the same phases as the block's `Depends On (Upstream)` and `Depended On By (Downstream)` lines; the rows of DONE phases may abbreviate.
 * - WHEN `scaffold` adds a dependency line to a neighbouring phase block, THE ladder CLI SHALL add the same token to that phase's matrix row.
 * - WHEN `prompt` renders a phase envelope, THE ladder CLI SHALL point the worker at `.agent/tmp/phase-<ID>-handoff.md` and SHALL warn on stderr when that file is missing or stale.
 * - WHEN `handoff <ID>` is invoked, THE ladder CLI SHALL write a stamped file that inlines `references/worker-contract.md` and the full phase brief (including other-owner `OPEN` preconditions and wrapped cited/file-matched §3 debt rows), so a worker needs nothing from the ladder and follows no pointer.
 * - WHEN `export-slice <ID>` is invoked, THE ladder CLI SHALL write both the full slice (`phase-<ID>-slice.md` for `G1`/`G5`) and cold-start slice (`phase-<ID>-slice-cold.md` for `G2`–`G4`, stripping `Code-fit (pass|delta)` handoff notes and optional `### Design Rationale` subsections) with an auto-extracted `<= 16,000 B` blast-radius appendix and conditional `audit-release.mjs --stage-c` hygiene line, plus a Goldfish prompt that inlines `references/goldfish-contract.md` and any `Goldfish Focus` line.
 * - WHEN `export-slice <ID>` or `handoff <ID>` is invoked on a phase whose notes exceed `NOTE_BYTES_WARN` bytes or `NOTE_COUNT_WARN` handoff notes, THE ladder CLI SHALL warn on stderr.
 * - WHEN `--help` or `-h` is the first argument, THE ladder CLI SHALL print its subcommands without reading the ladder.
 * - WHEN `handoff <ID>` is invoked on a phase without a `Code-fit pass` handoff note, THE ladder CLI SHALL refuse without writing the file; `export-slice <ID>` SHALL warn on stderr, and `done <ID>` SHALL name the newly promoted phases that still need the pass.
 * - WHEN `start <ID>` is invoked, THE ladder CLI SHALL refuse if the handoff file is missing or if `references/worker-contract.md` or the phase block, ignoring its `Status` line, changed since the file was generated.
 * - WHEN `brief`, `copy` or `handoff` renders a phase brief, THE ladder CLI SHALL end it with `formatWorkerCloseout`, so the end-of-phase duties (Worker Contract items 7 to 9) are the last thing a worker reads.
 * - WHEN a phase block is parsed, THE ladder CLI SHALL capture the whole `Missing Information / TODOs` section, so `brief`, `export-slice` and elephant packs carry every `[Handoff Note]`.
 * - WHEN `note` is invoked, THE ladder CLI SHALL normalize embedded newlines onto a single `[Handoff Note]` bullet line and add the note after the last entry of the section, so file order is chronological, the later note wins (Worker Contract rule 1), and `verifyLadderFirewall` never sees unprefixed continuation lines.
 * - WHEN the CLI writes free text into the ladder, THE ladder CLI SHALL keep it literal through `replaceLiteral`, so `$&`, `$$`, `` $` `` and `$'` never act as replacement patterns.
 * - WHEN `--no-clip` is passed on `process.argv`, THE ladder CLI SHALL suppress `clip.exe` clipboard spawning while still printing full envelopes to stdout.
 * - WHEN `start <ID>`, `done <ID>`, `status-set <ID> <STATUS>`, `mark ...`, `note <ID> "<text>"`, or `scaffold <ID> "<Title>"` is invoked, THE ladder CLI SHALL refuse when `dirErrors` is non-empty, validate phase IDs against `PHASE_ID_PATTERN` (rejecting `..`), and perform surgical per-file writes under `docs/ladder/` while preserving schema validity.
 * - WHEN `loadLadder` encounters a missing `INDEX.md` or `phases/` directory, case-insensitive filename collisions, orphan `phases/*.md` files, missing Matrix-referenced phase files, filename/header ID mismatches, or multi-block phase files, THE ladder CLI SHALL record them in `dirErrors` without throwing raw `ENOENT` and SHALL exclude invalid files from `phases[]`.
 * - WHEN `validate` is invoked while `.mutation-lock.json` exists, THE ladder CLI SHALL first run `node scripts/mutation-runner.mjs --recover` and SHALL fail if recovery is refused (live run) or `src/` is still dirty afterwards.
 * - WHEN a phase is marked DONE (`done`, `status-set ... DONE`, `mark ... as DONE`) and `docs/audits/<ID>-mutants.json` exists, THE ladder CLI SHALL refuse unless `checkMutationGate` passes: the report exists, `srcTreeClean === true`, `stages.hardened.counts.INVALID === 0`, `stages.hardened.counts.SURVIVED === 0`, `mutantsSha256` matches the current spec, and `git status --porcelain -- src/` is empty.
 * - WHEN a phase with its own `docs/audits/<ID>-mutants.json` is marked DONE, THE ladder CLI SHALL also refuse if `src/` or `tests/`, outside `CONFIG.stalenessExcludeGlobs`, differ from that report's `gitHead`.
 * - WHEN a phase is marked DONE and `tsconfig.json` exists, THE ladder CLI SHALL refuse unless `tsc --noEmit` passes, and SHALL skip that compile only when `typecheckCoveredByReport` shows the phase's own hardened report ran the TypeScript pre-check and no `.ts` input changed since its `gitHead`.
 * - WHEN a phase is marked DONE, THE ladder CLI SHALL refuse if `checkForbiddenImports` finds an import or re-export that `CONFIG.forbiddenImportRules` forbids, in any tracked or untracked file a rule covers.
 * - WHEN a phase marked DONE lists a `Mutation Regression` field, THE ladder CLI SHALL apply the same report checks to each named phase's spec and SHALL refuse if `src/` or `tests/`, outside `CONFIG.stalenessExcludeGlobs`, differ from the report's `gitHead`, so an upstream report cannot pass from before the phase's changes.
 * - WHEN `docs/KNOWN-INCONSISTENCIES.md` exists without the exact `## 3. Structured Tech-Debt, Discrete-PIC & Harness Ledger` heading or its 7-column header, THE ladder CLI SHALL fail closed in `validate`, `debt-gate` and the `debt add|list|close` subcommands.
 * - WHEN `docs/KNOWN-INCONSISTENCIES.md` exists and holds malformed or duplicate rows, invalid status tokens, unknown owners or `OPEN` rows on a `DONE` owning phase, THE ladder CLI SHALL fail validation; `debt-gate <ID>` SHALL report one failure per `OPEN` row owned by `<ID>` plus any parse failure, and `done` / `status-set ... DONE` / `mark ... as DONE` SHALL refuse while an `OPEN` row is owned by `<ID>` without editing the ladder.
 * - WHEN a phase body is rendered, THE ladder CLI SHALL emit `- **Mutation Regression:** ...` once before `## Functional Description` (stripped from notes), emit `## Open Tech-Debt & Harness Items (Owned by <ID>)` after Open Checkpoints / Notes and before the Agent Prompt, and mix open debt rows into `handoffFingerprint` only when non-empty.
 * - WHEN a phase is explicitly `BLOCKED`, THE ladder CLI SHALL preserve that status in status tables, implementable-node reports and `next` selection even when its upstream dependencies are `DONE`.
 * - WHEN `applyDoneStatus` promotes dependents, THE ladder CLI SHALL promote only a non-DONE, non-IN_PROGRESS, non-READY phase that references the completed target and whose status references are all `DONE`.
 * @see ./mutation-runner.mjs
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ForbiddenImportRule {
  in: readonly string[];
  forbid: readonly string[];
  except?: readonly string[];
  /** Files that may name a forbidden module in a type-only import, until the owning phase removes it. */
  typeOnlyExcept?: readonly string[];
}

/** Project rules. Everything below this object is generic ladder machinery. */
export const CONFIG = {
  /** Harness tests never touch a mutant's target, so editing them cannot stale a report. */
  stalenessExcludeGlobs: ['tests/scripts/**'] as readonly string[],
  forbiddenImportRules: [
    {
      in: ['src/**', 'tests/**', 'scripts/**', 'bench/**'],
      forbid: ['src/sim/engine.ts', 'src/sim/field.ts', 'src/sim/forces.ts', 'src/sim/bondDynamics.ts', 'src/sim/thermostat.ts'],
      except: ['tests/scripts/ladder-mutation-gate.test.ts'],
    },
    {
      in: ['tests/ui/experiments.test.ts', 'tests/ui/lessons.test.ts'],
      forbid: ['src/sim/diagnostics.ts'],
    },
  ] as readonly ForbiddenImportRule[],
  /** Pathspecs that can change what `tsc --noEmit` reports. */
  typecheckInputs: ['*.ts', '*.tsx', '*.mts', '*.cts', 'tsconfig.json', 'package-lock.json'] as readonly string[],
  /** Require `* **Release:**` on every phase (and `* **Roadmap:**` on non-`internal` phases) during `validateLadder`. */
  requireRelease: true,
  /** Allowed values for `* **Release:**` metadata. */
  allowedReleases: ['v2.0', 'v2.1', 'v2.2', 'v3.0', 'internal'] as readonly string[],
} as const;

export const LADDER_DIR_REL = 'docs/ladder';
export const LADDER_INDEX_REL = 'docs/ladder/INDEX.md';
export const LADDER_PHASES_REL = 'docs/ladder/phases';
export const PHASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Single source of truth for internal workflow tokens barred from public `* **Roadmap:**` summaries. */
export const PUBLIC_TOKEN_REDACTION_SOURCE =
  '\\b(?:goldfish|elephant|worker|dsh|agy|claude|gemini|deepseek|argon|neon|carbon|helium|quota|budget|mutant|mutation|debt-\\d+|fric-\\d+|llvmpipe|dawn|rtx|flock|handoff|code-fit)\\b|\\.agent\\/tmp|\\/home\\/|c:\\\\';
/** Non-global `/i` predicate (zero stateful `lastIndex`) used by `validateLadder`. */
export const PUBLIC_TOKEN_REDACTION_TEST = new RegExp(PUBLIC_TOKEN_REDACTION_SOURCE, 'i');
/** Internal phase ID prefixes barred from public `* **Roadmap:**` summaries. */
export const INTERNAL_PHASE_ID_PATTERN =
  /\b(?:TOOLS|CI|DOCS|REL|PERF|PHYS|GPU-ONLY|HOTFIX|VER|FIX|PARITY)-\d+[A-Z0-9._-]*\b/i;

export const LADDER_DIR = resolve(process.cwd(), LADDER_DIR_REL);
export const LADDER_INDEX_PATH = resolve(process.cwd(), LADDER_INDEX_REL);
export const LADDER_PHASES_DIR = resolve(process.cwd(), LADDER_PHASES_REL);
export const KNOWN_INCONSISTENCIES_PATH = resolve(process.cwd(), 'docs/KNOWN-INCONSISTENCIES.md');

export interface LadderDocument {
  indexMd: string;
  phases: PhaseNode[];
  phaseFiles: Map<string, string>;
  dirErrors: string[];
}

function isValidPhaseId(id: string): boolean {
  return PHASE_ID_PATTERN.test(id) && !id.includes('..');
}

/**
 * Loads the split ladder directory (`docs/ladder/INDEX.md` + `docs/ladder/phases/*.md`)
 * in canonical Master Execution Matrix row order without throwing raw `ENOENT`.
 */
export function loadLadder(root: string = process.cwd()): LadderDocument {
  const indexPath = resolve(root, LADDER_INDEX_REL);
  const phasesDir = resolve(root, LADDER_PHASES_REL);
  const dirErrors: string[] = [];
  const phaseFiles = new Map<string, string>();
  const phases: PhaseNode[] = [];

  const indexExists = existsSync(indexPath) && statSync(indexPath).isFile();
  const phasesExists = existsSync(phasesDir) && statSync(phasesDir).isDirectory();
  if (!indexExists) {
    dirErrors.push(`Missing ladder index file: ${LADDER_INDEX_REL}`);
  }
  if (!phasesExists) {
    dirErrors.push(`Missing ladder phases directory: ${LADDER_PHASES_REL}/`);
  }
  if (!indexExists || !phasesExists) {
    return { indexMd: '', phases, phaseFiles, dirErrors };
  }

  const indexMd = readFileSync(indexPath, 'utf8');
  const entries = readdirSync(phasesDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const exactFiles = new Set<string>();
  const filesByLower = new Map<string, string[]>();

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    exactFiles.add(entry.name);
    const lower = entry.name.toLowerCase();
    const list = filesByLower.get(lower);
    if (list) list.push(entry.name);
    else filesByLower.set(lower, [entry.name]);
  }

  const collidedLower = new Set<string>();
  for (const [lower, names] of filesByLower.entries()) {
    if (names.length > 1) {
      collidedLower.add(lower);
      dirErrors.push(
        `Case-insensitive filename collision in ${LADDER_PHASES_REL}/: ${names.join(', ')}`,
      );
    }
    const stem = names[0]!.slice(0, -3);
    if (!isValidPhaseId(stem)) {
      dirErrors.push(
        `Invalid phase filename in ${LADDER_PHASES_REL}/: ${names[0]!} (stem must match ${PHASE_ID_PATTERN.source} with no "..").`,
      );
    }
  }

  const rowLines = matrixRowLines(indexMd) ?? [];
  const claimedLower = new Set<string>();
  const seenMatrixLower = new Set<string>();

  for (const row of rowLines) {
    const id = row.match(MATRIX_ROW_ID_REGEX)?.[1]?.trim();
    if (!id) continue;
    const idLower = id.toLowerCase();
    if (seenMatrixLower.has(idLower)) continue;
    seenMatrixLower.add(idLower);

    if (!isValidPhaseId(id)) {
      dirErrors.push(
        `Invalid phase ID "${id}" in Master Execution Matrix (must match ${PHASE_ID_PATTERN.source} with no "..").`,
      );
      continue;
    }

    const expectedFile = `${id}.md`;
    const expectedLower = expectedFile.toLowerCase();
    claimedLower.add(expectedLower);

    if (collidedLower.has(expectedLower)) {
      continue;
    }

    if (!exactFiles.has(expectedFile)) {
      const altNames = filesByLower.get(expectedLower);
      if (altNames && altNames.length > 0) {
        dirErrors.push(
          `Phase ${id}: exact filename casing mismatch in ${LADDER_PHASES_REL}/ (expected ${expectedFile}, found ${altNames[0]!}).`,
        );
      } else {
        dirErrors.push(
          `Phase ${id}: missing phase file ${LADDER_PHASES_REL}/${expectedFile}.`,
        );
      }
      continue;
    }

    const raw = readFileSync(resolve(phasesDir, expectedFile), 'utf8');
    const parsed = parseLadder(raw);
    if (parsed.length !== 1) {
      dirErrors.push(
        `Phase ${id}: ${LADDER_PHASES_REL}/${expectedFile} must contain exactly 1 phase block (found ${parsed.length}).`,
      );
      continue;
    }
    const node = parsed[0]!;
    if (node.id !== id) {
      dirErrors.push(
        `Phase ${id}: filename/header ID mismatch in ${LADDER_PHASES_REL}/${expectedFile} (header declares "${node.id}").`,
      );
      continue;
    }
    phases.push(node);
    phaseFiles.set(id, `${LADDER_PHASES_REL}/${expectedFile}`);
  }

  for (const fileName of exactFiles) {
    const lower = fileName.toLowerCase();
    if (claimedLower.has(lower) || collidedLower.has(lower)) continue;
    const stem = fileName.slice(0, -3);
    if (!isValidPhaseId(stem)) continue;
    dirErrors.push(
      `Orphan phase file ${LADDER_PHASES_REL}/${fileName}: no matching row in Master Execution Matrix.`,
    );
  }

  return { indexMd, phases, phaseFiles, dirErrors };
}

/**
 * Surgically writes `INDEX.md` (when non-null) and only the modified phase files.
 * Validates every phase ID and checks case-insensitive collisions before touching disk.
 */
export function saveLadder(
  root: string,
  indexMd: string | null,
  updatedPhases: ReadonlyMap<string, string>,
): void {
  const seenLower = new Set<string>();
  for (const id of updatedPhases.keys()) {
    if (!isValidPhaseId(id)) {
      throw new Error(
        `Invalid phase ID "${id}" passed to saveLadder (must match ${PHASE_ID_PATTERN.source} with no "..").`,
      );
    }
    const lower = id.toLowerCase();
    if (seenLower.has(lower)) {
      throw new Error(
        `Case-insensitive phase ID collision in saveLadder for "${id}".`,
      );
    }
    seenLower.add(lower);
  }

  if (indexMd !== null) {
    const indexPath = resolve(root, LADDER_INDEX_REL);
    mkdirSync(dirname(indexPath), { recursive: true });
    writeFileSync(indexPath, `${indexMd.trimEnd()}\n`, 'utf8');
  }
  if (updatedPhases.size > 0) {
    const phasesDir = resolve(root, LADDER_PHASES_REL);
    mkdirSync(phasesDir, { recursive: true });
    for (const [id, content] of updatedPhases.entries()) {
      writeFileSync(resolve(phasesDir, `${id}.md`), `${content.trimEnd()}\n`, 'utf8');
    }
  }
}

const KNOWN_INCONSISTENCIES_REL = 'docs/KNOWN-INCONSISTENCIES.md';
const DEBT_SECTION_HEADING = /^## 3\. Structured Tech-Debt, Discrete-PIC & Harness Ledger\s*$/m;
const DEBT_SECTION_END = /^(?:---\s*$|## )/m;
const DEBT_HEADER = ['Debt ID', 'Category', 'Summary', 'Owning Phase', 'Release', 'Status', 'Verification'] as const;
const DEBT_STATUSES = new Set<string>(['OPEN', 'CLOSED']);
const DEBT_ID_PATTERN = /^[A-Z]+-\d+$/;

export interface DebtRow {
  id: string;
  category: string;
  summary: string;
  owner: string;
  release: string;
  status: string;
  verification: string;
}

export interface DebtRowInput {
  id: string;
  category: string;
  summary: string;
  owner: string;
  release?: string;
  verification: string;
}

export interface ParsedDebtLedger {
  rows: DebtRow[];
  failures: string[];
}

export type DebtMutationResult =
  | { ok: true; markdown: string; row: DebtRow }
  | { ok: false; error: string };

function stripBackticks(value: string): string {
  const trimmed = value.trim();
  return /^`[^`]*`$/.test(trimmed) ? trimmed.slice(1, -1).trim() : trimmed;
}

function normalizeDebtText(value: string): string {
  return value.replace(/\s*\r?\n\s*/g, ' ').trim();
}

/** Normalizes embedded newlines and escapes bare `|` while leaving existing `\|` escapes untouched. */
function escapeDebtPipes(value: string): string {
  return normalizeDebtText(value).replace(/(?<!\\)\|/g, '\\|');
}

/** Splits a markdown table row on unescaped pipes, trimming outer whitespace and the bounding pipes. */
function parseTableCells(line: string): string[] {
  const rawParts: string[] = [];
  let current = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '|') {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && line[j] === '\\'; j -= 1) backslashes += 1;
      if (backslashes % 2 === 0) {
        rawParts.push(current);
        current = '';
        continue;
      }
    }
    current += ch;
  }
  rawParts.push(current);
  if (rawParts.length > 0 && rawParts[0]!.trim() === '') rawParts.shift();
  if (rawParts.length > 0 && rawParts[rawParts.length - 1]!.trim() === '') rawParts.pop();
  return rawParts.map((part) => part.trim());
}

function findDebtSection(markdown: string): { start: number; end: number; section: string } | null {
  const match = markdown.match(DEBT_SECTION_HEADING);
  if (!match || match.index === undefined) return null;
  const start = match.index;
  const afterHeading = start + match[0].length;
  const rest = markdown.slice(afterHeading);
  const endMatch = rest.match(DEBT_SECTION_END);
  const end = endMatch && endMatch.index !== undefined ? afterHeading + endMatch.index : markdown.length;
  return { start, end, section: markdown.slice(start, end) };
}

const isDebtSeparatorRow = (cells: readonly string[]): boolean =>
  cells.length === DEBT_HEADER.length && cells.every((cell) => /^:?-{3,}:?$/.test(cell));

/** Parses the escaped-pipe-safe §3 ledger. Fails closed on a missing heading/header or malformed/duplicate/invalid-status rows. */
export function parseDebtLedger(markdown: string): ParsedDebtLedger {
  const failures: string[] = [];
  const rows: DebtRow[] = [];
  const found = findDebtSection(markdown);
  if (!found) {
    return {
      rows,
      failures: ['docs/KNOWN-INCONSISTENCIES.md: missing "## 3. Structured Tech-Debt, Discrete-PIC & Harness Ledger" section.'],
    };
  }
  const lines = found.section.split(/\r?\n/);
  let headerIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]!.trim().startsWith('|')) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex === -1) {
    return {
      rows,
      failures: ['docs/KNOWN-INCONSISTENCIES.md §3: missing 7-column ledger header.'],
    };
  }
  const headerCells = parseTableCells(lines[headerIndex]!);
  if (
    headerCells.length !== DEBT_HEADER.length ||
    headerCells.some((cell, idx) => cell !== DEBT_HEADER[idx])
  ) {
    return {
      rows,
      failures: [
        `docs/KNOWN-INCONSISTENCIES.md §3: expected 7-column header "| Debt ID | Category | Summary | Owning Phase | Release | Status | Verification |", got "${lines[headerIndex]!.trim()}".`,
      ],
    };
  }
  let rowIndex = headerIndex + 1;
  if (rowIndex >= lines.length || !isDebtSeparatorRow(parseTableCells(lines[rowIndex]!))) {
    failures.push('docs/KNOWN-INCONSISTENCIES.md §3: malformed or missing ledger separator row.');
  } else {
    rowIndex += 1;
  }
  const seenIds = new Set<string>();
  for (; rowIndex < lines.length; rowIndex += 1) {
    const rawLine = lines[rowIndex]!;
    if (!rawLine.trim().startsWith('|')) break;
    const cells = parseTableCells(rawLine);
    if (cells.length !== DEBT_HEADER.length) {
      failures.push(`docs/KNOWN-INCONSISTENCIES.md §3: malformed row (expected 7 columns, got ${cells.length}): ${rawLine.trim()}`);
      continue;
    }
    const id = stripBackticks(cells[0] ?? '').toUpperCase();
    const category = cells[1] ?? '';
    const summary = cells[2] ?? '';
    const owner = stripBackticks(cells[3] ?? '');
    const release = stripBackticks(cells[4] ?? '');
    const status = stripBackticks(cells[5] ?? '').toUpperCase();
    const verification = cells[6] ?? '';
    if (!id || !DEBT_ID_PATTERN.test(id)) {
      failures.push(`docs/KNOWN-INCONSISTENCIES.md §3: malformed debt ID "${cells[0] ?? ''}".`);
      continue;
    }
    if (!category || !summary || !owner || !release || !verification) {
      failures.push(`docs/KNOWN-INCONSISTENCIES.md §3: debt ${id} has an empty required cell.`);
      continue;
    }
    if (!DEBT_STATUSES.has(status)) {
      failures.push(`docs/KNOWN-INCONSISTENCIES.md §3: debt ${id} has invalid Status "${status}" (allowed: OPEN | CLOSED).`);
      continue;
    }
    if (seenIds.has(id)) {
      failures.push(`docs/KNOWN-INCONSISTENCIES.md §3: duplicate debt ID \`${id}\`.`);
      continue;
    }
    seenIds.add(id);
    rows.push({ id, category, summary, owner, release, status, verification });
  }
  return { rows, failures };
}

/** Validates §3 rows against the ladder: structural failures plus unknown owners and OPEN rows on DONE phases. */
export function validateDebtLedger(
  markdown: string,
  phases: readonly PhaseNode[],
): string[] {
  const parsed = parseDebtLedger(markdown);
  const errors = [...parsed.failures];
  const byId = new Map(phases.map((phase) => [phase.id.toUpperCase(), phase]));
  for (const row of parsed.rows) {
    const owner = byId.get(row.owner.toUpperCase());
    if (!owner) {
      errors.push(`Debt ${row.id}: unknown Owning Phase \`${row.owner}\`.`);
    } else if (row.status === 'OPEN' && isPhaseDone(owner)) {
      errors.push(`Debt ${row.id}: Status OPEN while Owning Phase \`${owner.id}\` is DONE.`);
    }
  }
  return errors;
}

export function openDebtForPhase(rows: readonly DebtRow[], phaseId: string): DebtRow[] {
  const cleaned = stripBackticks(phaseId).toUpperCase();
  return rows.filter(
    (row) => row.status === 'OPEN' && row.owner.toUpperCase() === cleaned,
  );
}

/** Reads §3 debt rows from `docs/KNOWN-INCONSISTENCIES.md`, treating a missing file as an empty ledger. */
export function loadDebtRows(root: string = process.cwd()): DebtRow[] {
  const file = resolve(root, KNOWN_INCONSISTENCIES_REL);
  if (!existsSync(file)) return [];
  return parseDebtLedger(readFileSync(file, 'utf8')).rows;
}

/** Open-debt closeout gate: absent ledger is empty; otherwise parse failures plus one failure per OPEN row owned by `phaseId`. */
export function checkOpenDebtGate(
  phaseId: string,
  root: string = process.cwd(),
): { open: DebtRow[]; failures: string[] } {
  const file = resolve(root, KNOWN_INCONSISTENCIES_REL);
  if (!existsSync(file)) return { open: [], failures: [] };
  const parsed = parseDebtLedger(readFileSync(file, 'utf8'));
  const cleanedId = stripBackticks(phaseId);
  const open = openDebtForPhase(parsed.rows, cleanedId);
  const failures = [
    ...parsed.failures,
    ...open.map((row) => `Debt ${row.id} is OPEN and owned by ${cleanedId}: ${row.summary}`),
  ];
  return { open, failures };
}

/**
 * Word-wraps any line longer than `maxCols` columns using an explicit `  ↳ ` continuation prefix
 * while leaving lines `<= maxCols` untouched.
 */
export function wrapContinuationLines(text: string, maxCols: number = 110): string {
  const contPrefix = '  ↳ ';
  const out: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (rawLine.length <= maxCols) {
      out.push(rawLine);
      continue;
    }
    let remaining = rawLine;
    let first = true;
    while ((first ? 0 : contPrefix.length) + remaining.length > maxCols) {
      const prefix = first ? '' : contPrefix;
      const budget = Math.max(20, maxCols - prefix.length);
      const minBreak = first ? (remaining.match(/^\s*/)?.[0].length ?? 0) + 1 : 1;
      const breakAt = remaining.lastIndexOf(' ', budget);
      if (breakAt < minBreak) {
        out.push(`${prefix}${remaining.slice(0, budget)}`);
        remaining = remaining.slice(budget);
      } else {
        out.push(`${prefix}${remaining.slice(0, breakAt).trimEnd()}`);
        remaining = remaining.slice(breakAt + 1).trimStart();
      }
      first = false;
    }
    if (remaining.length > 0) {
      out.push(`${first ? '' : contPrefix}${remaining}`);
    }
  }
  return out.join('\n');
}

export function formatOpenDebtSection(phaseId: string, openDebtRows: readonly DebtRow[]): string {
  if (openDebtRows.length === 0) return '';
  const lines = [
    `## Open Tech-Debt & Harness Items (Owned by ${phaseId})`,
    '',
    ...openDebtRows.map((row) =>
      wrapContinuationLines(
        `* **\`${row.id}\` (${row.category}, \`${row.release}\`):** ${row.summary} *(Verification: ${row.verification})*`,
      ),
    ),
  ];
  return lines.join('\n');
}

const CITED_DEBT_MAX_ROWS = 10;
const CITED_DEBT_MAX_BYTES = 4000;

/**
 * Formats repo-wide other-owner `OPEN` §3 preconditions (`Owner: \`<PHASE>\``) and
 * explicit-ID or `src/`-file-matched §3 rows (`OPEN` or `CLOSED`), wrapped to `<= 110` cols
 * and capped at `10` rows / `4,000 B` for the cited/file-matched subsection.
 */
export function formatCitedDebtSections(
  target: PhaseNode,
  allDebtRows: readonly DebtRow[],
): string {
  if (allDebtRows.length === 0) return '';
  const sections: string[] = [];
  const targetUpper = target.id.toUpperCase();

  const otherOpen = allDebtRows.filter(
    (row) => row.status === 'OPEN' && row.owner.toUpperCase() !== targetUpper,
  );
  if (otherOpen.length > 0) {
    sections.push(
      [
        '### Active Upstream Tech-Debt Preconditions (Other Owners)',
        '',
        ...otherOpen.map((row) =>
          wrapContinuationLines(
            `* **\`${row.id}\`** (Owner: \`${row.owner}\`, ${row.category}, \`${row.release}\`): ${row.summary} *(Verification: ${row.verification})*`,
          ),
        ),
      ].join('\n'),
    );
  }

  const specText = [target.functionalDesc, target.architecturalDesc, target.prompt, target.todos].join('\n');
  const citedIds = new Set<string>();
  for (const m of specText.matchAll(/\b(?:DEBT|FRIC)-\d+\b/gi)) {
    citedIds.add(m[0].toUpperCase());
  }
  const citedSrcPaths = extractCitedPathsFromText(specText).filter((p) => p.startsWith('src/'));

  const explicitMatches: DebtRow[] = [];
  const fileMatches: DebtRow[] = [];
  const seen = new Set<string>();
  for (const row of allDebtRows) {
    const idUpper = row.id.toUpperCase();
    if (citedIds.has(idUpper)) {
      explicitMatches.push(row);
      seen.add(idUpper);
    }
  }
  if (citedSrcPaths.length > 0) {
    for (const row of allDebtRows) {
      const idUpper = row.id.toUpperCase();
      if (seen.has(idUpper)) continue;
      const hay = `${row.summary}\n${row.verification}`;
      if (citedSrcPaths.some((p) => hay.includes(p))) {
        fileMatches.push(row);
        seen.add(idUpper);
      }
    }
  }

  const ordered = [...explicitMatches, ...fileMatches];
  if (ordered.length > 0) {
    const header = '### Cited & File-Matched §3 Ledger Rows\n\n';
    const keptLines: string[] = [];
    let usedBytes = Buffer.byteLength(header, 'utf8');
    let emitted = 0;
    for (const row of ordered) {
      if (emitted >= CITED_DEBT_MAX_ROWS) break;
      const formatted = wrapContinuationLines(
        `* **\`${row.id}\`** [\`${row.status}\`] (Owner: \`${row.owner}\`, ${row.category}, \`${row.release}\`): ${row.summary} *(Verification: ${row.verification})*`,
      );
      const nextBytes = Buffer.byteLength(formatted, 'utf8') + (keptLines.length > 0 ? 1 : 0);
      const remainingAfter = ordered.length - (emitted + 1);
      const markerReserve =
        remainingAfter > 0
          ? Buffer.byteLength(`\n… (+${remainingAfter} more in docs/KNOWN-INCONSISTENCIES.md)`, 'utf8')
          : 0;
      if (keptLines.length > 0 && usedBytes + nextBytes + markerReserve > CITED_DEBT_MAX_BYTES) {
        break;
      }
      keptLines.push(formatted);
      usedBytes += nextBytes;
      emitted += 1;
    }
    const omitted = ordered.length - emitted;
    if (omitted > 0) {
      keptLines.push(`… (+${omitted} more in docs/KNOWN-INCONSISTENCIES.md)`);
    }
    sections.push(`${header}${keptLines.join('\n')}`);
  }

  return sections.join('\n\n');
}

export function addDebtRow(
  markdown: string,
  input: DebtRowInput,
  phases: readonly PhaseNode[],
): DebtMutationResult {
  const id = stripBackticks(input.id ?? '').toUpperCase();
  if (!DEBT_ID_PATTERN.test(id)) {
    return { ok: false, error: `Invalid debt ID "${input.id ?? ''}": expected uppercase <PREFIX>-<number>.` };
  }
  const category = normalizeDebtText(input.category ?? '');
  const summary = normalizeDebtText(input.summary ?? '');
  const ownerRaw = stripBackticks(input.owner ?? '');
  const verification = normalizeDebtText(input.verification ?? '');
  const release = stripBackticks(input.release ?? '') || 'v2.0';
  const missing = [
    !category ? '--category' : '',
    !summary ? '--summary' : '',
    !ownerRaw ? '--owner' : '',
    !verification ? '--verification' : '',
  ].filter(Boolean);
  if (missing.length > 0) {
    return { ok: false, error: `Missing required debt field(s): ${missing.join(', ')}.` };
  }
  const parsed = parseDebtLedger(markdown);
  if (parsed.failures.length > 0) {
    return { ok: false, error: parsed.failures.join('\n') };
  }
  if (parsed.rows.some((row) => row.id.toUpperCase() === id)) {
    return { ok: false, error: `Debt ID \`${id}\` already exists in docs/KNOWN-INCONSISTENCIES.md §3.` };
  }
  const ownerPhase = phases.find((phase) => phase.id.toUpperCase() === ownerRaw.toUpperCase());
  if (!ownerPhase) {
    return { ok: false, error: `Unknown Owning Phase "${ownerRaw}".` };
  }
  if (isPhaseDone(ownerPhase)) {
    return { ok: false, error: `Owning Phase \`${ownerPhase.id}\` is DONE; debt must be owned by a non-DONE phase.` };
  }
  const found = findDebtSection(markdown);
  if (!found) return { ok: false, error: 'docs/KNOWN-INCONSISTENCIES.md: §3 section is missing.' };
  const safeCategory = escapeDebtPipes(category);
  const safeSummary = escapeDebtPipes(summary);
  const safeVerification = escapeDebtPipes(verification);
  const safeRelease = escapeDebtPipes(release);
  const row: DebtRow = {
    id,
    category: safeCategory,
    summary: safeSummary,
    owner: ownerPhase.id,
    release: safeRelease,
    status: 'OPEN',
    verification: safeVerification,
  };
  const rowLine = `| \`${row.id}\` | ${row.category} | ${row.summary} | \`${row.owner}\` | \`${row.release}\` | \`OPEN\` | ${row.verification} |`;
  const sectionLines = found.section.split(/\r?\n/);
  let lastTableLine = -1;
  for (let i = 0; i < sectionLines.length; i += 1) {
    if (sectionLines[i]!.trim().startsWith('|')) lastTableLine = i;
  }
  if (lastTableLine === -1) {
    return { ok: false, error: 'docs/KNOWN-INCONSISTENCIES.md: §3 section has no ledger table.' };
  }
  sectionLines.splice(lastTableLine + 1, 0, rowLine);
  const nextMarkdown = `${markdown.slice(0, found.start)}${sectionLines.join('\n')}${markdown.slice(found.end)}`;
  return { ok: true, markdown: nextMarkdown, row };
}

export function closeDebtRow(
  markdown: string,
  rawId: string,
  verification?: string,
): DebtMutationResult {
  const id = stripBackticks(rawId ?? '').toUpperCase();
  if (!DEBT_ID_PATTERN.test(id)) {
    return { ok: false, error: `Invalid debt ID "${rawId ?? ''}": expected uppercase <PREFIX>-<number>.` };
  }
  const parsed = parseDebtLedger(markdown);
  if (parsed.failures.length > 0) {
    return { ok: false, error: parsed.failures.join('\n') };
  }
  const existing = parsed.rows.find((row) => row.id.toUpperCase() === id);
  if (!existing) return { ok: false, error: `Unknown debt ID \`${id}\`.` };
  if (existing.status === 'CLOSED') return { ok: false, error: `Debt \`${id}\` is already CLOSED.` };
  const found = findDebtSection(markdown);
  if (!found) return { ok: false, error: 'docs/KNOWN-INCONSISTENCIES.md: §3 section is missing.' };
  const sectionLines = found.section.split(/\r?\n/);
  const rowIndex = sectionLines.findIndex((line) => {
    if (!line.trim().startsWith('|')) return false;
    const cells = parseTableCells(line);
    return cells.length === DEBT_HEADER.length && stripBackticks(cells[0] ?? '').toUpperCase() === id;
  });
  if (rowIndex === -1) return { ok: false, error: `Unknown debt ID \`${id}\`.` };
  const cells = parseTableCells(sectionLines[rowIndex]!);
  cells[5] = '`CLOSED`';
  if (verification !== undefined) cells[6] = escapeDebtPipes(verification);
  sectionLines[rowIndex] = `| ${cells.join(' | ')} |`;
  const row: DebtRow = {
    ...existing,
    status: 'CLOSED',
    verification: verification !== undefined ? (cells[6] ?? '') : existing.verification,
  };
  const nextMarkdown = `${markdown.slice(0, found.start)}${sectionLines.join('\n')}${markdown.slice(found.end)}`;
  return { ok: true, markdown: nextMarkdown, row };
}

const HISTORICAL_BASELINE_IDS = new Set<string>([
  '1',
  '2',
  '3',
  '4',
  '4A',
  '4B',
  '1–4B',
  '1-4B',
  'UI-UX-SPEC V2.2',
  'SPEC V2.2',
  'RELEASE V2.0',
]);

const ALLOWED_STATUSES = new Set<string>([
  'READY',
  'IN_PROGRESS',
  'BLOCKED',
  'DONE',
]);

export const ALLOWED_EFFORTS = new Set<string>([
  'Low',
  'Medium',
  'High',
  'XHigh',
  'Extra',
  'Max',
]);

export const PROMPT_METADATA_MODELS: Readonly<Record<string, string>> = {
  'gemini carbon': 'Gemini Carbon',
  'gemini-4-carbon-high': 'Gemini Carbon',
  'gemini-4-carbon-medium': 'Gemini Carbon',
  'gemini-4-carbon-low': 'Gemini Carbon',
  'gemini 4 neon': 'Gemini 4 Neon',
  'gemini neon': 'Gemini 4 Neon',
  'gemini-4-neon-xhigh': 'Gemini 4 Neon',
  'gemini-4-neon-high': 'Gemini 4 Neon',
  'gemini-4-neon-medium': 'Gemini 4 Neon',
  'gemini-4-neon-low': 'Gemini 4 Neon',
  'gemini argon': 'Gemini Argon',
  'gemini-4-argon-high': 'Gemini Argon',
  'gemini-4-argon-medium': 'Gemini Argon',
  'gemini-4-argon-low': 'Gemini Argon',
  'gemini helium': 'Gemini Helium',
  'gemini-helium-xhigh': 'Gemini Helium',
  'gemini-helium-high': 'Gemini Helium',
  'gemini-helium-medium': 'Gemini Helium',
  'gemini-helium-low': 'Gemini Helium',
  'orchestrator (carbon)': 'Orchestrator (Carbon)',
  'gemini-pro-orchestrator': 'Orchestrator (Carbon)',
  'orchestrator (neon)': 'Orchestrator (Neon)',
  'gemini-pro-orchestrator-neon': 'Orchestrator (Neon)',
  'orchestrator (argon)': 'Orchestrator (Argon)',
  'gemini-pro-orchestrator-argon': 'Orchestrator (Argon)',
  'gemini 3.8 flash': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-high': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-medium': 'Gemini 3.8 Flash',
  'gemini-3.8-flash-low': 'Gemini 3.8 Flash',
  'claude opus 5.6': 'Claude Opus 5.6',
  'claude-opus-5-6': 'Claude Opus 5.6',
  'claude sonnet 5.6': 'Claude Sonnet 5.6',
  'claude-sonnet-5-6': 'Claude Sonnet 5.6',
  'claude fable 5.2': 'Claude Fable 5.2',
  'claude-fable-5-2': 'Claude Fable 5.2',
  'deepseek 4.1 flash': 'DeepSeek 4.1 Flash',
  'deepseek-flash': 'DeepSeek 4.1 Flash',
};

/** Maps a known model ID or case-insensitive display alias to its canonical Prompt Metadata label, preserving custom labels unchanged. */
export function canonicalizeMetadataModel(model: string): string {
  const cleaned = model.replace(/^["'`]|["'`]$/g, '').trim();
  return PROMPT_METADATA_MODELS[cleaned.toLowerCase()] ?? cleaned;
}

export interface PhaseNode {
  id: string;
  declaredId: string;
  title: string;
  status: string;
  release?: string;
  roadmap?: string;
  dependsOn: string;
  dependedOnBy: string;
  functionalDesc: string;
  architecturalDesc: string;
  modelMeta: string;
  todos: string;
  /** Phases whose mutation specs must stay green when this phase is marked DONE. */
  mutationRegression: string[];
  /** True iff raw `* **Mutation Regression:**` trims to `/^none$/i` with 0 backticked tokens. */
  mutationRegressionExplicitNone: boolean;
  /** Review direction for the generated Goldfish prompt, from the TODO section. */
  goldfishFocus: string;
  prompt: string;
  rawBlock: string;
  hasStatusField: boolean;
  hasDependsOnField: boolean;
  hasDependedOnByField: boolean;
}

/**
 * One whole TODO section. `(?![\s\S])` is the true end of the block: a `$` here would match
 * at every line end under the `m` flag and stop the capture after the first line.
 */
const TODOS_SECTION_REGEX =
  /^\* \*\*Missing Information \/ TODOs[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n# |\r?\n## Phase `|(?![\s\S]))/m;

/** First-match substitution that keeps `replacement` literal, unlike a string second argument to `replace`. */
function replaceLiteral(text: string, search: string | RegExp, replacement: string): string {
  return text.replace(search, () => replacement);
}

function dedentBlock(text: string, spaces: number = 2): string {
  const prefix = new RegExp(`^ {1,${spaces}}`, 'gm');
  return text.replace(prefix, '').trim();
}

/** One `Goldfish Focus` bullet of a TODO section. */
const GOLDFISH_FOCUS_LINE = /^\s*\* \*\*Goldfish Focus:\*\*.*(?:\r?\n|$)/m;

/** Group 2 holds the body rows of the `Master Execution Matrix` table. */
const MATRIX_SECTION_REGEX =
  /(^## Master Execution Matrix\r?\n[\s\S]*?\r?\n\|?\s*:?---+:?\s*\|[^\r\n]*\r?\n)((?:\|[^\r\n]*\r?\n)+)/m;
const MATRIX_ROW_ID_REGEX = /^\|\s*\*\*\d+\*\*\s*\|\s*\*\*`([^`]+)`\*\*/;
const MATRIX_COLUMN_COUNT = 9;
const MATRIX_STATUS_COLUMN = 2;
const MATRIX_UPSTREAM_COLUMN = 4;
const MATRIX_DOWNSTREAM_COLUMN = 5;

function matrixRowLines(md: string): string[] | null {
  const rowsBlock = md.match(MATRIX_SECTION_REGEX)?.[2];
  return rowsBlock
    ? rowsBlock
        .trimEnd()
        .split(/\r?\n/)
        .filter((line) => line.trim().startsWith('|'))
    : null;
}

/** The `|`-separated parts of a row, whose column `n` sits at index `n + 1`. */
function matrixRowCells(row: string): string[] {
  return row.split('|').slice(1, -1);
}

export function extractHistoricalBaselineIds(md: string): Set<string> {
  const set = new Set<string>(HISTORICAL_BASELINE_IDS);
  const baselineSection = md.match(
    /^## Completed Historical Baseline[\s\S]*?(?=^## |\n---|$)/m,
  );
  if (baselineSection?.[0]) {
    for (const m of baselineSection[0].matchAll(/\|\s*\*\*`([^`]+)`\*\*\s*\|\s*`DONE`/g)) {
      if (m[1]) set.add(m[1].trim().toUpperCase());
    }
  }
  return set;
}

export function parseLadder(md: string): PhaseNode[] {
  const blocks = md
    .split(/(?=^## Phase `[^`]+`:)/m)
    .filter(
      (b) =>
        b.startsWith('## Phase `') &&
        !b.startsWith('## Phase `<'),
    );

  return blocks.map((rawBlock) => {
    const header = rawBlock.match(/^## Phase `([^`]+)`:\s*(.+)$/m);
    const id = header?.[1]?.trim() ?? '?';
    const title = header?.[2]?.trim() ?? '';
    const declaredId =
      rawBlock.match(/^\* \*\*Phase ID:\*\*\s*`([^`]+)`/m)?.[1]?.trim() ?? '';
    const statusMatch = rawBlock.match(/^\* \*\*Status:\*\*\s*(.+)$/m);
    const releaseRaw = rawBlock.match(/^\* \*\*Release:\*\*[ \t]*(.*)$/m)?.[1];
    const release = releaseRaw !== undefined ? releaseRaw.trim().replace(/^`|`$/g, '').trim() || undefined : undefined;
    const roadmapRaw = rawBlock.match(/^\* \*\*Roadmap:\*\*[ \t]*(.*)$/m)?.[1];
    const roadmap = roadmapRaw !== undefined ? roadmapRaw.trim() || undefined : undefined;
    const dependsOnMatch = rawBlock.match(
      /^\* \*\*Depends On \(Upstream\):\*\*\s*(.+)$/m,
    );
    const dependedOnByMatch = rawBlock.match(
      /^\* \*\*Depended On By \(Downstream\):\*\*\s*(.+)$/m,
    );

    const functionalMatch = rawBlock.match(
      /^\* \*\*Functional Description[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n\* \*\*Architectural \/ Design Description)/m,
    );
    const architecturalMatch = rawBlock.match(
      /^\* \*\*Architectural \/ Design Description[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n\* \*\*Prompt Metadata)/m,
    );
    const modelMeta =
      rawBlock.match(/^\* \*\*Prompt Metadata[^:]*:\*\*\r?\n\s+\* (.+)$/m)?.[1]?.trim() ?? '';
    const promptMatch = rawBlock.match(
      /^\* \*\*Prompt for the Implementation Agent[^:]*:\*\*\s*```markdown\r?\n([\s\S]*?)^\s*```\s*(?=\r?\n\* \*\*Missing Information \/ TODOs|\r?\n---|\r?\n#|$)/m,
    );
    const todosMatch = rawBlock.match(TODOS_SECTION_REGEX);
    const regressionMatch = rawBlock.match(/^\s*\* \*\*Mutation Regression:\*\*\s*(.+)$/m);
    const focusMatch = rawBlock.match(/^\s*\* \*\*Goldfish Focus:\*\*\s*(.+)$/m);

    const rawRegression = (regressionMatch?.[1] ?? '').trim();
    const mutationRegression = [...rawRegression.matchAll(/`([^`]+)`/g)].map((m) => (m[1] ?? '').trim());
    const mutationRegressionExplicitNone = /^none$/i.test(rawRegression) && mutationRegression.length === 0;

    return {
      id,
      declaredId,
      title,
      status: statusMatch?.[1]?.trim() ?? 'READY',
      release,
      roadmap,
      dependsOn: dependsOnMatch?.[1]?.trim() ?? '—',
      dependedOnBy: dependedOnByMatch?.[1]?.trim() ?? '—',
      functionalDesc: functionalMatch?.[1] ? dedentBlock(functionalMatch[1], 2) : '',
      architecturalDesc: architecturalMatch?.[1] ? dedentBlock(architecturalMatch[1], 2) : '',
      modelMeta,
      todos: todosMatch?.[1] ? dedentBlock(todosMatch[1], 2) : '',
      mutationRegression,
      mutationRegressionExplicitNone,
      goldfishFocus: focusMatch?.[1]?.trim() ?? '',
      prompt: promptMatch?.[1] ? dedentBlock(promptMatch[1], 2) : '',
      rawBlock,
      hasStatusField: Boolean(statusMatch),
      hasDependsOnField: Boolean(dependsOnMatch),
      hasDependedOnByField: Boolean(dependedOnByMatch),
    };
  });
}

/**
 * Resolves arbitrary Phase IDs (`5A`, `6.0`, `7A`, `8.1`, `PERF-1`) and range expressions
 * (e.g. `` `5A`–`5E` ``, `` `6A`–`6D` ``) against the ordered ladder phases.
 */
export function extractReferencedPhaseIds(
  spec: string,
  phases: readonly PhaseNode[],
): string[] {
  const orderedIds = phases.map((p) => p.id);
  const idLookup = new Map<string, number>();
  orderedIds.forEach((id, idx) => idLookup.set(id.toUpperCase(), idx));

  const matchedIndices = new Set<number>();

  // 1. Expand ranges between two backticked or bare phase tokens (`A`–`B`, `A`..`B`, `A`-`B`)
  const rangeRegex =
    /`([0-9A-Za-z._-]+)`\s*(?:–|—|-|\.\.)\s*`([0-9A-Za-z._-]+)`|([0-9A-Za-z._-]+)\s*(?:–|—|\.\.)\s*([0-9A-Za-z._-]+)/g;
  for (const match of spec.matchAll(rangeRegex)) {
    const left = (match[1] ?? match[3] ?? '').toUpperCase();
    const right = (match[2] ?? match[4] ?? '').toUpperCase();
    const startIdx = idLookup.get(left);
    const endIdx = idLookup.get(right);
    if (startIdx !== undefined && endIdx !== undefined && startIdx <= endIdx) {
      for (let i = startIdx; i <= endIdx; i++) {
        matchedIndices.add(i);
      }
    }
  }

  // 2. Match backticked or standalone tokens that correspond to known phase IDs
  const tokenRegex = /`([^`]+)`|([0-9A-Za-z._-]+)/g;
  for (const match of spec.matchAll(tokenRegex)) {
    const token = (match[1] ?? match[2] ?? '').trim().toUpperCase();
    const idx = idLookup.get(token);
    if (idx !== undefined) {
      matchedIndices.add(idx);
    }
  }

  return Array.from(matchedIndices)
    .sort((a, b) => a - b)
    .map((idx) => orderedIds[idx]!);
}

export function isPhaseDone(phase: PhaseNode): boolean {
  return phase.status.toUpperCase().startsWith('DONE');
}

export function isPhaseInProgress(phase: PhaseNode): boolean {
  return phase.status.toUpperCase().startsWith('IN_PROGRESS');
}

export function isPhaseBlocked(phase: PhaseNode): boolean {
  return phase.status.toUpperCase().startsWith('BLOCKED');
}

/**
 * Returns the list of upstream Phase IDs for `phase` that are not yet marked `DONE`.
 */
export function getUnresolvedUpstreamIds(
  phase: PhaseNode,
  phases: readonly PhaseNode[],
): string[] {
  const byId = new Map<string, PhaseNode>(
    phases.map((p) => [p.id.toUpperCase(), p]),
  );
  const upstreamIds = extractReferencedPhaseIds(phase.dependsOn, phases);
  return upstreamIds.filter((uid) => {
    const node = byId.get(uid.toUpperCase());
    return node ? !isPhaseDone(node) : false;
  });
}

export function isPhaseUnblocked(
  phase: PhaseNode,
  phases: readonly PhaseNode[],
): boolean {
  if (isPhaseDone(phase)) return false;
  return getUnresolvedUpstreamIds(phase, phases).length === 0;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** Backticked tokens of `spec` that name neither a phase, a historical baseline ID, nor a range of those. */
function findUnresolvedTokens(
  spec: string,
  isKnownId: (upperId: string) => boolean,
): string[] {
  const unresolved: string[] = [];
  for (const m of spec.matchAll(/`([^`]+)`/g)) {
    const rawToken = (m[1] ?? '').trim();
    if (isKnownId(rawToken.toUpperCase())) continue;
    const rangeParts = rawToken.split(/\s*(?:–|—|-|\.\.)\s*/);
    if (rangeParts.length === 2 && rangeParts.every((part) => isKnownId(part.toUpperCase()))) {
      continue;
    }
    unresolved.push(rawToken);
  }
  return unresolved;
}

/**
 * Compares the matrix with the phase blocks, which are the DAG. Both sides go through
 * `extractReferencedPhaseIds`, so a range means the same phases on either side. DONE phases are
 * skipped by their block status, because their rows abbreviate history that no longer schedules work.
 */
export function checkMatrixDrift(md: string, phases: readonly PhaseNode[]): string[] {
  const rows = matrixRowLines(md);
  if (!rows) return ['Missing "## Master Execution Matrix" table.'];

  const errors: string[] = [];
  const phaseIds = new Set(phases.map((p) => p.id.toUpperCase()));
  const baselineIds = extractHistoricalBaselineIds(md);
  const isKnownId = (upperId: string): boolean => phaseIds.has(upperId) || baselineIds.has(upperId);

  const rowsById = new Map<string, string[]>();
  for (const row of rows) {
    const id = row.match(MATRIX_ROW_ID_REGEX)?.[1]?.trim();
    const cells = matrixRowCells(row);
    if (!id || cells.length !== MATRIX_COLUMN_COUNT) {
      errors.push(`Malformed Master Execution Matrix row: ${row}`);
      continue;
    }
    if (rowsById.has(id.toUpperCase())) {
      errors.push(`Phase ${id}: duplicate Master Execution Matrix row.`);
    }
    rowsById.set(id.toUpperCase(), cells);
    if (!phaseIds.has(id.toUpperCase())) {
      errors.push(`Phase ${id}: Master Execution Matrix row has no phase block.`);
    }
  }

  for (const p of phases) {
    const presentCells = rowsById.get(p.id.toUpperCase());
    if (presentCells) {
      const matrixStatus = stripBackticks(presentCells[MATRIX_STATUS_COLUMN] ?? '');
      const blockStatus = p.status.split(/\s+/)[0] ?? p.status;
      if (matrixStatus !== blockStatus) {
        errors.push(
          `Phase ${p.id}: matrix "Status" differs from its block (matrix: ${matrixStatus}; block: ${blockStatus}).`,
        );
      }
    }
    if (isPhaseDone(p)) continue;
    const cells = presentCells;
    if (!cells) {
      errors.push(`Phase ${p.id}: missing Master Execution Matrix row.`);
      continue;
    }
    for (const [column, cell, blockSpec] of [
      ['Upstream Deps', cells[MATRIX_UPSTREAM_COLUMN] ?? '', p.dependsOn],
      ['Downstream Deps', cells[MATRIX_DOWNSTREAM_COLUMN] ?? '', p.dependedOnBy],
    ] as const) {
      for (const token of findUnresolvedTokens(cell, isKnownId)) {
        errors.push(`Phase ${p.id}: unresolved reference \`${token}\` in matrix "${column}".`);
      }
      const matrixIds = extractReferencedPhaseIds(cell, phases);
      const blockIds = extractReferencedPhaseIds(blockSpec, phases);
      const missing = blockIds.filter((id) => !matrixIds.includes(id));
      const extra = matrixIds.filter((id) => !blockIds.includes(id));
      if (missing.length > 0 || extra.length > 0) {
        errors.push(
          `Phase ${p.id}: matrix "${column}" differs from its block (missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}).`,
        );
      }
    }
  }
  return errors;
}

export function validateLadder(
  md: string,
  phases: readonly PhaseNode[],
  debtMarkdown: string | null = null,
  dirErrors: readonly string[] = [],
  options?: { requireRelease?: boolean; allowedReleases?: readonly string[] },
): ValidationResult {
  const errors: string[] = [...dirErrors];
  if (phases.length === 0) {
    errors.push('No phase blocks (`## Phase `<ID>`: <Title>`) found in document.');
    return { valid: false, errors };
  }

  const requireRelease = options?.requireRelease ?? CONFIG.requireRelease;
  const allowedReleases = options?.allowedReleases ?? CONFIG.allowedReleases;
  const allowedReleaseSet = new Set(allowedReleases);
  const baselineIds = extractHistoricalBaselineIds(md);
  const phaseMap = new Map<string, PhaseNode>();

  for (const p of phases) {
    const upperId = p.id.toUpperCase();
    if (phaseMap.has(upperId)) {
      errors.push(`Duplicate Phase ID "${p.id}".`);
    }
    phaseMap.set(upperId, p);

    if (!p.declaredId) {
      errors.push(`Phase ${p.id}: missing "* **Phase ID:** \`${p.id}\`".`);
    } else if (p.declaredId !== p.id) {
      errors.push(
        `Phase ${p.id}: header ID "${p.id}" does not match "* **Phase ID:** \`${p.declaredId}\`".`,
      );
    }
    if (!p.hasStatusField || !p.status) {
      errors.push(`Phase ${p.id}: missing "* **Status:**" section.`);
    } else if (!ALLOWED_STATUSES.has(p.status.split(/\s+/)[0] ?? '')) {
      errors.push(
        `Phase ${p.id}: invalid Status "${p.status}". Allowed first token: ${Array.from(ALLOWED_STATUSES).join(' | ')}.`,
      );
    }
    if (p.release !== undefined) {
      if (!allowedReleaseSet.has(p.release)) {
        errors.push(
          `Phase ${p.id}: invalid Release "${p.release}". Allowed: ${allowedReleases.join(' | ')}.`,
        );
      } else if (requireRelease && p.release !== 'internal' && !p.roadmap) {
        errors.push(
          `Phase ${p.id}: missing "* **Roadmap:**" summary (required when Release is "${p.release}").`,
        );
      }
    } else if (requireRelease) {
      errors.push(`Phase ${p.id}: missing "* **Release:**" field.`);
    }
    if (p.release !== 'internal' && p.roadmap) {
      const redactionHit = p.roadmap.match(PUBLIC_TOKEN_REDACTION_TEST);
      if (redactionHit) {
        errors.push(
          `Phase ${p.id}: "* **Roadmap:**" contains internal token "${redactionHit[0]}" (must be redacted from public roadmap).`,
        );
      }
      const internalIdHit = p.roadmap.match(INTERNAL_PHASE_ID_PATTERN);
      if (internalIdHit) {
        errors.push(
          `Phase ${p.id}: "* **Roadmap:**" references internal phase ID "${internalIdHit[0]}" (must be omitted from public roadmap).`,
        );
      }
    }
    if (!p.hasDependsOnField || !p.dependsOn) {
      errors.push(`Phase ${p.id}: missing "* **Depends On (Upstream):**" section.`);
    }
    if (!p.hasDependedOnByField || !p.dependedOnBy) {
      errors.push(`Phase ${p.id}: missing "* **Depended On By (Downstream):**" section.`);
    }
    if (!p.functionalDesc) {
      errors.push(`Phase ${p.id}: missing or empty "* **Functional Description:**" section.`);
    }
    if (!p.architecturalDesc) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Architectural / Design Description:**" section.`,
      );
    }
    if (!p.modelMeta) {
      errors.push(`Phase ${p.id}: missing or empty "* **Prompt Metadata:**" section.`);
    } else {
      const effortToken = p.modelMeta.match(/\*\*Effort:\*\*\s*(?:`([^`]+)`|([^\s|]+))/)?.[1]
        ?? p.modelMeta.match(/\*\*Effort:\*\*\s*(?:`([^`]+)`|([^\s|]+))/)?.[2];
      if (effortToken && !ALLOWED_EFFORTS.has(effortToken.trim())) {
        errors.push(
          `Phase ${p.id}: invalid Effort "${effortToken.trim()}". Allowed: ${Array.from(ALLOWED_EFFORTS).join(' | ')}.`,
        );
      }
    }
    if (!p.prompt) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Prompt for the Implementation Agent:**" markdown block.`,
      );
    }
    if (!p.todos) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Missing Information / TODOs:**" section.`,
      );
    }
  }

  // Verify every backticked dependency token in Depends On / Depended On By resolves
  for (const p of phases) {
    for (const [label, spec] of [
      ['Depends On (Upstream)', p.dependsOn],
      ['Depended On By (Downstream)', p.dependedOnBy],
    ] as const) {
      for (const token of findUnresolvedTokens(
        spec,
        (upperId) => phaseMap.has(upperId) || baselineIds.has(upperId),
      )) {
        errors.push(`Phase ${p.id}: unresolved reference \`${token}\` in "${label}".`);
      }
    }
  }

  for (const p of phases) {
    for (const token of p.mutationRegression) {
      if (!phaseMap.has(token.toUpperCase())) {
        errors.push(`Phase ${p.id}: unresolved reference \`${token}\` in "Mutation Regression".`);
      }
    }
  }

  // Detect dependency cycles via DFS coloring (0 = unvisited, 1 = visiting, 2 = visited)
  const state = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const p of phases) {
    adj.set(
      p.id.toUpperCase(),
      extractReferencedPhaseIds(p.dependsOn, phases).map((id) => id.toUpperCase()),
    );
  }

  const stack: string[] = [];
  const dfs = (u: string): void => {
    state.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const st = state.get(v) ?? 0;
      if (st === 1) {
        const cycleStart = stack.indexOf(v);
        const cyclePath = [...stack.slice(cycleStart), v].join(' -> ');
        errors.push(`Dependency cycle detected: ${cyclePath}`);
      } else if (st === 0) {
        dfs(v);
      }
    }
    stack.pop();
    state.set(u, 2);
  };

  for (const p of phases) {
    const u = p.id.toUpperCase();
    if ((state.get(u) ?? 0) === 0) {
      dfs(u);
    }
  }

  errors.push(...checkMatrixDrift(md, phases));
  if (debtMarkdown !== null) errors.push(...validateDebtLedger(debtMarkdown, phases));

  return { valid: errors.length === 0, errors };
}

function formatOneHopSummary(
  ids: readonly string[],
  fallbackRaw: string,
  phases: readonly PhaseNode[],
): string {
  if (ids.length === 0) {
    return `  - ${fallbackRaw}`;
  }
  const byId = new Map<string, PhaseNode>(phases.map((p) => [p.id.toUpperCase(), p]));
  return ids
    .map((id) => {
      const node = byId.get(id.toUpperCase());
      if (!node) return `  - \`${id}\``;
      return `  - \`${node.id}\` [${node.status}] — ${node.title}`;
    })
    .join('\n');
}

/** Notes above these sizes trigger a warning; the Elephant's Note Compaction Rule acts earlier. */
export const NOTE_BYTES_WARN = 4000;
export const NOTE_COUNT_WARN = 10;

type ContractRole = 'worker' | 'goldfish' | 'elephant';

/** Repo-relative path of a role contract, the single source of that role's rules. */
export function roleContractRelPath(role: ContractRole): string {
  return `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/${role}-contract.md`;
}

function loadRoleContract(role: ContractRole, root: string): string {
  const abs = resolve(root, roleContractRelPath(role));
  if (!existsSync(abs)) return '';
  return readFileSync(abs, 'utf8').replace(/^# [^\n]*\n/, '').trim();
}

/** The Worker Contract body that `handoff` inlines and fingerprints. */
export function loadWorkerContract(root: string = process.cwd()): string {
  return loadRoleContract('worker', root);
}

/** The Goldfish Contract body that `export-slice` inlines. */
export function loadGoldfishContract(root: string = process.cwd()): string {
  return loadRoleContract('goldfish', root);
}

/** The last thing a worker reads (Worker Contract items 7 to 9). */
export function formatWorkerCloseout(phaseId: string): string {
  return [
    '## Closeout Checklist',
    '1. Verify: `npm run typecheck && npm test`, plus `bash scripts/test-gpu.sh`, `test:long:rtx*`, `npm run headers:audit` and `npm run build` as applicable (0 red tests).',
    `2. If \`docs/audits/${phaseId}-mutants.json\` exists: \`mutation:baseline\`, then \`mutation:hardened\`.`,
    `3. Append to \`docs/logs/WORKER-LOG.md\`, then run \`npm run ladder done ${phaseId} --no-clip\`.`,
    '4. Run `npm run graph:semantic` (`BypassSandbox: true`); confirm final line reports `finalized`.',
    'Then commit by contract item 8. If `BLOCKED` (any red test): log friction only; no `done`, commit or revert.',
  ].join('\n');
}

/** Repo-relative path of a phase's worker handoff file. */
export function handoffRelPath(phaseId: string): string {
  return `.agent/tmp/phase-${safePhaseId(phaseId)}-handoff.md`;
}

function safePhaseId(phaseId: string): string {
  return phaseId.replace(/[^0-9A-Za-z._-]/g, '_');
}

/** Repo-relative path of a phase's exported slice. */
export function sliceRelPath(phaseId: string): string {
  return `.agent/tmp/phase-${safePhaseId(phaseId)}-slice.md`;
}

/** Repo-relative path of a phase's cold-start exported slice (for `G2`–`G4`). */
export function coldSliceRelPath(phaseId: string): string {
  return `.agent/tmp/phase-${safePhaseId(phaseId)}-slice-cold.md`;
}

/** Repo-relative path of a phase's generated Goldfish prompt. */
export function goldfishPromptRelPath(phaseId: string): string {
  return `.agent/tmp/phase-${safePhaseId(phaseId)}-goldfish-prompt.md`;
}

/** The short prompt pasted into a fresh worker session; the handoff file carries everything else. */
export function formatPromptEnvelope(target: PhaseNode): string {
  return [
    `# Phase ${target.id}: ${target.title}`,
    `- **Metadata:** ${target.modelMeta}`,
    '',
    `Run \`npm run ladder start ${target.id}\`. If it refuses, stop and report why.`,
    `Then read \`${handoffRelPath(target.id)}\` in full and implement Phase ${target.id} exactly as it says. It holds the Worker Contract, the phase spec, every binding note, the agent prompt and the handoff rules. Do not open \`docs/ladder/\`.`,
  ].join('\n');
}

const CODE_FIT_NOTE = /^\s*\* \*\*\[Handoff Note\]:\*\* Code-fit pass\b/m;

/** True once the elephant has recorded its code-fit pass (`references/elephant-contract.md` §1) for this phase. */
export function hasCodeFitPass(target: PhaseNode): boolean {
  return CODE_FIT_NOTE.test(target.rawBlock);
}

/** The instruction every code-fit message repeats, so the note format has one source. */
export function formatCodeFitInstruction(phaseId: string): string {
  return `run the code-fit pass (${roleContractRelPath('elephant')} §1), then npm run ladder note ${phaseId} "Code-fit pass <YYYY-MM-DD>: <what was checked and measured>"`;
}

/** Hash of what a worker relies on. The `Status` line is excluded because `start` and promotions change it. */
export function handoffFingerprint(
  contract: string,
  target: PhaseNode,
  openDebtRows: readonly DebtRow[] = [],
): string {
  const block = target.rawBlock.replace(/^\* \*\*Status:\*\*.*$/m, '');
  const debtKey =
    openDebtRows.length > 0
      ? `\0${openDebtRows
          .map((row) =>
            [row.id, row.category, row.summary, row.owner, row.release, row.status, row.verification].join('\x1f'),
          )
          .join('\x1e')}`
      : '';
  return createHash('sha256').update(`${contract}\0${block}${debtKey}`).digest('hex').slice(0, 16);
}

/** The file a worker reads instead of the ladder. Generated, so it is never edited by hand. */
export function formatHandoff(
  contract: string,
  target: PhaseNode,
  phases: readonly PhaseNode[],
  openDebtRows: readonly DebtRow[] = [],
  options: PhaseEnvelopeOptions = {},
): string {
  return [
    `<!-- ladder-handoff phase=${target.id} fingerprint=${handoffFingerprint(contract, target, openDebtRows)} -->`,
    `# Worker Handoff: Phase ${target.id}`,
    '',
    'Generated by `npm run ladder handoff`; do not edit it. Read all of it: it replaces `docs/ladder/` for this phase. Change the ladder only through `npm run ladder`.',
    '',
    '## Worker Contract',
    '',
    contract,
    '',
    '---',
    '',
    formatBriefEnvelope(target, phases, openDebtRows, options),
    '',
  ].join('\n');
}

/** Returns why the phase's handoff file cannot be used, or null when it matches the ladder and contract. */
export function checkHandoff(target: PhaseNode, root: string = process.cwd()): string | null {
  const rel = handoffRelPath(target.id);
  const abs = resolve(root, rel);
  if (!existsSync(abs)) return `${rel} is missing; run npm run ladder handoff ${target.id}`;
  const stamp = readFileSync(abs, 'utf8').match(/^<!-- ladder-handoff phase=\S+ fingerprint=([0-9a-f]+) -->/);
  const openDebtRows = openDebtForPhase(loadDebtRows(root), target.id);
  if (stamp?.[1] !== handoffFingerprint(loadWorkerContract(root), target, openDebtRows)) {
    return `${rel} is stale: the Worker Contract or Phase ${target.id} changed since it was generated; run npm run ladder handoff ${target.id}`;
  }
  return null;
}

export interface PhaseEnvelopeOptions {
  cold?: boolean;
  releaseHygieneLine?: string;
  allDebtRows?: readonly DebtRow[];
  appendix?: string;
}

const CODE_FIT_COLD_NOTE = /^\s*\*\s+\*\*\[Handoff Note\]:\*\*\s+Code-fit\s+(?:pass|delta)\b[^\r\n]*(?:\r?\n|$)/gim;

function stripDesignRationale(text: string): string {
  return text
    .replace(/(?:^|\r?\n)[ \t]*###\s+Design Rationale\b[^\r\n]*(?:\r?\n(?![ \t]*#{1,3}\s)[^\r\n]*)*/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The phase's notes without the `Goldfish Focus` and `Mutation Regression` lines, which move elsewhere. */
function notesForReaders(target: PhaseNode, cold: boolean = false): string {
  let out = target.todos
    .replace(GOLDFISH_FOCUS_LINE, '')
    .replace(/^\s*\* \*\*Mutation Regression:\*\*.*(?:\r?\n|$)/gm, '');
  if (cold) {
    out = out.replace(CODE_FIT_COLD_NOTE, '');
  }
  return out.trim();
}

/** Returns a warning when a phase's notes have outgrown the Note Compaction Rule, or null. */
export function noteGrowthWarning(target: PhaseNode): string | null {
  const notes = notesForReaders(target);
  const bytes = Buffer.byteLength(notes, 'utf8');
  const count = (notes.match(/^\s*\* \*\*\[Handoff Note\]:\*\*/gm) ?? []).length;
  if (bytes <= NOTE_BYTES_WARN && count <= NOTE_COUNT_WARN) return null;
  return `Phase ${target.id} notes are ${bytes} B in ${count} handoff notes (warn above ${NOTE_BYTES_WARN} B or ${NOTE_COUNT_WARN} notes): fold resolved notes into the spec (Note Compaction Rule, ${roleContractRelPath('elephant')}).`;
}

function formatPhaseBody(
  target: PhaseNode,
  phases: readonly PhaseNode[],
  openDebtRows: readonly DebtRow[] = [],
  options: PhaseEnvelopeOptions = {},
): string {
  const cold = options.cold === true;
  const upstreamIds = extractReferencedPhaseIds(target.dependsOn, phases);
  const downstreamIds = extractReferencedPhaseIds(target.dependedOnBy, phases);
  const notes = notesForReaders(target, cold);
  const releaseLine = target.release !== undefined ? `- **Release:** ${target.release}` : '';
  const hygieneLine = options.releaseHygieneLine ?? '';
  const mutationLine =
    target.mutationRegression.length > 0
      ? `- **Mutation Regression:** ${target.mutationRegression.map((id) => `\`${id}\``).join(', ')}`
      : '';
  const functionalDesc = cold ? stripDesignRationale(target.functionalDesc) : target.functionalDesc;
  const architecturalDesc = cold ? stripDesignRationale(target.architecturalDesc) : target.architecturalDesc;
  const ownedDebt = formatOpenDebtSection(target.id, openDebtRows);
  const citedDebt = options.allDebtRows ? formatCitedDebtSections(target, options.allDebtRows) : '';
  const debtSection = [ownedDebt, citedDebt].filter(Boolean).join('\n\n');

  return [
    `# Phase ${target.id}: ${target.title}`,
    `- **Status:** ${target.status}`,
    releaseLine,
    hygieneLine,
    `- **Metadata:** ${target.modelMeta}`,
    `- **Upstream (${target.dependsOn}):**\n${formatOneHopSummary(upstreamIds, target.dependsOn, phases)}`,
    `- **Downstream — Keep Compatible With (${target.dependedOnBy}):**\n${formatOneHopSummary(downstreamIds, target.dependedOnBy, phases)}`,
    mutationLine,
    functionalDesc
      ? `\n## Functional Description\n\n${functionalDesc}`
      : '',
    architecturalDesc
      ? `\n## Architectural / Design Description\n\n${architecturalDesc}`
      : '',
    notes ? `\n## Open Checkpoints / Notes\n\n${notes}` : '',
    debtSection ? `\n${debtSection}` : '',
    `\n## Agent Prompt\n\n${target.prompt}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatBriefEnvelope(
  target: PhaseNode,
  phases: readonly PhaseNode[],
  openDebtRows: readonly DebtRow[] = [],
  options: PhaseEnvelopeOptions = {},
): string {
  return `${formatPhaseBody(target, phases, openDebtRows, options)}\n\n${formatWorkerCloseout(target.id)}`;
}

/** What a Goldfish reviews and a drift audit reads: the phase alone, with pointers instead of role rules. */
export function formatSliceEnvelope(
  target: PhaseNode,
  phases: readonly PhaseNode[],
  openDebtRows: readonly DebtRow[] = [],
  options: PhaseEnvelopeOptions = {},
): string {
  return [
    formatPhaseBody(target, phases, openDebtRows, options),
    ...(options.appendix ? ['', options.appendix] : []),
    '',
    `> Goldfish rules: \`${goldfishPromptRelPath(target.id)}\`, generated with this slice.`,
    `> Workers follow \`${roleContractRelPath('worker')}\`, inlined in their handoff; its absence here is not a finding.`,
  ].join('\n');
}

/** The file pasted into a fresh Goldfish session. Generated, so a phase's review direction lives in its `Goldfish Focus` line. */
export function formatGoldfishPrompt(contract: string, target: PhaseNode): string {
  const focus = target.goldfishFocus ? [`## Phase Focus`, '', target.goldfishFocus, ''] : [];
  return [
    `# Goldfish Review: Phase ${target.id}`,
    '',
    `Generated by \`npm run ladder export-slice\`; do not edit it. Review \`${sliceRelPath(target.id)}\` (\`G1\`, \`G5\`) and \`${coldSliceRelPath(target.id)}\` (\`G2\`–\`G4\`) as this file says.`,
    '',
    ...focus,
    '## Goldfish Contract',
    '',
    contract.replaceAll('<ID>', target.id),
    '',
  ].join('\n');
}

export function findPhaseOrExit(
  argId: string | undefined,
  phases: readonly PhaseNode[],
): PhaseNode {
  const cleaned = (argId ?? '').replace(/^`|`$/g, '').trim();
  const target = phases.find(
    (p) => p.id.toLowerCase() === cleaned.toLowerCase(),
  );
  if (!target) {
    console.error(
      `Phase "${cleaned}" not found. Available: ${phases.map((p) => p.id).join(', ')}`,
    );
    process.exit(1);
  }
  return target;
}

function updateMatrixStatus(md: string, phaseId: string, newStatus: string): string {
  const escapedId = phaseId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rowRegex = new RegExp(
    `^(\\|\\s*\\*\\*\\d+\\*\\*\\s*\\|\\s*\\*\\*\`${escapedId}\`\\*\\*\\s*\\|\\s*)\`[^\`]+\`(\\s*\\|)`,
    'm',
  );
  return md.replace(rowRegex, (_row, prefix: string, suffix: string) => `${prefix}\`${newStatus}\`${suffix}`);
}

function updatePhaseBlockStatus(target: PhaseNode, newStatus: string): string {
  return target.rawBlock.includes('* **Status:**')
    ? replaceLiteral(target.rawBlock, /^\* \*\*Status:\*\*\s*.+$/m, `* **Status:** ${newStatus}`)
    : replaceLiteral(
        target.rawBlock,
        `* **Phase ID:** \`${target.id}\``,
        `* **Phase ID:** \`${target.id}\`\n* **Status:** ${newStatus}`,
      );
}

function setPhaseStatus(
  indexMd: string,
  target: PhaseNode,
  newStatus: string,
  matrixStatus: string = newStatus,
): { updatedBlock: string; nextIndexMd: string } {
  return {
    updatedBlock: updatePhaseBlockStatus(target, newStatus),
    nextIndexMd: updateMatrixStatus(indexMd, target.id, matrixStatus),
  };
}

export function tryCopyToClipboard(
  text: string,
  label: string,
  noClip: boolean,
): void {
  if (noClip) return;
  const clip = spawnSync('clip.exe', [], { input: text });
  if (!clip.error && clip.status === 0) {
    console.log(`\n✓ Copied ${label} to Windows clipboard via clip.exe!`);
  } else {
    console.log(
      `\nℹ clip.exe unavailable in this environment; ${label} printed to stdout above.`,
    );
  }
}

export function formatDagStatusTable(phases: readonly PhaseNode[]): string {
  let doneCount = 0;
  let inProgressCount = 0;
  let readyCount = 0;
  let blockedCount = 0;

  const rows = phases.map((p) => {
    const done = isPhaseDone(p);
    const inProg = isPhaseInProgress(p);
    const explicitlyBlocked = isPhaseBlocked(p);
    const unblocked = isPhaseUnblocked(p, phases);
    let effectiveStatus = p.status;
    if (done) {
      doneCount++;
    } else if (inProg) {
      inProgressCount++;
    } else if (explicitlyBlocked) {
      blockedCount++;
    } else if (unblocked) {
      effectiveStatus = 'READY';
      readyCount++;
    } else {
      blockedCount++;
    }
    return {
      id: p.id,
      status: effectiveStatus,
      upstream: p.dependsOn,
      downstream: p.dependedOnBy,
      title: p.title,
    };
  });

  const idWidth = Math.max(4, ...rows.map((r) => r.id.length));
  const statusWidth = Math.min(
    18,
    Math.max(11, ...rows.map((r) => r.status.length)),
  );
  const upWidth = Math.min(
    22,
    Math.max(13, ...rows.map((r) => r.upstream.length)),
  );
  const downWidth = Math.min(
    22,
    Math.max(12, ...rows.map((r) => r.downstream.length)),
  );

  const lines: string[] = [];
  lines.push('⚡ ELECTRON CANVAS — IMPLEMENTATION LADDER DAG\n');
  lines.push(
    `Summary: ${phases.length} Phases │ DONE: ${doneCount} │ IN_PROGRESS: ${inProgressCount} │ READY: ${readyCount} │ BLOCKED: ${blockedCount}\n`,
  );
  lines.push(
    `${'ID'.padEnd(idWidth)} │ ${'Status'.padEnd(statusWidth)} │ ${'Upstream Deps'.padEnd(upWidth)} │ ${'Downstream'.padEnd(downWidth)} │ Title`,
  );
  lines.push(
    `${'─'.repeat(idWidth)}─┼─${'─'.repeat(statusWidth)}─┼─${'─'.repeat(upWidth)}─┼─${'─'.repeat(downWidth)}─┼────────────────────────────────────────`,
  );
  for (const r of rows) {
    lines.push(
      `${r.id.padEnd(idWidth)} │ ${r.status.slice(0, statusWidth).padEnd(statusWidth)} │ ${r.upstream.slice(0, upWidth).padEnd(upWidth)} │ ${r.downstream.slice(0, downWidth).padEnd(downWidth)} │ ${r.title}`,
    );
  }

  lines.push('\nASCII Dependency Edges (Upstream -> Downstream):');
  for (const p of phases) {
    const downIds = extractReferencedPhaseIds(p.dependedOnBy, phases);
    const downLabel = downIds.length > 0 ? downIds.join(', ') : p.dependedOnBy;
    const tag =
      !isPhaseDone(p) &&
      !isPhaseInProgress(p) &&
      !isPhaseBlocked(p) &&
      isPhaseUnblocked(p, phases)
        ? 'READY'
        : p.status.split(/\s+/)[0] ?? p.status;
    lines.push(`  ${p.id.padEnd(idWidth)} [${tag.padEnd(11)}] -> ${downLabel}`);
  }

  return lines.join('\n');
}

function printDagStatus(phases: readonly PhaseNode[]): void {
  console.log(`\n${formatDagStatusTable(phases)}`);
  console.log(
    '\nCommands: npm run ladder status | get dag | get implementable nodes | get prompt for phase <ID> | get brief for phase <ID> | export-slice <ID> | handoff <ID> | pack for elephant [phase <ID>] | scaffold <ID> "<Title>" | next | validate | start <ID> | done <ID> | mark <ID> as <STATUS> | note <ID> "<text>"\n',
  );
}

export function formatImplementableNodesReport(
  phases: readonly PhaseNode[],
): string {
  const implementable = phases.filter(
    (p) =>
      !isPhaseDone(p) &&
      !isPhaseBlocked(p) &&
      getUnresolvedUpstreamIds(p, phases).length === 0,
  );
  const blocked = phases.filter(
    (p) =>
      !isPhaseDone(p) &&
      (isPhaseBlocked(p) || getUnresolvedUpstreamIds(p, phases).length > 0),
  );

  const lines: string[] = [];
  lines.push('⚡ IMPLEMENTABLE LADDER NODES (All Upstream Dependencies DONE)\n');
  if (implementable.length === 0) {
    lines.push(
      '  (None — all phases are either DONE or waiting on upstream dependencies.)',
    );
  } else {
    for (const p of implementable) {
      const effectiveStatus = isPhaseInProgress(p) ? p.status : 'READY';
      lines.push(`  ● Phase \`${p.id}\` [${effectiveStatus}] — ${p.title}`);
      lines.push(`    - Metadata:   ${p.modelMeta}`);
      lines.push(`    - Downstream: ${p.dependedOnBy}`);
    }
  }

  if (blocked.length > 0) {
    lines.push('\n⏳ BLOCKED NODES (Waiting on Unresolved Upstream Phases):\n');
    for (const p of blocked) {
      const unresolved = getUnresolvedUpstreamIds(p, phases);
      const waiting =
        unresolved.length > 0
          ? unresolved.map((id) => `\`${id}\``).join(', ')
          : p.status;
      lines.push(`  ○ Phase \`${p.id}\` — waiting on: ${waiting} (${p.title})`);
    }
  }
  return lines.join('\n');
}

function printImplementableNodes(phases: readonly PhaseNode[]): void {
  console.log(`\n${formatImplementableNodesReport(phases)}\n`);
}

function gitSrcStatus(root: string): string | null {
  const res = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain', '--', 'src/'], {
    cwd: root,
    encoding: 'utf8',
  });
  return res.status === 0 ? res.stdout.trim() : null;
}

/** Lists `src/` and `tests/` paths that differ from `ref`, committed or not; `null` when git fails. */
function gitChangedSince(root: string, ref: string): string | null {
  const res = spawnSync('git', ['--no-optional-locks', 'diff', '--name-only', ref, '--', 'src/', 'tests/', ...CONFIG.stalenessExcludeGlobs.map((g) => `:!${g}`)], {
    cwd: root,
    encoding: 'utf8',
  });
  return res.status === 0 ? res.stdout.trim() : null;
}

/** Lists `CONFIG.typecheckInputs` paths that differ from `ref`, committed, uncommitted or untracked; `null` when git fails. */
function gitTypecheckInputsChangedSince(root: string, ref: string): string | null {
  const run = (...args: string[]) => spawnSync('git', ['--no-optional-locks', ...args, '--', ...CONFIG.typecheckInputs], { cwd: root, encoding: 'utf8' });
  const diff = run('diff', '--name-only', ref);
  const untracked = run('ls-files', '--others', '--exclude-standard');
  return diff.status === 0 && untracked.status === 0 ? `${diff.stdout}${untracked.stdout}`.trim() : null;
}

/** Checks one phase's hardened report against its spec; `gitHead` is the commit the report ran at. */
function checkMutationReport(phaseId: string, root: string): { failures: string[]; gitHead?: unknown; typecheckRan?: unknown } {
  const specPath = resolve(root, 'docs/audits', `${phaseId}-mutants.json`);
  const reportRel = `docs/audits/${phaseId}-mutation-report.json`;
  const reportPath = resolve(root, reportRel);
  if (!existsSync(reportPath)) {
    return { failures: [`${reportRel} is missing; run npm run mutation:hardened -- docs/audits/${phaseId}-mutants.json`] };
  }
  const failures: string[] = [];
  let report: {
    srcTreeClean?: unknown;
    mutantsSha256?: unknown;
    gitHead?: unknown;
    stages?: { hardened?: { counts?: { INVALID?: unknown; SURVIVED?: unknown }; typecheckRan?: unknown } };
  };
  try {
    report = JSON.parse(readFileSync(reportPath, 'utf8'));
  } catch (err) {
    return { failures: [`${reportRel} is not valid JSON: ${(err as Error).message}`] };
  }
  if (report.srcTreeClean !== true) failures.push(`${reportRel}: srcTreeClean is not true`);
  const counts = report.stages?.hardened?.counts;
  if (!counts) failures.push(`${reportRel}: no hardened stage; run npm run mutation:hardened`);
  else {
    if (counts.INVALID !== 0) failures.push(`${reportRel}: stages.hardened.counts.INVALID = ${String(counts.INVALID)} (must be 0)`);
    if (counts.SURVIVED !== 0) failures.push(`${reportRel}: stages.hardened.counts.SURVIVED = ${String(counts.SURVIVED)} (must be 0)`);
  }
  const specSha = createHash('sha256').update(readFileSync(specPath)).digest('hex');
  if (report.mutantsSha256 !== specSha) {
    failures.push(`${reportRel}: mutantsSha256 does not match docs/audits/${phaseId}-mutants.json (spec changed since the run)`);
  }
  return { failures, gitHead: report.gitHead, typecheckRan: report.stages?.hardened?.typecheckRan };
}

/**
 * Mutation hardening gate for `done`. Returns `required: false` when the phase has neither its
 * own `docs/audits/<ID>-mutants.json` nor `regressionPhases`; otherwise every listed failure
 * blocks the DONE transition. A regression report must also postdate the phase's last change.
 */
export function checkMutationGate(
  phaseId: string,
  root: string = process.cwd(),
  srcStatus: (root: string) => string | null = gitSrcStatus,
  regressionPhases: readonly string[] = [],
  changedSince: (root: string, ref: string) => string | null = gitChangedSince,
): { required: boolean; failures: string[] } {
  const hasOwnSpec = existsSync(resolve(root, 'docs/audits', `${phaseId}-mutants.json`));
  if (!hasOwnSpec && regressionPhases.length === 0) return { required: false, failures: [] };

  const failures: string[] = [];
  const addStaleness = (id: string, gitHead: unknown): void => {
    const reportRel = `docs/audits/${id}-mutation-report.json`;
    if (typeof gitHead !== 'string') {
      failures.push(`${reportRel}: no gitHead recorded`);
      return;
    }
    const changed = changedSince(root, gitHead);
    if (changed === null) failures.push(`${reportRel}: cannot diff against gitHead ${gitHead}`);
    else if (changed) failures.push(`${reportRel}: stale; src/ or tests/ changed since ${gitHead}:\n${changed}`);
  };
  if (hasOwnSpec) {
    const own = checkMutationReport(phaseId, root);
    failures.push(...own.failures);
    if (own.failures.length === 0) addStaleness(phaseId, own.gitHead);
  }
  for (const id of regressionPhases) {
    if (!existsSync(resolve(root, 'docs/audits', `${id}-mutants.json`))) {
      failures.push(`docs/audits/${id}-mutants.json is missing (named by Mutation Regression)`);
      continue;
    }
    const regression = checkMutationReport(id, root);
    failures.push(...regression.failures);
    if (regression.failures.length === 0) addStaleness(id, regression.gitHead);
  }
  const dirty = srcStatus(root);
  if (dirty === null) failures.push('git status --porcelain -- src/ failed');
  else if (dirty) failures.push(`src/ has uncommitted changes:\n${dirty}`);
  return { required: true, failures };
}

/** Heals an interrupted mutation run before validation. Returns an error message, or null when clean. */
function healMutationLock(root: string = process.cwd()): string | null {
  if (!existsSync(resolve(root, '.mutation-lock.json'))) return null;
  console.log('⚠ .mutation-lock.json found; running node scripts/mutation-runner.mjs --recover');
  const res = spawnSync(process.execPath, [resolve(root, 'scripts/mutation-runner.mjs'), '--recover'], {
    cwd: root,
    stdio: 'inherit',
  });
  if (res.status !== 0) return `mutation recovery exited with ${String(res.status)} (a live run holds the lock, or restore failed)`;
  const dirty = gitSrcStatus(root);
  if (dirty) return `src/ is still dirty after mutation recovery:\n${dirty}`;
  return null;
}

/** Compiles the project. Returns the compiler output on failure, or null when clean or when the repository has no TypeScript project. */
function typecheckFailure(root: string = process.cwd()): string | null {
  const tsc = resolve(root, 'node_modules/typescript/bin/tsc');
  if (!existsSync(resolve(root, 'tsconfig.json')) || !existsSync(tsc)) return null;
  const res = spawnSync(process.execPath, [tsc, '--noEmit'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return res.status === 0 ? null : `${res.stdout ?? ''}${res.stderr ?? ''}`.trim();
}

/** True when the phase's own hardened report ran the TypeScript pre-check on a tree that every `tsc` input still matches. */
export function typecheckCoveredByReport(
  phaseId: string,
  gate: { required: boolean; failures: readonly string[] },
  root: string = process.cwd(),
  changedSince: (root: string, ref: string) => string | null = gitTypecheckInputsChangedSince,
): boolean {
  if (!gate.required || gate.failures.length > 0) return false;
  if (!existsSync(resolve(root, 'docs/audits', `${phaseId}-mutants.json`))) return false;
  const { failures, gitHead, typecheckRan } = checkMutationReport(phaseId, root);
  if (failures.length > 0 || typecheckRan !== true || typeof gitHead !== 'string') return false;
  return changedSince(root, gitHead) === '';
}

const STATIC_IMPORT = /^[ \t]*(?:import|export)\s+(type\s+)?(?:[^'";]*?\bfrom\s*)?['"]([^'"]+)['"]/gm;
const DYNAMIC_IMPORT = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const SCANNED_SOURCE = /\.(?:ts|tsx|mts|cts|js|mjs)$/;

function globToRegExp(glob: string): RegExp {
  const body = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\0')
    .replace(/\*/g, '[^/]*')
    .replace(/\0/g, '.*');
  return new RegExp(`^${body}$`);
}

const matchesAny = (file: string, globs: readonly string[] = []): boolean => globs.some((g) => globToRegExp(g).test(file));

/** Each module a source file imports or re-exports, relative specifiers only, as a repo-relative `.ts` path. */
function importedModules(file: string, text: string): { module: string; typeOnly: boolean }[] {
  const specifiers = [
    ...[...text.matchAll(STATIC_IMPORT)].map((m) => ({ specifier: m[2], typeOnly: m[1] !== undefined })),
    ...[...text.matchAll(DYNAMIC_IMPORT)].map((m) => ({ specifier: m[1], typeOnly: false })),
  ];
  return specifiers
    .filter(({ specifier }) => specifier.startsWith('.'))
    .map(({ specifier, typeOnly }) => {
      const joined = posix.normalize(posix.join(posix.dirname(file), specifier));
      return { module: /\.[cm]?[jt]sx?$/.test(joined) ? joined.replace(/\.[cm]?jsx?$/, '.ts') : `${joined}.ts`, typeOnly };
    });
}

function expandSimpleBraces(raw: string): string[] {
  const m = raw.match(/^([^{}]*)\{([^{}]+)\}([^{}]*)$/);
  if (!m) return [raw];
  const [, prefix, body, suffix] = m;
  if (body!.includes('*')) return [raw];
  const parts = body!.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return [raw];
  return parts.map((part) => `${prefix}${part}${suffix}`);
}

const CITED_PATH_REGEX =
  /(?:^|[\s`('"\[,])((?:\.\/)?(?:src|tests|scripts|lessons|docs|bench|\.agents|\.claude|\.github)\/[A-Za-z0-9._/@{}*-]+|(?:README\.md|index\.html|package\.json|tsconfig\.json|\.gitignore|\.graphifyignore|AGENTS\.md|CLA\.md))(?::\d+(?:-\d+)?)?/g;

/** Extracts normalized, brace-expanded repo-relative paths cited in free text (excluding `docs/ladder/**` and wildcards). */
function extractCitedPathsFromText(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(CITED_PATH_REGEX)) {
    let raw = (m[1] ?? '').trim();
    raw = raw.replace(/^\.\//, '');
    raw = raw.replace(/[.,;:)\]}'"`]+$/, '');
    raw = raw.replace(/:\d+(?:-\d+)?$/, '');
    if (!raw) continue;
    for (const expanded of expandSimpleBraces(raw)) {
      const norm = posix.normalize(expanded);
      if (
        !norm ||
        norm.startsWith('..') ||
        norm.startsWith('docs/ladder/') ||
        norm === 'docs/ladder' ||
        norm.includes('*') ||
        norm.includes('<') ||
        norm.includes('>')
      ) {
        continue;
      }
      found.add(norm);
    }
  }
  return [...found].sort((a, b) => a.localeCompare(b));
}

function collectPhaseCitedPaths(target: PhaseNode, root: string): string[] {
  const specText = [target.functionalDesc, target.architecturalDesc, target.prompt, target.todos].join('\n');
  const set = new Set<string>(extractCitedPathsFromText(specText));
  const ownSpecPath = resolve(root, 'docs/audits', `${target.id}-mutants.json`);
  if (existsSync(ownSpecPath)) {
    try {
      const parsed = JSON.parse(readFileSync(ownSpecPath, 'utf8')) as {
        mutants?: Array<{ targetFile?: unknown; targetTest?: unknown }>;
      };
      for (const m of parsed.mutants ?? []) {
        if (typeof m?.targetFile === 'string' && m.targetFile.trim()) set.add(posix.normalize(m.targetFile.trim()));
        if (typeof m?.targetTest === 'string' && m.targetTest.trim()) set.add(posix.normalize(m.targetTest.trim()));
      }
    } catch {
      // Ignore malformed spec here; mutation precheck validates specs separately.
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

function walkSourceFiles(root: string, relDir: string, out: string[]): void {
  const absDir = resolve(root, relDir);
  if (!existsSync(absDir)) return;
  let entries;
  try {
    entries = readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const childRel = `${relDir}/${entry.name}`;
    if (entry.isDirectory()) {
      walkSourceFiles(root, childRel, out);
    } else if (entry.isFile() && SCANNED_SOURCE.test(entry.name)) {
      out.push(childRel);
    }
  }
}

function buildReverseImportGraph(root: string, dirs: readonly string[]): Map<string, Set<string>> {
  const files: string[] = [];
  for (const d of dirs) walkSourceFiles(root, d, files);
  const reverse = new Map<string, Set<string>>();
  for (const file of files) {
    const abs = resolve(root, file);
    let content = '';
    try {
      content = readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    for (const { module: mod } of importedModules(file, content)) {
      let resolvedMod = mod;
      if (!existsSync(resolve(root, resolvedMod)) && resolvedMod.endsWith('.ts')) {
        const tsxAlt = `${resolvedMod.slice(0, -3)}.tsx`;
        if (existsSync(resolve(root, tsxAlt))) resolvedMod = tsxAlt;
      }
      let set = reverse.get(resolvedMod);
      if (!set) {
        set = new Set<string>();
        reverse.set(resolvedMod, set);
      }
      set.add(file);
    }
  }
  return reverse;
}

function parseWgslConsumersByFile(root: string): Map<string, Set<string>> {
  const indexPath = resolve(root, 'docs/generated/WGSL-INDEX.md');
  const consumersByFile = new Map<string, Set<string>>();
  if (!existsSync(indexPath)) return consumersByFile;
  let text = '';
  try {
    text = readFileSync(indexPath, 'utf8');
  } catch {
    return consumersByFile;
  }
  const hostByConst = new Map<string, string>();
  const includedByConst = new Map<string, string[]>();
  let currentConst: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const heading = line.match(/^##\s+`(WGSL_[A-Z0-9_]+)`\s+—\s+`([^:`]+):\d+`/);
    if (heading) {
      currentConst = heading[1]!;
      hostByConst.set(currentConst, posix.normalize(heading[2]!));
      continue;
    }
    if (!currentConst) continue;
    const inc = line.match(/^- Included by:\s*(.+)$/);
    if (inc) {
      const names = [...inc[1]!.matchAll(/`(WGSL_[A-Z0-9_]+)`/g)].map((m) => m[1]!);
      includedByConst.set(currentConst, names);
    }
  }
  for (const [constName, consumers] of includedByConst.entries()) {
    const hostFile = hostByConst.get(constName);
    if (!hostFile) continue;
    let set = consumersByFile.get(hostFile);
    if (!set) {
      set = new Set<string>();
      consumersByFile.set(hostFile, set);
    }
    for (const consumerConst of consumers) {
      const consumerFile = hostByConst.get(consumerConst);
      if (consumerFile && consumerFile !== hostFile) {
        set.add(consumerFile);
      }
    }
  }
  return consumersByFile;
}

function extractLeadingModuleHeader(absPath: string): string | null {
  if (!existsSync(absPath)) return null;
  let text = '';
  try {
    if (!statSync(absPath).isFile()) return null;
    text = readFileSync(absPath, 'utf8');
  } catch {
    return null;
  }
  const blockMatch = text.match(/\/\*\*[\s\S]*?\*\//);
  if (!blockMatch || !blockMatch[0].includes('@module')) return null;
  const cleanedLines: string[] = [];
  for (const raw of blockMatch[0].split(/\r?\n/)) {
    const line = raw
      .replace(/^\s*\/\*\*\s?/, '')
      .replace(/\s*\*\/\s*$/, '')
      .replace(/^\s*\*\s?/, '');
    if (line.startsWith('@see')) break;
    if (cleanedLines.length === 0 && !line.trim()) continue;
    cleanedLines.push(line);
  }
  const trimmed = cleanedLines.join('\n').trim();
  return trimmed || null;
}

function truncateUtf8Bytes(text: string, maxBytes: number, marker: string): string {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text;
  const markerBlock = `\n${marker}`;
  const markerBytes = Buffer.byteLength(markerBlock, 'utf8');
  const budget = Math.max(0, maxBytes - markerBytes);
  const lines = text.split('\n');
  const kept: string[] = [];
  let used = 0;
  for (const line of lines) {
    const lineBytes = Buffer.byteLength(line, 'utf8') + (kept.length > 0 ? 1 : 0);
    if (used + lineBytes > budget) break;
    kept.push(line);
    used += lineBytes;
  }
  if (kept.length === 0 && budget > 0) {
    let chunk = text.slice(0, budget);
    while (Buffer.byteLength(chunk, 'utf8') > budget) chunk = chunk.slice(0, -1);
    return `${chunk.trimEnd()}${markerBlock}`;
  }
  return `${kept.join('\n')}${markerBlock}`;
}

/** Pure dry-run of which downstream phases `done <target.id>` would promote from BLOCKED to READY. */
export function computePromotedOnDone(
  target: PhaseNode,
  phases: readonly PhaseNode[],
): string[] {
  const doneNode: PhaseNode = { ...target, status: 'DONE' };
  const refreshedPhases = phases.map((p) => (p.id === target.id ? doneNode : p));
  const refreshedById = new Map(refreshedPhases.map((p) => [p.id.toUpperCase(), p]));
  const promoted: string[] = [];
  for (let i = 0; i < refreshedPhases.length; i++) {
    const p = refreshedPhases[i]!;
    if (
      isPhaseDone(p) ||
      isPhaseInProgress(p) ||
      p.status.toUpperCase().startsWith('READY') ||
      !isPhaseUnblocked(p, refreshedPhases)
    ) {
      continue;
    }
    const referencesTarget =
      extractReferencedPhaseIds(p.dependsOn, refreshedPhases).includes(target.id) ||
      extractReferencedPhaseIds(p.status, refreshedPhases).includes(target.id);
    if (!referencesTarget) continue;
    const statusIds = extractReferencedPhaseIds(p.status, refreshedPhases);
    const allStatusIdsDone = statusIds.every((id) => {
      const node = refreshedById.get(id.toUpperCase());
      return node ? isPhaseDone(node) : false;
    });
    if (!allStatusIdsDone) continue;
    const promotedNode: PhaseNode = { ...p, status: 'READY' };
    refreshedPhases[i] = promotedNode;
    refreshedById.set(p.id.toUpperCase(), promotedNode);
    promoted.push(p.id);
  }
  return promoted;
}

const APPENDIX_MAX_IMPORTERS_PER_BUCKET = 12;
const APPENDIX_MAX_HEADER_BYTES_PER_FILE = 2500;
const APPENDIX_MAX_HEADERS_TOTAL_BYTES = 8000;
const APPENDIX_MAX_REGRESSION_MUTANTS = 20;
const APPENDIX_MAX_REGRESSION_BYTES = 4000;
const APPENDIX_MAX_TOTAL_BYTES = 16000;

/**
 * Builds the deterministic `## Auto-Extracted Code-Fit & Blast-Radius Context` appendix
 * for `export-slice` (full and cold), strictly scanning `src/`, `tests/`, `scripts/`,
 * `lessons/`, and `docs/generated/WGSL-INDEX.md` (never `docs/ladder/`).
 */
export function extractCodeFitAppendix(
  target: PhaseNode,
  phases: readonly PhaseNode[],
  root: string = process.cwd(),
): string {
  const citedPaths = collectPhaseCitedPaths(target, root);
  const citedSet = new Set(citedPaths);
  const citedSrc = citedPaths.filter((p) => p.startsWith('src/'));

  const sections: string[] = ['## Auto-Extracted Code-Fit & Blast-Radius Context'];

  // 1. Reverse TypeScript importers (1-hop src, 1-hop tests, 2-hop) + WGSL-INDEX consumers
  const importerLines: string[] = ['### Reverse Importers & WGSL Consumers'];
  if (citedSrc.length === 0) {
    importerLines.push('- No `src/` files cited.');
  } else {
    const reverseGraph = buildReverseImportGraph(root, ['src', 'tests']);
    const wgslConsumers = parseWgslConsumersByFile(root);
    const formatBucket = (label: string, items: string[]): string => {
      if (items.length === 0) return `  - ${label}: none`;
      const shown = items.slice(0, APPENDIX_MAX_IMPORTERS_PER_BUCKET).map((p) =>
        citedSet.has(p) ? `\`${p}\`` : `\`${p}\` [uncited]`,
      );
      if (items.length > APPENDIX_MAX_IMPORTERS_PER_BUCKET) {
        shown.push(`… (+${items.length - APPENDIX_MAX_IMPORTERS_PER_BUCKET} more)`);
      }
      return wrapContinuationLines(`  - ${label}: ${shown.join(', ')}`);
    };
    for (const srcFile of citedSrc) {
      const direct = reverseGraph.get(srcFile) ?? new Set<string>();
      const wgsl = wgslConsumers.get(srcFile) ?? new Set<string>();
      const oneHopSrc = [...new Set([...[...direct].filter((f) => f.startsWith('src/')), ...wgsl])].sort((a, b) =>
        a.localeCompare(b),
      );
      const oneHopTests = [...direct].filter((f) => f.startsWith('tests/')).sort((a, b) => a.localeCompare(b));
      const twoHopSet = new Set<string>();
      for (const hop1 of oneHopSrc) {
        for (const hop2 of reverseGraph.get(hop1) ?? []) {
          if (hop2 !== srcFile && !direct.has(hop2) && !wgsl.has(hop2)) {
            twoHopSet.add(hop2);
          }
        }
      }
      const twoHop = [...twoHopSet].sort((a, b) => a.localeCompare(b));
      importerLines.push(`- \`${srcFile}\``);
      importerLines.push(formatBucket('1-hop src/', oneHopSrc));
      importerLines.push(formatBucket('1-hop tests/', oneHopTests));
      importerLines.push(formatBucket('2-hop', twoHop));
    }
  }
  sections.push(importerLines.join('\n'));

  // 2. Wrapped @module / @scope / @invariants headers of cited src/ modules
  const headerLines: string[] = ['### Cited `src/` Module Headers'];
  if (citedSrc.length === 0) {
    headerLines.push('- No `src/` files cited.');
  } else {
    let totalHeaderBytes = 0;
    let omittedHeaders = 0;
    let headerTruncated = false;
    for (let i = 0; i < citedSrc.length; i++) {
      const srcFile = citedSrc[i]!;
      const rawHeader = extractLeadingModuleHeader(resolve(root, srcFile));
      if (!rawHeader) continue;
      if (headerTruncated) {
        omittedHeaders += 1;
        continue;
      }
      const wrapped = wrapContinuationLines(rawHeader, 110);
      const perFileBlock = truncateUtf8Bytes(
        `#### \`${srcFile}\`\n${wrapped}`,
        APPENDIX_MAX_HEADER_BYTES_PER_FILE,
        `… (truncated; read ${srcFile} directly)`,
      );
      const blockBytes = Buffer.byteLength(perFileBlock, 'utf8') + 1;
      if (totalHeaderBytes + blockBytes > APPENDIX_MAX_HEADERS_TOTAL_BYTES) {
        const remainingBudget = APPENDIX_MAX_HEADERS_TOTAL_BYTES - totalHeaderBytes;
        if (remainingBudget > 120) {
          headerLines.push(
            truncateUtf8Bytes(
              perFileBlock,
              remainingBudget,
              `… (truncated; read ${srcFile} directly)`,
            ),
          );
          omittedHeaders = citedSrc.length - (i + 1);
        } else {
          omittedHeaders = citedSrc.length - i;
        }
        headerTruncated = true;
        break;
      }
      headerLines.push(perFileBlock);
      totalHeaderBytes += blockBytes;
    }
    if (headerLines.length === 1) {
      headerLines.push('- No on-disk `@module` headers found for cited `src/` files.');
    } else if (omittedHeaders > 0) {
      headerLines.push(`… (+${omittedHeaders} more)`);
    }
  }
  sections.push(headerLines.join('\n'));

  // 3. Git tracked / untracked / missing status for cited paths + downstream promotion dry-run
  const statusLines: string[] = ['### Cited Path Tracking & Downstream Promotion Dry-Run'];
  const lsRes = spawnSync('git', ['--no-optional-locks', 'ls-files', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const trackedSet = lsRes.status === 0 ? new Set(lsRes.stdout.split('\0').filter(Boolean)) : null;
  if (citedPaths.length === 0) {
    statusLines.push('- No repo paths cited.');
  } else {
    for (const p of citedPaths) {
      const onDisk = existsSync(resolve(root, p));
      let state: string;
      if (trackedSet === null) {
        state = onDisk ? 'on-disk (git unavailable)' : 'missing';
      } else if (trackedSet.has(p)) {
        state = onDisk ? 'tracked' : 'tracked (missing on disk)';
      } else if (onDisk) {
        state = 'untracked (on disk)';
      } else {
        state = 'missing';
      }
      statusLines.push(wrapContinuationLines(`- \`${p}\`: ${state}`));
    }
  }
  const promoted = computePromotedOnDone(target, phases);
  statusLines.push(
    wrapContinuationLines(
      `- Downstream phases promoted to \`READY\` by \`done ${target.id}\`: ${
        promoted.length > 0 ? promoted.map((id) => `\`${id}\``).join(', ') : 'none'
      }`,
    ),
  );
  sections.push(statusLines.join('\n'));

  // 4. Touched Mutation Regression mutant excerpts
  const regLines: string[] = ['### Touched `Mutation Regression` Mutant Excerpts'];
  const matchedMutants: string[] = [];
  for (const regId of target.mutationRegression) {
    const specPath = resolve(root, 'docs/audits', `${regId}-mutants.json`);
    if (!existsSync(specPath)) continue;
    try {
      const parsed = JSON.parse(readFileSync(specPath, 'utf8')) as {
        mutants?: Array<{ id?: unknown; targetFile?: unknown; targetTest?: unknown; description?: unknown }>;
      };
      for (const m of parsed.mutants ?? []) {
        const tf = typeof m?.targetFile === 'string' ? posix.normalize(m.targetFile.trim()) : '';
        const tt = typeof m?.targetTest === 'string' ? posix.normalize(m.targetTest.trim()) : '';
        if ((tf && citedSet.has(tf)) || (tt && citedSet.has(tt))) {
          const mid = typeof m?.id === 'string' ? m.id : '?';
          const desc = typeof m?.description === 'string' ? m.description.replace(/\s+/g, ' ').trim() : '';
          matchedMutants.push(
            wrapContinuationLines(`- \`${regId}:${mid}\` (\`${tf}\` / \`${tt}\`): ${desc}`),
          );
        }
      }
    } catch {
      // Ignore malformed spec
    }
  }
  if (matchedMutants.length === 0) {
    regLines.push('- 0 touched regression mutants');
  } else {
    let usedRegBytes = Buffer.byteLength(regLines[0]!, 'utf8');
    let emittedReg = 0;
    for (const line of matchedMutants) {
      if (emittedReg >= APPENDIX_MAX_REGRESSION_MUTANTS) break;
      const lineBytes = Buffer.byteLength(line, 'utf8') + 1;
      const remainingAfter = matchedMutants.length - (emittedReg + 1);
      const markerReserve = remainingAfter > 0 ? Buffer.byteLength(`\n… (+${remainingAfter} more)`, 'utf8') : 0;
      if (emittedReg > 0 && usedRegBytes + lineBytes + markerReserve > APPENDIX_MAX_REGRESSION_BYTES) {
        break;
      }
      regLines.push(line);
      usedRegBytes += lineBytes;
      emittedReg += 1;
    }
    const omittedReg = matchedMutants.length - emittedReg;
    if (omittedReg > 0) {
      regLines.push(`… (+${omittedReg} more)`);
    }
  }
  sections.push(regLines.join('\n'));

  const combined = sections.join('\n\n');
  return truncateUtf8Bytes(combined, APPENDIX_MAX_TOTAL_BYTES, '… (+1 more; appendix capped at 16,000 B)');
}

/**
 * Non-fatal lint warning when a phase cites a `src/` file (or a `src/` module whose
 * 1-hop reverse `src/` importer is covered by an existing `docs/audits/<UPSTREAM>-mutants.json`)
 * without listing `<UPSTREAM>` in `* **Mutation Regression:**` (honoring explicit `none`).
 */
export function lintMutationRegression(
  phase: PhaseNode,
  _phases: readonly PhaseNode[],
  root: string = process.cwd(),
): string[] {
  if (phase.mutationRegressionExplicitNone) return [];
  const citedSrc = collectPhaseCitedPaths(phase, root).filter((p) => p.startsWith('src/'));
  if (citedSrc.length === 0) return [];

  const reverseSrc = buildReverseImportGraph(root, ['src']);
  const affectedSrc = new Set<string>(citedSrc);
  for (const srcFile of citedSrc) {
    for (const importer of reverseSrc.get(srcFile) ?? []) {
      if (importer.startsWith('src/')) affectedSrc.add(importer);
    }
  }

  const auditsDir = resolve(root, 'docs/audits');
  if (!existsSync(auditsDir)) return [];
  let manifestFiles: string[] = [];
  try {
    manifestFiles = readdirSync(auditsDir)
      .filter((name) => name.endsWith('-mutants.json'))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }

  const listed = new Set(phase.mutationRegression.map((id) => id.toUpperCase()));
  const selfUpper = phase.id.toUpperCase();
  const warnings: string[] = [];

  for (const fileName of manifestFiles) {
    const upstreamId = fileName.slice(0, -'-mutants.json'.length);
    if (!upstreamId) continue;
    const upper = upstreamId.toUpperCase();
    if (upper === selfUpper || listed.has(upper)) continue;
    try {
      const parsed = JSON.parse(readFileSync(resolve(auditsDir, fileName), 'utf8')) as {
        mutants?: Array<{ targetFile?: unknown }>;
      };
      const matchedFiles = new Set<string>();
      for (const m of parsed.mutants ?? []) {
        if (typeof m?.targetFile !== 'string') continue;
        const norm = posix.normalize(m.targetFile.trim());
        if (affectedSrc.has(norm)) matchedFiles.add(norm);
      }
      if (matchedFiles.size > 0) {
        const filesList = [...matchedFiles].sort((a, b) => a.localeCompare(b)).join(', ');
        warnings.push(
          `Phase ${phase.id}: cites/affects ${filesList} covered by docs/audits/${fileName} without listing \`${upstreamId}\` in "* **Mutation Regression:**" (add \`${upstreamId}\` or set "* **Mutation Regression:** none" if mechanical/copy-only).`,
        );
      }
    } catch {
      // Skip malformed manifest
    }
  }

  return warnings;
}

/** Scans every tracked or untracked file that a rule covers. Returns one line per forbidden import; a git failure is a violation. */
export function checkForbiddenImports(
  root: string = process.cwd(),
  rules: readonly ForbiddenImportRule[] = CONFIG.forbiddenImportRules,
): string[] {
  const res = spawnSync('git', ['--no-optional-locks', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) return ['git ls-files failed, so forbidden imports could not be checked'];
  const files = [...new Set(res.stdout.split('\0').filter((f) => SCANNED_SOURCE.test(f)))];
  const violations: string[] = [];
  for (const rule of rules) {
    for (const file of files.filter((f) => matchesAny(f, rule.in) && !matchesAny(f, rule.except))) {
      const abs = resolve(root, file);
      if (!existsSync(abs)) continue;
      const typeOnlyAllowed = matchesAny(file, rule.typeOnlyExcept);
      for (const { module, typeOnly } of importedModules(file, readFileSync(abs, 'utf8'))) {
        if (rule.forbid.includes(module) && !(typeOnly && typeOnlyAllowed)) violations.push(`${file} imports ${module}`);
      }
    }
  }
  return violations;
}

function applyDoneStatus(doc: LadderDocument, target: PhaseNode): void {
  const debtGate = checkOpenDebtGate(target.id, process.cwd());
  if (debtGate.failures.length > 0) {
    console.error(`\n✗ Refusing to mark Phase ${target.id} as DONE: open tech-debt gate failed.`);
    for (const f of debtGate.failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  const gate = checkMutationGate(target.id, process.cwd(), gitSrcStatus, target.mutationRegression);
  if (gate.failures.length > 0) {
    console.error(`\n✗ Refusing to mark Phase ${target.id} as DONE: mutation hardening gate failed.`);
    for (const f of gate.failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  if (gate.required) console.log(`✓ Mutation hardening gate passed for Phase ${target.id}.`);
  const forbidden = checkForbiddenImports();
  if (forbidden.length > 0) {
    console.error(`\n✗ Refusing to mark Phase ${target.id} as DONE: forbidden imports.`);
    for (const f of forbidden) console.error(`  - ${f}`);
    process.exit(1);
  }
  const typeErrors = typecheckCoveredByReport(target.id, gate) ? null : typecheckFailure();
  if (typeErrors !== null) {
    console.error(`\n✗ Refusing to mark Phase ${target.id} as DONE: tsc --noEmit failed.\n${typeErrors.split('\n').slice(0, 20).join('\n')}`);
    process.exit(1);
  }

  const updatedPhases = new Map<string, string>();
  const doneTransition = setPhaseStatus(doc.indexMd, target, 'DONE');
  let nextIndexMd = doneTransition.nextIndexMd;
  updatedPhases.set(target.id, doneTransition.updatedBlock);
  const doneNode = parseLadder(doneTransition.updatedBlock)[0]!;
  const refreshedPhases = doc.phases.map((p) => (p.id === target.id ? doneNode : p));
  const promoted = computePromotedOnDone(target, doc.phases);
  for (const promoId of promoted) {
    const idx = refreshedPhases.findIndex((p) => p.id === promoId);
    if (idx === -1) continue;
    const p = refreshedPhases[idx]!;
    const promo = setPhaseStatus(nextIndexMd, p, 'READY');
    nextIndexMd = promo.nextIndexMd;
    updatedPhases.set(p.id, promo.updatedBlock);
    refreshedPhases[idx] = parseLadder(promo.updatedBlock)[0]!;
  }

  saveLadder(process.cwd(), nextIndexMd, updatedPhases);
  console.log(
    `✓ Marked Phase ${target.id} as DONE in docs/ladder/` +
      (promoted.length > 0 ? ` (newly unblocked READY: ${promoted.join(', ')})` : ''),
  );
  for (const id of promoted) {
    const phase = refreshedPhases.find((p) => p.id === id);
    if (phase && !hasCodeFitPass(phase)) {
      console.log(`→ Phase ${id} needs its code-fit pass: ${formatCodeFitInstruction(id)}`);
    }
  }
}

function applyCustomStatus(doc: LadderDocument, target: PhaseNode, rawStatus: string): void {
  const statusToken = (rawStatus.split(/\s+/)[0] ?? '').toUpperCase();
  if (!ALLOWED_STATUSES.has(statusToken)) {
    console.error(
      `Invalid status "${rawStatus}". Allowed: ${Array.from(ALLOWED_STATUSES).join(' | ')}`,
    );
    process.exit(1);
  }
  if (statusToken === 'DONE') {
    applyDoneStatus(doc, target);
    return;
  }
  const formattedStatus =
    statusToken === 'BLOCKED' && rawStatus.length > statusToken.length
      ? `BLOCKED ${rawStatus.slice(statusToken.length).trim()}`
      : statusToken;
  const { updatedBlock, nextIndexMd } = setPhaseStatus(
    doc.indexMd,
    target,
    formattedStatus,
    statusToken,
  );
  saveLadder(process.cwd(), nextIndexMd, new Map([[target.id, updatedBlock]]));
  console.log(
    `✓ Set Phase ${target.id} status to ${formattedStatus} in docs/ladder/`,
  );
}

function appendHandoffNote(target: PhaseNode, noteText: string): void {
  const normalized = noteText.replace(/\s*\r?\n\s*/g, ' ').trim();
  if (!normalized) {
    console.error('Usage: npm run ladder note <ID> "<handoff note text>"');
    process.exit(1);
  }
  const bullet = `  * **[Handoff Note]:** ${normalized}`;
  const match = target.rawBlock.match(TODOS_SECTION_REGEX);
  let updatedBlock: string;
  if (match) {
    const section = match[0];
    const entries = section.trimEnd();
    updatedBlock = replaceLiteral(
      target.rawBlock,
      section,
      `${entries}\n${bullet}${section.slice(entries.length)}`,
    );
  } else {
    updatedBlock = `${target.rawBlock.trimEnd()}\n* **Missing Information / TODOs:**\n${bullet}\n`;
  }

  saveLadder(process.cwd(), null, new Map([[target.id, updatedBlock]]));
  console.log(
    `✓ Appended handoff note to Phase ${target.id} in docs/ladder/`,
  );
}

function writeHandoff(target: PhaseNode, phases: readonly PhaseNode[]): string {
  const contract = loadWorkerContract();
  if (!contract) {
    console.error(`✗ ${roleContractRelPath('worker')} is missing or empty.`);
    process.exit(1);
  }
  const rel = handoffRelPath(target.id);
  const abs = resolve(process.cwd(), rel);
  mkdirSync(dirname(abs), { recursive: true });
  const allDebtRows = loadDebtRows();
  const openDebtRows = openDebtForPhase(allDebtRows, target.id);
  writeFileSync(abs, formatHandoff(contract, target, phases, openDebtRows, { allDebtRows }), 'utf8');
  return rel;
}

function warnIfHandoffUnusable(target: PhaseNode): void {
  const problem = checkHandoff(target);
  if (problem) console.warn(`⚠ ${problem}`);
}

function warnOnNoteGrowth(target: PhaseNode): void {
  const warning = noteGrowthWarning(target);
  if (warning) console.warn(`⚠ ${warning}`);
}

function computeReleaseHygieneLine(target: PhaseNode, root: string): string | undefined {
  const triggered =
    (target.release !== undefined && target.release !== 'internal') ||
    target.rawBlock.includes('audit-release.mjs');
  if (!triggered) return undefined;
  const licensePath = resolve(root, 'LICENSE');
  const auditScript = resolve(root, 'scripts/audit-release.mjs');
  if (!existsSync(licensePath) || !existsSync(auditScript)) return undefined;
  const res = spawnSync(process.execPath, [auditScript, '--stage-c', '--json'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, GRAPHIFY_NO_AUTO_REFRESH: '1' },
  });
  if (res.error || !res.stdout) {
    return '- **Release Hygiene (stage-c):** unavailable';
  }
  try {
    const parsed = JSON.parse(res.stdout) as { ok?: unknown; findings?: Array<{ code?: unknown }> };
    if (parsed.ok === true) {
      return '- **Release Hygiene (stage-c):** OK (0 findings)';
    }
    if (Array.isArray(parsed.findings) && parsed.findings.length > 0) {
      const uniqueCodes: string[] = [];
      for (const f of parsed.findings) {
        const code = typeof f?.code === 'string' && f.code.trim() ? f.code.trim() : 'UNKNOWN';
        if (!uniqueCodes.includes(code)) uniqueCodes.push(code);
        if (uniqueCodes.length >= 3) break;
      }
      return `- **Release Hygiene (stage-c):** ${parsed.findings.length} finding(s) (${uniqueCodes.join(', ')})`;
    }
    return '- **Release Hygiene (stage-c):** unavailable';
  } catch {
    return '- **Release Hygiene (stage-c):** unavailable';
  }
}

function exportPhaseSlice(target: PhaseNode, phases: readonly PhaseNode[]): void {
  const root = process.cwd();
  const contract = loadGoldfishContract(root);
  if (!contract) {
    console.error(`✗ ${roleContractRelPath('goldfish')} is missing or empty.`);
    process.exit(1);
  }
  const sliceRel = sliceRelPath(target.id);
  const coldRel = coldSliceRelPath(target.id);
  const promptRel = goldfishPromptRelPath(target.id);
  mkdirSync(dirname(resolve(root, sliceRel)), { recursive: true });
  const allDebtRows = loadDebtRows(root);
  const openDebtRows = openDebtForPhase(allDebtRows, target.id);
  const releaseHygieneLine = computeReleaseHygieneLine(target, root);
  const appendix = extractCodeFitAppendix(target, phases, root);
  writeFileSync(
    resolve(root, sliceRel),
    `${formatSliceEnvelope(target, phases, openDebtRows, { allDebtRows, releaseHygieneLine, appendix, cold: false })}\n`,
    'utf8',
  );
  writeFileSync(
    resolve(root, coldRel),
    `${formatSliceEnvelope(target, phases, openDebtRows, { allDebtRows, releaseHygieneLine, appendix, cold: true })}\n`,
    'utf8',
  );
  writeFileSync(resolve(root, promptRel), formatGoldfishPrompt(contract, target), 'utf8');
  console.log(`✓ Exported 1-hop phase slice for Phase ${target.id} to ${sliceRel}`);
  console.log(`✓ Exported cold-start phase slice for Phase ${target.id} to ${coldRel}`);
  console.log(`✓ Wrote the Goldfish prompt for Phase ${target.id} to ${promptRel}`);
}

interface ScaffoldOptions {
  id: string;
  title: string;
  afterIds: string[];
  beforeIds: string[];
  model: string;
  effort: string;
  release: string;
  roadmap?: string;
}

function parseScaffoldArgs(args: readonly string[]): ScaffoldOptions {
  // Strip leading `scaffold` or `add phase`
  let idx = 0;
  if (args[0]?.toLowerCase() === 'scaffold') {
    idx = 1;
  } else if (
    args[0]?.toLowerCase() === 'add' &&
    args[1]?.toLowerCase() === 'phase'
  ) {
    idx = 2;
  }

  const rawId = (args[idx] ?? '').replace(/^`|`$/g, '').trim();
  idx++;

  const titleParts: string[] = [];
  const afterIds: string[] = [];
  const beforeIds: string[] = [];
  let model = 'Gemini Argon';
  let explicitEffort: string | undefined;
  let release = 'internal';
  let roadmap: string | undefined;

  while (idx < args.length) {
    const token = args[idx]!;
    if (token === '--after' && idx + 1 < args.length) {
      const raw = args[idx + 1]!;
      for (const part of raw.split(',')) {
        const cleaned = part.replace(/^`|`$/g, '').trim();
        if (cleaned) afterIds.push(cleaned);
      }
      idx += 2;
      continue;
    }
    if (token === '--before' && idx + 1 < args.length) {
      const raw = args[idx + 1]!;
      for (const part of raw.split(',')) {
        const cleaned = part.replace(/^`|`$/g, '').trim();
        if (cleaned) beforeIds.push(cleaned);
      }
      idx += 2;
      continue;
    }
    if (token === '--model' && idx + 1 < args.length) {
      const rawModel = args[idx + 1]!.replace(/^["'`]|["'`]$/g, '').trim();
      if (rawModel) model = canonicalizeMetadataModel(rawModel);
      idx += 2;
      continue;
    }
    if (token === '--effort' && idx + 1 < args.length) {
      const rawEffort = args[idx + 1]!.replace(/^["'`]|["'`]$/g, '').trim();
      if (rawEffort) explicitEffort = rawEffort;
      idx += 2;
      continue;
    }
    if (token === '--release') {
      if (idx + 1 >= args.length) {
        console.error(`Missing value for --release. Allowed: ${CONFIG.allowedReleases.join(' | ')}.`);
        process.exit(1);
      }
      release = args[idx + 1]!.replace(/^["'`]|["'`]$/g, '').trim();
      idx += 2;
      continue;
    }
    if (token === '--roadmap') {
      if (idx + 1 >= args.length) {
        console.error('Missing value for --roadmap.');
        process.exit(1);
      }
      const rawRoadmap = args[idx + 1]!.replace(/^["']|["']$/g, '').trim();
      roadmap = rawRoadmap || undefined;
      idx += 2;
      continue;
    }
    titleParts.push(token);
    idx++;
  }

  const effort = explicitEffort ?? (model === 'DeepSeek 4.1 Flash' ? 'Max' : 'High');
  const title = titleParts.join(' ').replace(/^["']|["']$/g, '').trim();
  if (!rawId || !title) {
    console.error(
      'Usage: npm run ladder -- scaffold <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"] [--effort "<Effort>"] [--release <v2.0|v2.1|v2.2|v3.0|internal>] [--roadmap "<summary>"]',
    );
    process.exit(1);
  }
  if (!isValidPhaseId(rawId)) {
    console.error(
      `Invalid phase ID "${rawId}": must match ${PHASE_ID_PATTERN.source} and contain no "..".`,
    );
    process.exit(1);
  }
  if (!CONFIG.allowedReleases.includes(release)) {
    console.error(
      `Invalid --release "${release}". Allowed: ${CONFIG.allowedReleases.join(' | ')}.`,
    );
    process.exit(1);
  }
  if (release !== 'internal' && !roadmap) {
    console.error(
      `--release "${release}" requires a non-empty --roadmap "<summary>".`,
    );
    process.exit(1);
  }

  return { id: rawId, title, afterIds, beforeIds, model, effort, release, roadmap };
}

function appendDependencyToken(currentVal: string, newTokenId: string): string {
  const tokenPattern = new RegExp(
    `\`${newTokenId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\``,
    'i',
  );
  if (tokenPattern.test(currentVal)) {
    return currentVal;
  }
  return currentVal === '—' || currentVal === '-' || !currentVal
    ? `\`${newTokenId}\``
    : `${currentVal}, \`${newTokenId}\``;
}

function appendDependencyTokenToLine(
  rawBlock: string,
  fieldLabel: 'Depends On (Upstream)' | 'Depended On By (Downstream)',
  newTokenId: string,
): string {
  const escapedLabel = fieldLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lineRegex = new RegExp(`^(\\* \\*\\*${escapedLabel}:\\*\\*\\s*)(.+)$`, 'm');
  const match = rawBlock.match(lineRegex);
  if (!match?.[1] || !match[2]) return rawBlock;
  const updatedVal = appendDependencyToken(match[2].trim(), newTokenId);
  return replaceLiteral(rawBlock, lineRegex, `${match[1]}${updatedVal}`);
}

/** Keeps a neighbour's matrix row equal to the block line that `appendDependencyTokenToLine` changed. */
function appendDependencyTokenToMatrixRow(
  md: string,
  phaseId: string,
  column: typeof MATRIX_UPSTREAM_COLUMN | typeof MATRIX_DOWNSTREAM_COLUMN,
  newTokenId: string,
): string {
  const row = matrixRowLines(md)?.find(
    (line) => line.match(MATRIX_ROW_ID_REGEX)?.[1]?.trim().toUpperCase() === phaseId.toUpperCase(),
  );
  if (!row) return md;
  const cells = matrixRowCells(row);
  if (cells.length !== MATRIX_COLUMN_COUNT) return md;
  cells[column] = ` ${appendDependencyToken((cells[column] ?? '').trim(), newTokenId)} `;
  return replaceLiteral(md, row, `|${cells.join('|')}|`);
}

function updateMasterMatrixWithScaffold(
  md: string,
  opts: ScaffoldOptions,
  matrixStatus: string,
  upstreamCell: string,
  downstreamCell: string,
): string {
  const headerPart = md.match(MATRIX_SECTION_REGEX)?.[1];
  const rowLines = matrixRowLines(md);
  if (!headerPart || !rowLines) {
    return md;
  }

  const newRow = `| **0** | **\`${opts.id}\`** | \`${matrixStatus}\` | ${opts.title} | ${upstreamCell} | ${downstreamCell} | ${opts.model} | \`Normal\` | \`${opts.effort}\` |`;

  const extractRowPhaseId = (row: string): string => {
    const m = row.match(MATRIX_ROW_ID_REGEX);
    return (m?.[1] ?? '').trim().toUpperCase();
  };

  let insertIndex = rowLines.length;
  if (opts.beforeIds.length > 0) {
    const beforeSet = new Set(opts.beforeIds.map((id) => id.toUpperCase()));
    const foundBeforeIdx = rowLines.findIndex((r) =>
      beforeSet.has(extractRowPhaseId(r)),
    );
    if (foundBeforeIdx !== -1) {
      insertIndex = foundBeforeIdx;
    }
  } else if (opts.afterIds.length > 0) {
    const afterSet = new Set(opts.afterIds.map((id) => id.toUpperCase()));
    for (let i = 0; i < rowLines.length; i++) {
      if (afterSet.has(extractRowPhaseId(rowLines[i]!))) {
        insertIndex = i + 1;
      }
    }
  }

  rowLines.splice(insertIndex, 0, newRow);

  const renumberedRows = rowLines.map((row, idx) =>
    row.replace(/^\|\s*\*\*\d+\*\*\s*\|/, `| **${idx + 1}** |`),
  );

  return replaceLiteral(
    md,
    MATRIX_SECTION_REGEX,
    `${headerPart}${renumberedRows.join('\n')}\n`,
  );
}

function scaffoldPhase(
  doc: LadderDocument,
  opts: ScaffoldOptions,
): void {
  const { indexMd, phases } = doc;
  const existingMap = new Map<string, PhaseNode>(
    phases.map((p) => [p.id.toUpperCase(), p]),
  );
  const baselineIds = extractHistoricalBaselineIds(indexMd);

  if (!isValidPhaseId(opts.id)) {
    console.error(
      `Invalid phase ID "${opts.id}": must match ${PHASE_ID_PATTERN.source} and contain no "..".`,
    );
    process.exit(1);
  }

  if (existingMap.has(opts.id.toUpperCase())) {
    console.error(`Phase "${opts.id}" already exists in docs/ladder/.`);
    process.exit(1);
  }

  for (const upId of opts.afterIds) {
    const upper = upId.toUpperCase();
    if (!existingMap.has(upper) && !baselineIds.has(upper)) {
      console.error(
        `Unknown --after upstream phase "${upId}". Available: ${phases.map((p) => p.id).join(', ')}`,
      );
      process.exit(1);
    }
  }

  for (const downId of opts.beforeIds) {
    const upper = downId.toUpperCase();
    if (!existingMap.has(upper) && !baselineIds.has(upper)) {
      console.error(
        `Unknown --before downstream phase "${downId}". Available: ${phases.map((p) => p.id).join(', ')}`,
      );
      process.exit(1);
    }
  }

  const effectiveAfter = opts.afterIds.length > 0 ? opts.afterIds : ['1–4B'];
  const effectiveBefore =
    opts.beforeIds.length > 0 ? opts.beforeIds : ['Release v2.0'];

  const dependsOnSpec = effectiveAfter.map((id) => `\`${id}\``).join(', ');
  const dependedOnBySpec = effectiveBefore.map((id) => `\`${id}\``).join(', ');

  const unresolvedUpstreams = effectiveAfter.filter((id) => {
    const node = existingMap.get(id.toUpperCase());
    return node ? !isPhaseDone(node) : false;
  });

  const blockStatus =
    unresolvedUpstreams.length === 0
      ? 'READY'
      : `BLOCKED (${unresolvedUpstreams.join(', ')})`;
  const matrixStatus = unresolvedUpstreams.length === 0 ? 'READY' : 'BLOCKED';

  let nextIndexMd = indexMd;
  const updatedPhases = new Map<string, string>();

  // 1. Update upstream phase blocks' `Depended On By (Downstream)`
  for (const upId of opts.afterIds) {
    const upNode = existingMap.get(upId.toUpperCase());
    if (upNode) {
      const currentBlock = updatedPhases.get(upNode.id) ?? upNode.rawBlock;
      const updatedBlock = appendDependencyTokenToLine(
        currentBlock,
        'Depended On By (Downstream)',
        opts.id,
      );
      updatedPhases.set(upNode.id, updatedBlock);
      nextIndexMd = appendDependencyTokenToMatrixRow(nextIndexMd, upNode.id, MATRIX_DOWNSTREAM_COLUMN, opts.id);
    }
  }

  // 2. Update downstream phase blocks' `Depends On (Upstream)`
  for (const downId of opts.beforeIds) {
    const downNode = existingMap.get(downId.toUpperCase());
    if (downNode) {
      const currentBlock = updatedPhases.get(downNode.id) ?? downNode.rawBlock;
      const updatedBlock = appendDependencyTokenToLine(
        currentBlock,
        'Depends On (Upstream)',
        opts.id,
      );
      updatedPhases.set(downNode.id, updatedBlock);
      nextIndexMd = appendDependencyTokenToMatrixRow(nextIndexMd, downNode.id, MATRIX_UPSTREAM_COLUMN, opts.id);
    }
  }

  // 3. Update Master Execution Matrix in INDEX.md
  nextIndexMd = updateMasterMatrixWithScaffold(
    nextIndexMd,
    opts,
    matrixStatus,
    dependsOnSpec,
    dependedOnBySpec,
  );

  // 4. Construct the 9-section Phase Block
  const newPhaseBlock = [
    `## Phase \`${opts.id}\`: ${opts.title}`,
    '',
    `* **Phase ID:** \`${opts.id}\``,
    `* **Status:** ${blockStatus}`,
    `* **Release:** ${opts.release}`,
    ...(opts.roadmap ? [`* **Roadmap:** ${opts.roadmap}`] : []),
    `* **Depends On (Upstream):** ${dependsOnSpec}`,
    `* **Depended On By (Downstream):** ${dependedOnBySpec}`,
    `* **Functional Description:**`,
    `  * Deliver the user-visible behavior and physics/UX requirements for Phase \`${opts.id}\` (${opts.title}).`,
    `* **Architectural / Design Description:**`,
    `  * Populate the exact module hook points, struct/buffer layouts and invariants for Phase \`${opts.id}\`.`,
    `* **Prompt Metadata:**`,
    `  * **Model:** \`${opts.model}\` | **Mode:** \`Normal\` | **Effort:** \`${opts.effort}\` | **Budget:** \`< 140 tasks\``,
    `* **Prompt for the Implementation Agent:**`,
    '  ```markdown',
    `  Implement **Phase ${opts.id}: ${opts.title}** according to this handoff file and \`docs/UI-UX-SPEC.md\`.`,
    '',
    `  1. Inspect all architectural hook points for Phase \`${opts.id}\` and preserve existing WebGPU physics and DOM contracts.`,
    '  2. Add unit/integration tests covering the new behavior.',
    '  ```',
    `* **Missing Information / TODOs:**`,
    `  * **Checkpoint \`${opts.id}-1\`:** Populate concrete file/line hook points and verification assertions prior to execution.`,
  ].join('\n');

  updatedPhases.set(opts.id, `${newPhaseBlock}\n`);

  // 5. Build and validate the complete next ladder state in memory before touching disk
  const candidateById = new Map<string, PhaseNode>();
  for (const p of phases) {
    const updatedBlock = updatedPhases.get(p.id);
    const node = updatedBlock !== undefined ? parseLadder(updatedBlock)[0] : p;
    if (node) candidateById.set(node.id.toUpperCase(), node);
  }
  const newPhaseNode = parseLadder(`${newPhaseBlock}\n`)[0];
  if (newPhaseNode) candidateById.set(opts.id.toUpperCase(), newPhaseNode);

  const nextPhases: PhaseNode[] = [];
  const nextErrors: string[] = [...doc.dirErrors];
  const rowLines = matrixRowLines(nextIndexMd) ?? [];
  for (const row of rowLines) {
    const rowId = row.match(MATRIX_ROW_ID_REGEX)?.[1]?.trim();
    if (!rowId) continue;
    const node = candidateById.get(rowId.toUpperCase());
    if (node) nextPhases.push(node);
  }
  const seenLower = new Set<string>();
  for (const p of nextPhases) {
    const lower = p.id.toLowerCase();
    if (seenLower.has(lower)) {
      nextErrors.push(`Case-insensitive phase ID collision for "${p.id}".`);
    }
    seenLower.add(lower);
  }

  const validation = validateLadder(nextIndexMd, nextPhases, null, nextErrors);
  if (!validation.valid) {
    console.error('\n✗ Scaffold validation failed; aborting without modifying docs/ladder/:');
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  saveLadder(process.cwd(), nextIndexMd, updatedPhases);
  console.log(
    `✓ Scaffolded Phase \`${opts.id}\` ("${opts.title}") [${blockStatus}] in docs/ladder/ (Upstream: ${dependsOnSpec} -> Downstream: ${dependedOnBySpec})`,
  );
}

/** Parses `pack [for] elephant [phase <ID>] [flags]` and `checkpoint [<ID>] [flags]`, preserving hyphenated phase IDs while excluding `--flags`. */
export function parsePackCommand(
  rawArgs: readonly string[],
): { phaseId: string | undefined; extraFlags: string[] } | null {
  const args = rawArgs.filter((a) => a !== '--no-clip');
  const joined = args.join(' ').trim();
  const lower = joined.toLowerCase();
  if (!lower.startsWith('pack') && !lower.startsWith('checkpoint')) return null;
  const packMatch = joined.match(
    /^(?:pack(?:\s+for)?(?:\s+elephant)?|checkpoint)(?:\s+phase)?(?:\s+((?!-)[^\s]+))?(?:\s+(.*))?$/i,
  );
  if (!packMatch) return null;
  const phaseId = packMatch[1];
  const flagIdx = args.findIndex((a) => a.startsWith('--'));
  const extraFlags = flagIdx !== -1 ? args.slice(flagIdx) : [];
  return { phaseId, extraFlags };
}

function invokeElephantPackSubcommand(
  phaseId: string | undefined,
  extraArgs: readonly string[],
  noClip: boolean,
): void {
  const packScript = resolve(process.cwd(), 'scripts/elephant-pack.ts');
  const cliArgs: string[] = [];
  if (phaseId) {
    cliArgs.push('--phase', phaseId.replace(/^`|`$/g, '').trim());
  }
  for (const arg of extraArgs) {
    cliArgs.push(arg);
  }
  if (noClip && !cliArgs.includes('--no-clip')) {
    cliArgs.push('--no-clip');
  }
  const res = spawnSync(
    process.execPath,
    [...process.execArgv, packScript, ...cliArgs],
    { stdio: 'inherit', cwd: process.cwd() },
  );
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const LADDER_HELP = `Usage: npm run ladder -- <command> [--no-clip]    (or: npx tsx scripts/ladder.ts <command>)

Queries
  status | dag | get dag                 DAG table, status counts and dependency edges
  ready | get implementable nodes        Unblocked phases, and blocked phases with what blocks them
  next                                   Active or first unblocked phase with its brief
  validate                               Sections, references, cycles, matrix rows
  brief <ID> | get brief for phase <ID>  1-hop brief, spec and closeout
  prompt <ID> | get prompt for phase <ID>  Short worker prompt; warns on a stale handoff
  copy [brief|prompt] <ID>               Print and copy to the Windows clipboard (clip.exe)

Files (.agent/tmp/)
  export-slice <ID>     Write the slice and the Goldfish prompt with its contract inlined
  handoff <ID>          Write the stamped worker file; refuses without a code-fit pass
  pack for elephant [phase <ID>] [flags] | checkpoint [<ID>]   Elephant pack (npm run elephant:pack)

State changes (docs/ladder/)
  start <ID>            IN_PROGRESS; refuses a missing or stale handoff
  done <ID>             DONE; runs the mutation and open-debt gates and promotes unblocked phases
  status-set <ID> <READY|IN_PROGRESS|BLOCKED|DONE> | mark <ID> as <STATUS>
  note <ID> "<text>" | add note to <ID> "<text>"   Append a [Handoff Note]
  mutation-gate <ID>    Print the mutation gate as JSON; exit 1 on any failure
  debt-gate <ID>        Print the open tech-debt gate as JSON; exit 1 while OPEN rows remain
  debt list [--phase <ID>] [--status OPEN|CLOSED] [--json]
  debt add <ID> --category "<cat>" --summary "<sum>" --owner <PHASE> [--release <rel>] --verification "<verif>"
  debt close <ID> [--verification "<verif>"]
  scaffold <ID> "<Title>" [--after <UP>] [--before <DOWN>] [--model "<Model>"] [--effort "<Effort>"] [--release <v2.0|v2.1|v2.2|v3.0|internal>] [--roadmap "<summary>"]
                                         Or: add phase <ID> ...

Flags
  --no-clip             Never spawn clip.exe
  --help, -h            This text`;

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  const noClip = argv.includes('--no-clip');
  const args = argv.filter((a) => a !== '--no-clip');
  const joined = args.join(' ').trim();
  const lower = joined.toLowerCase();

  if (args[0] === '--help' || args[0] === '-h') {
    console.log(LADDER_HELP);
    return;
  }

  const doc = loadLadder(process.cwd());
  const { indexMd: md, phases, dirErrors } = doc;
  const isValidateCmd = lower === 'validate' || lower === 'validate dag';
  const isMutatingCmd =
    args[0]?.toLowerCase() === 'scaffold' ||
    (args[0]?.toLowerCase() === 'add' && args[1]?.toLowerCase() === 'phase') ||
    /^start(?:\s+phase)?\s+\S+/i.test(joined) ||
    /^done(?:\s+phase)?\s+\S+/i.test(joined) ||
    /^(?:mark(?:\s+phase)?|status-set)\s+\S+\s+(?:as\s+)?.+/i.test(joined) ||
    /^add\s+note(?:\s+to)?(?:\s+phase)?\s+\S+\s+[\s\S]+/i.test(joined) ||
    args[0]?.toLowerCase() === 'note';

  if (!isValidateCmd) {
    if (isMutatingCmd && dirErrors.length > 0) {
      console.error('\n✗ Refusing to modify docs/ladder/ due to directory errors:');
      for (const err of dirErrors) console.error(`  - ${err}`);
      process.exit(1);
    }
    if (phases.length === 0 && dirErrors.length > 0) {
      console.error('\n✗ Ladder directory could not be loaded:');
      for (const err of dirErrors) console.error(`  - ${err}`);
      process.exit(1);
    }
    if (dirErrors.length > 0) {
      for (const err of dirErrors) console.warn(`⚠ Ladder directory warning: ${err}`);
    }
  }

  // 1. DAG / Status queries: `status`, `dag`, `get dag`
  if (!lower || lower === 'status' || lower === 'dag' || lower === 'get dag') {
    printDagStatus(phases);
    return;
  }

  // 2. Implementable / Ready queries: `get implementable nodes`, `get implementable`, `implementable`, `ready`
  if (
    lower === 'ready' ||
    lower === 'implementable' ||
    lower === 'get implementable' ||
    lower === 'get implementable nodes'
  ) {
    printImplementableNodes(phases);
    return;
  }

  // Machine-readable mutation gate, for `complete_worker` in repo-tools
  if (args[0] === 'mutation-gate' && args[1]) {
    const target = findPhaseOrExit(args[1], phases);
    const gate = checkMutationGate(target.id, process.cwd(), gitSrcStatus, target.mutationRegression);
    console.log(JSON.stringify(gate));
    process.exit(gate.failures.length === 0 ? 0 : 1);
  }

  // Machine-readable open tech-debt gate, for `complete_worker` in repo-tools
  if (args[0] === 'debt-gate' && args[1]) {
    const gate = checkOpenDebtGate(args[1], process.cwd());
    console.log(JSON.stringify(gate));
    process.exit(gate.open.length === 0 && gate.failures.length === 0 ? 0 : 1);
  }

  // Tech-debt ledger CRUD: `debt list|add|close ...`
  if (args[0] === 'debt') {
    const sub = (args[1] ?? '').toLowerCase();
    const flagValue = (flags: readonly string[], index: number): { value: string; next: number } | null => {
      const token = flags[index]!;
      const eq = token.indexOf('=');
      if (eq !== -1) return { value: token.slice(eq + 1), next: index };
      if (index + 1 < flags.length) return { value: flags[index + 1]!, next: index + 1 };
      return null;
    };
    if (sub === 'list') {
      let phaseFilter: string | undefined;
      let statusFilter: string | undefined;
      let json = false;
      const flags = args.slice(2);
      for (let i = 0; i < flags.length; i += 1) {
        const token = flags[i]!;
        if (token === '--json') {
          json = true;
        } else if (token === '--phase' || token.startsWith('--phase=')) {
          const parsed = flagValue(flags, i);
          if (!parsed) {
            console.error('Missing value for --phase.');
            process.exit(1);
          }
          phaseFilter = stripBackticks(parsed.value).toUpperCase();
          i = parsed.next;
        } else if (token === '--status' || token.startsWith('--status=')) {
          const parsed = flagValue(flags, i);
          if (!parsed) {
            console.error('Missing value for --status.');
            process.exit(1);
          }
          statusFilter = stripBackticks(parsed.value).toUpperCase();
          if (!DEBT_STATUSES.has(statusFilter)) {
            console.error(`Invalid --status "${parsed.value}". Allowed: OPEN | CLOSED.`);
            process.exit(1);
          }
          i = parsed.next;
        } else {
          console.error(`Unknown debt list option "${token}".`);
          process.exit(1);
        }
      }
      const ledgerExists = existsSync(KNOWN_INCONSISTENCIES_PATH);
      let rows: DebtRow[] = [];
      if (ledgerExists) {
        const parsed = parseDebtLedger(readFileSync(KNOWN_INCONSISTENCIES_PATH, 'utf8'));
        if (parsed.failures.length > 0) {
          console.error('\n✗ Tech-debt ledger validation failed:');
          for (const failure of parsed.failures) console.error(`  - ${failure}`);
          process.exit(1);
        }
        rows = parsed.rows;
      }
      const filtered = rows.filter(
        (row) =>
          (!phaseFilter || row.owner.toUpperCase() === phaseFilter) &&
          (!statusFilter || row.status === statusFilter),
      );
      if (json) {
        console.log(JSON.stringify(filtered));
      } else if (filtered.length === 0) {
        console.log('No matching debt rows.');
      } else {
        for (const row of filtered) {
          console.log(
            `${row.id} | ${row.status} | ${row.owner} | ${row.release} | ${row.category} — ${row.summary}`,
          );
        }
      }
      return;
    }
    if (sub === 'add') {
      const id = args[2] ?? '';
      const flags = args.slice(3);
      let category = '';
      let summary = '';
      let owner = '';
      let release: string | undefined;
      let verification = '';
      for (let i = 0; i < flags.length; i += 1) {
        const token = flags[i]!;
        if (!token.startsWith('--')) {
          console.error(`Unexpected argument "${token}".`);
          process.exit(1);
        }
        const parsed = flagValue(flags, i);
        if (!parsed) {
          console.error(`Missing value for ${token.split('=')[0]}.`);
          process.exit(1);
        }
        const name = token.includes('=') ? token.slice(0, token.indexOf('=')) : token;
        if (name === '--category') category = parsed.value;
        else if (name === '--summary') summary = parsed.value;
        else if (name === '--owner') owner = parsed.value;
        else if (name === '--release') release = parsed.value;
        else if (name === '--verification') verification = parsed.value;
        else {
          console.error(`Unknown debt add option "${name}".`);
          process.exit(1);
        }
        i = parsed.next;
      }
      if (!existsSync(KNOWN_INCONSISTENCIES_PATH)) {
        console.error('✗ docs/KNOWN-INCONSISTENCIES.md is missing.');
        process.exit(1);
      }
      const markdown = readFileSync(KNOWN_INCONSISTENCIES_PATH, 'utf8');
      const result = addDebtRow(
        markdown,
        { id, category, summary, owner, release, verification },
        phases,
      );
      if (!result.ok) {
        console.error(`✗ ${result.error}`);
        process.exit(1);
      }
      writeFileSync(KNOWN_INCONSISTENCIES_PATH, result.markdown, 'utf8');
      console.log(`✓ Added debt ${result.row.id} (${result.row.status}) owned by ${result.row.owner}.`);
      return;
    }
    if (sub === 'close') {
      const id = args[2] ?? '';
      const flags = args.slice(3);
      let verification: string | undefined;
      for (let i = 0; i < flags.length; i += 1) {
        const token = flags[i]!;
        if (!token.startsWith('--')) {
          console.error(`Unexpected argument "${token}".`);
          process.exit(1);
        }
        const parsed = flagValue(flags, i);
        if (!parsed) {
          console.error(`Missing value for ${token.split('=')[0]}.`);
          process.exit(1);
        }
        const name = token.includes('=') ? token.slice(0, token.indexOf('=')) : token;
        if (name === '--verification') verification = parsed.value;
        else {
          console.error(`Unknown debt close option "${name}".`);
          process.exit(1);
        }
        i = parsed.next;
      }
      if (!existsSync(KNOWN_INCONSISTENCIES_PATH)) {
        console.error(`✗ Unknown debt ID \`${stripBackticks(id).toUpperCase()}\`.`);
        process.exit(1);
      }
      const markdown = readFileSync(KNOWN_INCONSISTENCIES_PATH, 'utf8');
      const result = closeDebtRow(markdown, id, verification);
      if (!result.ok) {
        console.error(`✗ ${result.error}`);
        process.exit(1);
      }
      writeFileSync(KNOWN_INCONSISTENCIES_PATH, result.markdown, 'utf8');
      console.log(`✓ Closed debt ${result.row.id}.`);
      return;
    }
    console.error(`Unknown debt subcommand "${args[1] ?? ''}". Use debt list|add|close.`);
    process.exit(1);
  }

  // 3. Validate DAG
  if (lower === 'validate' || lower === 'validate dag') {
    const healError = healMutationLock();
    if (healError) {
      console.error(`\n✗ ${healError}`);
      process.exit(1);
    }
    const debtMarkdown = existsSync(KNOWN_INCONSISTENCIES_PATH)
      ? readFileSync(KNOWN_INCONSISTENCIES_PATH, 'utf8')
      : null;
    const result = validateLadder(md, phases, debtMarkdown, dirErrors);
    if (!result.valid) {
      console.error('\n✗ Ladder validation failed:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `✓ Ladder DAG validated cleanly: ${phases.length} phases (${phases.map((p) => p.id).join(', ')}), all required sections present, all references resolved, 0 dependency cycles.`,
    );
    for (const p of phases) {
      if (isPhaseInProgress(p) || p.status.toUpperCase().startsWith('READY')) {
        for (const warn of lintMutationRegression(p, phases, process.cwd())) {
          console.warn(`⚠ ${warn}`);
        }
      }
    }
    return;
  }

  // 4. Next unblocked phase
  if (lower === 'next' || lower === 'get next') {
    const nextPhase =
      phases.find((p) => isPhaseInProgress(p)) ??
      phases.find((p) => !isPhaseBlocked(p) && isPhaseUnblocked(p, phases)) ??
      phases.find((p) => !isPhaseBlocked(p) && !isPhaseDone(p)) ??
      phases.find((p) => !isPhaseDone(p));
    if (!nextPhase) {
      console.log(
        `✓ All ${phases.length} implementation ladder phases (${phases.map((p) => p.id).join(', ')}) are DONE!`,
      );
      return;
    }
    console.log(
      `\n▶ NEXT UNBLOCKED PHASE: ${nextPhase.id} — ${nextPhase.title}\n`,
    );
    const openDebtRows = openDebtForPhase(loadDebtRows(), nextPhase.id);
    console.log(formatBriefEnvelope(nextPhase, phases, openDebtRows));
    return;
  }

  // 5. Pack for Elephant / Checkpoint: `pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`
  const parsedPack = parsePackCommand(args);
  if (parsedPack) {
    invokeElephantPackSubcommand(parsedPack.phaseId, parsedPack.extraFlags, noClip);
    return;
  }

  // 6. Export 1-Hop Slice: `export-slice <ID>` | `export slice [for] [phase] <ID>`
  const sliceMatch = joined.match(
    /^(?:export-slice|export\s+slice)(?:\s+for)?(?:\s+phase)?\s+([^\s]+)$/i,
  );
  if (sliceMatch?.[1]) {
    const target = findPhaseOrExit(sliceMatch[1], phases);
    if (!hasCodeFitPass(target)) {
      console.warn(`⚠ Phase ${target.id} has no code-fit pass yet: ${formatCodeFitInstruction(target.id)}`);
    }
    warnOnNoteGrowth(target);
    for (const warn of lintMutationRegression(target, phases, process.cwd())) {
      console.warn(`⚠ ${warn}`);
    }
    exportPhaseSlice(target, phases);
    return;
  }

  // 6b. Worker handoff file: `handoff [for] [phase] <ID>`
  const handoffMatch = joined.match(/^handoff(?:\s+for)?(?:\s+phase)?\s+([^\s]+)$/i);
  if (handoffMatch?.[1]) {
    const target = findPhaseOrExit(handoffMatch[1], phases);
    if (!hasCodeFitPass(target)) {
      console.error(`✗ Refusing to write a handoff for Phase ${target.id}: ${formatCodeFitInstruction(target.id)}`);
      process.exit(1);
    }
    warnOnNoteGrowth(target);
    for (const warn of lintMutationRegression(target, phases, process.cwd())) {
      console.warn(`⚠ ${warn}`);
    }
    const rel = writeHandoff(target, phases);
    const envelope = formatPromptEnvelope(target);
    console.log(`✓ Wrote worker handoff for Phase ${target.id} to ${rel}\n\n${envelope}`);
    tryCopyToClipboard(envelope, `Phase ${target.id} prompt`, noClip);
    return;
  }

  // 7. Scaffold new phase: `scaffold <ID> "<Title>" ...` | `add phase <ID> "<Title>" ...`
  if (
    args[0]?.toLowerCase() === 'scaffold' ||
    (args[0]?.toLowerCase() === 'add' && args[1]?.toLowerCase() === 'phase')
  ) {
    const opts = parseScaffoldArgs(args);
    scaffoldPhase(doc, opts);
    return;
  }

  // 8. Prompt queries: `get prompt [for] [phase] <ID>` | `prompt <ID>`
  const promptPhraseMatch = joined.match(
    /^(?:get\s+prompt(?:\s+for)?(?:\s+phase)?|prompt(?:\s+for)?(?:\s+phase)?)\s+([^\s]+)$/i,
  );
  if (promptPhraseMatch?.[1]) {
    const target = findPhaseOrExit(promptPhraseMatch[1], phases);
    const envelope = formatPromptEnvelope(target);
    warnIfHandoffUnusable(target);
    console.log(envelope);
    tryCopyToClipboard(envelope, `Phase ${target.id} prompt`, noClip);
    return;
  }

  // 9. Brief queries: `get brief [for] [phase] <ID>` | `brief <ID>`
  const briefPhraseMatch = joined.match(
    /^(?:get\s+brief(?:\s+for)?(?:\s+phase)?|brief(?:\s+for)?(?:\s+phase)?)\s+([^\s]+)$/i,
  );
  if (briefPhraseMatch?.[1]) {
    const target = findPhaseOrExit(briefPhraseMatch[1], phases);
    const openDebtRows = openDebtForPhase(loadDebtRows(), target.id);
    const envelope = formatBriefEnvelope(target, phases, openDebtRows);
    console.log(envelope);
    return;
  }

  // 10. Copy queries: `copy [brief|prompt] [for] [phase] <ID>` | `copy <ID>`
  const copyPhraseMatch = joined.match(
    /^copy(?:\s+(brief|prompt))?(?:\s+for)?(?:\s+phase)?\s+([^\s]+)$/i,
  );
  if (copyPhraseMatch?.[2]) {
    const mode = (copyPhraseMatch[1] ?? 'brief').toLowerCase();
    const target = findPhaseOrExit(copyPhraseMatch[2], phases);
    if (mode === 'prompt') warnIfHandoffUnusable(target);
    const openDebtRows = openDebtForPhase(loadDebtRows(), target.id);
    const envelope =
      mode === 'prompt'
        ? formatPromptEnvelope(target)
        : formatBriefEnvelope(target, phases, openDebtRows);
    console.log(envelope);
    tryCopyToClipboard(
      envelope,
      `Phase ${target.id} ${mode === 'prompt' ? 'prompt' : 'brief + prompt'}`,
      noClip,
    );
    return;
  }

  // 11. Start phase: `start [phase] <ID>`
  const startMatch = joined.match(/^start(?:\s+phase)?\s+([^\s]+)$/i);
  if (startMatch?.[1]) {
    const target = findPhaseOrExit(startMatch[1], phases);
    const handoffProblem = checkHandoff(target);
    if (handoffProblem) {
      console.error(`\n✗ Refusing to start Phase ${target.id}: ${handoffProblem}`);
      process.exit(1);
    }
    applyCustomStatus(doc, target, 'IN_PROGRESS');
    return;
  }

  // 12. Done phase: `done [phase] <ID>`
  const doneMatch = joined.match(/^done(?:\s+phase)?\s+([^\s]+)$/i);
  if (doneMatch?.[1]) {
    const target = findPhaseOrExit(doneMatch[1], phases);
    applyDoneStatus(doc, target);
    return;
  }

  // 13. Status-set / Mark phase: `mark [phase] <ID> [as] <STATUS>` | `status-set <ID> <STATUS>`
  const markMatch = joined.match(
    /^(?:mark(?:\s+phase)?|status-set)\s+([^\s]+)\s+(?:as\s+)?(.+)$/i,
  );
  if (markMatch?.[1] && markMatch?.[2]) {
    const target = findPhaseOrExit(markMatch[1], phases);
    applyCustomStatus(doc, target, markMatch[2].trim());
    return;
  }

  // 14. Note / Add note: `add note [to] [phase] <ID> <text>` | `note <ID> <text>`
  const addNotePhraseMatch = joined.match(
    /^add\s+note(?:\s+to)?(?:\s+phase)?\s+([^\s]+)\s+([\s\S]+)$/i,
  );
  if (addNotePhraseMatch?.[1] && addNotePhraseMatch?.[2]) {
    const target = findPhaseOrExit(addNotePhraseMatch[1], phases);
    appendHandoffNote(target, addNotePhraseMatch[2].trim());
    return;
  }

  if (args[0]?.toLowerCase() === 'note') {
    const target = findPhaseOrExit(args[1], phases);
    const noteText = args.slice(2).join(' ').trim();
    appendHandoffNote(target, noteText);
    return;
  }

  console.error(`Unknown command "${joined}".\n\n${LADDER_HELP}`);
  process.exit(1);
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
