#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/graphify-daemon.mjs — Idempotent background watch daemon that keeps `graphify-out/graph.json` and `GRAPH_REPORT.md` current at zero LLM cost, paused while a mutation run holds `.mutation-lock.json`.
 * @scope Owns the `start | stop | status | run | prune-generated-semantic | prune-ignored` subcommands, `.graphify-watch.pid`, `.graphify-watch.log`, the debounced rebuild (`scripts/export-graph-docs.ts` then `graphify update .`), `compileIgnore` (the `.graphifyignore` matcher the watch filter `isRelevant` applies), `pruneGeneratedSemantic`, which keeps the machine-generated `docs/generated/*.md` indexes on the AST tier so `graphify update` re-scans them, `pruneIgnoredSources`, which drops nodes and edges whose source file `.graphifyignore` excludes, and the process checks `isProcZombie` and `isDaemon`.
 * @anti-scope Must never run LLM semantic extraction, never pass `--force` to graphify (the shrink guard stays armed), never rebuild while `.mutation-lock.json` exists, never let `status` delete `.graphify-watch.pid`, and never watch `node_modules/`, `dist/`, `graphify-out/` or dot-directories.
 * @invariants
 * - WHEN `start` is invoked while any `run` process of this checkout's script is alive (found in `/proc`, whether or not `.graphify-watch.pid` still names it), THE daemon SHALL report it, rewrite the pid file, and exit 0 without spawning a second watcher.
 * - WHEN `stop` is invoked, THE daemon SHALL terminate every `run` process of this checkout's script, not only the one the pid file names.
 * - WHEN a `run` process starts while another `run` of the same script with a lower pid is alive, THE daemon SHALL exit without watching.
 * - WHILE `.mutation-lock.json` exists, THE daemon SHALL queue file changes and SHALL rebuild once after the lock disappears.
 * - WHEN a lock appears during a rebuild, THE daemon SHALL rebuild again after the lock disappears so the graph never describes a mutated tree.
 * - WHEN a changed path matches `.graphifyignore` (last matching rule wins, `!` re-includes), THE daemon SHALL not schedule a rebuild for it; WHEN `.graphifyignore` itself changes, THE daemon SHALL reload it and rebuild.
 * - THE daemon SHALL serialise with git hooks through graphify's own `graphify-out/.rebuild.lock` flock, which `graphify update` blocks on.
 * - WHEN `EC_GRAPH_DEBOUNCE_MS` or `EC_GRAPH_LOCK_POLL_MS` is set to a positive integer, THE daemon SHALL use it as the debounce or mutation-lock poll interval and otherwise default to `3000` ms and `2000` ms.
 * - THE daemon SHALL set `GRAPHIFY_NO_AUTO_REFRESH=1` in every watcher, rebuild and child environment, overriding an inherited empty or `0` value, and SHALL place `~/.local/bin` before the Node directory on `PATH`.
 * - WHEN a pid is non-integer, non-positive, a zombie (`Z`) or dead (`X`) process, or its cmdline lacks this script's `run` invocation, THE daemon SHALL treat it as not running.
 * - THE `status` command SHALL be strictly read-only and SHALL never delete `.graphify-watch.pid`; `start` and `stop` SHALL remove a stale `.graphify-watch.pid`.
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
const SELF = fileURLToPath(import.meta.url);
const IGNORE_FILE = path.join(ROOT, '.graphifyignore');
const WATCH_DIRS = ['src', 'tests', 'scripts', 'docs', 'feasibility', 'bench', 'lessons'];
const ROOT_FILES = new Set(['README.md', 'package.json', 'tsconfig.json', '.graphifyignore']);
const IGNORED_SEGMENTS = new Set(['node_modules', 'dist', 'results', 'graphify-out', '.codegraph', '.mutation-backup']);
function envPositiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw !== undefined && /^[1-9]\d*$/.test(raw.trim())) {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return fallback;
}
const DEBOUNCE_MS = envPositiveInt('EC_GRAPH_DEBOUNCE_MS', 3000);
const LOCK_POLL_MS = envPositiveInt('EC_GRAPH_LOCK_POLL_MS', 2000);
const LOG_MAX_BYTES = 1_000_000;
// GRAPHIFY_BIN overrides the graphify executable (tests use a recording stub).
const GRAPHIFY = process.env.GRAPHIFY_BIN || 'graphify';
const ENV = { ...process.env, GRAPHIFY_NO_AUTO_REFRESH: '1', PATH: `${path.join(os.homedir(), '.local', 'bin')}:${path.dirname(process.execPath)}:${process.env.PATH ?? ''}` };

const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);

function readPid() {
  try {
    const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** True when `/proc/<pid>/stat` (or a synthetic proc dir) reports a Linux zombie (`Z`) or dead (`X`) state, even when `comm` holds spaces or parentheses. */
export function isProcZombie(pid, procDir = '/proc') {
  let stat;
  try {
    stat = fs.readFileSync(`${procDir}/${pid}/stat`, 'utf8');
  } catch {
    return false;
  }
  const rparen = stat.lastIndexOf(')');
  if (rparen === -1) return false;
  const state = stat.slice(rparen + 1).trimStart().split(/\s+/)[0];
  return state === 'Z' || state === 'X';
}

/** True when `pid` is a live watcher (`<this script> run`) of this checkout. */
export function isDaemon(pid, procDir = '/proc', selfPath = SELF) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (isProcZombie(pid, procDir)) return false;
  if (procDir === '/proc') {
    try {
      process.kill(pid, 0);
    } catch (err) {
      if (err.code !== 'EPERM') return false;
    }
  }
  let cmdline = '';
  try {
    cmdline = fs.readFileSync(`${procDir}/${pid}/cmdline`, 'utf8');
  } catch {
    return false;
  }
  return cmdline.includes(`${selfPath}\0run`);
}

/**
 * Every live watcher of this checkout, from the process table. The pid file alone is not enough:
 * it is gitignored state that `git clean -X` or another agent can delete while a watcher runs.
 */
function findDaemons() {
  let entries = [];
  try {
    entries = fs.readdirSync('/proc');
  } catch {
    const pid = readPid();
    return isDaemon(pid) ? [pid] : [];
  }
  return entries
    .filter((e) => /^\d+$/.test(e))
    .map(Number)
    .filter((pid) => pid !== process.pid && isDaemon(pid))
    .sort((a, b) => a - b);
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
  const running = findDaemons();
  if (running.length > 0) {
    const pid = running.includes(readPid()) ? readPid() : running[0];
    fs.writeFileSync(PID_FILE, `${pid}\n`);
    console.log(`graphify daemon already running (pid ${pid}); log: ${path.relative(ROOT, LOG_FILE)}`);
    if (running.length > 1) console.warn(`warning: ${running.length} watchers are running (pids ${running.join(', ')}); run npm run graph:daemon:stop, then start.`);
    return 0;
  }
  if (fs.existsSync(PID_FILE)) fs.rmSync(PID_FILE, { force: true });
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
  const pids = [...new Set([readPid(), ...findDaemons()].filter((pid) => isDaemon(pid)))];
  if (pids.length === 0) {
    fs.rmSync(PID_FILE, { force: true });
    console.log('graphify daemon is not running.');
    return 0;
  }
  const signal = (pid, sig) => {
    try {
      process.kill(-pid, sig);
    } catch {
      try {
        process.kill(pid, sig);
      } catch {}
    }
  };
  for (const pid of pids) signal(pid, 'SIGTERM');
  for (let i = 0; i < 50 && pids.some((pid) => isDaemon(pid)); i++) await new Promise((r) => setTimeout(r, 100));
  for (const pid of pids) if (isDaemon(pid)) signal(pid, 'SIGKILL');
  fs.rmSync(PID_FILE, { force: true });
  console.log(`graphify daemon stopped (pid ${pids.join(', ')}).`);
  return 0;
}

function status() {
  const running = findDaemons();
  console.log(`graphify daemon: ${running.length > 0 ? `RUNNING (pid ${running.join(', ')})` : 'STOPPED (start with: npm run graph:daemon:start)'}`);
  if (running.length > 1) console.log(`warning: ${running.length} watchers are running; run npm run graph:daemon:stop, then start.`);
  else if (running.length === 1 && readPid() !== running[0]) console.log('note: .graphify-watch.pid is missing or stale; npm run graph:daemon:start repairs it.');
  else if (running.length === 0 && fs.existsSync(PID_FILE)) console.log('note: .graphify-watch.pid is stale; npm run graph:daemon:start or stop removes it.');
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

/**
 * Drops every node whose `source_file` the ignore matcher excludes, every edge that touches one,
 * and every edge extracted from an excluded file. `graphify update` evicts the same records on its
 * next full rebuild; this makes the cleanup explicit and immediate, and touches nothing else.
 */
export function pruneIgnoredSources(graphPath = GRAPH_JSON, ignored = loadIgnore()) {
  const graph = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
  const key = Array.isArray(graph.links) ? 'links' : 'edges';
  const excluded = (file) => Boolean(file) && ignored(String(file).split('\\').join('/'));
  const drop = new Set(graph.nodes.filter((n) => excluded(n.source_file)).map((n) => n.id));
  const before = graph[key].length;
  graph.nodes = graph.nodes.filter((n) => !drop.has(n.id));
  graph[key] = graph[key].filter((e) => !drop.has(e.source) && !drop.has(e.target) && !excluded(e.source_file));
  const edges = before - graph[key].length;
  if (drop.size > 0 || edges > 0) {
    const tmp = `${graphPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(graph));
    fs.renameSync(tmp, graphPath);
  }
  return { nodes: drop.size, edges };
}

// ---------------------------------------------------------------------------
// .graphifyignore matcher and watch filter
// ---------------------------------------------------------------------------

function globToRegex(glob) {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') {
        out += '(?:.*/)?';
        i += 2;
      } else {
        out += '.*';
        i += 1;
      }
    } else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return out;
}

/**
 * Compiles gitignore-style rules into `(repoRelativePosixPath) => boolean` (true = ignored).
 * Supports `#` comments, `!` negation, trailing `/` directory rules, `*`, `?` and `**`. A rule
 * without an inner `/` matches at any depth; the last matching rule wins.
 */
export function compileIgnore(text) {
  const rules = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const negate = line.startsWith('!');
    if (negate) line = line.slice(1);
    line = line.replace(/\/+$/, '');
    const anchored = line.includes('/');
    line = line.replace(/^\//, '');
    if (!line) continue;
    const body = globToRegex(line);
    rules.push({ negate, rx: new RegExp(`${anchored ? '^' : '(?:^|/)'}${body}(?:/.*)?$`) });
  }
  return (relPath) => {
    let ignored = false;
    for (const r of rules) if (r.rx.test(relPath)) ignored = !r.negate;
    return ignored;
  };
}

function loadIgnore() {
  try {
    return compileIgnore(fs.readFileSync(IGNORE_FILE, 'utf8'));
  } catch {
    return () => false;
  }
}

let ignoreMatcher = loadIgnore();

export function isRelevant(relPath, ignored = ignoreMatcher) {
  if (!relPath) return false;
  const posix = relPath.split(path.sep).join('/');
  const parts = posix.split('/');
  const base = parts[parts.length - 1];
  if (parts.some((p) => IGNORED_SEGMENTS.has(p))) return false;
  if (base.startsWith('.mutation') || base.startsWith('.graphify-watch') || /\.tmp(\.\d+)?$|~$|\.swp$/.test(base)) return false;
  if (posix === '.graphifyignore') return true;
  if (ignored(posix)) return false;
  if (parts.length === 1) return ROOT_FILES.has(base);
  return !parts.some((p) => p.startsWith('.'));
}

// ---------------------------------------------------------------------------
// run (the watcher itself)
// ---------------------------------------------------------------------------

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
  const older = findDaemons().filter((pid) => pid < process.pid);
  if (older.length > 0) {
    log(`another watcher (pid ${older.join(', ')}) is already running; exiting`);
    process.exit(0);
  }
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
    if (relPath === '.graphifyignore') ignoreMatcher = loadIgnore();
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
  else if (cmd === 'prune-ignored') {
    const { nodes, edges } = pruneIgnoredSources();
    console.log(`pruned ${nodes} node(s) and ${edges} edge(s) whose source file .graphifyignore excludes`);
  }
  else {
    console.error('Usage: node scripts/graphify-daemon.mjs start|stop|status|run|prune-generated-semantic|prune-ignored');
    process.exit(1);
  }
}
