#!/usr/bin/env node
/**
 * @module scripts/mutation-runner.mjs — Zero-dependency 3-state semantic mutation runner (INVALID | SURVIVED | KILLED) for the Elephant-Ladder verification workflow.
 * @scope Owns the run-level `.mutation-lock.json` and `.mutation-backup/` lifecycle, crash and signal recovery (`--recover`), spec validation, Vitest config routing (`vitest.config.ts` vs `vitest.gpu.config.ts` behind the shared GPU flock), the unmutated control run, typechecking, WGSL validation through `scripts/wgsl-check.ts`, mutant classification, and the `docs/audits/<PHASE_ID>-mutation-report.json` receipt that the ladder `done` gate reads.
 * @anti-scope Must never mutate files outside `src/`, never run while `src/` is dirty, never delete or overwrite a lock held by a live runner, never run `git checkout` on more than the single recorded target file, and never leave a TypeScript build-info file inside the repository.
 * @invariants
 * - WHILE a mutation run is active, THE runner SHALL keep `.mutation-lock.json` on disk continuously from before the first mutant until after the last restore, rewriting it atomically with the active `mutantId`, `targetFile` and `backupFile` before each mutant.
 * - WHEN a mutant finishes, THE runner SHALL restore the target file's original bytes and verify them by sha256 before the next mutant starts.
 * - WHEN started, or invoked with `--recover`, while `.mutation-lock.json` exists, THE runner SHALL restore every backed-up file and remove the lock and backups, unless the lock names a live process, in which case it SHALL refuse with exit code 2.
 * - WHEN a child process times out or the runner receives SIGINT/SIGTERM, THE runner SHALL kill the child's entire process group before restoring files.
 * - THE runner SHALL abort a stage before mutating anything if a target test fails, or is not collected by either Vitest config, on the unmutated tree.
 * - THE runner SHALL classify a mutant INVALID when the snippet does not match exactly once, tsc fails, the WGSL check fails, the run times out, a WebGPU validation or compilation error appears that the control run did not show, or the failure is not an assertion; KILLED only when a test assertion fails; SURVIVED when every test passes.
 * - THE runner SHALL write `srcTreeClean` from a post-flight `git status --porcelain -- src/` and bind the report to the spec with `mutantsSha256`.
 * @see ./wgsl-check.ts
 * @see ./ladder.ts
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 *
 * Usage:
 *   node scripts/mutation-runner.mjs docs/audits/<PHASE_ID>-mutants.json --stage baseline|hardened [--timeout 30000] [--skip-typecheck]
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
import { fileURLToPath } from 'node:url';

const RUNNER_VERSION = 2;
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCK_FILE = path.join(REPO_ROOT, '.mutation-lock.json');
const BACKUP_DIR = path.join(REPO_ROOT, '.mutation-backup');
const MANIFEST_FILE = path.join(BACKUP_DIR, 'manifest.json');
const GPU_LOCK = '/tmp/electron-canvas-gpu.lock';
const GPU_LOCK_TIMEOUT_S = Number(process.env.GPU_LOCK_TIMEOUT ?? 600);
const NODE_CONFIG = 'vitest.config.ts';
const GPU_CONFIG = 'vitest.gpu.config.ts';
const VITEST_BIN = path.join(REPO_ROOT, 'node_modules', 'vitest', 'vitest.mjs');
const TSC_BIN = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const TSX_BIN = path.join(REPO_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const WGSL_CHECK = path.join(REPO_ROOT, 'scripts', 'wgsl-check.ts');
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
const ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const WGSL_DECL = /\bWGSL_[A-Z0-9_]+\s*=\s*`/;

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const rel = (p) => path.relative(REPO_ROOT, p).split(path.sep).join('/');
const oneLine = (s, max = 280) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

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

/** Saves a target file's original bytes once per run; returns the backup path. */
function ensureBackup(targetFile, originalBytes) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const manifest = readManifest();
  const existing = manifest.files[targetFile];
  if (existing) return existing.backup;
  const backup = path.join(BACKUP_DIR, `${crypto.createHash('sha1').update(targetFile).digest('hex').slice(0, 16)}.orig`);
  fs.writeFileSync(backup, originalBytes);
  manifest.files[targetFile] = { backup, sha256: sha256(originalBytes) };
  writeJsonAtomic(MANIFEST_FILE, manifest);
  return backup;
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

let activeChild = null;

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
    activeChild = child;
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
      if (activeChild === child) activeChild = null;
      resolve({ code, signal, timedOut, error, stdout, stderr, durationMs: Date.now() - startMs });
    };
    child.on('error', (err) => finish(null, null, err));
    child.on('close', (code, signal) => finish(code, signal, null));
  });
}

function withGpuLock(cmd, args) {
  hasFlock ??= spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
  return hasFlock ? ['flock', ['--timeout', String(GPU_LOCK_TIMEOUT_S), '--conflict-exit-code', '75', GPU_LOCK, cmd, ...args]] : [cmd, args];
}

function registerSignalHandlers() {
  const fatal = (label, code, err) => {
    if (err) console.error(`\n[MUTATION-RUNNER] ${label}:`, err);
    else console.error(`\n[MUTATION-RUNNER] Caught ${label}. Killing child process group and restoring the working tree...`);
    killGroup(activeChild, 'SIGKILL');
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
// 4. CRLF-safe exact snippet matching
// ---------------------------------------------------------------------------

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
function buildMutatedFileContent(rawFileContent, originalSnippet, mutatedSnippet) {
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

// ---------------------------------------------------------------------------
// 5. Typecheck, WGSL check, Vitest routing and classification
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

const TEST_TIMEOUT_PATTERN = /Test timed out in \d+ms|Hook timed out in \d+ms/i;

async function runTypecheck() {
  const res = await run(process.execPath, [TSC_BIN, '--noEmit', '--pretty', 'false', '--incremental', '--tsBuildInfoFile', path.join(runTmp(), 'tsc.tsbuildinfo'), '-p', 'tsconfig.json'], {
    timeoutMs: 180_000,
  });
  return { ok: res.code === 0, timedOut: res.timedOut, output: `${res.stdout}\n${res.stderr}`.trim() };
}

async function runWgslCheck(targetFile) {
  const [cmd, args] = withGpuLock(process.execPath, [TSX_BIN, WGSL_CHECK, '--json', ...(targetFile ? ['--file', targetFile] : [])]);
  const res = await run(cmd, args, { timeoutMs: 120_000 + GPU_LOCK_TIMEOUT_S * 1000 });
  const lastJson = res.stdout.split('\n').reverse().find((l) => l.trim().startsWith('{'));
  const parsed = lastJson ? JSON.parse(lastJson) : null;
  if (res.code === 3 || parsed?.unavailable) return { state: 'unavailable' };
  if (res.code === 0 && parsed?.ok) return { state: 'ok', checked: parsed.checked };
  const first = parsed?.errors?.[0];
  return {
    state: 'invalid',
    detail: first ? `${first.module} [${first.stage}] ${first.message}` : oneLine(res.stderr || res.stdout || `exit ${res.code}`),
  };
}

/** Which Vitest config collects `targetTest`, or null when neither does. */
async function resolveVitestConfig(targetTest) {
  for (const config of [NODE_CONFIG, GPU_CONFIG]) {
    const res = await run(process.execPath, [VITEST_BIN, 'list', '--filesOnly', '--config', config, targetTest], { timeoutMs: 120_000 });
    if (res.code === 0 && res.stdout.split('\n').some((l) => l.trim().endsWith(targetTest))) return config;
  }
  return null;
}

async function runVitest(targetTest, config, timeoutMs) {
  const outFile = path.join(runTmp(), `vitest-${crypto.randomBytes(4).toString('hex')}.json`);
  const vitestArgs = [VITEST_BIN, 'run', targetTest, '--config', config, '--reporter=json', `--outputFile=${outFile}`];
  const [cmd, args] = config === GPU_CONFIG ? withGpuLock(process.execPath, vitestArgs) : [process.execPath, vitestArgs];
  // The GPU lock wait is not test time.
  const budget = config === GPU_CONFIG ? timeoutMs + GPU_LOCK_TIMEOUT_S * 1000 : timeoutMs;
  const res = await run(cmd, args, { timeoutMs: budget });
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
function classify(res, control) {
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
  const assertion = firstMatch(res.failureMessages, ASSERTION_PATTERNS);
  if (assertion) return { status: 'KILLED', reason: 'assertion_error', failingAssertion: excerptAround(assertion.text, assertion.rx) };
  const any = failureTexts[0] ?? res.stderr;
  return { status: 'INVALID', reason: 'non_assertion_runtime_exception', excerpt: oneLine(String(any).slice(0, 500)) };
}

// ---------------------------------------------------------------------------
// 6. CLI
// ---------------------------------------------------------------------------

function usage(code) {
  console.error('Usage: node scripts/mutation-runner.mjs <docs/audits/PHASE_ID-mutants.json> --stage baseline|hardened [--timeout 30000] [--skip-typecheck]');
  console.error('       node scripts/mutation-runner.mjs --recover');
  process.exit(code);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  if (args.includes('--recover')) return { recoverOnly: true };
  if (args.includes('--help') || args.includes('-h')) usage(0);
  let mutantsPath = null;
  let stage = null;
  let timeoutMs = 30_000;
  let skipTypecheck = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--stage' && args[i + 1]) stage = args[++i].toLowerCase();
    else if (arg.startsWith('--stage=')) stage = arg.split('=')[1].toLowerCase();
    else if (arg === '--timeout' && args[i + 1]) timeoutMs = Number(args[++i]);
    else if (arg.startsWith('--timeout=')) timeoutMs = Number(arg.split('=')[1]);
    else if (arg === '--skip-typecheck') skipTypecheck = true;
    else if (!arg.startsWith('--') && !mutantsPath) mutantsPath = arg;
    else usage(1);
  }
  if (!mutantsPath || !['baseline', 'hardened'].includes(stage) || !(timeoutMs > 0)) usage(1);
  return { recoverOnly: false, mutantsPath, stage, timeoutMs, skipTypecheck };
}

function isUnder(file, dir) {
  const norm = path.posix.normalize(String(file ?? '').split('\\').join('/'));
  return norm.startsWith(`${dir}/`) && !norm.includes('..') && !path.isAbsolute(norm);
}

function validateSpec(mutants) {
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
  }
  return errors;
}

async function main() {
  registerSignalHandlers();
  const opts = parseArgs(process.argv);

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
  const specErrors = validateSpec(mutants);
  if (specErrors.length > 0) {
    console.error(`[FATAL] Invalid mutants specification:\n  - ${specErrors.join('\n  - ')}`);
    process.exit(1);
  }
  const mutantsSha256 = sha256(specBytes);

  const reportAbs = mutantsAbs.replace(/(-mutants)?\.json$/i, '-mutation-report.json');
  let existingReport = readJson(reportAbs) ?? {};
  if (existingReport.mutantsSha256 && existingReport.mutantsSha256 !== mutantsSha256) {
    console.warn('[REPORT] Spec changed since the previous report; earlier stages are discarded.');
    existingReport = {};
  }

  // The lock stays on disk from here until every mutant is restored, so watchers pause for the whole run.
  updateLock({
    runner: RUNNER_VERSION,
    pid: process.pid,
    startedAt: new Date().toISOString(),
    spec: rel(mutantsAbs),
    stage: opts.stage,
    phase: 'preflight',
    mutantId: null,
    targetFile: null,
    backupFile: null,
    targetSha256: null,
  });

  console.log(`\n=== SEMANTIC MUTATION AUDIT [stage=${opts.stage.toUpperCase()}] (${mutants.length} mutants) ===\n`);

  // Pre-flight: typecheck, WGSL and each target test on the unmutated tree.
  if (!opts.skipTypecheck) {
    const tc = await runTypecheck();
    if (!tc.ok) {
      console.error(`[FATAL] tsc fails on the unmutated tree${tc.timedOut ? ' (timed out)' : ''}:\n${tc.output.slice(0, 2000)}`);
      finishAndExit(1);
    }
  }
  const wgslTargets = [...new Set(mutants.map((m) => m.targetFile))].filter((f) => {
    const abs = path.resolve(REPO_ROOT, f);
    return fs.existsSync(abs) && WGSL_DECL.test(fs.readFileSync(abs, 'utf8'));
  });
  let wgslAvailable = wgslTargets.length > 0;
  if (wgslTargets.length > 0) {
    const pre = await runWgslCheck(null);
    if (pre.state === 'invalid') {
      console.error(`[FATAL] WGSL check fails on the unmutated tree: ${pre.detail}`);
      finishAndExit(1);
    }
    if (pre.state === 'unavailable') {
      wgslAvailable = false;
      console.warn('[WGSL] No WebGPU adapter: static shader validation is skipped; WebGPU errors are still classified from test output.');
    }
  }

  const testInfo = new Map();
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
    const control = await runVitest(targetTest, config, Math.max(opts.timeoutMs, 300_000));
    if (control.code !== 0 || control.json?.success === false) {
      const why = control.failureMessages[0] ?? control.fileMessages[0] ?? control.stderr.slice(-800);
      console.error(`[FATAL] Control run of ${targetTest} (${config}) fails on the unmutated tree; every mutant would look KILLED.\n${oneLine(why, 800)}`);
      finishAndExit(1);
    }
    const timeoutMs = Math.max(opts.timeoutMs, 3 * control.durationMs);
    testInfo.set(targetTest, { config, control, timeoutMs });
    console.log(`[CONTROL] ${targetTest} passes under ${config} in ${control.durationMs} ms; mutant timeout ${timeoutMs} ms.`);
  }

  const stageResults = [];
  for (const mutant of mutants) {
    const { id, targetFile, targetTest, archetype = 'unspecified', originalSnippet, mutatedSnippet } = mutant;
    const base = { id, archetype, targetFile, targetTest };
    const targetAbs = path.resolve(REPO_ROOT, targetFile);
    const info = testInfo.get(targetTest);
    if (!fs.existsSync(targetAbs)) {
      stageResults.push({ ...base, status: 'INVALID', reason: 'missing_target_file' });
      continue;
    }
    if (info.error) {
      stageResults.push({ ...base, status: 'INVALID', reason: info.error });
      continue;
    }
    const originalBytes = fs.readFileSync(targetAbs);
    const patch = buildMutatedFileContent(originalBytes.toString('utf8'), originalSnippet, mutatedSnippet);
    if (!patch.ok) {
      stageResults.push({ ...base, status: 'INVALID', reason: patch.reason });
      continue;
    }

    const backupFile = ensureBackup(targetFile, originalBytes);
    const originalSha = sha256(originalBytes);
    updateLock({ phase: 'mutant', mutantId: id, targetFile, backupFile, targetSha256: originalSha });

    let outcome = null;
    try {
      fs.writeFileSync(targetAbs, patch.finalContent, 'utf8');
      if (/\.tsx?$/.test(targetFile) && !opts.skipTypecheck) {
        const tc = await runTypecheck();
        if (!tc.ok) outcome = { status: 'INVALID', reason: tc.timedOut ? 'tsc_timeout' : 'tsc_compile_error', excerpt: oneLine(tc.output, 300) };
      }
      if (!outcome && wgslAvailable && wgslTargets.includes(targetFile)) {
        const wc = await runWgslCheck(targetFile);
        if (wc.state === 'invalid') outcome = { status: 'INVALID', reason: 'wgsl_invalid', excerpt: oneLine(wc.detail, 300) };
      }
      if (!outcome) {
        const res = await runVitest(targetTest, info.config, info.timeoutMs);
        outcome = { ...classify(res, info.control), durationMs: res.durationMs };
      }
    } finally {
      fs.writeFileSync(targetAbs, originalBytes);
    }
    if (sha256(fs.readFileSync(targetAbs)) !== originalSha) {
      console.error(`[FATAL] ${targetFile} did not restore to its original bytes after ${id}.`);
      reportRecovery(recover({ ownPid: process.pid }), 'RECOVER');
      process.exit(1);
    }
    updateLock({ phase: 'idle', mutantId: null });

    stageResults.push({ ...base, diffHash: patch.diffHash, ...outcome });
    console.log(`[${outcome.status}] ${id} (${outcome.reason})`);
  }

  // Post-flight: every target restored, then the lock and backups go.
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
  const updatedReport = {
    schemaVersion: 2,
    runner: RUNNER_VERSION,
    mutantsSpec: rel(mutantsAbs),
    mutantsSha256,
    gitHead: gitHead(),
    updatedAt: now,
    srcTreeClean,
    stages: { ...(existingReport.stages ?? {}), [opts.stage]: { timestamp: now, counts, results: stageResults } },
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
  // Pre-flight aborts happen before any mutation, so the only thing to undo is the lock itself.
  if (fs.existsSync(LOCK_FILE) && readJson(LOCK_FILE)?.pid === process.pid) reportRecovery(recover({ ownPid: process.pid }), 'RECOVER');
  removeRunTmp();
  process.exit(code);
}

export { buildMutatedFileContent, classify, validateSpec, isUnder, WEBGPU_ERROR_PATTERNS };

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
