#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/check-cla.mjs — Fork-safe pull-request CLA gate for the FSFE FLA-2.0 contributor agreement.
 * @scope Owns `DEFAULT_ALLOWLIST`, `PROTECTED_PATHS`, `parseSignaturesTable`, `verifyClaCheck`, `runCli`, and CLI flag parsing (`--author`, `--base`, `--head`, `--allowlist`, `--cla`, `--signatures`).
 * @anti-scope Must never modify `CLA.md`, `CLA-SIGNATURES.md`, or git state; must never trust a pull request's own copy of this checker because CI runs the base-branch copy extracted with `git show`.
 * @invariants
 * - THE checker SHALL compute `git merge-base <base> <head>` so advancing `main` never breaks open pull requests.
 * - WHEN an author matches the case-insensitive allowlist (`Mepherotus`, `dependabot[bot]`, `github-actions[bot]`), THE checker SHALL allow the pull request immediately.
 * - WHEN a non-allowlisted pull request touches `CLA.md`, `scripts/check-cla.mjs`, or `.github/workflows/ci.yml`, or modifies or deletes any pre-existing row in `CLA-SIGNATURES.md`, THE checker SHALL fail closed.
 * - WHEN a non-allowlisted author has no valid `| <handle> | FLA-2.0 | YYYY-MM-DD |` row in `CLA-SIGNATURES.md`, THE checker SHALL fail closed with a non-zero exit code.
 * @see ../CLA.md
 * @see ../CLA-SIGNATURES.md
 */

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ALLOWLIST = Object.freeze(['Mepherotus', 'dependabot[bot]', 'github-actions[bot]']);
export const PROTECTED_PATHS = Object.freeze(['CLA.md', 'scripts/check-cla.mjs', '.github/workflows/ci.yml']);

function normalizeHandle(value) {
  return String(value ?? '').trim().replace(/^@/, '').toLowerCase();
}

function allowlistArray(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean);
  return [...DEFAULT_ALLOWLIST];
}

function isValidIsoDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Parses the Markdown signature table into validated rows. Header/separator rows are recognized;
 * malformed table rows become `errors` so callers can fail closed.
 */
export function parseSignaturesTable(source) {
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
  const rows = [];
  const errors = [];
  let headerOk = false;
  let separatorOk = false;
  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index];
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith('|')) continue;
    if (!trimmed.endsWith('|')) {
      errors.push(`Malformed signature table row at line ${index + 1}`);
      continue;
    }
    const cells = trimmed.slice(1, -1).split('|').map((cell) => cell.trim());
    if (cells.length !== 3) {
      errors.push(`Malformed signature table row at line ${index + 1}`);
      continue;
    }
    if (cells[0] === 'GitHub Handle' && cells[1] === 'Agreement' && cells[2] === 'Date (YYYY-MM-DD)') {
      headerOk = true;
      continue;
    }
    if (cells.every((cell) => /^:?-{3,}:?$/.test(cell))) {
      separatorOk = true;
      continue;
    }
    const [handleCell, agreement, date] = cells;
    if (!/^@?[A-Za-z0-9](?:[A-Za-z0-9-]*)(?:\[bot\])?$/.test(handleCell) || handleCell.length > 44) {
      errors.push(`Invalid GitHub handle at line ${index + 1}`);
      continue;
    }
    if (agreement !== 'FLA-2.0') {
      errors.push(`Invalid agreement at line ${index + 1}: ${agreement}`);
      continue;
    }
    if (!isValidIsoDate(date)) {
      errors.push(`Invalid date at line ${index + 1}: ${date}`);
      continue;
    }
    rows.push({
      handle: handleCell,
      normalizedHandle: normalizeHandle(handleCell),
      agreement,
      date,
      line: index + 1,
      raw: rawLine.replace(/\r$/, ''),
    });
  }
  if (!headerOk) errors.push('Missing signature table header');
  if (!separatorOk) errors.push('Missing signature table separator');
  return { rows, errors, headerOk, separatorOk };
}

function defaultGit(args, cwd) {
  const res = spawnSync('git', ['--no-optional-locks', ...args], { cwd, encoding: 'utf8' });
  return {
    status: res.status ?? 1,
    stdout: String(res.stdout ?? ''),
    stderr: String(res.stderr ?? ''),
  };
}

function readGitFile(run, ref, filePath) {
  const cat = run(['cat-file', '-e', `${ref}:${filePath}`]);
  if (cat.status !== 0) return { exists: false, content: '', error: null };
  const show = run(['show', `${ref}:${filePath}`]);
  if (show.status !== 0) {
    return { exists: false, content: '', error: `git show failed for ${ref}:${filePath}: ${show.stderr.trim()}` };
  }
  return { exists: true, content: show.stdout, error: null };
}

/**
 * Verifies whether a pull request author is covered by the FSFE FLA-2.0 signatures table
 * using merge-base comparisons and fail-closed protection of CLA and gate files.
 */
export function verifyClaCheck(options = {}) {
  const authorRaw = String(options.author ?? '').trim();
  const base = String(options.base ?? '').trim();
  const head = String(options.head ?? '').trim();
  const cwd = options.cwd ?? process.cwd();
  const claPath = String(options.claPath ?? 'CLA.md');
  const signaturesPath = String(options.signaturesPath ?? 'CLA-SIGNATURES.md');
  const errors = [];
  if (!normalizeHandle(authorRaw)) errors.push('Missing --author');
  if (!base) errors.push('Missing --base');
  if (!head) errors.push('Missing --head');
  if (errors.length > 0) {
    return { ok: false, allowed: false, mergeBase: null, author: authorRaw, errors };
  }

  const normalizedAuthor = normalizeHandle(authorRaw);
  const allowlist = new Set(allowlistArray(options.allowlist).map(normalizeHandle));
  if (allowlist.has(normalizedAuthor)) {
    return { ok: true, allowed: true, mergeBase: null, author: authorRaw, errors: [] };
  }

  const run = (args) => {
    const result = options.git ? options.git(args, cwd) : defaultGit(args, cwd);
    return {
      status: result?.status ?? 1,
      stdout: String(result?.stdout ?? ''),
      stderr: String(result?.stderr ?? ''),
    };
  };

  const mergeBaseResult = run(['merge-base', base, head]);
  if (mergeBaseResult.status !== 0 || !mergeBaseResult.stdout.trim()) {
    return {
      ok: false,
      allowed: false,
      mergeBase: null,
      author: authorRaw,
      errors: [`git merge-base failed: ${mergeBaseResult.stderr.trim() || 'no merge base'}`],
    };
  }
  const mergeBase = mergeBaseResult.stdout.trim().split(/\r?\n/)[0].trim();

  const diff = run(['diff', '--name-only', `${mergeBase}..${head}`]);
  if (diff.status !== 0) {
    return {
      ok: false,
      allowed: false,
      mergeBase,
      author: authorRaw,
      errors: [`git diff failed: ${diff.stderr.trim() || 'non-zero exit'}`],
    };
  }
  const protectedPaths = new Set([...PROTECTED_PATHS, claPath]);
  const touched = diff.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const file of touched) {
    if (protectedPaths.has(file)) {
      errors.push(`Non-allowlisted pull request modifies protected file: ${file}`);
    }
  }

  const baseFile = readGitFile(run, mergeBase, signaturesPath);
  if (baseFile.error) errors.push(baseFile.error);
  const baseTable = baseFile.exists ? parseSignaturesTable(baseFile.content) : { rows: [], errors: [] };
  for (const error of baseTable.errors) errors.push(`Base ${signaturesPath}: ${error}`);

  const headFile = readGitFile(run, head, signaturesPath);
  if (headFile.error) errors.push(headFile.error);
  else if (!headFile.exists) errors.push(`Missing ${signaturesPath} at ${head}`);
  const headTable = headFile.exists ? parseSignaturesTable(headFile.content) : { rows: [], errors: [] };
  for (const error of headTable.errors) errors.push(`Head ${signaturesPath}: ${error}`);

  const countRows = (rows) => {
    const counts = new Map();
    for (const row of rows) counts.set(row.raw, (counts.get(row.raw) ?? 0) + 1);
    return counts;
  };
  const baseCounts = countRows(baseTable.rows);
  const headCounts = countRows(headTable.rows);
  for (const [raw, count] of baseCounts) {
    if ((headCounts.get(raw) ?? 0) < count) {
      errors.push(`Pre-existing CLA signature row modified or removed: ${raw}`);
    }
  }

  const signed = headTable.rows.some(
    (row) => row.normalizedHandle === normalizedAuthor && row.agreement === 'FLA-2.0',
  );
  if (!signed) {
    errors.push(`Author ${authorRaw} has no valid FLA-2.0 signature row in ${signaturesPath}`);
  }

  return { ok: errors.length === 0, allowed: false, mergeBase, author: authorRaw, errors };
}

function parseCliArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index++) {
    const arg = String(argv[index]);
    let name = arg;
    let value;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq !== -1) {
      name = arg.slice(0, eq);
      value = arg.slice(eq + 1);
    }
    if (!['--author', '--base', '--head', '--allowlist', '--cla', '--signatures'].includes(name)) {
      throw new Error(`Unknown argument: ${arg}`);
    }
    if (value === undefined) {
      value = argv[index + 1];
      if (value === undefined || String(value).startsWith('--')) {
        throw new Error(`Missing value for ${name}`);
      }
      index++;
    }
    parsed[name.slice(2)] = String(value);
  }
  return parsed;
}

/**
 * CLI entry point: prints the result and exits 0 only when the author is allowlisted or validly signed.
 */
export function runCli(argv = process.argv.slice(2), options = {}) {
  const stdout = options.stdout ?? ((line) => console.log(line));
  const stderr = options.stderr ?? ((line) => console.error(line));
  try {
    const parsed = parseCliArgs(argv);
    if (!parsed.author || !parsed.base || !parsed.head) {
      stderr('Usage: scripts/check-cla.mjs --author <handle> --base <sha> --head <sha> [--allowlist <csv>] [--cla <path>] [--signatures <path>]');
      return 1;
    }
    const result = verifyClaCheck({
      author: parsed.author,
      base: parsed.base,
      head: parsed.head,
      cwd: options.cwd,
      allowlist: parsed.allowlist !== undefined ? parsed.allowlist : options.allowlist,
      claPath: parsed.cla !== undefined ? parsed.cla : options.claPath,
      signaturesPath: parsed.signatures !== undefined ? parsed.signatures : options.signaturesPath,
      git: options.git,
    });
    if (result.ok) {
      stdout(`CLA check passed for ${result.author}${result.allowed ? ' (allowlisted)' : ''}`);
      return 0;
    }
    for (const error of result.errors) stderr(`[check-cla] ${error}`);
    return 1;
  } catch (err) {
    stderr(`[check-cla] ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  process.exitCode = runCli(process.argv.slice(2));
}
