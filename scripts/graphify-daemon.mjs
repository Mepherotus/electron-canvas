#!/usr/bin/env node
/**
 * @module scripts/graphify-daemon.mjs — Idempotent background watch daemon that keeps `graphify-out/graph.json` and `GRAPH_REPORT.md` current at zero LLM cost, paused while a mutation run holds `.mutation-lock.json`.
 * @scope Owns the `start | stop | status | run | prune-generated-semantic` subcommands, `.graphify-watch.pid`, `.graphify-watch.log`, the debounced rebuild (`scripts/export-graph-docs.ts` then `graphify update .`), and `pruneGeneratedSemantic`, which keeps the machine-generated `docs/generated/*.md` indexes on the AST tier so `graphify update` re-scans them.
 * @anti-scope Must never run LLM semantic extraction, never pass `--force` to graphify (the shrink guard stays armed), never rebuild while `.mutation-lock.json` exists, and never watch `node_modules/`, `dist/`, `graphify-out/` or dot-directories.
 * @invariants
 * - WHEN `start` is invoked while the recorded pid is alive, THE daemon SHALL report it and exit 0 without spawning a second watcher.
 * - WHILE `.mutation-lock.json` exists, THE daemon SHALL queue file changes and SHALL rebuild once after the lock disappears.
 * - WHEN a lock appears during a rebuild, THE daemon SHALL rebuild again after the lock disappears so the graph never describes a mutated tree.
 * - THE daemon SHALL serialise with git hooks through graphify's own `graphify-out/.rebuild.lock` flock, which `graphify update` blocks on.
 * @see ./graph-refresh.sh
 * @see ./graph-semantic.mjs
 * @see ./mutation-runner.mjs
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PID_FILE = path.join(ROOT, '.graphify-watch.pid');
const LOG_FILE = path.join(ROOT, '.graphify-watch.log');
const MUTATION_LOCK = path.join(ROOT, '.mutation-lock.json');
const GRAPH_JSON = path.join(ROOT, 'graphify-out', 'graph.json');
const WATCH_DIRS = ['src', 'tests', 'scripts', 'docs', 'feasibility', 'bench', 'lessons', '.agent/skills', '.agent/workflows', '.agents/plugins'];
const ROOT_FILES = new Set(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md', 'package.json', 'tsconfig.json', '.graphifyignore']);
const IGNORED_SEGMENTS = new Set(['node_modules', 'dist', 'results', 'graphify-out', '.codegraph', '.mutation-backup']);
const DEBOUNCE_MS = 3000;
const LOCK_POLL_MS = 2000;
const LOG_MAX_BYTES = 1_000_000;
// GRAPHIFY_BIN overrides the graphify executable (tests use a recording stub).
const GRAPHIFY = process.env.GRAPHIFY_BIN || 'graphify';
const ENV = { ...process.env, PATH: `${path.join(os.homedir(), '.local', 'bin')}:${process.env.PATH ?? ''}` };

const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

function readPid() {
  try {
    const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isDaemon(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err.code !== 'EPERM') return false;
  }
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('graphify-daemon');
  } catch {
    return true;
  }
}

function tailLog(lines) {
  try {
    return fs.readFileSync(LOG_FILE, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
  } catch {
    return '(no log yet)';
  }
}

// ---------------------------------------------------------------------------
// start | stop | status
// ---------------------------------------------------------------------------

async function start() {
  const pid = readPid();
  if (isDaemon(pid)) {
    console.log(`graphify daemon already running (pid ${pid}); log: ${path.relative(ROOT, LOG_FILE)}`);
    return 0;
  }
  try {
    if (fs.statSync(LOG_FILE).size > LOG_MAX_BYTES) fs.truncateSync(LOG_FILE, 0);
  } catch {}
  const out = fs.openSync(LOG_FILE, 'a');
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'run'], {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', out, out],
    env: ENV,
  });
  child.unref();
  fs.writeFileSync(PID_FILE, `${child.pid}\n`);
  await new Promise((r) => setTimeout(r, 800));
  if (!isDaemon(child.pid)) {
    console.error(`graphify daemon failed to start; see ${path.relative(ROOT, LOG_FILE)}:\n${tailLog(10)}`);
    fs.rmSync(PID_FILE, { force: true });
    return 1;
  }
  console.log(`graphify daemon started (pid ${child.pid}); log: ${path.relative(ROOT, LOG_FILE)}`);
  return 0;
}

async function stop() {
  const pid = readPid();
  if (!isDaemon(pid)) {
    fs.rmSync(PID_FILE, { force: true });
    console.log('graphify daemon is not running.');
    return 0;
  }
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    process.kill(pid, 'SIGTERM');
  }
  for (let i = 0; i < 50 && isDaemon(pid); i++) await new Promise((r) => setTimeout(r, 100));
  if (isDaemon(pid)) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {}
  }
  fs.rmSync(PID_FILE, { force: true });
  console.log(`graphify daemon stopped (pid ${pid}).`);
  return 0;
}

function status() {
  const pid = readPid();
  const running = isDaemon(pid);
  console.log(`graphify daemon: ${running ? `RUNNING (pid ${pid})` : 'STOPPED (start with: npm run graph:daemon:start)'}`);
  console.log(`mutation lock: ${fs.existsSync(MUTATION_LOCK) ? 'PRESENT (rebuilds paused)' : 'absent'}`);
  try {
    console.log(`graph.json: ${new Date(fs.statSync(GRAPH_JSON).mtimeMs).toISOString()}`);
  } catch {
    console.log('graph.json: missing (run npm run graph:sync)');
  }
  console.log(`last log lines:\n${tailLog(5)}`);
  return 0;
}

// ---------------------------------------------------------------------------
// prune-generated-semantic
// ---------------------------------------------------------------------------

/**
 * `graphify update` never AST-rescans a document that carries semantic (LLM) nodes, so a generated
 * index with a semantic layer goes structurally stale. Generated tables gain little from LLM
 * summaries; drop their semantic nodes so every zero-token rebuild re-scans them.
 */
export function pruneGeneratedSemantic(graphPath = GRAPH_JSON) {
  const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
  const key = Array.isArray(graph.links) ? 'links' : 'edges';
  const drop = new Set(
    graph.nodes
      .filter((n) => String(n.source_file ?? '').startsWith('docs/generated/') && n._origin !== 'ast')
      .map((n) => n.id),
  );
  if (drop.size === 0) return 0;
  graph.nodes = graph.nodes.filter((n) => !drop.has(n.id));
  graph[key] = graph[key].filter((e) => !drop.has(e.source) && !drop.has(e.target));
  const tmp = `${graphPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(graph));
  fs.renameSync(tmp, graphPath);
  return drop.size;
}

// ---------------------------------------------------------------------------
// run (the watcher itself)
// ---------------------------------------------------------------------------

export function isRelevant(relPath) {
  if (!relPath) return false;
  const parts = relPath.split(path.sep);
  const base = parts[parts.length - 1];
  if (parts.some((p) => IGNORED_SEGMENTS.has(p))) return false;
  if (base.startsWith('.mutation') || base.startsWith('.graphify-watch') || /\.tmp(\.\d+)?$|~$|\.swp$/.test(base)) return false;
  if (parts.length === 1) return ROOT_FILES.has(base);
  // Dot-directories are skipped unless they are one of the watched agent roots.
  const topIsWatchedDot = WATCH_DIRS.some((d) => d.startsWith('.') && relPath.startsWith(`${d}${path.sep}`));
  return topIsWatchedDot || !parts.some((p) => p.startsWith('.'));
}

function runChild(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: ROOT, env: ENV, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (err) => resolve({ code: null, out: String(err) }));
    child.on('close', (code) => resolve({ code, out }));
  });
}

async function runWatcher() {
  log(`watching ${WATCH_DIRS.join(', ')} + root files under ${ROOT}`);
  let pending = false;
  let rebuilding = false;
  let lockSeenDuringRebuild = false;
  let timer = null;
  let changed = new Set();

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(tick, DEBOUNCE_MS);
  };

  async function tick() {
    timer = null;
    if (!pending) return;
    if (rebuilding) return schedule();
    if (fs.existsSync(MUTATION_LOCK)) {
      if (!lockSeenDuringRebuild) log('mutation lock present: rebuild paused, changes queued');
      lockSeenDuringRebuild = true;
      timer = setTimeout(tick, LOCK_POLL_MS);
      return;
    }
    lockSeenDuringRebuild = false;
    pending = false;
    rebuilding = true;
    const files = [...changed].slice(0, 5);
    const more = changed.size - files.length;
    changed = new Set();
    log(`rebuild: ${files.join(', ')}${more > 0 ? ` (+${more} more)` : ''}`);
    const t0 = Date.now();
    const docs = await runChild(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/export-graph-docs.ts']);
    if (docs.code !== 0) log(`graph:docs failed (continuing): ${docs.out.trim().slice(-300)}`);
    const res = await runChild(GRAPHIFY, ['update', '.']);
    const outLines = res.out.split('\n').filter((l) => l.trim() && !l.startsWith('Tip:'));
    const summary = outLines.find((l) => /Rebuilt:|unchanged|up to date|refus|fewer nodes|error/i.test(l)) ?? outLines.pop();
    log(`graphify update exit ${res.code} in ${Date.now() - t0} ms: ${summary ?? ''}`);
    rebuilding = false;
    // A mutation run that started mid-rebuild may have been indexed; rebuild after it ends.
    if (fs.existsSync(MUTATION_LOCK)) {
      pending = true;
      changed.add('(mutation run overlapped the rebuild)');
    }
    if (pending) schedule();
  }

  const onEvent = (dir) => (_event, filename) => {
    if (!filename) return;
    const relPath = dir ? path.join(dir, filename.toString()) : filename.toString();
    if (!isRelevant(relPath)) return;
    changed.add(relPath);
    pending = true;
    schedule();
  };

  const watchers = [];
  for (const dir of WATCH_DIRS) {
    if (!fs.existsSync(path.join(ROOT, dir))) continue;
    watchers.push(fs.watch(path.join(ROOT, dir), { recursive: true }, onEvent(dir)));
  }
  watchers.push(fs.watch(ROOT, { recursive: false }, onEvent('')));

  const shutdown = (sig) => {
    log(`received ${sig}; stopping`);
    for (const w of watchers) w.close();
    if (readPid() === process.pid) fs.rmSync(PID_FILE, { force: true });
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const cmd = process.argv[2];
const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (cmd === 'start') process.exit(await start());
  else if (cmd === 'stop') process.exit(await stop());
  else if (cmd === 'status') process.exit(status());
  else if (cmd === 'run') await runWatcher();
  else if (cmd === 'prune-generated-semantic') console.log(`pruned ${pruneGeneratedSemantic()} semantic node(s) from docs/generated/*.md`);
  else {
    console.error('Usage: node scripts/graphify-daemon.mjs start|stop|status|run|prune-generated-semantic');
    process.exit(1);
  }
}
