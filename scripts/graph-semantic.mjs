#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/graph-semantic.mjs — `npm run graph:semantic` gate: semantic (LLM) Graphify refresh for Antigravity, with a deterministic zero-token fallback so a keyless OAuth shell never fails the gate.
 * @scope Owns the `--step prepare|merge|finalize` pipeline around `scripts/graph_update_steps.py`, the headless `agy` spawn on `gemini-helium-low` (`EC_GRAPH_MODEL` override, automatic fallback to `gemini-3.8-flash-medium` or `gemini-helium-medium` when Flash is absent), the guard order (Claude Code firewall, mutation-lock pause), backend selection (Gemini API key, then `GRAPHIFY_OLLAMA_MODEL`, then `agy`, then the AST + WGSL fallback) and the step sequence `graph:docs` → `graphify extract` → `pruneGeneratedSemantic` → `graphify update .` → `graphify label --missing-only`.
 * @anti-scope Must never run inside Claude Code, never run while `.mutation-lock.json` exists, never pass `--force` (the shrink guard stays armed), and never pass `--no-viz` to `graphify update` (it rejects the option with exit 2; `extract` ignores it).
 * @invariants
 * - WHEN `CLAUDECODE` or `CLAUDE_CODE_ENTRYPOINT` is set, THE gate SHALL print the BLOCKED message and exit 1 before running anything.
 * - WHEN `.mutation-lock.json` exists, THE gate SHALL print the PAUSED message and exit 0 without touching `graphify-out/`.
 * - WHEN `GEMINI_API_KEY` or `GOOGLE_API_KEY` is set, THE gate SHALL extract with `--backend gemini`; otherwise WHEN `GRAPHIFY_OLLAMA_MODEL` is set, with `--backend ollama --model <it>`; and SHALL exit with the first non-zero step status.
 * - WHEN no key or Ollama model is set and `agy` is signed in and offers a primary model (`EC_GRAPH_MODEL`, `gemini-helium-low`, `gemini-helium-medium`, or `gemini-3.8-flash-medium`), THE gate SHALL drive every deterministic step itself and spawn `agy -p` only for files needing extraction or communities needing a name, finishing without `agy` when neither exists; IF the primary model fails during Extract/merge or Label/finalize, THE gate SHALL restore the stage snapshot and retry that stage once on `gemini-3.8-flash-medium` when offered, or on `gemini-helium-medium` when primary is `gemini-helium-low` and `gemini-3.8-flash-medium` is absent.
 * - WHEN the gate spawns `agy`, THE gate SHALL grant `write_file` on the exact expected output files through a session-only `--settings` value, and SHALL never pass `--dangerously-skip-permissions`.
 * - WHEN `agy` exits 0 without writing its expected files, THE gate SHALL exit 1 instead of continuing.
 * - WHEN every step of a semantic refresh succeeds, on either the key or the `agy` route, THE gate SHALL write `finalized` to the status file and print a final `finalized` line, and SHALL do neither otherwise.
 * - WHEN `--step <name>` is passed, THE gate SHALL run that deterministic step after the same guards, and SHALL continue to the next step when no LLM work remains.
 * - WHEN the gate passes its guards, THE gate SHALL append resolved binary paths, `PATH`, exit codes and child stderr to `graphify-out/.graphify_semantic.log`, keeping the file bounded.
 * - WHEN the keyless path falls back to the AST sync, THE gate SHALL write `ast-only` to the status file and name the reason, so exit 0 is never read as a semantic refresh.
 * - WHEN no backend is configured, THE gate SHALL run only the deterministic `graph:docs` + `graphify update .` sync, print how to get full semantic extraction, and exit with the `graphify update` status.
 * - THE gate SHALL keep `docs/generated/*.md` on the AST tier by running `pruneGeneratedSemantic`, and SHALL drop records of files `.graphifyignore` excludes with `pruneIgnoredSources`, before every `graphify update`.
 * - THE gate SHALL set `GRAPHIFY_NO_AUTO_REFRESH=1` in every child environment, overriding an inherited empty or `0` value, and SHALL place `~/.local/bin` before the Node directory on `PATH`.
 * @see ./graphify-daemon.mjs
 * @see ./export-graph-docs.ts
 * @see ../AGENTS.md
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { pruneGeneratedSemantic, pruneIgnoredSources } from './graphify-daemon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG = '[graph:semantic]';
// Agent shells can lack ~/.local/bin, where uv installs graphify and the native installer puts agy, so put it first; GRAPHIFY_NO_AUTO_REFRESH stops graphify >= 0.9.133 overwriting SKILL.md.
const ENV = { ...process.env, GRAPHIFY_NO_AUTO_REFRESH: '1', PATH: `${path.join(os.homedir(), '.local', 'bin')}:${path.dirname(process.execPath)}:${process.env.PATH ?? ''}` };
const TSX = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
// GRAPHIFY_BIN overrides the graphify executable (tests use a recording stub).
const GRAPHIFY = process.env.GRAPHIFY_BIN || 'graphify';
// AGY_BIN and GRAPHIFY_PYTHON do the same for `agy` and Graphify's interpreter.
const AGY = process.env.AGY_BIN || 'agy';
const PRIMARY_AGY_MODEL = 'gemini-helium-low';
const SECONDARY_HELIUM_MODEL = 'gemini-helium-medium';
const FALLBACK_AGY_MODEL = 'gemini-3.8-flash-medium';
const AGY_MODELS_TIMEOUT_MS = 45_000;
const AGY_PROMPT = (section) => `Read .agent/skills/graphify-update/SKILL.md and do only its ${section} section. Do not run any commands.`;
const LABELS_NEW = path.join('graphify-out', '.graphify_labels_new.json');
const STATUS_FILE = path.join(ROOT, 'graphify-out', '.graphify_update_status.json');
const STEPS_SCRIPT = path.join('scripts', 'graph_update_steps.py');
const LOG_FILE = path.join(ROOT, 'graphify-out', '.graphify_semantic.log');
const LOG_MAX_BYTES = 256 * 1024;
const LOG_STDERR_CHARS = 4000;
let logging = false;

function log(line) {
  if (logging) fs.appendFileSync(LOG_FILE, `${line}\n`);
}

function resolved(cmd) {
  const found = spawnSync('sh', ['-c', `command -v "${cmd}"`], { env: ENV, encoding: 'utf8' }).stdout.trim();
  if (!found) return `${cmd}: not found`;
  return `${cmd}: ${found} -> ${fs.existsSync(found) ? fs.realpathSync(found) : 'not a file'}`;
}

/** Opens the log for this run, keeping only the newest half once it outgrows its limit. */
function startLog() {
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > LOG_MAX_BYTES) {
    fs.writeFileSync(LOG_FILE, fs.readFileSync(LOG_FILE).subarray(-LOG_MAX_BYTES / 2));
  }
  logging = true;
  log(`\n=== ${new Date().toISOString()} ${process.argv.slice(2).join(' ') || '(no arguments)'}`);
  log(`PATH=${ENV.PATH}`);
  log(`${resolved(GRAPHIFY)}\n${resolved(AGY)}`);
}

function step(label, cmd, args) {
  console.log(`${TAG} ${label}: ${cmd === process.execPath ? 'node' : path.basename(cmd)} ${args.join(' ')}`);
  log(`$ ${path.basename(cmd)} ${args.join(' ')}`);
  // stdout stays live; stderr is captured so a failure reaches the log.
  const res = spawnSync(cmd, args, { cwd: ROOT, env: ENV, stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.error) {
    console.error(`${TAG} ${label} could not start: ${res.error.message}`);
    log(`could not start: ${res.error.message}`);
    return 127;
  }
  log(`exit ${res.status ?? 1}${res.stderr ? `\nstderr: ${res.stderr.slice(-LOG_STDERR_CHARS)}` : ''}`);
  return res.status ?? 1;
}

/** WGSL / lesson / DOM / module-contract indexes, then keep them on the AST tier. */
function syncGeneratedIndexes() {
  const status = step('generated indexes (WGSL, lessons, DOM, contracts)', process.execPath, [TSX, 'scripts/export-graph-docs.ts']);
  if (status !== 0) return status;
  const graphJson = path.join(ROOT, 'graphify-out', 'graph.json');
  if (fs.existsSync(graphJson)) {
    console.log(`${TAG} pruned ${pruneGeneratedSemantic(graphJson)} semantic node(s) from docs/generated/*.md`);
    const { nodes, edges } = pruneIgnoredSources(graphJson);
    if (nodes > 0 || edges > 0) console.log(`${TAG} pruned ${nodes} node(s) and ${edges} edge(s) from files .graphifyignore excludes`);
  }
  return 0;
}

/** The interpreter that can import `graphify`: an override, the skill's record, or the launcher's shebang. */
function graphifyPython() {
  if (process.env.GRAPHIFY_PYTHON) return process.env.GRAPHIFY_PYTHON;
  const recorded = path.join(ROOT, 'graphify-out', '.graphify_python');
  if (fs.existsSync(recorded)) return fs.readFileSync(recorded, 'utf8').trim();
  const located = spawnSync('sh', ['-c', `command -v "${GRAPHIFY}"`], { env: ENV, encoding: 'utf8' }).stdout.trim();
  if (!located) return null;
  const shebang = fs.readFileSync(fs.realpathSync(located), 'utf8').split('\n')[0];
  return shebang.startsWith('#!') ? shebang.slice(2).trim() : null;
}

function readStatus() {
  return fs.existsSync(STATUS_FILE) ? JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')) : {};
}

function pythonStep(name) {
  const python = graphifyPython();
  log(`python: ${python ?? 'not found'}`);
  if (!python) {
    console.error(`${TAG} cannot find Graphify's Python interpreter; set GRAPHIFY_PYTHON.`);
    return 127;
  }
  return step(`step ${name}`, python, [STEPS_SCRIPT, name]);
}

/** Runs one pipeline step, then the next ones while no LLM work is left. */
function runStep(name) {
  if (name === 'prepare') {
    const docs = syncGeneratedIndexes();
    if (docs !== 0) return docs;
    const ast = step('AST rebuild', GRAPHIFY, ['update', '.']);
    if (ast !== 0) return ast;
    const status = pythonStep('prepare');
    if (status !== 0) return status;
    return readStatus().uncached > 0 ? 0 : runStep('merge');
  }
  if (name === 'merge') {
    const status = pythonStep('merge');
    if (status !== 0) return status;
    return readStatus().unlabeled > 0 ? 0 : runStep('finalize');
  }
  const docs = syncGeneratedIndexes();
  if (docs !== 0) return docs;
  const status = pythonStep('finalize');
  if (status !== 0) return status;
  const report = step('cluster and report', GRAPHIFY, ['cluster-only', '.']);
  if (report !== 0) return report;
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ state: 'finalized', uncached: 0, unlabeled: 0 }));
  console.log(`${TAG} finalized. Commit graphify-out/GRAPH_REPORT.md (the pre-commit hook restamps it).`);
  return 0;
}

/** Returns ordered candidate models when `agy` is signed in (`EC_GRAPH_MODEL` or `gemini-helium-low`, plus fallback `gemini-3.8-flash-medium` when offered or `gemini-helium-medium` when Flash is absent), or why it does not. `--help` alone passes while signed out. */
function selectAgyModels() {
  const res = spawnSync(AGY, ['models'], { env: ENV, encoding: 'utf8', timeout: AGY_MODELS_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] });
  const output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  const logUnavailable = (problem) => {
    log(`agy unavailable: ${problem}`);
    return { problem, models: [] };
  };
  if (res.error) return logUnavailable(res.error.message);
  if (/sign in/i.test(output)) return logUnavailable('agy is signed out');
  if (res.status !== 0) return logUnavailable(`exit ${res.status}: ${output.trim().slice(0, 300)}`);

  const hasModel = (id) => new RegExp(`(?:^|\\s)${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`, 'm').test(output);
  const override = process.env.EC_GRAPH_MODEL?.trim() || '';
  if (override) {
    if (hasModel(override)) {
      const models = override !== FALLBACK_AGY_MODEL && hasModel(FALLBACK_AGY_MODEL) ? [override, FALLBACK_AGY_MODEL] : [override];
      return { problem: null, models };
    }
    if (override !== FALLBACK_AGY_MODEL && hasModel(FALLBACK_AGY_MODEL)) {
      console.error(`${TAG} requested EC_GRAPH_MODEL=${override} not offered by agy; using ${FALLBACK_AGY_MODEL}.`);
      log(`requested EC_GRAPH_MODEL=${override} unavailable; using ${FALLBACK_AGY_MODEL}`);
      return { problem: null, models: [FALLBACK_AGY_MODEL] };
    }
    return logUnavailable(`agy does not offer ${override}`);
  }

  const primary = [PRIMARY_AGY_MODEL, SECONDARY_HELIUM_MODEL, FALLBACK_AGY_MODEL].find(hasModel) ?? null;
  if (!primary) return logUnavailable(`agy does not offer ${PRIMARY_AGY_MODEL}`);
  const fallback =
    primary !== FALLBACK_AGY_MODEL && hasModel(FALLBACK_AGY_MODEL)
      ? FALLBACK_AGY_MODEL
      : primary === PRIMARY_AGY_MODEL && hasModel(SECONDARY_HELIUM_MODEL)
        ? SECONDARY_HELIUM_MODEL
        : null;
  const models = fallback ? [primary, fallback] : [primary];
  if (primary !== PRIMARY_AGY_MODEL) {
    console.error(`${TAG} primary model ${PRIMARY_AGY_MODEL} unavailable; starting with ${primary}.`);
    log(`primary model ${PRIMARY_AGY_MODEL} unavailable; starting with ${primary}`);
  }
  return { problem: null, models };
}

/** Runs one skill section headlessly on `model`, allowed to write only `files` and nothing else. */
function agyTask(section, files, model) {
  const allow = files.flatMap((file) => [`write_file(${file})`, `write_file(${path.join(ROOT, file)})`]);
  const settings = JSON.stringify({ permissions: { allow } });
  return step(`headless ${section} (${model})`, AGY, ['-p', AGY_PROMPT(section), '--model', model, '--settings', settings]);
}

function chunkFiles(count) {
  return Array.from({ length: count }, (_, i) => path.join('graphify-out', `.graphify_chunk_${String(i + 1).padStart(2, '0')}.json`));
}

function missingOutput(section, files) {
  if (files.some((file) => fs.existsSync(path.join(ROOT, file)))) return false;
  console.error(`${TAG} agy exited 0 but ${section} wrote none of its files; see the output above.`);
  return true;
}

const LOG_BASENAME = path.basename(LOG_FILE);

/** Snapshots regular files in `graphify-out/` (except the append-only semantic log) so a failed fallback attempt leaves zero partial state. */
function snapshotGraphifyState() {
  const dir = path.join(ROOT, 'graphify-out');
  const files = new Map();
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name === LOG_BASENAME) continue;
    files.set(entry.name, fs.readFileSync(path.join(dir, entry.name)));
  }
  return files;
}

function restoreGraphifyState(snap) {
  const dir = path.join(ROOT, 'graphify-out');
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name === LOG_BASENAME || snap.has(entry.name)) continue;
    fs.rmSync(path.join(dir, entry.name), { force: true });
  }
  for (const [name, content] of snap) fs.writeFileSync(path.join(dir, name), content);
}

/** Runs Extract + merge on `model`, retrying once on the fallback model if Extract/merge fails and restores state cleanly. */
function runExtractAndMerge(chunks, model) {
  for (const file of chunks) fs.rmSync(path.join(ROOT, file), { force: true });
  const status = agyTask('Extract', chunks, model);
  if (status !== 0) return status;
  if (missingOutput('Extract', chunks)) return 1;
  return runStep('merge');
}

function runLabelAndFinalize(model) {
  fs.rmSync(path.join(ROOT, LABELS_NEW), { force: true });
  const status = agyTask('Label', [LABELS_NEW], model);
  if (status !== 0) return status;
  if (missingOutput('Label', [LABELS_NEW])) return 1;
  const finStatus = runStep('finalize');
  if (finStatus !== 0) return finStatus;
  return readStatus().state === 'finalized' ? 0 : 1;
}

/** Keyless semantic refresh: every deterministic step runs here, and `agy` only writes data files with automatic fallback on primary failure. */
function refreshWithAgy(models) {
  let status = runStep('prepare');
  if (status !== 0) return status;
  let modelIndex = 0;
  const runStageWithFallback = (fn) => {
    const snap = snapshotGraphifyState();
    const res = fn(models[modelIndex]);
    if (res === 0 || modelIndex + 1 >= models.length) return res;
    const failed = models[modelIndex];
    modelIndex++;
    const fallback = models[modelIndex];
    console.error(`${TAG} model ${failed} failed (exit ${res}); retrying stage with fallback ${fallback}.`);
    log(`model ${failed} failed (exit ${res}); retrying stage with fallback ${fallback}`);
    restoreGraphifyState(snap);
    return fn(fallback);
  };
  if (readStatus().state === 'prepared') {
    const chunks = chunkFiles(readStatus().uncached);
    status = runStageWithFallback((model) => runExtractAndMerge(chunks, model));
    if (status !== 0) return status;
  }
  if (readStatus().state === 'finalized') return 0;
  return runStageWithFallback((model) => runLabelAndFinalize(model));
}

function stepArgument() {
  const at = process.argv.indexOf('--step');
  return at === -1 ? null : process.argv[at + 1] ?? '';
}

function main() {
  if (process.env.CLAUDECODE || process.env.CLAUDE_CODE_ENTRYPOINT) {
    console.error(`${TAG} BLOCKED: LLM semantic extraction is forbidden inside Claude Code. Delegate to Antigravity (agy).`);
    return 1;
  }
  if (fs.existsSync(path.join(ROOT, '.mutation-lock.json'))) {
    console.log(`${TAG} PAUSED: .mutation-lock.json is present. Skipping graph update during active mutation run.`);
    return 0;
  }
  if (spawnSync(GRAPHIFY, ['--version'], { env: ENV, stdio: 'ignore' }).status !== 0) {
    console.error(`${TAG} graphify is not on PATH (install: uv tool install graphifyy).`);
    return 127;
  }

  startLog();
  const requested = stepArgument();
  if (requested !== null) {
    if (!['prepare', 'merge', 'finalize'].includes(requested)) {
      console.error(`${TAG} unknown step "${requested}"; use prepare, merge or finalize.`);
      return 2;
    }
    return runStep(requested);
  }

  const ollamaModel = process.env.GRAPHIFY_OLLAMA_MODEL;
  let backend = null;
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) backend = { name: 'gemini', model: process.env.GRAPHIFY_SEMANTIC_MODEL };
  else if (ollamaModel) backend = { name: 'ollama', model: ollamaModel };

  const agySelection = backend ? null : selectAgyModels();
  if (!backend && !agySelection.problem) return refreshWithAgy(agySelection.models);
  const unavailable = agySelection?.problem ?? null;

  if (!backend) {
    console.log(`${TAG} SEMANTIC REFRESH SKIPPED: agy is unavailable (${unavailable}).`);
    fs.writeFileSync(STATUS_FILE, JSON.stringify({ state: 'ast-only', uncached: 0, unlabeled: 0 }));
    console.log(`${TAG} No raw GEMINI_API_KEY / GOOGLE_API_KEY or GRAPHIFY_OLLAMA_MODEL is exported in this shell.`);
    console.log(`${TAG} Running the deterministic AST + WGSL sync instead, so graphify-out/ stays valid (zero LLM tokens).`);
    const docs = syncGeneratedIndexes();
    if (docs !== 0) return docs;
    const status = step('AST rebuild', GRAPHIFY, ['update', '.']);
    console.log(`${TAG} Tip: for full LLM semantic extraction (INFERRED edges, community labels, doc/ADR descriptions) inside an`);
    console.log(`${TAG}      Antigravity OAuth session, run /graphify-update, or install agy so this command can spawn it,`);
    console.log(`${TAG}      or export GEMINI_API_KEY (or GRAPHIFY_OLLAMA_MODEL for a local Ollama model) and rerun npm run graph:semantic.`);
    return status;
  }

  const modelArgs = backend.model ? ['--model', backend.model] : [];
  const labelModelArgs = backend.model ? [`--model=${backend.model}`] : [];
  console.log(`${TAG} Semantic extraction with backend ${backend.name}${backend.model ? ` (model ${backend.model})` : ''}.`);
  const steps = [
    () => syncGeneratedIndexes(),
    // Incremental: only changed docs are re-sent to the LLM.
    () => step('semantic extract', GRAPHIFY, ['extract', '.', '--backend', backend.name, ...modelArgs]),
    () => syncGeneratedIndexes(),
    () => step('AST rebuild', GRAPHIFY, ['update', '.']),
    () => step('community labels', GRAPHIFY, ['label', '.', '--missing-only', `--backend=${backend.name}`, ...labelModelArgs]),
  ];
  for (const run of steps) {
    const status = run();
    if (status !== 0) return status;
  }
  fs.writeFileSync(STATUS_FILE, JSON.stringify({ state: 'finalized', uncached: 0, unlabeled: 0 }));
  console.log(`${TAG} finalized. Commit graphify-out/GRAPH_REPORT.md (the pre-commit hook restamps it).`);
  return 0;
}

const code = main();
log(`gate exit ${code}`);
process.exit(code);
