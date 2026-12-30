#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/mutation-precheck.mjs — Short-lived, in-memory pre-flight for mutant specs: snippet matching, TypeScript diagnostics and WGSL compilation without writing to `src/`.
 * @scope Owns `CONFIG`, `validateSpec`, `phaseIdFromSpec`, `isUnder`, `buildMutatedFileContent`, `maskWgslLiterals`, `precheckSpec`, `precheckSpecs` and the `npm run mutation:verify` entry point (supporting `1..N` positional spec files in one invocation). `scripts/mutation-runner.mjs` runs this file as a child process and reads its `--json` output and `--overlay-dir` files.
 * @anti-scope Must never write under `src/`, never run Vitest, and never stay resident: the TypeScript program lives only for the process, so `repo-tools` calls it as a child and its memory is freed on exit.
 * @invariants
 * - THE precheck SHALL build one baseline program per process (shared across all specs in `precheckSpecs`), check each mutant's target file on a program that reuses it, and escalate to every file only when the target's masked `.d.ts` output changes.
 * - WHEN `precheckSpecs` checks WGSL across multiple specs, THE precheck SHALL run one Dawn batch keyed by `${specIdx}:${mutant.id}` so shared mutant IDs across specs never collide, and SHALL reject `--overlay-dir` when more than one spec is passed.
 * - WHEN masking declarations, THE precheck SHALL replace only string initialisers of `WGSL`-named constants, so any other exported type change still escalates.
 * - WHEN a mutant's `targetTest` reads its `targetFile` from disk, THE precheck SHALL report it INVALID, because a Vite overlay cannot reach that read.
 * - WHEN `--reference` is set, THE precheck SHALL report a missing target file or a zero-match snippet as SKIPPED instead of INVALID, and SHALL still reject identical or ambiguous snippets.
 * - WHEN `validateSpec` checks a mutant, THE precheck SHALL accept optional boolean `requireFiniteKill` (default `false`) and reject non-boolean values; WHEN `CONFIG.quarantinedSnippets` is non-empty and a mutant's `originalSnippet` or `mutatedSnippet` matches one of its patterns, `validateSpec` SHALL reject it unless `CONFIG.quarantineAllowlist` names it for the phase or it sets `allowQuarantined: true`; the shipped config is empty after PHYS-3 retires every legacy heuristic.
 * @see ./mutation-runner.mjs
 * @see ./wgsl-check.ts
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 *
 * Usage:
 *   node scripts/mutation-precheck.mjs <docs/audits/ID-mutants.json...> [--reference] [--checks snippet,typescript,wgsl] [--overlay-dir <dir>] [--json]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TSX_BIN = path.join(REPO_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const WGSL_CHECK = path.join(REPO_ROOT, 'scripts', 'wgsl-check.ts');
const GPU_LOCK = '/tmp/electron-canvas-gpu.lock';
const GPU_LOCK_TIMEOUT_S = Number(process.env.GPU_LOCK_TIMEOUT ?? 600);
const WGSL_TIMEOUT_MS = 120_000 + GPU_LOCK_TIMEOUT_S * 1000;
const ALL_CHECKS = ['snippet', 'typescript', 'wgsl'];
const BASELINE_ID = '__baseline__';
const ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const WGSL_DECL = /\bWGSL_[A-Z0-9_]+\s*=\s*`/;

/** Project rules: no legacy heuristic remains quarantined after PHYS-3. */
export const CONFIG = {
  quarantinedSnippets: [],
  /** Phase id -> mutant ids that may pin a quarantined heuristic. */
  quarantineAllowlist: {},
};

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const oneLine = (s, max = 280) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count++;
    pos += needle.length;
  }
  return count;
}

/** Index-slicing replacement (no String.replace `$` patterns) that keeps the file's CRLF or LF endings. */
export function buildMutatedFileContent(rawFileContent, originalSnippet, mutatedSnippet) {
  const usesCRLF = rawFileContent.includes('\r\n');
  const normFile = rawFileContent.replace(/\r\n/g, '\n');
  const normOrig = (originalSnippet || '').replace(/\r\n/g, '\n');
  const normMut = (mutatedSnippet || '').replace(/\r\n/g, '\n');
  if (!normOrig || normOrig === normMut) return { ok: false, reason: 'identical_or_empty_snippet' };
  const occurrences = countOccurrences(normFile, normOrig);
  if (occurrences !== 1) return { ok: false, reason: `snippet_match_count_${occurrences}_expected_1` };
  const idx = normFile.indexOf(normOrig);
  const mutatedNorm = normFile.slice(0, idx) + normMut + normFile.slice(idx + normOrig.length);
  const finalContent = usesCRLF ? mutatedNorm.replace(/\n/g, '\r\n') : mutatedNorm;
  const diffHash = sha256(`${normOrig}\n--->\n${normMut}`).slice(0, 12);
  return { ok: true, finalContent, diffHash };
}

export function isUnder(file, dir) {
  const norm = path.posix.normalize(String(file ?? '').split('\\').join('/'));
  return norm.startsWith(`${dir}/`) && !norm.includes('..') && !path.isAbsolute(norm);
}

/** The phase a spec belongs to, from `<ID>-mutants.json`, or null for any other file name. */
export function phaseIdFromSpec(specPath) {
  return /^([A-Za-z0-9._-]+)-mutants\.json$/i.exec(path.basename(String(specPath)))?.[1] ?? null;
}

function quarantineErrors(mutant, at, phaseId, config) {
  if (mutant.allowQuarantined === true || config.quarantineAllowlist[phaseId]?.includes(mutant.id)) return [];
  const text = `${mutant.originalSnippet ?? ''}\n${mutant.mutatedSnippet ?? ''}`;
  return config.quarantinedSnippets
    .filter((rule) => rule.pattern.test(text))
    .map((rule) => `${at} (${mutant.id}): snippet matches quarantined rule ${rule.id}, owned by ${rule.owner}: ${rule.reason}`);
}

export function validateSpec(mutants, { phaseId = null, config = CONFIG } = {}) {
  const errors = [];
  const seen = new Set();
  for (const [i, m] of mutants.entries()) {
    const at = `mutants[${i}]`;
    if (!m || typeof m !== 'object') {
      errors.push(`${at}: not an object`);
      continue;
    }
    if (typeof m.id !== 'string' || !ID_PATTERN.test(m.id)) errors.push(`${at}: id must match ${ID_PATTERN}`);
    else if (seen.has(m.id)) errors.push(`${at}: duplicate id ${m.id}`);
    else seen.add(m.id);
    if (!isUnder(m.targetFile, 'src')) errors.push(`${at} (${m.id}): targetFile must be a repo-relative path under src/`);
    if (!isUnder(m.targetTest, 'tests')) errors.push(`${at} (${m.id}): targetTest must be a repo-relative path under tests/`);
    if (typeof m.originalSnippet !== 'string' || typeof m.mutatedSnippet !== 'string') errors.push(`${at} (${m.id}): originalSnippet and mutatedSnippet must be strings`);
    if (m.requireFiniteKill !== undefined && typeof m.requireFiniteKill !== 'boolean') {
      errors.push(`${at} (${m.id}): requireFiniteKill must be a boolean`);
    }
    errors.push(...quarantineErrors(m, at, phaseId, config));
  }
  return errors;
}

/** Blanks string initialisers of `WGSL`-named constants, whose literal type is shader text and not an API. */
export function maskWgslLiterals(dts) {
  return dts.replace(/^(\s*(?:export\s+)?declare\s+const\s+\w*WGSL\w*\s*=\s*)(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)/gm, '$1"<wgsl>"');
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the test reads the target from disk in one call, which a Vite overlay cannot intercept. */
export function testReadsTarget(testSource, targetFile) {
  const base = escapeRegExp(path.posix.basename(targetFile));
  return new RegExp(`read(?:File|FileSync)\\([^\\n]*${base}`).test(testSource);
}

function createTypeChecker(root) {
  const ts = createRequire(path.join(root, 'package.json'))('typescript');
  const config = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => {
      throw new Error(ts.flattenDiagnosticMessageText(d.messageText, ' '));
    },
  });
  const options = {
    ...config.options,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    incremental: false,
    composite: false,
    tsBuildInfoFile: undefined,
    declarationMap: false,
    sourceMap: false,
    inlineSourceMap: false,
  };
  const overlay = new Map();
  const cache = new Map();
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.readFile = (file) => overlay.get(path.resolve(file)) ?? readFile(file);
  host.getSourceFile = (file, languageVersion, ...rest) => {
    const key = path.resolve(file);
    if (overlay.has(key)) return ts.createSourceFile(file, overlay.get(key), languageVersion, true);
    if (!cache.has(key)) cache.set(key, getSourceFile(file, languageVersion, ...rest));
    return cache.get(key);
  };
  const format = (d) => `${d.file ? path.relative(root, d.file.fileName) : ''} TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
  const declarations = (program, sourceFile) => {
    let text = '';
    program.emit(sourceFile, (name, data) => {
      if (name.endsWith('.d.ts')) text = data;
    }, undefined, true);
    return maskWgslLiterals(text);
  };
  const baseline = ts.createProgram(config.fileNames, options, host);
  const baselineErrors = ts.getPreEmitDiagnostics(baseline).filter((d) => d.category === ts.DiagnosticCategory.Error).map(format);

  const check = (targetAbs, content) => {
    const sourceBefore = baseline.getSourceFile(targetAbs);
    const before = sourceBefore ? declarations(baseline, sourceBefore) : '';
    overlay.set(targetAbs, content);
    try {
      const program = ts.createProgram(config.fileNames, options, host, baseline);
      const sourceFile = program.getSourceFile(targetAbs);
      if (!sourceFile) return { errors: [], escalated: false };
      const local = [...program.getSyntacticDiagnostics(sourceFile), ...program.getSemanticDiagnostics(sourceFile)];
      if (local.length > 0) return { errors: local.map(format), escalated: false };
      if (declarations(program, sourceFile) === before) return { errors: [], escalated: false };
      return { errors: program.getSemanticDiagnostics().map(format), escalated: true };
    } finally {
      overlay.delete(targetAbs);
    }
  };
  return { baselineErrors, check };
}

function runWgslBatch(root, items) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-canvas-wgsl-'));
  try {
    const batchFile = path.join(dir, 'batch.json');
    fs.writeFileSync(batchFile, JSON.stringify(items));
    const args = [TSX_BIN, WGSL_CHECK, '--batch', batchFile, '--json'];
    const hasFlock = spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
    const [cmd, cmdArgs] = hasFlock ? ['flock', ['--timeout', String(GPU_LOCK_TIMEOUT_S), '--conflict-exit-code', '75', GPU_LOCK, process.execPath, ...args]] : [process.execPath, args];
    const res = spawnSync(cmd, cmdArgs, { cwd: root, encoding: 'utf8', timeout: WGSL_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
    if (res.status === 3) return { state: 'unavailable', results: new Map() };
    const line = String(res.stdout ?? '').split('\n').reverse().find((l) => l.trim().startsWith('{'));
    if (res.status !== 0 || !line) return { state: 'error', detail: oneLine(res.stderr || res.stdout || `exit ${res.status}`), results: new Map() };
    return { state: 'ok', results: new Map(JSON.parse(line).results.map((r) => [r.id, r])) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function firstWgslError(result) {
  const first = result.errors[0];
  return first ? `${first.module} [${first.stage}] ${first.message}` : 'unknown error';
}

/**
 * Checks `1..N` specs in memory, sharing one TypeScript `createTypeChecker` and one Dawn `runWgslBatch`
 * keyed by `${specIdx}:${mutant.id}` so shared mutant IDs across specs never collide.
 */
export function precheckSpecs(
  specInputs,
  { root = REPO_ROOT, reference = false, checks = ALL_CHECKS, overlayDir = null, runWgslBatchImpl = runWgslBatch } = {},
) {
  if (overlayDir && specInputs.length > 1) {
    throw new Error('--overlay-dir cannot be combined with multiple specs.');
  }
  const startedAt = performance.now();
  const timing = { typescriptMs: 0, wgslMs: 0, totalMs: 0 };
  const baseline = { typescriptErrors: [], wgsl: 'skipped', wgslDetail: null };
  const fail = (entry, reason, excerpt = null) => Object.assign(entry.result, { status: 'INVALID', reason, excerpt });

  const perSpecEntries = [];
  const live = [];
  for (let specIdx = 0; specIdx < specInputs.length; specIdx++) {
    const specInput = specInputs[specIdx];
    const mutants = Array.isArray(specInput) ? specInput : specInput.mutants;
    const specPath = Array.isArray(specInput) ? null : (specInput.specPath ?? null);
    const entries = mutants.map((mutant) => ({
      mutant,
      result: { id: mutant.id, status: 'OK', reason: null, excerpt: null, escalated: false, diffHash: null, overlayFile: null },
    }));
    perSpecEntries.push({ specPath, entries });
    for (const entry of entries) {
      const { targetFile, targetTest, originalSnippet, mutatedSnippet } = entry.mutant;
      const targetAbs = path.resolve(root, targetFile);
      if (!fs.existsSync(targetAbs)) {
        if (reference) Object.assign(entry.result, { status: 'SKIPPED', reason: 'missing_target_file' });
        else fail(entry, 'missing_target_file');
        continue;
      }
      const patch = buildMutatedFileContent(fs.readFileSync(targetAbs, 'utf8'), originalSnippet, mutatedSnippet);
      if (!patch.ok) {
        if (reference && patch.reason === 'snippet_match_count_0_expected_1') Object.assign(entry.result, { status: 'SKIPPED', reason: patch.reason });
        else fail(entry, patch.reason);
        continue;
      }
      const testAbs = path.resolve(root, targetTest);
      if (fs.existsSync(testAbs) && testReadsTarget(fs.readFileSync(testAbs, 'utf8'), targetFile)) {
        fail(entry, 'target_test_reads_source');
        continue;
      }
      entry.result.diffHash = patch.diffHash;
      live.push({ specIdx, batchKey: `${specIdx}:${entry.mutant.id}`, entry, targetAbs, content: patch.finalContent });
    }
  }

  if (checks.includes('typescript') && live.length > 0) {
    const t0 = performance.now();
    const checker = createTypeChecker(root);
    baseline.typescriptErrors = checker.baselineErrors;
    if (baseline.typescriptErrors.length === 0) {
      for (const item of live) {
        if (!/\.tsx?$/.test(item.entry.mutant.targetFile)) continue;
        const { errors, escalated } = checker.check(item.targetAbs, item.content);
        item.entry.result.escalated = escalated;
        if (errors.length > 0) fail(item.entry, 'tsc_compile_error', oneLine(errors[0], 300));
      }
    }
    timing.typescriptMs = Math.round(performance.now() - t0);
  }

  const wgslItems = live.filter((item) => item.entry.result.status === 'OK' && WGSL_DECL.test(item.content));
  if (checks.includes('wgsl') && wgslItems.length > 0) {
    const t0 = performance.now();
    const batch = runWgslBatchImpl(root, [
      { id: BASELINE_ID },
      ...wgslItems.map((item) => ({ id: item.batchKey, file: item.entry.mutant.targetFile, source: item.content })),
    ]);
    baseline.wgsl = batch.state;
    baseline.wgslDetail = batch.detail ?? null;
    const base = batch.results.get(BASELINE_ID);
    if (base && !base.ok) Object.assign(baseline, { wgsl: 'invalid', wgslDetail: firstWgslError(base) });
    else {
      for (const item of wgslItems) {
        const result = batch.results.get(item.batchKey);
        if (result && !result.ok) fail(item.entry, 'wgsl_invalid', oneLine(firstWgslError(result), 300));
      }
    }
    timing.wgslMs = Math.round(performance.now() - t0);
  }

  if (overlayDir) {
    for (const item of live) {
      if (item.entry.result.status !== 'OK') continue;
      const file = path.join(overlayDir, item.entry.mutant.id, item.entry.mutant.targetFile);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, item.content, 'utf8');
      item.entry.result.overlayFile = file;
    }
  }
  timing.totalMs = Math.round(performance.now() - startedAt);
  const baselineOk = baseline.typescriptErrors.length === 0 && !['invalid', 'error'].includes(baseline.wgsl);
  const specs = perSpecEntries.map(({ specPath, entries }) => {
    const results = entries.map((e) => e.result);
    return {
      ...(specPath !== null ? { specPath } : {}),
      ok: baselineOk && results.every((r) => r.status !== 'INVALID'),
      mutants: results,
    };
  });
  const ok = baselineOk && specs.every((s) => s.ok);
  return { ok, specs, baseline, timing };
}

/**
 * Checks every mutant in memory. Returns per-mutant verdicts in spec order, plus baseline health so the runner
 * can abort on a broken tree. `overlayDir`, when set, receives each surviving mutant's file at `<dir>/<id>/<targetFile>`.
 */
export function precheckSpec(mutants, options = {}) {
  const report = precheckSpecs([{ mutants }], options);
  return {
    ok: report.ok,
    baseline: report.baseline,
    mutants: report.specs[0]?.mutants ?? [],
    timing: report.timing,
  };
}

function usage(code) {
  console.error('Usage: node scripts/mutation-precheck.mjs <docs/audits/ID-mutants.json...> [--reference] [--checks snippet,typescript,wgsl] [--overlay-dir <dir>] [--json]');
  process.exit(code);
}

function main(argv) {
  const specPaths = [];
  let reference = false;
  let json = false;
  let overlayDir = null;
  let checks = ALL_CHECKS;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--reference') reference = true;
    else if (arg === '--json') json = true;
    else if (arg === '--overlay-dir' && argv[i + 1]) overlayDir = argv[++i];
    else if (arg === '--checks' && argv[i + 1]) checks = argv[++i].split(',');
    else if (arg === '--help' || arg === '-h') usage(0);
    else if (!arg.startsWith('--')) specPaths.push(arg);
    else usage(2);
  }
  if (specPaths.length === 0 || checks.some((c) => !ALL_CHECKS.includes(c))) usage(2);
  if (overlayDir && specPaths.length > 1) {
    console.error('[mutation:verify] --overlay-dir is only supported for a single spec.');
    process.exit(2);
  }
  const specInputs = [];
  for (const specPath of specPaths) {
    const specAbs = path.resolve(REPO_ROOT, specPath);
    if (!fs.existsSync(specAbs)) {
      console.error(`[mutation:verify] Spec not found: ${specPath}`);
      process.exit(2);
    }
    const raw = JSON.parse(fs.readFileSync(specAbs, 'utf8'));
    const mutants = Array.isArray(raw) ? raw : raw.mutants;
    const specErrors = Array.isArray(mutants) && mutants.length > 0 ? validateSpec(mutants, { phaseId: phaseIdFromSpec(specPath) }) : ['spec must contain a non-empty array of mutants'];
    if (specErrors.length > 0) {
      console.error(`[mutation:verify] Invalid spec (${specPath}):\n  - ${specErrors.join('\n  - ')}`);
      process.exit(1);
    }
    specInputs.push({ specPath, mutants });
  }
  const multi = precheckSpecs(specInputs, { reference, checks, overlayDir });
  if (json) {
    if (specPaths.length === 1) {
      const single = { ok: multi.ok, baseline: multi.baseline, mutants: multi.specs[0].mutants, timing: multi.timing };
      process.stdout.write(`${JSON.stringify(single)}\n`);
    } else {
      process.stdout.write(`${JSON.stringify(multi)}\n`);
    }
  } else {
    for (const s of multi.specs) {
      if (specPaths.length > 1) console.log(`=== ${s.specPath} ===`);
      for (const m of s.mutants) console.log(`[${m.status}] ${m.id}${m.reason ? ` (${m.reason})` : ''}${m.escalated ? ' [escalated]' : ''}${m.excerpt ? `: ${m.excerpt}` : ''}`);
    }
    for (const e of multi.baseline.typescriptErrors.slice(0, 5)) console.error(`[baseline] ${e}`);
    if (multi.baseline.wgslDetail) console.error(`[baseline] wgsl ${multi.baseline.wgsl}: ${multi.baseline.wgslDetail}`);
    console.log(`[mutation:verify] ${multi.ok ? 'OK' : 'FAILED'} in ${multi.timing.totalMs} ms (typescript ${multi.timing.typescriptMs} ms, wgsl ${multi.timing.wgslMs} ms, wgsl baseline ${multi.baseline.wgsl})`);
  }
  process.exit(multi.ok ? 0 : 1);
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main(process.argv.slice(2));
