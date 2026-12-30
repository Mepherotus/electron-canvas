/**
 * @module tests/scripts/graph-pipeline.test.ts — Regression tests for the Graphify pipeline scripts: the `npm run graph:semantic` gate (`scripts/graph-semantic.mjs`) and the watch daemon (`scripts/graphify-daemon.mjs`).
 * @scope Runs both scripts in disposable repositories against a recording `graphify` stub (`GRAPHIFY_BIN`). Covers the gate's Claude Code firewall, mutation-lock pause, Gemini / Ollama / keyless paths, exit-code propagation and the pruning of `docs/generated/*.md` semantic nodes; the daemon's `.graphifyignore` matcher (`compileIgnore`), the `isRelevant` filter against the repository's real ignore file (workflow state and agent instructions excluded), `pruneGeneratedSemantic`, `pruneIgnoredSources`, idempotent start / status / stop including a lost pid file, and that it rebuilds on change, holds rebuilds while `.mutation-lock.json` exists and rebuilds once after the lock goes.
 * @anti-scope Must never call the real `graphify` or any LLM backend, and never start a daemon in this repository.
 * @invariants
 * - THE tests SHALL fail if `finalized` is reported after an empty extraction or with communities left unlabeled.
 * - THE tests SHALL fail if the pre-commit hook re-clusters a report that already covers the staged files.
 * - THE tests SHALL fail if an AST-only fallback looks like a semantic refresh, or if label carryover names a new cluster or reuses a name.
 * - THE tests SHALL fail if `graph:semantic` runs anything inside Claude Code, or touches the graph while a mutation lock exists.
 * - THE tests SHALL fail if the keyless path exits non-zero on success or calls `graphify extract` / `graphify label`.
 * - THE tests SHALL fail if a re-extracted document or a file deleted from disk blocks `merge`, or if a lost node of an unchanged file gets past the guard.
 * - THE tests SHALL fail if `agy` is spawned with no LLM work, on an unapproved model (default `gemini-helium-low`, `EC_GRAPH_MODEL` override, or fallback `gemini-3.8-flash-medium` / `gemini-helium-medium` when Flash is absent), with more than its exact output files writable, or if a run that wrote nothing exits 0.
 * - THE tests SHALL fail if the daemon rebuilds while `.mutation-lock.json` exists, or if a second watcher can start after the pid file is lost.
 * - THE daemon test SHALL use `EC_GRAPH_DEBOUNCE_MS=150` / `EC_GRAPH_LOCK_POLL_MS=100` env overrides and a type-free fixture TSX shim, keeping production debounce/poll defaults unchanged.
 * - THE tests SHALL fail if `docs/IMPLEMENTATION-LADDER.md`, `docs/audits/`, `AGENTS.md` or `CLAUDE.md` would trigger a rebuild.
 * @see ../../scripts/graph-semantic.mjs
 * @see ../../scripts/graphify-daemon.mjs
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, statSync, writeFileSync, utimesSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileIgnore, isRelevant, pruneGeneratedSemantic, pruneIgnoredSources } from '../../scripts/graphify-daemon.mjs';
import { childEnv, makeTmpRepo, waitFor, type TmpRepo } from './helpers/tmpRepo.js';

const SCRIPTS = ['scripts/graph-semantic.mjs', 'scripts/graphify-daemon.mjs', 'scripts/graph_update_steps.py', 'scripts/graph-refresh.sh'];

// Records each call as one line of arguments; STUB_FAIL=<subcommand> makes that subcommand exit 7.
const STUB = `#!/bin/sh
echo "$*" >> "$STUB_LOG"
[ -n "$STUB_FAIL" ] && [ "$1" = "$STUB_FAIL" ] && exit 7
exit 0
`;

// Fast fixture TSX shim: the fixture's export-graph-docs.ts is type-free, so Node imports it directly.
const TSX_STUB = `const target = process.argv[2];
if (!target) process.exit(1);
await import(new URL(target, 'file://' + process.cwd() + '/').href);
`;

// Records each pipeline step and writes the status file the real steps write.
const PYTHON_STUB = `#!/bin/sh
echo "py $2" >> "$STUB_LOG"
[ "$2" = "$STUB_FAIL" ] && exit 7
status=graphify-out/.graphify_update_status.json
case "$2" in
  prepare) echo "{\\"state\\":\\"prepared\\",\\"uncached\\":\${STUB_UNCACHED:-0},\\"unlabeled\\":\${STUB_UNLABELED:-0}}" > "$status" ;;
  merge) echo "{\\"state\\":\\"merged\\",\\"uncached\\":0,\\"unlabeled\\":\${STUB_UNLABELED:-0}}" > "$status" ;;
  finalize) echo '{"state":"labelled","uncached":0,"unlabeled":0}' > "$status" ;;
esac
exit 0
`;

// Records the call; STUB_AGY_WRITE=1 writes the file the requested section owes.
const AGY_STUB = `#!/bin/sh
if [ "$1" = "models" ]; then
  [ -n "$STUB_AGY_SIGNED_OUT" ] && { echo 'Error: Please sign in to view available models.' >&2; exit 1; }
  if [ -n "$STUB_AGY_MODELS" ]; then
    printf '%b\\n' "$STUB_AGY_MODELS"
  else
    echo 'gemini-helium-low	Gemini Helium (Low)'
    echo 'gemini-3.8-flash-medium	Gemini 3.8 Flash (Medium)'
  fi
  exit 0
fi
echo "agy $*" >> "$STUB_LOG"
model="$4"
if [ -n "$STUB_AGY_FAIL_MODEL" ] && [ "$model" = "$STUB_AGY_FAIL_MODEL" ]; then
  exit \${STUB_AGY_FAIL_EXIT:-5}
fi
if [ -n "$STUB_AGY_WRITE" ] && [ "$model" != "$STUB_AGY_EMPTY_MODEL" ]; then
  case "$2" in
    *Extract*) echo '{}' > graphify-out/.graphify_chunk_01.json ;;
    *Label*) echo '{}' > graphify-out/.graphify_labels_new.json ;;
  esac
fi
exit \${STUB_AGY_EXIT:-0}
`;

const agyCall = (root: string, section: string, files: string[], model = 'gemini-helium-low'): string =>
  `agy -p Read .agent/skills/graphify-update/SKILL.md and do only its ${section} section. Do not run any commands. --model ${model} --settings ${JSON.stringify({
    permissions: { allow: files.flatMap((f) => [`write_file(${f})`, `write_file(${join(root, f)})`]) },
  })}`;
const CHUNK = 'graphify-out/.graphify_chunk_01.json';
const LABELS_NEW = 'graphify-out/.graphify_labels_new.json';

const GRAPH = {
  nodes: [
    { id: 'gen_ast', source_file: 'docs/generated/WGSL-INDEX.md', _origin: 'ast' },
    { id: 'gen_sem', source_file: 'docs/generated/WGSL-INDEX.md', _origin: 'semantic' },
    { id: 'doc_sem', source_file: 'docs/architecture.md', _origin: 'semantic' },
  ],
  links: [
    { source: 'gen_ast', target: 'gen_sem' },
    { source: 'gen_ast', target: 'doc_sem' },
  ],
};

let repo: TmpRepo | null = null;
const spawnedDaemonPids = new Set<number>();

function killDaemonPid(pid: number): void {
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // ignore
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // ignore
  }
}

afterEach(() => {
  if (repo && existsSync(join(repo.root, '.graphify-watch.pid'))) {
    const rawPid = Number(readFileSync(join(repo.root, '.graphify-watch.pid'), 'utf8').trim());
    if (Number.isInteger(rawPid) && rawPid > 0) spawnedDaemonPids.add(rawPid);
  }
  if (repo && existsSync(join(repo.root, 'scripts/graphify-daemon.mjs'))) {
    spawnSync(process.execPath, [join(repo.root, 'scripts/graphify-daemon.mjs'), 'stop'], { cwd: repo.root, env: childEnv() });
  }
  for (const pid of spawnedDaemonPids) {
    killDaemonPid(pid);
  }
  spawnedDaemonPids.clear();
  repo?.cleanup();
  repo = null;
});

function setup(): { r: TmpRepo; log: string; env: (extra?: Record<string, string>) => NodeJS.ProcessEnv } {
  const r = makeTmpRepo({
    scripts: SCRIPTS,
    files: {
      'scripts/export-graph-docs.ts': "console.log('stub graph:docs');\n",
      'bin/graphify': STUB,
      'bin/python': PYTHON_STUB,
      'bin/agy': AGY_STUB,
      'graphify-out/graph.json': JSON.stringify(GRAPH),
      'node_modules/tsx/dist/cli.mjs': TSX_STUB,
      'node_modules/.bin/tsx': '#!/bin/sh\nexec node "$(dirname "$0")/../tsx/dist/cli.mjs" "$@"\n',
    },
  });
  for (const bin of ['graphify', 'python', 'agy']) chmodSync(join(r.root, 'bin', bin), 0o755);
  chmodSync(join(r.root, 'node_modules/.bin/tsx'), 0o755);
  repo = r;
  const log = join(r.root, 'stub.log');
  writeFileSync(log, '');
  return {
    r,
    log,
    // AGY_BIN points at nothing by default, so no test can reach a real agy on this machine.
    env: (extra = {}) =>
      childEnv({
        GRAPHIFY_BIN: join(r.root, 'bin/graphify'),
        GRAPHIFY_PYTHON: join(r.root, 'bin/python'),
        AGY_BIN: join(r.root, 'bin/no-agy'),
        STUB_LOG: log,
        ...extra,
      }),
  };
}

const calls = (log: string): string[] =>
  readFileSync(log, 'utf8')
    .split('\n')
    .filter((l) => l && l !== '--version');

describe('graph:semantic gate', () => {
  const run = (r: TmpRepo, env: NodeJS.ProcessEnv) =>
    spawnSync(process.execPath, [join(r.root, 'scripts/graph-semantic.mjs')], { cwd: r.root, env, encoding: 'utf8', timeout: 60_000 });

  it('blocks Claude Code with exit 1 before running anything', () => {
    const { r, log, env } = setup();
    for (const extra of [{ CLAUDECODE: '1' }, { CLAUDE_CODE_ENTRYPOINT: 'cli' }] as Record<string, string>[]) {
      const res = run(r, env(extra));
      expect(res.status).toBe(1);
      expect(res.stderr).toMatch(/\[graph:semantic\] BLOCKED: LLM semantic extraction is forbidden inside Claude Code/);
    }
    expect(readFileSync(log, 'utf8')).toBe('');
  });

  it('pauses with exit 0 and touches nothing while a mutation lock exists', () => {
    const { r, log, env } = setup();
    r.write('.mutation-lock.json', '{}');
    const res = run(r, env({ GEMINI_API_KEY: 'x' }));
    expect(res.status).toBe(0);
    expect(res.stdout).toMatch(/PAUSED: \.mutation-lock\.json is present/);
    expect(readFileSync(log, 'utf8')).toBe('');
    expect(JSON.parse(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8'))).toEqual(GRAPH);
  });

  it('keyless shell: zero-token sync only, exit 0, generated docs pruned', () => {
    const { r, log, env } = setup();
    const res = run(r, env());
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(res.stdout).toMatch(/No raw GEMINI_API_KEY/);
    expect(res.stdout).toMatch(/\/graphify-update/);
    expect(res.stdout).toMatch(/SEMANTIC REFRESH SKIPPED: agy is unavailable/);
    expect(JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_update_status.json'), 'utf8')).state).toBe('ast-only');
    expect(calls(log)).toEqual(['update .']);
    const ids = JSON.parse(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).nodes.map((n: { id: string }) => n.id);
    expect(ids).toEqual(['gen_ast', 'doc_sem']);
  });

  it('keyless shell propagates a failing graphify update', () => {
    const { r, env } = setup();
    expect(run(r, env({ STUB_FAIL: 'update' })).status).toBe(7);
  });

  it('Gemini key: extract, update, label --missing-only in order', () => {
    const { r, log, env } = setup();
    for (const key of ['GEMINI_API_KEY', 'GOOGLE_API_KEY']) {
      writeFileSync(log, '');
      const res = run(r, env({ [key]: 'x' }));
      expect(res.status, res.stdout + res.stderr).toBe(0);
      expect(calls(log)).toEqual(['extract . --backend gemini', 'update .', 'label . --missing-only --backend=gemini']);
    }
  });

  it('Ollama model: extract and label with the model', () => {
    const { r, log, env } = setup();
    const res = run(r, env({ GRAPHIFY_OLLAMA_MODEL: 'qwen3:8b' }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toEqual(['extract . --backend ollama --model qwen3:8b', 'update .', 'label . --missing-only --backend=ollama --model=qwen3:8b']);
  });

  it('stops at the first failing step and returns its status', () => {
    const { r, log, env } = setup();
    const res = run(r, env({ GEMINI_API_KEY: 'x', STUB_FAIL: 'extract' }));
    expect(res.status).toBe(7);
    expect(calls(log)).toEqual(['extract . --backend gemini']);
  });

  it('reports finalized on the key route, and only when every step passed', () => {
    const { r, env } = setup();
    expect(run(r, env({ GEMINI_API_KEY: 'x' })).stdout).toMatch(/finalized\./);
    const failing = setup();
    expect(run(failing.r, failing.env({ GEMINI_API_KEY: 'x', STUB_FAIL: 'extract' })).stdout).not.toMatch(/finalized\./);
  });

  it('never passes --no-viz or --force to graphify', () => {
    const { r, log, env } = setup();
    run(r, env({ GEMINI_API_KEY: 'x' }));
    run(r, env());
    expect(readFileSync(log, 'utf8')).not.toMatch(/--no-viz|--force/);
  });
});

describe('keyless semantic pipeline', () => {
  const agy = (r: TmpRepo): string => join(r.root, 'bin/agy');
  const stepRun = (r: TmpRepo, env: NodeJS.ProcessEnv, ...args: string[]) =>
    spawnSync(process.execPath, [join(r.root, 'scripts/graph-semantic.mjs'), ...args], { cwd: r.root, env, encoding: 'utf8', timeout: 30_000 });
  const status = (r: TmpRepo) => JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_update_status.json'), 'utf8'));

  it('finishes without agy when no file needs extraction and no community needs a name', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r) }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toEqual(['update .', 'py prepare', 'py merge', 'py finalize', 'cluster-only .']);
    expect(status(r).state).toBe('finalized');
  });

  it('drives merge and finalize itself around an Extract session', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_AGY_WRITE: '1' }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toEqual(['update .', 'py prepare', agyCall(r.root, 'Extract', [CHUNK]), 'py merge', 'py finalize', 'cluster-only .']);
    expect(status(r).state).toBe('finalized');
  });

  it('allows one chunk file per uncached file and no others', () => {
    const { r, log, env } = setup();
    stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '2', STUB_AGY_WRITE: '1' }));
    expect(calls(log)).toContain(agyCall(r.root, 'Extract', [CHUNK, 'graphify-out/.graphify_chunk_02.json']));
  });

  it('runs a Label session after the deterministic merge when only labels are missing', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNLABELED: '3', STUB_AGY_WRITE: '1' }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toEqual(['update .', 'py prepare', 'py merge', agyCall(r.root, 'Label', [LABELS_NEW]), 'py finalize', 'cluster-only .']);
  });

  it('runs both sessions in order when files and labels both need work', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_UNLABELED: '3', STUB_AGY_WRITE: '1' }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log).map((c) => c.split(' ').slice(0, 2).join(' ').replace(/^agy -p$/, 'agy'))).toEqual(['update .', 'py prepare', 'agy', 'py merge', 'agy', 'py finalize', 'cluster-only .']);
  });

  it('never requests broad permissions', () => {
    const { r, log, env } = setup();
    stepRun(r, env({ AGY_BIN: agy(r), STUB_UNLABELED: '3', STUB_AGY_WRITE: '1' }));
    const call = calls(log).find((c) => c.startsWith('agy')) ?? '';
    expect(call).not.toContain('--dangerously-skip-permissions');
    expect(call).not.toContain('--mode ');
    expect(call).not.toContain('*');
  });

  it('honors EC_GRAPH_MODEL when offered and falls back cleanly when requested override is absent', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_AGY_WRITE: '1', EC_GRAPH_MODEL: 'gemini-3.8-flash-medium' }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toContain(agyCall(r.root, 'Extract', [CHUNK], 'gemini-3.8-flash-medium'));

    const missing = setup();
    const fb = stepRun(missing.r, missing.env({ AGY_BIN: agy(missing.r), STUB_UNCACHED: '1', STUB_AGY_WRITE: '1', EC_GRAPH_MODEL: 'not-offered-model' }));
    expect(fb.status, fb.stdout + fb.stderr).toBe(0);
    expect(calls(missing.log)).toContain(agyCall(missing.r.root, 'Extract', [CHUNK], 'gemini-3.8-flash-medium'));
  });

  it('falls back from gemini-helium-low to gemini-3.8-flash-medium on Extract failure or empty Label output', () => {
    const ex = setup();
    const exRes = stepRun(ex.r, ex.env({ AGY_BIN: agy(ex.r), STUB_UNCACHED: '1', STUB_AGY_WRITE: '1', STUB_AGY_FAIL_MODEL: 'gemini-helium-low' }));
    expect(exRes.status, exRes.stdout + exRes.stderr).toBe(0);
    expect(status(ex.r).state).toBe('finalized');
    expect(calls(ex.log)).toEqual([
      'update .',
      'py prepare',
      agyCall(ex.r.root, 'Extract', [CHUNK], 'gemini-helium-low'),
      agyCall(ex.r.root, 'Extract', [CHUNK], 'gemini-3.8-flash-medium'),
      'py merge',
      'py finalize',
      'cluster-only .',
    ]);

    const lb = setup();
    const lbRes = stepRun(lb.r, lb.env({ AGY_BIN: agy(lb.r), STUB_UNLABELED: '3', STUB_AGY_WRITE: '1', STUB_AGY_EMPTY_MODEL: 'gemini-helium-low' }));
    expect(lbRes.status, lbRes.stdout + lbRes.stderr).toBe(0);
    expect(status(lb.r).state).toBe('finalized');
    expect(calls(lb.log)).toEqual([
      'update .',
      'py prepare',
      'py merge',
      agyCall(lb.r.root, 'Label', [LABELS_NEW], 'gemini-helium-low'),
      agyCall(lb.r.root, 'Label', [LABELS_NEW], 'gemini-3.8-flash-medium'),
      'py finalize',
      'cluster-only .',
    ]);
  });

  it('falls back from gemini-helium-low to gemini-helium-medium when gemini-3.8-flash-medium is absent from agy models', () => {
    const ex = setup();
    const models = 'gemini-helium-low\\tGemini Helium (Low)\\ngemini-helium-medium\\tGemini Helium (Medium)';
    const exRes = stepRun(ex.r, ex.env({ AGY_BIN: agy(ex.r), STUB_AGY_MODELS: models, STUB_UNCACHED: '1', STUB_AGY_WRITE: '1', STUB_AGY_FAIL_MODEL: 'gemini-helium-low' }));
    expect(exRes.status, exRes.stdout + exRes.stderr).toBe(0);
    expect(status(ex.r).state).toBe('finalized');
    expect(calls(ex.log)).toEqual([
      'update .',
      'py prepare',
      agyCall(ex.r.root, 'Extract', [CHUNK], 'gemini-helium-low'),
      agyCall(ex.r.root, 'Extract', [CHUNK], 'gemini-helium-medium'),
      'py merge',
      'py finalize',
      'cluster-only .',
    ]);

    const lb = setup();
    const lbRes = stepRun(lb.r, lb.env({ AGY_BIN: agy(lb.r), STUB_AGY_MODELS: models, STUB_UNLABELED: '3', STUB_AGY_WRITE: '1', STUB_AGY_EMPTY_MODEL: 'gemini-helium-low' }));
    expect(lbRes.status, lbRes.stdout + lbRes.stderr).toBe(0);
    expect(status(lb.r).state).toBe('finalized');
    expect(calls(lb.log)).toEqual([
      'update .',
      'py prepare',
      'py merge',
      agyCall(lb.r.root, 'Label', [LABELS_NEW], 'gemini-helium-low'),
      agyCall(lb.r.root, 'Label', [LABELS_NEW], 'gemini-helium-medium'),
      'py finalize',
      'cluster-only .',
    ]);
  });

  it('picks secondary Helium medium when gemini-helium-low is absent from agy models', () => {
    const { r, log, env } = setup();
    const models = 'gemini-helium-medium\\tGemini Helium (Medium)\\ngemini-3.8-flash-medium\\tGemini 3.8 Flash (Medium)';
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_AGY_WRITE: '1', STUB_AGY_MODELS: models }));
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(calls(log)).toContain(agyCall(r.root, 'Extract', [CHUNK], 'gemini-helium-medium'));
  });

  it.each([
    ['Extract', { STUB_UNCACHED: '1' }, ['update .', 'py prepare']],
    ['Label', { STUB_UNLABELED: '3' }, ['update .', 'py prepare', 'py merge']],
  ])('exits 1 and stops when %s writes nothing', (section, extra, before) => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), ...extra }));
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(new RegExp(`${section} wrote none of its files`));
    expect(calls(log).filter((c) => !c.startsWith('agy'))).toEqual(before);
  });

  it('skips the agy route and spawns no agy task while signed out', () => {
    const { r, log, env } = setup();
    const res = stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_AGY_SIGNED_OUT: '1' }));
    expect(res.stdout).toMatch(/SEMANTIC REFRESH SKIPPED: agy is unavailable \(agy is signed out\)/);
    expect(calls(log).filter((c) => c.startsWith('agy'))).toEqual([]);
  });

  it('propagates a failing agy', () => {
    const { r, env } = setup();
    expect(stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1', STUB_AGY_EXIT: '5' })).status).toBe(5);
  });

  it('prefers a configured key over agy', () => {
    const { r, log, env } = setup();
    expect(stepRun(r, env({ AGY_BIN: agy(r), GEMINI_API_KEY: 'x' })).status).toBe(0);
    expect(calls(log).some((c) => c.startsWith('agy'))).toBe(false);
  });

  it('prepare keeps generated indexes on the AST tier', () => {
    const { r, env } = setup();
    expect(stepRun(r, env(), '--step', 'prepare').status).toBe(0);
    const ids = JSON.parse(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).nodes.map((n: { id: string }) => n.id);
    expect(ids).toEqual(['gen_ast', 'doc_sem']);
  });

  it('--step merge stops for labels, and finalizes when none are missing', () => {
    const { r, log, env } = setup();
    expect(stepRun(r, env({ STUB_UNLABELED: '1' }), '--step', 'merge').status).toBe(0);
    expect(calls(log)).toEqual(['py merge']);
    writeFileSync(log, '');
    expect(stepRun(r, env(), '--step', 'merge').status).toBe(0);
    expect(calls(log)).toEqual(['py merge', 'py finalize', 'cluster-only .']);
    expect(status(r).state).toBe('finalized');
  });

  it('--step finalize stops at a failing step without claiming success', () => {
    const { r, env } = setup();
    const res = stepRun(r, env({ STUB_FAIL: 'cluster-only' }), '--step', 'finalize');
    expect(res.status).toBe(7);
    expect(status(r).state).toBe('labelled');
  });

  it('logs paths, exit codes and child stderr for later audits', () => {
    const { r, env } = setup();
    expect(stepRun(r, env({ AGY_BIN: agy(r), STUB_FAIL: 'update' })).status).toBe(7);
    const text = readFileSync(join(r.root, 'graphify-out/.graphify_semantic.log'), 'utf8');
    expect(text).toContain(`PATH=${join(homedir(), '.local', 'bin')}:`);
    expect(text).toContain(`graphify: ${join(r.root, 'bin/graphify')}`);
    expect(text).toContain('$ graphify update .');
    expect(text).toContain('exit 7');
    expect(text).toContain('gate exit 7');
  });

  it('logs why agy is unavailable', () => {
    const { r, env } = setup();
    stepRun(r, env());
    expect(readFileSync(join(r.root, 'graphify-out/.graphify_semantic.log'), 'utf8')).toMatch(/agy unavailable: /);
  });

  it('writes no log while a guard stops the run', () => {
    const { r, env } = setup();
    stepRun(r, env({ CLAUDECODE: '1' }));
    writeFileSync(join(r.root, '.mutation-lock.json'), '{}');
    stepRun(r, env());
    expect(existsSync(join(r.root, 'graphify-out/.graphify_semantic.log'))).toBe(false);
  });

  it('keeps the log bounded', () => {
    const { r, env } = setup();
    writeFileSync(join(r.root, 'graphify-out/.graphify_semantic.log'), 'x'.repeat(300 * 1024));
    stepRun(r, env());
    expect(statSync(join(r.root, 'graphify-out/.graphify_semantic.log')).size).toBeLessThan(140 * 1024);
  });

  it('rejects an unknown step', () => {
    const { r, log, env } = setup();
    expect(stepRun(r, env(), '--step', 'nope').status).toBe(2);
    expect(calls(log)).toEqual([]);
  });

  it('keeps both guards on every step', () => {
    const { r, log, env } = setup();
    for (const name of ['prepare', 'merge', 'finalize']) {
      expect(stepRun(r, env({ CLAUDECODE: '1' }), '--step', name).status).toBe(1);
    }
    writeFileSync(join(r.root, '.mutation-lock.json'), '{}');
    for (const name of ['prepare', 'merge', 'finalize']) {
      expect(stepRun(r, env(), '--step', name).status).toBe(0);
    }
    expect(stepRun(r, env({ AGY_BIN: agy(r), STUB_UNCACHED: '1' })).status).toBe(0);
    expect(calls(log)).toEqual([]);
  });
});

// A stand-in for the Graphify package that keeps both guard rules that matter: to_json refuses when a saved semantic node is missing or the node count falls.
const FAKE_GRAPHIFY: Record<string, string> = {
  'graphify/__init__.py': '',
  'graphify/build.py': `
import json
class G:
    def __init__(self, ids): self.ids = ids
    def number_of_nodes(self): return len(self.ids)
    def number_of_edges(self): return 0
def build_merge(chunks, graph_path, prune_sources, root, directed):
    saved = json.load(open(graph_path))['nodes']
    fresh = [n['id'] for n in chunks[0]['nodes']]
    gone = {n['source_file'] for n in chunks[0]['nodes']} | set(prune_sources or [])
    if 'DROP_UNCHANGED' in __import__('os').environ: gone.add('docs/keep.md')
    if 'DROP_LIVE_AST' in __import__('os').environ: gone.add('scripts/a.ts')
    return G([n['id'] for n in saved if n.get('source_file') not in gone] + fresh)
`,
  'graphify/cache.py': 'def save_semantic_cache(*a, **k): return 1\n',
  'graphify/cli.py': 'def _stamped_manifest_files(files, extraction, root, partial_source_files=None): return files\n',
  'graphify/cluster.py': `
def cluster(graph): return {0: graph.ids}
def remap_communities_to_previous(communities, previous): return communities
def community_member_sigs(communities): return {}
`,
  'graphify/detect.py': 'def save_manifest(*a, **k): pass\n',
  'graphify/export.py': `
import json, sys
def to_json(graph, communities, path, community_labels=None):
    saved = json.load(open(path))['nodes']
    missing = [n['id'] for n in saved if n.get('_origin') != 'ast' and n['id'] not in graph.ids]
    if missing:
        print('Refusing to overwrite', missing, file=sys.stderr)
        return False
    if graph.number_of_nodes() < len(saved):
        print('Refusing to overwrite', graph.number_of_nodes(), len(saved), file=sys.stderr)
        return False
    json.dump({'nodes': [{'id': i, 'community': 0} for i in graph.ids], 'links': []}, open(path, 'w'))
    return True
`,
};

describe('merge with replaced documents', () => {
  const SAVED = [
    { id: 'code_ast', source_file: 'scripts/a.ts', _origin: 'ast', community: 0 },
    { id: 'readme_old', source_file: 'README.md', _origin: 'semantic', community: 0 },
    { id: 'keep_doc', source_file: 'docs/keep.md', _origin: 'semantic', community: 0 },
    { id: 'gone_doc', source_file: 'docs/gone.md', _origin: 'semantic', community: 0 },
  ];
  const prepared = (deleted: string[] = []): TmpRepo => {
    const { r } = setup();
    for (const [file, text] of Object.entries(FAKE_GRAPHIFY)) r.write(file, text);
    r.write('README.md', '# changed\n');
    r.write('graphify-out/graph.json', JSON.stringify({ nodes: SAVED, links: [] }));
    r.write('graphify-out/.graphify_uncached.txt', 'README.md');
    r.write('graphify-out/.graphify_incremental.json', JSON.stringify({ files: {}, new_files: { document: ['README.md'] }, deleted_files: deleted }));
    r.write(
      'graphify-out/.graphify_chunk_01.json',
      JSON.stringify({ nodes: [{ id: 'readme_new', label: 'New', source_file: 'README.md' }], edges: [], coverage: { 'README.md': 1 } }),
    );
    return r;
  };
  const merge = (r: TmpRepo, extra: Record<string, string> = {}) =>
    spawnSync('python3', ['scripts/graph_update_steps.py', 'merge'], { cwd: r.root, env: { ...process.env, PYTHONPATH: r.root, ...extra }, encoding: 'utf8' });
  const ids = (r: TmpRepo): string[] => JSON.parse(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).nodes.map((n: { id: string }) => n.id);

  it('accepts new node ids for a re-extracted document', () => {
    const r = prepared();
    const res = merge(r);
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(res.stdout).toMatch(/retired 1 saved node/);
    expect(ids(r).sort()).toEqual(['code_ast', 'gone_doc', 'keep_doc', 'readme_new']);
  });

  it('accepts the removal of a deleted document', () => {
    const r = prepared(['docs/gone.md']);
    const res = merge(r);
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(ids(r).sort()).toEqual(['code_ast', 'keep_doc', 'readme_new']);
  });

  describe('with an AST file listed in deleted_files', () => {
    // Two nodes, so the one new node from the re-extracted README cannot hide the loss from the count rule.
    const GONE_AST = ['gone_ast', 'gone_ast_2'].map((id) => ({ id, source_file: 'scripts/gone.ts', _origin: 'ast', community: 0 }));
    const LIVE_AST = { id: 'code_ast_2', source_file: 'scripts/a.ts', _origin: 'ast', community: 0 };
    const withAstFile = (): TmpRepo => {
      const r = prepared(['scripts/gone.ts']);
      r.write('graphify-out/graph.json', JSON.stringify({ nodes: [...SAVED, LIVE_AST, ...GONE_AST], links: [] }));
      return r;
    };

    it('retires its AST nodes when the file is gone from disk', () => {
      const r = withAstFile();
      const res = merge(r);
      expect(res.status, res.stdout + res.stderr).toBe(0);
      expect(ids(r).sort()).toEqual(['code_ast', 'code_ast_2', 'gone_doc', 'keep_doc', 'readme_new']);
    });

    it('refuses and restores graph.json when the file is still on disk', () => {
      const r = withAstFile();
      r.write('scripts/gone.ts', 'export const alive = 1;\n');
      const before = readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8');
      const res = merge(r);
      expect(res.status).toBe(1);
      expect(res.stdout).toMatch(/refused to shrink/);
      expect(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).toBe(before);
    });

    it('refuses and restores graph.json when a live AST file loses nodes alongside the deletion', () => {
      const r = withAstFile();
      const before = readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8');
      const res = merge(r, { DROP_LIVE_AST: '1' });
      expect(res.status).toBe(1);
      expect(res.stdout).toMatch(/refused to shrink/);
      expect(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).toBe(before);
    });
  });

  it('still refuses to lose a node of an unchanged file, and restores graph.json', () => {
    const r = prepared();
    const before = readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8');
    const res = merge(r, { DROP_UNCHANGED: '1' });
    expect(res.status).toBe(1);
    expect(res.stdout).toMatch(/refused to shrink/);
    expect(readFileSync(join(r.root, 'graphify-out/graph.json'), 'utf8')).toBe(before);
  });

  it('exits 1 and keeps the saved nodes when extraction produced nothing', () => {
    const r = prepared();
    r.write('graphify-out/.graphify_chunk_01.json', JSON.stringify({ nodes: [], edges: [] }));
    r.write('graphify-out/.graphify_chunk_02.json', JSON.stringify({ nodes: [], edges: [] }));
    const res = merge(r);
    expect(res.status).toBe(1);
    expect(res.stdout).toMatch(/extraction produced no nodes/);
    expect(ids(r)).toEqual(SAVED.map((n) => n.id));
  });

  it('warns and continues when only some uncached files got nodes', () => {
    const r = prepared();
    r.write('graphify-out/.graphify_uncached.txt', 'README.md\ndocs/empty.md');
    const res = merge(r);
    expect(res.status, res.stdout + res.stderr).toBe(0);
    expect(res.stdout).toMatch(/no nodes for 1 of 2 file\(s\): docs\/empty\.md/);
  });
});

describe('pre-commit hook and the graph report', () => {
  const STAMPED = '- Built from commit: abc\n';
  const hook = (r: TmpRepo, log: string, withGraphify: boolean) =>
    spawnSync('sh', ['scripts/graph-refresh.sh', 'pre-commit'], {
      cwd: r.root,
      encoding: 'utf8',
      env: childEnv({
        HOME: r.root,
        STUB_LOG: log,
        PATH: `${withGraphify ? `${join(r.root, 'bin')}:` : ''}${dirname(process.execPath)}:/usr/bin:/bin`,
      }),
    });
  const repo = (): { r: TmpRepo; log: string; stage: (...files: string[]) => void; report: () => string; age: (file: string, seconds: number) => void } => {
    const { r, log } = setup();
    r.write('.gitignore', 'node_modules\n');
    r.write('graphify-out/GRAPH_REPORT.md', STAMPED);
    r.write('src/a.ts', 'export const a = 1;\n');
    r.write('docs/logs/WORKER-LOG.md', 'log\n');
    r.commit('base');
    writeFileSync(log, '');
    return {
      r,
      log,
      stage: (...files) => void spawnSync('git', ['add', ...files], { cwd: r.root }),
      report: () => readFileSync(join(r.root, 'graphify-out/GRAPH_REPORT.md'), 'utf8'),
      age: (file, seconds) => {
        const at = new Date(Date.now() - seconds * 1000);
        utimesSync(join(r.root, file), at, at);
      },
    };
  };

  it('restamps a staged report without graphify and never re-clusters it', () => {
    const { r, log, stage, report, age } = repo();
    r.write('graphify-out/GRAPH_REPORT.md', `${STAMPED}labelled\n`);
    r.write('src/a.ts', 'export const a = 2;\n');
    r.write('docs/logs/WORKER-LOG.md', 'written after the graph refresh\n');
    age('src/a.ts', 60);
    stage('graphify-out/GRAPH_REPORT.md', 'src/a.ts', 'docs/logs/WORKER-LOG.md');
    expect(hook(r, log, true).status).toBe(0);
    expect(calls(log)).toEqual([]);
    expect(report()).toMatch(/Built by the pre-commit hook/);
    expect(report()).toContain('labelled');
  });

  it('rebuilds when a staged indexed file is newer than the graph', () => {
    const { r, log, stage, age } = repo();
    r.write('graphify-out/GRAPH_REPORT.md', `${STAMPED}labelled\n`);
    r.write('src/a.ts', 'export const a = 2;\n');
    age('graphify-out/graph.json', 60);
    stage('graphify-out/GRAPH_REPORT.md', 'src/a.ts');
    expect(hook(r, log, true).status).toBe(0);
    expect(calls(log)).toEqual(['update .']);
  });

  it('leaves an unstaged report alone where graphify is not visible', () => {
    const { r, log, stage, report } = repo();
    r.write('src/a.ts', 'export const a = 2;\n');
    stage('src/a.ts');
    expect(hook(r, log, false).status).toBe(0);
    expect(report()).toBe(STAMPED);
  });

  const stagedFiles = (r: TmpRepo): string[] =>
    (spawnSync('git', ['diff', '--cached', '--name-only'], { cwd: r.root, encoding: 'utf8' }).stdout ?? '')
      .trim()
      .split('\n')
      .filter(Boolean);

  const setupRoadmapHook = (r: TmpRepo, tsxBehavior: string): void => {
    r.write('scripts/roadmap.ts', '// stub\n');
    r.write('docs/ladder/INDEX.md', '# index\n');
    r.write('docs/ROADMAP.md', 'old roadmap\n');
    r.write('README.md', 'old readme\n');
    const tsxPath = join(r.root, 'node_modules/.bin/tsx');
    r.write('node_modules/.bin/tsx', `#!/bin/sh\n${tsxBehavior}\n`);
    chmodSync(tsxPath, 0o755);
  };

  it('treats docs/ROADMAP.md as OUTSIDE_GRAPH and skips graphify update', () => {
    const { r, log, stage, report } = repo();
    r.write('docs/ROADMAP.md', 'new roadmap\n');
    r.commit('with roadmap');
    writeFileSync(log, '');
    r.write('docs/ROADMAP.md', 'updated roadmap\n');
    stage('docs/ROADMAP.md');
    expect(hook(r, log, true).status).toBe(0);
    expect(calls(log)).toEqual([]);
    expect(report()).toBe(STAMPED);
  });

  it('refreshes and stages roadmap + clean README after report restamp when docs/ladder/ is staged', () => {
    const { r, log, stage, report } = repo();
    setupRoadmapHook(
      r,
      'if [ "$1" = "scripts/roadmap.ts" ]; then echo "new roadmap" > docs/ROADMAP.md; echo "new readme" > README.md; fi; exit 0',
    );
    r.commit('with roadmap fixture');
    writeFileSync(log, '');
    r.write('graphify-out/GRAPH_REPORT.md', `${STAMPED}labelled\n`);
    r.write('docs/ladder/INDEX.md', '# index updated\n');
    stage('graphify-out/GRAPH_REPORT.md', 'docs/ladder/INDEX.md');
    const res = hook(r, log, true);
    expect(res.status, res.stderr).toBe(0);
    expect(calls(log)).toEqual([]);
    expect(report()).toMatch(/Built by the pre-commit hook/);
    expect(stagedFiles(r)).toContain('docs/ROADMAP.md');
    expect(stagedFiles(r)).toContain('README.md');
  });

  it('does not stage README.md when it has unstaged hand edits', () => {
    const { r, log, stage } = repo();
    setupRoadmapHook(
      r,
      'if [ "$1" = "scripts/roadmap.ts" ]; then echo "new roadmap" > docs/ROADMAP.md; fi; exit 0',
    );
    r.commit('with roadmap fixture');
    writeFileSync(log, '');
    r.write('README.md', 'unstaged hand edit\n');
    r.write('docs/ladder/INDEX.md', '# index updated\n');
    stage('docs/ladder/INDEX.md');
    const res = hook(r, log, false);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stderr).toContain('README.md has unstaged edits; skipping git add README.md');
    expect(stagedFiles(r)).toContain('docs/ROADMAP.md');
    expect(stagedFiles(r)).not.toContain('README.md');
  });

  it('warns, stages nothing, and exits 0 when roadmap.ts fails', () => {
    const { r, log, stage } = repo();
    setupRoadmapHook(
      r,
      'if [ "$1" = "scripts/roadmap.ts" ]; then echo "new roadmap" > docs/ROADMAP.md; exit 1; fi; exit 0',
    );
    r.commit('with roadmap fixture');
    writeFileSync(log, '');
    r.write('docs/ladder/INDEX.md', '# index updated\n');
    stage('docs/ladder/INDEX.md');
    const res = hook(r, log, false);
    expect(res.status, res.stderr).toBe(0);
    expect(res.stderr).toContain('roadmap export failed; committing without refreshing it');
    expect(stagedFiles(r)).not.toContain('docs/ROADMAP.md');
    expect(stagedFiles(r)).not.toContain('README.md');
  });
});

describe('label carryover', () => {
  type Node = { id: string; label: string; community: number };
  const nodes = (prefix: string, count: number, community: number): Node[] =>
    Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i}`, label: `${prefix} ${i}`, community }));
  const python = (r: TmpRepo, code: string) =>
    spawnSync('python3', ['-c', `import sys; sys.path.insert(0, 'scripts'); import graph_update_steps as s; ${code}`], { cwd: r.root, encoding: 'utf8' });
  const prepared = (graphNodes: Node[], labels: Record<string, string>, recorded: Record<string, string>): TmpRepo => {
    const { r } = setup();
    writeFileSync(join(r.root, 'graphify-out/graph.json'), JSON.stringify({ nodes: graphNodes, links: [] }));
    writeFileSync(join(r.root, 'graphify-out/.graphify_labels.json'), JSON.stringify(labels));
    writeFileSync(join(r.root, 'graphify-out/.graphify_node_labels.json'), JSON.stringify(recorded));
    return r;
  };
  const labelsOf = (r: TmpRepo) => JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_labels.json'), 'utf8'));
  const named = (prefix: string, count: number, name: string): Record<string, string> =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i}`, name]));

  it('restores a renumbered community that kept its nodes', () => {
    const r = prepared(nodes('a', 5, 9), {}, named('a', 5, 'Alpha'));
    expect(python(r, 's.carry_labels()').status).toBe(0);
    expect(labelsOf(r)).toEqual({ 9: 'Alpha' });
  });

  it('applies the 60 percent line and leaves other communities for the LLM', () => {
    const atLine = prepared(nodes('a', 5, 1), {}, named('a', 3, 'Alpha'));
    python(atLine, 's.carry_labels()');
    expect(labelsOf(atLine)).toEqual({ 1: 'Alpha' });
    atLine.cleanup();
    repo = null;
    const below = prepared(nodes('a', 5, 1), {}, named('a', 2, 'Alpha'));
    python(below, 's.carry_labels()');
    expect(labelsOf(below)).toEqual({});
  });

  it('gives a split community name only to the larger part', () => {
    const r = prepared([...nodes('a', 3, 1), ...nodes('b', 6, 2)], {}, { ...named('a', 3, 'Alpha'), ...named('b', 6, 'Alpha') });
    python(r, 's.carry_labels()');
    expect(labelsOf(r)).toEqual({ 2: 'Alpha' });
  });

  it('never replaces a label or reuses a name held by another community', () => {
    const r = prepared([...nodes('a', 4, 1), ...nodes('b', 4, 2)], { 1: 'Kept', 2: 'Alpha' }, { ...named('a', 4, 'Other'), ...named('b', 4, 'Other') });
    python(r, 's.carry_labels()');
    expect(labelsOf(r)).toEqual({ 1: 'Kept', 2: 'Alpha' });
    const clash = prepared([...nodes('a', 4, 1), ...nodes('b', 4, 2)], { 1: 'Alpha' }, named('b', 4, 'Alpha'));
    python(clash, 's.carry_labels()');
    expect(labelsOf(clash)).toEqual({ 1: 'Alpha' });
  });

  it('skips communities below the labelling size', () => {
    const r = prepared(nodes('a', 2, 1), {}, named('a', 2, 'Alpha'));
    python(r, 's.carry_labels()');
    expect(labelsOf(r)).toEqual({});
  });

  it('records curated names but not hub fallback names', () => {
    const r = prepared([...nodes('a', 3, 1), ...nodes('b', 3, 2)], { 1: 'Curated', 2: 'b 0' }, {});
    expect(python(r, 's.record_node_labels()').status).toBe(0);
    const recorded = JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_node_labels.json'), 'utf8'));
    expect(recorded).toEqual(named('a', 3, 'Curated'));
  });

  it.each([
    ['writes nothing useful', {}, 1, 'labels', 2],
    ['labels only some communities', { 1: 'First' }, 1, 'labels', 1],
    ['labels every community', { 1: 'First', 2: 'Second' }, 0, 'labelled', 0],
  ])('finalize when the Label session %s', (_name, fresh, code, state, unlabeled) => {
    const r = prepared([...nodes('a', 3, 1), ...nodes('b', 3, 2)], {}, {});
    for (const [file, text] of Object.entries(FAKE_GRAPHIFY)) r.write(file, text);
    r.write('graphify-out/.graphify_labels_new.json', JSON.stringify(fresh));
    expect(python(r, 's.finalize()').status).toBe(code);
    const saved = JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_update_status.json'), 'utf8'));
    expect(saved).toMatchObject({ state, unlabeled });
  });

  it('treats a name taken from a member file as a hub fallback', () => {
    const graphNodes = nodes('a', 3, 1).map((n) => ({ ...n, source_file: 'scripts/ladder.ts' }));
    const r = prepared(graphNodes, { 1: 'ladder.ts' }, {});
    python(r, 's.record_node_labels()');
    expect(JSON.parse(readFileSync(join(r.root, 'graphify-out/.graphify_node_labels.json'), 'utf8'))).toEqual({});
  });
});

describe('graphify daemon', () => {
  it('isRelevant (repository .graphifyignore) watches code and stable docs only', () => {
    const watched = ['src/sim/world.ts', 'tests/a.test.ts', 'scripts/ladder.ts', 'scripts/graphify-daemon.mjs', 'docs/adr/0001.md', 'docs/architecture.md', 'docs/UI-UX-SPEC.md', 'docs/generated/WGSL-INDEX.md', 'README.md', '.graphifyignore'];
    for (const p of watched) expect(isRelevant(p), p).toBe(true);
    const skipped = [
      'docs/IMPLEMENTATION-LADDER.md', 'docs/ladder/INDEX.md', 'docs/ladder/phases/7A.md', 'docs/ROADMAP.md', 'docs/audits/7A-mutants.json', 'docs/audits/7A-mutation-report.json', 'docs/logs/WORKER-LOG.md',
      'docs/EXTERNAL-ELEPHANT-WORKFLOW.md', 'docs/AGENT-COMMANDS.md', 'docs/ELEPHANT-LADDER-DOGFOOD-LOG.md', 'artifacts/elephant-pack-6B.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md',
      '.agents/plugins/electron-canvas/rules/AGENTS.md', '.agent/skills/x/SKILL.md', '.claude/settings.json',
      '.mutation-lock.json', '.mutation-backup/x.orig', '.graphify-watch.log', '.graphify-watch.pid', 'node_modules/a/b.js', 'dist/app.js', '_site/probe.md', '_site/index.html', 'graphify-out/graph.json',
      'src/a.ts.tmp.123', 'src/.hidden/a.ts', 'src/types.d.ts', 'LICENSE', 'feasibility/results/q.json', 'feasibility/run.ts', 'lessons/l01.json', '',
    ];
    for (const p of skipped) expect(isRelevant(p), p).toBe(false);
  });

  it('pruneIgnoredSources drops legacy and split ladder paths alongside ignored docs', () => {
    const { r } = setup();
    const graphPath = join(r.root, 'graphify-out/graph.json');
    writeFileSync(
      graphPath,
      JSON.stringify({
        nodes: [
          { id: 'legacy', source_file: 'docs/IMPLEMENTATION-LADDER.md', _origin: 'semantic' },
          { id: 'idx', source_file: 'docs/ladder/INDEX.md', _origin: 'semantic' },
          { id: 'ph', source_file: 'docs/ladder/phases/7A.md', _origin: 'semantic' },
          { id: 'keep', source_file: 'docs/architecture.md', _origin: 'semantic' },
        ],
        links: [
          { source: 'idx', target: 'keep' },
          { source: 'ph', target: 'keep' },
        ],
      }),
    );
    const ignored = compileIgnore('**/IMPLEMENTATION-LADDER.md\ndocs/ladder/\n');
    expect(pruneIgnoredSources(graphPath, ignored)).toEqual({ nodes: 3, edges: 2 });
    const g = JSON.parse(readFileSync(graphPath, 'utf8'));
    expect(g.nodes.map((n: { id: string }) => n.id)).toEqual(['keep']);
    expect(g.links).toEqual([]);
  });

  it('compileIgnore follows gitignore rules: depth, directories, globs, negation, last rule wins', () => {
    const ignored = compileIgnore(['# comment', '', '*.mjs', '!scripts/*.mjs', 'docs/audits/', '**/AGENTS.md', 'build/', 'a?c.txt', 'src/**/gen.ts'].join('\n'));
    expect(ignored('tools/x.mjs')).toBe(true);
    expect(ignored('scripts/x.mjs')).toBe(false);
    expect(ignored('scripts/sub/x.mjs')).toBe(true); // `*` does not cross `/`
    expect(ignored('docs/audits/7A-mutants.json')).toBe(true);
    expect(ignored('docs/audits')).toBe(true);
    expect(ignored('other/docs/audits/x')).toBe(false); // an inner `/` anchors the rule at the root
    expect(ignored('AGENTS.md')).toBe(true);
    expect(ignored('.agents/plugins/rules/AGENTS.md')).toBe(true);
    expect(ignored('pkg/build/out.js')).toBe(true); // no inner `/`: any depth
    expect(ignored('abc.txt')).toBe(true);
    expect(ignored('abbc.txt')).toBe(false);
    expect(ignored('src/a/b/gen.ts')).toBe(true);
    expect(ignored('src/gen.ts')).toBe(true);
    expect(ignored('src/sim/world.ts')).toBe(false);
  });

  it('pruneIgnoredSources drops excluded nodes, their edges and edges extracted from excluded files', () => {
    const { r } = setup();
    const graphPath = join(r.root, 'graphify-out/graph.json');
    writeFileSync(
      graphPath,
      JSON.stringify({
        nodes: [
          { id: 'code', source_file: 'src/a.ts' },
          { id: 'code2', source_file: 'src/b.ts' },
          { id: 'ladder', source_file: 'docs/IMPLEMENTATION-LADDER.md' },
          { id: 'agents', source_file: 'AGENTS.md' },
        ],
        links: [
          { source: 'code', target: 'code2', source_file: 'src/a.ts', confidence: 'INFERRED' },
          { source: 'ladder', target: 'code', source_file: 'docs/IMPLEMENTATION-LADDER.md' },
          { source: 'code', target: 'code2', source_file: 'docs/audits/7A-mutants.json' },
          { source: 'agents', target: 'code2' },
        ],
      }),
    );
    const ignored = compileIgnore('**/IMPLEMENTATION-LADDER.md\ndocs/audits/\n**/AGENTS.md\n');
    expect(pruneIgnoredSources(graphPath, ignored)).toEqual({ nodes: 2, edges: 3 });
    const g = JSON.parse(readFileSync(graphPath, 'utf8'));
    expect(g.nodes.map((n: { id: string }) => n.id)).toEqual(['code', 'code2']);
    expect(g.links).toEqual([{ source: 'code', target: 'code2', source_file: 'src/a.ts', confidence: 'INFERRED' }]);
    expect(pruneIgnoredSources(graphPath, ignored)).toEqual({ nodes: 0, edges: 0 });
  });

  it('pruneGeneratedSemantic drops only semantic nodes of docs/generated and their edges', () => {
    const { r } = setup();
    const graphPath = join(r.root, 'graphify-out/graph.json');
    expect(pruneGeneratedSemantic(graphPath)).toBe(1);
    const g = JSON.parse(readFileSync(graphPath, 'utf8'));
    expect(g.nodes.map((n: { id: string }) => n.id)).toEqual(['gen_ast', 'doc_sem']);
    expect(g.links).toEqual([{ source: 'gen_ast', target: 'doc_sem' }]);
    expect(pruneGeneratedSemantic(graphPath)).toBe(0);
  });

  it('start is idempotent; status and stop report and clean up', () => {
    const { r, env } = setup();
    const daemon = (cmd: string) =>
      spawnSync(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), cmd], { cwd: r.root, env: env(), encoding: 'utf8', timeout: 30_000 });
    expect(daemon('start').stdout).toMatch(/graphify daemon started \(pid \d+\)/);
    const pid = readFileSync(join(r.root, '.graphify-watch.pid'), 'utf8').trim();
    expect(daemon('start').stdout).toMatch(new RegExp(`already running \\(pid ${pid}\\)`));
    expect(daemon('status').stdout).toMatch(/RUNNING/);
    expect(daemon('stop').stdout).toMatch(/stopped/);
    expect(existsSync(join(r.root, '.graphify-watch.pid'))).toBe(false);
    expect(daemon('status').stdout).toMatch(/STOPPED/);
  }, 60_000);

  it('never starts a second watcher when the pid file is lost, and stop finds the orphan', async () => {
    const { r, env } = setup();
    const daemon = (cmd: string) =>
      spawnSync(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), cmd], { cwd: r.root, env: env(), encoding: 'utf8', timeout: 30_000 });
    const self = join(r.root, 'scripts/graphify-daemon.mjs');
    const watchers = (): string[] =>
      spawnSync('pgrep', ['-f', `${self} run`], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);

    expect(daemon('start').status).toBe(0);
    const pid = readFileSync(join(r.root, '.graphify-watch.pid'), 'utf8').trim();
    const numericPid = Number(pid);
    spawnedDaemonPids.add(numericPid);
    try {
      rmSync(join(r.root, '.graphify-watch.pid'));
      expect(daemon('status').stdout).toMatch(new RegExp(`RUNNING \\(pid ${pid}\\)`));
      expect(daemon('start').stdout).toMatch(new RegExp(`already running \\(pid ${pid}\\)`));
      expect(readFileSync(join(r.root, '.graphify-watch.pid'), 'utf8').trim()).toBe(pid);
      expect(watchers()).toEqual([pid]);

      rmSync(join(r.root, '.graphify-watch.pid'));
      expect(daemon('stop').stdout).toMatch(new RegExp(`stopped \\(pid ${pid}\\)`));
      killDaemonPid(numericPid);
      expect(await waitFor(() => watchers().length === 0, 5_000)).toBe(true);
      expect(watchers()).toEqual([]);
    } finally {
      killDaemonPid(numericPid);
    }
  }, 60_000);

  it('rebuilds on change, holds rebuilds while the mutation lock exists, and rebuilds once after', async () => {
    const { r, log, env } = setup();
    r.write('src/a.ts', 'export const a = 0;\n'); // the daemon watches directories that exist at start
    const fastEnv = { EC_GRAPH_DEBOUNCE_MS: '150', EC_GRAPH_LOCK_POLL_MS: '100' };
    const start = spawnSync(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), 'start'], { cwd: r.root, env: env(fastEnv), encoding: 'utf8' });
    expect(start.status, start.stderr).toBe(0);
    const updates = (): number => calls(log).filter((l) => l === 'update .').length;

    r.write('src/a.ts', 'export const a = 1;\n');
    expect(await waitFor(() => updates() === 1, 6_000)).toBe(true);

    r.write('.mutation-lock.json', '{}');
    r.write('src/a.ts', 'export const a = 2;\n');
    await new Promise((res) => setTimeout(res, 600));
    expect(updates()).toBe(1);
    expect(readFileSync(join(r.root, '.graphify-watch.log'), 'utf8')).toMatch(/mutation lock present: rebuild paused/);

    r.write('src/a.ts', 'export const a = 3;\n');
    await new Promise((res) => setTimeout(res, 400));
    // Removing the lock is not itself a relevant change; the queued edits drive one rebuild.
    rmSync(join(r.root, '.mutation-lock.json'));
    expect(await waitFor(() => updates() === 2, 6_000)).toBe(true);
    await new Promise((res) => setTimeout(res, 400));
    expect(updates()).toBe(2);
  }, 30_000);

  it('C4: scripts/graph-refresh.sh and .graphifyignore reflect Vite overlay mutation runs instead of stale in-place src/ rewrites', () => {
    const refresh = readFileSync(join(process.cwd(), 'scripts/graph-refresh.sh'), 'utf8');
    const ignore = readFileSync(join(process.cwd(), '.graphifyignore'), 'utf8');
    expect(refresh).not.toContain('rewriting src/');
    expect(refresh).toContain('Vite load()');
    expect(ignore).not.toContain('never index a mutated tree');
    expect(ignore).toContain('pause indexing during mutation runs');
  });
});
