#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/mutation-runner.mjs — Zero-dependency 3-state semantic mutation runner (INVALID | SURVIVED | KILLED) for the Elephant-Ladder verification workflow.
 * @scope Owns the run-level `.mutation-lock.json` lifecycle, crash and signal recovery (`--recover`, including version 2 `.mutation-backup/` state), Vitest config routing (`vitest.config.ts` vs `vitest.gpu.config.ts`), the unmutated control run, the generated Vitest wrapper config whose Vite `load` hook serves mutant bytes, bounded Node and Dawn pools, mutant classification, and the `docs/audits/<PHASE_ID>-mutation-report.json` receipt that the ladder `done` gate reads. Snippet, TypeScript and WGSL checks run in `scripts/mutation-precheck.mjs`.
 * @anti-scope Must never write under `src/` during a run, never edit `vitest.config.ts` or `vitest.gpu.config.ts`, never run while `src/` is dirty, never delete or overwrite a lock held by a live runner, never run `git checkout` on more than the single recorded target file, and never run the Node and Dawn pools at the same time.
 * @invariants
 * - WHILE a mutation run is active, THE runner SHALL keep `.mutation-lock.json` on disk continuously from before the pre-check until after the last mutant.
 * - WHEN a mutant runs, THE runner SHALL serve its bytes through a Vite `load` hook on the unchanged module id, so relative imports and module identity stay correct and `src/` is never written.
 * - IF a mutant's Vitest run reaches a verdict and the `load` hook never served its bytes, THEN THE runner SHALL classify it INVALID with reason `overlay_not_loaded`.
 * - WHILE the Dawn pool or a Dawn control runs, THE runner SHALL hold one exclusive `/tmp/electron-canvas-gpu.lock` flock around all of them (or reuse it when `ELECTRON_CANVAS_GPU_LOCK_HELD=1`) and export `ELECTRON_CANVAS_GPU_LOCK_HELD=1` to child processes; the lock SHALL release if the runner dies.
 * - THE runner SHALL write results in spec order regardless of finish order.
 * - WHEN started, or invoked with `--recover`, while `.mutation-lock.json` exists, THE runner SHALL restore every file a version 2 run backed up and remove the lock and backups, unless the lock names a live process, in which case it SHALL refuse with exit code 2.
 * - WHEN a child process times out or the runner receives SIGINT/SIGTERM, THE runner SHALL kill every child's entire process group.
 * - THE runner SHALL abort a stage before running any mutant if a target test fails, or is not collected by either Vitest config, on the unmutated tree.
 * - THE runner SHALL classify a mutant INVALID when the pre-check rejects it, the run times out, a WebGPU validation or compilation error appears that the control run did not show, or the failure is not an assertion; KILLED only when a test assertion fails (recording `killKind: 'finite_assertion' | 'nonfinite_assertion'` across all assertion-matching failure messages, setting `'finite_assertion'` whenever any matched message is finite, and reclassifying as `INVALID` with `reason: 'nonfinite_collateral_kill'` when `mutant.requireFiniteKill === true` and `killKind === 'nonfinite_assertion'`); SURVIVED when every test passes.
 * - THE runner SHALL record optional non-blocking `changedHunkMutantCoverage` (`{ baseRef, changedHunks, coveredHunks, fraction } | null`) under unchanged `schemaVersion: 2` in `*-mutation-report.json`.
 * - THE runner SHALL write `srcTreeClean` from a post-flight `git status --porcelain -- src/` and bind the report to the spec with `mutantsSha256`.
 * - THE runner SHALL record in each stage's `typecheckRan` whether the TypeScript pre-check ran, so `scripts/ladder.ts` never treats a `--skip-typecheck` report as proof that the tree compiles.
 * - WHEN a control run starts, THE runner SHALL use `resolveControlTimeoutMs(rawJson, opts)` (`--control-timeout` / per-spec `controlTimeoutMs` / `600_000` default, floored by `--timeout`) while mutant timeouts stay `resolveMutantTimeoutMs(opts, durationMs, pool)` with the `30_000` `--timeout` floor, and invalid timeout options SHALL log `[FATAL]` and exit `1`.
 * - THE runner SHALL infer the phase from the spec's file name and pass it to `validateSpec`, so a phase's quarantine allowlist applies here as it does in the pre-check.
 * - WHEN routing target tests to Vitest configs, THE runner SHALL cache `vitest list --filesOnly --config <cfg>` once per config (`vitest.config.ts`, `vitest.gpu.config.ts`) and resolve each target test against the cached file lists.
 * - THE runner SHALL scrub `REPO_ROOT`, `file://` repository URLs, and `/home/<user>` host prefixes from `failingAssertion` and `excerpt` strings before truncating them into the report.
 * @see ./mutation-precheck.mjs
 * @see ./wgsl-check.ts
 * @see ./ladder.ts
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 *
 * Usage:
 *   node scripts/mutation-runner.mjs docs/audits/<PHASE_ID>-mutants.json --stage baseline|hardened [--timeout 30000] [--control-timeout 600000] [--skip-typecheck] [--node-pool 4] [--dawn-pool 2]
 *   node scripts/mutation-runner.mjs --recover
 *
 * Spec: an array (or `{ "mutants": [...] }`) of
 *   { "id", "targetFile": "src/...", "targetTest": "tests/...", "archetype"?, "originalSnippet", "mutatedSnippet" }
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildMutatedFileContent, isUnder, phaseIdFromSpec, validateSpec } from './mutation-precheck.mjs';

const RUNNER_VERSION = 3;
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCK_FILE = path.join(REPO_ROOT, '.mutation-lock.json');
const BACKUP_DIR = path.join(REPO_ROOT, '.mutation-backup');
const MANIFEST_FILE = path.join(BACKUP_DIR, 'manifest.json');
const GPU_LOCK = '/tmp/electron-canvas-gpu.lock';
const GPU_LOCK_TIMEOUT_S = Number(process.env.GPU_LOCK_TIMEOUT ?? 600);
const NODE_CONFIG = 'vitest.config.ts';
const GPU_CONFIG = 'vitest.gpu.config.ts';
const VITEST_BIN = path.join(REPO_ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const VITE_ENTRY = path.join(REPO_ROOT, 'node_modules', 'vite', 'dist', 'node', 'index.js');
const PRECHECK = path.join(REPO_ROOT, 'scripts', 'mutation-precheck.mjs');
const DEFAULT_NODE_POOL = 4;
const DEFAULT_DAWN_POOL = 2;
const DEFAULT_CONTROL_TIMEOUT_MS = 600_000;
let hasFlock = null;
let runTmpDir = null;

/** Per-run scratch directory in os.tmpdir(), created on first use so importing this module has no side effects. */
function runTmp() {
  runTmpDir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'electron-canvas-mutation-'));
  return runTmpDir;
}

function removeRunTmp() {
  if (runTmpDir) fs.rmSync(runTmpDir, { recursive: true, force: true });
  runTmpDir = null;
}
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const rel = (p) => path.relative(REPO_ROOT, p).split(path.sep).join('/');
const REPO_ROOT_POSIX = REPO_ROOT.split(path.sep).join('/');
const REPO_FILE_URL_PREFIX = `${pathToFileURL(REPO_ROOT).href}/`;
const HOME_DIR_POSIX = os.homedir().split(path.sep).join('/');
const sanitizePaths = (s) =>
  String(s ?? '')
    .split(REPO_FILE_URL_PREFIX).join('file://')
    .split(`${REPO_ROOT_POSIX}/`).join('')
    .split(`${REPO_ROOT}${path.sep}`).join('')
    .split(REPO_ROOT_POSIX).join('.')
    .split(HOME_DIR_POSIX).join('~')
    .replace(/\/home\/[^/\s"|)]+/g, '~');
const oneLine = (s, max = 280) => sanitizePaths(s).replace(/\s+/g, ' ').trim().slice(0, max);

// ---------------------------------------------------------------------------
// 1. Run-level lock, backups and recovery
// ---------------------------------------------------------------------------

function writeJsonAtomic(file, data) {
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

let lockState = null;

function updateLock(fields) {
  lockState = { ...lockState, ...fields, updatedAt: new Date().toISOString() };
  writeJsonAtomic(LOCK_FILE, lockState);
}

function readManifest() {
  return readJson(MANIFEST_FILE) ?? { files: {} };
}

function cleanupLockAndBackup() {
  fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
  fs.rmSync(LOCK_FILE, { force: true });
}

/**
 * Restores every backed-up file and removes the lock and backups.
 * Returns { healed, live, pid, restored, problems }.
 */
function recover({ ownPid = null } = {}) {
  const hasLock = fs.existsSync(LOCK_FILE);
  if (!hasLock && !fs.existsSync(BACKUP_DIR)) return { healed: false, live: false, restored: [], problems: [] };
  const lock = hasLock ? readJson(LOCK_FILE) : null;
  if (lock?.pid && lock.pid !== ownPid && isAlive(lock.pid)) {
    return { healed: false, live: true, pid: lock.pid, restored: [], problems: [] };
  }
  const restored = [];
  const problems = [];
  const manifest = readManifest();
  for (const [targetFile, entry] of Object.entries(manifest.files)) {
    const targetAbs = path.resolve(REPO_ROOT, targetFile);
    try {
      const bytes = fs.readFileSync(entry.backup);
      if (!fs.existsSync(targetAbs) || sha256(fs.readFileSync(targetAbs)) !== entry.sha256) {
        fs.writeFileSync(targetAbs, bytes);
        restored.push(targetFile);
      }
      if (sha256(fs.readFileSync(targetAbs)) !== entry.sha256) problems.push(`${targetFile}: sha256 mismatch after restore`);
    } catch (err) {
      problems.push(`${targetFile}: ${err.message}`);
    }
  }
  // The lock names the file being mutated; if its backup never reached the manifest, src/ was clean at
  // pre-flight, so HEAD holds the original bytes. Restore only that one file.
  const lockTarget = lock?.targetFile;
  if (lockTarget && !manifest.files[lockTarget] && lockTarget.startsWith('src/')) {
    const res = spawnSync('git', ['checkout', '--', lockTarget], { cwd: REPO_ROOT, encoding: 'utf8' });
    if (res.status === 0) restored.push(`${lockTarget} (git checkout)`);
    else problems.push(`${lockTarget}: git checkout failed: ${oneLine(res.stderr)}`);
  }
  if (hasLock && !lock) console.warn('[RECOVER] .mutation-lock.json was unreadable; restored from .mutation-backup/manifest.json only.');
  if (problems.length === 0) cleanupLockAndBackup();
  return { healed: true, live: false, restored, problems };
}

function reportRecovery(res, label) {
  for (const f of res.restored) console.warn(`[${label}] Restored ${f}.`);
  for (const p of res.problems) console.error(`[${label}] ${p}`);
  if (res.problems.length > 0) console.error(`[${label}] Lock and backups kept for manual inspection: ${rel(LOCK_FILE)}, ${rel(BACKUP_DIR)}/`);
}

// ---------------------------------------------------------------------------
// 2. Child processes in their own process group
// ---------------------------------------------------------------------------

const activeChildren = new Set();

function killGroup(child, signal) {
  if (!child?.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {}
  }
}

function run(cmd, args, { timeoutMs = 0, env = {} } = {}) {
  return new Promise((resolve) => {
    const startMs = Date.now();
    const child = spawn(cmd, args, {
      cwd: REPO_ROOT,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1', ...env },
    });
    activeChildren.add(child);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let killTimer = null;
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            killGroup(child, 'SIGTERM');
            killTimer = setTimeout(() => killGroup(child, 'SIGKILL'), 3000);
          }, timeoutMs)
        : null;
    const finish = (code, signal, error) => {
      if (timer) clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      // Reap anything the child left behind in its group (vitest forks, Dawn, browsers).
      killGroup(child, 'SIGKILL');
      activeChildren.delete(child);
      resolve({ code, signal, timedOut, error, stdout, stderr, durationMs: Date.now() - startMs });
    };
    child.on('error', (err) => finish(null, null, err));
    child.on('close', (code, signal) => finish(code, signal, null));
  });
}

/**
 * Holds the GPU flock until `release()`. The holder reads stdin until EOF, so the lock also frees if this process dies.
 * Resolves `{ ok: false }` when the lock times out.
 */
function acquireGpuLock() {
  if (process.env.ELECTRON_CANVAS_GPU_LOCK_HELD === '1') {
    return Promise.resolve({ ok: true, release: async () => {} });
  }
  hasFlock ??= spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
  if (!hasFlock) return Promise.resolve({ ok: true, release: async () => {} });
  return new Promise((resolve) => {
    const child = spawn('flock', ['--timeout', String(GPU_LOCK_TIMEOUT_S), '--conflict-exit-code', '75', GPU_LOCK, 'sh', '-c', 'echo locked; cat >/dev/null'], {
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    activeChildren.add(child);
    const closed = new Promise((done) => child.on('close', done));
    closed.then(() => {
      activeChildren.delete(child);
      resolve({ ok: false, release: async () => {} });
    });
    child.stdout.once('data', () => {
      resolve({
        ok: true,
        release: async () => {
          child.stdin.end();
          await closed;
        },
      });
    });
  });
}

function registerSignalHandlers() {
  const fatal = (label, code, err) => {
    if (err) console.error(`\n[MUTATION-RUNNER] ${label}:`, err);
    else console.error(`\n[MUTATION-RUNNER] Caught ${label}. Killing child process group and restoring the working tree...`);
    for (const child of activeChildren) killGroup(child, 'SIGKILL');
    reportRecovery(recover({ ownPid: process.pid }), 'RECOVER');
    removeRunTmp();
    process.exit(code);
  };
  process.on('SIGINT', () => fatal('SIGINT', 130));
  process.on('SIGTERM', () => fatal('SIGTERM', 143));
  process.on('SIGHUP', () => fatal('SIGHUP', 129));
  process.on('uncaughtException', (err) => fatal('Uncaught exception', 1, err));
  process.on('unhandledRejection', (err) => fatal('Unhandled rejection', 1, err));
}

// ---------------------------------------------------------------------------
// 3. Git hygiene
// ---------------------------------------------------------------------------

function srcStatus() {
  const res = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain', '--', 'src/'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`git status failed: ${res.stderr}`);
  return (res.stdout || '').trim();
}

function gitHead() {
  const res = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' });
  return res.status === 0 ? res.stdout.trim() : null;
}

// ---------------------------------------------------------------------------
// 4. Pre-check, Vitest routing, overlay config and classification
// ---------------------------------------------------------------------------

// WebGPU validation / compilation failures: the mutant broke the shader or its bindings (INVALID).
const WEBGPU_ERROR_PATTERNS = [
  /GPUValidationError/i,
  /GPUPipelineError/i,
  /GPUOutOfMemoryError/i,
  /getCompilationInfo/i,
  /uncaptured ?error/i,
  /device\.lost/i,
  /ShaderModule.*error/i,
  /WGSL.*error|error.*WGSL/i,
  /\bTint\b.*error/i,
];

// Module-level breakage (import / transform failures) is never a test verdict.
const LOAD_ERROR_PATTERNS = [/SyntaxError:/, /Transform failed with \d+ error/i, /Failed to resolve import/i, /Cannot find module/i];

const ASSERTION_PATTERNS = [/AssertionError/, /expected .+ to (?:be|equal|match|strictly|satisfy|have|close|throw|contain|deep)/i, /Expected:\s*.+\n\s*Received:/i];

const NONFINITE_ASSERTION_PATTERN =
  /(?:\bexpected\s+(?:NaN|[+-]?Infinity)\b|\bReceived:\s*(?:NaN|[+-]?Infinity)\b)/i;

const TEST_TIMEOUT_PATTERN = /Test timed out in \d+ms|Hook timed out in \d+ms/i;

/** Runs the pre-check in its own process, so its TypeScript program is gone before any Vitest pool starts. */
async function runPrecheck(specPath, overlayDir, skipTypecheck) {
  const checks = skipTypecheck ? 'snippet,wgsl' : 'snippet,typescript,wgsl';
  const res = await run(process.execPath, [PRECHECK, specPath, '--json', '--overlay-dir', overlayDir, '--checks', checks], { timeoutMs: 300_000 + GPU_LOCK_TIMEOUT_S * 1000 });
  const line = res.stdout.split('\n').reverse().find((l) => l.trim().startsWith('{'));
  if (!line) throw new Error(`pre-check produced no report (exit ${res.code}${res.timedOut ? ', timed out' : ''}): ${oneLine(res.stderr)}`);
  return JSON.parse(line);
}

/** Generates the wrapper Vitest config. It imports the real config unchanged and adds only the overlay `load` hook. */
function writeVitestWrapper(config) {
  const file = path.join(runTmp(), `overlay-${config.replace(/[^a-z0-9]+/gi, '-')}.config.mjs`);
  fs.writeFileSync(
    file,
    `import base from ${JSON.stringify(path.join(REPO_ROOT, config))};
import fs from 'node:fs';
const { mergeConfig } = await import(${JSON.stringify(pathToFileURL(VITE_ENTRY).href)});
const overlay = {
  name: 'electron-canvas-mutant-overlay',
  enforce: 'pre',
  load(id) {
    const target = process.env.EC_MUTANT_TARGET;
    if (!target || id.split('?')[0] !== target) return null;
    fs.writeFileSync(process.env.EC_MUTANT_MARKER, '1');
    return fs.readFileSync(process.env.EC_MUTANT_OVERLAY, 'utf8');
  },
};
export default mergeConfig(base, { root: ${JSON.stringify(REPO_ROOT)}, plugins: [overlay] });
`,
    'utf8',
  );
  return file;
}

const vitestWrappers = new Map();

function vitestWrapper(config) {
  if (!vitestWrappers.has(config)) vitestWrappers.set(config, writeVitestWrapper(config));
  return vitestWrappers.get(config);
}

/** Runs `worker` over `items`, at most `size` at a time. */
async function runPool(items, size, worker) {
  let next = 0;
  const lane = async () => {
    while (next < items.length) await worker(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane));
}

async function listVitestConfigFiles(config) {
  const res = await run(process.execPath, [VITEST_BIN, 'list', '--filesOnly', '--config', config], { timeoutMs: 120_000 });
  return res.code === 0 ? res.stdout.split('\n').map((l) => l.trim()).filter(Boolean) : [];
}

/** Builds a `resolveVitestConfig` that caches `vitest list --filesOnly` once per config. */
export function createVitestConfigResolver(listFiles) {
  const cache = new Map();
  return async function resolve(targetTest) {
    for (const config of [NODE_CONFIG, GPU_CONFIG]) {
      if (!cache.has(config)) cache.set(config, await listFiles(config));
      if (cache.get(config).some((l) => l.endsWith(targetTest))) return config;
    }
    return null;
  };
}

/** Which Vitest config collects `targetTest`, or null when neither does. */
const resolveVitestConfig = createVitestConfigResolver(listVitestConfigFiles);

async function runVitest(targetTest, config, timeoutMs, overlay = null) {
  const outFile = path.join(runTmp(), `vitest-${crypto.randomBytes(4).toString('hex')}.json`);
  const args = [VITEST_BIN, 'run', targetTest, '--config', vitestWrapper(config), '--root', REPO_ROOT, '--cache=false', '--reporter=json', `--outputFile=${outFile}`];
  const env = overlay ? { EC_MUTANT_TARGET: overlay.target, EC_MUTANT_OVERLAY: overlay.file, EC_MUTANT_MARKER: overlay.marker } : {};
  const res = await run(process.execPath, args, { timeoutMs, env });
  const json = readJson(outFile);
  fs.rmSync(outFile, { force: true });
  const failureMessages = [];
  const fileMessages = [];
  for (const file of json?.testResults ?? []) {
    if (file.message) fileMessages.push(file.message);
    for (const a of file.assertionResults ?? []) if (a.status === 'failed') failureMessages.push(...(a.failureMessages ?? []));
  }
  return {
    ...res,
    json,
    failureMessages,
    fileMessages,
    gpuSignals: new Set(WEBGPU_ERROR_PATTERNS.filter((rx) => rx.test(res.stderr)).map((rx) => rx.source)),
  };
}

function firstMatch(texts, patterns) {
  for (const text of texts) {
    for (const rx of patterns) {
      if (rx.test(text)) return { rx, text };
    }
  }
  return null;
}

function excerptAround(text, rx) {
  const lines = String(text).split(/\r?\n/);
  const idx = lines.findIndex((l) => rx.test(l));
  const from = idx === -1 ? 0 : Math.max(0, idx - 1);
  return oneLine(lines.slice(from, from + 4).join(' | '));
}

/** Classifies a finished Vitest run of a mutant against the control run of the same file. */
function classify(res, control, mutant = null) {
  if (res.timedOut) return { status: 'INVALID', reason: 'timeout_exceeded', excerpt: oneLine(res.stderr.slice(-400)) };
  if (res.code === 0 && res.json?.success !== false) return { status: 'SURVIVED', reason: 'all_tests_passed' };
  if (res.code === 75 && !res.json) return { status: 'INVALID', reason: 'gpu_lock_timeout', excerpt: oneLine(res.stderr) };

  const failureTexts = [...res.failureMessages, ...res.fileMessages];
  const gpuInFailures = firstMatch(failureTexts, WEBGPU_ERROR_PATTERNS);
  if (gpuInFailures) return { status: 'INVALID', reason: `webgpu_validation_error (${gpuInFailures.rx.source})`, excerpt: excerptAround(gpuInFailures.text, gpuInFailures.rx) };
  // WebGPU errors reported out-of-band (uncaptured errors, device loss) reach stderr; only the ones the
  // unmutated control run did not print were caused by the mutant.
  const newGpuSignals = [...res.gpuSignals].filter((s) => !control.gpuSignals.has(s));
  if (newGpuSignals.length > 0) {
    const rx = new RegExp(newGpuSignals[0], 'i');
    return { status: 'INVALID', reason: `webgpu_validation_error (${newGpuSignals[0]})`, excerpt: excerptAround(res.stderr, rx) };
  }
  const loadError = firstMatch([...res.fileMessages, res.stderr], LOAD_ERROR_PATTERNS);
  if (loadError && res.failureMessages.length === 0) return { status: 'INVALID', reason: `module_load_error (${loadError.rx.source})`, excerpt: excerptAround(loadError.text, loadError.rx) };
  const timeoutInTest = firstMatch(res.failureMessages, [TEST_TIMEOUT_PATTERN]);
  if (timeoutInTest && !firstMatch(res.failureMessages, ASSERTION_PATTERNS)) return { status: 'INVALID', reason: 'test_timeout', excerpt: excerptAround(timeoutInTest.text, TEST_TIMEOUT_PATTERN) };
  const matchedAssertions = [];
  for (const text of res.failureMessages) {
    const rx = ASSERTION_PATTERNS.find((pattern) => pattern.test(text));
    if (rx) matchedAssertions.push({ rx, text });
  }
  if (matchedAssertions.length > 0) {
    const firstFinite = matchedAssertions.find((m) => !NONFINITE_ASSERTION_PATTERN.test(m.text));
    const killKind = firstFinite ? 'finite_assertion' : 'nonfinite_assertion';
    if (mutant?.requireFiniteKill === true && killKind === 'nonfinite_assertion') {
      return {
        status: 'INVALID',
        reason: 'nonfinite_collateral_kill',
        killKind,
        excerpt: excerptAround(matchedAssertions[0].text, matchedAssertions[0].rx),
      };
    }
    const chosen = firstFinite ?? matchedAssertions[0];
    return {
      status: 'KILLED',
      reason: 'assertion_error',
      killKind,
      failingAssertion: excerptAround(chosen.text, chosen.rx),
    };
  }
  const any = failureTexts[0] ?? res.stderr;
  return { status: 'INVALID', reason: 'non_assertion_runtime_exception', excerpt: oneLine(String(any).slice(0, 500)) };
}

function isCodeLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('*/')) return false;
  return true;
}

function snippetLineSpan(fileContent, originalSnippet) {
  if (typeof fileContent !== 'string' || typeof originalSnippet !== 'string' || !originalSnippet) return null;
  const normFile = fileContent.replace(/\r\n/g, '\n');
  const normOrig = originalSnippet.replace(/\r\n/g, '\n');
  const idx = normFile.indexOf(normOrig);
  if (idx === -1) return null;
  const startLine = normFile.slice(0, idx).split('\n').length;
  const spanLines = normOrig.split('\n').length;
  return [startLine, startLine + spanLines - 1];
}

/**
 * Non-blocking diff-hunk mutant coverage telemetry for `*-mutation-report.json` (`schemaVersion: 2`).
 * Resolves `baseRef` from `activeDispatches.worker.baseHead` in `.agent/tmp/model-registry.json`
 * (when matching `phaseId` and valid in git), else `HEAD~1`, else `null`.
 */
function computeChangedHunkMutantCoverage({
  root = REPO_ROOT,
  phaseId = null,
  mutants = [],
  auditsDir = path.join(root, 'docs', 'audits'),
} = {}) {
  const gitOut = (...args) => {
    const res = spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return res.status === 0 ? res.stdout : null;
  };
  const validCommit = (ref) => typeof ref === 'string' && ref.trim() !== '' && gitOut('rev-parse', '--verify', `${ref.trim()}^{commit}`) !== null;

  let baseRef = null;
  const registry = readJson(path.join(root, '.agent', 'tmp', 'model-registry.json'));
  const activeWorker = registry?.activeDispatches?.worker;
  if (
    activeWorker?.baseHead &&
    (!phaseId || !activeWorker.phaseId || String(activeWorker.phaseId).toUpperCase() === String(phaseId).toUpperCase()) &&
    validCommit(activeWorker.baseHead)
  ) {
    baseRef = String(activeWorker.baseHead).trim();
  } else if (validCommit('HEAD~1')) {
    baseRef = 'HEAD~1';
  }
  if (!baseRef) return null;

  const diffOut = gitOut('diff', '--unified=0', baseRef, '--', 'src/');
  if (diffOut === null) return null;

  const hunksByFile = new Map();
  let currentFile = null;
  let currentHunk = null;
  const flushHunk = () => {
    if (!currentFile || !currentHunk) return;
    if (currentHunk.firstCodeLine !== null && currentHunk.lastCodeLine !== null) {
      if (!hunksByFile.has(currentFile)) hunksByFile.set(currentFile, []);
      hunksByFile.get(currentFile).push([currentHunk.firstCodeLine, currentHunk.lastCodeLine]);
    }
    currentHunk = null;
  };

  for (const line of diffOut.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      flushHunk();
      const target = line.slice(4).trim();
      currentFile = target.startsWith('b/') ? target.slice(2) : null;
      continue;
    }
    const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (hunkMatch) {
      flushHunk();
      const newStart = Number(hunkMatch[1]);
      const newCount = hunkMatch[2] === undefined ? 1 : Number(hunkMatch[2]);
      currentHunk = newCount > 0 ? { nextLine: newStart, firstCodeLine: null, lastCodeLine: null } : null;
      continue;
    }
    if (currentHunk && line.startsWith('+') && !line.startsWith('+++ ')) {
      const lineNum = currentHunk.nextLine;
      currentHunk.nextLine += 1;
      if (isCodeLine(line.slice(1))) {
        if (currentHunk.firstCodeLine === null) currentHunk.firstCodeLine = lineNum;
        currentHunk.lastCodeLine = lineNum;
      }
    }
  }
  flushHunk();

  let changedHunks = 0;
  for (const list of hunksByFile.values()) changedHunks += list.length;
  if (changedHunks === 0) {
    return { baseRef, changedHunks: 0, coveredHunks: 0, fraction: null };
  }

  const allMutantsByFile = new Map();
  const addMutant = (m) => {
    if (!m || typeof m.targetFile !== 'string' || typeof m.originalSnippet !== 'string') return;
    const normFile = path.posix.normalize(m.targetFile.split('\\').join('/'));
    if (!hunksByFile.has(normFile)) return;
    if (!allMutantsByFile.has(normFile)) allMutantsByFile.set(normFile, []);
    allMutantsByFile.get(normFile).push(m);
  };
  for (const m of mutants) addMutant(m);
  if (auditsDir && fs.existsSync(auditsDir)) {
    try {
      for (const name of fs.readdirSync(auditsDir).filter((f) => f.endsWith('-mutants.json')).sort()) {
        const parsed = readJson(path.join(auditsDir, name));
        const list = Array.isArray(parsed) ? parsed : (parsed?.mutants ?? []);
        for (const m of list) addMutant(m);
      }
    } catch {
      // Non-blocking telemetry
    }
  }

  let coveredHunks = 0;
  for (const [file, hunks] of hunksByFile.entries()) {
    const abs = path.resolve(root, file);
    if (!fs.existsSync(abs)) continue;
    let content = '';
    try {
      content = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    const spans = [];
    for (const m of allMutantsByFile.get(file) ?? []) {
      const span = snippetLineSpan(content, m.originalSnippet);
      if (span) spans.push(span);
    }
    for (const [hStart, hEnd] of hunks) {
      if (spans.some(([sStart, sEnd]) => sStart <= hEnd && sEnd >= hStart)) {
        coveredHunks += 1;
      }
    }
  }

  return {
    baseRef,
    changedHunks,
    coveredHunks,
    fraction: Number((coveredHunks / changedHunks).toFixed(4)),
  };
}

// ---------------------------------------------------------------------------
// 6. CLI
// ---------------------------------------------------------------------------

function usage(code) {
  console.error('Usage: node scripts/mutation-runner.mjs <docs/audits/PHASE_ID-mutants.json> --stage baseline|hardened [--timeout 30000] [--control-timeout 600000] [--skip-typecheck] [--node-pool 4] [--dawn-pool 2]');
  console.error('       node scripts/mutation-runner.mjs --recover');
  process.exit(code);
}

const isPositiveFinite = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Resolves the unmutated control-run timeout without changing the mutant timeout floor. */
function resolveControlTimeoutMs(rawJson, opts) {
  const rawSpecTimeout = rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
    ? rawJson.controlTimeoutMs
    : undefined;
  if (rawSpecTimeout !== undefined && !isPositiveFinite(rawSpecTimeout)) {
    throw new Error(`Invalid controlTimeoutMs ${JSON.stringify(rawSpecTimeout)}: must be a positive finite number.`);
  }
  const optTimeout = opts?.controlTimeoutMs;
  if (optTimeout !== undefined && !isPositiveFinite(optTimeout)) {
    throw new Error(`Invalid --control-timeout ${JSON.stringify(optTimeout)}: must be a positive finite number.`);
  }
  if (!isPositiveFinite(opts?.timeoutMs)) {
    throw new Error(`Invalid --timeout ${JSON.stringify(opts?.timeoutMs)}: must be a positive finite number.`);
  }
  return Math.max(opts.timeoutMs, optTimeout ?? rawSpecTimeout ?? DEFAULT_CONTROL_TIMEOUT_MS);
}

/** Mutant timeout: max(--timeout floor, 3x control duration), doubled when sharing a pool. */
function resolveMutantTimeoutMs(opts, durationMs, pool) {
  return Math.max(opts.timeoutMs, 3 * durationMs) * (pool > 1 ? 2 : 1);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  if (args.includes('--recover')) return { recoverOnly: true };
  if (args.includes('--help') || args.includes('-h')) usage(0);
  const numeric = (name, value) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Invalid ${name} "${value}": must be a positive finite number.`);
    }
    return parsed;
  };
  let mutantsPath = null;
  let stage = null;
  let timeoutMs = 30_000;
  let controlTimeoutMs;
  let skipTypecheck = false;
  let nodePool = DEFAULT_NODE_POOL;
  let dawnPool = DEFAULT_DAWN_POOL;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--stage' && args[i + 1] !== undefined) stage = args[++i].toLowerCase();
    else if (arg.startsWith('--stage=')) stage = arg.slice('--stage='.length).toLowerCase();
    else if (arg === '--timeout' && args[i + 1] !== undefined) timeoutMs = numeric('--timeout', args[++i]);
    else if (arg.startsWith('--timeout=')) timeoutMs = numeric('--timeout', arg.slice('--timeout='.length));
    else if (arg === '--control-timeout' && args[i + 1] !== undefined) controlTimeoutMs = numeric('--control-timeout', args[++i]);
    else if (arg.startsWith('--control-timeout=')) controlTimeoutMs = numeric('--control-timeout', arg.slice('--control-timeout='.length));
    else if (arg === '--skip-typecheck') skipTypecheck = true;
    else if (arg === '--node-pool' && args[i + 1] !== undefined) nodePool = numeric('--node-pool', args[++i]);
    else if (arg.startsWith('--node-pool=')) nodePool = numeric('--node-pool', arg.slice('--node-pool='.length));
    else if (arg === '--dawn-pool' && args[i + 1] !== undefined) dawnPool = numeric('--dawn-pool', args[++i]);
    else if (arg.startsWith('--dawn-pool=')) dawnPool = numeric('--dawn-pool', arg.slice('--dawn-pool='.length));
    else if (!arg.startsWith('--') && !mutantsPath) mutantsPath = arg;
    else throw new Error(`Unknown or incomplete argument "${arg}".`);
  }
  if (!mutantsPath || !['baseline', 'hardened'].includes(stage)) {
    throw new Error('Expected <docs/audits/PHASE_ID-mutants.json> and --stage baseline|hardened.');
  }
  if (!(nodePool >= 1) || !(dawnPool >= 1)) {
    throw new Error('--node-pool and --dawn-pool must be at least 1.');
  }
  return {
    recoverOnly: false,
    mutantsPath,
    stage,
    timeoutMs,
    ...(controlTimeoutMs !== undefined ? { controlTimeoutMs } : {}),
    skipTypecheck,
    nodePool,
    dawnPool,
  };
}

async function main() {
  registerSignalHandlers();
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (err) {
    console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const healed = recover();
  if (healed.live) {
    console.error(`[MUTATION-RUNNER] Another mutation run is active (pid ${healed.pid}); refusing to touch its lock or files.`);
    process.exit(2);
  }
  reportRecovery(healed, 'AUTO-HEAL');
  if (healed.problems.length > 0) process.exit(1);
  if (opts.recoverOnly) {
    console.log(healed.healed ? '[RECOVER] Workspace healed.' : '[RECOVER] No lockfile found.');
    process.exit(0);
  }

  const dirty = srcStatus();
  if (dirty) {
    console.error(`\n[FATAL] Dirty working tree in src/ during pre-flight:\n${dirty}\nRefusing to proceed. Commit, stash, or revert src/ changes first.`);
    process.exit(1);
  }

  const mutantsAbs = path.resolve(REPO_ROOT, opts.mutantsPath);
  if (!fs.existsSync(mutantsAbs)) {
    console.error(`[FATAL] Mutants specification not found: ${opts.mutantsPath}`);
    process.exit(1);
  }
  const specBytes = fs.readFileSync(mutantsAbs);
  const rawJson = JSON.parse(specBytes.toString('utf8'));
  const mutants = Array.isArray(rawJson) ? rawJson : rawJson.mutants;
  if (!Array.isArray(mutants) || mutants.length === 0) {
    console.error(`[FATAL] ${opts.mutantsPath} must contain a non-empty array of mutants.`);
    process.exit(1);
  }
  const specErrors = validateSpec(mutants, { phaseId: phaseIdFromSpec(opts.mutantsPath) });
  if (specErrors.length > 0) {
    console.error(`[FATAL] Invalid mutants specification:\n  - ${specErrors.join('\n  - ')}`);
    process.exit(1);
  }
  let controlTimeoutMs;
  try {
    controlTimeoutMs = resolveControlTimeoutMs(rawJson, opts);
  } catch (err) {
    console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
  const mutantsSha256 = sha256(specBytes);

  const reportAbs = mutantsAbs.replace(/(-mutants)?\.json$/i, '-mutation-report.json');
  let existingReport = readJson(reportAbs) ?? {};
  if (existingReport.mutantsSha256 && existingReport.mutantsSha256 !== mutantsSha256) {
    console.warn('[REPORT] Spec changed since the previous report; earlier stages are discarded.');
    existingReport = {};
  }

  // The lock stays on disk until the last mutant, so a second run refuses and watchers pause.
  updateLock({
    runner: RUNNER_VERSION,
    pid: process.pid,
    startedAt: new Date().toISOString(),
    spec: rel(mutantsAbs),
    stage: opts.stage,
    phase: 'preflight',
    mutantId: null,
    targetFile: null,
  });

  console.log(`\n=== SEMANTIC MUTATION AUDIT [stage=${opts.stage.toUpperCase()}] (${mutants.length} mutants) ===\n`);

  // Pre-flight: every in-memory check, then each target test on the unmutated tree.
  const overlayDir = path.join(runTmp(), 'mutants');
  const precheck = await runPrecheck(rel(mutantsAbs), overlayDir, opts.skipTypecheck);
  if (precheck.baseline.typescriptErrors.length > 0) {
    console.error(`[FATAL] tsc fails on the unmutated tree:\n${precheck.baseline.typescriptErrors.slice(0, 20).join('\n')}`);
    finishAndExit(1);
  }
  if (['invalid', 'error'].includes(precheck.baseline.wgsl)) {
    console.error(`[FATAL] WGSL check fails on the unmutated tree: ${precheck.baseline.wgslDetail}`);
    finishAndExit(1);
  }
  if (precheck.baseline.wgsl === 'unavailable') console.warn('[WGSL] No WebGPU adapter: static shader validation is skipped; WebGPU errors are still classified from test output.');
  console.log(`[PRECHECK] ${precheck.timing.totalMs} ms (typescript ${precheck.timing.typescriptMs} ms, wgsl ${precheck.timing.wgslMs} ms).`);
  updateLock({ phase: 'control' });

  const testInfo = new Map();
  const collected = [];
  for (const targetTest of [...new Set(mutants.map((m) => m.targetTest))]) {
    if (!fs.existsSync(path.resolve(REPO_ROOT, targetTest))) {
      testInfo.set(targetTest, { error: 'missing_target_test_file' });
      continue;
    }
    const config = await resolveVitestConfig(targetTest);
    if (!config) {
      testInfo.set(targetTest, { error: 'test_not_collected' });
      continue;
    }
    collected.push({ targetTest, config });
  }

  const runControls = async (config, pool) => {
    for (const { targetTest } of collected.filter((c) => c.config === config)) {
      const control = await runVitest(targetTest, config, controlTimeoutMs);
      if (control.code !== 0 || control.json?.success === false) {
        const why = control.failureMessages[0] ?? control.fileMessages[0] ?? control.stderr.slice(-800);
        console.error(`[FATAL] Control run of ${targetTest} (${config}) fails on the unmutated tree; every mutant would look KILLED.\n${oneLine(why, 800)}`);
        finishAndExit(1);
      }
      // A pool shares the CPU, so its runs get twice the serial 3x headroom.
      const timeoutMs = resolveMutantTimeoutMs(opts, control.durationMs, pool);
      testInfo.set(targetTest, { config, control, timeoutMs });
      console.log(`[CONTROL] ${targetTest} passes under ${config} in ${control.durationMs} ms; mutant timeout ${timeoutMs} ms.`);
    }
  };

  const withGpuLock = async (fn) => {
    const lock = await acquireGpuLock();
    if (!lock.ok) return false;
    const prevHeld = process.env.ELECTRON_CANVAS_GPU_LOCK_HELD;
    process.env.ELECTRON_CANVAS_GPU_LOCK_HELD = '1';
    try {
      await fn();
    } finally {
      if (prevHeld === undefined) delete process.env.ELECTRON_CANVAS_GPU_LOCK_HELD;
      else process.env.ELECTRON_CANVAS_GPU_LOCK_HELD = prevHeld;
      await lock.release();
    }
    return true;
  };

  await runControls(NODE_CONFIG, opts.nodePool);
  if (collected.some((c) => c.config === GPU_CONFIG) && !(await withGpuLock(() => runControls(GPU_CONFIG, opts.dawnPool)))) {
    console.error(`[FATAL] Timed out after ${GPU_LOCK_TIMEOUT_S}s waiting for ${GPU_LOCK}.`);
    finishAndExit(1);
  }

  const results = new Map();
  const preById = new Map(precheck.mutants.map((m) => [m.id, m]));
  const baseOf = (m) => ({ id: m.id, archetype: m.archetype ?? 'unspecified', targetFile: m.targetFile, targetTest: m.targetTest });
  const runnable = [];
  for (const mutant of mutants) {
    const pre = preById.get(mutant.id);
    const info = testInfo.get(mutant.targetTest);
    if (pre.status !== 'OK') {
      results.set(mutant.id, { ...baseOf(mutant), status: 'INVALID', reason: pre.reason, ...(pre.excerpt ? { excerpt: pre.excerpt } : {}) });
    } else if (info.error) {
      results.set(mutant.id, { ...baseOf(mutant), status: 'INVALID', reason: info.error });
    } else {
      runnable.push({ mutant, pre, info });
    }
  }

  const runMutant = async ({ mutant, pre, info }) => {
    const marker = path.join(overlayDir, mutant.id, '.overlay-loaded');
    const overlay = { target: path.resolve(REPO_ROOT, mutant.targetFile), file: pre.overlayFile, marker };
    const res = await runVitest(mutant.targetTest, info.config, info.timeoutMs, overlay);
    let outcome = { ...classify(res, info.control, mutant), durationMs: res.durationMs };
    if (['KILLED', 'SURVIVED'].includes(outcome.status) && !fs.existsSync(marker)) outcome = { status: 'INVALID', reason: 'overlay_not_loaded', durationMs: res.durationMs };
    results.set(mutant.id, { ...baseOf(mutant), diffHash: pre.diffHash, ...outcome });
    console.log(`[${outcome.status}] ${mutant.id} (${outcome.reason})`);
  };

  updateLock({ phase: 'pool' });
  const forConfig = (config) => runnable.filter((r) => r.info.config === config);
  await runPool(forConfig(NODE_CONFIG), opts.nodePool, runMutant);
  const dawn = forConfig(GPU_CONFIG);
  if (dawn.length > 0 && !(await withGpuLock(() => runPool(dawn, opts.dawnPool, runMutant)))) {
    for (const { mutant } of dawn) results.set(mutant.id, { ...baseOf(mutant), status: 'INVALID', reason: 'gpu_lock_timeout' });
  }
  const stageResults = mutants.map((m) => results.get(m.id));

  // Post-flight: src/ was never written, so anything dirty here came from outside the run.
  const postDirty = srcStatus();
  const srcTreeClean = postDirty.length === 0;
  if (!srcTreeClean) {
    console.error(`\n[FATAL] Dirty working tree in src/ during post-flight:\n${postDirty}`);
    reportRecovery(recover({ ownPid: process.pid }), 'RECOVER');
  } else {
    cleanupLockAndBackup();
  }

  const counts = {
    total: stageResults.length,
    KILLED: stageResults.filter((r) => r.status === 'KILLED').length,
    SURVIVED: stageResults.filter((r) => r.status === 'SURVIVED').length,
    INVALID: stageResults.filter((r) => r.status === 'INVALID').length,
  };

  const prevBaseline = new Map((existingReport.stages?.baseline?.results ?? []).map((r) => [r.id, r.status]));
  console.log(`\n| ID | Archetype | Target File | Baseline | Current (${opts.stage}) | Reason / Assertion |`);
  console.log('| :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const r of stageResults) {
    const baseStatus = opts.stage === 'baseline' ? r.status : prevBaseline.get(r.id) ?? 'N/A';
    const detail = oneLine(r.failingAssertion || r.excerpt || r.reason).replace(/\|/g, '\\|');
    console.log(`| ${r.id} | ${r.archetype} | \`${r.targetFile}\` | ${baseStatus} | **${r.status}** | ${detail} |`);
  }
  console.log(`\nSummary (${opts.stage.toUpperCase()}): ${counts.KILLED}/${counts.total} KILLED | ${counts.SURVIVED} SURVIVED | ${counts.INVALID} INVALID\n`);

  const now = new Date().toISOString();
  let changedHunkMutantCoverage = null;
  try {
    changedHunkMutantCoverage = computeChangedHunkMutantCoverage({
      root: REPO_ROOT,
      phaseId: phaseIdFromSpec(opts.mutantsPath),
      mutants,
    });
  } catch {
    changedHunkMutantCoverage = null;
  }
  const updatedReport = {
    schemaVersion: 2,
    runner: RUNNER_VERSION,
    mutantsSpec: rel(mutantsAbs),
    mutantsSha256,
    gitHead: gitHead(),
    updatedAt: now,
    srcTreeClean,
    changedHunkMutantCoverage,
    stages: { ...(existingReport.stages ?? {}), [opts.stage]: { timestamp: now, typecheckRan: !opts.skipTypecheck, counts, results: stageResults } },
  };
  fs.mkdirSync(path.dirname(reportAbs), { recursive: true });
  fs.writeFileSync(reportAbs, `${JSON.stringify(updatedReport, null, 2)}\n`, 'utf8');
  console.log(`[REPORT] Wrote forensic receipt to ${rel(reportAbs)}`);

  if (!srcTreeClean) finishAndExit(1);
  if (counts.INVALID > 0) {
    console.error(`[FAIL] ${counts.INVALID} mutant(s) are INVALID (snippet match, tsc, WGSL, WebGPU validation, timeout or non-assertion failure). Fix invalid mutants before proceeding.`);
    finishAndExit(1);
  }
  if (opts.stage === 'hardened' && counts.SURVIVED > 0) {
    console.error(`[FAIL] ${counts.SURVIVED} mutant(s) SURVIVED the hardened test suite. 100% kill rate required.`);
    finishAndExit(1);
  }
  finishAndExit(0);
}

function finishAndExit(code) {
  if (fs.existsSync(LOCK_FILE) && readJson(LOCK_FILE)?.pid === process.pid) reportRecovery(recover({ ownPid: process.pid }), 'RECOVER');
  removeRunTmp();
  process.exit(code);
}

export {
  DEFAULT_CONTROL_TIMEOUT_MS,
  buildMutatedFileContent,
  classify,
  computeChangedHunkMutantCoverage,
  parseArgs,
  resolveControlTimeoutMs,
  resolveMutantTimeoutMs,
  validateSpec,
  isUnder,
  WEBGPU_ERROR_PATTERNS,
};

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
