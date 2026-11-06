/**
 * @module tests/scripts/repo-tools.test.ts — Regression tests for the `repo-tools` MCP logic and the Goldfish guard.
 * @scope Tests `selectModel`, `parseGoldfishReport`, `quotaFromUserStatus`, every dispatch and complete action, `resolve_goldfish`, `restore_locks`, `graph_semantic` and `goldfishDecision`, in disposable repositories with a stub `language_server` and a fake ladder.
 * @anti-scope Must never reach a real Hub or start a real conversation: `home` always points at a temp directory holding the stub.
 * @invariants
 * - THE tests SHALL fail if a `claude-*` model is accepted, if the Hub token appears in any tool result, or if a dispatch runs without its pre-conditions.
 * - THE tests SHALL fail if `complete_goldfish` passes with a missing audit, a violation or an unparsed heading.
 * - THE tests SHALL fail if the guard allows a forbidden path or git history read while locked, or blocks anything while unlocked.
 * @see ../../.agents/tools/repo-tools/src/core.mjs
 * @see ../../scripts/goldfish-guard.mjs
 */

import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepoTools, parseGoldfishReport, quotaFromUserStatus, selectModel, type LadderRun, type RepoTools } from '../../.agents/tools/repo-tools/src/core.mjs';
import { goldfishDecision } from '../../scripts/goldfish-guard.mjs';
import { childEnv, makeTmpRepo, REPO_ROOT, type TmpRepo } from './helpers/tmpRepo.js';

const TOKEN = 'secret-csrf-token-value';
const ID = 'PX-1';
const REPORT = `# Report\n### G1-1 🟡 Major — a gap\nbody\n### G2-1 🟢 Nit — wording\n`;

describe('selectModel', () => {
  it('routes physics and shader slices to Argon and the rest to Flash', () => {
    expect(selectModel('touches src/webgpu/engine.ts')).toBe('gemini-4-argon-high');
    expect(selectModel('edits scripts/ladder.ts only')).toBe('gemini-3.8-flash-high');
  });

  it('accepts only allowlisted overrides', () => {
    expect(selectModel('x', 'gemini-3.8-flash-medium')).toBe('gemini-3.8-flash-medium');
    for (const model of ['claude-opus-5-5-high', 'claude-sonnet-5-5-low', 'gpt-oss-120b-medium']) expect(() => selectModel('x', model)).toThrow(/not allowlisted/);
  });
});

describe('parseGoldfishReport', () => {
  it('reads the contract format', () => {
    expect(parseGoldfishReport(REPORT)).toMatchObject({ unparsed: 0, counts: { Blocker: 0, Major: 1, Nit: 1 } });
    expect(parseGoldfishReport('### G3-2 🔴 Blocker — x\n').findings).toEqual([{ id: 'G3-2', severity: 'Blocker' }]);
  });

  it('counts a heading with no severity as unparsed, even when its title names one', () => {
    expect(parseGoldfishReport('### G1-1 — Major gap in the spec\n')).toMatchObject({ unparsed: 1, findings: [] });
  });
});

describe('quotaFromUserStatus', () => {
  it('keeps only allowlisted models', () => {
    const status = { userStatus: { cascadeModelConfigData: { clientModelConfigs: [
      { label: 'Gemini 4 Argon (High)', quotaInfo: { remainingFraction: 0.5, resetTime: 'T' } },
      { label: 'Gemini 3.8 Flash (Medium)', quotaInfo: { remainingFraction: 1 } },
      { label: 'Claude Opus 5.5 (High)', quotaInfo: { remainingFraction: 1 } },
    ] } } };
    expect(quotaFromUserStatus(status)).toEqual([
      { model: 'gemini-4-argon-high', remainingFraction: 0.5, resetTime: 'T' },
      { model: 'gemini-3.8-flash-medium', remainingFraction: 1, resetTime: null },
    ]);
  });
});

interface Env {
  r: TmpRepo;
  home: string;
  tools: RepoTools;
  calls: string[][];
  stubLog: string;
  tmp(name: string): string;
}

describe('repo tools', () => {
  let repo: TmpRepo | null = null;
  let home: string | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
    if (home) rmSync(home, { recursive: true, force: true });
    home = null;
  });

  const setup = (opts: { hub?: boolean; port?: number; mutationGate?: string } = {}): Env => {
    const r = makeTmpRepo({ scripts: ['scripts/goldfish-guard.mjs'], files: { 'src/a.ts': 'export const a = 1;\n', 'docs/logs/GOLDFISH-LOG.md': '# Log\n', 'docs/logs/WORKER-LOG.md': '# Log\n' } });
    repo = r;
    const h = mkdtempSync(join(tmpdir(), 'ec-repo-tools-home-'));
    home = h;
    const stubLog = join(h, 'stub.log');
    const bin = join(h, '.antigravity-server/bin/9.9.9/language_server');
    mkdirSync(dirname(bin), { recursive: true });
    mkdirSync(join(h, '.gemini/antigravity/conversations'), { recursive: true });
    mkdirSync(join(h, '.gemini/antigravity/daemon'), { recursive: true });
    writeFileSync(bin, `#!/bin/sh\necho "$ANTIGRAVITY_LS_ADDRESS|$*" >> '${stubLog}'\ntouch '${join(h, '.gemini/antigravity/conversations')}/abc-123.db'\necho "leaked=$ANTIGRAVITY_CSRF_TOKEN"\n`);
    chmodSync(bin, 0o755);
    if (opts.hub !== false) writeFileSync(join(h, '.gemini/antigravity/daemon/hub_1.json'), JSON.stringify({ pid: process.pid, httpPort: opts.port ?? 1, httpsPort: 2, lsVersion: '9.9.9', csrfToken: TOKEN }));
    const calls: string[][] = [];
    const runLadder = (args: string[]): LadderRun => {
      calls.push(args);
      if (args[0] === 'export-slice') r.write(`.agent/tmp/phase-${args[1]}-slice.md`, 'touches scripts only');
      if (args[0] === 'handoff') r.write(`.agent/tmp/phase-${args[1]}-handoff.md`, 'edits src/webgpu/x.ts');
      return { ok: true, status: 0, output: args[0] === 'mutation-gate' ? (opts.mutationGate ?? '{"required":false,"failures":[]}') : 'ok' };
    };
    return { r, home: h, calls, stubLog, tools: createRepoTools({ root: r.root, home: h, runLadder }), tmp: (name) => join(r.root, '.agent/tmp', name) };
  };

  const stubCalls = (e: Env): string[] => (existsSync(e.stubLog) ? readFileSync(e.stubLog, 'utf8').trim().split('\n') : []);
  const dispatch = (e: Env, extra: object = {}) => e.tools.ladderAction({ action: 'dispatch_goldfish', phaseId: ID, ...extra });

  /** Runs a Goldfish to completion: one audited allow, a report and a log entry, all newer than the lock. */
  const finishGoldfish = async (e: Env, report = REPORT): Promise<Record<string, unknown>> => {
    await dispatch(e);
    e.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'allow', tool: 'read_file', args: '{}' })}\n`);
    e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, report);
    e.r.write('docs/logs/GOLDFISH-LOG.md', `# Log\n${ID} friction\n`);
    return e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
  };

  it('dispatches a Goldfish to the Hub with the right model, lock and ledger, and never returns the token', async () => {
    const e = setup();
    const res = await dispatch(e);
    expect(res).toMatchObject({ mode: 'desktop', model: 'gemini-3.8-flash-high', conversationId: 'abc-123', lockActive: true });
    expect(JSON.stringify(res)).not.toContain(TOKEN);
    const [call] = stubCalls(e);
    expect(call).toMatch(/^http:\/\/127\.0\.0\.1:1\|agentapi new-conversation --model=gemini-3\.8-flash-high --title=Goldfish PX-1 -- Review phase PX-1/);
    expect(JSON.parse(readFileSync(e.tmp('goldfish-lock.json'), 'utf8'))).toMatchObject({ phaseId: ID });
    const ledger = JSON.parse(readFileSync(e.tmp('agy-usage-ledger.json'), 'utf8'));
    expect(ledger.kind).toBe('dispatches');
    expect(ledger.entries[0]).toMatchObject({ phaseId: ID, role: 'goldfish', conversationId: 'abc-123' });
    await expect(dispatch(e)).rejects.toThrow(/already active/);
  });

  it('falls back to the prompt when no Hub is live, or when a Hub record is stale', async () => {
    const e = setup({ hub: false });
    await expect(dispatch(e)).resolves.toMatchObject({ mode: 'prompt_only', conversationId: null, lockActive: true });
    expect(stubCalls(e)).toEqual([]);
    const stale = setup();
    writeFileSync(join(stale.home, '.gemini/antigravity/daemon/hub_1.json'), JSON.stringify({ pid: 2 ** 22 + 12345, httpPort: 1, lsVersion: '9.9.9', csrfToken: TOKEN }));
    const res = await dispatch(stale);
    expect(res.mode).toBe('prompt_only');
    expect(res.prompt).toMatch(/phase-PX-1-goldfish-prompt\.md/);
  });

  it('prompt_only never calls the Hub', async () => {
    const e = setup();
    await expect(dispatch(e, { mode: 'prompt_only' })).resolves.toMatchObject({ mode: 'prompt_only' });
    expect(stubCalls(e)).toEqual([]);
  });

  it('refuses a model outside the allowlist before locking', async () => {
    const e = setup();
    await expect(dispatch(e, { model: 'claude-opus-5-5-high' })).rejects.toThrow(/not allowlisted/);
    expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
  });

  describe('complete_goldfish', () => {
    it('reports not_ready and keeps the lock until a fresh report exists', async () => {
      const e = setup();
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, REPORT);
      const old = new Date(Date.now() - 3_600_000);
      utimesSync(e.tmp(`phase-${ID}-goldfish.md`), old, old);
      await dispatch(e);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ status: 'not_ready', lockActive: true });
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(true);
    });

    it('passes a clean review, flags Majors for approval and clears the lock', async () => {
      const e = setup();
      const res = await finishGoldfish(e);
      expect(res).toMatchObject({ status: 'complete', passed: true, auditClean: true, requiresOperatorApproval: true, counts: { Major: 1, Nit: 1 } });
      expect(existsSync(e.tmp('goldfish-lock.json'))).toBe(false);
    });

    it('fails closed with no audit, because then the hook never ran', async () => {
      const e = setup();
      await dispatch(e);
      e.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, '### G1-1 🟢 Nit — x\n');
      e.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      await expect(e.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID })).resolves.toMatchObject({ passed: false, auditClean: false, requiresOperatorApproval: true });
    });

    it('fails closed on a denied call and on an unparsed heading', async () => {
      const denied = setup();
      await dispatch(denied);
      denied.r.write(`.agent/tmp/phase-${ID}-goldfish-audit.jsonl`, `${JSON.stringify({ decision: 'deny', tool: 'read_file', rule: 'forbidden-path', args: '{}' })}\n`);
      denied.r.write(`.agent/tmp/phase-${ID}-goldfish.md`, '### G1-1 🟢 Nit — x\n');
      denied.r.write('docs/logs/GOLDFISH-LOG.md', `${ID}\n`);
      const res = await denied.tools.ladderAction({ action: 'complete_goldfish', phaseId: ID });
      expect(res).toMatchObject({ passed: false, violations: [{ rule: 'forbidden-path' }] });
      const unparsed = await finishGoldfish(setup(), '### G1-1 — no severity\n');
      expect(unparsed).toMatchObject({ passed: false, unparsed: 1, requiresOperatorApproval: true });
    });
  });

  describe('resolve_goldfish and dispatch_worker', () => {
    const resolve = (e: Env, decision: string, extra: object = {}) =>
      e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G1-1', decision, note: 'done' }], ...extra });
    const worker = (e: Env) => e.tools.ladderAction({ action: 'dispatch_worker', phaseId: ID });

    it('refuses before complete_goldfish and with a finding open', async () => {
      const e = setup();
      await expect(worker(e)).resolves.toMatchObject({ dispatched: false, blockers: [expect.stringMatching(/complete_goldfish has not run/)] });
      await finishGoldfish(e);
      const res = await worker(e);
      expect(res.dispatched).toBe(false);
      expect(res.blockers.join(' ')).toMatch(/Unresolved Blocker or Major findings: G1-1/);
      expect(stubCalls(e)).toHaveLength(1);
    });

    it('records a FIX with a ladder note, then dispatches on Argon for a physics handoff', async () => {
      const e = setup();
      await finishGoldfish(e);
      await expect(resolve(e, 'FIX')).resolves.toMatchObject({ requiresOperatorApproval: false });
      expect(e.calls).toContainEqual(['note', ID, 'Goldfish G1-1 Major FIX: done']);
      await expect(worker(e)).resolves.toMatchObject({ dispatched: true, mode: 'desktop', model: 'gemini-4-argon-high' });
      expect(e.calls.map((c) => c[0])).toContain('handoff');
    });

    it('holds a REJECT or DEFER until the operator approves', async () => {
      const e = setup();
      await finishGoldfish(e);
      await expect(resolve(e, 'REJECT')).resolves.toMatchObject({ requiresOperatorApproval: true });
      const held = await worker(e);
      expect(held.blockers.join(' ')).toMatch(/needs operator approval/);
      await resolve(e, 'REJECT', { operatorApproved: true });
      await expect(worker(e)).resolves.toMatchObject({ dispatched: true });
    });

    it('rejects an unknown finding or decision', async () => {
      const e = setup();
      await finishGoldfish(e);
      await expect(e.tools.ladderAction({ action: 'resolve_goldfish', phaseId: ID, resolutions: [{ finding: 'G9-9', decision: 'FIX', note: 'x' }] })).rejects.toThrow(/not a finding/);
      await expect(resolve(e, 'ACCEPT')).rejects.toThrow(/must be FIX, DEFER or REJECT/);
    });

    it('refuses a dirty src/', async () => {
      const e = setup();
      await finishGoldfish(e);
      await resolve(e, 'FIX');
      e.r.write('src/a.ts', 'export const a = 2;\n');
      const res = await worker(e);
      expect(res.blockers.join(' ')).toMatch(/src\/ is not clean/);
    });
  });

  it('complete_worker reports each gate', async () => {
    const e = setup({ mutationGate: '{"required":true,"failures":["no report"]}' });
    const failed = await e.tools.ladderAction({ action: 'complete_worker', phaseId: ID });
    expect(failed.passed).toBe(false);
    expect(Object.fromEntries(failed.gates.map((g: { name: string; ok: boolean }) => [g.name, g.ok]))).toEqual({ 'mutation-report': false, 'src-clean': true, 'worker-log': false, 'graph-finalized': false });
    const ok = setup();
    ok.r.write('docs/logs/WORKER-LOG.md', `${ID}\n`);
    ok.r.write('graphify-out/.graphify_update_status.json', '{"state":"finalized"}');
    await expect(ok.tools.ladderAction({ action: 'complete_worker', phaseId: ID })).resolves.toMatchObject({ passed: true });
  });

  it('restore_locks is idempotent', async () => {
    const e = setup();
    await dispatch(e);
    await expect(e.tools.ladderAction({ action: 'restore_locks' })).resolves.toEqual({ restored: ['.agent/tmp/goldfish-lock.json'] });
    await expect(e.tools.ladderAction({ action: 'restore_locks' })).resolves.toEqual({ restored: [] });
  });

  it('graph_semantic runs on the pinned Flash model through the Hub and returns the command without one', async () => {
    const e = setup();
    await expect(e.tools.ladderAction({ action: 'graph_semantic' })).resolves.toMatchObject({ mode: 'desktop', model: 'gemini-3.8-flash-medium', finalized: false, command: 'npm run graph:semantic' });
    expect(stubCalls(e)[0]).toMatch(/--model=gemini-3\.8-flash-medium/);
    await expect(setup({ hub: false }).tools.ladderAction({ action: 'graph_semantic' })).resolves.toMatchObject({ mode: 'prompt_only', command: 'npm run graph:semantic' });
  });

  it('reads quota from the Hub with the CSRF header and keeps the token out of the result', async () => {
    let header: string | undefined;
    const server = createServer((req, res) => {
      header = req.headers['x-codeium-csrf-token'] as string | undefined;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ userStatus: { cascadeModelConfigData: { clientModelConfigs: [{ label: 'Gemini 4 Argon (High)', quotaInfo: { remainingFraction: 0.25 } }] } } }));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const e = setup({ port: (server.address() as AddressInfo).port });
      const res = await e.tools.ladderQuery({ query: 'agy_models_and_quota' });
      expect(res.quota).toEqual([{ model: 'gemini-4-argon-high', remainingFraction: 0.25, resetTime: null }]);
      expect(res.dispatches).toBe(0);
      expect(header).toBe(TOKEN);
      expect(JSON.stringify(res)).not.toContain(TOKEN);
    } finally {
      server.close();
    }
  });

  it('verify_mutant_spec refuses a path outside docs/audits', () => {
    expect(() => setup().tools.verifyMutantSpec({ specPath: '/etc/passwd' })).toThrow(/docs\/audits/);
  });
});

describe('goldfishDecision', () => {
  const lock = { phaseId: 'PX-1' };
  const read = (Path: string) => goldfishDecision({ name: 'read_file', args: { Path } }, lock, '/repo').decision;
  const shell = (CommandLine: string) => goldfishDecision({ name: 'run_command', args: { CommandLine } }, lock, '/repo').decision;

  it('denies every path the contract forbids', () => {
    for (const p of ['docs/IMPLEMENTATION-LADDER.md', 'docs/logs/ELEPHANT-LOG.md', 'docs/logs/WORKER-LOG.md', 'x/references/elephant-contract.md', 'x/references/worker-contract.md', 'artifacts/elephant-pack-latest.md', '/home/u/.gemini/antigravity/brain/1/t.jsonl', '.agent/tmp/phase-PX-1-handoff.md', '.agent/tmp/phase-OTHER-slice.md', '.agent/tmp/phase-OTHER-goldfish.md']) {
      expect(read(p), p).toBe('deny');
    }
  });

  it('allows the phase own files and ordinary code', () => {
    for (const p of ['.agent/tmp/phase-PX-1-slice.md', '.agent/tmp/phase-PX-1-goldfish-prompt.md', '.agent/tmp/phase-PX-1-goldfish.md', '.agent/tmp/phase-PX-1-goldfish-2.md', 'AGENTS.md', 'src/webgpu/engine.ts', 'docs/adr/0021-x.md', 'x/references/goldfish-contract.md']) {
      expect(read(p), p).toBe('allow');
    }
  });

  it('denies git history inspection and recursive reads of docs/', () => {
    for (const c of ['git show HEAD:x', 'git --no-optional-locks show HEAD~1', 'git log -p', 'git log --patch -- x', 'git cat-file -p HEAD:x', 'git grep foo', 'git archive HEAD', 'grep -r foo docs/', 'rg foo docs', 'cat docs/IMPLEMENTATION-LADDER.md', 'chmod 644 x', 'rm .agent/tmp/goldfish-lock.json', 'cat .agent/tmp/phase-PX-1-goldfish-audit.jsonl']) {
      expect(shell(c), c).toBe('deny');
    }
  });

  it('allows ordinary commands', () => {
    for (const c of ['git status', 'git log --oneline -5', 'grep -rn foo src/', 'npm run typecheck', 'pwd', 'cat docs/adr/0021-x.md']) {
      expect(shell(c), c).toBe('allow');
    }
  });

  it('confines search tools to code and stable docs', () => {
    const search = (SearchPath: string) => goldfishDecision({ name: 'grep_search', args: { SearchPath } }, lock, '/repo').decision;
    expect(search('/repo/src')).toBe('allow');
    expect(search('/repo/docs/adr')).toBe('allow');
    expect(search('/repo')).toBe('deny');
    expect(search('/repo/docs')).toBe('deny');
  });
});

describe('goldfish guard entry point', () => {
  it('is registered by a path that resolves from .agents/, where Antigravity runs hooks', () => {
    const hooks = JSON.parse(readFileSync(join(REPO_ROOT, '.agents/hooks.json'), 'utf8')) as Record<string, { PreToolUse: { hooks: { command: string }[] }[] }>;
    const script = hooks['goldfish-guard'].PreToolUse[0].hooks[0].command.replace(/^node /, '');
    expect(existsSync(join(REPO_ROOT, '.agents', script))).toBe(true);
    expect(script).toMatch(/goldfish-guard\.mjs$/);
  });

  let repo: TmpRepo | null = null;
  afterEach(() => {
    repo?.cleanup();
    repo = null;
  });
  const hook = (r: TmpRepo, toolCall: object) => {
    const res = spawnSync(process.execPath, [join(r.root, 'scripts/goldfish-guard.mjs')], { cwd: r.root, env: childEnv(), encoding: 'utf8', input: JSON.stringify({ conversationId: 'c1', toolCall }) });
    return JSON.parse(res.stdout) as { decision: string; reason?: string };
  };
  const setup = (): TmpRepo => {
    repo = makeTmpRepo({ scripts: ['scripts/goldfish-guard.mjs'] });
    return repo;
  };
  const forbidden = { name: 'read_file', args: { Path: 'docs/IMPLEMENTATION-LADDER.md' } };

  it('allows everything and writes nothing without a lock', () => {
    const r = setup();
    expect(hook(r, forbidden).decision).toBe('allow');
    expect(existsSync(join(r.root, '.agent/tmp'))).toBe(false);
  });

  it('audits every decision while locked', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', JSON.stringify({ phaseId: 'PX-1' }));
    expect(hook(r, { name: 'read_file', args: { Path: 'AGENTS.md' } }).decision).toBe('allow');
    expect(hook(r, forbidden)).toMatchObject({ decision: 'deny', reason: expect.stringMatching(/Goldfish lock on PX-1/) });
    const lines = readFileSync(join(r.root, '.agent/tmp/phase-PX-1-goldfish-audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { decision: string; conversationId: string; rule: string });
    expect(lines.map((l) => l.decision)).toEqual(['allow', 'deny']);
    expect(lines[1]).toMatchObject({ conversationId: 'c1', rule: 'forbidden-path' });
  });

  it('denies when the lock is unreadable', () => {
    const r = setup();
    r.write('.agent/tmp/goldfish-lock.json', '{not json');
    expect(hook(r, { name: 'read_file', args: { Path: 'AGENTS.md' } }).decision).toBe('deny');
  });
});
