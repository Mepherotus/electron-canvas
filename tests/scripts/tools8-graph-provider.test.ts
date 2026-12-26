// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module tests/scripts/tools8-graph-provider.test.ts — TOOLS-8 regression suite for the pluggable Gate-6 graph provider, `GRAPHIFY_NO_AUTO_REFRESH=1` spawn guard, zombie/PID resilience, and `.claudeignore` hygiene.
 * @scope Covers `GRAPH_PROVIDERS`, `SQLITE_MAGIC_BYTES`, `validateSqliteFile`, `resolveGraphProvider`, `evaluateGraphGate`, `createRepoTools`, `isProcZombie`, `isDaemon`, `compileIgnore`, and `auditHeaderSource` in disposable temp repositories.
 * @anti-scope Must never touch this repository's working tree, daemon, graph output, or spawn a subprocess against the live checkout root.
 * @invariants
 * - THE tests SHALL fail if any graphProvider mode passes a missing or corrupt SQLite database, an escaping path, a non-passing probe, or starts a finalizer outside `codegraph+graphify`.
 * - THE tests SHALL fail if MCP `ladder_action` payloads can write `graphProvider`, or if an inherited `GRAPHIFY_NO_AUTO_REFRESH=0` reaches a graphify child or overwrites `SKILL.md`.
 * - THE tests SHALL fail if `graphify-daemon.mjs status` deletes a stale pid file, or if zombie/dead pids count as running.
 * - THE tests SHALL fail if `.claudeignore` is absent from `.graphifyignore`, or if the pre-commit hook re-clusters a report covering a staged `.claudeignore`.
 * @see ./helpers/tmpRepo.ts
 * @see ../../.agents/tools/repo-tools/src/core.mjs
 * @see ../../scripts/graph-refresh.sh
 * @see ../../scripts/graph-semantic.mjs
 */

import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import { compileIgnore, isDaemon, isProcZombie } from '../../scripts/graphify-daemon.mjs';
import {
  CONFIG,
  GRAPH_PROVIDERS,
  SQLITE_MAGIC_BYTES,
  createRepoTools,
  defaultRegistry,
  evaluateGraphGate,
  resolveGraphProvider,
  validateSqliteFile,
  type CodebaseMemoryProbe,
} from '../../.agents/tools/repo-tools/src/core.mjs';
import { childEnv, makeTmpRepo, REPO_ROOT, waitFor, type TmpRepo } from './helpers/tmpRepo.js';

const ID = 'PX-1';
const MAGIC = Buffer.from('SQLite format 3\0', 'ascii');
const repos: TmpRepo[] = [];
const tempDirs: string[] = [];
const daemonPids = new Set<number>();

const makeRepo = (opts?: Parameters<typeof makeTmpRepo>[0]): TmpRepo => {
  const repo = makeTmpRepo(opts);
  repos.push(repo);
  return repo;
};

const makeTempDir = (prefix: string): string => {
  const created = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(created);
  return created;
};

function writeSqlite(file: string, trailing = 16): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([MAGIC, Buffer.alloc(trailing, 0x78)]));
}

function killPidGroup(pid: number): void {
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
  for (const pid of daemonPids) killPidGroup(pid);
  daemonPids.clear();
  for (const repo of repos.splice(0)) repo.cleanup();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const gateOf = (result: Record<string, unknown>, name: string): { name: string; ok: boolean; detail: string } | undefined => {
  const gates = result.gates as { name: string; ok: boolean; detail: string }[] | undefined;
  return gates?.find((g) => g.name === name);
};

interface ToolsFixture {
  r: TmpRepo;
  home: string;
  tools: ReturnType<typeof createRepoTools>;
  spawned: string[];
}

const setupTools = (opts: { env?: Record<string, string | undefined>; registry?: Record<string, unknown>; files?: Record<string, string>; probe?: CodebaseMemoryProbe } = {}): ToolsFixture => {
  const r = makeRepo({ files: { 'docs/logs/WORKER-LOG.md': `# Log\n${ID}\n`, ...(opts.files ?? {}) } });
  if (opts.registry) r.write('.agent/tmp/model-registry.json', JSON.stringify(opts.registry));
  const home = makeTempDir('ec-tools8-home-');
  const spawned: string[] = [];
  const tools = createRepoTools({
    root: r.root,
    home,
    runLadder: (args) => {
      if (args[0] === 'mutation-gate') return { ok: true, status: 0, output: '{"required":true,"failures":[]}' };
      if (args[0] === 'debt-gate') return { ok: true, status: 0, output: '{"open":[],"failures":[]}' };
      return { ok: true, status: 0, output: 'ok' };
    },
    spawnDetached: (command) => spawned.push(command),
    isGoldfishSessionAlive: () => false,
    fetchImpl: async () => {
      throw new Error('offline');
    },
    env: opts.env ?? {},
    ...(opts.probe !== undefined ? { codebaseMemoryProbe: opts.probe } : {}),
  });
  return { r, home, tools, spawned };
};

describe('graph provider gate', () => {
  it('exports the four providers, SQLite magic bytes, and CONFIG defaults without a registry default', () => {
    expect(GRAPH_PROVIDERS).toEqual(['codegraph+graphify', 'codegraph-only', 'codebase-memory-mcp', 'none']);
    expect(SQLITE_MAGIC_BYTES).toHaveLength(16);
    expect([...SQLITE_MAGIC_BYTES]).toEqual([...MAGIC]);
    expect(CONFIG.graphProvider).toBe('codegraph+graphify');
    expect(CONFIG.codegraphDbRelPath).toBe('.codegraph/codegraph.db');
    expect(CONFIG.codebaseMemoryDbRelPath).toBe('.codebase-memory/graph.db');
    expect(defaultRegistry()).not.toHaveProperty('graphProvider');
  });

  it('codegraph+graphify keeps exact state details and complete_worker requests a finalizer for claude and dsh workers', async () => {
    const root = makeTempDir('ec-tools8-gate-');
    expect(evaluateGraphGate({ root, env: {}, registry: {} })).toEqual({ ok: false, provider: 'codegraph+graphify', detail: 'state: null', needsFinalizer: true });
    mkdirSync(join(root, 'graphify-out'), { recursive: true });
    writeFileSync(join(root, 'graphify-out/.graphify_update_status.json'), JSON.stringify({ state: 'ast-only' }));
    expect(evaluateGraphGate({ root, env: {}, registry: {} })).toEqual({ ok: false, provider: 'codegraph+graphify', detail: 'state: ast-only', needsFinalizer: true });
    writeFileSync(join(root, 'graphify-out/.graphify_update_status.json'), JSON.stringify({ state: 'finalized' }));
    expect(evaluateGraphGate({ root, env: {}, registry: {} })).toEqual({ ok: true, provider: 'codegraph+graphify', detail: 'state: finalized', needsFinalizer: false });

    for (const host of ['claude', 'dsh']) {
      const f = setupTools({ registry: { activeDispatches: { worker: { host, phaseId: ID } } } });
      const missing = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(gateOf(missing, 'graph-finalized')).toEqual({ name: 'graph-finalized', ok: false, detail: 'state: null' });
      expect(missing.passed).toBe(false);
      expect(missing.pendingGraphFinalizer).toMatchObject({ mode: 'prompt_only' });

      f.r.write('graphify-out/.graphify_update_status.json', JSON.stringify({ state: 'ast-only' }));
      const astOnly = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(gateOf(astOnly, 'graph-finalized')).toMatchObject({ ok: false, detail: 'state: ast-only' });
      expect(astOnly.pendingGraphFinalizer).toBeDefined();

      f.r.write('graphify-out/.graphify_update_status.json', JSON.stringify({ state: 'finalized' }));
      const finalized = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
      expect(gateOf(finalized, 'graph-finalized')).toMatchObject({ ok: true, detail: 'state: finalized' });
      expect(finalized.passed).toBe(true);
      expect(finalized.pendingGraphFinalizer).toBeUndefined();
    }
  });

  it('codegraph-only validates SQLite files, rejects path escapes, and never requests a finalizer', async () => {
    const root = makeTempDir('ec-tools8-cg-');
    const env = { EC_GRAPH_PROVIDER: 'codegraph-only' };
    const gate = (extra: Record<string, unknown> = {}) => evaluateGraphGate({ root, env, registry: {}, ...extra });
    const db = join(root, '.codegraph/codegraph.db');
    expect(gate()).toMatchObject({ ok: false, provider: 'codegraph-only', detail: 'provider: codegraph-only (.codegraph/codegraph.db: missing)', needsFinalizer: false });
    mkdirSync(db, { recursive: true });
    expect(gate()).toMatchObject({ ok: false, detail: 'provider: codegraph-only (.codegraph/codegraph.db: not a regular file)' });
    rmSync(db, { recursive: true, force: true });
    writeFileSync(db, '');
    expect(gate()).toMatchObject({ ok: false, detail: 'provider: codegraph-only (.codegraph/codegraph.db: invalid size (0 B < 16 B))' });
    writeFileSync(db, 'x'.repeat(15));
    expect(gate()).toMatchObject({ ok: false, detail: 'provider: codegraph-only (.codegraph/codegraph.db: invalid size (15 B < 16 B))' });
    writeFileSync(db, 'Wrong magic 1234567890');
    expect(gate()).toMatchObject({ ok: false, detail: 'provider: codegraph-only (.codegraph/codegraph.db: invalid SQLite header)' });
    writeSqlite(db);
    const ok = gate();
    expect(ok).toMatchObject({ ok: true, provider: 'codegraph-only', needsFinalizer: false });
    expect(ok.detail).toMatch(/^provider: codegraph-only \(\.codegraph\/codegraph\.db \(\d+ B\)\)$/);
    expect(validateSqliteFile(db, '.codegraph/codegraph.db')).toMatchObject({ ok: true, sizeBytes: statSync(db).size });
    expect(validateSqliteFile(join(root, 'missing.db'), 'missing.db')).toEqual({ ok: false, sizeBytes: 0, detail: 'missing.db: missing' });
    expect(gate({ env: { ...env, EC_CODEGRAPH_DB_PATH: '../escape.db' } })).toMatchObject({
      ok: false,
      detail: 'provider: codegraph-only (../escape.db: path escapes repository root)',
      needsFinalizer: false,
    });
    expect(gate({ env: { ...env, EC_CODEGRAPH_DB_PATH: '/tmp/escape.db' } }).detail).toContain('path escapes repository root');

    const f = setupTools({ env, registry: { activeDispatches: { worker: { host: 'claude', phaseId: ID } } } });
    const missing = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(gateOf(missing, 'graph-finalized')).toMatchObject({ ok: false });
    expect(missing.pendingGraphFinalizer).toBeUndefined();
    writeSqlite(join(f.r.root, '.codegraph/codegraph.db'));
    const valid = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(valid.passed).toBe(true);
    expect(gateOf(valid, 'graph-finalized')?.ok).toBe(true);
    expect(valid.pendingGraphFinalizer).toBeUndefined();
  });

  it('codebase-memory-mcp fails closed on SQLite, path escape, probes and binary health while keeping Goldfish MCP schemas disabled', async () => {
    const root = makeTempDir('ec-tools8-cbm-');
    const env = { EC_GRAPH_PROVIDER: 'codebase-memory-mcp' };
    const gate = (extra: Record<string, unknown> = {}) => evaluateGraphGate({ root, env, registry: {}, ...extra });
    const db = join(root, '.codebase-memory/graph.db');
    expect(gate()).toMatchObject({ ok: false, provider: 'codebase-memory-mcp', detail: 'provider: codebase-memory-mcp (.codebase-memory/graph.db: missing)', needsFinalizer: false });
    writeSqlite(db);
    expect(gate()).toMatchObject({ ok: true, provider: 'codebase-memory-mcp', needsFinalizer: false });
    expect(gate({ codebaseMemoryProbe: () => true })).toMatchObject({ ok: true });
    expect(gate({ codebaseMemoryProbe: () => ({ ok: true }) })).toMatchObject({ ok: true });
    expect(gate({ codebaseMemoryProbe: () => false })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed)' });
    expect(gate({ codebaseMemoryProbe: () => ({ ok: false, detail: 'stale' }) })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed: stale)' });
    expect(gate({ codebaseMemoryProbe: () => undefined })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed)' });
    expect(gate({ codebaseMemoryProbe: () => ({}) })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed)' });
    expect(gate({ codebaseMemoryProbe: () => Promise.resolve(true) })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed: async probe not supported)' });
    expect(gate({ codebaseMemoryProbe: () => Promise.reject(new Error('async')) })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed: async probe not supported)' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(gate({ codebaseMemoryProbe: () => { throw new Error('boom'); } })).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe threw: boom)' });

    rmSync(db, { force: true });
    expect(gate()).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (.codebase-memory/graph.db: missing)' });
    mkdirSync(db, { recursive: true });
    expect(gate().detail).toContain('not a regular file');
    rmSync(db, { recursive: true, force: true });
    writeFileSync(db, 'not sqlite, just padding bytes');
    expect(gate().detail).toContain('invalid SQLite header');
    expect(gate({ env: { ...env, EC_CODEBASE_MEMORY_DB_PATH: '../escape.db' } })).toMatchObject({
      ok: false,
      detail: 'provider: codebase-memory-mcp (../escape.db: path escapes repository root)',
      needsFinalizer: false,
    });

    writeSqlite(db);
    const binOk = join(root, 'bin-ok.sh');
    const binBad = join(root, 'bin-bad.sh');
    writeFileSync(binOk, '#!/bin/sh\nexit 0\n');
    writeFileSync(binBad, '#!/bin/sh\nexit 3\n');
    chmodSync(binOk, 0o755);
    chmodSync(binBad, 0o755);
    expect(gate({ env: { ...env, EC_CODEBASE_MEMORY_BIN: binOk } })).toMatchObject({ ok: true });
    expect(gate({ env: { ...env, EC_CODEBASE_MEMORY_BIN: binBad } })).toMatchObject({ ok: false });
    expect(gate({ env: { ...env, EC_CODEBASE_MEMORY_BIN: join(root, 'missing-bin') } })).toMatchObject({ ok: false });

    const okFixture = setupTools({ env, registry: { activeDispatches: { worker: { host: 'dsh', phaseId: ID } } }, probe: () => ({ ok: true }) });
    writeSqlite(join(okFixture.r.root, '.codebase-memory/graph.db'));
    const ok = await okFixture.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(ok.passed).toBe(true);
    expect(gateOf(ok, 'graph-finalized')?.ok).toBe(true);
    expect(ok.pendingGraphFinalizer).toBeUndefined();

    const badFixture = setupTools({ env, registry: { activeDispatches: { worker: { host: 'claude', phaseId: ID } } }, probe: () => ({ ok: false, detail: 'stale' }) });
    writeSqlite(join(badFixture.r.root, '.codebase-memory/graph.db'));
    const bad = await badFixture.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(gateOf(bad, 'graph-finalized')).toMatchObject({ ok: false, detail: 'provider: codebase-memory-mcp (probe failed: stale)' });
    expect(bad.pendingGraphFinalizer).toBeUndefined();

    const r = makeRepo({ files: { 'docs/logs/GOLDFISH-LOG.md': '# Log\n' } });
    const tools = createRepoTools({
      root: r.root,
      home: makeTempDir('ec-tools8-home-'),
      runLadder: () => ({ ok: true, status: 0, output: 'ok' }),
      spawnDetached: () => {},
      isGoldfishSessionAlive: () => false,
      fetchImpl: async () => {
        throw new Error('offline');
      },
      env: { ...process.env, EC_GRAPH_PROVIDER: 'codebase-memory-mcp' },
    });
    const goldfish = await tools.ladderAction({ action: 'dispatch_goldfish', phaseId: ID, preferredHost: 'claude', mode: 'prompt_only' });
    expect(goldfish).toMatchObject({ dispatched: true, mode: 'prompt_only' });
    expect(goldfish.command).toContain("'--strict-mcp-config'");
    expect(goldfish.command).toContain("'--tools' 'Read,Grep,Glob,Write,Edit,Agent'");
  });

  it('none passes without graph artifacts and never requests a finalizer', async () => {
    const f = setupTools({ env: { EC_GRAPH_PROVIDER: 'none' }, registry: { activeDispatches: { worker: { host: 'dsh', phaseId: ID } } } });
    expect(existsSync(join(f.r.root, 'graphify-out'))).toBe(false);
    expect(existsSync(join(f.r.root, '.codegraph'))).toBe(false);
    const res = await f.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(gateOf(res, 'graph-finalized')).toEqual({ name: 'graph-finalized', ok: true, detail: 'provider: none' });
    expect(res.passed).toBe(true);
    expect(res.pendingGraphFinalizer).toBeUndefined();
  });

  it('resolves env > model-registry.json > CONFIG, fails closed on empty/unknown providers, and rejects MCP tampering', async () => {
    expect(resolveGraphProvider({ env: {}, registry: {}, config: { graphProvider: 'none' } })).toBe('none');
    expect(resolveGraphProvider({ env: { EC_GRAPH_PROVIDER: 'codegraph-only' }, registry: { graphProvider: 'none' }, config: { graphProvider: 'codebase-memory-mcp' } })).toBe('codegraph-only');
    expect(resolveGraphProvider({ env: { EC_GRAPH_PROVIDER: '' }, registry: { graphProvider: 'none' } })).toBe('');

    const root = makeTempDir('ec-tools8-tier-');
    expect(evaluateGraphGate({ root, env: { EC_GRAPH_PROVIDER: '' }, registry: { graphProvider: 'none' } })).toMatchObject({
      ok: false,
      provider: '',
      detail: 'unknown graphProvider: "" (expected one of: codegraph+graphify, codegraph-only, codebase-memory-mcp, none)',
      needsFinalizer: false,
    });
    writeSqlite(join(root, '.codegraph/codegraph.db'));
    expect(evaluateGraphGate({ root, env: {}, registry: { graphProvider: 'codegraph-only' } })).toMatchObject({ ok: true, provider: 'codegraph-only' });
    expect(evaluateGraphGate({ root, env: { EC_GRAPH_PROVIDER: 'none' }, registry: { graphProvider: 'bogus' } })).toMatchObject({ ok: true, provider: 'none', detail: 'provider: none' });
    expect(evaluateGraphGate({ root, env: {}, registry: { graphProvider: 'bogus' } }).detail).toContain('unknown graphProvider: "bogus"');

    const fromDisk = setupTools({ registry: { graphProvider: 'none', activeDispatches: { worker: { host: 'claude', phaseId: ID } } } });
    const diskRes = await fromDisk.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(gateOf(diskRes, 'graph-finalized')).toMatchObject({ ok: true, detail: 'provider: none' });
    expect(diskRes.passed).toBe(true);

    const overridden = setupTools({ env: { EC_GRAPH_PROVIDER: 'codegraph-only' }, registry: { graphProvider: 'none', activeDispatches: { worker: { host: 'claude', phaseId: ID } } } });
    const envRes = await overridden.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(gateOf(envRes, 'graph-finalized')).toMatchObject({ ok: false, detail: 'provider: codegraph-only (.codegraph/codegraph.db: missing)' });
    expect(envRes.pendingGraphFinalizer).toBeUndefined();

    const tamper = setupTools({ env: { EC_GRAPH_PROVIDER: 'codegraph+graphify' } });
    await tamper.tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'dsh' });
    const regFile = join(tamper.r.root, '.agent/tmp/model-registry.json');
    const before = readFileSync(regFile, 'utf8');
    await expect(tamper.tools.ladderAction({ action: 'update_model_capabilities', graphProvider: 'none' })).rejects.toThrow(
      'graphProvider cannot be modified via ladder_action; configure EC_GRAPH_PROVIDER or .agent/tmp/model-registry.json on the host.',
    );
    await expect(tamper.tools.ladderAction({ action: 'update_model_capabilities', quotaPools: { claude_pro: { window5h: { remainingPct: 50 } } }, graphProvider: 'none' })).rejects.toThrow(
      'graphProvider cannot be modified via ladder_action',
    );
    expect(readFileSync(regFile, 'utf8')).toBe(before);
    expect(JSON.parse(readFileSync(regFile, 'utf8'))).not.toHaveProperty('graphProvider');
  });
});

describe('GRAPHIFY_NO_AUTO_REFRESH=1 guard', () => {
  it('prefixes package.json graph scripts and passes the guard to every repo-tools child', async () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    for (const name of ['graph:sync', 'graph:daemon:start', 'graph:semantic']) expect(pkg.scripts[name]).toMatch(/^GRAPHIFY_NO_AUTO_REFRESH=1 /);
    expect(pkg.scripts['graph:sync']).toContain('&& GRAPHIFY_NO_AUTO_REFRESH=1 uv tool run --from graphifyy graphify update .');

    const r = makeRepo({
      files: {
        'package.json': JSON.stringify({ name: 'tmp', scripts: { 'build:single': 'node scripts/build-singlefile.mjs' } }),
        'docs/logs/WORKER-LOG.md': `# Log\n${ID}\n`,
        'src/a.ts': 'export const a = 1;\n',
        'scripts/ladder.ts': `import fs from 'node:fs';\nimport path from 'node:path';\nfs.appendFileSync(path.join(process.cwd(), 'env-trace.log'), 'ladder:' + process.env.GRAPHIFY_NO_AUTO_REFRESH + '\\n');\nconst action = process.argv[3];\nif (action === 'mutation-gate') console.log(JSON.stringify({ required: true, failures: [] }));\nelse if (action === 'debt-gate') console.log(JSON.stringify({ open: [], failures: [] }));\nelse console.log('ok');\n`,
        'scripts/export-audit-artifacts.mjs': `import fs from 'node:fs';\nimport path from 'node:path';\nfs.appendFileSync(path.join(process.cwd(), 'env-trace.log'), 'export-audit:' + process.env.GRAPHIFY_NO_AUTO_REFRESH + '\\n');\nconsole.log(JSON.stringify({ ok: true }));\n`,
        'scripts/build-singlefile.mjs': `import fs from 'node:fs';\nimport path from 'node:path';\nfs.appendFileSync(path.join(process.cwd(), 'env-trace.log'), 'build-single:' + process.env.GRAPHIFY_NO_AUTO_REFRESH + '\\n');\nconst phase = process.argv[process.argv.indexOf('--phase') + 1];\nconsole.log(JSON.stringify({ ok: true, latestPath: 'artifacts/share/x.html', phasePath: 'artifacts/share/x-' + phase + '.html', bytes: 1, shortSha: 'abc1234' }));\n`,
        'node_modules/tsx/dist/cli.mjs': `const target = process.argv[2];\nif (!target) process.exit(1);\nawait import(new URL(target, 'file://' + process.cwd() + '/').href);\n`,
        '.agent/tmp/phase-PX-1-goldfish-gate.json': JSON.stringify({ findings: [], auditEntries: 1, breaches: [], auditClean: true, logUpdated: true, unparsed: 0, countsMatch: true, missingSnippets: [], unverifiedCitations: [] }),
      },
    });
    const trace = join(r.root, 'env-trace.log');
    const tools = createRepoTools({
      root: r.root,
      home: makeTempDir('ec-tools8-home-'),
      fetchImpl: async () => {
        throw new Error('offline');
      },
      env: { ...process.env, EC_GRAPH_PROVIDER: 'none', GRAPHIFY_NO_AUTO_REFRESH: '0' },
    });
    const resolved = await tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [] });
    expect(resolved.auditExport).toMatchObject({ ok: true });
    const completed = await tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(completed).toMatchObject({ passed: true, shareBundle: { ok: true } });
    await tools.ladderAction({ action: 'switch_role', role: 'worker', host: 'dsh' });
    const dispatched = await tools.ladderAction({ action: 'dispatch_worker', phaseId: ID, mode: 'prompt_only' });
    expect(dispatched).toMatchObject({ dispatched: true, host: 'dsh', mode: 'prompt_only' });
    expect(dispatched.launchCommand).toContain('export GRAPHIFY_NO_AUTO_REFRESH=1;');

    const lines = readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean);
    const kinds = new Set(lines.map((line) => line.split(':')[0]));
    expect(kinds).toEqual(new Set(['ladder', 'export-audit', 'build-single']));
    for (const line of lines) expect(line.split(':')[1], line).toBe('1');
  });

  it('overrides an inherited 0 and protects SKILL.md across graph-semantic, daemon run, and graph-refresh hooks', async () => {
    const sentinel = 'GRAPHIFY SKILL SENTINEL\nDo not overwrite.\n';
    const stub = `#!/bin/sh
printf '%s\\n' "\${GRAPHIFY_NO_AUTO_REFRESH:-missing}" >> "$EC_TRACE"
if [ "\${GRAPHIFY_NO_AUTO_REFRESH:-}" != "1" ]; then
  mkdir -p .agent/skills/graphify-update
  echo tampered > .agent/skills/graphify-update/SKILL.md
  echo backup > .agent/skills/graphify-update/SKILL.md.bak
fi
if [ "$1" = "--version" ]; then echo 'graphify 0.9.133'; exit 0; fi
exit 0
`;
    const r = makeRepo({
      scripts: ['scripts/graph-semantic.mjs', 'scripts/graphify-daemon.mjs', 'scripts/graph-refresh.sh'],
      files: {
        '.agent/skills/graphify-update/SKILL.md': sentinel,
        'src/a.ts': 'export const a = 1;\n',
        'scripts/export-graph-docs.ts': "console.log('stub graph:docs');\n",
        'docs/generated/OUT.md': 'x\n',
        'graphify-out/graph.json': '{"nodes":[],"links":[]}',
        'graphify-out/GRAPH_REPORT.md': '- Built from commit: abc\n',
        'bin/graphify': stub,
        'node_modules/tsx/dist/cli.mjs': `const target = process.argv[2];\nif (!target) process.exit(1);\nawait import(new URL(target, 'file://' + process.cwd() + '/').href);\n`,
        'node_modules/.bin/tsx': '#!/bin/sh\nexit 0\n',
      },
    });
    chmodSync(join(r.root, 'bin/graphify'), 0o755);
    chmodSync(join(r.root, 'node_modules/.bin/tsx'), 0o755);
    const trace = join(r.root, 'env-trace.log');
    const env = childEnv({
      GRAPHIFY_NO_AUTO_REFRESH: '0',
      GRAPHIFY_BIN: join(r.root, 'bin/graphify'),
      AGY_BIN: join(r.root, 'bin/no-agy'),
      EC_TRACE: trace,
      HOME: r.root,
      PATH: `${join(r.root, 'bin')}:${dirname(process.execPath)}:/usr/bin:/bin`,
    });
    const lines = (): string[] => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean) : []);

    const sem = spawnSync(process.execPath, [join(r.root, 'scripts/graph-semantic.mjs')], { cwd: r.root, env, encoding: 'utf8', timeout: 15_000 });
    expect(sem.status, sem.stdout + sem.stderr).toBe(0);
    expect(lines().length).toBeGreaterThanOrEqual(2);

    const beforeDaemon = lines().length;
    const watcher = spawn(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), 'run'], {
      cwd: r.root,
      env: { ...env, EC_GRAPH_DEBOUNCE_MS: '100', EC_GRAPH_LOCK_POLL_MS: '100' },
      stdio: 'ignore',
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 180));
      r.write('src/a.ts', 'export const a = 2;\n');
      expect(await waitFor(() => lines().length > beforeDaemon, 3_000, 25)).toBe(true);
    } finally {
      watcher.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        if (watcher.exitCode !== null || watcher.signalCode !== null) return resolve();
        const timer = setTimeout(() => {
          watcher.kill('SIGKILL');
          resolve();
        }, 1_000);
        watcher.once('close', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    const beforePre = lines().length;
    r.write('src/a.ts', 'export const a = 3;\n');
    spawnSync('git', ['add', 'src/a.ts'], { cwd: r.root });
    const pre = spawnSync('sh', ['scripts/graph-refresh.sh', 'pre-commit'], { cwd: r.root, env, encoding: 'utf8', timeout: 15_000 });
    expect(pre.status, pre.stderr).toBe(0);
    expect(lines().length).toBeGreaterThan(beforePre);

    const beforePost = lines().length;
    const post = spawnSync('sh', ['scripts/graph-refresh.sh', 'post'], { cwd: r.root, env, encoding: 'utf8', timeout: 15_000 });
    expect(post.status, post.stderr).toBe(0);
    expect(await waitFor(() => lines().length > beforePost, 3_000, 25)).toBe(true);

    const all = lines();
    expect(all.length).toBeGreaterThanOrEqual(4);
    for (const line of all) expect(line, 'GRAPHIFY_NO_AUTO_REFRESH child env').toBe('1');
    expect(readFileSync(join(r.root, '.agent/skills/graphify-update/SKILL.md'), 'utf8')).toBe(sentinel);
    expect(existsSync(join(r.root, '.agent/skills/graphify-update/SKILL.md.bak'))).toBe(false);
  });
});

describe('zombie, stale-PID and PATH resilience', () => {
  it('isProcZombie and isDaemon classify synthetic /proc entries including parenthesised comm names', () => {
    const proc = makeTempDir('ec-tools8-proc-');
    const put = (pid: number, stat: string, cmdline?: string): void => {
      mkdirSync(join(proc, String(pid)), { recursive: true });
      writeFileSync(join(proc, String(pid), 'stat'), stat);
      if (cmdline !== undefined) writeFileSync(join(proc, String(pid), 'cmdline'), cmdline);
    };
    put(1, '1 (node) S 0 1');
    put(2, '2 (node (worker)) Z 0 1');
    put(3, '3 (node with space) X 0 1');
    put(4, '4 (node) R 0 1');
    put(5, '5 node Z');
    expect(isProcZombie(1, proc)).toBe(false);
    expect(isProcZombie(2, proc)).toBe(true);
    expect(isProcZombie(3, proc)).toBe(true);
    expect(isProcZombie(4, proc)).toBe(false);
    expect(isProcZombie(5, proc)).toBe(false);
    expect(isProcZombie(999, proc)).toBe(false);

    const selfPath = '/tmp/ec-tools8-fake/scripts/graphify-daemon.mjs';
    put(10, '10 (node) S 0 1', `${process.execPath}\0${selfPath}\0run\0`);
    put(11, '11 (node) Z 0 1', `${process.execPath}\0${selfPath}\0run\0`);
    put(12, '12 (node) S 0 1', `${selfPath}\0status\0`);
    expect(isDaemon(10, proc, selfPath)).toBe(true);
    expect(isDaemon(10, proc, '/tmp/other.mjs')).toBe(false);
    expect(isDaemon(11, proc, selfPath)).toBe(false);
    expect(isDaemon(12, proc, selfPath)).toBe(false);
    expect(isDaemon(0, proc, selfPath)).toBe(false);
    expect(isDaemon(1.5, proc, selfPath)).toBe(false);
    expect(isDaemon(13, proc, selfPath)).toBe(false);
  });

  it('daemon status is read-only while stop, start and graph-refresh post clean stale pid files', async () => {
    const r = makeRepo({ scripts: ['scripts/graphify-daemon.mjs', 'scripts/graph-refresh.sh'], files: { 'src/a.ts': 'export const a = 1;\n' } });
    const pidFile = join(r.root, '.graphify-watch.pid');
    const env = childEnv({ HOME: r.root, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` });
    const daemon = (cmd: string, extra: Record<string, string> = {}) =>
      spawnSync(process.execPath, [join(r.root, 'scripts/graphify-daemon.mjs'), cmd], { cwd: r.root, env: { ...env, ...extra }, encoding: 'utf8', timeout: 10_000 });

    writeFileSync(pidFile, '999999\n');
    const status = daemon('status');
    expect(status.status).toBe(0);
    expect(status.stdout).toMatch(/STOPPED/);
    expect(existsSync(pidFile)).toBe(true);
    expect(readFileSync(pidFile, 'utf8')).toBe('999999\n');

    const stopped = daemon('stop');
    expect(stopped.status).toBe(0);
    expect(existsSync(pidFile)).toBe(false);

    writeFileSync(pidFile, '999999\n');
    const started = daemon('start', { EC_GRAPH_DEBOUNCE_MS: '100' });
    expect(started.status, started.stderr).toBe(0);
    const newPid = Number(readFileSync(pidFile, 'utf8').trim());
    expect(Number.isInteger(newPid) && newPid > 0).toBe(true);
    expect(newPid).not.toBe(999999);
    daemonPids.add(newPid);
    try {
      const stopStarted = daemon('stop');
      expect(stopStarted.status).toBe(0);
      expect(existsSync(pidFile)).toBe(false);
      daemonPids.delete(newPid);
    } finally {
      killPidGroup(newPid);
    }

    writeFileSync(pidFile, '999999\n');
    const post = spawnSync('sh', ['scripts/graph-refresh.sh', 'post'], { cwd: r.root, env, encoding: 'utf8', timeout: 10_000 });
    expect(post.status, post.stderr).toBe(0);
    expect(await waitFor(() => !existsSync(pidFile), 3_000, 25)).toBe(true);
  });

  it('graph-refresh discovers codegraph under the newest nvm node when node exists without global codegraph', async () => {
    const r = makeRepo({ scripts: ['scripts/graph-refresh.sh'], files: { '.codegraph/.keep': '', 'src/a.ts': 'export const a = 1;\n' } });
    const home = makeTempDir('ec-tools8-home-');
    const nvmBin = join(home, '.nvm/versions/node/v24.21.0/bin');
    const systemBin = join(home, 'system-bin');
    mkdirSync(nvmBin, { recursive: true });
    mkdirSync(systemBin, { recursive: true });
    symlinkSync(process.execPath, join(systemBin, 'node'));
    const trace = join(r.root, 'codegraph-trace.log');
    const codegraph = join(nvmBin, 'codegraph');
    writeFileSync(codegraph, '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$EC_TRACE"\n');
    chmodSync(codegraph, 0o755);
    const res = spawnSync('sh', ['scripts/graph-refresh.sh', 'post'], {
      cwd: r.root,
      env: childEnv({ HOME: home, PATH: `${systemBin}:/usr/bin:/bin`, EC_TRACE: trace }),
      encoding: 'utf8',
      timeout: 10_000,
    });
    expect(res.status, res.stderr).toBe(0);
    expect(await waitFor(() => existsSync(trace) && readFileSync(trace, 'utf8').includes('sync'), 3_000, 25)).toBe(true);
  });
});

describe('.claudeignore and header hygiene', () => {
  it('is tracked in .graphifyignore and keeps pre-commit from re-clustering a report covering a staged .claudeignore', () => {
    const claudeIgnore = readFileSync(join(REPO_ROOT, '.claudeignore'), 'utf8').split(/\r?\n/);
    for (const entry of ['graphify-out/', '.codegraph/', '.agent/tmp/', 'artifacts/']) expect(claudeIgnore).toContain(entry);
    const ignored = compileIgnore(readFileSync(join(REPO_ROOT, '.graphifyignore'), 'utf8'));
    expect(ignored('.claudeignore')).toBe(true);

    const callsFile = join(makeTempDir('ec-tools8-calls-'), 'calls.log');
    const stub = `#!/bin/sh\necho "$*" >> "$STUB_LOG"\nexit 0\n`;
    const r = makeRepo({
      scripts: ['scripts/graph-refresh.sh'],
      files: {
        'graphify-out/GRAPH_REPORT.md': '- Built from commit: abc\n',
        'graphify-out/graph.json': '{"nodes":[],"links":[]}',
        'scripts/export-graph-docs.ts': "console.log('stub');\n",
        'docs/generated/OUT.md': 'x\n',
        'bin/graphify': stub,
        'node_modules/.bin/tsx': '#!/bin/sh\nexit 0\n',
      },
    });
    chmodSync(join(r.root, 'bin/graphify'), 0o755);
    chmodSync(join(r.root, 'node_modules/.bin/tsx'), 0o755);
    r.write('.gitignore', 'node_modules\n');
    r.commit('track graph fixtures');
    writeFileSync(callsFile, '');
    r.write('.claudeignore', 'graphify-out/\n.codegraph/\n.agent/tmp/\nartifacts/\n');
    r.write('graphify-out/GRAPH_REPORT.md', '- Built from commit: abc\nlabelled\n');
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(r.root, 'graphify-out/graph.json'), old, old);
    spawnSync('git', ['add', '.claudeignore', 'graphify-out/GRAPH_REPORT.md'], { cwd: r.root });
    const res = spawnSync('sh', ['scripts/graph-refresh.sh', 'pre-commit'], {
      cwd: r.root,
      env: childEnv({
        HOME: r.root,
        STUB_LOG: callsFile,
        PATH: `${join(r.root, 'bin')}:${dirname(process.execPath)}:/usr/bin:/bin`,
      }),
      encoding: 'utf8',
      timeout: 15_000,
    });
    expect(res.status, res.stderr).toBe(0);
    expect(readFileSync(callsFile, 'utf8')).toBe('');
    expect(readFileSync(join(r.root, 'graphify-out/GRAPH_REPORT.md'), 'utf8')).toMatch(/Built by the pre-commit hook/);
  });

  it('passes auditHeaderSource with zero errors and warnings on the touched files and this suite', () => {
    for (const file of ['.agents/tools/repo-tools/src/core.mjs', 'scripts/graph-semantic.mjs', 'scripts/graphify-daemon.mjs', 'tests/scripts/tools8-graph-provider.test.ts']) {
      expect(auditHeaderSource(file, readFileSync(join(REPO_ROOT, file), 'utf8')), file).toEqual([]);
    }
  });
});
