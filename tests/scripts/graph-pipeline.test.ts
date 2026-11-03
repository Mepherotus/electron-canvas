/**
 * @module tests/scripts/graph-pipeline.test.ts — Regression tests for the Graphify pipeline scripts: the `npm run graph:semantic` gate (`scripts/graph-semantic.mjs`) and the watch daemon (`scripts/graphify-daemon.mjs`).
 * @scope Runs both scripts in disposable repositories against a recording `graphify` stub (`GRAPHIFY_BIN`). Covers the gate's Claude Code firewall, mutation-lock pause, Gemini / Ollama / keyless paths, exit-code propagation and the pruning of `docs/generated/*.md` semantic nodes; the daemon's `isRelevant` filter, `pruneGeneratedSemantic`, idempotent start / status / stop, and that it rebuilds on change, holds rebuilds while `.mutation-lock.json` exists and rebuilds once after the lock goes.
 * @anti-scope Must never call the real `graphify` or any LLM backend, and never start a daemon in this repository.
 * @invariants
 * - THE tests SHALL fail if `graph:semantic` runs anything inside Claude Code, or touches the graph while a mutation lock exists.
 * - THE tests SHALL fail if the keyless path exits non-zero on success or calls `graphify extract` / `graphify label`.
 * - THE tests SHALL fail if the daemon rebuilds while `.mutation-lock.json` exists.
 * @see ../../scripts/graph-semantic.mjs
 * @see ../../scripts/graphify-daemon.mjs
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isRelevant, pruneGeneratedSemantic } from '../../scripts/graphify-daemon.mjs';
import { childEnv, makeTmpRepo, waitFor, type TmpRepo } from './helpers/tmpRepo.js';

const SCRIPTS = ['scripts/graph-semantic.mjs', 'scripts/graphify-daemon.mjs'];

// Records each call as one line of arguments; STUB_FAIL=<subcommand> makes that subcommand exit 7.
const STUB = `#!/bin/sh
echo "$*" >> "$STUB_LOG"
[ -n "$STUB_FAIL" ] && [ "$1" = "$STUB_FAIL" ] && exit 7
exit 0
`;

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
afterEach(() => {
  if (repo && existsSync(join(repo.root, '.graphify-watch.pid'))) {
    spawnSync(process.execPath, [join(repo.root, 'scripts/graphify-daemon.mjs'), 'stop'], { cwd: repo.root, env: childEnv() });
  }
  repo?.cleanup();
  repo = null;
});

function setup(): { r: TmpRepo; log: string; env: (extra?: Record<string, string>) => NodeJS.ProcessEnv } {
  const r = makeTmpRepo({
    scripts: SCRIPTS,
    files: {
      'scripts/export-graph-docs.ts': "console.log('stub graph:docs');\n",
      'bin/graphify': STUB,
      'graphify-out/graph.json': JSON.stringify(GRAPH),
    },
    nodeModules: true,
  });
  chmodSync(join(r.root, 'bin/graphify'), 0o755);
  repo = r;
  const log = join(r.root, 'stub.log');
  writeFileSync(log, '');
  return { r, log, env: (extra = {}) => childEnv({ GRAPHIFY_BIN: join(r.root, 'bin/graphify'), STUB_LOG: log, ...extra }) };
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
    expect(res.stdout).toMatch(/\/graphify --update/);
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

  it('never passes --no-viz or --force to graphify', () => {
    const { r, log, env } = setup();
    run(r, env({ GEMINI_API_KEY: 'x' }));
    run(r, env());
    expect(readFileSync(log, 'utf8')).not.toMatch(/--no-viz|--force/);
  });
});

describe('graphify daemon', () => {
  it('isRelevant keeps source and docs, drops state, build output and editor temp files', () => {
    for (const p of ['src/sim/world.ts', 'docs/adr/0001.md', 'AGENTS.md', '.agent/skills/x/SKILL.md', 'tests/a.test.ts']) expect(isRelevant(p), p).toBe(true);
    for (const p of ['.mutation-lock.json', '.graphify-watch.log', 'node_modules/a/b.js', 'graphify-out/graph.json', 'src/a.ts.tmp.123', 'src/.hidden/a.ts', 'LICENSE', 'feasibility/results/q.json', '']) {
      expect(isRelevant(p), p).toBe(false);
    }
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

  it('rebuilds on change, holds rebuilds while the mutation lock exists, and rebuilds once after', async () => {
    const { r, log, env } = setup();
    r.write('src/a.ts', 'export const a = 0;\n'); // the daemon watches directories that exist at start
    const start = spawnSync(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), 'start'], { cwd: r.root, env: env(), encoding: 'utf8' });
    expect(start.status, start.stderr).toBe(0);
    const updates = (): number => calls(log).filter((l) => l === 'update .').length;

    r.write('src/a.ts', 'export const a = 1;\n');
    expect(await waitFor(() => updates() === 1, 15_000)).toBe(true);

    r.write('.mutation-lock.json', '{}');
    r.write('src/a.ts', 'export const a = 2;\n');
    await new Promise((res) => setTimeout(res, 7_000));
    expect(updates()).toBe(1);
    expect(readFileSync(join(r.root, '.graphify-watch.log'), 'utf8')).toMatch(/mutation lock present: rebuild paused/);

    r.write('src/a.ts', 'export const a = 3;\n');
    await new Promise((res) => setTimeout(res, 500));
    // Removing the lock is not itself a relevant change; the queued edits drive one rebuild.
    rmSync(join(r.root, '.mutation-lock.json'));
    expect(await waitFor(() => updates() === 2, 15_000)).toBe(true);
    await new Promise((res) => setTimeout(res, 4_000));
    expect(updates()).toBe(2);
  }, 90_000);
});
